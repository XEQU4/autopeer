# Phase 11C — Project creation retry recovery

Date: 2026-10-22. **P10-02 is resolved in the working tree.** P10-02 is an
audit finding, not a PRD acceptance ID. Scope: project creation and its recovery
only; ownership follows AC-03. No unrelated audit finding is marked fixed.

Starting and final HEAD: `9da4ef7efc58df9848eb6835f7ca4002f4e7919d`, branch `main`.
Existing Phase 10/11A/11B changes were present and preserved. No staging, commit,
push, history rewrite or deployment was performed.

## Creation contract

`POST /api/me/projects` accepts an optional UUID `request_id`. The frontend
always supplies it. Inspection found existing scripts/tests that send ordinary
project fields only, so omitted or null identities remain compatible: these
legacy calls still create a new project each time and are not idempotent.

For keyed requests, the receipt belongs to the authenticated owner. The database
enforces unique `(owner_user_id, request_id)` pairs. The receipt stores a SHA-256
digest of the validated project values, excluding the request ID. Defaults and
JSON field order normalize through Pydantic; UUID case normalizes too. Authored
text, including whitespace, is preserved and participates in comparison.

| Request | Result |
| --- | --- |
| First owner/key/payload | 201; one project and its receipt commit together. |
| Same owner/key and equivalent payload | 200; the original project ID. No project write or version/timestamp change. |
| Same owner/key with changed payload | 409 `project_creation_conflict`; no overwrite or second project. |
| Different keys, identical content | Separate deliberate projects are allowed. |
| Same key, different owners | Independent receipts and projects; no cross-owner response. |
| Original project later edited | Return its current owned values/version/timestamps; never reapply the creation snapshot. |
| Original project later deleted | 410 `project_creation_deleted`; no resurrection. A changed payload still gets the mismatch conflict. |

The auth read transaction ends before a write-first no-op receipt UPDATE takes
SQLite's writer lock. Receipt lookup then runs under that lock, including when
the receipt does not exist yet. This follows the existing review/extraction
transaction convention. Project insertion and receipt insertion share one commit;
the unique constraint provides database enforcement independently of lookup.
Lock contention/failure leaves the same retry identity usable.

Additive migration `0007_project_creation_requests` follows `0006_saved_jobs`.
It creates only the receipt table. Its project foreign key becomes null on
deletion, retaining a tombstone containing owner/key/digest without project text.
Deleting the owner cascades its receipts. Earlier migrations are unchanged.
There is no receipt expiry or cleanup mechanism in this phase.

## Frontend recovery

The first valid, authenticated submission captures an immutable field snapshot
and `crypto.randomUUID()`. Uncertain failures retain both. The primary action
becomes **Recover submitted draft / Восстановить отправленный черновик**, with
an EN/RU notice explaining that the save outcome is unknown. The synchronous
busy guard still prevents overlapping submits. A definite first validation
rejection can release its uncommitted attempt so fields can be corrected.

Retry always submits the original snapshot, even if newer local fields are
invalid. With no newer edits, recovery opens the original project detail. With
newer edits, it opens that project's existing editor using the replayed server
values/version as the saved baseline. The newer fields remain unsaved, with an
explicit notice; only a subsequent **Save draft** performs the existing PATCH.
An invalid newer title is retained and must be corrected before that PATCH.

The handoff is a small owner-keyed context across project routes, consumed when
the editor mounts. It holds text in memory, never in URL/history state or browser
storage. The replay response supplies the saved baseline directly, avoiding an
extra loading/auth redirect before the newer text reaches the editor. Subsequent
server edits still produce the existing version-conflict behavior.

Same-account sign-in preserves the attempt and input and sends no automatic
POST. Locale switching retains both. A different authenticated owner gets fresh
private state; identity preflight and lifetime guards prevent the tested stale
requests/callbacks from populating or navigating the new owner's form.
Conflict/deleted outcomes retain copyable input and disable creation retry;
they never silently rotate the key or recreate a project. Leaving an unresolved
creation warns that a project may already exist and that recovery will be lost.

No tokens, shared control styles, layout, fonts or motion were changed. Existing
form notices/buttons and the shared session-recovery dialog are reused.

## Executed validation

| Check | Actual result |
| --- | --- |
| Backend Ruff | Passed. |
| Focused backend suite | 51 passed. |
| Full backend suite, including new tests | **151 passed in 37.58s** (134 existing, 17 new cases). |
| Frontend lint and typecheck | Passed. |
| Frontend production build | Passed; existing Vite chunk-size warning remains. |
| API/web Docker rebuild | Passed; both AutoPeer services running. Runtime Alembic head is `0007_project_creation_requests`. |
| Browser regression | **9 checks passed**, first full execution; zero page errors. |
| EN/RU at 375px and 1440px | Eight viewport screenshots inspected; notices readable, Russian action wraps, no horizontal overflow. Keyboard Enter used for explicit recovery. |

Backend coverage includes equivalent defaults/UUID case and app restart,
payload mismatch, separate identical creations, AC-03 ownership, concurrent
same/different payloads, unchanged dates/version, current-state and deletion
replay, and transaction failure after either project or receipt insertion.
Database uniqueness is tested directly. Isolated fresh migrations and a seeded
0006-to-head upgrade passed; the latter compared every preexisting table row
including sessions and then read the account, project, extraction, review and
bookmark through the API.

The live browser reproduction used `route.fetch()` to commit a real POST (201),
then aborted delivery of that successful response. It checked retained fields,
uncertainty feedback, the unchanged request body/key, and explicit retry:

- Original project: `9d14d654-30f4-46bc-9a49-edf455e6f3c9`.
- Recovered project: `9d14d654-30f4-46bc-9a49-edf455e6f3c9`.
- Request identity: `aa7eda92-80c5-4a55-bf11-1bd3e8dc86c1`.
- Project count immediately after retry: **1**. Version remained **1**;
  the replay response matched the original persisted result, including timestamps.

Additional browser checks covered local validation with no POST, duplicate-submit
protection, separate identical creation with a different key, newer edits with a
blank title, no automatic PATCH, later explicit PATCH to version 2, same-owner
session recovery with no automatic creation, cookie-owner change before retry,
and a held old-owner successful response delivered after actual logout/login.
There were 10 creation POSTs, one explicit project PATCH, two browser sign-ins,
and zero extraction requests. No live LLM inference was run.

Before/after read-only row-hash comparisons found all **271 preexisting business
rows unchanged**, both after migration and after browser QA. Runtime comparison
excludes sessions and Alembic's revision row; the isolated upgrade test includes
session preservation. Two fresh synthetic accounts/profiles and seven projects
were added and left local, along with their receipts and QA sessions. Existing
diagnostic duplicates and owner data were not cleaned up. Hash checks also found
all 13 captured Phase 11A/11B implementation, translation, script and report files
byte-for-byte unchanged. Audit/backlog additions below preserve their prior text.

## Files changed in this phase

- Backend: `backend/app/models.py`, `backend/app/schemas.py`,
  `backend/app/routes/projects.py`,
  `backend/alembic/versions/0007_project_creation_requests.py`,
  `backend/tests/test_project_creation.py`; expected table inventories in
  `backend/tests/test_accounts.py` and `backend/tests/test_projects.py`.
- Frontend: `frontend/src/app/router.tsx`,
  `frontend/src/features/projects/ProjectForm.tsx`, `ProjectPages.tsx`,
  `ProjectDraftRoutes.tsx`, `creation-recovery-context.ts`, and
  `frontend/src/locales/en/projects.json`, `frontend/src/locales/ru/projects.json`.
- Regression: [scripts/check-project-creation.js](../../scripts/check-project-creation.js).
- Documentation: this report and dated P10-02 references appended to
  [the audit](../audit/PHASE10_AUDIT.md) and [the backlog](../audit/FRONTEND_BACKLOG.md).

Local-only evidence under ignored `tmp/` is not repository-accessible evidence:
`phase11c-browser.json`, `phase11c-uncertain-{en,ru}-{375,1440}.png`,
`phase11c-recovered-unsaved-{en,ru}-{375,1440}.png`, migration/data preservation
JSON, before/after row-hash snapshots and prior-file hash checks. These contain
sanitized results or digests, not passwords, cookies or raw authentication output.
Screenshots show recovery states; the executable test and JSON establish the
committed-response-loss sequence.

## Exact verification commands

Using the existing local setup, in PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build api web
docker compose exec -T api /app/.venv/bin/alembic current
docker compose ps
Start-Process 'http://localhost:5173/app/projects/new'

Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\backend'
..\.tools\uv\uv.exe run ruff check .
..\.tools\uv\uv.exe run pytest

Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\frontend'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

The backend suite uses isolated test databases. Keep the existing `.env` and
volumes; no reset is needed. The browser regression is an async function for the
available `mcp__playwright__browser_run_code_unsafe` tool, not an npm test command.
Invoke that tool with:

```json
{"filename":"D:/MyProjects/MyOwnProjects/autopeer/scripts/check-project-creation.js"}
```

It defaults to localhost:5173 and creates fresh synthetic QA records. Credentials
stay in memory. To save screenshots, ensure local `tmp/` exists, then configure
the supplied page through the same tool before invoking the filename:

```javascript
async (page) => {
  await page.evaluate(() => {
    window.__AUTOPEER_CREATION_CHECK__ = {
      baseUrl: 'http://localhost:5173',
      artifactsDirectory: 'D:/MyProjects/MyOwnProjects/autopeer/tmp'
    }
  })
}
```

For visual review, use a disposable account, complete onboarding, and open
**Projects → Add project**. The executable check supplies the precise committed
response loss; going offline before a POST does not reproduce that defect.
Check that recovery opens the original ID, later edits remain unsaved until Save,
sign-in alone sends no creation, and EN/RU controls remain usable at both widths.

## Limits and stop

- Recovery state is memory-only. Leaving/reloading/closing the form, actual logout
  or owner change abandons its identity and unsaved text. Check existing projects
  before beginning another creation after abandoning recovery. No durable outbox
  or browser-storage draft was added.
- Legacy unkeyed API callers retain their earlier non-idempotent behavior. Clients
  requiring retry guarantees must preserve the key and original validated values.
- Identity preflight follows the existing client pattern; it is not an atomic
  server-side expected-owner condition for every possible cross-tab cookie race.
  The tested owner changes and obsolete callbacks are protected; this is not an
  exhaustive cross-browser, screen-reader, real-device or session-timing audit.
- Phase 11A/11B browser suites were not rerun wholesale; their files remain
  unchanged. This phase exercised shared project recovery and ran the entire
  backend suite. No broader MVP or semantic-AI revalidation is claimed.
- P10-03/04/06/07 and other deferred work remain open. Live AI omissions, manual
  recovery provenance, fictional vacancies and fixture limitations are unchanged.
  No dependency upgrade, AI/provider/prompt change, `.env` change, iz2/model change,
  data reset, deployment, commit or push. Stop after Phase 11C.
