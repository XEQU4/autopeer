# Phase 07A — fictional catalog and deterministic comparison

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Implemented 2026-10-22. This slice connects individual skill review to a small
catalog and explainable requirement comparison. **All eight seeded vacancies and
employers are fictional demo data.** Saved jobs remain Phase 07B. Full FLOW-01
acceptance is not claimed.

## What changed

- Authenticated `/app/jobs` and `/app/jobs/:jobId` screens, Jobs navigation, and
  entry links from the workspace and project review. Source-project links offer a
  return to the comparison. Title search and role filters survive the round trip.
- Eight authored EN/RU examples: Python backend, frontend, QA, data analysis,
  SOC, junior security, DevOps and general IT with incomplete requirements.
  Each row and detail says “Demo vacancy — not a real opening” or its Russian
  equivalent. Employers explicitly say demo organization.
- Each record separates required tools, preferred tools and nontechnical
  conditions. Demo preparation date is **2026-10-22**; original URL, publication
  date and external check date are null. No recruitment, salary or availability claims.
- A ruled comparison gives requirements and project evidence priority on desktop;
  mobile stacks into one column. Original user text and canonical tool names are
  preserved across language changes. Extra sources and repeated excerpts expand
  through native keyboard-accessible disclosures.

## Matching boundary

`eligible_claims(db, owner_id, project_id=None)` extends the existing Phase 06
selector to owner-wide use. Both the project and review must belong to that owner.
Only confirmed claims whose source version equals the current project version
participate. Pending, rejected, removed and stale claims do not participate.

The service uses the existing canonical-name/alias functions. It deduplicates
normalized tool requirements within each required/preferred group. Python from
two projects counts once but retains both current sources. Manual and corrected
claims retain their authored explanation; reviewed AI claims retain their original
excerpt. Every source includes its project, version, confirmed usage description,
origin and any explicit fixture provenance. Self-confirmation is not external verification.

Exact/known-alias matches only:

- `matched`: current eligible evidence for that tool.
- `not_found`: a named tool has no eligible evidence.
- `unknown`: the authored requirement is vague or incomplete.
- `partially_related` remains in the response contract but is never emitted.

React Native/React, Java/JavaScript, SQL/PostgreSQL and FastAPI/Python stay distinct.
A Python claim does not assert advanced proficiency. Catalog authors should mark
unspecified capabilities or proficiency requirements as `kind: unknown`; only
an explicit bare tool belongs in `kind: tool`. No inference is made from raw
project text, a role, preferences, language, schedule or commercial experience.
Unknown requirements are excluded from the tool denominator and shown separately.
Empty groups show a limitation, never perfect coverage.

Comparisons are recomputed on each request, including return navigation and the
Refresh comparison action. No persisted matching cache, score, LLM call, embedding,
ranking or fuzzy inference is involved. Ordering is normalized English title + ID
(fallback to the original available title for a real single-language record).
It is fixed across users and UI languages, and disclosed as non-personalized.

## API, storage and freshness

- `GET /api/me/jobs?q=...&role=...`: available catalog and required/preferred counts.
- `GET /api/me/jobs/{job_id}`: comparison with only the caller's private evidence.
- Both require the existing opaque-cookie session and use existing no-store handling.
- Additive migration `0005_jobs` creates only `jobs`. There is no startup seed.
- Seed is explicit and insert-only by stable ID. Re-running preserves existing
  content and statuses, and never modifies project or review tables.

Validity is evaluated at read time using the UTC calendar date:

| State | Default catalog | Detail |
| --- | --- | --- |
| active | Included | Normal comparison |
| stale | Included, currency unconfirmed | Explicit warning |
| expired | Excluded | Expired warning; comparison remains inspectable |
| removed | Excluded | Unavailable / 404 |

An expiry date on or before today makes a non-removed record expired.
For real records marked active, a last check in the inclusive interval
[today minus 30 days, today] is current under this demo policy. Missing, future or
older dates yield stale. Explicit stale/expired/removed decisions are not reset
by dates or seeding. Setting active does not change the last-check date.

Demo preparation is never an external availability check. Real records require an
HTTP(S) source URL without embedded credentials. Their publication date may be
unknown, and their last-check date is shown separately. The UI renders a normal
original-posting link with a caveat, and the backend never fetches that URL.
No real vacancies were researched or inserted; the real-source branch was tested
only with an isolated reserved `example.test` URL.

## Start, seed and inspect

From PowerShell with Docker Desktop running and the existing environment configured:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build api web
```

Once http://localhost:8000/api/health responds successfully:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog seed
Start-Process 'http://localhost:5173/app/jobs'
```

A repeat seed is safe. Existing setup here inserted 8 rows, then 0.
To mark a local record stale and restore it:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend stale
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend active
```

The same command accepts `expired` and `removed`. It does not check an external
opening. Catalog and manual review do not require Ollama. No .env overwrite,
database reset, volume deletion, commit, push or deployment was performed.

## Checks performed

- Backend `uv run ruff check .`: passed.
- Backend `uv run pytest -q`: **117 passed**, including 24 catalog/matching cases.
  Covers AC-02, strict distinctions/aliases, two-project deduplication, current
  source versions, removals, manual provenance, owner isolation (AC-03), controlled
  freshness dates (AC-06), missing requirements, seeding and additive migration.
- Frontend `npm run lint`, `npm run typecheck`, `npm run build`: passed.
  Vite reports a non-failing chunk-size warning (main JS approximately 568 kB).
- Docker api/web rebuilt, migration head is `0005_jobs`. The live database's nine
  existing private tables had identical row counts and content digests immediately
  before/after migration. Seed and repeat seed also preserved every private table.
- Real Chrome browser at 100% zoom: EN/RU, 1440px and 375px. Screenshots inspected.
  Mobile catalog/detail scroll width equals 375px; body text remains 16px.
  Keyboard tab order reaches the role filter and search button, focus is visible
  (2px outline), Enter follows vacancy links and opens additional source disclosures.
  Reduced-motion mode uses 0ms transition tokens.
  New text/status colors on cream were checked: body 16.64:1, secondary 6.04:1,
  blue 5.42:1, success 5.50:1 and warning 4.85:1. No new palette colors were added.
- Live QA account: Python and manual FastAPI match; Docker is not found (2/3).
  Both FastAPI project sources are inspectable. Project review → filtered catalog
  → detail → Python source project → remove → return changed the comparison to 1/3.
  Restoring alone remained 1/3; explicitly confirming restored 2/3.
  The original QA decision was restored to confirmed, without changing its source.
- Actual empty catalog checked before seeding. A separate persisted QA account
  with no claims can browse all eight examples and receives no other user's sources.
  No-results/reset, unknown requirements and unavailable job states checked.
  Loading and HTTP 503/retry were checked with browser-only request interception;
  an API error did not display the no-skills state.
- The local status command made the Python example stale; a repeat seed inserted
  0 and retained stale. Its warning was captured, then its status restored to active.
- Real-source UI branch checked using a browser-only synthetic response with
  `https://vacancies.example.test/opening/1`. The normal link, unknown publication
  date, check date and caveat rendered. No external navigation/fetch and no catalog insertion.
- All substantive catalog/browser checks above ran while the verified AutoPeer
  Ollama process was stopped and port 11435 had no listener. Its prior running
  state was restored through the existing dedicated startup script afterward.
  No iz2 process, files or settings were touched.
- All 54 existing extraction runs, 31 suggestions, 9 projects and identity mappings
  remain unchanged after browser checks. The live QA review's explicit
  remove/restore/confirm actions added normal revision/request history; one empty
  QA account was added. No extraction was rerun.
- Hash checks confirm .env, provider/prompt/fixture/extraction schema files,
  global design tokens and compose configuration are unchanged.

## Screenshots

Required captures (local QA data, not committed):

- Catalog EN, 1440px (local-only: `tmp/phase07a-catalog-en-1440.png`)
- Comparison RU, 1440px (local-only: `tmp/phase07a-match-ru-1440.png`)
- Comparison RU, 375px (local-only: `tmp/phase07a-match-ru-375.png`)
- No confirmed skills, EN (local-only: `tmp/phase07a-no-confirmed-skills.png`)
- Stale example, RU (local-only: `tmp/phase07a-stale-job.png`)

Additional captures:
Catalog RU, 375px (local-only: `tmp/phase07a-catalog-ru-375.png`),
Comparison EN, 375px (local-only: `tmp/phase07a-match-en-375.png`).
The RU evidence-region capture (local-only: `tmp/phase07a-evidence-ru-375.png`) also shows
the mobile requirement text at its native width.
The no-skills screenshot captures the 1440×1100 viewport; others capture full pages.
The stale screenshot records the temporary QA status, now restored to active.

## Manual verification

1. Log in and open **Your projects → a reviewed project → Compare job requirements**
   (RU: **Ваши проекты → проект → Сравнить с требованиями вакансий**).
   Workspace and **Jobs / Вакансии** navigation also open the catalog.
2. Search **Python**, choose **Backend**, and open **Python Backend Intern /
   Стажёр Python backend**. With current confirmed Python/FastAPI, expect 2/3,
   Docker not found, preferred SQL/Git separate, and language/schedule below.
3. Open **Show 1 additional source / Ещё 1 источник**, when available. Follow a
   source project, remove its claim, choose **Back to comparison / Вернуться к сравнению**,
   and verify the next response. A second current source should keep a tool matched.
4. Return to catalog: search and role remain. Reset, then open the general IT
   example; it explains that no specific tools can be compared.
5. Switch English/Русский, reload, resize to 375px, and use Tab/Enter. Check the
   demo label, preparation date, focus and preserved original project text.
6. Use the stale command above, reload the detail, inspect the warning, then
   restore active. Re-run seed: it should insert 0 and preserve status decisions.

## Files changed

Backend:
`backend/app/models.py`, `backend/app/main.py`,
`backend/app/job_schemas.py`, `backend/app/catalog.py`,
`backend/app/data/demo_jobs.json`, `backend/app/routes/jobs.py`,
`backend/app/services/matching.py`, `backend/app/services/skill_reviews.py`,
`backend/alembic/versions/0005_jobs.py`,
`backend/tests/test_jobs.py`, `backend/tests/test_accounts.py`,
`backend/tests/test_projects.py`, `backend/.dockerignore`.
The two existing test files only update expected migration table lists.

Frontend:
`frontend/src/features/jobs/JobsPage.tsx`, `JobDetailPage.tsx`,
`JobComponents.tsx`, `useJobResource.ts`, `types.ts`, `jobs.css` in that directory;
`frontend/src/locales/en/jobs.json`, `frontend/src/locales/ru/jobs.json`;
`frontend/src/app/router.tsx`, `frontend/src/app/AppShell.tsx`,
`frontend/src/i18n/index.ts`,
`frontend/src/features/workspace/WorkspacePage.tsx`,
`frontend/src/features/projects/ProjectDetail.tsx`.

Other: `.gitignore` explicitly allows only the authored demo JSON within the
otherwise ignored data directory; `README.md`; this review. Private databases,
.env and local QA artifacts remain ignored. No dependencies or frozen styles changed.

## Remaining limits

Known Phase 05B `personal-evidence-v8` defects remain open: explicit personal FastAPI
use can be omitted with a redundant question; the alternate Nginx tutorial can
produce a misleading clarification; English output can use “The author.”
Manual confirmation makes this comparison possible but does not fix extraction.

This is a small exact-tool demo comparison, not proficiency assessment or job
eligibility verification. There is no real job feed, personalized ranking or
automatic external availability checking. No saved jobs, CV generation or application
submission is implemented. Stop after Phase 07A and await owner review.

