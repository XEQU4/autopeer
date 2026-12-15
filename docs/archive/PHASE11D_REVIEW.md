# Phase 11D — Reliable extraction-run ordering

Date: 2026-10-22. **P10-03 is resolved in the working tree.** This is a local
audit identifier, not a new PRD acceptance ID. Scope follows SKILL-02, SKILL-08
and AC-04: ordering must not change evidence or approve/overwrite user decisions.

Actual starting and final HEAD: `9da4ef7efc58df9848eb6835f7ca4002f4e7919d`,
branch `main`. Existing uncommitted audit and Phase 11A–11C work was preserved.
No staging, commit, push, deployment, cleanup or history rewrite was performed.

## Allocation and chronology

New migration `0008_extraction_run_order` follows the actual prior head,
`0007_project_creation_requests`. It adds `extraction_run_orders`, with:

- `creation_order INTEGER PRIMARY KEY AUTOINCREMENT`, allocated by SQLite;
- a unique `run_id` foreign key, deleted only when its extraction run is deleted.

An ORM `after_insert` hook creates the order row in the same database transaction
as a new extraction run, before inference begins. This covers supported ORM
creation paths as well as the route. A failed transaction leaves neither row.
Concurrent committed creations receive distinct integers; allocation follows
SQLite's serialized writes. It does not depend on UUIDs, wall-clock resolution,
response arrival or an application `MAX + 1`. Deleted committed order values are
not reused. Gaps are harmless; the number is internal chronology, not a count or
proficiency score.

An existing extraction request identity reuses its original run and order under
the unchanged owner/project/version/language contract. Inference completion,
failure and processing expiry never update creation order. Existing request
timeouts, write locking, UI busy guards and provider behavior are unchanged.

The additive `creation_order` integer is returned in run responses, including
nested review provenance. It is used for sorting and is not displayed in the UI.
Clients still cannot supply this value in an extraction-start request.

## Historical backfill and preservation

The migration inserts order rows from existing runs in ascending
`(created_at, id)` order. Reading the resulting integers descending preserves
the previous descending timestamp/UUID order, including historical ties.
**It does not reconstruct unknown historical creation chronology.** Newly
allocated orders sort after all migrated runs, even if the wall clock moves back.

The migration does not rebuild or rewrite `extraction_runs`, suggestions or
reviews. Original IDs, timestamps, snapshots, outputs, provider/model, prompt
versions and review relationships remain unchanged. It replaces the obsolete
timestamp-based history index with a project/owner/status filtering index;
the order table supplies its primary-key ordering and unique run lookup.

Isolated migration tests populate valid evidence using the current writer, remove
only later additive schema in that disposable database, snapshot the predecessor
tables, and upgrade again. This setup is necessary because the current extraction
writer requires the order table. Earlier migration files are unchanged. Existing
upgrade-test preservation assertions remain in place.

The normal demo was rebuilt and migrated to `0008_extraction_run_order`. Read-only
before/after hashes found all **289 preexisting business rows unchanged**. Its
58 historical runs all received order rows, their complete prior read ordering
matched its saved digest, and `PRAGMA foreign_key_check` returned no violations.
There were no processing runs before restart. Runtime hashes exclude sessions
and Alembic's revision row; isolated upgrade tests include session preservation.
No QA data was added to the normal demo during this phase.

## Latest overall, latest successful and frontend merging

The single history route serves both overall history and status-filtered reads.
All queries now order by descending `creation_order`, retaining owner/project
filters, status filters, limits and offsets.

- **Latest overall:** the most recently created applicable run, regardless of
  whether it is processing, succeeded or failed.
- **Latest successful:** the most recently created succeeded run, not whichever
  inference happened to finish last.

The frontend retains its separate latest-success request so successful evidence
can remain visible even outside the first history page. One small merge helper
deduplicates and sorts initial reads, POST results, polling and older pages by
persisted order. A delayed older result cannot move above a newer run, and a
delayed processing snapshot cannot replace an already observed terminal result.
Initial refresh merges with known results rather than discarding a newer POST.
Lifetime/read generations guard stale callbacks; a shared page generation keeps
superseded refresh/load-more responses from overwriting pagination metadata.

`SkillReviewSection.tsx` and its Phase 11A safeguards are unchanged. It continues
to show latest overall and latest successful separately when necessary, with
older evidence in history. No review action is issued by ordering or refreshing.
Layouts, tokens, translations, controls, fixture disclosures and authored content
are unchanged. Profile and project-creation implementation files are unchanged.

## Actual checks

| Check | Result |
| --- | --- |
| Backend Ruff | Passed. |
| Focused backend regressions and legacy upgrade cases | 59 passed. |
| Full backend suite | **160 passed in 41.51s**, including nine new ordering cases. |
| Frontend lint, typecheck and production build | Passed; existing Vite chunk-size advisory remains. |
| Actual frontend merge helper | Five focused assertions passed: ordering, retaining newer runs, terminal preservation/promotion and deduplication. |
| Fresh migration and predecessor upgrade | Passed in isolated databases; original evidence/review/session rows preserved, backfill ties and new-order continuation checked. |
| API/web rebuild and live migration | Passed; both AutoPeer services running; head `0008_extraction_run_order`. |
| Isolated browser regression | **Six checks passed**; zero page errors or live model calls. |
| Screenshots | Three inspected: current and failed EN at 1440px, processing RU at 375px; readable statuses/disclosures and older evidence retained. |
| Helper lint, JavaScript syntax, Git whitespace | Passed. |

Backend tests pin creation time to `2000000000` and deliberately decrease UUIDs.
Two sequential successful EN/RU runs return the later creation first in history
and `?status=succeeded&limit=1`. Further cases cover mixed statuses, older inference
finishing after newer inference, request replay while processing and after
completion, concurrent same/different request identities, stable pagination,
owner/project isolation, transactional rollback, database uniqueness and deletion
without order reuse. A confirmed review remains unchanged through reruns.

The browser used a fresh SQLite database and the actual production frontend on
`http://127.0.0.1:5184`. A verification-only server explicitly selected the named
fixture and controlled IDs, creation time, one failure and one held completion.
The normal demo's provider was never switched. Its `.env` hash is unchanged.

| Browser run | ID | Creation order | Timestamp |
| --- | --- | --- | --- |
| First | `ffffffff-ffff-4fff-8fff-fffffffffff1` | 1 | 1792666276 |
| Later | `eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2` | 2 | 1792666276 |

Immediate UI, history, latest-success and reload consistently selected the later
run. Replaying it did not allocate another order or call the provider again.
One-item pagination returned later then first. Failed run 3 and processing run 4
remained visible alongside successful run 2; after release, polling and reload
selected successful run 4. Earlier evidence stayed accessible. Exactly one
explicit review POST confirmed Python; its decision and revision 1 survived
all subsequent runs and reloads.

The isolated server was stopped after verification. Its disposable database and
sanitized evidence remain local-only under ignored `tmp/`, not repository links:
`phase11d-browser-results.json`, `phase11d-current-en-1440.png`,
`phase11d-failed-en-1440.png`, `phase11d-processing-ru-375.png`,
`phase11d-browser-2c1f3fc8-d591-48c2-99ea-ae26699a24a0.db`, row/order digests,
prior-file checks and `phase11d-merge-check.mjs`. Credentials were held in memory;
the report and screenshots contain no passwords, cookies or authentication output.

## Changed files

- `backend/app/models.py`, `backend/app/extraction_schemas.py`,
  `backend/app/routes/extractions.py`.
- `backend/alembic/versions/0008_extraction_run_order.py`.
- `backend/tests/test_extraction_ordering.py`.
- Table inventories in `backend/tests/test_accounts.py` and `test_projects.py`.
- Legacy migration fixture setup in `backend/tests/test_project_creation.py`,
  `test_skill_reviews.py`, `test_jobs.py`, `test_saved_jobs.py`. This includes a
  necessary test-only adaptation of Phase 11C; its application code is preserved.
- `frontend/src/features/projects/ExtractionSection.tsx`, `extraction-types.ts`,
  `extraction-history.ts`.
- [scripts/check-extraction-ordering.js](../../scripts/check-extraction-ordering.js)
  and [scripts/check_extraction_ordering_server.py](../../scripts/check_extraction_ordering_server.py).
- This report and appended P10-03 references in
  [the audit](../audit/PHASE10_AUDIT.md) and [the backlog](../audit/FRONTEND_BACKLOG.md).

## Rebuild and reproduce

With the existing local setup, PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build api web
docker compose exec -T api /app/.venv/bin/alembic current
docker compose ps

Set-Location backend
..\.tools\uv\uv.exe run ruff check .
..\.tools\uv\uv.exe run pytest
..\.tools\uv\uv.exe run pytest tests/test_extraction_ordering.py -q

Set-Location ..\frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

Normal demo: `http://localhost:5173/app/projects`. Open a saved project and expand
**Analysis details and source text** and its analysis history. A reload must keep
the same most recent creation selected. Do not run live inference to reproduce a
database-ordering defect; use the isolated fixture check below.

After the frontend build, start the isolated helper in a separate PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
backend\.venv\Scripts\python.exe scripts/check_extraction_ordering_server.py
```

Then invoke the available `mcp__playwright__browser_run_code_unsafe` tool with:

```json
{"filename":"D:/MyProjects/MyOwnProjects/autopeer/scripts/check-extraction-ordering.js"}
```

The script verifies the isolated server identity before creating synthetic data.
This is a Playwright MCP function, not an npm runner; syntax checking alone does
not execute the browser test. Optional screenshot configuration, supplied through
the same tool before running the filename:

```javascript
async (page) => {
  await page.evaluate(() => {
    window.__AUTOPEER_ORDERING_CHECK__ = {
      baseUrl: 'http://127.0.0.1:5184',
      artifactsDirectory: 'D:/MyProjects/MyOwnProjects/autopeer/tmp'
    }
  })
}
```

Use Ctrl+C in the helper terminal to stop only that verification server. Restart
it before repeating the regression: each process intentionally supports four
controlled creations and creates a fresh ignored database. Do not delete normal
volumes, replace `.env` or alter the existing Ollama installation.

## Remaining limits and stop

- Historical equal-time chronology remains unknown; migration preserves its
  previous deterministic tie order. The guarantee applies to newly created runs.
- An initial experiment with simultaneous POSTs through one shared TestClient
  returned 503 `service_unavailable` after waits consistent with SQLite contention. Independently entered
  clients against the same database passed simultaneous allocation and replay;
  held-processing replay and reversed completion also passed. Synchronous SQLite
  work in the async route may contribute to the shared-loop contention. A pre-change
  baseline was not run, so this is not claimed to be exclusively a harness issue
  or a proven preexisting defect. This phase guarantees committed-run ordering,
  not universal concurrent-request success; no broader async refactor was made.
- Offset pagination is tested on a stable dataset. It is not a snapshot across
  concurrent inserts; frontend merging removes repeated IDs.
- The browser check is narrow and uses explicit fixtures. It does not establish
  live-model accuracy, a full accessibility/device matrix or renewed MVP approval.
  Prior Phase 11A–11C browser suites were not rerun wholesale; their source and
  reports are preserved, and the full backend suite passed.
- P10-04/06/07 and unrelated UX work remain open. Existing live AI omissions,
  manual recovery, fictional vacancies and fixture limitations remain explicit.
  No prompt/model/configuration change, new dependency, iz2 change, data cleanup,
  deployment, commit or push. Stop after Phase 11D.
