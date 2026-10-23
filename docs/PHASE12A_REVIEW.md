# Phase 12A — project and skill-review hierarchy

Date: 2026-10-22. Baseline: `688af3e3b51919f9538de471a577c54e036ac444`; the starting working tree was clean. This implements the focused presentation work for audit finding P10-UX01, not a new PRD acceptance ID. Owner visual approval is pending. No commit or push was made.

## Visible changes and files

- `frontend/src/features/projects/ProjectDetail.tsx`: compact header with a primary catalog action, secondary Edit and subordinate Delete; personal contribution appears before, and separately from, project/team context. The former bottom-only catalog link is removed.
- `frontend/src/features/projects/SkillReviewSection.tsx`: a project-scoped review summary and catalog action precede evidence/history. Pending and confirmed sections sit beside each other on desktop and stack on mobile. Linked suggestions no longer repeat the same decision beside their review card. Individual actions, manual entry, evidence and provenance remain available.
- `frontend/src/features/projects/ExtractionSection.tsx`: analysis settings use a named disclosure, closed when runs exist and open for the initial analysis. Current processing, request errors and recovery actions remain outside it. Existing async ownership, ordering, history merging and mutation functions are unchanged.
- `frontend/src/features/projects/ExtractionResult.tsx`: compact current-run metadata moves into the existing analysis-details disclosure; exact source snapshots remain accessible. Questions, run errors and stale-source warnings stay visible. Fixture disclosure appears on actionable fixture suggestion/review cards as well as in analysis details.
- `frontend/src/features/projects/projects.css` and `review.css`: scoped alignment, spacing, source columns, review columns and mobile stacking. Global tokens, typography, shared controls and motion are unchanged.
- `frontend/src/locales/en/extraction.json`, `ru/extraction.json`, `en/review.json`, `ru/review.json`: translated settings label, project summary labels and guidance.
- `docs/PHASE12A_REVIEW.md`: this report.

The summary derives counts from existing loaded runs/reviews, without additional requests. Awaiting review includes current unreviewed suggestions and current pending reviews; a suggestion with a linked review is counted through that review only. Current confirmed excludes `needs_source_review`. Source-review totals include stale pending/confirmed reviews and stale unreviewed suggestions, excluding rejected/removed decisions. Counts describe items in this project, not deduplicated skills across all projects. Loading, reconciliation or read failure shows unavailable/loading text instead of invented zeroes. Catalog access remains available in every state; guidance explains that matching uses current confirmed evidence across projects and excludes pending suggestions.

## Actual validation

| Check | Result |
| --- | --- |
| Frontend `npm run lint`, `npm run typecheck`, `npm run build` | Passed on final source. Build retains the existing >500 kB bundle warning. |
| `docker compose up -d --build --no-deps web` | Passed; only web rebuilt/recreated. |
| Existing `scripts/check-skill-review.js` | Unchanged; all 14 assertions passed, zero browser errors, zero extraction requests. Controlled response ordering was preserved. |
| Focused state checks | All eight groups passed: keyboard/disclosure/dialog focus; fixture confirmation; restore-to-pending; stale counts; failed-save/locale draft retention; same-account recovery with explicit save; empty state; unknown counts after failed read. |
| Visual inspection at 100% | Before/after EN/RU at 375×900 and 1440×900 inspected. No horizontal overflow. Also inspected stale-source RU mobile and failed-save EN desktop. |
| Focused 200% browser zoom | EN/RU review overview inspected at 1440×900 physical viewport, 720 CSS-pixel width, device pixel ratio 2. No horizontal overflow; comparison button and labels fit. Keyboard focus-visible was also asserted. Zoom restored to 100%. |
| Clarification visibility | A browser-only controlled history response added a clearly synthetic question; asserted it stayed visible outside closed disclosures, then removed the interception. This was not a persisted or live model result. |
| Repository scope/data | Diff whitespace check passed. Existing normal-application data digest and `.env` hash matched the preceding recorded baseline. Backend, migrations, project form, shared controls and regression script have no changes. |

The regression covers held refresh versus confirm/remove/reject, old reads arriving after newer reads, failed-read recovery, uncertain saves, acknowledged saves followed by failed refresh, restore eligibility, and project/account cleanup. Its first attempt hit a missing fictional catalog fixture in the isolated database; after seeding that database with the existing catalog command, the full run passed. It was rerun successfully after presentation changes. The final CSS-only adjustment aligned desktop count numerals under longer Russian labels; lint/typecheck/build and visual inspection followed that adjustment.

Checks used synthetic accounts through existing APIs, the existing `scripts/check_extraction_ordering_server.py` helper at `http://127.0.0.1:5184`, and its separate local SQLite database. One explicitly labeled fixture extraction prepared the representative state; the helper reported one provider call and zero live model calls. The normal API, its database and provider configuration were not changed. Existing fictional jobs were seeded only into the isolated database for regression prerequisites. Browser-controlled failures were test injections, not production failure diagnoses.

The representative project was the supported authentication-log sample: personal Python work and a teammate's Docker work remained distinct. It had one pending fixture Python suggestion and one current manually entered SQL claim. Baseline counts were 1 awaiting / 1 current confirmed / 0 needing source review. Subsequent state checks deliberately changed only this synthetic project: confirm/remove/restore, source-version change, failed edit, session recovery and explicit revalidation. Stale totals were 0/0/2; explicit revalidation restored SQL to current, yielding 0/1/1. Failed saves and language switches preserved authored editor text. Reauthentication did not silently save it.

## Comparable measurements

Measurements use the same original saved project/version, pending fixture suggestion, manual confirmed claim, locale, 900px viewport height and closed secondary disclosures. Values are document coordinates in CSS pixels, rounded to one decimal. No viewport-height sections or hidden evidence were used.

| Locale / width | Page height before → after | Comparison action Y before → review action after | New header action Y |
| --- | --- | --- | --- |
| EN / 1440 | 2882 → 2130 | 2732.8 → 806.4 | 311.2 |
| RU / 1440 | 2970 → 2266 | 2820.8 → 806.4 | 311.2 |
| EN / 375 | 3738 → 3862 | 3553.6 → 1466.4 | 477.6 |
| RU / 375 | 4098 → 4225 | 3892.8 → 1572.0 | 477.6 |

The new review action is before long evidence/history, with an additional header entry. Mobile page length increased by 124–127px because the summary and honest matching guidance add content; shortening total length was not the objective. There was no user study and no conversion/usability metric is claimed.

These matched captures/measurements precede the later state mutations and final desktop numeral-alignment correction. The correction changes count alignment, not content or grid tracks. A separate final Russian desktop capture verifies it; it is not substituted for the matched baseline pair.

## Local-only evidence

All paths below are ignored local `tmp/` artifacts, not repository-portable evidence links. No account passwords or authentication responses are included in this report.

Required captures, saved and inspected:

- `tmp/phase12a-before-en-1440.png`
- `tmp/phase12a-after-en-1440.png`
- `tmp/phase12a-before-ru-375.png`
- `tmp/phase12a-after-ru-375.png`
- `tmp/phase12a-stale-source-ru-375.png`
- `tmp/phase12a-error-retention-en-1440.png`

Additional inspected captures: `tmp/phase12a-before-en-375.png`, `tmp/phase12a-after-en-375.png`, `tmp/phase12a-before-ru-1440.png`, `tmp/phase12a-after-ru-1440.png`, `tmp/phase12a-final-count-alignment-ru-1440.png`, `tmp/phase12a-zoom200-en-cdp.png`, `tmp/phase12a-zoom200-ru-cdp.png`.

The initial Playwright zoom screenshot attempts clipped or rendered blank. They are not evidence; the `-cdp.png` captures were taken directly through Chrome's screenshot protocol at actual 200% zoom and inspected successfully.

Results: `tmp/phase12a-measurements.json`, `tmp/phase12a-state-results.json`, `tmp/phase12a-final-regression-results.json`. The focused state script is `tmp/phase12a-state-check.js`; it is local, tied to this synthetic fixture/account state, and mutates that state. The unchanged repository regression remains `scripts/check-skill-review.js`; its screenshots are in `tmp/phase12a-regression/`.

## Visual review

From PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app/projects'
Start-Process '.\tmp\phase12a-before-en-1440.png'
Start-Process '.\tmp\phase12a-after-en-1440.png'
Start-Process '.\tmp\phase12a-before-ru-375.png'
Start-Process '.\tmp\phase12a-after-ru-375.png'
```

1. Sign in and open a saved synthetic project. No extraction is needed to inspect the hierarchy; use the captures for the exact fixture state, which lives in the separate test database rather than the normal app.
2. At 1440px and 375px, switch English / Русский. Check the compact header, secondary Edit/Delete, distinct personal contribution, review summary and comparison action above evidence/history.
3. Expand analysis settings/details and previous decisions. Check exact sources, provenance and fixture/stale notices where present; use Tab/Shift+Tab/Enter and verify visible focus.
4. Open manual skill entry, type unsaved synthetic text, switch language, then cancel with Escape. Check draft retention while open and focus return after cancellation.
5. Open the catalog from the summary, including on a project with no confirmed skills. At 200% browser zoom, check readable wrapping and keyboard access; reset zoom to 100% afterward.

## Limits and unchanged risks

Phase 11D's concurrency-related 503 observation remains explicitly unresolved. This phase does not establish its cause or classify it as a harness issue. Live model omissions, clarification grounding limitations and manual recovery requirements remain unchanged; fixture output does not prove live AI quality. No live inference, full backend suite or dedicated Phase 11B–11E regression rerun was performed. Their underlying forms/recovery/order algorithms were not changed. This was a focused project/review presentation check, not a complete accessibility audit. Landing, navigation, profile and job-detail layouts, frozen tokens, `.env`, Ollama and iz2 were untouched. No dependencies, migrations, deployment, data cleanup, commit or push were introduced.
