# Phase 12C — job-detail hierarchy

Date: 2026-10-22. Presentation-only work on job detail. Owner visual approval is pending. All uncommitted Phase 12A/12B files, including the compact-navigation boundary below 1100px, match their start-of-task hashes. No commit or push was made.

## Changed files and layout

- `frontend/src/features/jobs/JobDetailPage.tsx`: groups the fictional-vacancy disclosure, title, employer, location/arrangement/level, freshness warnings and existing Save control in the header. Adds a ruled comparison summary using the existing `CoverageText` and `ComparisonScope` components and the already-loaded API response. Required and preferred coverage remain separate. Detailed comparison now precedes the overview in the DOM; on desktop it occupies the wider left column with the overview/source sidebar on the right. The original comparison anchor, filter/saved-list return context and exact evidence components remain intact.
- `frontend/src/features/jobs/jobs.css`: new rules are scoped beneath `.job-detail`. Compact metadata, header/action alignment, summary grouping and comparison-first columns use existing tokens. Location, arrangement and level move from the overview to the header rather than appearing twice. Role, employment type, complete description and source/date information remain in the overview. No catalog/saved-list selectors or shared control styles were changed.
- `frontend/src/locales/en/jobs.json` and `frontend/src/locales/ru/jobs.json`: one translated summary heading, “Comparison at a glance” / “Краткое сравнение”.
- `docs/PHASE12C_REVIEW.md`: this report.

`JobComponents.tsx`, `SaveJobButton.tsx`, API types, matching/bookmark services, routing, navigation and data-loading logic are unchanged. No extra API request populates the summary. Loading and failed reads retain the existing page-level handling; neither renders fabricated zero coverage. Empty requirement groups reuse the existing accurate no-tools wording. Scope/eligibility limitations, the missing-evidence explanation, nontechnical conditions, provenance and native source disclosures remain available. No evidence was collapsed merely to shorten the page.

## Before/after evidence

The representative vacancy is the seeded fictional `demo-python-backend`: Python Backend Intern / Стажёр Python backend, Steppe Sandbox demo organization, Astana, Hybrid, Intern. Its source explicitly has no original posting and retains the actual sample preparation date. The synthetic account had two current manually confirmed claims, Python and FastAPI, supported by the synthetic “Synthetic log API” project; Docker belonged to the teammate and had no confirmed claim. Coverage was 2 of 3 required tools and 0 of 2 preferred tools.

Before/after pairs use that same vacancy, original account/project evidence, unsaved bookmark state, `?q=Python&role=backend`, locale, 900px viewport height, 100% zoom and closed source disclosures. Both matched pairs were captured before the later state-test mutations. The position below is the first required-tool result row's document Y coordinate in CSS pixels, not an offer score or usability metric.

| Locale / viewport width | Before Y | After Y | Change |
| --- | --- | --- | --- |
| EN / 375px | 1816.0 | 1109.6 | 706.4px earlier |
| RU / 375px | 1945.6 | 1239.2 | 706.4px earlier |
| EN / 1440px | 700.0 | 844.0 | 144px later |
| RU / 1440px | 700.0 | 844.0 | 144px later |

The mobile comparison no longer follows the full overview/source block. Desktop adds a summary before the detailed rows, accounting for the later first row there; the full description remains alongside the wider comparison rather than above it. These are position measurements only, not measured conversion or usability improvements. At 768px, the first result was at Y=948px EN and Y=996px RU; no baseline comparison is claimed for that width.

## Actual verification

| Check | Result |
| --- | --- |
| Frontend lint, typecheck, production build | Passed. Existing >500 kB bundle warning remains. |
| Web image rebuild | `docker compose up -d --build --no-deps web` passed; API was not restarted. |
| Representative comparison | Required 2/3, preferred 0/2, Docker not found, exact authored Python/FastAPI evidence and manual provenance preserved. |
| Reading order and keyboard | Mobile comparison is before overview in DOM and geometry. Enter on Jump to comparison focused the existing target with a visible outline. Native source disclosure opened with Enter. |
| Evidence navigation | Project evidence → Back to comparison preserved catalog title/role filters and separately preserved `from=saved` / saved-list back navigation. Comparison response was unchanged by the round trip. |
| Bookmarks | Controlled 503 showed retry without false saved state. Real retry saved, refresh retained the bookmark, explicit removal worked. Zero eligible claims did not block a valid save. |
| Loading/read failure | Held read showed loading without summary numbers; controlled 503 showed the existing error. Retry restored the comparison. |
| Stale/expired vacancy | Browser-only stale response kept the warning near identity and Save enabled; expired response kept warning/restriction text visible and disabled a new save. Interceptions were removed afterward. |
| Requirement/provenance edge states | Controlled empty required/preferred groups showed no-specific-tools wording, never 0/0 or perfect coverage. Controlled AI/edited/sample provenance remained explicit; exact source text stayed inspectable by keyboard. |
| Actual removed/stale claims | Removing synthetic Python reduced required coverage to 1/3. Updating the synthetic source project made remaining FastAPI evidence stale; real API/UI reported zero eligible claims and 0/3. Empty-evidence guidance was visible and bookmarking succeeded. |
| Responsive inspection | EN/RU before/after at 375px and 1440px; after at 768px. All six required screenshots were saved and inspected, plus supplementary EN/RU captures. No horizontal overflow was observed in the checked after states. |
| 200% zoom | Actual Chrome zoom at physical width 1440 gave 720 CSS pixels and DPR 2. EN/RU empty-evidence summary was inspected, no horizontal overflow occurred, and comparison-anchor keyboard focus retained a 2px outline. Zoom restored to 100%. |
| Scope preservation | Prior Phase 12A/12B hashes matched. `git diff --check` passed. Catalog/saved-list components, global styles/tokens and shared controls were not changed. |

The focused local script completed six groups with zero page runtime errors and zero extraction requests. An initial test-only project update incorrectly included server-only response fields and received a 422; the local script was corrected to submit the existing edit contract, and the complete check passed on a fresh synthetic account/project. No application/backend change was needed for that test setup error.

Checks used the existing `scripts/check_extraction_ordering_server.py` helper on `http://127.0.0.1:5184`, with a new isolated database, synthetic accounts and the existing catalog seed command applied only to that database. The helper reported zero extraction creations, zero provider calls and zero live model calls. Normal owner records, `.env`, Docker volumes, Ollama and iz2 were untouched. The helper is stopped after verification; local artifacts are retained.

Stale/expired vacancy, empty requirement groups, AI/edited/sample provenance and failed HTTP responses were explicitly controlled browser responses, not newly sourced vacancies or persisted AI output. Removed/stale claim exclusion and bookmark persistence used the real existing API on synthetic data. Broad backend/model suites and the entire historical skill-review suite were not rerun. Real-source rendering remains supported by unchanged `JobSource`; no real external posting journey was tested. The unresolved Phase 11D concurrency-related 503 and live model defects remain unresolved and are not classified as harness issues by this work. This is not a complete screen-reader/device audit or owner approval.

## Local-only captures and checks

Required captures are ignored local artifacts, not repository-portable evidence:

- `tmp/phase12c-before-en-1440.png`
- `tmp/phase12c-after-en-1440.png`
- `tmp/phase12c-before-ru-375.png`
- `tmp/phase12c-after-ru-375.png`
- `tmp/phase12c-empty-evidence-ru-375.png`
- `tmp/phase12c-stale-vacancy-ru-375.png` — controlled stale-vacancy response.

Additional captures include before EN 375/RU 1440 and after EN 375/RU 1440/EN 768/RU 768. The state-test captures use the second synthetic verification account; they are not substituted for the original matched before/after pairs. No account passwords or session tokens are included in screenshots.

Local measurements/results: `tmp/phase12c-measurements.json`, `tmp/phase12c-state-results.json`. The local executable check is `tmp/phase12c-state-check.js`. It expects an authenticated isolated account with a current two-claim sample project whose ID is set as `window.__PHASE12C_PROJECT_ID__`; it deliberately mutates those synthetic claims/project and bookmarks, so it is not a general read-only production check.

## Preview and manual review

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app/jobs'
```

1. Sign in → Jobs → Python Backend Intern / Стажёр Python backend. The normal preview reflects that signed-in account's evidence; the screenshot account exists only in the isolated verification database.
2. Check demo disclosure, employer, compact location/arrangement/level and Save before the long description. Read required/preferred counts separately and the explanation of current confirmed evidence.
3. Use Jump to comparison. On mobile, required/preferred results and conditions appear before the full overview/source. Inspect project evidence and its provenance; open Supporting contribution when present.
4. Follow a project-evidence link → Back to comparison → Save. Check Saved feedback, refresh persistence and the return link to the original filtered catalog or saved list.
5. Repeat in English/Russian at 375px, 768px and 1440px. Use Tab/Enter for the anchor and source disclosures; inspect at 200% zoom and restore zoom afterward. Do not alter owner evidence just to manufacture a matching state; use the local synthetic captures for the documented example.

Stop after Phase 12C. No commit, push or deployment; owner visual review is pending.
