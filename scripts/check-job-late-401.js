// Run with Playwright MCP browser_run_code_unsafe using the filename option.
// Start a disposable Vite on 127.0.0.1:5210; all API traffic is mocked.
// The browser context, account and draft are synthetic; no credentials are used.
async page => {
  const browser = page.context().browser()
  const base = 'http://127.0.0.1:5210'
  const checks = []
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const profile = { display_name: 'Synthetic User', target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible', onboarding_completed: true }
  const account = { id: 'synthetic-owner', email: 'synthetic@example.com', profile }
  const paths = ['/app/jobs', '/app/jobs/synthetic-job', '/app/saved-jobs']
  async function setup(language, delayed) {
    const context = await browser.newContext({ serviceWorkers: 'block' })
    await context.addInitScript(lang => localStorage.setItem('autopeer.locale', lang), language)
    let release, ready
    const gate = new Promise(resolve => { release = resolve })
    const started = new Promise(resolve => { ready = resolve })
    let expired = false
    await context.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      if (path === '/api/auth/me') return route.fulfill({ status: expired ? 401 : 200, json: expired ? { code: 'unauthenticated' } : account })
      if (path === '/api/me/profile') return route.fulfill({ status: 200, json: profile })
      if (path === '/api/me/projects') return route.fulfill({ status: 200, json: { items: [], next_offset: null } })
      if (path === '/api/me/jobs' || path.startsWith('/api/me/jobs/') || path === '/api/me/saved-jobs') {
        ready()
        if (delayed) await gate
        return route.fulfill({ status: 401, json: { code: 'unauthenticated' } })
      }
      return route.fulfill({ status: 404, json: { code: 'not_found' } })
    })
    const tab = await context.newPage()
    tab.setDefaultTimeout(8000)
    return { context, tab, release, started, expire: () => { expired = true } }
  }
  try {
    for (const path of paths) {
      const test = await setup('en', true)
      try {
        await test.tab.goto(base + path)
        await test.started
        await test.tab.locator('a[href="/app/projects"]').first().click()
        await test.tab.locator('a[href="/app/projects/new"]').first().click()
        await test.tab.locator('#title').fill('Synthetic unsaved draft')
        const response = test.tab.waitForResponse(value => {
          const pathname = new URL(value.url()).pathname
          return value.status() === 401 && (pathname === '/api/me/jobs' || pathname.startsWith('/api/me/jobs/') || pathname === '/api/me/saved-jobs')
        })
        test.release()
        await (await response).finished()
        await test.tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        assert(new URL(test.tab.url()).pathname === '/app/projects/new', `${path}: redirected after late 401`)
        assert(await test.tab.locator('#title').inputValue() === 'Synthetic unsaved draft', `${path}: draft lost`)
        checks.push(`late-401-preserves-project-draft:${path}`)
      } finally { test.release(); await test.context.close() }
    }
    for (const language of ['en', 'ru']) {
      for (const path of paths) {
        const test = await setup(language, true)
        try {
          await test.tab.goto(base + path)
          await test.started
          if (path === '/app/jobs') await test.tab.locator('#job-search').fill('Synthetic search')
          test.release()
          const notice = test.tab.getByRole('alert').filter({ hasText: language === 'en' ? 'Your session could not be verified' : 'Не удалось проверить сессию' })
          await notice.waitFor()
          if (path === '/app/jobs') assert(await test.tab.locator('#job-search').inputValue() === 'Synthetic search', 'Search text was lost')
          test.expire()
          await notice.getByRole('button', { name: language === 'en' ? 'Reload page' : 'Обновить страницу' }).click()
          await test.tab.waitForURL('**/login')
          checks.push(`current-401-reload:${language}:${path}`)
        } finally { test.release(); await test.context.close() }
      }
    }
    return { passed: true, checks }
  } catch (error) { return { passed: false, checks, failure: error.message } }
}
