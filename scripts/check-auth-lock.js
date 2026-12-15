// Run with Playwright MCP browser_run_code_unsafe, using the filename option.
// Uses a private browser context and a mocked API; only synthetic users are used.
// Start a separate Vite instance and optionally set __AUTOPEER_AUTH_LOCK_BASE__
// on the supplied page. No cookies, passwords or response bodies are returned.
async page => {
  const base = await page.evaluate(() => window.__AUTOPEER_AUTH_LOCK_BASE__ ?? 'http://127.0.0.1:5208')
  const checks = []
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const pass = name => checks.push(name)
  const deferred = () => {
    let release
    const promise = new Promise(resolve => { release = resolve })
    return { promise, release }
  }
  const profile = { display_name: 'Synthetic Person', target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible', onboarding_completed: true }
  const account = who => ({ id: `synthetic-${who}`, email: `synthetic-${who}@example.com`, profile })
  const secret = 'Example-valid-2030'
  const inProgress = { en: 'Another sign-in or registration is in progress in this browser.', ru: 'В другой вкладке этого браузера выполняется вход или регистрация.' }
  const unavailable = { en: 'This browser cannot safely coordinate sign-in between tabs.', ru: 'Этот браузер не может безопасно согласовать вход между вкладками.' }
  const browser = page.context().browser()
  const contexts = []
  const gates = []

  async function newContext({ unsupported = false } = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })
    contexts.push(context)
    if (unsupported) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'locks', { configurable: true, get: () => undefined }))
    const state = { posts: [], mode: 'normal', gate: null, started: null, profilePatch: 0 }
    await context.route('**/api/**', async route => {
      const request = route.request(), path = new URL(request.url()).pathname, method = request.method()
      const cookie = request.headers().cookie ?? ''
      const current = cookie.includes('synthetic_B') ? account('B') : cookie.includes('synthetic_A') ? account('A') : null
      if (path === '/api/auth/me') return route.fulfill({ status: current ? 200 : 401, json: current ?? { code: 'unauthenticated' } })
      if ((path === '/api/auth/login' || path === '/api/auth/register') && method === 'POST') {
        const who = request.postDataJSON()?.email === 'synthetic-B@example.com' ? 'B' : 'A'
        state.posts.push({ kind: path.endsWith('login') ? 'login' : 'register', who })
        if (who === 'A' && state.mode === 'hold') {
          state.started.release()
          await state.gate.promise
        }
        if (who === 'A' && state.mode === 'error') return route.fulfill({ status: 503, json: { code: 'service_unavailable' } })
        if (who === 'A' && state.mode === 'network') return route.abort('failed')
        return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'set-cookie': `autopeer_session=synthetic_${who}; Path=/api; HttpOnly; SameSite=Lax` }, body: JSON.stringify(account(who)) })
      }
      if (path === '/api/me/profile' && method === 'PATCH') { ++state.profilePatch; return route.fulfill({ status: 401, json: { code: 'unauthenticated' } }) }
      if (path === '/api/me/profile') return route.fulfill({ status: 200, json: profile })
      if (path === '/api/me/projects') return route.fulfill({ status: 200, json: { items: [], next_offset: null } })
      return route.fulfill({ status: 404, json: { code: 'not_found' } })
    })
    return { context, state }
  }
  const setLocale = async (tab, language) => {
    if (language === 'ru') await tab.locator('button[lang="ru"]').first().click()
    await tab.waitForFunction(lang => document.documentElement.lang === lang, language)
  }
  const openAuth = async (context, mode, language) => {
    const tab = await context.newPage()
    tab.setDefaultTimeout(7000)
    await tab.goto(`${base}/${mode}`)
    await tab.locator('#email').waitFor()
    await setLocale(tab, language)
    return tab
  }
  const submit = async (tab, who) => {
    await tab.locator('#email').fill(`synthetic-${who}@example.com`)
    await tab.locator('#password').fill(secret)
    await tab.locator('form.account-form button[type="submit"]').click()
  }
  const owner = async tab => tab.evaluate(async () => {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' })
    return response.ok ? (await response.json()).id : null
  })

  try {
    for (const [first, second, language] of [['login', 'register', 'en'], ['register', 'login', 'ru']]) {
      const { context, state } = await newContext()
      const a = await openAuth(context, first, language)
      const b = await openAuth(context, second, language)
      state.mode = 'hold'; state.gate = deferred(); state.started = deferred(); gates.push(state.gate)
      await submit(a, 'A'); await state.started.promise
      await submit(b, 'B')
      await b.getByText(inProgress[language], { exact: false }).waitFor()
      assert(state.posts.length === 1, `${first}/${second}/${language}: competing POST was sent`)
      assert(await b.locator('#email').inputValue() === 'synthetic-B@example.com', 'Competing form was reset')
      state.mode = 'normal'; state.gate.release()
      await a.waitForURL(/\/app(?:\/onboarding)?$/)
      assert(await owner(a) === 'synthetic-A', 'First completed session is incorrect')
      await submit(b, 'B')
      await b.waitForURL(/\/app(?:\/onboarding)?$/)
      assert(state.posts.length === 2 && await owner(b) === 'synthetic-B', 'Explicit second attempt did not establish its own session')
      pass(`competing-${first}-${second}-${language}`)
      await context.close()
    }

    for (const failure of ['error', 'network']) {
      const { context, state } = await newContext()
      const a = await openAuth(context, 'login', 'en'), b = await openAuth(context, 'register', 'en')
      state.mode = failure
      await submit(a, 'A')
      await a.getByText("We couldn't confirm whether your request completed.", { exact: false }).waitFor()
      state.mode = 'normal'
      await submit(b, 'B')
      await b.waitForURL(/\/app(?:\/onboarding)?$/)
      assert(state.posts.length === 2 && await owner(b) === 'synthetic-B', `${failure}: lock not released`)
      pass(`released-after-${failure}`)
      await context.close()
    }

    for (const language of ['en', 'ru']) {
      const { context, state } = await newContext({ unsupported: true })
      const tab = await openAuth(context, 'login', language)
      await submit(tab, 'A')
      await tab.getByText(unavailable[language], { exact: false }).waitFor()
      assert(state.posts.length === 0, `${language}: unsupported Web Locks sent a POST`)
      pass(`unsupported-fails-closed-${language}`)
      await context.close()
    }

    for (const language of ['en', 'ru']) {
      const { context, state } = await newContext()
      const a = await openAuth(context, 'login', language)
      await context.addCookies([{ name: 'autopeer_session', value: 'synthetic_A', url: `${base}/api`, httpOnly: true, sameSite: 'Lax' }])
      const editor = await context.newPage(); editor.setDefaultTimeout(7000)
      await editor.goto(`${base}/app/profile`); await editor.locator('#display-name').waitFor(); await setLocale(editor, language)
      await editor.locator('#display-name').fill('Unsaved synthetic name')
      await editor.locator('form.account-form button[type="submit"]').click()
      const dialog = editor.getByRole('dialog'); await dialog.waitFor()
      state.mode = 'hold'; state.gate = deferred(); state.started = deferred(); gates.push(state.gate)
      await submit(a, 'A'); await state.started.promise
      await editor.locator('#recovery-password').fill(secret)
      await dialog.locator('form button[type="submit"], form button:not([type])').last().click()
      await dialog.getByText(inProgress[language], { exact: false }).waitFor()
      assert(state.posts.length === 1, `${language}: competing recovery sent a POST`)
      assert(await editor.locator('#display-name').inputValue() === 'Unsaved synthetic name', 'Profile draft was lost')
      state.mode = 'normal'; state.gate.release(); await a.waitForURL(/\/app(?:\/onboarding)?$/)
      await dialog.locator('form button[type="submit"], form button:not([type])').last().click()
      await dialog.waitFor({ state: 'hidden' })
      assert(state.posts.length === 2 && state.profilePatch === 1, 'Recovery resent a mutation or failed to sign in')
      assert(await editor.locator('#display-name').inputValue() === 'Unsaved synthetic name', 'Recovery lost profile draft')
      pass(`recovery-draft-and-manual-retry-${language}`)
      await context.close()
    }
    return { passed: true, checks }
  } catch (error) {
    return { passed: false, checks, failure: error.message }
  } finally {
    for (const gate of gates) gate.release()
    await Promise.allSettled(contexts.map(context => context.close()))
  }
}
