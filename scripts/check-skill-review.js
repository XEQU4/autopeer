// Executable with the existing Playwright MCP browser_run_code_unsafe filename option.
// The supplied page may define window.__AUTOPEER_REVIEW_CHECK__ = {
//   baseUrl: 'http://localhost:5173', artifactsDirectory: '/absolute/project/tmp'
// } before invocation. No credentials, cookies or authentication responses are saved.
// This creates two synthetic accounts and projects; it never calls extraction.
async (page) => {
  const options = await page.evaluate(() => window.__AUTOPEER_REVIEW_CHECK__ ?? {})
  const baseUrl = options.baseUrl ?? 'http://localhost:5173'
  const artifactsDirectory = options.artifactsDirectory
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  const checks = []
  const events = []
  const screenshots = []
  const heldResponses = []
  const browserErrors = []
  let extractionRequests = 0
  p.on('pageerror', error => browserErrors.push(error.message))
  p.on('request', request => {
    if (request.method() === 'POST' && /\/extractions$/.test(new URL(request.url()).pathname)) extractionRequests++
  })
  let project, otherProject, review, responseSequence = 0, getPlan = [], postPlan = null, historyPlan = null, failReads = false
  const statuses = { confirmed: 'Confirmed by you', pending: 'Awaiting your review', removed: 'Removed by you', rejected: 'Rejected by you' }
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const uuid = () => p.evaluate(() => crypto.randomUUID())
  const routePath = () => `/api/me/projects/${project.id}/skill-reviews`
  const api = async (path, method = 'GET', body) => {
    const headers = { Origin: baseUrl }
    if ((path === '/me/profile' && method === 'PATCH') || (path === '/me/projects' && method === 'POST') ||
        (method === 'GET' && (path === '/me/jobs' || path.startsWith('/me/jobs/') || path.startsWith('/me/jobs?') || path === '/me/saved-jobs')) ||
        (['GET', 'POST'].includes(method) && /^\/me\/projects\/[^/?]+\/skill-reviews(?:\/[^/?]+)?(?:\?.*)?$/.test(path))) {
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
  const record = (name, evidence = {}) => checks.push({ name, passed: true, ...evidence })
  const screenshot = async name => {
    if (!artifactsDirectory) return
    const path = `${artifactsDirectory}/${name}.png`
    await p.locator('.skill-review').screenshot({ path })
    screenshots.push(path)
  }
  const settle = async (decision, id = review.id) => {
    await p.waitForFunction(({ id, label }) => {
      const card = document.getElementById(`review-${id}`)
      const root = document.querySelector('.skill-review')
      return card?.querySelector('.extraction-status')?.textContent?.includes(label) &&
        !card.querySelector('button:disabled') && root?.getAttribute('aria-busy') !== 'true'
    }, { id, label: statuses[decision] })
  }
  const backendDecision = async () => {
    const current = await api(`/me/projects/${project.id}/skill-reviews`)
    review = current.items.find(item => item.id === review.id)
    assert(review, 'The synthetic review disappeared')
    return review.decision
  }
  const actDirectly = async action => {
    await backendDecision()
    review = await api(`/me/projects/${project.id}/skill-reviews`, 'POST', {
      request_id: await uuid(), action, project_version: project.version,
      expected_revision: review.revision, review_id: review.id,
    })
    return review
  }
  const openRemoved = async () => {
    const summary = p.locator('details.review-area > summary').filter({ hasText: 'Rejected and removed skills' })
    if (await summary.count() && !(await summary.evaluate(element => element.parentElement.open))) await summary.click()
  }
  const clickAction = async action => {
    await openRemoved()
    await p.locator(`#review-${review.id}`).getByRole('button', { name: action, exact: true }).click()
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
    const observed = p.waitForResponse(response => response.request() === control.request)
    control.release()
    await control.delivered
    await (await observed).finished()
    await frames()
  }
  const refresh = () => p.getByRole('button', { name: 'Refresh saved decisions', exact: true }).click()
  const loadError = () => p.locator('.skill-review [role="alert"]')
  const loadFailed = async () => {
    failReads = true
    await p.reload()
    await loadError().first().waitFor()
    // No held responses here: settle the actual initial/history requests before
    // restoring the endpoint. This does not impose the race's response ordering.
    await p.waitForLoadState('networkidle')
    failReads = false
  }
  const ensureConfirmed = async () => {
    const decision = await backendDecision()
    if (decision === 'removed' || decision === 'rejected') await actDirectly('restore')
    if (review.decision === 'pending') await actDirectly('confirm')
  }
  const loadHeldInitial = async control => {
    getPlan = [control]
    await p.reload()
    await control.captured
    await settle(review.decision)
  }
  const matching = async expected => {
    const result = await api('/me/jobs/demo-python-backend')
    const python = result.comparison.required.find(item => item.skill === 'Python')
    assert(python?.state === expected, `Python matching was ${python?.state}; expected ${expected}`)
    return { state: python.state, eligibleSkillCount: result.eligible_skill_count }
  }
  try {
    await p.goto(baseUrl)
    const createAccount = async suffix => {
      const nonce = await uuid()
      const credentials = { email: `phase11a-${suffix}-${nonce}@example.com`, password: `Review-${await uuid()}-${await uuid()}` }
      const user = await api('/auth/register', 'POST', credentials)
      await api('/me/profile', 'PATCH', { display_name: 'Synthetic review check', target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible' })
      const savedProject = await api('/me/projects', 'POST', {
        title: `Phase 11A synthetic review ${suffix}`, kind: 'personal',
        summary: 'A synthetic local check of review recovery.', personal_role: 'Developer',
        personal_contribution: 'I wrote Python scripts to parse local sample logs.',
      })
      return { userId: user.id, credentials, project: savedProject }
    }
    const first = await createAccount('A')
    project = first.project
    otherProject = await api('/me/projects', 'POST', { title: 'Phase 11A empty project context', summary: '', personal_role: '', personal_contribution: '' })
    review = await api(`/me/projects/${project.id}/skill-reviews`, 'POST', {
      request_id: await uuid(), action: 'manual', project_version: project.version, expected_revision: 0,
      canonical_skill: 'Python', category: 'programming_language',
      usage_context: 'I wrote Python scripts to parse local sample logs.', personal_use: 'I wrote Python scripts to parse local sample logs.',
    })
    // Account B is created now, then A is restored. Its credentials stay in memory.
    const second = await createAccount('B')
    await api('/auth/login', 'POST', first.credentials)
    await p.route('**/api/me/projects/*/extractions**', async route => {
      if (!historyPlan || route.request().method() !== 'GET' || new URL(route.request().url()).pathname !== `/api/me/projects/${project.id}/extractions`) return route.continue()
      const plan = historyPlan
      historyPlan = null
      plan.request = route.request()
      let finished
      plan.delivered = new Promise(resolve => { finished = resolve })
      const response = await route.fetch()
      plan.ready()
      await plan.permission
      try { await route.fulfill({ response }) } finally { finished() }
    })
    await p.route('**/api/me/projects/*/skill-reviews', async route => {
      const request = route.request()
      if (new URL(request.url()).pathname !== routePath()) return route.continue()
      if (request.method() === 'POST') {
        const plan = postPlan
        postPlan = null
        if (plan?.kind === 'failure') {
          return route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"service_unavailable"}' })
        }
        if (plan?.kind === 'held-success') {
          plan.request = request
          let finished
          plan.delivered = new Promise(resolve => { finished = resolve })
          const result = await route.fetch()
          assert(result.ok(), 'The held mutation must commit successfully')
          plan.ready()
          await plan.permission
          try { await route.fulfill({ response: result }) } finally { finished() }
          return
        }
        if (plan?.kind === 'lost-success') {
          const result = await route.fetch()
          const saved = await result.json()
          plan.result = { id: saved.id, revision: saved.revision, decision: saved.decision }
          assert(result.ok(), 'The intentionally lost mutation must actually commit')
          return route.abort('failed')
        }
        return route.continue()
      }
      if (request.method() !== 'GET') return route.continue()
      const sequence = ++responseSequence
      const plan = failReads ? { kind: 'failure' } : getPlan.shift()
      if (plan?.kind === 'failure') {
        events.push({ event: 'delivered-503', sequence })
        return route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"service_unavailable"}' })
      }
      if (plan?.kind === 'held') {
        plan.request = request
        let finished
        plan.delivered = new Promise(resolve => { finished = resolve })
        // Fetch the real state NOW; hold only its delivery, never its initiation.
        const response = await route.fetch()
        const body = await response.json()
        plan.snapshot = body.items.map(item => ({ id: item.id, decision: item.decision, revision: item.revision }))
        plan.sequence = sequence
        events.push({ event: 'captured-real-200', sequence, decisions: plan.snapshot.map(item => item.decision) })
        plan.ready()
        await plan.permission
        try {
          await route.fulfill(plan.fail ? { status: 503, contentType: 'application/json', body: '{"code":"service_unavailable"}' } : { response })
          events.push({ event: plan.fail ? 'released-old-503' : 'released-old-200', sequence })
        } finally { finished() }
        return
      }
      const response = await route.fetch()
      await route.fulfill({ response })
      events.push({ event: 'delivered-current-read', sequence, status: response.status() })
    })
    // Exact P10-08 ordering: old confirmed body, real removal and settled newer GET,
    // THEN old body delivery. A screenshot alone cannot establish this ordering.
    await p.goto(`${baseUrl}/app/projects/${project.id}`)
    await settle('confirmed')
    // Also hold a still-current, same-mount read across a mutation. This does not
    // depend on the StrictMode initial read having already become obsolete.
    postPlan = { kind: 'failure' }
    await clickAction('Remove')
    await p.locator('[data-review-error="mutation"]').waitFor()
    const activeRefresh = held()
    getPlan = [activeRefresh]
    await refresh(); await activeRefresh.captured
    const beforeMutationRefresh = responseSequence
    await clickAction('Remove'); await settle('removed')
    assert(responseSequence > beforeMutationRefresh, 'Real removal did not reconcile before release')
    await release(activeRefresh); await settle('removed')
    assert(await backendDecision() === 'removed', 'Same-mount old refresh reversed persisted removal')
    record('active-refresh-invalidated-by-mutation', { heldDecision: 'confirmed', currentDecision: 'removed' })
    // A late history read changes runs while a POST is pending. Ordinary review
    // loading must wait for the acknowledged mutation's authoritative read.
    await ensureConfirmed()
    const history = held(), writing = held()
    historyPlan = history
    await p.reload(); await history.captured; await settle('confirmed')
    writing.kind = 'held-success'; postPlan = writing
    await clickAction('Remove'); await writing.captured
    const readsDuringWrite = responseSequence
    await release(history)
    assert(responseSequence === readsDuringWrite, 'History refresh started an eligible review GET during mutation')
    assert(await p.locator('.skill-review').getAttribute('aria-busy') === 'true', 'Pending mutation lost its busy state')
    await release(writing); await settle('removed')
    assert(responseSequence > readsDuringWrite, 'Acknowledged mutation did not reconcile after history refresh')
    record('history-read-during-mutation-waits-for-reconciliation', { decision: await backendDecision() })
    for (const scenario of [
      { name: 'held-confirmed-remove', action: 'Remove', expected: 'removed', prior: 'confirmed' },
      { name: 'held-pending-confirm', action: 'Confirm', expected: 'confirmed', prior: 'pending' },
      { name: 'held-pending-reject', action: 'Remove', expected: 'rejected', prior: 'pending' },
    ]) {
      if (scenario.prior === 'pending') {
        if (await backendDecision() === 'confirmed') await actDirectly('remove')
        await actDirectly('restore')
      } else await ensureConfirmed()
      const old = held()
      await loadHeldInitial(old)
      const before = responseSequence
      await clickAction(scenario.action)
      await settle(scenario.expected)
      assert(responseSequence > before, 'Mutation must reconcile with a newer GET before old delivery')
      assert(await backendDecision() === scenario.expected, 'Backend must agree before release')
      events.push({ event: 'newer-read-and-controls-settled', scenario: scenario.name, decision: scenario.expected })
      await release(old)
      await settle(scenario.expected)
      assert(await backendDecision() === scenario.expected, 'Old read must not change backend decision')
      const match = await matching(scenario.expected === 'confirmed' ? 'matched' : 'not_found')
      record(scenario.name, { heldDecision: old.snapshot[0].decision, decisionAfterRelease: scenario.expected, matching: match })
      if (scenario.name === 'held-confirmed-remove') { await openRemoved(); await screenshot('phase11a-held-remove-en-1440') }
    }
    // GET recovery owns load feedback only (P10-05).
    await loadFailed()
    const failedCopy = await loadError().first().innerText()
    assert(!failedCopy.includes('save could not be confirmed'), 'A failed GET must not claim an unconfirmed save')
    await refresh()
    await settle('rejected')
    await loadError().waitFor({ state: 'hidden' })
    record('get-503-to-200-clears-load-error', { failedCopy, currentDecision: 'rejected' })
    // Overlapping explicit reads also preserve the current response's data.
    await loadFailed()
    const staleData = held(), freshData = held()
    getPlan = [staleData, freshData]
    await refresh(); await staleData.captured
    await actDirectly('restore')
    await refresh(); await freshData.captured
    await release(freshData); await settle('pending')
    await release(staleData); await settle('pending')
    record('overlapping-refresh-new-success-before-old-success', { oldDecision: 'rejected', currentDecision: 'pending' })
    // Two explicit reads, old finally first: current loading must remain active.
    await loadFailed()
    const old = held(), current = held()
    getPlan = [old, current]
    await refresh(); await old.captured
    await refresh(); await current.captured
    await release(old)
    assert(await p.locator('.skill-review').getAttribute('aria-busy') === 'true', 'Old finally cleared current loading')
    await release(current)
    await settle('pending')
    await loadError().waitFor({ state: 'hidden' })
    record('old-finally-cannot-clear-new-read-loading')
    // New success first, then old failure: no obsolete error can reappear.
    await loadFailed()
    const failingOld = held(true), succeedingCurrent = held()
    getPlan = [failingOld, succeedingCurrent]
    await refresh(); await failingOld.captured
    await refresh(); await succeedingCurrent.captured
    await release(succeedingCurrent)
    await settle('pending')
    await loadError().waitFor({ state: 'hidden' })
    await release(failingOld)
    await loadError().waitFor({ state: 'hidden' })
    record('old-failure-cannot-replace-current-success')
    // Uncertain mutation: server commits, response is lost. A subsequent successful
    // read does not prove to the editor that its unresolved command was acknowledged.
    await ensureConfirmed(); await p.reload(); await settle('confirmed')
    await clickAction('Edit skill')
    const entered = 'I wrote Python scripts to parse local sample logs, including empty records.'
    await p.locator('#review-personal').fill(entered)
    const lost = { kind: 'lost-success', result: null }
    postPlan = lost
    await p.getByRole('button', { name: 'Save and confirm', exact: true }).click()
    const dialog = p.getByRole('dialog')
    await dialog.getByRole('alert').waitFor()
    assert(lost.result?.decision === 'confirmed', 'Lost-response fixture failed to commit')
    const uncertainCopy = await dialog.getByRole('alert').innerText()
    await refresh()
    await p.waitForFunction(() => document.querySelector('.skill-review')?.getAttribute('aria-busy') !== 'true')
    assert(await p.locator('#review-personal').inputValue() === entered, 'Successful GET discarded mutation input')
    assert((await dialog.getByRole('alert').innerText()) === uncertainCopy, 'Successful GET hid an unresolved mutation')
    await screenshot('phase11a-uncertain-save-en-1440')
    // The existing idempotent explicit retry resolves the actual command once.
    await p.getByRole('button', { name: 'Save and confirm', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' }); await settle('confirmed')
    await backendDecision()
    assert(review.revision === lost.result.revision, 'Explicit retry duplicated a committed mutation')
    record('uncertain-mutation-get-retains-input-and-error', { inputPreserved: true, explicitRetrySameRevision: true })
    // Acknowledged success followed by failed reconciliation has different copy.
    getPlan = [{ kind: 'failure' }]
    await clickAction('Remove'); await settle('removed')
    await loadError().waitFor()
    const reconciliationCopy = await loadError().innerText()
    assert(/saved/i.test(reconciliationCopy) && !/save could not be confirmed/i.test(reconciliationCopy), 'Acknowledged save must not be described as uncertain')
    assert(await backendDecision() === 'removed', 'Acknowledged removal must remain persisted')
    await openRemoved(); await screenshot('phase11a-saved-refresh-failed-en-1440')
    await refresh(); await settle('removed'); await loadError().waitFor({ state: 'hidden' })
    record('acknowledged-save-failed-refresh', { reconciliationCopy, decision: 'removed' })
    // Restore is pending, not approval; only current confirmed information matches.
    await clickAction('Restore'); await settle('pending')
    assert(await backendDecision() === 'pending', 'Restore must return to pending')
    record('restore-pending-excluded-from-matching', { matching: await matching('not_found') })
    // Held request from A's first project cannot populate another project.
    const priorProjectRead = held()
    await loadHeldInitial(priorProjectRead)
    await navigate(`/app/projects/${otherProject.id}`)
    await p.getByRole('heading', { name: otherProject.title, exact: true }).waitFor()
    await p.getByText('No confirmed skills yet.', { exact: true }).waitFor()
    await release(priorProjectRead)
    assert(await p.locator('.review-card').count() === 0, 'Old project review leaked into new project')
    record('project-change-and-cleanup-ignore-old-response')
    // Held request survives SPA logout/login with a different owner, if the browser
    // does not cancel it. The old body's delivery still cannot render in B's tree.
    await navigate(`/app/projects/${project.id}`); await settle('pending')
    const previousOwnerRead = held()
    await loadHeldInitial(previousOwnerRead)
    await p.getByRole('button', { name: 'Log out', exact: true }).click()
    await navigate('/login')
    try {
      await p.getByLabel('Email', { exact: true }).fill(second.credentials.email)
      await p.getByLabel('Password', { exact: true }).fill(second.credentials.password)
      await p.getByRole('button', { name: 'Log in', exact: true }).click()
      await p.waitForURL('**/app')
    } catch { throw new Error('Synthetic second-owner sign-in did not complete') }
    await navigate(`/app/projects/${second.project.id}`)
    await p.getByRole('heading', { name: second.project.title, exact: true }).waitFor()
    await p.getByText('No confirmed skills yet.', { exact: true }).waitFor()
    await release(previousOwnerRead)
    assert(await p.locator('.review-card').count() === 0, 'Old owner review leaked into new owner context')
    record('owner-change-and-cleanup-ignore-old-response')
    assert(browserErrors.length === 0, `Unexpected browser errors: ${browserErrors.join('; ')}`)
    assert(extractionRequests === 0, 'The check must never invoke live extraction')
    return { passed: true, checks, events, screenshots, browserErrors, syntheticProjectIds: [project.id, otherProject.id, second.project.id], extractionRequests }
  } catch (error) {
    return { passed: false, failure: error.message, checks, events, screenshots, browserErrors, syntheticProjectIds: [project?.id, otherProject?.id].filter(Boolean), extractionRequests }
  } finally {
    for (const control of heldResponses) control.release()
    await Promise.allSettled(heldResponses.map(control => control.delivered).filter(Boolean))
    await context.close()
  }
}
