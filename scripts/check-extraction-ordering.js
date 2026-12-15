// Execute with Playwright MCP browser_run_code_unsafe's filename option.
// Start scripts/check_extraction_ordering_server.py after building the frontend.
// Optional on the supplied page: window.__AUTOPEER_ORDERING_CHECK__ = {
//   baseUrl: 'http://127.0.0.1:5184', artifactsDirectory: '/absolute/project/tmp'
// }.
// The server identity guard prevents running against the normal demo. Only the
// isolated database gets synthetic data. Passwords/cookies remain in memory.
async (page) => {
  const options = await page.evaluate(() => window.__AUTOPEER_ORDERING_CHECK__ ?? {})
  const baseUrl = options.baseUrl ?? 'http://127.0.0.1:5184'
  const directory = options.artifactsDirectory
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const p = await context.newPage()
  p.setDefaultTimeout(12000)
  const checks = [], screenshots = [], browserErrors = []
  let reviewPosts = 0, heldResponse = null, projectId = null
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const record = (name, evidence = {}) => checks.push({ name, passed: true, ...evidence })
  const uuid = () => p.evaluate(() => crypto.randomUUID())
  const api = async (path, method = 'GET', body) => {
    const headers = { Origin: baseUrl }
    if ((path === '/me/profile' && method === 'PATCH') || (path === '/me/projects' && method === 'POST') ||
        (['GET', 'POST'].includes(method) && /^\/me\/projects\/[^/?]+\/extractions(?:\?.*)?$/.test(path)) ||
        (['GET', 'POST'].includes(method) && /^\/me\/projects\/[^/?]+\/skill-reviews(?:\/[^/?]+)?(?:\?.*)?$/.test(path))) {
      const current = await context.request.get(`${baseUrl}/api/auth/me`)
      assert(current.ok(), 'Test setup requires an authenticated account')
      headers['X-Expected-User-ID'] = (await current.json()).id
    }
    const response = await context.request.fetch(`${baseUrl}/api${path}`, {
      method, ...(body === undefined ? {} : { data: body }), headers, timeout: 30000,
    })
    assert(response.ok(), `${method} ${path}: unexpected HTTP ${response.status()}`)
    return response.status() === 204 ? null : response.json()
  }
  const serverState = async () => {
    const response = await context.request.get(`${baseUrl}/__phase11d/state`)
    assert(response.ok(), 'The isolated Phase 11D fixture server is not running')
    const state = await response.json()
    assert(state.isolated_phase11d_fixture === true, 'Refusing to test against a normal service')
    return state
  }
  const release = () => context.request.post(`${baseUrl}/__phase11d/release`, { headers: { Origin: baseUrl } })
  const history = async (query = '') => api(`/me/projects/${projectId}/extractions${query}`)
  const decisions = async () => (await api(`/me/projects/${projectId}/skill-reviews`)).items
  const current = () => p.locator('.review-area[aria-labelledby="suggestions-heading"] > article.extraction-run')
  const currentIds = () => current().evaluateAll(items => items.map(item => item.getAttribute('aria-labelledby').slice(4)))
  const run = id => p.locator(`article.extraction-run[aria-labelledby="run-${id}"]`)
  const settled = () => p.waitForFunction(() => document.querySelector('.skill-review')?.getAttribute('aria-busy') === 'false')
  const expectCurrent = async (ids, label) => {
    await p.waitForFunction(expected => {
      const actual = [...document.querySelectorAll('.review-area[aria-labelledby="suggestions-heading"] > article.extraction-run')].map(item => item.getAttribute('aria-labelledby').slice(4))
      return JSON.stringify(actual) === JSON.stringify(expected)
    }, ids)
    await settled()
    assert(JSON.stringify(await currentIds()) === JSON.stringify(ids), `${label}: selected analyses disagree`)
  }
  const action = () => p.locator('.extraction-controls .form-actions > button').first()
  const startFromUi = async () => {
    const response = p.waitForResponse(value => value.request().method() === 'POST' && new URL(value.url()).pathname === `/api/me/projects/${projectId}/extractions`)
    await action().click()
    const result = await response
    assert(result.ok(), `UI extraction returned HTTP ${result.status()}`)
    return { body: result.request().postDataJSON(), run: await result.json() }
  }
  const screenshot = async name => {
    if (!directory) return
    await p.locator('#suggestions-heading').evaluate(element => element.scrollIntoView({ block: 'start' }))
    const path = `${directory}/${name}.png`
    await p.screenshot({ path })
    screenshots.push(path)
  }
  const openOlder = async id => {
    const historyPanel = p.locator('details.review-history')
    if (!(await historyPanel.evaluate(element => element.open))) await historyPanel.locator(':scope > summary').click()
    const containing = historyPanel.locator('details.extraction-snapshot').filter({ has: run(id) })
    if (!(await containing.evaluate(element => element.open))) await containing.locator(':scope > summary').click()
    await run(id).waitFor({ state: 'visible' })
    assert((await run(id).innerText()).includes('I wrote Python scripts to parse authentication logs'), 'Earlier source evidence is missing')
    assert(await run(id).getByRole('button').count() === 0, 'Historical evidence unexpectedly exposes mutation controls')
    await historyPanel.locator(':scope > summary').click()
  }
  p.on('pageerror', error => browserErrors.push(error.message))
  p.on('request', request => {
    if (request.method() === 'POST' && /\/skill-reviews$/.test(new URL(request.url()).pathname)) reviewPosts++
  })
  try {
    const initial = await serverState()
    assert(initial.creation_count === 0 && initial.provider_count === 0, 'Restart the isolated server before a new verification run')
    const [firstId, secondId, failedId, processingId] = initial.controlled_ids
    await p.goto(baseUrl)
    const credentials = { email: `phase11d-${await uuid()}@example.com`, password: `Ordering-${await uuid()}-${await uuid()}` }
    await api('/auth/register', 'POST', credentials)
    await api('/me/profile', 'PATCH', { display_name: 'Synthetic extraction ordering', target_roles: ['backend_intern'], city: 'astana', work_preference: 'flexible' })
    const config = await api('/me/extraction-config')
    assert(config.provider === 'fixture' && config.demo_project, 'Isolated server did not disclose the named fixture')
    const project = await api('/me/projects', 'POST', { ...config.demo_project, request_id: await uuid() })
    projectId = project.id
    await p.goto(`${baseUrl}/app/projects/${projectId}`)
    await action().waitFor(); await settled()
    assert((await p.locator('.extraction-controls .extraction-disclosure').innerText()).includes('not a live AI analysis'), 'Fixture disclosure is missing')
    const first = await startFromUi()
    assert(first.run.id === firstId && first.run.status === 'succeeded', 'First controlled run did not succeed')
    await expectCurrent([firstId], 'First result')
    assert((await decisions()).length === 0, 'First extraction automatically confirmed a suggestion')
    await run(firstId).getByRole('button', { name: 'Confirm', exact: true }).click()
    await p.locator('.review-save-status').filter({ hasText: 'Confirmed by you' }).waitFor()
    await settled()
    const savedDecisions = await decisions()
    assert(savedDecisions.length === 1 && savedDecisions[0].decision === 'confirmed' && savedDecisions[0].revision === 1, 'Explicit confirmation was not persisted once')
    record('explicit-fixture-and-explicit-confirmation-only', { projectId, reviewId: savedDecisions[0].id, decision: savedDecisions[0].decision, revision: 1 })

    const second = await startFromUi()
    assert(second.run.id === secondId && second.run.status === 'succeeded', 'Second controlled run did not succeed')
    assert(first.run.created_at === second.run.created_at && first.run.id > second.run.id, 'The original same-second reverse-UUID defect was not reproduced')
    assert(second.run.creation_order > first.run.creation_order, 'The second run did not receive later persisted creation order')
    await expectCurrent([secondId], 'Immediate second result')
    const listing = await history()
    const latestSuccess = await history('?status=succeeded&limit=1')
    assert(listing.items[0].id === secondId && latestSuccess.items[0].id === secondId, 'History and latest success disagree with actual creation order')
    await openOlder(firstId)
    await run(secondId).locator(':scope > details > summary').click()
    await screenshot('phase11d-current-en-1440')
    await p.reload()
    await expectCurrent([secondId], 'Reloaded second result')
    await openOlder(firstId)
    assert(JSON.stringify(await decisions()) === JSON.stringify(savedDecisions), 'Rerun or reload changed the saved review decision')
    record('same-second-reverse-uuid-immediate-api-and-reload-agree', {
      firstRunId: firstId, laterRunId: secondId, createdAt: first.run.created_at,
      creationOrders: [first.run.creation_order, second.run.creation_order], historyIds: listing.items.map(item => item.id), latestSuccessfulId: latestSuccess.items[0].id,
      olderEvidenceAccessible: true,
    })

    const replay = await api(`/me/projects/${projectId}/extractions`, 'POST', second.body)
    const afterReplay = await serverState()
    assert(JSON.stringify(replay) === JSON.stringify(second.run), 'Request replay changed original run evidence/order')
    assert(afterReplay.creation_count === 2 && afterReplay.provider_count === 2, 'Request replay allocated or analyzed another run')
    const pageOne = await history('?limit=1'), pageTwo = await history(`?limit=1&offset=${pageOne.next_offset}`)
    assert(pageOne.items[0].id === secondId && pageTwo.items[0].id === firstId && pageTwo.next_offset === null, 'Stable pagination reordered or duplicated analyses')
    record('request-replay-and-stable-pagination-preserve-order', { replayedRunId: replay.id, replayedOrder: replay.creation_order, pages: [pageOne.items[0].id, pageTwo.items[0].id], providerCalls: afterReplay.provider_count })

    const failure = await startFromUi()
    assert(failure.run.id === failedId && failure.run.status === 'failed', 'Third run did not produce the controlled failure')
    await expectCurrent([failedId, secondId], 'Newer failed run')
    const failedHistory = await history(), successAfterFailure = await history('?status=succeeded&limit=1')
    assert(failedHistory.items[0].id === failedId && successAfterFailure.items[0].id === secondId, 'Failure incorrectly replaced latest successful evidence')
    await p.reload(); await expectCurrent([failedId, secondId], 'Reloaded failure')
    await screenshot('phase11d-failed-en-1440')
    assert(JSON.stringify(await decisions()) === JSON.stringify(savedDecisions), 'Failed extraction changed a user decision')
    record('latest-failed-and-latest-successful-remain-distinct-after-reload', { latestOverallId: failedId, latestSuccessfulId: secondId, statuses: [failure.run.status, second.run.status] })

    const heldBody = { request_id: await uuid(), project_version: project.version, output_language: 'en' }
    heldResponse = api(`/me/projects/${projectId}/extractions`, 'POST', heldBody)
    // Keep the real HTTP request alive while the browser page itself reloads.
    // This is one normal request with controlled fixture timing, not a new
    // concurrency mode and not a fabricated extraction/history response.
    for (let attempt = 0; attempt < 30; attempt++) {
      const state = await serverState()
      if (state.provider_count === 4) break
      await p.waitForTimeout(50)
    }
    const during = await history(), successDuring = await history('?status=succeeded&limit=1')
    assert(during.items[0].id === processingId && during.items[0].status === 'processing', 'Held fourth run was not persisted as newest processing')
    assert(successDuring.items[0].id === secondId, 'Processing run concealed latest successful evidence')
    await p.reload(); await expectCurrent([processingId, secondId], 'Reloaded processing')
    assert(await action().isDisabled(), 'Existing processing guard was weakened')
    await openOlder(firstId)
    assert(JSON.stringify(await decisions()) === JSON.stringify(savedDecisions), 'Processing reload changed a user decision')
    await p.setViewportSize({ width: 375, height: 1000 })
    await p.getByRole('button', { name: 'Русский', exact: true }).first().click()
    await p.waitForFunction(() => document.documentElement.lang === 'ru')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Russian 375px history has horizontal overflow')
    await screenshot('phase11d-processing-ru-375')
    record('processing-remains-visible-alongside-latest-successful-evidence', { latestOverallId: processingId, latestSuccessfulId: secondId, status: 'processing', actionDisabled: true, olderEvidenceAccessible: true })

    await release()
    const completed = await heldResponse; heldResponse = null
    assert(completed.id === processingId && completed.status === 'succeeded' && completed.creation_order === during.items[0].creation_order, 'Completion altered persisted creation identity/order')
    await expectCurrent([processingId], 'Polled completion')
    await p.reload(); await expectCurrent([processingId], 'Reloaded completion')
    const finalHistory = await history(), finalSuccess = await history('?status=succeeded&limit=1')
    assert(finalHistory.items[0].id === processingId && finalSuccess.items[0].id === processingId, 'Completed newest run is inconsistent between UI/API')
    assert(JSON.stringify(await decisions()) === JSON.stringify(savedDecisions), 'Completing/reloading analysis rewrote a saved review')
    assert(reviewPosts === 1, 'History actions unexpectedly submitted another review mutation')
    assert(browserErrors.length === 0, `Unexpected browser errors: ${browserErrors.join('; ')}`)
    const finalState = await serverState()
    assert(finalState.creation_count === 4 && finalState.provider_count === 4 && finalState.live_model_calls === 0, 'Unexpected extraction or live model call count')
    record('completion-poll-reload-and-review-decision-stability', { latestRunId: completed.id, creationOrder: completed.creation_order, reviewPosts, decision: savedDecisions[0].decision, revision: savedDecisions[0].revision, liveModelCalls: 0 })
    return { passed: true, isolatedDatabase: finalState.database, checks, screenshots, browserErrors, projectId, liveModelCalls: 0 }
  } catch (error) {
    return { passed: false, failure: error.message, checks, screenshots, browserErrors, projectId }
  } finally {
    if (heldResponse) {
      await release().catch(() => {})
      await heldResponse.catch(() => {})
    }
    await context.close()
  }
}
