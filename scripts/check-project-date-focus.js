// Execute with the existing Playwright MCP browser_run_code_unsafe filename option.
// Optional configuration on the supplied page:
// window.__AUTOPEER_DATE_FOCUS_CHECK__ = {
//   baseUrl: 'http://localhost:5173', artifactsDirectory: '/absolute/project/tmp'
// }
// Creates one fresh synthetic account and five projects; leaves those records local.
// Credentials and request payloads remain in memory. No extraction or cleanup.
async (page) => {
  const options = await page.evaluate(() => window.__AUTOPEER_DATE_FOCUS_CHECK__ ?? {})
  const baseUrl = options.baseUrl ?? 'http://localhost:5173'
  const directory = options.artifactsDirectory
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  const checks = [], screenshots = [], browserErrors = [], requests = [], creationBodies = [], events = []
  let extractionRequests = 0, lostResponse = null, serverRejection = null
  const releases = []
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const record = (name, evidence = {}) => checks.push({ name, passed: true, ...evidence })
  const frames = () => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const api = async (path, method = 'GET', body) => {
    const headers = { Origin: baseUrl }
    if ((path === '/me/profile' && method === 'PATCH') || (path === '/me/projects' && method === 'POST') ||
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
  const form = () => p.locator('form.project-form')
  const details = () => form().locator('details.project-secondary')
  const settled = () => p.waitForFunction(() => document.querySelector('form.project-form')?.getAttribute('aria-busy') === 'false')
  const snapshot = () => p.evaluate(() => Object.fromEntries(
    ['title', 'summary', 'personal_contribution', 'personal_role', 'kind', 'start_month', 'end_month'].map(key => [key, document.getElementById(key)?.value]),
  ))
  const assertValues = async (expected, label) => assert(JSON.stringify(await snapshot()) === JSON.stringify(expected), `${label}: entered values changed`)
  const keyboardSave = async () => {
    await form().locator('.form-actions > button').first().focus()
    await p.keyboard.press('Enter')
  }
  const setDetails = async open => {
    if (await details().evaluate(element => element.open) !== open) {
      await details().locator('summary').focus()
      await p.keyboard.press('Enter')
    }
    assert(await details().evaluate(element => element.open) === open, `Optional details did not become ${open ? 'open' : 'collapsed'}`)
  }
  const locale = async language => {
    const control = p.getByRole('button', { name: language === 'ru' ? 'Русский' : 'English', exact: true }).first()
    await control.click()
    await p.waitForFunction(value => document.documentElement.lang === value, language)
    return control
  }
  const focusEvidence = async (key, label) => {
    await p.waitForFunction(name => document.activeElement?.id === name, key)
    const evidence = await p.locator(`#${key}`).evaluate(element => {
      const errorId = `${element.id}-error`
      const error = document.getElementById(errorId)
      const details = element.closest('details')
      const rect = element.getBoundingClientRect()
      const errorRect = error?.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        activeElement: document.activeElement?.id,
        detailsOpen: details?.open ?? null,
        fieldVisible: rect.width > 0 && rect.height > 0,
        ariaInvalid: element.getAttribute('aria-invalid'),
        describedBy: element.getAttribute('aria-describedby'),
        associatedError: element.getAttribute('aria-describedby')?.split(' ').includes(errorId) ?? false,
        errorVisible: Boolean(errorRect && errorRect.width > 0 && errorRect.height > 0),
        errorText: error?.textContent,
        focusVisible: element.matches(':focus-visible'),
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      }
    })
    assert(evidence.activeElement === key, `${label}: focus is not on ${key}`)
    assert(evidence.fieldVisible && evidence.ariaInvalid === 'true' && evidence.associatedError && evidence.errorVisible, `${label}: focused field/error semantics are incomplete`)
    assert(evidence.focusVisible && evidence.outlineStyle !== 'none' && parseFloat(evidence.outlineWidth) > 0, `${label}: keyboard focus outline is missing`)
    if (key === 'start_month' || key === 'end_month') assert(evidence.detailsOpen === true, `${label}: invalid date remains collapsed`)
    return evidence
  }
  const invalidSave = async (key, label, expectedValues) => {
    const before = requests.length
    await keyboardSave()
    const evidence = await focusEvidence(key, label)
    await settled(); await frames()
    assert(requests.length === before, `${label}: invalid save sent a POST or PATCH`)
    await assertValues(expectedValues, label)
    return evidence
  }
  const screenshot = async name => {
    if (!directory) return
    const path = `${directory}/${name}.png`
    // Frame the complete date error for the evidence image without changing
    // focus. The activeElement assertions above remain the actual focus proof.
    await details().evaluate(element => element.scrollIntoView({ block: 'center' }))
    assert(await p.locator('#end_month').evaluate(element => document.activeElement === element), 'Screenshot framing changed focus')
    await p.screenshot({ path, mask: [p.locator('#recovery-email'), p.locator('#recovery-password')] })
    screenshots.push(path)
  }
  const newForm = async () => {
    await p.evaluate(() => { history.pushState({}, '', '/app/projects/new'); window.dispatchEvent(new PopStateEvent('popstate')) })
    await p.locator('#title').waitFor(); await settled()
  }
  const fillBase = async title => {
    await p.locator('#title').fill(title)
    await p.locator('#summary').fill('Synthetic project used only for date validation checks.')
    await p.locator('#personal_contribution').fill('I wrote the project description and checked its dates.')
    await p.locator('#personal_role').fill('Synthetic contributor')
    await setDetails(true)
    await p.locator('#kind').selectOption('personal')
    await p.locator('#start_month').fill('2026-09')
    await p.locator('#end_month').fill('2026-01')
  }
  p.on('pageerror', error => browserErrors.push(error.message))
  p.on('request', request => {
    const path = new URL(request.url()).pathname
    if ((request.method() === 'POST' && path === '/api/me/projects') || (request.method() === 'PATCH' && /^\/api\/me\/projects\/[^/]+$/.test(path))) {
      requests.push({ method: request.method(), path })
      if (request.method() === 'POST') creationBodies.push(request.postDataJSON())
    }
    if (request.method() === 'POST' && /\/extractions$/.test(path)) extractionRequests++
  })
  try {
    await p.goto(baseUrl)
    const suffix = await p.evaluate(() => crypto.randomUUID())
    const credentials = { email: `phase11e-${suffix}@example.com`, password: `Date-check-${suffix}-${await p.evaluate(() => crypto.randomUUID())}` }
    await api('/auth/register', 'POST', credentials)
    await api('/me/profile', 'PATCH', { display_name: 'Synthetic date focus check', target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible' })
    await p.route('**/api/me/projects', async route => {
      if (route.request().method() === 'POST' && serverRejection) {
        const rejection = serverRejection
        serverRejection = null
        await rejection.permission
        await route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ code: 'validation_error', fields: { end_month: 'reversed_dates' } }) })
        return
      }
      if (route.request().method() !== 'POST' || !lostResponse) return route.continue()
      const capture = lostResponse
      lostResponse = null
      // This performs a real creation and discards only its successful response.
      const response = await route.fetch({ timeout: 10000 })
      assert(response.status() === 201, `Lost-response setup did not create a project: HTTP ${response.status()}`)
      capture.project = await response.json()
      capture.body = route.request().postDataJSON()
      events.push({ event: 'real-creation-committed', projectId: capture.project.id, responseStatus: response.status() })
      await route.abort('failed')
      events.push({ event: 'committed-response-delivery-aborted', projectId: capture.project.id })
    })
    await p.goto(`${baseUrl}/app/projects/new`)
    await p.locator('#title').waitFor(); await settled()
    for (const width of [1440, 375]) {
      await p.setViewportSize({ width, height: 1000 })
      for (const language of ['en', 'ru']) {
        const label = `${language}-${width}`
        await locale(language)
        await fillBase(`Synthetic date focus ${label}`)
        const initial = await snapshot()
        await setDetails(false)
        const collapsed = await invalidSave('end_month', `${label} collapsed reversed dates`, initial)
        assert(collapsed.errorText === (language === 'en' ? 'The end month cannot be before the start month.' : 'Месяц окончания не может быть раньше месяца начала.'), `${label}: date error is not translated`)
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`)
        await screenshot(`phase11e-date-focus-${label}`)
        const open = await invalidSave('end_month', `${label} already open reversed dates`, initial)
        await setDetails(false)
        const reclosed = await invalidSave('end_month', `${label} manually reclosed same errors`, initial)
        record(`collapsed-and-open-date-focus-${label}`, { collapsed, alreadyOpen: open, manuallyReclosed: reclosed, invalidWriteRequests: 0, valuesPreserved: true, horizontalOverflow: false })

        await p.locator('#title').fill('')
        const earlier = await snapshot()
        await setDetails(false)
        const earlierEvidence = await invalidSave('title', `${label} earlier title error`, earlier)
        record(`earlier-title-precedes-date-${label}`, { activeElement: earlierEvidence.activeElement, invalidWriteRequests: 0 })
        await p.locator('#title').fill(initial.title)

        if (width === 1440 && language === 'en') {
          await p.locator('#summary').fill('s'.repeat(10001))
          await p.locator('#personal_contribution').fill('c'.repeat(10001))
          await p.locator('#personal_role').fill('r'.repeat(201))
          const order = []
          for (const key of ['summary', 'personal_contribution', 'personal_role']) {
            const ordered = await invalidSave(key, `form order ${key}`, await snapshot())
            order.push(ordered.activeElement)
            await p.locator(`#${key}`).fill(initial[key])
          }
          record('multiple-errors-follow-dom-field-order', { activeElementSequence: order, invalidWriteRequests: 0 })
        }

        await p.locator('#personal_role').fill(`${initial.personal_role} edited`)
        await frames()
        assert(await p.locator('#personal_role').evaluate(element => document.activeElement === element), `${label}: ordinary controlled input render stole focus`)
        const beforeLocale = await snapshot()
        const alternate = language === 'en' ? 'ru' : 'en'
        const alternateButton = await locale(alternate)
        await frames()
        assert(await alternateButton.evaluate(element => document.activeElement === element), `${label}: language change moved focus away from its control`)
        await assertValues(beforeLocale, `${label} locale switch`)
        const originalButton = await locale(language)
        await frames()
        assert(await originalButton.evaluate(element => document.activeElement === element), `${label}: restoring locale stole focus`)
        await assertValues(beforeLocale, `${label} restored locale`)
        record(`ordinary-render-and-locale-preserve-focus-${label}`, { inputFocus: 'personal_role', localeControlRetainsFocus: true, valuesPreserved: true })

        await setDetails(true)
        await p.locator('#end_month').fill('2026-10')
        if (width === 1440 && language === 'en') {
          let release
          const permission = new Promise(resolve => { release = resolve })
          releases.push(release)
          serverRejection = { permission }
          const posted = p.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/me/projects')
          const beforeServer = await snapshot()
          await keyboardSave(); await posted
          const languageButton = await locale('ru')
          release()
          await p.locator('#end_month-error').waitFor(); await settled(); await frames()
          assert(await languageButton.evaluate(element => document.activeElement === element), 'Controlled server validation response stole focus')
          assert(await p.locator('#end_month').getAttribute('aria-invalid') === 'true', 'Controlled server error lost aria-invalid')
          assert((await p.locator('#end_month').getAttribute('aria-describedby'))?.split(' ').includes('end_month-error'), 'Controlled server error lost its association')
          await assertValues(beforeServer, 'Controlled server error')
          assert(await form().locator('[data-project-creation-recovery]').count() === 0, 'Definite server validation rejection incorrectly kept uncertain recovery')
          record('server-validation-error-keeps-existing-focus-behavior', { controlledResponseStatus: 422, focusedControl: 'Русский', fieldErrorVisible: true, valuesPreserved: true })
          await locale(language)
        }
        const beforeValid = requests.length
        await keyboardSave()
        await p.waitForURL(url => /^\/app\/projects\/[a-f0-9-]+$/.test(url.pathname))
        assert(requests.length === beforeValid + 1 && requests.at(-1).method === 'POST', `${label}: corrected explicit save did not send exactly one create`)
        const projectId = new URL(p.url()).pathname.split('/').pop()
        const saved = await api(`/me/projects/${projectId}`)
        assert(saved.start_month === '2026-09' && saved.end_month === '2026-10' && saved.title === initial.title && saved.personal_role === beforeLocale.personal_role, `${label}: corrected save did not preserve the entered values`)
        record(`corrected-explicit-create-${label}`, { projectId, startMonth: saved.start_month, endMonth: saved.end_month, createRequests: 1 })
        await newForm()
      }
    }

    await p.setViewportSize({ width: 1440, height: 1000 }); await locale('en')
    await fillBase('Synthetic recovered creation with newer reversed dates')
    await p.locator('#end_month').fill('2026-10')
    const originalValues = await snapshot()
    const capture = {}
    lostResponse = capture
    await keyboardSave()
    await form().locator('[data-project-creation-recovery]').waitFor(); await settled()
    assert(capture.project?.id, 'Lost-response setup did not retain a real committed project')
    await assertValues(originalValues, 'Lost creation response')
    await setDetails(true)
    await p.locator('#end_month').fill('2026-01')
    await p.locator('#personal_role').fill('Newer unsaved synthetic role')
    const newerValues = await snapshot()
    await setDetails(false)
    const beforeRecovery = requests.length
    await keyboardSave()
    await p.waitForURL(`${baseUrl}/app/projects/${capture.project.id}/edit`)
    await p.locator('#title').waitFor(); await settled()
    assert(requests.length === beforeRecovery + 1 && requests.at(-1).method === 'POST', 'Recovery was blocked by newer invalid dates or sent an update')
    assert(JSON.stringify(creationBodies.at(-1)) === JSON.stringify(capture.body), 'Recovery changed the original immutable snapshot or request ID')
    await assertValues(newerValues, 'Recovered newer invalid draft')
    await form().locator('[data-project-creation-recovered]').waitFor()
    const list = (await api('/me/projects?limit=50')).items
    assert(list.length === 5 && list.filter(item => item.id === capture.project.id).length === 1, 'Recovery created a duplicate project')
    const stillOriginal = await api(`/me/projects/${capture.project.id}`)
    assert(stillOriginal.end_month === originalValues.end_month && stillOriginal.personal_role === originalValues.personal_role && stillOriginal.version === capture.project.version, 'Recovery persisted newer invalid input')
    await setDetails(false)
    const recoveredFocus = await invalidSave('end_month', 'Recovered editor explicit invalid update', newerValues)
    assert(requests.filter(request => request.method === 'PATCH').length === 0, 'Invalid local edits produced a PATCH')
    await screenshot('phase11e-recovered-date-focus-en-1440')
    record('phase11c-immutable-retry-bypasses-newer-validation-then-editor-validates', {
      originalProjectId: capture.project.id, recoveredProjectId: capture.project.id,
      requestId: capture.body.request_id, matchingProjectCount: 1,
      originalSnapshotReplayed: true, newerValuesPreserved: true,
      invalidPatchRequests: 0, focus: recoveredFocus,
    })
    await p.locator('#end_month').fill('2026-11')
    const beforePatch = requests.length
    await keyboardSave()
    await p.waitForURL(`${baseUrl}/app/projects/${capture.project.id}`)
    assert(requests.length === beforePatch + 1 && requests.at(-1).method === 'PATCH', 'Corrected recovered draft did not require exactly one explicit PATCH')
    const updated = await api(`/me/projects/${capture.project.id}`)
    assert(updated.end_month === '2026-11' && updated.personal_role === newerValues.personal_role && updated.version === capture.project.version + 1, 'Corrected explicit update did not save newer input')
    record('corrected-recovered-draft-explicit-update', { projectId: updated.id, patchRequests: 1, version: updated.version })
    assert(browserErrors.length === 0, `Unexpected page errors: ${browserErrors.join('; ')}`)
    assert(extractionRequests === 0, 'Date checks must never invoke extraction')
    return { passed: true, checks, screenshots, events, browserErrors, createRequests: requests.filter(request => request.method === 'POST').length, patchRequests: requests.filter(request => request.method === 'PATCH').length, extractionRequests }
  } catch (error) {
    return { passed: false, failure: error.message, checks, screenshots, events, browserErrors, createRequests: requests.filter(request => request.method === 'POST').length, patchRequests: requests.filter(request => request.method === 'PATCH').length, extractionRequests }
  } finally {
    for (const release of releases) release()
    await context.close()
  }
}
