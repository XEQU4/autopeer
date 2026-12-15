// Run with the existing Playwright MCP browser_run_code_unsafe filename option.
// Optional configuration on the supplied page:
// window.__AUTOPEER_PROFILE_CHECK__ = {
//   baseUrl: 'http://localhost:5173', artifactsDirectory: '/absolute/project/tmp'
// }
// Fresh synthetic accounts only. Credentials remain in memory. No extraction,
// owner-account changes, browser-storage drafts, dependencies or test framework.
async (page) => {
  const options = await page.evaluate(() => window.__AUTOPEER_PROFILE_CHECK__ ?? {})
  const baseUrl = options.baseUrl ?? 'http://localhost:5173'
  const directory = options.artifactsDirectory
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  const checks = [], events = [], screenshots = [], browserErrors = [], heldResponses = []
  let patchCount = 0, extractionRequests = 0, patchPlan = null, loginCount = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const record = (name, evidence = {}) => checks.push({ name, passed: true, ...evidence })
  const uuid = () => p.evaluate(() => crypto.randomUUID())
  const api = async (path, method = 'GET', body) => {
    const headers = { Origin: baseUrl }
    if ((path === '/me/profile' && method === 'PATCH') || (path === '/me/projects' && method === 'POST') || (path === '/auth/logout' && method === 'POST')) {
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
  const fields = () => p.evaluate(() => ({
    display_name: document.querySelector('#display-name')?.value,
    target_roles: [...document.querySelectorAll('input[name="target_roles"]:checked')].map(element => element.value).sort(),
    city: document.querySelector('#city')?.value || null,
    work_preference: document.querySelector('#work-preference')?.value || null,
  }))
  const assertFields = async (expected, label) => {
    const actual = await fields()
    assert(JSON.stringify(actual) === JSON.stringify({ ...expected, target_roles: [...expected.target_roles].sort() }), `${label}: edited profile values changed`)
  }
  const fill = async values => {
    await p.locator('#display-name').fill(values.display_name)
    for (const role of await p.locator('input[name="target_roles"]').evaluateAll(elements => elements.map(element => element.value))) {
      await p.locator(`input[name="target_roles"][value="${role}"]`).setChecked(values.target_roles.includes(role))
    }
    await p.locator('#city').selectOption(values.city ?? '')
    await p.locator('#work-preference').selectOption(values.work_preference ?? '')
  }
  const form = () => p.locator('.account-form-region > .account-form')
  const save = () => form().locator('button[type="submit"]').click()
  const settled = () => p.waitForFunction(() => document.querySelector('.account-form-region > .account-form')?.getAttribute('aria-busy') === 'false')
  const setLocale = async locale => {
    await p.getByRole('button', { name: locale === 'ru' ? 'Русский' : 'English', exact: true }).first().click()
    await p.waitForFunction(value => document.documentElement.lang === value, locale)
  }
  const openRecovery = async () => {
    await settled()
    await frames()
    if (!(await p.getByRole('dialog').isVisible())) {
      await p.getByRole('button', { name: /^(Sign in again|Войти снова)$/, exact: true }).click()
    }
    await p.getByRole('dialog').waitFor()
  }
  const cancelRecovery = async () => {
    await p.getByRole('dialog').locator('[data-dialog-cancel]').click()
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const recover = async credentials => {
    await openRecovery()
    assert((await p.locator('#recovery-email').inputValue()).toLowerCase() === credentials.email.toLowerCase(), 'Recovery offered a different account')
    assert(await p.locator('#recovery-email').getAttribute('readonly') !== null, 'Recovery account must remain read-only')
    await p.locator('#recovery-password').fill(credentials.password)
    await p.getByRole('dialog').locator('form button:not([type="button"])').click()
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await settled()
    await frames()
    assert(await p.evaluate(() => document.activeElement === document.querySelector('.account-form-region > .account-form button[type="submit"]')), 'Successful recovery did not restore keyboard focus to profile Save')
  }
  const screenshot = async name => {
    if (!directory) return
    const path = `${directory}/${name}.png`
    await p.screenshot({ path, fullPage: true, mask: [p.locator('#recovery-email'), p.locator('#recovery-password')] })
    screenshots.push(path)
  }
  function held(fail = false) {
    let release, ready
    const permission = new Promise(resolve => { release = resolve })
    const captured = new Promise(resolve => { ready = resolve })
    const control = { kind: 'held', fail, permission, release, captured, ready, delivered: null }
    heldResponses.push(control)
    return control
  }
  const release = async control => {
    const response = p.waitForResponse(candidate => candidate.request() === control.request)
    control.release()
    await control.delivered
    await (await response).finished()
    await frames()
  }
  const login = async credentials => {
    await navigate('/login')
    await p.getByLabel('Email', { exact: true }).fill(credentials.email)
    await p.getByLabel('Password', { exact: true }).fill(credentials.password)
    await p.getByRole('button', { name: 'Log in', exact: true }).click()
    await p.waitForURL('**/app')
  }
  const openProfile = async () => {
    await navigate('/app/profile')
    await p.locator('#display-name').waitFor()
  }
  p.on('pageerror', error => browserErrors.push(error.message))
  p.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.method() === 'PATCH' && path === '/api/me/profile') patchCount++
    if (request.method() === 'POST' && path === '/api/auth/login') loginCount++
    if (request.method() === 'POST' && /\/extractions$/.test(path)) extractionRequests++
  })
  try {
    await p.goto(baseUrl)
    const create = async (suffix, complete = true) => {
      const credentials = { email: `phase11b-${suffix}-${await uuid()}@example.com`, password: `Profile-${await uuid()}-${await uuid()}` }
      const user = await api('/auth/register', 'POST', credentials)
      const profile = { display_name: `Synthetic profile ${suffix}`, target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible' }
      if (complete) await api('/me/profile', 'PATCH', profile)
      return { credentials, id: user.id, profile }
    }
    const second = await create('B')
    const first = await create('A')
    await p.route('**/api/me/profile', async route => {
      if (route.request().method() !== 'PATCH') return route.continue()
      const plan = patchPlan
      patchPlan = null
      if (plan?.kind === 'expire-session') {
        // The identity preflight has succeeded. Invalidate this QA session now
        // so the real PATCH itself receives 401 from the backend.
        await api('/auth/logout', 'POST')
        events.push({ event: 'qa-session-invalidated-after-preflight' })
        return route.continue()
      }
      if (plan?.kind === 'failure') return route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"service_unavailable"}' })
      if (plan?.kind === 'held') {
        plan.request = route.request()
        let finished
        plan.delivered = new Promise(resolve => { finished = resolve })
        // Capture the real server response before holding its delivery.
        const response = await route.fetch()
        assert(response.ok(), 'Held profile save must actually succeed on the server')
        plan.ready()
        events.push({ event: 'captured-profile-save', delivery: plan.fail ? 'late-error' : 'late-success' })
        await plan.permission
        try {
          await route.fulfill(plan.fail ? { status: 503, contentType: 'application/json', body: '{"code":"service_unavailable"}' } : { response })
          events.push({ event: 'released-profile-response', delivery: plan.fail ? 'late-error' : 'late-success' })
        } finally { finished() }
        return
      }
      await route.continue()
    })
    await p.goto(`${baseUrl}/app/profile`)
    await p.locator('#display-name').waitFor()
    const draft = { display_name: 'Synthetic retained profile draft', target_roles: ['frontend_intern', 'qa_intern'], city: 'almaty', work_preference: 'remote' }
    await fill(draft)
    // Invalidate only this fresh QA session without notifying the mounted app.
    // This reproduces a 401; it does not pretend seven days have elapsed.
    await api('/auth/logout', 'POST')
    const beforeExpiredSave = patchCount
    await save()
    await openRecovery()
    assert(new URL(p.url()).pathname === '/app/profile', 'Session 401 redirected and unmounted the profile')
    await assertFields(draft, 'Identity preflight 401')
    assert(patchCount === beforeExpiredSave, 'Failed identity preflight must not submit a profile PATCH')
    assert(await form().locator('.save-success').count() === 0, 'Failed save reported success')
    await recover(first.credentials)
    await assertFields(draft, 'Recovery after failed preflight')
    assert(patchCount === beforeExpiredSave, 'Preflight recovery automatically submitted a profile PATCH')
    record('real-session-invalidation-preflight-retains-all-profile-fields', { profilePatchRequests: patchCount - beforeExpiredSave })
    patchPlan = { kind: 'expire-session' }
    await save(); await openRecovery()
    await assertFields(draft, 'Real PATCH 401')
    assert(new URL(p.url()).pathname === '/app/profile', 'PATCH 401 redirected and unmounted the profile')
    assert(patchCount === beforeExpiredSave + 1, 'Expected one real PATCH returning 401')
    record('real-patch-401-retains-all-profile-fields', { profilePatchRequests: patchCount - beforeExpiredSave })
    await p.locator('#recovery-password').fill('Intentionally incorrect synthetic password')
    await p.getByRole('dialog').locator('form button:not([type="button"])').click()
    await p.getByRole('dialog').getByRole('alert').waitFor()
    await assertFields(draft, 'Failed sign-in')
    await cancelRecovery()
    await assertFields(draft, 'Recovery cancelled')
    assert(await p.evaluate(() => document.activeElement === document.querySelector('.account-form-region > .account-form button[type="submit"]')), 'Cancelling recovery did not restore keyboard focus to profile Save')
    record('failed-sign-in-and-cancel-preserve-draft-and-focus')
    for (const width of [1440, 375]) {
      await p.setViewportSize({ width, height: 1000 })
      for (const locale of ['en', 'ru']) {
        await setLocale(locale)
        await assertFields(draft, `${locale} ${width}px locale switch`)
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${locale} ${width}px horizontal overflow`)
        await screenshot(`phase11b-recovery-${locale}-${width}`)
        await openRecovery()
        const alternate = locale === 'en' ? 'ru' : 'en'
        await p.getByRole('dialog').getByRole('button', { name: alternate === 'ru' ? 'Русский' : 'English', exact: true }).click()
        await assertFields(draft, 'Language switch inside recovery dialog')
        await p.getByRole('dialog').getByRole('button', { name: locale === 'ru' ? 'Русский' : 'English', exact: true }).click()
        await screenshot(`phase11b-recovery-dialog-${locale}-${width}`)
        // Native Escape follows the same established recovery cancellation path.
        await p.keyboard.press('Escape')
        await p.getByRole('dialog').waitFor({ state: 'hidden' })
        await assertFields(draft, `${locale} ${width}px Escape`)
        assert(await p.evaluate(() => document.activeElement === document.querySelector('.account-form-region > .account-form button[type="submit"]')), 'Escape did not restore keyboard focus to profile Save')
      }
    }
    record('en-ru-375-1440-locale-and-keyboard-recovery', { widths: [375, 1440], locales: ['en', 'ru'], horizontalOverflow: false })
    await setLocale('en')
    await p.setViewportSize({ width: 1440, height: 1000 })
    const beforeRecovery = patchCount
    await recover(first.credentials)
    await assertFields(draft, 'Successful same-account recovery')
    await p.locator('[data-profile-recovered]').waitFor()
    assert(patchCount === beforeRecovery, 'Successful sign-in automatically submitted profile changes')
    assert(await form().locator('.save-success').count() === 0, 'Sign-in falsely reported the draft saved')
    assert((await api('/auth/me')).profile.display_name === first.profile.display_name, 'Sign-in changed the saved profile')
    assert(await p.evaluate(marker => ![...Object.values(localStorage), ...Object.values(sessionStorage), location.href].some(value => value.includes(marker)), draft.display_name), 'A private profile draft reached browser storage or the URL')
    record('same-account-recovery-retains-draft-with-no-auto-save', { patchesDuringRecovery: patchCount - beforeRecovery })
    await save(); await settled()
    await form().locator('.save-success').waitFor()
    assert(patchCount === beforeRecovery + 1, 'Explicit retry did not make exactly one PATCH')
    await p.reload(); await p.locator('#display-name').waitFor()
    await assertFields(draft, 'Explicit retry persisted after reload')
    record('explicit-retry-persists-all-profile-fields-after-reload')
    const failedDraft = { ...draft, display_name: 'Synthetic ordinary failure retained' }
    await fill(failedDraft)
    patchPlan = { kind: 'failure' }
    await save(); await settled()
    await form().locator('.field-error').waitFor()
    await assertFields(failedDraft, 'Ordinary server failure')
    assert(await form().locator('.save-success').count() === 0, '503 save falsely reported success')
    await save(); await settled(); await form().locator('.save-success').waitFor()
    assert((await api('/auth/me')).profile.display_name === failedDraft.display_name, 'Retry after 503 did not persist')
    record('ordinary-503-retains-values-and-explicit-retry-saves')
    // Edits remain enabled during a save; only the submitted snapshot is saved.
    const submitted = { ...failedDraft, display_name: 'Synthetic submitted snapshot' }
    const newer = { ...submitted, display_name: 'Synthetic newer unsaved input', city: 'shymkent' }
    await fill(submitted)
    const inflight = held()
    patchPlan = inflight
    const beforeInflight = patchCount
    await save(); await inflight.captured
    await form().evaluate(element => element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await fill(newer)
    await release(inflight); await settled()
    await assertFields(newer, 'Newer input during save')
    assert(patchCount === beforeInflight + 1, 'Duplicate submit bypassed in-flight protection')
    assert(await form().locator('.save-success').count() === 0, 'Saved snapshot falsely marked newer input saved')
    assert((await api('/auth/me')).profile.display_name === submitted.display_name, 'Unexpected snapshot was saved')
    await save(); await settled(); await form().locator('.save-success').waitFor()
    record('in-flight-save-preserves-newer-input-and-blocks-duplicate-submit')
    // A real SPA logout/login replaces the owner. Hold old successful and failed
    // save responses until the next owner's profile is fully initialized.
    let active = first, next = second
    for (const fail of [false, true]) {
      const obsolete = { ...draft, display_name: fail ? 'Synthetic B obsolete input' : 'Synthetic A obsolete input' }
      await fill(obsolete)
      const old = held(fail)
      patchPlan = old
      await save(); await old.captured
      await p.getByRole('button', { name: 'Log out', exact: true }).click()
      await login(next.credentials)
      await openProfile()
      const newOwnerProfile = (await api('/auth/me')).profile
      const expected = { display_name: newOwnerProfile.display_name, target_roles: newOwnerProfile.target_roles, city: newOwnerProfile.city, work_preference: newOwnerProfile.work_preference }
      await assertFields(expected, 'New owner initialization')
      const beforeRelease = patchCount
      await release(old)
      await assertFields(expected, 'Late previous-owner response')
      assert(await form().locator('.field-error,.save-success').count() === 0, 'Old owner response changed new owner feedback')
      assert(patchCount === beforeRelease, 'Account change automatically submitted an old draft')
      // Reading context through the actual workspace also catches stale
      // updateProfile callbacks that might corrupt AuthProvider alone.
      await navigate('/app')
      await p.getByRole('heading', { name: `Hello, ${expected.display_name}.`, exact: true }).waitFor()
      await openProfile(); await assertFields(expected, 'New owner AuthProvider after old response')
      record(fail ? 'late-old-owner-error-cannot-change-new-context' : 'different-owner-clears-draft-and-ignores-late-success', { automaticProfilePatches: patchCount - beforeRelease })
      const previous = active; active = next; next = previous
    }
    // Simulate another tab changing the shared session cookie. The mounted A
    // editor still has private input, so the identity preflight must switch to
    // B before it can send any profile PATCH.
    const privateOldDraft = { ...draft, display_name: 'Synthetic A private draft must not cross accounts' }
    await fill(privateOldDraft)
    await api('/auth/login', 'POST', second.credentials)
    const beforeCookieSwitch = patchCount
    await save()
    await p.waitForFunction(name => document.querySelector('#display-name')?.value !== name, privateOldDraft.display_name)
    const switchedProfile = (await api('/auth/me')).profile
    await assertFields({ display_name: switchedProfile.display_name, target_roles: switchedProfile.target_roles, city: switchedProfile.city, work_preference: switchedProfile.work_preference }, 'Cookie owner switch')
    assert(patchCount === beforeCookieSwitch, 'Old owner draft was submitted with a new owner session')
    assert(switchedProfile.display_name !== privateOldDraft.display_name, 'A private draft reached B persistence')
    record('different-session-owner-preflight-discards-old-draft-before-patch', { profilePatchRequests: patchCount - beforeCookieSwitch })
    // Existing required onboarding validation and navigation still operate.
    await p.getByRole('button', { name: 'Log out', exact: true }).click()
    const onboarding = await create('onboarding', false)
    await p.goto(`${baseUrl}/app`)
    await p.waitForURL('**/app/onboarding')
    await p.locator('#display-name').waitFor()
    const beforeValidation = patchCount
    await save()
    await p.locator('#display-name[aria-invalid="true"]').waitFor()
    assert(patchCount === beforeValidation, 'Invalid onboarding submitted a PATCH')
    await fill(onboarding.profile)
    await save(); await p.waitForURL('**/app')
    assert((await api('/auth/me')).profile.onboarding_completed, 'Onboarding did not complete')
    await p.getByRole('button', { name: 'Log out', exact: true }).click()
    await navigate('/app/profile'); await p.waitForURL('**/login')
    record('normal-onboarding-validation-navigation-and-logout')
    assert(browserErrors.length === 0, `Unexpected browser errors: ${browserErrors.join('; ')}`)
    assert(extractionRequests === 0, 'The profile regression must never invoke extraction')
    return { passed: true, checks, events, screenshots, browserErrors, profilePatchRequests: patchCount, browserSignInRequests: loginCount, extractionRequests }
  } catch (error) {
    return { passed: false, failure: error.message, checks, events, screenshots, browserErrors, profilePatchRequests: patchCount, browserSignInRequests: loginCount, extractionRequests }
  } finally {
    for (const control of heldResponses) control.release()
    await Promise.allSettled(heldResponses.map(control => control.delivered).filter(Boolean))
    await context.close()
  }
}
