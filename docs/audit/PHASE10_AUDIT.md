# Phase 10 — evidence-based MVP audit

2026-10-22. **The scoped journey works, including explicit manual recovery, but
recovery and asynchronous-state defects remain.** No Critical or High defect was
confirmed in this audit. This is a bounded local-MVP assessment, not exhaustive
security, accessibility, model-quality or production-readiness certification.

## Audited baseline and scope

- Repository: https://github.com/XEQU4/autopeer; origin fetch/push:
  `https://github.com/XEQU4/autopeer.git`.
- Branch: `main`. Actual and expected HEAD:
  `9da4ef7efc58df9848eb6835f7ca4002f4e7919d`.
- Commit: “Checkpoint local MVP demo with portable Phase 08 evidence.”
- Initial working tree and index were clean; no preexisting changes were discarded.
  This phase adds only this report and [FRONTEND_BACKLOG.md](FRONTEND_BACKLOG.md)
  outside ignored temporary artifacts. Nothing was staged, committed or pushed.
- Running containers matched the checkout byte-for-byte: 73 web files and 35 API
  files covering source, migrations, assets, configuration and lockfiles.
  Installed dependency contents and effective environment values were not exhaustively compared.
- No application source, dependencies, tokens, shared controls, prompts, models,
  seed catalog, startup configuration or original PRDs were changed.
  No services were restarted or stopped, no models downloaded, and iz2 was untouched.

Authority: `AGENTS.md`, [owner scope](../MVP_SCOPE.md), [frozen design system](../DESIGN_SYSTEM.md),
then PRD section 9, FLOW-01, SKILL-02, MATCH-03/04, sections 42–46/UX-03,
69 and 79.1. README, acceptance/demo/LLM guides, ADR-001/002, Phase 03–07B
reviews, Phase 08 acceptance and Phase 09 checkpoint/evidence notes were reviewed.
Future PRD modules, deployment and owner-deferred features are not defects here.
The landing display/motion exceptions are explicitly authorized in the design
system; they are not unauthorized changes to the application tokens.

All IDs beginning `P10-` below identify this audit's findings, **not PRD acceptance IDs**.

## Findings at a glance

| ID | Category | Severity | Status | Finding |
| --- | --- | --- | --- | --- |
| P10-01 | Form recovery | Medium | Confirmed, browser + code | Expired-session profile save loses unsaved edits. |
| P10-08 | Asynchronous UI state | Medium | Confirmed, controlled browser response order | Older review reads can reverse the displayed decision after a saved change. |
| P10-02 | Mutation recovery | Medium | Confirmed, lost-response browser diagnostic | Retrying committed project creation produces duplicate drafts. |
| P10-03 | Extraction chronology | Medium | Confirmed, isolated database + consumer code | Same-second runs can select an older analysis as latest. |
| P10-04 | Reproducibility | Medium | Confirmed documentation/code gap | Fresh-machine live-runtime/model provisioning is undocumented. |
| P10-UX01 | Design/usability | Medium | Confirmed layout observation | Review length and action placement bury the transition to comparison. |
| P10-K01 | Known model limitation | Medium | Confirmed historical evidence; fresh omission reproduced | Explicit skills can be omitted; tutorial questions remain unreliable. |
| P10-05 | Recovery feedback | Low | Confirmed, browser + code | A successful decisions reload leaves the prior error displayed. |
| P10-07 | Keyboard accessibility | Low | Confirmed, browser + code | Invalid collapsed dates are revealed without moving focus. |
| P10-06 | Documentation | Low | Confirmed | Current guides contain contradictory historical checkpoint claims. |
| P10-UX02 | Design preference/usability | Low | Confirmed measurement | Mobile navigation consumes a large initial screen region. |

Medium reflects meaningful friction with available recovery/workarounds. The
confirmed backend decision is not lost in P10-08; P10-01 loses unsaved input, not
persisted records. Neither is evidence of cross-user exposure.

### P10-01 — Profile edits disappear on an expired-session save

**Evidence:** `frontend/src/features/profile/ProfilePage.tsx:14,47` holds values
only in component state and uses the default unauthorized behavior.
`frontend/src/lib/api.ts:25` dispatches unauthenticated;
`frontend/src/app/AuthProvider.tsx:23–29` clears the user;
`frontend/src/app/AccountGuard.tsx:17` redirects and unmounts the form.

**Reproduction:** In a fresh QA account, open Profile, change the name and add a
target role. Invalidate only that session through logout in another tab/request,
leaving the edited form mounted; then Save changes. The browser went to login.
After login, the saved original name returned and the extra role was unchecked.
This used real session invalidation; it did not wait seven days for wall-clock expiry.

**Expected / actual:** Same-account recovery should preserve unsaved input.
Instead, the form is removed before recovery. **Impact:** the user must re-enter
changes. The project editor's equivalent session-recovery check retained its text
and saved successfully after explicit sign-in/retry.

**Smallest fix:** Reuse in-place same-account recovery for profile writes, suppress
the automatic redirect for that operation, and preserve values in memory.
**Verify:** EN/RU field retention through 401, sign-in and explicit retry; genuine
account changes must not submit another account's draft.
**Capture:** edited Profile, redirect to login, Profile after login.
Local-only: `tmp/phase10-profile-{before-expiry,expiry-redirect,after-relogin}.png`.

### P10-08 — An older read overwrites a completed review decision in the UI

**Evidence:** `frontend/src/features/projects/SkillReviewSection.tsx:26–41`
accepts any completed load while mounted. Lines 51–60 update the successful
mutation and reload, without invalidating older reads.

**Reproduction:** Hold one initial decisions GET after fetching its confirmed-state
response; let another initial GET render the screen. Remove Python through the
real API, then wait for the following GET and the enabled Restore control, proving
the mutation's awaited reload completed. Release the held response. The UI changed
back to Confirmed by you, while a fresh API read returned `decision=removed`.
StrictMode/initial run loading supplies
overlapping reads in the current Vite demo. Timing was deliberately controlled;
this was not a naturally occurring network incident.

**Expected / actual:** Older data should not replace a later acknowledged decision.
It currently can. **Impact:** misleading status and obsolete controls invite
repeated review; persisted removal and matching exclusion remain correct.

**Smallest fix:** Introduce read generations and invalidate superseded loads on
mutation/unmount, following the existing job-resource approach where suitable.
**Verify:** out-of-order reads across confirmation, rejection and refresh cannot
roll back displayed state; backend and UI agree.
**Capture:** completed removal followed by the falsely confirmed card, plus a
sanitized fresh read showing removed. Local-only:
`tmp/phase10-review-old-response-after-removal.png`.

### P10-02 — A lost successful creation response makes retry create a duplicate

**Evidence:** `backend/app/routes/projects.py:43–51` creates a new project for each
POST; `frontend/src/features/projects/ProjectForm.tsx:63,84–94` prevents overlapping
clicks but sends an unkeyed new POST on a later retry.

**Reproduction:** On a new title-only QA project, intercept the creation POST using
Playwright `route.fetch()`, allowing its real 201 commit, then `route.abort('failed')`.
The UI retained its title and offered retry. Save again. A settled list read and
screenshot showed two distinct project IDs with the same diagnostic title.
This is an intentionally simulated lost response, not an ordinary double-click failure.

**Expected / actual:** Retrying the same creation intent should return its saved
project. It creates a second record. **Impact:** duplicate drafts and an uncertain
save outcome; the first draft is not lost.

**Smallest fix:** Stable owner-scoped creation request identity reused until the
outcome is known; idempotent server receipt. Do not deduplicate independent projects
by equal title/content.
**Verify:** lose a committed response, retry, and assert one record/the original
ID; separately intended creations still work.
**Capture:** retained-input error and the duplicate project rows.
Local-only: `tmp/phase10-create-response-lost.png`, `tmp/phase10-create-duplicates.png`.

### P10-03 — Same-second extraction chronology uses random UUID order

**Evidence:** `backend/app/models.py:18–19,88,102` uses whole-second timestamps and
random UUIDs; `backend/app/routes/extractions.py:124` sorts by creation time then
descending ID. `frontend/src/features/projects/SkillReviewSection.tsx:75,135,144`
uses the first successful run as current and others as read-only history.

**Reproduction:** An isolated migrated SQLite database, exact fixture mode,
controlled same-second clock and valid reverse-ordered IDs received EN then RU
runs. Both succeeded. History and `?status=succeeded&limit=1` returned the older
EN run first. No live inference, owner data or runtime configuration was involved.

**Expected / actual:** The later run remains current after refresh. UUID ordering
can select the earlier one instead. **Impact:** current language/content and
review controls may move to the wrong run. History and reviewed claims remain stored.

**Smallest fix:** Persist a monotonic run order and apply it consistently to history
and latest-success queries, preserving old evidence.
**Verify:** same-second sequential runs with reverse UUID order, success/failure
combinations and refresh. The existing history test checks count, not this order.
Local-only diagnostic: `tmp/phase10-ai-ordering-diagnostic.py` and
`tmp/phase10-ai-ordering-result.json`. The selection defect was reproduced at API
level; its UI consequence was traced in code, not separately rendered with those fixtures.

### P10-04 — A fresh machine has no complete live-model setup procedure

**Evidence:** `README.md:99–107` directs new checkouts to
`docs/LLM_CONFIGURATION.md:59–67`, which assumes already-installed copies of
ignored runtime/model files. Lines 83–86 prohibit downloads in ordinary operation.
`scripts/start-demo.ps1:23` calls the helper without path arguments;
`scripts/start-existing-ollama.ps1:10–11,23–27` requires existing paths.
`.gitignore:24` intentionally excludes `.tools/`.

**Reproduction / status boundary:** Follow the written live-demo preparation on a
machine with Git/Docker but no Ollama/cache: the prerequisite acquisition step is
missing. This gap is confirmed by documentation/code inspection; an actual clean
machine was **not** provisioned or launched.

**Expected / actual:** Another operator can prepare the documented live demo.
Currently that path assumes files already obtained elsewhere. App-only and explicitly
labeled fixture operation remain documented alternatives.
**Impact:** live-demo handoff depends on workstation knowledge.

**Smallest fix:** Document a deliberate, separate provisioning/transfer procedure,
dedicated paths/port/cache, exact model identification and readiness verification.
Keep routine startup non-downloading and independent of iz2.
**Verify:** a clean isolated Windows checkout with separate data/ports, without
using the original workstation's runtime/cache. No such download was attempted here.

### P10-05 — Review read recovery leaves a false save error

**Evidence:** `frontend/src/features/projects/SkillReviewSection.tsx:26–35,72–73`.
The load success sets data but does not clear the error.

**Reproduction:** Return browser-only 503s for the initial skill-reviews GETs,
restore normal responses, then click Refresh saved decisions. A real 200 loaded
the confirmed card, while “The save could not be confirmed” remained.
**Expected / actual:** The recovered load error should disappear; its message also
incorrectly describes a save. **Impact:** unnecessary retry/confusion.

**Smallest fix:** Distinguish load errors from unresolved mutation outcomes and
clear only the recovered error.
**Verify:** read 503→200 clears its alert; failed saves still retain values and
accurate recovery instructions in EN/RU.
Local-only: `tmp/phase10-review-recovered-error.png`.

### P10-07 — Collapsed invalid dates open without receiving focus

**Evidence:** `frontend/src/features/projects/ProjectForm.tsx:76–78,118` attempts
focus before the render opens the invalid field's details section.

**Reproduction:** Enter reversed start/end months on a new project, collapse
Optional details, and Save draft. The section opened with `end_month-error`;
`document.activeElement` remained the Save draft button.
**Expected / actual:** Expose and focus the invalid field; only exposure happens.
**Impact:** keyboard users must locate the correction themselves. Input is retained
and invalid dates are not saved.

**Smallest fix:** Focus the invalid field after the section's opening render.
**Verify:** keyboard submission in EN/RU focuses end month and exposes its associated
error. Local-only: `tmp/phase10-optional-error-focus.png`.

### P10-06 — Current guides retain contradictory historical instructions

**Evidence:** `README.md:501–505` says there are no commits/remotes/push;
lines 533–541 describe initial repository creation; 543–547 stop at Phase 07B and
defer integrated verification. These contradict README lines 3–10 and actual Git.
`docs/LLM_CONFIGURATION.md:173–174` says approved skills/jobs are absent and Phase
06 is future work.

**Reproduction:** Read the current Source control section and active model guide.
**Expected / actual:** Operating instructions describe this checkpoint; unmarked
older statements contradict it. **Impact:** confusing handoff/setup advice.

**Smallest fix:** Update or clearly scope the historical sections while preserving
genuine AI/fixture limitations.
**Verify:** compare statements with Git history/remotes and implemented review/jobs.
No documentation outside the two audit deliverables was corrected in this phase.

### P10-UX01 / P10-UX02 — Layout improvements, separate from broken behavior

Full finding fields, source references and ordered proposals are in
[the frontend backlog](FRONTEND_BACKLOG.md#design-and-usability-proposals).

**P10-UX01:** Medium, confirmed usability observation. `ProjectDetail.tsx:51`
places comparison after all extraction/review content. The RU two-current-claim
page was 4,220px tall at 375×812; the desktop two-claim capture was 2,469px tall.
A later EN one-current/one-removed state was 3,464px tall, with comparison at
document Y=3,279. These are different states, not a language-only comparison.
Expected a visible next action near review progress; actual placement requires
a long scan. Propose an additional comparison action beside that progress, followed
by consolidation of repeated metadata/instructions. Verify discoverability with a
new user while preserving quotes, attribution, status, provenance and history.

**P10-UX02:** Low, confirmed design preference/measurement. The authenticated header
was 209px high at 375×812 in EN/RU, roughly a quarter of the viewport.
`AppShell.tsx:101`, `styles/account.css:59` keep all destinations visible and wrapped.
No unreachable link or overflow was observed. A compact secondary-navigation
disclosure is a proposal, not a demonstrated superior design. Verify route-finding,
keyboard/focus behavior and touch targets before accepting it; never shrink tokens
merely to fit more links.

### P10-K01 — Known semantic extraction limitations remain open

**Category:** known model quality. **Severity:** Medium. **Status:** confirmed;
a new first-result smoke test reproduced Python omission, while FastAPI omissions
and misleading Nginx tutorial questions remain historical documented findings.

**References:** `docs/PHASE05_FIX_REVIEW.md:43–52`,
[Phase 08 acceptance](../MVP_ACCEPTANCE.md#actual-first-live-outcome),
`backend/app/extraction_schemas.py:134–146`, and
`backend/app/services/extraction_prompt.py`.

**Reproduction:** Save the fixed personal contribution below and request one
English extraction using ollama/qwen3:4b/personal-evidence-v8. The actual first
Phase 10 result returned FastAPI only and no questions. A future model call is not
guaranteed to produce the same omission; do not rerun until a preferred answer appears.

**Expected / actual:** Both explicitly described personal tools should be suggested,
without attributing teammate Docker. Python was absent; Docker was correctly absent.
A valid schema and exact quotation do not establish semantic completeness or correct
personal attribution. The existing controlled teammate-Docker test intentionally
demonstrates the need for human rejection; it is not a newly observed live hallucination.

**Impact:** users must notice omissions and supply manual evidence; some tutorial
questions can wrongly imply unreported implementation. The current explicit-review
boundary limits harm but does not fix the extractor.

**Smallest reasonable follow-up:** Keep manual recovery and honest labeling now.
Any extractor change needs a separately authorized, fixed-case semantic evaluation
covering explicit tools, teammate work, negation and tutorials; no sample-specific
patch or automatic approval. **Verify:** first results with provider/model/prompt
recorded, negative attribution cases and unchanged explicit-review guarantees.
Manual recovery is not evidence that model accuracy improved.

## Fresh synthetic journey and actual AI result

One new account completed landing → registration → onboarding → project → live
analysis → individual confirmation/manual recovery → comparison → save → refresh
→ logout/login → removal/resave. No personal owner account was used.

The saved input was:

| Field | Exact value |
| --- | --- |
| Title | Phase 10 authentication-log analysis |
| Summary | Our team built a tool for examining authentication logs. |
| Personal role | Python developer |
| Personal contribution | I wrote Python scripts to parse authentication logs. I implemented an HTTP health endpoint using FastAPI. My teammate configured Docker. |

The **only live extraction requested in Phase 10** succeeded:

- Provider `ollama`; actual/requested model `qwen3:4b`;
  prompt `personal-evidence-v8`; English; input version 1.
- Run `ccaa6a42-ec1b-4022-9a4e-cef12d48f09e`.
- FastAPI, category `framework`, context “Implemented an HTTP health endpoint”.
- Exact excerpt: “I implemented an HTTP health endpoint using FastAPI.”
- Confidence note: “Direct personal implementation statement with explicit tool name”.
- `evidence_level=self_reported`, `requires_confirmation=true`, `questions=[]`.
- Stored creation/finish timestamps differ by eight seconds; this is coarse
  run timing, not a throughput or latency guarantee.

FastAPI was explicitly confirmed. Python was manually added using its exact
personal-use sentence. The real comparison showed **2 of 3** required tools,
with Docker not found; SQL/Git preferred and English/office conditions stayed
separate. Fictional Steppe Sandbox, Astana and the sample preparation date were
visible, with no invented original-posting action.

Editing the QA summary created version 2. Both existing decisions remained but
required source review, and comparison fell to **0/3**. Explicit per-skill
revalidation restored **2/3**. Removing Python reduced it to **1/3**. Explicit
restore returned Python to pending; subsequent confirmation returned the stored
decision to confirmed. A final controlled removal reproduced P10-08 after waiting
for the successful mutation and its reload: the backend retained removal while
an older response displayed confirmation. The final stored state has FastAPI
confirmed and Python removed. All changes were confined to the new synthetic account.

Project text survived locale switching, the discard confirmation and same-account
session recovery. Manual-entry text survived a dialog locale switch.
A saved vacancy survived refresh and real logout/login; removal was reflected on
detail, and removing the final bookmark focused Browse jobs. It was resaved for
the synthetic account. Existing data was not cleaned up.

## Coverage and acceptance evidence

| Area | Method actually used in Phase 10 | Result and boundary |
| --- | --- | --- |
| Baseline/runtime | Git inspection; read-only 108-file container/check-out hashes | Expected commit, clean initial tree; browser served matching source. |
| FLOW-01 | Actual fresh-account browser journey, one live result | Completed using explicit manual Python recovery; not a model-accuracy pass. |
| AC-01 | Existing controlled-model API test rerun | Erroneous teammate-Docker rejection survives refresh/reprocessing; restore is pending. No new live Docker-error claim. |
| AC-02 | Actual UI plus existing API test | Current reviewed Python/FastAPI → 2/3; no hiring percentage. |
| AC-03 | Existing isolated ownership tests rerun; request-path/code trace | Project/extraction/review/matching/bookmark isolation covered. Not a penetration test. |
| AC-04 | Actual QA source edit/revalidation; existing reprocessing test | 2/3→0/3→2/3; history and decisions retained. No second live analysis requested. |
| AC-05 | Existing isolated timeout/failure/history tests rerun | Simulated provider failures preserve data. The real Phase 08 outage is historical evidence and was not repeated. |
| AC-06 | Existing controlled-date/status tests; isolated deletion probe | Stale/expired/soft-removed behavior passes within scope; physical deletion has the different behavior below. |
| Session loading/recovery | Normal browser load; browser-only auth GET 503 then real retry; real QA logout invalidation | Auth retry restores workspace. Project recovery retains text; Profile fails P10-01. Wall-clock expiry covered by API tests. |
| Forms/mutations | UI locale/discard/recovery; controlled lost POST response; existing concurrency tests | Most retention works; duplicate create P10-02 and date-focus P10-07 confirmed. |
| Review state | Real confirms/manual/revalidate/remove/restore; controlled old GET and 503 | Persisted decisions correct; UI defects P10-05/P10-08. |
| Atomicity/migrations | Entire existing suite; extra new migrated SQLite probe | Six migrations/fresh seed; duplicate-skill conflict returns 409 and rolls back review, source history, identities and receipt rows. |
| Restart/persistence | Existing new-app/reconnect/migration tests rerun; browser refresh/login | No Docker restart this phase. Phase 08 container-restart result remains historical. |
| AI boundary | Adapter/prompt/schema trace; strict validation tests; one live smoke | Schema/quotation validation distinct from semantics; no fallback/cloud call/tuning. |
| Matching | Actual claim eligibility changes; existing alias/filter/ownership tests | Only current confirmed claims; required/preferred/conditions and honest counts separate. |
| Fixture/original source | Exact-fixture tests and provenance/source code trace; committed Phase 08 evidence | No actual fixture-mode browser journey or real external listing re-tested this phase. All eight normal jobs are fictional. |
| Frontend EN/RU | Actual Chrome 1440×1000 and 375×812; screenshots inspected | Representative project/review screens in both languages/sizes; landing, comparison and saved screens sampled; no broad repeated matrix. |
| Keyboard/contrast/motion | Actual dialog/bookmark/anchor keys, computed colors, running browser motion observations | Working checks and P10-07 below; not a comprehensive accessibility certification. |
| Reproducibility/secrets | Tracked inventory, text-pattern scan, links, Docker/startup trace | No operational secret identified; clean-machine live prerequisite gap P10-04. No fresh checkout installation performed. |

Original AC-01–06 claims in [MVP_ACCEPTANCE.md](../MVP_ACCEPTANCE.md) remain
method-specific: controlled models, simulated timeouts and source/status doubles
are not live-model or real-listing evidence. Phase 08's 12-second video is a local-only
fixture revisit, not a full live-demo recording. No new PRD IDs or later-module
acceptance claims are introduced.

### Backend/security and deletion boundary

Inspected code/tests support Argon2id hashing, opaque random server sessions with
only token digests stored, seven-day server expiry, logout invalidation,
HttpOnly/SameSite=Lax cookies, Origin allowlisting for writes, JSON enforcement,
no-store private responses, and sanitized validation errors. Local HTTP cookie
configuration is deliberate; deployment security was not evaluated.

Ownership is derived from the authenticated session rather than submitted owner
IDs. SQLite foreign keys are enabled. Project updates use atomic owner/version
predicates; review commands serialize/check revision and keep request receipts.
Review identities retain corrections/removals. Matching requires both ownership,
explicit confirmation and the current project version. Distinct tools such as
SQL and PostgreSQL are not collapsed into one alias; `partially_related` remains
reserved under the scoped exact-match implementation.

The extra isolated probe confirmed:

- Duplicate revalidation returned `409 duplicate_skill` with all affected review,
  source-history, identity and request rows unchanged.
- Soft-removal retained a saved date and a redacted `vacancy: null` bookmark.
- Physical job DELETE removed its bookmark through `ON DELETE CASCADE`; the saved
  API list became empty and a new save returned 404.

References: `backend/app/models.py:183`,
`backend/alembic/versions/0006_saved_jobs.py:23`,
`backend/app/routes/saved_jobs.py:18,25`, `backend/app/catalog.py:40,60`.
This is a verified retention boundary, not a new regression against Phase 07B,
which scoped preservation to soft-removed records. There is no user hard-delete
job endpoint. If physical deletion is introduced, decide tombstone retention
explicitly; do not claim current bookmarks survive it.

### Frontend observations and limits

The inspected screens use Onest and the frozen palette, readable 16px body text,
text/icons for states and visible focus. No horizontal overflow was measured at
the sampled desktop/mobile widths. Actual Chrome zoom 200% produced a 720px CSS
viewport from the 1440px window; content width stayed within it. The isolated
browser default was restored to 100%. The reliable zoom evidence is the viewport
capture; an earlier full-page zoom capture was clipped by screenshot capture behavior.

Manual-dialog initial focus was Cancel; Tab reached Add and confirm; Escape
returned focus to Add a skill manually with the blue 2px outline. Mobile Enter
on Jump to comparison focused `#job-comparison` with the same outline.
The sampled normal text/button/warning combinations ranged from 4.85:1 to 18.42:1;
white on primary was 6.00:1. This is not a full hover/disabled/composited-state audit.

Motion was inspected in the running browser: finite landing effects were active
on entry and settled by the 1,100ms sample; native scroll moved scene progress
from 0 through 1.36 to 2. After reduced-motion event handling settled, there were
zero running effects, no active sticky scene and `--motion-normal: 0ms`.
The connected illustration provides an understandable source-to-skill cue; the
entrance itself is decorative. Neither screenshots nor these samples prove frame
smoothness on other hardware. No new animation is proposed before recovery fixes.

### Tracked files and fresh checkout

The baseline has 160 tracked files totaling 2,174,131 working-tree bytes, none
over 1 MiB. Runtime/model directories, populated environment files, databases,
logs, caches, raw QA and dependencies/build outputs were absent from the tracked
path inventory. The five committed Phase 08 PNGs and their links remain portable;
Onest's license is included and Docker builds use the committed lockfiles.

A pattern scan inspected 155 tracked UTF-8 text files, skipping the five PNGs.
No operational secret was identified. Credential-like candidates were test inputs,
a deliberately invalid test URL, UI labels/attributes and a cookie-name constant.
Ignored environment files/raw QA were not scanned or printed. This is a bounded
pattern review, not proof against every secret format.

## Validation actually run

From the repository's existing installed tools/environments:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\backend'
..\.tools\uv\uv.exe run pytest
..\.tools\uv\uv.exe run ruff check .

Set-Location '..\frontend'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

- Backend pytest: **134 passed in 38.96s**.
- Ruff: **all checks passed**.
- Frontend lint, TypeScript and production build: **passed**.
- Vite main chunk: 578.85 kB / 173.10 kB gzip, existing non-failing 500 kB warning.
  Bundle size alone is not a release blocker.
- Extra isolated chronology and transaction/deletion diagnostics completed.
- Browser diagnostics found the defects above; successful checks do not negate them.
- No new test suite, framework, dependency install or implementation fix was added.

Several exploratory browser waits used labels that differed from the actual UI;
they were corrected and the relevant behavior was checked again. These harness
timeouts were not classified as application failures. The first live response
was subsequently read from persisted history without making another extraction.

## Preservation and local evidence

Read-only SHA-256 row sets before/after showed **every preexisting business row
retained unchanged**. Sessions and the migration marker were excluded from this
business-data comparison; fresh QA authentication naturally creates/invalidates
its own sessions.

| Table | Before | After | Preexisting rows missing/changed |
| --- | ---: | ---: | ---: |
| users / profiles | 13 / 13 | 14 / 14 | 0 / 0 |
| projects | 11 | 14 | 0 |
| extraction_runs / skill_suggestions | 57 / 33 | 58 / 34 | 0 / 0 |
| skill_reviews / skill_identities | 7 / 7 | 9 / 9 | 0 / 0 |
| skill_review_requests | 20 | 28 | 0 |
| jobs / saved_jobs | 8 / 4 | 8 / 5 | 0 / 0 |

The additions are one synthetic account, the actual journey project, two intentional
duplicate-probe drafts, one live run, two reviewed claims and one bookmark.
No diagnostic draft/account was deleted to make the state look cleaner.
Destructive database cases ran only in separate temporary SQLite databases.

All Phase 10 diagnostics/captures below are **local-only under ignored `tmp/`**,
not repository-accessible links or portable evidence after cloning:

- `phase10-browser-audit.json`, `phase10-first-live-result.json`,
  `phase10-review-race-settled.json` (the final completed-removal race check).
- `phase10-first-live-result-en-1440.png`, `phase10-reviewed-{en,ru}-{1440,375}.png`.
- `phase10-comparison-en-1440.png`, `phase10-comparison-ru-375.png`,
  `phase10-saved-ru-375.png`.
- `phase10-landing-en-1440.png`, `phase10-landing-ru-375.png`,
  `phase10-review-ru-zoom200-viewport.png`.
- Finding captures named above, plus `phase10-review-stale-ru-375.png`.
- `phase10-ai-ordering-diagnostic.py` / `phase10-ai-ordering-result.json`;
  `phase10-backend-probe.py` / `phase10-backend-probe.json`.
- `phase10-runtime-source-hashes.json`, `phase10-preservation-result.json`
  and before/after row-hash snapshots.

No credentials, cookies, authentication responses or database dumps are included
in these reports. Existing portable evidence remains in [docs/demo-evidence](../demo-evidence/README.md).

## Not tested

No clean Windows installation/model acquisition, Docker rebuild/restart, real
external vacancy availability, cloud adapter, comprehensive penetration test,
screen reader, real touch device, cross-browser matrix, extended performance
profiling or broad semantic accuracy evaluation was performed. No real model
timeout/outage or tutorial rerun was requested in this phase. API timeout/outage
tests use doubles, and historical live failures remain explicitly historical.
Onboarding edits made during an in-flight successful save and every cross-tab
account-switch variation were not browser-tested. Matching was not evaluated as
a hiring prediction, proficiency score or learned recommendation system.

## Required order after this audit

1. **Before another demo:** prioritize P10-01, P10-02 and P10-08 so recovery does not
   lose input, create unintended drafts or contradict saved decisions. Keep P10-K01
   and fictional/fixture disclosures explicit; manual recovery must be demonstrated
   honestly. There is no newly confirmed Critical/High emergency blocker.
2. **Before frontend polish:** fix chronology P10-03, recovered-error P10-05 and
   date focus P10-07; correct contradictory docs P10-06. Complete P10-04 before
   claiming another machine can reproduce the live demo from the repository alone.
3. **Frontend improvements:** follow [the ordered backlog](FRONTEND_BACKLOG.md):
   visible comparison beside review progress, less repeated metadata, a compact
   mobile comparison overview, then evaluate navigation density. Preserve tokens,
   source evidence and explicit individual decisions.
4. **Explicitly deferred:** CV, real vacancy ingestion, cloud adapter, public
   profiles, account recovery infrastructure, rate limiting/enterprise compliance,
   deployment, new motion libraries and model/prompt changes. Any future semantic
   extraction work needs its own authorization and evaluation task.

No Critical/High finding requires an owner emergency reproduction. For the
confirmed Medium issues, the reproduction steps and exact screens/diagnostics
above are sufficient to review and schedule fixes. **Phase 10 stops here; no fixes
or redesign have been started.**

## Subsequent resolution reference — 2026-10-22

Phase 11A resolves **P10-08** and **P10-05** in the working tree, with controlled
response-order checks and separate load/mutation recovery feedback. See
[PHASE11A_REVIEW.md](../archive/PHASE11A_REVIEW.md) for the implementation, actual checks,
executable reproduction and limitations. The Phase 10 observations above remain
the historical baseline; no other finding is marked resolved by this update.

## Phase 11B resolution reference — 2026-10-22

**P10-01** is resolved in the working tree through same-account profile recovery,
retained in-memory edits and explicit retry. See
[PHASE11B_REVIEW.md](../archive/PHASE11B_REVIEW.md) for actual session-invalidation,
account-switch and late-response checks, reproduction commands and limitations.
The original Phase 10 observations and Phase 11A reference remain unchanged;
this addition does not mark other findings resolved.

## Phase 11C resolution reference — 2026-10-22

**P10-02** is resolved in the working tree through owner-scoped persistent creation
receipts and explicit recovery of the original submitted snapshot. See
[PHASE11C_REVIEW.md](../archive/PHASE11C_REVIEW.md) for the actual committed-response-loss
reproduction (same project ID, count one), concurrency/migration tests, retained
newer edits, compatibility decision and remaining limits. Historical observations
and the Phase 11A/11B references above are preserved; no other finding is marked
resolved by this addition.

## Phase 11D resolution reference — 2026-10-22

**P10-03** is resolved for newly created runs through persistent creation ordering
and consistent API/frontend history selection. See
[PHASE11D_REVIEW.md](../archive/PHASE11D_REVIEW.md) for the deterministic same-second,
reverse-UUID regression, isolated browser reload evidence, migration preservation
and concurrency limits. Historical timestamp ties retain their previous ordering;
unknown chronology is not reconstructed. The original findings and Phase 11A–11C
references remain intact; no unrelated finding is marked resolved here.

## Phase 11E resolution reference — 2026-10-22

**P10-07** is resolved in the working tree through render-aware focus after local
project validation: open the containing details section and focus the first
invalid field in form order. See [PHASE11E_REVIEW.md](../archive/PHASE11E_REVIEW.md) for
executed EN/RU keyboard checks at 375px/1440px, error associations, zero invalid
writes and the preserved Phase 11C original-snapshot retry. Historical findings
and Phase 11A–11D references remain intact. The Phase 11D concurrency-related
503 observation remains explicitly unresolved; this fix does not classify it
as merely a harness issue or resolve any unrelated finding.


## Phase 11F documentation reference — 2026-10-22

**P10-06 is resolved:** current operating guides now describe the existing Git
repository, implemented skill review/jobs and completed historical integrated checks.
**P10-04 documentation gap is corrected; fresh-machine validation remains open.**
Instructions completed; clean-machine execution not yet validated.
See [PHASE11F_REVIEW.md](../archive/PHASE11F_REVIEW.md) and
[Windows setup](../WINDOWS_SETUP.md) for dedicated runtime/model provisioning,
independent fixture startup, checked commands and limits. Original findings and
Phase 11A–11E references remain historical evidence. The Phase 11D concurrency-
related 503 remains unresolved and is not dismissed as merely a harness issue.
