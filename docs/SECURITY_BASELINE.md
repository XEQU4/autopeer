# Local MVP security baseline

2026-11-15. This is a focused review of local configuration, source/build
boundaries and request logging. It is not a penetration test or an assessment
of a public deployment. No credentials or user database contents were read into
the report; existing databases, volumes and `.env` were not changed.

## Findings and changes

- The Compose configuration publishes the web and API ports on `127.0.0.1`.
  The Docker engine was unavailable during this review, so the effective state
  of running containers was not verified. Local HTTP uses non-`Secure` cookies;
  a public HTTPS setup needs separate configuration and review.
- The configured Docker backend and documented native Uvicorn command now
  disable access logs. In an isolated test, the default access logger included
  URL query strings; with `--no-access-log`, a synthetic query, authorization
  marker and request body did not appear, while startup diagnostics remained.
- A Vite proxy connection failure also logged the request URL, including search
  parameters. Its error logger now reports a fixed message without the URL or
  exception stack. Isolated checks confirmed successful requests still forward
  their full query and upstream failures still return 502.
- `frontend/.dockerignore` now excludes common key, certificate and backup
  names, secret/backup directories and `.npmrc` inside the frontend build
  context. No such files were found by name under the current `src` or `public`.
  Because Docker Desktop was unavailable, an actual image rebuild/context check
  remains outstanding. The backend already uses a restricted build allowlist.
- Git ignore rules were checked with synthetic `.env`, database, key and backup
  paths. No tracked files matching the reviewed credential/database/log patterns
  were found. A limited pattern scan of 197 visible text files found no reviewed
  Google/AWS/GitHub key patterns or PEM private-key headers. This was not a full
  scan of Git history, ignored files, binaries, image layers or external tools.
  Existing untracked IDE configuration was left unchanged.

## Verification and limits

- Frontend lint, typecheck and production build passed.
- The Uvicorn and Vite checks used synthetic inputs and disposable local
  processes; no real user requests or logs were examined.
- Normal Uvicorn error logs remain enabled. An unhandled exception can include
  its own message/traceback, so the checks do not prove all third-party errors
  are free of sensitive text. Existing logs were not removed.
- `uv lock --check --offline` verified lock-file consistency, not vulnerability
  status. An npm advisory request failed in the restricted environment; no
  current dependency-vulnerability audit was completed.
- Rate limiting, account recovery and public deployment remain outside the
  current local MVP scope. Dependency and AI input reviews remain outstanding.

## Registration and session checks, 2026-11-15

- Successful registration replaces and revokes the session represented by the
  current browser cookie in the same transaction as the new account. Other
  sessions remain active; a failed registration leaves the original session intact.
- Passwords reject whitespace, the byte order mark and U+200B zero-width space
  at both registration and login, following the owner's instruction that old
  accounts are disposable test accounts. Legacy passwords containing these
  characters no longer permit login. Existing accounts and active sessions were
  not deleted or invalidated by this code change; no recovery flow is provided.
- An isolated test found that switching accounts in another tab between the
  frontend's identity check and a profile update or new project submission could
  save the old tab's draft under the new account. The focused fix is described
  below.
- In a mock-API browser test, a delayed registration response arriving after
  navigation to login established the registered account and navigated to
  onboarding. The focused mitigation and its limits are documented below.

## Draft ownership check, 2026-11-15

- `PATCH /api/me/profile` and `POST /api/me/projects` require
  `X-Expected-User-ID`, the account ID displayed by the editor. The backend
  compares it with the authenticated session in the same request before any
  write: a missing header returns `400 expected_user_required`; a mismatch
  returns `409 account_changed`. The header is a consistency check, not an
  authentication credential, and never determines whose data is accessed.
  API clients and old browser tabs must be updated/reloaded for this contract.
- The editors retain unsaved input on a mismatch and offer login to the original
  account; the user must submit again. Project creation retry identities remain
  associated with the original attempt when its outcome was already uncertain.
- These checks apply to the two draft writes above. Saved-job changes are
  addressed separately below; other requests are not covered by these checks.

## Saved-job ownership check, 2026-11-15

- `PUT` and `DELETE /api/me/saved-jobs/{job_id}` now also require the
  `X-Expected-User-ID` header and compare it against the session before a write.
  A missing header returns `400 expected_user_required`; a mismatch returns
  `409 account_changed`. The header is not an authentication credential and
  cannot select the owner. Existing API clients and old tabs need an update.
- The interface does not report success or automatically retry on a mismatch.
  It asks the user to reload so the tab can reflect the current account.
- Other private reads are not all guarded. The delayed authentication response
  race described above also remains open. Avoid using different accounts in one
  browser until those cases are addressed.

## Job read ownership check, 2026-11-15

- `GET /api/me/jobs`, `GET /api/me/jobs/{job_id}`, and
  `GET /api/me/saved-jobs` require `X-Expected-User-ID` and compare it with
  the authenticated session before returning personalized comparisons or
  bookmarks. Missing and mismatched headers have the same 400/409 codes as the
  guarded writes. The value does not authenticate or select an account.
- Job pages hide their previous results while rechecking on focus and hold an
  account-change error until a deliberate reload. Unsaved search text stays in
  the form after the error; the user is warned to copy it before reloading.
  Older tabs and API clients must be updated for the new header requirement.
- This protects fresh responses only. Previously displayed content cannot be
  retroactively undisclosed, and other private reads remain outside this step.
  The account-switch and delayed-authentication issues are not fully resolved
  across the application.

## Project list ownership check, 2026-11-15

- `GET /api/me/projects` requires `X-Expected-User-ID` and checks it against
  the authenticated session before returning projects. Missing and mismatched
  headers receive the same 400/409 codes as other guarded requests; the header
  does not authenticate or select a user. Existing API clients and old tabs
  must be updated for this contract.
- Both the full list and the workspace's recent-project list hide their result
  during focus/visibility rechecks. On a mismatch the list remains hidden until
  an explicit reload. This does not hide previously displayed content before
  the tab becomes active and does not yet protect all other private reads.

## Workspace profile check, 2026-11-15

- `GET /api/me/profile` now requires `X-Expected-User-ID` and checks it against
  the authenticated session. A missing value returns 400; a mismatch returns
  409 without the other account's profile. The header is a consistency check,
  not a credential or a source of ownership. Older clients must be updated.
- The workspace reads its profile with the expected ID and hides name and
  interests while checking again on focus or visibility. A mismatch requires an
  explicit reload. A failed profile or project-list read is handled locally;
  a delayed 401 from those requests does not globally clear authentication
  after the user has navigated to an editor containing an unsaved draft.
- Previously displayed content cannot be retroactively undisclosed. Other
  private reads and delayed authentication responses remain outside this step. Avoid using
  different accounts in one browser until those cases are addressed.

## Individual project read check, 2026-11-15

- `GET /api/me/projects/{project_id}` requires `X-Expected-User-ID` and checks
  it against the authenticated session before accessing the session owner's
  project. Missing or mismatched values return 400 or 409, respectively; the
  header never authenticates or selects an owner. Existing API clients and old
  tabs need to be updated.
- Opening an individual project and reloading a saved version use the expected
  account. An in-memory recovered creation is also checked before display; its
  draft and original project version are retained on a failed check. Leaving or
  logging out during this recovery requires an explicit decision.
- Already displayed project data, review endpoints, other mutations, and delayed
  authentication responses remain outside this step. Extraction reads are
  addressed separately below. Avoid using multiple accounts in one browser until
  the remaining paths are addressed.

## Extraction history read check, 2026-11-15

- `GET /api/me/projects/{project_id}/extractions` and
  `GET /api/me/extractions/{run_id}` require `X-Expected-User-ID` and check it
  against the authenticated session before returning snapshots or changing
  expired run statuses. Missing and mismatched headers return 400 and 409. The
  header is a consistency check, not a credential or owner selector; old clients
  need an update.
- The history UI sends the expected ID on initial reads, polling and pagination.
  On a session mismatch it hides the history, preserves an open skill editor's
  input, blocks its submission and offers sign-in to the original account.
  Late history and review responses are discarded across that recovery. An
  already-sent extraction whose outcome is unclear retains its request identity
  and is not automatically retried; the UI reports the uncertain outcome.
- This protects extraction reads. Skill-review routes and extraction starts
  are addressed separately below. Previously displayed content, other private
  requests and delayed authentication responses remain outside this step. Do not use
  multiple accounts in one browser until those remaining paths are addressed.

## Skill review ownership check, 2026-11-15

- `GET` and `POST /api/me/projects/{project_id}/skill-reviews`, `GET` of an
  individual review, and `GET .../confirmed-skills` require
  `X-Expected-User-ID`. The session remains the sole authentication and
  ownership source. Missing/mismatched values return 400/409 before accessing
  or changing reviews. API clients and old tabs need an update.
- On a mismatch the interface blocks review actions and retains open editor
  input for recovery to the original account. For an unconfirmed write it
  retains the submitted payload and request ID, offers a deliberate retry and
  preserves newer form edits for review after reconciliation. Skill decisions
  remain explicit user actions; no review or AI action is automatically retried.
- Project mutations are addressed separately below. Already displayed data and
  delayed authentication responses remain outside this focused step. Avoid using
  multiple accounts in one browser until the remaining paths are addressed.

## Extraction start ownership check, 2026-11-15

- `POST /api/me/projects/{project_id}/extractions` requires
  `X-Expected-User-ID`, compared to the authenticated session before preparing a
  run or invoking a model. A missing header returns 400 and a mismatch returns
  409. The value is a consistency check, not an authentication credential or an
  owner selector. Old tabs and API clients need to update.
- A first guarded rejection does not create a run; a rejected retry does not
  resolve an earlier attempt with unknown outcome. The interface retains the
  earlier request ID and does not retry automatically. Remote-provider consent
  is still required when Gemini is selected.
- This does not protect previously displayed data or delayed authentication
  responses. Avoid using multiple accounts in the same browser until the
  remaining paths are addressed.

## Project modification and deletion check, 2026-11-15

- `PATCH` and `DELETE /api/me/projects/{project_id}` require
  `X-Expected-User-ID`, matched against the authenticated session before any
  project write. Missing and mismatched headers return 400 and 409; the header
  cannot authenticate a user or select an owner. Existing API clients and old
  tabs need updating.
- The editor retains its input on a mismatch and offers sign-in to the original
  account. Deletion requires an explicit user action after sign-in; a lost
  response is described as uncertain rather than reported as successful.
- This does not resolve the delayed authentication response race or hide data
  already visible in an inactive tab. Avoid simultaneous use of different
  accounts in one browser until the remaining paths are checked.

## Pending authentication navigation, 2026-11-15

- During a pending login or registration, the frontend blocks in-app route
  changes and asks the user to wait. The browser router cannot block every
  cross-document history navigation; a native before-unload warning is requested
  for those transitions, reload or closing, but the browser controls whether it
  is shown. A successful reply
  releases the block before the application navigates; errors keep form values.
- A network error or timeout is described as an uncertain outcome, because the
  server may have processed the request even if the browser did not receive the
  result. The interface does not automatically retry or log out another session.
- These are local UI mitigations, not cancellation or a complete cross-tab
  session protocol. A user can proceed through a browser unload warning; another
  tab and already-sent login or registration responses can still affect cookies.
  Recovery-dialog navigation needs separate review. Avoid using multiple
  accounts in the same browser until remaining paths are addressed.

## Logout ownership and late response, 2026-11-15

- `POST /api/auth/logout` requires `X-Expected-User-ID` to match the session
  before revoking it. A stale tab cannot revoke the account currently active in
  another tab. A mismatch returns 409 without clearing or revoking that session.
- A successful logout deletes the server-side session but deliberately omits a
  cookie deletion header: a delayed response therefore cannot erase a newer
  account's cookie. The old HttpOnly cookie may remain until expiry or login,
  but its revoked token cannot authenticate. Old API clients must send the new
  header; no other sessions are revoked.
- A late response cannot clear a newer frontend auth state within the same tab.
  Cross-tab login/registration response ordering and recovery-dialog navigation
  remain outside this step; previously visible content cannot be recalled.

## Concurrent authentication from browser tabs, 2026-11-15

- Login, registration and session recovery use one same-origin Web Lock through
  the full request and response handling. A concurrent attempt from a cooperating
  tab is refused locally rather than queued; the user can explicitly retry.
  Where Web Locks are unavailable, the application refuses the operation with
  an explanation instead of silently proceeding without coordination.
- This limits races between updated application tabs in the same origin and
  storage partition. A timeout, browser unload, older client, direct API caller,
  or another origin (including another port sharing cookies) is not covered.
  An interrupted request may already have committed or set a cookie. This is not
  a server-side ordering protocol and does not synchronize each tab's displayed
  account. Continue to avoid multiple accounts in one browser until the remaining
  cross-tab cases have been addressed.

## Local MVP security checkpoint, 2026-11-15

- Reviewed the application route inventory: private project, profile, review,
  extraction and job routes derive ownership from the authenticated session;
  protected routes also check the expected account. Mutations require an
  allowlisted Origin. The expected account header is not an authentication
  credential and does not select an owner. This is a focused review, not a
  penetration test or proof of public-deployment readiness.
- Delayed unauthorized responses from job reads are handled within their page
  instead of globally clearing an auth state after navigation; an existing
  project draft is not discarded by that background response. The current job
  page offers an explicit reload if the session has ended.
- All 247 backend tests and Ruff passed with temporary SQLite; frontend lint,
  typecheck and production build passed. The security browser checks used mock
  APIs and synthetic data. Live AI, Docker, dependency advisories and the full
  product demonstration were not newly verified by this checkpoint.
- Cross-origin or interrupted login responses and already-visible private data
  remain limitations. Keep the local demo on one account in one browser, and
  do not treat these checks as a production security assessment.
