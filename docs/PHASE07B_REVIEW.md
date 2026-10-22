# Phase 07B — private saved jobs

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Implemented 2026-10-22. A signed-in user can save a vacancy from the catalog or
detail, revisit it under **Saved jobs / Сохранённые**, and remove the bookmark.
All eight vacancies remain fictional demo data. This phase does not claim full
MVP or FLOW-01 acceptance; the final integrated FLOW-01 review is next.

## Behavior and persistence

Migration `0006_saved_jobs` adds only `saved_jobs`: `owner_user_id`, `job_id`,
`saved_at`. The composite primary key enforces one bookmark per user/vacancy.
Foreign keys reference users and jobs. Soft-removing a vacancy preserves bookmarks.

| Endpoint | Behavior |
| --- | --- |
| GET /api/me/saved-jobs | Only the signed-in user's bookmarks; newest saved first, job ID ascending for ties |
| PUT /api/me/saved-jobs/{job_id} | Explicit idempotent save, preserving the original saved_at |
| DELETE /api/me/saved-jobs/{job_id} | Explicit idempotent removal of only that user's bookmark; 204 even if absent |

Ownership always comes from the existing opaque session, never a submitted owner
ID. Existing origin protection covers both mutation methods. Responses are no-store.
The saved-jobs prefix is separate from the dynamic job-detail route.

Save takes SQLite's write lock before validating status, following the existing
review-command pattern. Its no-op posting update changes no posting fields.
The unique constraint and insert-on-conflict behavior preserve the original date.
Delete is owner-scoped and never deletes or changes the vacancy.

Active and stale vacancies can be saved. A new save of an effectively expired
vacancy returns `job_expired`; nonexistent/removed vacancies return
`job_unavailable`. Repeating a save of an already-bookmarked expired vacancy
preserves that bookmark. Removed postings cannot be saved, including repeat PUTs;
their existing bookmark remains removable with DELETE.

| Later vacancy status | Saved page |
| --- | --- |
| stale | Retained with currency-unconfirmed warning |
| expired | Retained with expired warning; still removable |
| removed | Only stable ID, saved date, demo flag and null vacancy in the API; minimal unavailable row with an Unsave control in the UI |

Removed titles, descriptions, employers, source URLs, source dates and requirement
content are not returned. There is no active detail link for a removed posting.
Every fictional row, including an unavailable row, retains its demo disclosure.

Bookmarks contain no application status, matching snapshot or personal skill data.
Displayed counts are computed from the current Phase 07A eligible-claim selector
and matching service on every GET. Removing a claim or changing its source version
changes subsequent saved-job coverage without touching the bookmark.

## UI and navigation

- Reusable `SaveJobButton`: separate from the title link; text plus Lucide bookmark
  icon; aria-pressed and an accessible saved-state name describing removal.
- Pending requests disable the control. State changes only after a successful
  response. Failures show inline feedback and a retry of the same explicit
  operation. A lost response can be retried without reversing the intended action.
- Expired sessions use the existing password-based recovery dialog. Signing back
  in does not silently repeat the action; the user can retry explicitly.
- `/app/saved-jobs` reuses the catalog's extracted `JobRow` layout. It shows saved
  dates, current coverage where available, and the existing freshness/source labels.
- Removing the focused row moves focus to the next bookmark, the previous one
  when removing the last row in a nonempty list, or Browse jobs when empty. A live
  status announces removal. The announcement also follows EN/RU language changes.
- Catalog/detail responses carry the caller's saved boolean. One catalog lookup
  covers all cards; there is no per-card saved-state request or localStorage cache.
  Component state is keyed to the authenticated account, with the existing keyed
  account guard clearing it on account changes.
- Job data reloads on navigation, window focus and return to a visible tab.
  Request generations prevent a superseded GET from overwriting a completed local
  mutation. No state-management dependency, polling service or background scheduler.
- Saved detail links use the explicit `from=saved` marker. Back navigation selects
  only `/app/saved-jobs` or `/app/jobs` with encoded q/role filters; arbitrary return
  URLs are never used. Evidence → project → comparison preserves the marker.
- Existing Onest, palette, shared Button, focus and reduced-motion tokens are unchanged.

## Checks actually performed

- Backend `uv run ruff check .`: passed.
- Backend `uv run pytest -q`: **134 passed**, including 17 new saved-job cases.
  Tests cover uniqueness/original timestamp, repeated deletion, AC-03 ownership,
  auth/origin protections, status transitions, effective expiry, removed-content
  redaction, stable ordering, live claim changes, no-model operation, session/app
  restart persistence, and additive migration with accounts/projects/runs/reviews/jobs.
- Frontend `npm run lint`, `npm run typecheck`, `npm run build`: passed.
  The production build retains a non-failing main-chunk warning (about 579 kB).
- Docker api/web rebuilt; live migration head is `0006_saved_jobs`.
  Counts and content digests of all ten preexisting data tables were identical
  immediately before/after migration, including all eight catalog records.
- Actual Chrome, 100% zoom: EN/RU catalog/detail/saved flows at 1440px and 375px.
  Screenshots inspected. Catalog/detail/saved pages have no horizontal overflow
  at 375px. Bookmark controls use 16px text, 48px height and text/icons for state.
  Observed text/background is #141414 on white (18.42:1); keyboard focus is the
  existing blue solid 2px outline. Reduced-motion transition token is 0ms.
- Catalog → save → detail → Saved jobs → refresh → unsave completed. Saving did
  not navigate. Keyboard removal initially exposed a focus loss when the button
  became disabled; the implementation was corrected and both next-row and
  empty-state focus were verified afterward.
- UI logout/login and a real `docker compose restart api` preserved bookmarks
  and exact saved timestamps.
- HTTP 503 save/remove failures and delayed responses were exercised with
  browser-only interception: unsaved stayed false during save/failure, saved
  remained true after failed removal, and retry completed the intended action.
  Loading and list error/retry were also checked; errors never rendered as empty.
- A real session was invalidated through logout while the page remained open.
  The save action opened recovery, password login succeeded, and explicit retry saved.
- Two existing QA accounts were switched through the UI. The empty account
  initially saw none of the first account's bookmarks, saved Python with zero
  confirmed skills, then removed only its own bookmark. The first account's
  original Python bookmark and saved date were intact on returning.
- A second browser tab saved Frontend; the first tab reloaded its state through
  the focus handler. Catalog filters, saved-detail return, evidence/project return
  and rejection of an arbitrary `from=https://...` destination were checked.
- Temporary Python stale, Frontend expired and QA removed statuses were verified
  together. Removed QA had no detail link or posting content and could be unsaved.
  Removing expired Frontend disabled a new save on its detail page. **All three
  catalog statuses were restored to active afterward.**
- Substantive persistence/failure/account/status browser checks ran with the
  verified dedicated AutoPeer Ollama process stopped (no listener on port 11435).
  Its prior running state was restored afterward. No iz2 process or files touched.
- Final digests confirm existing users, profiles, 9 projects, 54 extraction runs,
  31 suggestions, skill decisions/identities/request history and all 8 job records
  remain unchanged after QA. Normal login/logout session changes and bookmark
  actions are the only live user-data changes. Two demonstration bookmarks remain
  on the established main QA account; the empty QA account has none.
- Protected-file hashes confirm .env, model/prompt/provider/fixture/schema files,
  authored catalog JSON, global tokens, shared Button and Compose configuration
  are unchanged. No extraction was rerun.

## Screenshots

Actual local browser captures, kept under ignored `tmp/`:

- Catalog saved, EN 1440px (local-only: `tmp/phase07b-catalog-saved-en-1440.png`)
- Saved jobs, RU 1440px (local-only: `tmp/phase07b-saved-ru-1440.png`)
- Saved jobs, RU 375px (local-only: `tmp/phase07b-saved-ru-375.png`)
- Empty saved list, EN (local-only: `tmp/phase07b-saved-empty.png`)
- Unavailable, expired and stale saved entries, RU (local-only: `tmp/phase07b-saved-unavailable.png`)

Additional: Saved EN 375px (local-only: `tmp/phase07b-saved-en-375.png`),
Catalog RU 375px (local-only: `tmp/phase07b-catalog-ru-375.png`).
The unavailable screenshot records temporary QA statuses, now restored. Captures
show the actual persisted state at capture time; later QA removals/resaves can
change saved dates.

## Exact PowerShell commands

For this existing configured checkout:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build api web
Start-Process 'http://localhost:5173/app/jobs'
```

No bookmark seed is needed. For a fresh database only, after API health is ready:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog seed
```

To inspect migration state or check restart persistence:

```powershell
docker compose exec api /app/.venv/bin/alembic current
docker compose restart api
Start-Process 'http://localhost:5173/app/saved-jobs'
```

The existing named volume and .env are preserved. A web restart alone does not
apply source changes; rebuild the image as above.

## Manual verification clicks

1. Log in → **Jobs / Вакансии** → **Save job / Сохранить** beside Python.
   The URL must stay on the catalog and the label become **Saved / Сохранено**.
2. Open its title; confirm saved state. Open **Saved jobs / Сохранённые**,
   refresh, log out/in, and check that it remains with the same saved date.
3. Open the title from Saved jobs → **Back to saved jobs / К сохранённым вакансиям**.
   Follow a project evidence link and return; the saved-list destination remains.
4. Activate **Saved / Сохранено** to remove it. No confirmation modal appears.
   With keyboard navigation, check focus moves to the next row or **Browse jobs /
   Открыть каталог** when the list empties. The catalog vacancy still exists.
5. Switch English/Русский and check the three screens at 375px. In another tab,
   save/unsave a job and return to the first tab; it reloads current state.
6. Optional local status check (save the job first), then restore immediately:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend stale
# Reload Saved jobs: currency-unconfirmed warning.
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend expired
# Reload: expired bookmark remains removable.
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend removed
# Reload: minimal unavailable entry; no posting-content/detail link.
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend active
```

## Files changed

Backend: `backend/app/models.py`, `backend/app/job_schemas.py`,
`backend/app/main.py`, `backend/app/routes/jobs.py`,
new `backend/app/routes/saved_jobs.py`,
new `backend/alembic/versions/0006_saved_jobs.py`,
new `backend/tests/test_saved_jobs.py`,
`backend/tests/test_accounts.py` and `backend/tests/test_projects.py`
(the latter two only add the expected migration table).

Frontend: new `SaveJobButton.tsx`, `SavedJobsPage.tsx`, `JobRow.tsx` and
`navigation.ts` under `frontend/src/features/jobs/`; updated `JobsPage.tsx`,
`JobDetailPage.tsx`, `JobComponents.tsx`, `useJobResource.ts`, `types.ts`,
`jobs.css` in that directory; `frontend/src/app/router.tsx`,
`frontend/src/app/AppShell.tsx`,
`frontend/src/locales/en/jobs.json`, `frontend/src/locales/ru/jobs.json`.

Documentation: `README.md`, this review. No dependency additions, frozen style
changes, database reset, volume deletion, .env overwrite, commit, push or deployment.

## Remaining limitations and next step

The catalog is fictional. Bookmarks express private interest only: no applications,
application-status tracking, notifications, CV generation, scraping or real-job import.
Cross-tab updates refresh on focus/visibility/navigation rather than being pushed live.

Known Phase 05B `personal-evidence-v8` defects remain open: explicit personal FastAPI
use can be omitted, the alternate Nginx tutorial can trigger a misleading clarification,
and English explanations can use “The author.” This feature does not tune or fix them.

Stop after Phase 07B. The next task is the final integrated FLOW-01 review; these
feature checks alone do not establish full MVP acceptance.

