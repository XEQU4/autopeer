# Phase 11B — profile draft recovery

Date: 2026-10-22. **P10-01 is resolved in the working tree.** This is a local audit
identifier, not a PRD acceptance ID. No commit or push was made.

Actual starting HEAD: `9da4ef7efc58df9848eb6835f7ca4002f4e7919d`, branch `main`.
The Phase 10 audit files and Phase 11A source, translations, report and regression
script were already uncommitted. They were preserved; only a new dated P10-01
reference was appended to each historical audit/backlog document.

## Root cause and changes

The profile PATCH used the API client's default 401 handling. That dispatched
the global unauthenticated event, cleared AuthProvider and caused AccountGuard
to unmount the profile form. The draft disappeared before recovery was offered.

Profile saves now handle 401 locally and reuse `SessionRecovery`. All four edited
field groups remain in component memory: display name, target roles, city and work
preference. Same-account sign-in updates authentication with `establish(account)`;
it does not replace local values with the older saved profile. The recovery notice
then asks for an explicit save. Failed sign-in, Cancel, Escape and locale switching
retain the draft while that editor remains mounted. No draft, password or token
is placed in browser storage or URLs.

The editor is keyed by owner ID. Changing the authenticated owner initializes a
new form and discards the previous private draft and feedback. Before sending
profile values, an `/auth/me` check follows the existing project-form pattern:
if another tab changed the session owner, the new account is established and no
profile PATCH is sent. Profile updates in AuthProvider also require the matching
owner ID. Lifecycle guards reject late success, failure and completion callbacks
after the editor or recovery dialog is unmounted or replaced; StrictMode remains
enabled.

The existing validation, busy guard and submitted-snapshot behavior remain.
Edits made during a normal profile save stay in the form; a response for an older
snapshot does not mark those newer edits saved. Onboarding still requires a name
and 1–3 roles and navigates to `/app` after successful completion.

The existing dialog retains its read-only account email and default behavior for
project/review callers. Optional profile-specific description, EN/RU controls and
a stable focus return target let profile recovery restore focus to **Save changes**
after cancellation or sign-in. No CSS, layout, token, font or shared Button changes.

## Changed files

- [ProfilePage.tsx](../../frontend/src/features/profile/ProfilePage.tsx): in-place
  recovery, owner-keyed draft, identity check, guarded callbacks and recovery notice.
- [SessionRecovery.tsx](../../frontend/src/features/projects/SessionRecovery.tsx):
  owner/lifetime guards and optional profile presentation/focus props.
- [AuthProvider.tsx](../../frontend/src/app/AuthProvider.tsx) and
  [auth-context.ts](../../frontend/src/app/auth-context.ts): owner-aware profile updater.
- [EN account copy](../../frontend/src/locales/en/account.json) and
  [RU account copy](../../frontend/src/locales/ru/account.json): session-ended,
  sign-in and explicit-save feedback.
- [scripts/check-profile-recovery.js](../../scripts/check-profile-recovery.js):
  executable regression using the existing Playwright MCP tool.
- This report and appended references in [PHASE10_AUDIT.md](../audit/PHASE10_AUDIT.md)
  and [FRONTEND_BACKLOG.md](../audit/FRONTEND_BACKLOG.md).

## Actual validation

| Check | Result |
| --- | --- |
| `npm.cmd run lint` in `frontend/` | Passed, zero warnings. |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd run build` | Passed; existing advisory about a JS chunk above 500 kB remains. |
| `docker compose up -d --build --no-deps web` | Passed, including image build. Only web recreated. |
| `node --check scripts/check-profile-recovery.js` | Passed. This is syntax validation, separate from browser execution. |
| Playwright MCP execution of the regression script | **12 checks passed**, zero browser errors or extraction requests. Successful run observed 9 browser profile PATCHes and 5 browser login POSTs; setup calls through `context.request` are excluded from these counters. |
| Shared recovery compatibility probe | Project draft and Phase 11A skill editor both retain input through real session invalidation/sign-in and save only after explicit retry. Both passed. |
| EN/RU at 375px and 1440px | Recovery notice, dialog and recovered-but-unsaved feedback inspected in actual screenshots. No measured horizontal overflow; locale changes retained values. |
| Keyboard recovery | Cancel and Escape return focus specifically to profile Save; successful sign-in does the same. Existing native-dialog focus behavior retained. |
| Preservation | All **242 pre-existing business-row digests** remain unchanged. Phase 11A's review source, EN/RU review dictionaries, report and executable check retain their starting hashes. |
| Diff and report links | `git diff --check` and repository-relative report links checked. |

The regression checks cover:

1. Real QA-session logout while all profile fields are edited and the form remains
   mounted. The new identity check receives 401, offers recovery and sends no PATCH.
2. Actual PATCH 401: after successful identity preflight, the intercepted PATCH is
   held before forwarding, only that QA session is invalidated, then the request
   is forwarded to the real API. The form stays mounted with all edits.
3. Wrong password, cancellation and reopening the recovery dialog retain values.
4. EN/RU switches, including inside the dialog, and Escape retain the draft.
5. Real same-account login returns the old saved profile but leaves edited fields
   unchanged. The PATCH count does not increase; no saved-success message appears.
6. Explicit retry sends one PATCH; all values persist after a page reload.
7. A browser-injected 503 preserves values and offers explicit retry without success.
8. A real successful PATCH response is fetched and held while the user edits again.
   Newer input survives delivery; duplicate submit is blocked; no false all-saved
   state appears. A later explicit save persists the newer input.
9. A real old-owner success response is held until logout/login and the next owner's
   profile initialization. Delivery cannot change that form or AuthProvider's
   workspace greeting.
10. The equivalent obsolete failure cannot alter the new owner's feedback.
11. A different real session cookie with the old editor still mounted is detected
    by preflight. The old draft disappears and no PATCH is sent to the new account.
12. Required onboarding validation, completion/navigation and normal logout work.

The 401 checks use **explicit session invalidation**, not elapsed seven-day expiry.
The 503 is a controlled response, not an actual server outage. Held responses use
`route.fetch()` before delaying delivery and are released only after the required
new state renders. Static screenshots cannot prove request order, zero automatic
saves or rejection of late callbacks; the executable assertions provide that evidence.

Initial probe attempts exposed only harness issues (dialog-render timing, normalized
email casing and an incorrect existing project-button selector). Those were fixed
before the passing executions reported here. All attempts used fresh synthetic
accounts; their records remain local. No existing owner or historical QA record
was edited. No live inference or full backend suite was run.

## Evidence kept local

These artifacts are under ignored `tmp/` and are not repository-accessible links:

- `phase11b-regression.json`: the 12 checks, request counts and delivery events.
- `phase11b-recovery-{en,ru}-{375,1440}.png`: full-page retained-draft notices.
- `phase11b-recovery-dialog-{en,ru}-{375,1440}.png`: recovery dialog captures;
  email/password fields are masked in the screenshot, not in the application.
- `phase11b-recovered-{en,ru}-{375,1440}.png` and `phase11b-feedback.json`:
  viewport captures and checks of explicit-save feedback after sign-in.
- `phase11b-shared-recovery.js` / `.json`: compatibility probe and passing results.
- `phase11b-preservation.json`, before/after row-hash snapshots and
  `phase11b-prior-files.json`: preservation evidence, without raw database rows.

## Startup and manual reproduction

With the existing local setup and API available, rebuild only web in PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app/profile'
```

If the existing services are stopped, `docker compose up -d` starts them. Do not
delete volumes or overwrite `.env`. Frontend checks can be repeated with:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\frontend'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

Use a disposable account for the manual recovery check:

1. Complete onboarding, open **Profile**, and edit all four field groups.
2. Keep the form open. In that tab's DevTools Console, invalidate only this QA
   session without dispatching the app's logout event:

   ```javascript
   await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
   ```

3. Choose **Save changes**. Recovery should open and the route remain
   `/app/profile`. Try a wrong password, cancel, and check that the values remain.
   Reopen **Sign in again**. Switch English/Russian inside the dialog.
4. Sign in with the same account. Check Network: login alone must send no profile
   PATCH. The draft and explicit-save message remain; focus returns to Save.
5. Choose **Save changes** explicitly. Reload and verify all values persisted.
   Test at 375px and 1440px. Use the executable check for precise late-response and
   different-account cases and the PATCH-401-after-preflight case.

## Executing the regression

The source file is an async Playwright function executed by the already available
`mcp__playwright__browser_run_code_unsafe` tool. It is **not** an npm test command;
running `node --check` alone is not a browser pass. Invoke the tool with:

```json
{"filename":"D:/MyProjects/MyOwnProjects/autopeer/scripts/check-profile-recovery.js"}
```

It defaults to `http://localhost:5173`, creates fresh synthetic accounts and returns
sanitized JSON. Credentials stay in memory. To enable screenshots, first create
`tmp/` if needed (`New-Item -ItemType Directory -Force tmp` from the repo root),
then invoke the same tool with this code before running the filename:

```javascript
async (page) => {
  await page.evaluate(() => {
    window.__AUTOPEER_PROFILE_CHECK__ = {
      baseUrl: 'http://localhost:5173',
      artifactsDirectory: 'D:/MyProjects/MyOwnProjects/autopeer/tmp'
    }
  })
}
```

## Limits and stopping point

- Draft retention lasts only while the same profile-editing context remains open.
  Hard reload, navigation away, browser closure or an actual account switch may
  discard unsaved values. No browser-storage draft or navigation blocker was added.
- Recovery refreshes authentication through `establish(account)`. It does not call
  the separate `AuthProvider.refresh()` method, whose loading state still unmounts
  protected routes. This work does not promise retention across arbitrary global
  auth-refresh operations or add cross-tab session synchronization.
- The identity preflight follows the existing client pattern; it is not a new atomic
  backend owner-precondition contract. Backend ownership and cookie protections are
  unchanged. No claim is made for every possible cross-tab timing variation.
- Normal onboarding and normal-profile in-flight edits were tested. This is not a
  redesign or exhaustive onboarding/concurrency assessment, screen-reader audit,
  real-device matrix or full backend regression run.
- P10-02/03/04/06/07, known AI limitations and other deferred work remain unchanged.
  Phase 10 observations and Phase 11A references remain historical and intact.
- No dependency, API contract, migration, AI prompt, `.env`, iz2 or local model
  change; no layout redesign, data reset, deployment, commit or push. Stop after 11B.
