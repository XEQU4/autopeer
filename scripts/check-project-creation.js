// Execute with the existing Playwright MCP browser_run_code_unsafe filename option.
// Optional configuration on the supplied page:
// window.__AUTOPEER_CREATION_CHECK__ = {
//   baseUrl: 'http://localhost:5173', artifactsDirectory: '/absolute/project/tmp'
// }
// Creates fresh synthetic accounts and projects only; leaves those records local.
// Credentials remain in memory. No extraction, cleanup or new test framework.
async (page) => {
  const options = await page.evaluate(() => window.__AUTOPEER_CREATION_CHECK__ ?? {})
  const baseUrl = options.baseUrl ?? 'http://localhost:5173'
  const directory = options.artifactsDirectory
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  const checks = [], events = [], screenshots = [], browserErrors = [], requests = [], heldResponses = []
  let createPlan = null, patchCount = 0, extractionRequests = 0, browserSignInRequests = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const record = (name, evidence = {}) => checks.push({ name, passed: true, ...evidence })
  const bounded = async (promise, label, milliseconds = 12000) => {
    let timer
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label}: controlled response deadline exceeded`)), milliseconds)
      })])
    } finally { clearTimeout(timer) }
  }
  const uuid = () => p.evaluate(() => crypto.randomUUID())
  const api = async (path, method = 'GET', body) => {
    const headers = { Origin: baseUrl }
    if ((path === '/me/profile' && method === 'PATCH') || (path === '/me/projects' && method === 'POST') || (path === '/auth/logout' && method === 'POST') ||
        (method === 'GET' && (path === '/me/projects' || path.startsWith('/me/projects?') || /^\/me\/projects\/[^/?]+(?:\?.*)?$/.test(path)))) {
      const current = await context.request.get(`${baseUrl}/api/auth/me`)
      assert(current.ok(), 'Test setup requires an authenticated account')
      headers['X-Expected-User-ID'] = (await current.json()).id
    }
    const response = await context.request.fetch(`${baseUrl}/api${path}`, {
      method, ...(body === undefined ? {} : { data: body }), headers,
    })
    assert(response.ok(), `${method} ${path}: unexpected HTTP ${response.status()}`)
    return response.status() === 204 ? null : response.json()
  }
  const frames = () => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const navigate = async path => {
    await p.evaluate(pathname => { history.pushState({}, '', pathname); window.dispatchEvent(new PopStateEvent('popstate')) }, path)
  }
  const form = () => p.locator('form.project-form')
  const save = () => form().locator('.form-actions > button').first().click()
  const settled = () => p.waitForFunction(() => document.querySelector('form.project-form')?.getAttribute('aria-busy') === 'false')
  const values = () => p.evaluate(() => ({
    title: document.querySelector('#title')?.value,
    summary: document.querySelector('#summary')?.value,
    personal_contribution: document.querySelector('#personal_contribution')?.value,
    personal_role: document.querySelector('#personal_role')?.value,
  }))
  const fill = async draft => {
    for (const key of ['title', 'summary', 'personal_contribution', 'personal_role']) await p.locator(`#${key}`).fill(draft[key])
  }
  const assertValues = async (expected, label) => {
    assert(JSON.stringify(await values()) === JSON.stringify(expected), `${label}: private draft values changed`)
  }
  const list = async () => (await api('/me/projects?limit=50')).items
  const newForm = async () => { await navigate('/app/projects/new'); await p.locator('#title').waitFor(); await settled() }
  const locale = async language => {
    await p.getByRole('button', { name: language === 'ru' ? 'Русский' : 'English', exact: true }).first().click()
    await p.waitForFunction(value => document.documentElement.lang === value, language)
  }
  const screenshot = async name => {
    if (!directory) return
    const path = `${directory}/${name}.png`
    const recoveredNotice = form().locator('[data-project-creation-recovered]')
    if (await recoveredNotice.count()) await recoveredNotice.evaluate(element => element.scrollIntoView({ block: 'start' }))
    else await form().locator('.form-actions').scrollIntoViewIfNeeded()
    await p.screenshot({ path, mask: [p.locator('#recovery-email'), p.locator('#recovery-password')] })
    screenshots.push(path)
  }
  const feedbackMatrix = async (name, draft) => {
    for (const width of [1440, 375]) {
      await p.setViewportSize({ width, height: 1000 })
      for (const language of ['en', 'ru']) {
        await locale(language)
        await assertValues(draft, `${name}, ${language}, ${width}px`)
        const marker = name === 'uncertain' ? '[data-project-creation-recovery]' : '[data-project-creation-recovered]'
        const expected = name === 'uncertain'
          ? (language === 'en' ? 'couldn’t confirm whether' : 'Не удалось подтвердить')
          : (language === 'en' ? 'still unsaved' : 'ещё не сохранены')
        assert((await form().locator(marker).innerText()).includes(expected), `${name}, ${language}: honest recovery wording missing`)
        if (name === 'uncertain') assert((await form().locator('.form-actions > button').first().innerText()) === (language === 'en' ? 'Recover submitted draft' : 'Восстановить отправленный черновик'), `${language}: explicit recovery action is missing`)
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}, ${language}, ${width}px: horizontal overflow`)
        await screenshot(`phase11c-${name}-${language}-${width}`)
      }
    }
    await locale('en'); await p.setViewportSize({ width: 1440, height: 1000 })
  }
  const lost = (hold = false, delivery = 'abort') => {
    let release, ready
    const permission = new Promise(resolve => { release = resolve })
    const captured = new Promise(resolve => { ready = resolve })
    const plan = { hold, delivery, permission, release, captured, ready, original: null, submitted: null, request: null, delivered: null }
    heldResponses.push(plan)
    createPlan = plan
    return plan
  }
  const sameSubmission = (first, second, label) => {
    assert(typeof first.request_id === 'string' && first.request_id.length > 0, `${label}: first POST was not keyed`)
    assert(JSON.stringify(first) === JSON.stringify(second), `${label}: retry changed its request identity or submitted payload`)
  }
  const waitFailure = async draft => {
    await form().locator('[role="alert"]').waitFor()
    await settled()
    await form().locator('[data-project-creation-recovery]').waitFor()
    await assertValues(draft, 'Committed response lost')
    assert(new URL(p.url()).pathname === '/app/projects/new', 'Unacknowledged save navigated away')
    assert(await p.locator('.save-success').count() === 0, 'Unacknowledged save falsely reported success')
  }
  const openRecovery = async () => {
    await settled(); await frames()
    if (!(await p.getByRole('dialog').isVisible())) await p.getByRole('button', { name: 'Sign in again', exact: true }).click()
    await p.getByRole('dialog').waitFor()
  }
  const recover = async credentials => {
    await openRecovery()
    assert((await p.locator('#recovery-email').inputValue()).toLowerCase() === credentials.email.toLowerCase(), 'Recovery offered another account')
    await p.locator('#recovery-password').fill(credentials.password)
    await p.getByRole('dialog').locator('form button:not([type="button"])').click()
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await settled(); await frames()
  }
  p.on('pageerror', error => browserErrors.push(error.message))
  p.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.method() === 'PATCH' && /^\/api\/me\/projects\/[^/]+$/.test(path)) patchCount++
    if (request.method() === 'POST' && /\/extractions$/.test(path)) extractionRequests++
    if (request.method() === 'POST' && path === '/api/auth/login') browserSignInRequests++
  })
  try {
    await p.goto(baseUrl)
    const createAccount = async suffix => {
      const credentials = { email: `phase11c-${suffix}-${await uuid()}@example.com`, password: `Creation-${await uuid()}-${await uuid()}` }
      const owner = await api('/auth/register', 'POST', credentials)
      await api('/me/profile', 'PATCH', { display_name: `Synthetic creation ${suffix}`, target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible' })
      return { credentials, id: owner.id }
    }
    const second = await createAccount('B')
    const first = await createAccount('A')
    await p.route('**/api/me/projects', async route => {
      if (route.request().method() !== 'POST') return route.continue()
      const submitted = route.request().postDataJSON()
      requests.push(submitted)
      const plan = createPlan; createPlan = null
      if (!plan) return route.continue()
      // Obtain a real committed response. Only its browser delivery is lost;
      // delaying request initiation would not reproduce the original defect.
      const response = await route.fetch({ timeout: 10000 })
      assert(response.ok(), `Lost-response setup did not commit: HTTP ${response.status()}`)
      plan.original = await response.json()
      plan.submitted = submitted
      plan.request = route.request()
      let delivered
      plan.delivered = new Promise(resolve => { delivered = resolve })
      events.push({ event: 'creation-committed', projectId: plan.original.id, requestId: submitted.request_id, status: response.status() })
      plan.ready()
      if (plan.hold) await plan.permission
      try {
        if (plan.delivery === 'success') await route.fulfill({ response })
        else await route.abort('failed')
        events.push({ event: plan.delivery === 'success' ? 'successful-creation-response-delivered' : 'successful-creation-response-aborted', projectId: plan.original.id })
      } finally { delivered() }
    })
    await p.goto(`${baseUrl}/app/projects/new`)
    await p.locator('#title').waitFor(); await settled()
    await save()
    await p.locator('#title[aria-invalid="true"]').waitFor()
    assert(requests.length === 0, 'Invalid title sent a creation POST')
    record('ordinary-title-validation-sends-no-creation')
    const draft = { title: 'Synthetic lost creation response', summary: 'A synthetic project for creation recovery.', personal_contribution: 'I wrote a small parser for this synthetic check.', personal_role: 'Developer' }
    await fill(draft)
    const original = lost(true)
    await save(); await bounded(original.captured, 'Initial committed response')
    await form().evaluate(element => element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await frames()
    assert(requests.length === 1, 'Duplicate submit bypassed the busy guard')
    original.release()
    await waitFailure(draft)
    assert((await list()).length === 1, 'Lost-response setup did not produce exactly one project')
    await feedbackMatrix('uncertain', draft)
    await form().locator('.form-actions > button').first().focus()
    await p.keyboard.press('Enter')
    await p.waitForURL(`${baseUrl}/app/projects/${original.original.id}`)
    await p.getByRole('heading', { name: draft.title, exact: true }).waitFor()
    sameSubmission(original.submitted, requests[1], 'Explicit lost-response retry')
    const recovered = await api(`/me/projects/${original.original.id}`)
    assert((await list()).length === 1, 'Explicit retry created another project')
    assert(JSON.stringify(recovered) === JSON.stringify(original.original), 'Replay altered original values, version or timestamps')
    record('lost-committed-response-explicit-retry-recovers-original-id-once', { originalProjectId: original.original.id, recoveredProjectId: recovered.id, requestId: original.submitted.request_id, projectCount: 1, originalVersion: original.original.version, recoveredVersion: recovered.version, duplicateSubmitBlocked: true })
    await newForm(); await fill(draft); await save()
    await p.waitForURL(url => /^\/app\/projects\/[a-f0-9-]+$/.test(url.pathname))
    const deliberateId = new URL(p.url()).pathname.split('/').pop()
    assert(deliberateId !== original.original.id, 'A deliberate second creation was deduplicated by content')
    assert(requests[2].request_id !== original.submitted.request_id, 'A new creation reused the previous attempt identity')
    assert((await list()).length === 2, 'Separate deliberate identical creation was not saved')
    record('separate-deliberate-identical-creation-gets-new-identity', { firstProjectId: original.original.id, secondProjectId: deliberateId })
    await newForm()
    const submitted = { ...draft, title: 'Synthetic original submitted snapshot', summary: 'Original submitted description.' }
    const newer = { ...submitted, title: '', summary: 'Newer description still waiting for explicit update.', personal_contribution: 'I added new personal evidence after the uncertain creation.', personal_role: 'Updated developer role' }
    await fill(submitted)
    const edited = lost()
    await save(); await bounded(edited.captured, 'Edited-input committed response'); await waitFailure(submitted)
    await fill(newer)
    assert((await form().locator('[data-project-creation-recovery]').innerText()).includes('Your later edits are still here'), 'Edited recovery did not distinguish newer unsaved input')
    const beforeEditedRecovery = requests.length, beforeUpdate = patchCount
    await save()
    await p.waitForURL(`${baseUrl}/app/projects/${edited.original.id}/edit`)
    await p.locator('#title').waitFor(); await settled()
    await p.locator('[data-project-creation-recovered]').waitFor()
    await assertValues(newer, 'Recovered original with newer unsaved input')
    sameSubmission(edited.submitted, requests[beforeEditedRecovery], 'Edited-after-failure recovery')
    assert(patchCount === beforeUpdate, 'Recovery automatically saved newer input')
    assert(await p.locator('.save-success').count() === 0, 'Original recovery falsely marked newer input saved')
    const originalSaved = await api(`/me/projects/${edited.original.id}`)
    assert(originalSaved.title === submitted.title && originalSaved.summary === submitted.summary && originalSaved.version === edited.original.version, 'Recovery overwrote the submitted snapshot')
    assert((await list()).length === 3, 'Edited-after-failure recovery created a duplicate')
    assert(await p.evaluate(marker => ![...Object.values(localStorage), ...Object.values(sessionStorage), JSON.stringify(history.state), location.href].some(value => value.includes(marker)), newer.summary), 'Private creation input reached browser storage, history state or URL')
    await feedbackMatrix('recovered-unsaved', newer)
    record('edited-after-failure-recovers-snapshot-and-retains-newer-unsaved-fields', { originalProjectId: edited.original.id, reopenedEditProjectId: edited.original.id, savedTitle: originalSaved.title, unsavedTitle: newer.title, automaticPatches: patchCount - beforeUpdate })
    await save(); await p.locator('#title[aria-invalid="true"]').waitFor()
    assert(patchCount === beforeUpdate, 'Invalid newer input bypassed normal project-update validation')
    const corrected = { ...newer, title: 'Synthetic newer unsaved creation input' }
    await fill(corrected)
    await save(); await p.waitForURL(`${baseUrl}/app/projects/${edited.original.id}`)
    const updated = await api(`/me/projects/${edited.original.id}`)
    for (const key of Object.keys(corrected)) assert(updated[key] === corrected[key], `Explicit update failed to save ${key}`)
    assert(updated.version === originalSaved.version + 1, 'Explicit update did not advance the original project version once')
    assert(patchCount === beforeUpdate + 1 && (await list()).length === 3, 'Explicit newer-input save did not use one PATCH on the original project')
    record('newer-input-saves-only-through-explicit-existing-project-patch', { projectId: updated.id, version: updated.version })
    await newForm()
    const sessionDraft = { ...draft, title: 'Synthetic creation with session recovery' }
    await fill(sessionDraft)
    const session = lost()
    await save(); await bounded(session.captured, 'Session-recovery committed response'); await waitFailure(sessionDraft)
    await api('/auth/logout', 'POST')
    const beforeSession = requests.length
    await save(); await openRecovery()
    await assertValues(sessionDraft, 'Session ended with an unresolved creation')
    assert(requests.length === beforeSession, 'Unauthorized identity check sent a creation POST')
    await p.getByRole('dialog').locator('[data-dialog-cancel]').click()
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await assertValues(sessionDraft, 'Cancelled same-account recovery')
    await recover(first.credentials)
    await assertValues(sessionDraft, 'Signed in with unresolved creation')
    assert(requests.length === beforeSession, 'Sign-in automatically retried creation')
    await save(); await p.waitForURL(`${baseUrl}/app/projects/${session.original.id}`)
    sameSubmission(session.submitted, requests[beforeSession], 'Same-account recovery retry')
    assert((await list()).length === 4, 'Same-account recovery created a duplicate')
    record('same-account-sign-in-retains-identity-and-requires-explicit-retry', { originalProjectId: session.original.id, recoveredProjectId: session.original.id, requestId: session.submitted.request_id, automaticCreationRequests: 0 })
    await newForm()
    const privateDraft = { ...draft, title: 'Synthetic owner A unresolved private creation' }
    await fill(privateDraft)
    const ownerAttempt = lost()
    await save(); await bounded(ownerAttempt.captured, 'Owner-switch committed response'); await waitFailure(privateDraft)
    assert((await list()).length === 5, 'Owner A setup count is unexpected')
    // Another tab can change the shared authentication cookie. Before any old
    // private payload is sent, the mounted editor must reconcile its owner.
    await api('/auth/login', 'POST', second.credentials)
    const beforeOwnerSwitch = requests.length
    await save(); await p.waitForURL(`${baseUrl}/app`)
    assert(requests.length === beforeOwnerSwitch, 'Old owner creation was sent with a different session owner')
    assert((await list()).length === 0, 'New owner received the old owner project')
    await newForm()
    assert(await p.locator('#title').inputValue() === '', 'New owner inherited private creation input')
    const nextOwnerDraft = { ...draft, title: 'Synthetic owner B independent creation' }
    await fill(nextOwnerDraft); await save()
    await p.waitForURL(url => /^\/app\/projects\/[a-f0-9-]+$/.test(url.pathname))
    const ownerBProject = new URL(p.url()).pathname.split('/').pop()
    assert(requests[beforeOwnerSwitch].request_id !== ownerAttempt.submitted.request_id, 'New owner inherited the unresolved request identity')
    const ownerBItems = await list()
    assert(ownerBItems.length === 1 && ownerBItems[0].id === ownerBProject && ownerBItems[0].title === nextOwnerDraft.title, 'New owner project list is not independent')
    record('owner-change-discards-old-input-and-attempt-before-submitting', { oldOwnerProjectId: ownerAttempt.original.id, newOwnerProjectId: ownerBProject, leakedCreationRequests: 0 })
    await newForm()
    const lateDraft = { ...draft, title: 'Synthetic old owner response held across account switch' }
    await fill(lateDraft)
    const late = lost(true, 'success')
    await save(); await bounded(late.captured, 'Held old-owner committed response')
    p.once('dialog', dialog => dialog.accept())
    await p.getByRole('button', { name: 'Log out', exact: true }).click()
    await p.waitForURL(`${baseUrl}/login`)
    await p.getByLabel('Email', { exact: true }).fill(first.credentials.email)
    await p.getByLabel('Password', { exact: true }).fill(first.credentials.password)
    await p.getByRole('button', { name: 'Log in', exact: true }).click()
    await p.waitForURL(`${baseUrl}/app`)
    await newForm()
    const response = p.waitForResponse(candidate => candidate.request() === late.request)
    late.release(); await bounded(late.delivered, 'Old-owner response delivery'); await bounded((await response).finished(), 'Old-owner response completion'); await frames()
    assert(new URL(p.url()).pathname === '/app/projects/new', 'Late previous-owner success navigated the new owner to an old project')
    assert(await p.locator('#title').inputValue() === '', 'Late previous-owner success filled the new owner draft')
    assert(await form().locator('[role="alert"],[data-project-creation-recovered]').count() === 0, 'Late previous-owner success changed the new owner feedback')
    record('late-old-owner-creation-success-cannot-navigate-or-populate-new-owner', { oldOwnerProjectId: late.original.id })
    assert(browserErrors.length === 0, `Unexpected page errors: ${browserErrors.join('; ')}`)
    assert(extractionRequests === 0, 'Creation checks must never invoke extraction')
    record('en-ru-recovery-feedback-at-375-and-1440', { widths: [375, 1440], locales: ['en', 'ru'], horizontalOverflow: false })
    return { passed: true, checks, events, screenshots, browserErrors, creationRequests: requests.length, projectPatchRequests: patchCount, browserSignInRequests, extractionRequests }
  } catch (error) {
    return { passed: false, failure: error.message, checks, events, screenshots, browserErrors, creationRequests: requests.length, projectPatchRequests: patchCount, browserSignInRequests, extractionRequests }
  } finally {
    for (const plan of heldResponses) plan.release()
    await Promise.allSettled(heldResponses.map(plan => plan.delivered && bounded(plan.delivered, 'Response cleanup')).filter(Boolean))
    await context.close()
  }
}
