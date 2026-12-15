# Phase 10 frontend backlog

Audit date: 2026-10-22. Baseline: `main` at
`9da4ef7efc58df9848eb6835f7ca4002f4e7919d`.
This document proposes later work; Phase 10 changes no application behavior.
The identifiers below are local audit identifiers, not new PRD acceptance IDs.
See [the main audit](PHASE10_AUDIT.md) for the complete evidence, validation and
coverage limits. Visual owner approval is not implied.

## Recommended order

| Order | Work | Reason |
| --- | --- | --- |
| 1 | P10-01: retain profile edits during session recovery | Prevent losing input in an ordinary save failure. |
| 2 | P10-02: reconcile uncertain project creation | Prevent duplicate drafts after a committed response is lost. This needs a backend contract, not only button changes. |
| 3 | P10-08: discard superseded review responses | Prevent an older read from undoing the displayed result of a successful review. |
| 4 | P10-03: make extraction chronology reliable | Ensure the displayed latest result remains the same after refresh. |
| 5 | P10-05 and P10-07: clear recovered errors and focus invalid dates | Make recovery feedback and keyboard correction dependable before layout changes. |
| 6 | P10-UX01: expose comparison beside review progress | Make the next useful action discoverable without traversing the entire evidence page. |
| 7 | P10-UX01: reduce repeated metadata and review the mobile comparison overview | Shorten scanning while preserving quotations, provenance and status distinctions. |
| 8 | P10-UX02: evaluate a smaller mobile navigation arrangement | A usability proposal after functional fixes; current links work. |

## Functional and accessibility work

### P10-01 — Profile edits disappear when the session expires

**Category:** frontend recovery/data retention. **Severity:** Medium.
**Status:** confirmed in the browser and code.

**Screen and reproduction:** On `/app/profile`, change the name and target role.
Invalidate only the isolated QA session, then save. The page redirects to login;
after signing back in, the old saved name and role return and the edits are gone.

**Expected versus actual:** An expired session should allow the same account to
recover access while preserving its unsaved form values. The profile PATCH uses
the API client's default unauthorized handling, which clears the authenticated
view before the form can provide recovery. This is lost unsaved input, not loss of
an already persisted profile.

**References:** [ProfilePage.tsx:14](../../frontend/src/features/profile/ProfilePage.tsx#L14),
[ProfilePage.tsx:47](../../frontend/src/features/profile/ProfilePage.tsx#L47),
[api.ts:25](../../frontend/src/lib/api.ts#L25).

**Impact:** The user must re-enter changes after authentication, with no recovery
path for the discarded values.

**Smallest proposed change:** Give profile writes the existing same-account
recovery behavior, retain values in memory, and require an explicit save after
recovery. Clear private state on a genuine account change; do not place passwords,
tokens or profile drafts in browser storage.

**Checkable outcome:** In EN and RU, expire an isolated session with an edited
profile open. Recovery preserves every edited field; no save occurs merely by
signing in. Explicit save persists the edits. Switching accounts never submits
the previous account's input.

### P10-02 — Retrying uncertain project creation makes a second draft

**Category:** frontend/backend mutation recovery. **Severity:** Medium.
**Status:** confirmed in the browser and code.

**Screen and reproduction:** On `/app/projects/new`, let the POST commit, then lose
its response in the browser test. The form retains input and displays an error.
Retrying Save creates another project with the same content.

**Expected versus actual:** Retrying the same creation intent should recover its
saved draft. The busy guard prevents overlapping clicks, but a later retry sends
another unkeyed POST and the server creates a new record.

**References:** [ProjectForm.tsx:63](../../frontend/src/features/projects/ProjectForm.tsx#L63),
[ProjectForm.tsx:84](../../frontend/src/features/projects/ProjectForm.tsx#L84),
[projects.py:43](../../backend/app/routes/projects.py#L43).

**Impact:** A connection failure leaves duplicate drafts and an unclear save
outcome. The first draft remains saved; the defect does not establish data loss.

**Smallest proposed change:** Introduce an owner-scoped creation request identity
that is reused for retries and returns the original committed project. Keep the
frontend's intended operation stable until its outcome is known. Do not merge
independent projects merely because their titles or content match.

**Checkable outcome:** Lose the response after a successful isolated creation,
then retry. Exactly one project exists and the UI opens that project's ID.
Submitting a separate deliberate creation can still create another draft.

### P10-03 — Same-second analyses can change which result appears latest

**Category:** data ordering with frontend consequences. **Severity:** Medium.
**Status:** confirmed by isolated backend reproduction and code inspection;
the frontend consequence follows its selection of the first returned run.

**Screen and reproduction:** Create sequential isolated extraction runs with the
same stored creation second and IDs whose lexical order differs from creation
order. Fetch history, including the latest-success query. Its secondary sort uses
the random UUID, so the earlier run can come first. The frontend initially prepends
the completed POST result but rebuilds the list from that order on refresh.

**Expected versus actual:** The actual newest analysis should remain newest across
POST completion, history reads and reload. Second-resolution timestamps plus a
random-ID tie-breaker are stable pagination keys but do not establish chronology.

**References:** [models.py:18](../../backend/app/models.py#L18),
[models.py:88](../../backend/app/models.py#L88),
[extractions.py:124](../../backend/app/routes/extractions.py#L124),
[ExtractionSection.tsx:42](../../frontend/src/features/projects/ExtractionSection.tsx#L42),
[ExtractionSection.tsx:81](../../frontend/src/features/projects/ExtractionSection.tsx#L81),
[SkillReviewSection.tsx:75](../../frontend/src/features/projects/SkillReviewSection.tsx#L75).

**Impact:** Latest-result content and retry/rerun presentation can disagree with
the user's last analysis. Persisted explicit review decisions are a separate
record and are not shown to be overwritten by this ordering defect.

**Smallest proposed change:** Establish an explicit persisted chronological order
for runs and use it consistently in history and latest-success queries. Preserve
existing run IDs, snapshots and review provenance. Treat this as a backend
dependency before changing the frontend's presentation of history.

**Checkable outcome:** Sequential same-second runs return newest first, including
mixed success/failure cases. Refresh keeps the same latest run and appropriate
retry/rerun action. Older evidence remains accessible and unchanged.

### P10-05 — A recovered review read leaves a false failure message

**Category:** frontend error-state accuracy. **Severity:** Low.
**Status:** confirmed in the browser and code.

**Screen and reproduction:** On project review, fail the decisions GET with a
browser-only 503, then allow a successful 200 when using Refresh saved decisions.
The decisions load, but the message saying the save could not be confirmed remains.

**Expected versus actual:** Successful read recovery should clear its load error.
The load success handler replaces data without clearing the stored error; the
shared message also describes a save when the failed operation was a read.

**References:** [SkillReviewSection.tsx:26](../../frontend/src/features/projects/SkillReviewSection.tsx#L26),
[SkillReviewSection.tsx:72](../../frontend/src/features/projects/SkillReviewSection.tsx#L72).

**Impact:** The user sees recovered decisions beside a contradictory failure and
may repeat an unnecessary action.

**Smallest proposed change:** Separate load failure from mutation outcome and
clear the corresponding load error after a successful refresh. Preserve genuinely
unresolved mutation feedback until its outcome has been reconciled.

**Checkable outcome:** A 503 followed by a successful decisions refresh shows the
current decisions without the stale alert. A failed mutation still retains its
input and an accurate retry/recovery message in both languages.

### P10-07 — Hidden date validation opens the fields without moving focus

**Category:** keyboard accessibility. **Severity:** Low.
**Status:** confirmed in the browser and code.

**Screen and reproduction:** On a new project, enter an end month earlier than its
start month, collapse Optional details, and activate Save draft. The details open
and `end_month-error` appears, but focus stays on Save draft.

**Expected versus actual:** Validation should expose and focus the first invalid
field. The focus call runs before React has opened the containing details element.

**References:** [ProjectForm.tsx:76](../../frontend/src/features/projects/ProjectForm.tsx#L76),
[ProjectForm.tsx:118](../../frontend/src/features/projects/ProjectForm.tsx#L118).

**Impact:** Keyboard users must find the revealed date error themselves. The form
does not submit invalid dates and the entered values remain intact.

**Smallest proposed change:** Open the invalid field's section, then move focus
after the render that exposes it, retaining its existing error association.

**Checkable outcome:** Repeat the collapsed reversed-date case in EN and RU using
the keyboard. The section opens and focus lands on the end-month field with its
error description; correcting it permits an ordinary save.

### P10-08 — A delayed review read reverses a completed decision in the UI

**Category:** frontend asynchronous state. **Severity:** Medium.
**Status:** confirmed with controlled browser response ordering and a real saved
review decision.

**Screen and reproduction:** On project review, hold one initial StrictMode
decisions GET after fetching its confirmed-state response; allow the other initial
read to load. Remove Python through the real API. Wait for the newer GET and enabled
Restore control, proving the mutation and its awaited reload completed. Release
the held older response: the UI returns to Confirmed by you, while a fresh backend
read still reports removed.

**Expected versus actual:** An older read must not replace a later completed review
and its refreshed state. The load handler checks only whether the component is
mounted; it has no request-generation guard. Overlapping initial reads can outlive
the mutation and overwrite the newer local data.

**References:** [SkillReviewSection.tsx:26](../../frontend/src/features/projects/SkillReviewSection.tsx#L26),
[SkillReviewSection.tsx:37](../../frontend/src/features/projects/SkillReviewSection.tsx#L37),
[SkillReviewSection.tsx:51](../../frontend/src/features/projects/SkillReviewSection.tsx#L51).

**Impact:** The user sees an apparently reversed decision and may repeat review.
The backend removal and matching exclusion remained correct in the reproduction;
this is a misleading frontend rollback, not erased persistence.

**Smallest proposed change:** Track read generations and invalidate older reads
when a mutation completes or the component unmounts. Apply the existing job-resource
pattern as appropriate without introducing a new state-management dependency.

**Checkable outcome:** Delay pending-state reads until after real confirmation or
rejection/removal and a newer successful GET. Releasing them must not roll back the UI or
restore obsolete controls. Refresh, displayed review state and backend decisions
agree. The local-only capture is `tmp/phase10-review-old-response-after-removal.png`.

## Design and usability proposals

### P10-UX01 — Evidence review buries the next step

**Category:** design/usability, not a broken control. **Severity:** Medium.
**Status:** confirmed layout observation; the proposed arrangement needs usability
and owner review.

**Screens and evidence:** The actual project/review page measured 4,220px high in
RU at 375×812 with two current claims, and 2,469px high at desktop width 1440 with
two claims. A later EN 375px state with one current and one removed claim measured
3,464px; its Compare job requirements link was at document Y=3,279. These are
different captured states, not a controlled language-only comparison. The link
is rendered after the complete extraction/review section. Source text, status
explanations and metadata recur across project, suggestion and confirmed areas.

**Expected versus actual:** After reviewing evidence, the next action should be
easy to find near that progress. It is available now, but the page requires a long
scan to reach it. Length alone is not a defect; the action's position and repeated
supporting material create the friction.

**References:** [ProjectDetail.tsx:45](../../frontend/src/features/projects/ProjectDetail.tsx#L45),
[ProjectDetail.tsx:51](../../frontend/src/features/projects/ProjectDetail.tsx#L51),
[SkillReviewSection.tsx:94](../../frontend/src/features/projects/SkillReviewSection.tsx#L94),
[SkillReviewSection.tsx:128](../../frontend/src/features/projects/SkillReviewSection.tsx#L128),
[JobDetailPage.tsx:23](../../frontend/src/features/jobs/JobDetailPage.tsx#L23).

**Impact:** The distinction between reviewing a skill and continuing to comparison
is harder to discover, particularly on mobile. This observation does not establish
a measured abandonment rate.

**Smallest proposed changes, in order:**

1. Expose comparison beside the review status or project header, with honest
   guidance when there is no current confirmed evidence. Reuse the existing route
   and controls; do not imply a pending suggestion already counts.
2. Consolidate repeated instructions and place secondary metadata/history behind
   clearly named disclosures. Keep each actionable skill's exact supporting quote,
   status and provenance available; preserve separate personal/team contribution,
   stale-source warnings and explicit fixture labels. Existing historical disclosures
   can remain rather than introducing another navigation system.
3. Review a compact mobile comparison overview near the job header. The existing
   Jump to comparison action already works and focuses the comparison region with
   a visible 2px outline. A summary would reduce scanning, not repair an inaccessible
   destination. Keep required/preferred tools and eligibility conditions distinct.

**Checkable outcome:** On the same EN/RU 375px and 1440px review scenarios, comparison
is reachable next to the relevant review status without scrolling through history.
A reviewer can still locate every exact quotation, provenance, pending/confirmed
state and stale-source warning. A mobile comparison overview agrees with the
detailed counts and uses no probabilities or skill scores. Observe a new user
locating the next step before accepting the proposed arrangement.

### P10-UX02 — Mobile navigation occupies a large first-screen region

**Category:** design preference/usability. **Severity:** Low.
**Status:** confirmed measurement; no navigation failure observed.

**Screen and evidence:** At 375×812, the authenticated header/navigation measured
209px high in EN and RU. Links wrap and remain usable, with no horizontal overflow.

**Expected versus actual:** A more compact arrangement may leave more room for
the current task. The current arrangement prioritizes all visible links, taking
roughly a quarter of this viewport before page content.

**References:** [AppShell.tsx:101](../../frontend/src/app/AppShell.tsx#L101),
[index.css:93](../../frontend/src/styles/index.css#L93),
[account.css:59](../../frontend/src/styles/account.css#L59).

**Impact:** Less project/review content is visible initially. There is no evidence
that any destination is unreachable or that a menu would automatically be better.

**Smallest proposed change:** After a short usability review, consider grouping
secondary destinations in an explicitly labeled mobile navigation control while
keeping the current location and language choice clear. Preserve readable text,
touch targets and focus behavior; do not shrink frozen tokens to fit more links.

**Checkable outcome:** In EN and RU at 375px, all existing routes remain discoverable
and keyboard accessible; any new disclosure has correct expanded state, Escape
behavior and focus restoration. Compare header height and observed route-finding
effort with this baseline before accepting the change.

## Preserve during later work

- Known live Python/FastAPI omissions and misleading tutorial clarification remain
  model limitations. Manual entry is recovery with visible provenance, not a model
  accuracy fix. Do not suppress honest failures or silently approve suggestions.
- Preserve the frozen application tokens, Onest, bilingual authored-content rules,
  shared controls and documented landing-only exceptions. No new typography or
  motion exception is proposed here.
- Keep the working native manual-entry dialog behavior: Cancel initially focused,
  keyboard access to Add and confirm, Escape cancellation, and focus returned to
  Add a skill manually. The observed focus outline was 2px.
- Keep saved-job removal focus on the next useful control; the tested empty-list
  case returned focus to Browse jobs. Retain the mobile comparison jump behavior.
- Root audit browser checks covered actual EN/RU desktop 1440px and mobile 375px.
  Actual Chrome 200% zoom produced a 720px CSS viewport without horizontal overflow
  and was restored to 100%. These checks are not a screen-reader or device matrix.
- Runtime motion observations showed finite effects settled by the 1,100ms sample,
  scroll-scene progress changed from 0 through 1.36 to 2, and reduced motion left
  zero running effects and no scroll scene. These observations do not prove frame
  smoothness. Sampled text contrast included warning text at 4.85:1 and white/blue
  at 6.00:1; this is not an exhaustive audit of every dynamic state.

Current screenshots are local-only audit artifacts under ignored `tmp/`, not
repository-accessible evidence links: `phase10-reviewed-en-1440.png`,
`phase10-reviewed-ru-375.png`, `phase10-reviewed-en-375.png`,
`phase10-reviewed-ru-1440.png`, and `phase10-comparison-ru-375.png`.
The main audit distinguishes direct browser observations, controlled response
failures, isolated backend checks and untested areas.

## Subsequent resolution reference — 2026-10-22

**P10-08** and **P10-05** were addressed in Phase 11A. The original backlog entries
above are retained as historical findings. See
[PHASE11A_REVIEW.md](../archive/PHASE11A_REVIEW.md) for controlled browser evidence,
recovery behavior and remaining limitations. Other findings and UX priorities
remain open; this update does not claim a broader frontend redesign or MVP re-audit.

## Phase 11B resolution reference — 2026-10-22

**P10-01** was addressed in Phase 11B. The original finding and ordering above
remain the historical baseline. See [PHASE11B_REVIEW.md](../archive/PHASE11B_REVIEW.md)
for retained profile drafts, account boundaries, executed recovery checks and
remaining limitations. The Phase 11A reference is preserved; other findings and
UX priorities remain unchanged.

## Phase 11C resolution reference — 2026-10-22

**P10-02** was addressed in Phase 11C. The original finding and priority order
above remain the historical baseline. See [PHASE11C_REVIEW.md](../archive/PHASE11C_REVIEW.md)
for persistent owner-scoped creation identities, the executed lost-response retry
check, newer-input/session recovery, migration preservation and limitations.
Phase 11A/11B references are retained; other findings and UX priorities remain open.

## Phase 11D resolution reference — 2026-10-22

**P10-03** was addressed in Phase 11D through SQLite-allocated creation order and
consistent merging across extraction results, history, polling and reload. See
[PHASE11D_REVIEW.md](../archive/PHASE11D_REVIEW.md) for executed checks, preserved evidence,
historical-backfill policy and remaining limits. The original backlog entries and
Phase 11A–11C references are preserved; other findings and priorities remain open.

## Phase 11E resolution reference — 2026-10-22

**P10-07** was addressed in Phase 11E. Explicit local validation now opens the
containing details section before focusing the first invalid field after render.
See [PHASE11E_REVIEW.md](../archive/PHASE11E_REVIEW.md) for executable focus/error/write
assertions, EN/RU desktop/mobile checks and Phase 11C recovery compatibility.
The original backlog and Phase 11A–11D references remain unchanged. Other findings
and priorities remain open, including the unresolved Phase 11D concurrency-related
503 observation; it is not dismissed as merely a harness issue.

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

## Status reference — 2026-12-15

P10-UX01 and P10-UX02 were implemented in [Phase 12A](../archive/PHASE12A_REVIEW.md)
and [Phase 12B](../archive/PHASE12B_REVIEW.md). Re-measurements are in
[AUDIT_2026-12](AUDIT_2026-12.md#follow-up-same-day). Owner usability review remains open.
