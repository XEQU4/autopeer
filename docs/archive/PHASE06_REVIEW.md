# Phase 06 — individual skill review, 2026-10-21

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Implemented project-level review and manual skill entry. Each confirmation is a
private, self-reported claim, labeled **Confirmed by you / Подтверждено тобой**.
No automatic approval, bulk confirmation, matching, jobs or full FLOW-01 acceptance.

## Behavior and persistence

- Confirm creates a claim from one suggestion. Edit requires name, category, context
  and a personal-use explanation, then **Save and confirm**. All edits require that
  explanation, including small wording edits; this deliberately avoids guessing
  whether a change introduces a different factual claim. Cancel changes nothing.
- Original AI wording, quotation and run remain unchanged. Corrected claims show
  the user's explanation as their source, with original AI material in source history.
- Remove rejects an unconfirmed suggestion or removes a confirmed claim. Restore
  returns either to pending. It never confirms. Removed/rejected identities remain
  reserved in that project, including original and subsequently renamed skill names.
  To reuse one, restore/edit the existing record rather than create a duplicate.
- Manual entry is available with no run, no suggestions, or a failed run. It records
  **Added by you**, personal-use text and the current project snapshot, without a
  fabricated AI run or quotation. It supports later editing/removal.
- Existing canonical aliases normalize equivalent names. Related tools remain
  separate. Project-specific identity rows associate repeated suggestions with the
  existing decision, including corrections and manual claims. Another project can
  independently use the same skill.
- SQLite writes acquire the project write lock before reading decisions. Expected
  review revision and project version prevent stale writes. UUID request receipts
  make retries safe; replay returns the current record without overwriting later
  actions. A reused UUID with a different payload returns a conflict.
- Confirmation and source freshness are separate. Any project version change
  conservatively marks existing claims as needing source review. Original snapshots
  stay intact. The source-review dialog shows the current saved text and requires
  explicit confirmation with authored personal use. Earlier source confirmations
  and immutable original AI evidence remain accessible. Old quotations are not rebased.
- Stale suggestion confirmation/edit is blocked in both API and UI. Current manual
  entry or explicit source review of an existing decision remains available.
- Project deletion cascades review records, identities and request receipts, alongside
  existing extraction data. Project state remains `draft` throughout review.

Additive migration: `0004_skill_reviews`. Tables: `skill_reviews`,
`skill_identities`, `skill_review_requests`. No edits to the first three migrations.
This is a small decision model with prior source snapshots, not a general audit system.

## API and future matching boundary

All routes enforce the authenticated owner and project scope:

| Route | Purpose |
| --- | --- |
| `GET /api/me/projects/{id}/skill-reviews` | Decisions and suggestion-to-review identity mapping |
| `GET /api/me/projects/{id}/skill-reviews/{review_id}` | One owned decision with provenance |
| `POST /api/me/projects/{id}/skill-reviews` | Explicit confirm/edit/reject/remove/restore/manual/revalidate command |
| `GET /api/me/projects/{id}/confirmed-skills` | Only active, confirmed, current-source claims |

Commands include `request_id`, `project_version`, `expected_revision` and either a
suggestion ID, review ID, or manual values. Existing origin/JSON/session protections
apply. Guessing another owner's project, suggestion or review ID does not authorize access.
Removal is an explicit soft-removal command, so reruns retain the decision.

`services/skill_reviews.py::eligible_claims` is the server-side selection boundary
for future matching. Pending, rejected, removed and stale claims are excluded.
It does not implement matching. Extraction history now supports an optional status
filter so even many failed recent attempts cannot hide the last successful analysis.

## UI

The project detail has Suggestions to review, Your confirmed skills, and collapsed
Previous analyses. Rejected/removed items have a separate collapsed disclosure.
Historical results are dated/read-only; fixture disclosure is retained. Technical
metadata and full analyzed text sit in details. Original quotations remain visible
on active suggestion cards. Clarification questions are optional guidance, not claims.
Empty-result copy is neutral in EN/RU and does not assume the user used a tool.

Existing Onest, colors, control styles and motion preferences are preserved. Dialogs
use native modal keyboard containment, Escape/Cancel and predictable focus return;
successful saves announce and focus the save status. The dialog language controls
preserve entered text. API errors and session recovery leave form state intact.

## Verification performed

- Backend Ruff: passed. Complete pytest suite: **93 passed in 29.81s**. Fourteen
  new review cases cover individual persistence, login, aliases, separate project
  evidence, rename identity, removal/restoration, stale sources, eligible selection,
  ownership, deletion cascades, duplicate retries and competing concurrent edits.
- AC-01: deliberately incorrect teammate-Docker output came from a **test double**.
  Rejection persisted across reads and new mocked runs, and Restore stayed pending.
  The honest Python-only demo fixture was not modified. No live hallucination was forced.
- AC-03: owner-scoped list/read, guessed review and suggestion IDs, all mutation
  actions including restore/removal, and project deletion were tested.
- AC-04: a successful new extraction after a project edit leaves earlier confirmed
  content/source intact and stale; explicit revalidation stores the new source and
  preserves the previous snapshot. Stale direct confirm/edit is rejected.
- Fresh database migration runs through the normal test fixture. Dedicated upgrade
  test migrates from `0003_extractions`, preserving account, session, project and
  fixture extraction, then confirms its suggestion after upgrading.
- Frontend ESLint, TypeScript and production build: passed. Vite still warns about
  a JS chunk over 500 kB (about 541 kB); this is a nonblocking existing build warning.
- AutoPeer API/web images rebuilt; migration applied to the existing named volume.
  Both services are running. No volume reset, `.env` overwrite, unrelated service
  stop, runtime/model change, commit, push or deployment.
- Browser used **actual saved Ollama / qwen3:4b / personal-evidence-v8 results**.
  Python confirmed using keyboard Enter, persisted through reload and actual logout/login.
  Real Python removal/restoration was also exercised; restoration remained pending.
- Cancel left the saved record unchanged. A deliberately intercepted HTTP 503 save
  demonstrated preserved typed input and no false saved claim. This is controlled
  browser failure evidence, not a live server outage.
- The omitted FastAPI skill was manually added in Russian to its existing saved
  project. A real logout while the form was open triggered sign-in recovery; the
  authored explanation survived, and retry saved exactly one manual claim. Refresh
  retained it. The original project text and failed semantic extraction stayed intact.
- A separate QA project, created through the real API, exercised the real UI manual
  flow and project edit. Its confirmed claim became stale and the eligible endpoint
  returned zero. The source-review dialog showed current text; explicit save made
  source version 2 eligible and retained version 1. Removal excluded it; Restore
  returned pending before another explicit confirmation. No extraction ran for it.
- EN/RU checked at 1440px and 375px, 100% browser zoom. Screenshots visually inspected.
  No horizontal overflow; visible review buttons had at least 48px height. A 375px,
  900px-high reduced-motion dialog retained readable 16px inputs and had no internal
  horizontal overflow. Keyboard opening, Escape, focus return and collapsed history
  were checked. Locale changes within an open dialog retained authored input.
- The seven pre-existing QA projects and all **54 extraction runs** were compared
  before/after and remained exactly equal. No live extraction was rerun. Private
  comparison snapshots live only under ignored `tmp/phase06-before.json` and
  `tmp/phase06-after.json`.
- Hashes confirmed unchanged `.env`, Ollama adapter, active prompt, extraction schema,
  demo fixture, global tokens and Compose configuration. No iz2 changes.

Browser smoke checks are not a comprehensive assistive-technology/device audit.
No new model-quality evaluation was performed. Confirmations remain self-reports.

## Screenshots

Actual cropped review regions, captured at the named viewport widths:

- EN review, 1440px (local-only: `tmp/phase06-review-en-1440.png`)
- RU confirmed, 1440px (local-only: `tmp/phase06-confirmed-ru-1440.png`)
- RU manual FastAPI recovery (local-only: `tmp/phase06-manual-fastapi-ru.png`)
- RU review, 375px (local-only: `tmp/phase06-review-ru-375.png`)
- Source review required (local-only: `tmp/phase06-source-review-required.png`)
- Additional EN review, 375px (local-only: `tmp/phase06-review-en-375.png`)

The source-review screenshot records the intermediate stale state before the explicit
revalidation check. It is not a fabricated or substituted AI result.

## Files changed

- `backend/app/models.py`, `main.py`, `review_schemas.py`
- `backend/app/routes/skill_reviews.py`, `routes/extractions.py`
- `backend/app/services/skill_reviews.py`
- `backend/alembic/versions/0004_skill_reviews.py`
- `backend/tests/test_skill_reviews.py`; expected-table lists in `test_accounts.py`
  and `test_projects.py`
- `frontend/src/features/projects/ExtractionSection.tsx`, `ExtractionResult.tsx`
- `frontend/src/features/projects/SkillReviewSection.tsx`, `SkillReviewEditor.tsx`,
  `review-types.ts`, `review.css`
- `frontend/src/features/projects/ProjectDialog.tsx`: optional explicit focus-return
  target for a successful save; Cancel keeps the existing focus behavior
- `frontend/src/i18n/index.ts`
- `frontend/src/locales/en/review.json`, `ru/review.json`, EN/RU `extraction.json`,
  and informal Russian session-recovery text in `ru/projects.json`
- `README.md`, this review; ignored screenshots/preservation artifacts under `tmp/`

## Run and manually verify

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build api web
Start-Process 'http://localhost:5173/app/projects'
```

Reviewing existing results and adding skills manually do not need Ollama running.
For a separately requested new extraction, use the existing dedicated AutoPeer
startup script documented in `docs/LLM_CONFIGURATION.md`.

1. Log in, open a project with a saved suggestion, Confirm one skill, then refresh
   and log out/in. Check its source and Confirmed by you label.
2. Edit the claim with personal-use context; cancel once, then explicitly save.
   Check original AI material in Source history. Try an existing skill/alias and
   confirm the duplicate is blocked without losing input.
3. Remove a suggestion or claim. Expand rejected/removed items and Restore. Confirm
   it is pending, not confirmed, until a separate explicit confirmation.
4. Open the existing FastAPI example (or a project with no analysis). Add a skill
   manually and check Added by you, authored source, and persistence after refresh.
5. Edit the project, then return to review. Check Needs source review. Open Review
   current source, inspect current text and explicitly save; old evidence remains.
6. Switch EN/RU inside a populated dialog, test Tab/Enter/Escape, and review at 375px
   with reduced motion. Expand a historical run and verify it is read-only.

Local check commands (from the repository root):

```powershell
Push-Location backend
..\.tools\uv\uv.exe run ruff check .
..\.tools\uv\uv.exe run pytest -q
Pop-Location
Push-Location frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
Pop-Location
```

## Remaining model limitations and stop

The active v8 prompt can omit explicit FastAPI use, ask a misleading Nginx question
after explicit non-use, and use “the author” in English explanations. These remain
unfixed and are described in `PHASE05_FIX_REVIEW.md`. Manual entry provides recovery;
it does not certify extraction accuracy. No matching, jobs or complete FLOW-01 claim.
No typography exception proposed. Stop after Phase 06 for owner review.
