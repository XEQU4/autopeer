# Phase 04 review — 2026-10-21

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Private draft CRUD is implemented. Only a nonblank title is required; project
context and personal contribution remain separate, verbatim fields. No AI calls,
skills, approval claims or later modules were added.

## Implementation

- `/app` prioritizes recent projects and Add project, retaining profile/logout.
- Protected `/app/projects`, `/app/projects/new`, `/app/projects/:id` and
  `/app/projects/:id/edit` use the existing account/onboarding guard.
- One form handles creation/editing, optional kinds/months, manual saving,
  translated validation, connection errors, navigation/unload warnings and conflicts.
- The existing API client can suppress its automatic 401 redirect specifically
  for project writes/recovery. This fixes the otherwise destructive editor
  redirect: same-account sign-in keeps text in memory and never saves automatically.
  Explicit logout discards editor state after warning; a different account detected
  before saving clears the editor without submitting its contents.
- Owner-scoped CRUD uses the session's user ID, bounded offset pagination
  (default 20, maximum 50), and `updated_at DESC, id DESC` ordering.
- PATCH requires a positive version and atomically compares/increments it. Stale
  requests return 409; explicit load-saved confirmation replaces editor text.
- `0002_projects` follows the unchanged accounts migration. All projects are
  private drafts, initially version 1. DELETE is hard deletion after UI confirmation.

## Checks actually performed

| Check | Result |
| --- | --- |
| Frontend lint, typecheck, production build | Passed |
| Backend Ruff and pytest | Passed; 37 tests total |
| Fresh migrations and existing Phase 03 upgrade | Passed in isolated databases; accounts/profile/session survive |
| Validation | Title-only, all length limits, malformed/year-zero/newline months, date order, ongoing/end contradiction, server-managed fields |
| Concurrency | Sequential stale edit and two synchronized writers: one succeeds, one returns 409 |
| **AC-03** | Passed in backend tests and separate Alice/Bob browser sessions: Bob list excludes Alice's draft; known-ID GET/PATCH/DELETE return the same 404 as unknown IDs; direct frontend view/edit cannot bypass this |
| Chrome flow | Register/onboard, empty workspace, title-only create, reopen/edit, refresh, logout/login, API restart, delete Cancel and confirmed delete |
| Failure recovery | Network save failure retains text; invalid session supports in-editor sign-in and manual save; 409 retains text; load-saved Cancel preserves it |
| Private state | Locale switching preserves text/route; navigation and unload warnings; logout cancel/confirm; account change prevents cross-account submission |
| Duplicate submit | Double-click produced one PATCH |
| Delete accessibility | Cancel initially focused; Tab reaches Delete; Escape cancels; focus returns to trigger; 503 leaves dialog open with error |
| List failure | 503 displays an error rather than empty state; retry succeeds |
| Chrome EN/RU layout | Workspace/list/detail/editor at 375 and 1440 CSS px, verified 100% zoom; no horizontal overflow; screenshots reviewed |
| Keyboard/reduced motion | Visible 2px blue focus, editable fields in order, modal keyboard operation; zero-duration transitions under reduced motion |
| Firefox 158.0.1 | Separate headless profile: login, create, edit, reload, delete Cancel/confirm; EN/RU editor at 375/1440, no overflow |
| Docker | Both images rebuilt/start succeeded; subsequent api restart preserved draft and session; services left running |
| Preservation | Hashes unchanged for accounts migration, tokens.css, LandingPage.tsx, landing.css and .env; guest/ready landing actions and translated 404 checked |

Visual inspection caught the shared account link rule overriding the Edit button's
white label. A project-scoped CSS correction was rebuilt and the screenshots
recaptured. Shared Button/global tokens were not changed.

Firefox was driven with its installed [WebDriver BiDi endpoint](https://developer.mozilla.org/en-US/docs/Web/WebDriver/How_to/Create_BiDi_connection),
without adding application dependencies. The dedicated QA browser was closed.
Test accounts were separate from owner data; the test projects were deleted through
the UI. No existing user records, volumes or unrelated services were removed.

## Changed files

- Backend: `app/models.py`, `app/schemas.py`, `app/main.py`,
  `app/routes/projects.py`, `alembic/versions/0002_projects.py`,
  `tests/test_projects.py`, `tests/test_accounts.py` (expected table set).
- Frontend: `features/projects/ProjectForm.tsx`, `ProjectList.tsx`,
  `ProjectPages.tsx`, `ProjectDetail.tsx`, `ProjectDialog.tsx`,
  `SessionRecovery.tsx`, `types.ts`, `projects.css`.
- Integration: `features/workspace/WorkspacePage.tsx`, `app/router.tsx`,
  `app/AppShell.tsx`, `lib/api.ts`, `i18n/index.ts`.
- Copy: EN/RU `projects.json` and `account.json` under `frontend/src/locales/`.
- Documentation: `README.md` and this review. Temporary QA artifacts are ignored.

## Screenshots

Local ignored artifacts under `tmp/`:

- `phase04-{workspace,list,detail,editor}-{en,ru}-{375,1440}.png`
- `phase04-firefox-editor-{en,ru}-{375,1440}.png`

Representative captures: EN desktop editor (local-only: `tmp/phase04-editor-en-1440.png`),
RU desktop editor (local-only: `tmp/phase04-editor-ru-1440.png`),
EN mobile editor (local-only: `tmp/phase04-editor-en-375.png`),
RU mobile editor (local-only: `tmp/phase04-editor-ru-375.png`).

## Run and manually verify

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build web api
Start-Process 'http://localhost:5173/app'
```

Use one hostname consistently. Open `/register` or `/login`, finish onboarding,
then `/app` → Add project → Save draft → Edit → Save → refresh. Try only a title,
then separate summary/contribution paragraphs. Switch EN/RU with unsaved edits;
cancel leaving. Open two edit tabs and save both; explicitly reload the saved
version in the stale tab. Cancel Delete, then confirm it. Repeat with a second
account and a known project ID to check isolation. API schemas: `http://localhost:8000/docs`.

## Limits and stop point

No autosave or offline database: unsaved text exists only while the editor remains
open. Accepting discard/reload loses it. Browser/device crashes cannot recover it.
Manual retries after an indeterminate connection failure are not an idempotency
system. Pagination is offset-based, not a snapshot across concurrent changes.
Deletion is permanent. Safari, real mobile devices and screen readers were not
tested; Firefox checks are a smoke test, not the full Chrome failure matrix.

AC-01, AC-02, AC-04, AC-05 and AC-06 are **not passed**. Versioning here is only
groundwork for future extraction. Stop after Phase 04; no Phase 05 or full-MVP claim.
