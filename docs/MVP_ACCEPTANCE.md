# Integrated MVP verification — Phase 08

Historical results below retain their original date, migration and test counts.
Later audit findings and Phase 11A–11E fixes are indexed in
[Phase 11F](archive/PHASE11F_REVIEW.md); none of the Phase 08 results were rerun for that
documentation checkpoint. The Phase 11D concurrency-related 503 remains unresolved.
Fresh-machine setup instructions are complete, but clean-machine execution is not
yet validated. Current operation is documented in [Windows setup](WINDOWS_SETUP.md).

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

2026-10-22. **Verdict: ready for a local demo with stated limitations.**
The fresh-account journey reached a persistent saved vacancy through the actual
UI. Live extraction omitted a stated skill, so manual recovery was necessary.
This verifies the scoped local workflow, not broad model accuracy, owner approval,
deployment readiness, usability-research outcomes, or full PRD compliance.

## Actual first live outcome

A new isolated QA account registered from the landing, completed onboarding,
created and saved a project, and requested one live analysis in English at 1440px.
No owner account was used. Team summary and personal contribution were separate.

Personal contribution:

> I wrote Python scripts to parse authentication logs. I implemented an HTTP health endpoint using FastAPI. My teammate configured Docker.

The first result was **FastAPI only**, with `questions=[]`. Python was omitted;
Docker was not suggested. Provider **ollama**, model **qwen3:4b**, prompt
**personal-evidence-v8**, input version **1**. The browser action/result capture
took approximately 12.7 seconds; this is an observation, not a performance guarantee.

- FastAPI context: “Implemented an HTTP health endpoint”.
- Exact excerpt: “I implemented an HTTP health endpoint using FastAPI.”
- Confidence note: “Direct personal implementation statement with explicit tool name”.
- `evidence_level=self_reported`, `requires_confirmation=true` before review.
- No unsupported suggestion needed removal or correction in this particular run.
- FastAPI was explicitly confirmed. Python was manually added with the exact
  personal-use sentence, “I wrote Python scripts to parse authentication logs.”
- The actual comparison showed **Python and FastAPI matched; Docker not_found**:
  2 of 3 required tools, with SQL/Git preferred requirements and English/office
  conditions separate. The tool count is not a hiring probability.

The vacancy was saved, refreshed, and retained after UI logout/login. Returning
through the logo showed authenticated landing CTAs pointing to `/app`.
Evidence: first response including input and metadata (local-only: `tmp/phase08-first-live-result.json`),
[first-result screenshot](demo-evidence/phase08-first-live-result.png),
desktop journey (local-only: `tmp/phase08-desktop-journey.json`),
login persistence (local-only: `tmp/phase08-login.json`).

The first successful output was not rerun to obtain a better answer. A later,
deliberate outage check created one failed attempt on input version 2; it did not
replace or change the original output. The source was edited and revalidated on
mobile, so current FastAPI evidence is subsequently labeled as edited by the user.
The required desktop captures show the original version-1 review state.

## Acceptance evidence

These are the original PRD section 69 IDs, evaluated within the owner’s current
scope. “Pass” describes the stated scenario and method, not extraction accuracy.
All listed existing tests ran in Phase 08 as part of the complete backend suite.
Phase 09 only makes this evidence portable; these tests were not rerun in Phase 09.

| ID | Scenario | Method | Actual outcome | Evidence | Result |
| --- | --- | --- | --- | --- | --- |
| AC-01 | Reject an erroneous teammate-Docker suggestion; refresh and reprocess | API test with controlled Ollama test double | Rejection remains on subsequent reads and reprocessing; no approved Docker claim. Explicit restore returns to pending, not confirmed. | `test_skill_reviews.py::test_ac01_erroneous_teammate_docker_rejection_and_explicit_restore` | Pass |
| AC-02 | Reviewed Python/FastAPI versus required Python/FastAPI/Docker | Browser/live model followed by explicit manual recovery; API test | Python manual, FastAPI reviewed AI, Docker not_found; 2/3, evidence visible and nontechnical conditions separate. | [Comparison](demo-evidence/phase08-job-comparison.png); `test_jobs.py::test_ac02_current_python_and_manual_fastapi_without_llm` | Pass |
| AC-03 | Another account cannot read/change private projects, decisions, matching evidence or bookmarks | API tests in isolated databases | Guessed IDs and submitted owner values cannot select another owner; deleting one bookmark leaves the other account’s data intact. | Owner-scope tests in `test_projects.py`, `test_skill_reviews.py`, `test_jobs.py`, `test_saved_jobs.py` | Pass |
| AC-04 | Source edit retains decisions, requires review; reprocessing cannot overwrite them | RU 375px browser; API test with model test double for reprocessing | Both decisions remained confirmed but needed source review; coverage fell to 0/3. Explicit review of each current source restored 2/3. Prior snapshots and original output retained. API test separately verified a new version-2 analysis does not overwrite decisions. | Mobile evidence (local-only: `tmp/phase08-mobile.json`); source-review state (local-only: `tmp/phase08-source-review-ru-375.png`); `test_source_freshness_and_explicit_revalidation_preserve_snapshots` | Pass |
| AC-05 | Provider failure preserves project/results and offers retry; failed mutations show no success | Browser with actual dedicated-Ollama outage; API simulated timeout; browser HTTP 503 test doubles | Actual `provider_unavailable` persisted after reload, retry enabled, project remained version 2, both decisions and first output retained. Simulated timeout returned `extraction_timeout` without fabricated suggestions. Failed manual review retained input; failed save stayed unsaved; failed removal stayed saved. | Outage (local-only: `tmp/phase08-provider-outage.json`), screenshot (local-only: `tmp/phase08-provider-outage-ru-375.png`), UI failures (local-only: `tmp/phase08-ui-edge-cases.json`); `test_ac05_overall_timeout_preserves_project`, `test_no_questions_preserves_versions_and_history_on_failure` | Pass |
| AC-06 | Stale, expired and removed vacancies, including bookmarks | API tests with controlled dates/statuses; isolated browser response doubles | Stale/expired warnings retained bookmarks; removed entry revealed no posting content/detail link and remained removable. New expired saves rejected. | `test_ac06_real_freshness_controlled_dates`, `test_saved_status_transitions_preserve_interest_and_hide_removed_content`, `test_effective_expiry_prevents_save_even_when_stored_active`; browser rendering (local-only: `tmp/phase08-ui-edge-cases.json`) | Pass |

The AC-05 timeout was **simulated in an isolated API test**. The browser outage was
a real connection failure, not a real model timeout. Only the identity-checked
AutoPeer Ollama server was briefly stopped; the existing startup helper restored it.
No automatic provider/model/fixture fallback occurred. The current QA project
deliberately retains this failed attempt and its retry action as evidence.

## Explicit fixture and source-link boundary

The documented Compose fixture override was exercised in the actual app with a
second fresh QA account and the unchanged supported sample. Its prerecorded Python
result was confirmed, compared and saved: **1 of 3** required tools. No extra skills
were added. Disclosures remained visible in extraction, the confirmed card and
downstream comparison evidence, including after returning to live configuration.
See fixture journey (local-only: `tmp/phase08-fixture-journey.json`) and
fixture comparison (local-only: `tmp/phase08-fixture-comparison.png`).

The real-record external-link rendering branch was exercised only through an
isolated browser response double using `https://vacancy.example.test/phase08-synthetic`.
It rendered the conditional external action with `_blank`, `noopener noreferrer`
and the availability caveat. The fake record was never inserted into the database
or normal catalog, and the external URL was not represented as a genuine posting.
See branch result (local-only: `tmp/phase08-source-branch.json`) and
synthetic test capture (local-only: `tmp/phase08-synthetic-source-branch.png`).
**No real external vacancy journey was validated.** The eight shipped vacancies
remain fictional, dated examples without original-posting links.

## Startup, persistence and checks

- `scripts/start-demo.ps1 -NoBrowser` completed using Windows PowerShell, the existing
  dedicated Ollama installation, Compose build/start, bounded API readiness, model
  availability check, web proxy health, and insert-only catalog seeding: **0 inserted**.
  An initial health-probe failure was fixed by using `127.0.0.1` for script probes;
  the application URL remains `localhost` consistently for browser cookies.
  The final default command without `-NoBrowser` also completed and opened the app.
- Current database `alembic upgrade head` completed; `alembic current` reported
  **0006_saved_jobs (head)**. Existing fresh-database and upgrade-preservation tests passed.
- A normal `docker compose restart api` retained identical business-data digests;
  signed-in browser navigation, reviews, comparison and saved jobs still worked.
- Every preexisting business row was retained unchanged: 11 users/profiles, 9
  projects, 54 analyses, 31 suggestions, 4 decisions, 8 jobs and 2 bookmarks.
  The two isolated QA accounts added 2 projects, 3 runs (live, fixture, intentional
  failure), 2 suggestions, 3 decisions and 2 bookmarks. Normal session changes are
  excluded from the business-data digest comparison. No user data was deleted.
- `.env`, Compose files, prompt, provider, fixture, extraction schema, authored
  catalog, global tokens and shared Button hashes remained unchanged.
- Backend Ruff: **passed**. Backend pytest: **134 passed in 43.24s**.
- Frontend lint, typecheck and production build: **passed**. The existing
  approximately 579 kB main-chunk warning is non-failing; no bundle tuning was done.
- Actual Chrome at **100% zoom**, EN/RU at **1440px and 375px**: project entry,
  review, comparison, saved jobs and authenticated landing captured; no horizontal
  overflow. Screenshots were inspected, not inferred from build success.
- Russian mobile source review and save/remove/refresh worked. Unsaved project
  input survived locale switching. Explicit locale persisted across navigation/reload.
- Tab reached the 48px removal control with a visible blue 2px focus outline.
  Tab/Enter on the mobile jump moved focus to the comparison region with the same
  outline. Removing the only bookmark focused Browse jobs. Reduced motion used
  `--motion-normal: 0ms`; the landing had no running animations.
- No console or page runtime errors in the final 20-view matrix. Expected HTTP
  503 responses were deliberately injected only for mutation/list error checks.
  Saved-list error rendered retry rather than a false empty state.

Supporting records: layout matrix (local-only: `tmp/phase08-layout-checks.json`),
keyboard (local-only: `tmp/phase08-keyboard.json`),
preservation (local-only: `tmp/phase08-preservation-result.json`),
`tmp/phase08-before-restart.json`, `tmp/phase08-after-restart.json`,
`tmp/phase08-protected-before.json`, `tmp/phase08-startup.txt`.
Normal catalog statuses stayed active throughout; status rendering doubles and
isolated test databases did not mutate live vacancies. Live Ollama is restored;
web/api remain running.

## Screenshots and optional video

- [First live result, before review](demo-evidence/phase08-first-live-result.png)
- [Reviewed skills, EN desktop](demo-evidence/phase08-reviewed-skills.png)
- [Actual job comparison, EN desktop](demo-evidence/phase08-job-comparison.png)
- [Saved jobs, RU 375px](demo-evidence/phase08-saved-jobs-ru-375.png)
- [Fixture disclosure, EN desktop](demo-evidence/phase08-fixture-disclosure.png)
- Additional EN/RU desktop/mobile captures (local-only, not committed): `tmp/phase08-{project-entry,review,comparison,saved,landing}-{en,ru}-{1440,375}.png`.
- 12-second fixture revisit (local-only: `tmp/phase08-fixture-walkthrough.webm`): actual
  persisted fixture review → comparison → saved job. This is a read-only revisit,
  not a recording of registration or live AI inference. Playback metadata and a
  representative frame were checked in Phase 08. The video and other unselected
  artifacts remain under ignored `tmp/`; only the five PNGs above are committed.

## Focused changes and remaining limits

Saved jobs now says **Remove from saved / Убрать из сохранённых**; catalog/detail
retain Saved. Internal title links use a chevron. Russian navigation uses
**Твои проекты**. Repetitive comparison/bookmark copy is shorter while retaining
source, exclusion and self-report warnings. Mobile detail has an accessible
**Jump to comparison / Перейти к сравнению** anchor. No global design or landing
composition/motion changes, dependencies, backend behavior or migrations were added.

Changed source files: `frontend/src/features/jobs/{SaveJobButton,JobRow,SavedJobsPage,JobDetailPage}.tsx`,
`frontend/src/features/jobs/jobs.css`, `frontend/src/locales/{en,ru}/jobs.json`,
`frontend/src/locales/ru/projects.json`, `scripts/start-demo.ps1`, `README.md`,
this report and `docs/DEMO_GUIDE.md`.

Open model defects remain: explicit FastAPI use can be omitted; alternate Nginx
tutorial descriptions can trigger misleading questions; English explanations can
use “The author”. This run additionally demonstrated omission of explicit Python
use. Manual entry repairs the reviewed record, **not the model**. No prompt/model
tuning or broad accuracy evaluation was performed.

The demo has no real job feed, external availability validation, proficiency
assessment, employer verification, CV generation or application submission.
Gemini remains unimplemented. This phase did not add recommendation feedback,
account recovery, research results or deployment. Follow the [demo guide](DEMO_GUIDE.md)
and stop after Phase 08 for owner review.
