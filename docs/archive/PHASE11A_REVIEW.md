# Phase 11A — skill-review reads and recovery

Date: 2026-10-22. Scope: local audit findings **P10-08** and **P10-05** only.
These are audit identifiers, not PRD acceptance IDs.

Both findings are resolved in the working tree and verified against the rebuilt
web container. No commit or push was made. The actual starting HEAD was
`9da4ef7efc58df9848eb6835f7ca4002f4e7919d`, branch `main`. The existing
`docs/audit/` files were untracked at task start; their historical observations
remain intact, with dated resolution references appended.

## Cause and implementation

**P10-08:** the previous `mounted` boolean could become true again after an
effect restart. It did not identify which GET was current or invalidate a GET
that preceded a review mutation. An old confirmed/pending response could replace
newer decisions even though the backend had saved the correct state.

The review session is now keyed by authenticated owner and project. A lifetime
counter invalidates work on cleanup; a separate generation invalidates reads on
new reads, mutation start, acknowledgment and reconciliation completion. GET
success, error and completion all check both counters. Mutation callbacks also
check their lifetime before changing state, focus or editor completion.

Effects schedule their initial read with a cancellable microtask. A superseded
setup cannot start it, including React StrictMode replay. StrictMode remains
enabled. Ordinary reads are suppressed while a mutation is pending; the
acknowledged mutation performs its own authoritative GET before controls settle.
The POST response is retained if that GET fails. Existing request IDs and explicit
retry behavior remain intact; no mutation is automatically retried.

**P10-05:** GET and POST failures previously shared an error string. A successful
GET updated data without clearing the old error, and a failed GET used save-failure
language. Load errors and mutation errors now have separate state. A current
successful read clears only its load error. EN/RU notices distinguish retrieval
failure, an uncertain save, and an acknowledged save whose refresh failed.
Editor completion no longer discards the latter notice. Same-owner sign-in reloads
decisions while retaining the editor and a message requiring an explicit save
retry. It does not mark an unresolved command successful.

The existing feedback presentation, controls, source quotations, provenance,
fixture labels and stale-source warnings are retained. No CSS, shared controls,
tokens, backend contracts, dependencies or AI prompts changed.

## Changed files

- [SkillReviewSection.tsx](../../frontend/src/features/projects/SkillReviewSection.tsx):
  request lifetime/generation guards, write coordination and separate recovery state.
- [EN review copy](../../frontend/src/locales/en/review.json) and
  [RU review copy](../../frontend/src/locales/ru/review.json): retrieval, saved-refresh
  and post-sign-in retry messages.
- [scripts/check-skill-review.js](../../scripts/check-skill-review.js): executable
  browser regression using the already available Playwright MCP tooling.
- This report and appended dated references in
  [PHASE10_AUDIT.md](../audit/PHASE10_AUDIT.md) and
  [FRONTEND_BACKLOG.md](../audit/FRONTEND_BACKLOG.md).

## Checks actually performed

| Check | Result |
| --- | --- |
| `npm.cmd run lint` in `frontend/` | Passed, zero warnings. Initial implementation failed the effect-state rule; scheduling was corrected without disabling any rules. |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd run build` | Passed. Vite retains its advisory about a JS chunk exceeding 500 kB; no bundling change was attempted. |
| `node --check scripts/check-skill-review.js` | Passed; this is syntax validation, separate from its browser execution. |
| `docker compose up -d --build --no-deps web` | Passed, including the image's production build. Only web was recreated; api stayed running. |
| Executable browser regression on rebuilt web | All 14 checks passed; 65 response-order events, zero page errors, zero extraction POSTs. |
| EN/RU feedback at 375px and 1440px | Passed for load failure/recovery, unresolved save with retained values, and saved-but-refresh-failed feedback. No measured horizontal overflow. Screenshots visually inspected. |
| Keyboard and dialog recovery | Refresh activated with keyboard; visible focus outline; successful dialog save returned focus to the saved-status message. Locale switching retained edited text. |
| Same-owner session recovery | Real synthetic session logout, failed save with 401, sign-in, GET recovery, retained input/retry message, then successful explicit save. No automatic mutation on sign-in. |
| Data preservation | All 193 pre-existing business-row digests remain present unchanged. No extraction runs/suggestions, jobs or saved jobs were added or changed. Sessions excluded because session creation/invalidation is part of testing. |
| `git diff --check` | Passed. |

The viewport checks ran twice solely to correct evidence cropping: the final
dialog captures scroll to the feedback and controls, and saved-refresh captures
use the actual viewport. The application did not change between these checks.
All testing used newly created synthetic accounts/projects; these QA records
remain local. No existing owner or historical QA project was edited.

## Evidence for the original findings

**P10-08 controlled ordering:** the preserved script calls `route.fetch()` to
obtain the real old GET response before holding its delivery. It then performs
the real removal, confirmation or rejection, waits for the newer GET and enabled
controls with `aria-busy=false`, and only then delivers the old body. It awaits
that exact response's completion and rendering before checking the result.

| Controlled case | Observed result |
| --- | --- |
| Old confirmed GET, remove, newer GET, old delivery | UI and backend remain removed; Python is `not_found` in matching. |
| Old pending GET, confirm, newer GET, old delivery | UI and backend remain confirmed; Python is matched. |
| Old pending GET, reject, newer GET, old delivery | UI and backend remain rejected; Python is `not_found`. |
| Same-mount active refresh held across removal | Old data cannot overwrite the acknowledged removal; independent of StrictMode cleanup. |
| History arrives during a held POST acknowledgment | No ordinary GET interferes; acknowledged result is reconciled afterward. |
| Two refreshes complete in reverse order | Latest data wins; old failure cannot restore an error; old `finally` cannot clear a newer request's loading state. |
| Project switch or logout/login to another owner | Old response cannot populate the new screen. |

**P10-05 recovery:** the script makes review GETs return 503, verifies retrieval
wording, restores the endpoint and explicitly refreshes. The successful current
GET removes the load error and displays current decisions. Separately, a real
POST is committed but its browser response is deliberately lost. A subsequent
GET 200 retains both the editor values and unresolved-save notice. Explicitly
retrying the same command succeeds at the same revision, without a duplicate
mutation. Another case acknowledges a real POST but returns 503 for reconciliation:
the saved decision stays visible, the notice says it was saved, and a successful
explicit refresh clears that notice.

Restore was also checked to return to pending and exclude Python from matching.
These cases use manual/restored pending claims. They test review-state rules,
not new AI extraction accuracy or fixture output. No AI call confirmed a skill.

The original-ordering, old-error/loading and uncertain-response checks require
controlled network delivery. **A static screenshot cannot prove their order or
that obsolete callbacks were ignored.** The executable assertions and delivery
events provide that evidence.

## Local evidence

The following artifacts are under ignored `tmp/`, available in this checkout
only. They are not repository-accessible evidence links:

- `phase11a-regression.json`: 14 passing checks and response-order events.
- `phase11a-held-remove-en-1440.png`, `phase11a-uncertain-save-en-1440.png`,
  `phase11a-saved-refresh-failed-en-1440.png`: regression captures from a 1440px
  viewport, cropped to the review region.
- `phase11a-feedback-check.js`, `phase11a-feedback-results.json`: local feedback
  and same-owner recovery probe and its sanitized results.
- `phase11a-load-error-{en,ru}-{375,1440}.png`: focused review-region captures.
- `phase11a-mutation-error-{en,ru}-{375,1440}.png`: scrolled native-dialog captures,
  showing retained personal-use text, failure feedback and explicit controls.
- `phase11a-saved-refresh-{en,ru}-{375,1440}.png`: viewport captures showing
  acknowledged save plus failed refresh.
- `phase11a-preservation.json` and before/after row-hash snapshots: read-only
  preservation check; no raw rows, credentials or cookies included.

Selected screenshots were inspected for readable feedback and controls in both
languages. They contain synthetic project content, not account details or secrets.

## Rebuild and verify

From PowerShell, with the existing local API running:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app'
```

To rerun the frontend checks:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\frontend'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

The source regression script is a Playwright MCP function, not an npm
test runner. Execute it with the existing `browser_run_code_unsafe` tool using:

```json
{"filename":"D:/MyProjects/MyOwnProjects/autopeer/scripts/check-skill-review.js"}
```

The default origin is `http://localhost:5173`. It creates two fresh synthetic
accounts and three projects, leaves them local, and returns sanitized JSON. No
credentials or cookies are saved. Screenshots are optional: before invocation,
configure the supplied MCP page using another `browser_run_code_unsafe` call:

```javascript
async (page) => {
  await page.evaluate(() => {
    window.__AUTOPEER_REVIEW_CHECK__ = {
      baseUrl: 'http://localhost:5173',
      artifactsDirectory: 'D:/MyProjects/MyOwnProjects/autopeer/tmp'
    }
  })
}
```

Create that directory if needed with `New-Item -ItemType Directory -Force tmp`
from the repository root. The script requires the existing local API/catalog;
it does not start services, install a runner, or invoke extraction.

Manual checklist using a disposable account:

1. Open `/app` → **Projects** → a saved synthetic project. Add a manual Python
   claim. Remove it; expand rejected/removed skills; restore it. Verify it returns
   to pending and only explicit confirmation makes it eligible for matching.
2. In DevTools Network request blocking, block the exact
   `/api/me/projects/<project-id>/skill-reviews` URL and reload. Check retrieval
   wording. Unblock, choose **Refresh saved decisions**, and verify the error clears.
3. Open **Edit skill**, enter text, block that URL and save. Unblock and refresh
   decisions. Verify the text and unresolved-save notice remain. Explicitly save
   again; verify persistence and focus returns to the saved-status message.
4. Repeat feedback checks with **English / Русский** at 375px and 1440px. Switch
   language while editing and verify entered text remains.
5. Run the executable check for held response delivery, POST acknowledgment lost
   after commit, and failed reconciliation. Ordinary throttling or screenshots
   cannot establish those cases precisely.

## Limits and stopping point

- A history/version-triggered read skipped during a failed mutation is not replayed
  automatically. The unresolved-save notice and explicit Refresh remain available.
- No full backend rerun, new frontend framework, live inference, cloud check,
  screen-reader assessment, real-device/cross-browser matrix or broad extraction
  evaluation was performed. Existing backend behavior was exercised through the
  narrow real API calls above.
- P10-01/02/03/04/06/07 and existing AI omissions, manual recovery, fictional jobs
  and fixture limitations remain unchanged. This does not re-certify all MVP gates.
- No backend/migration, layout/token, shared control, model/prompt, deployment,
  dependency, `.env`, iz2 or local-model change; no reset, volume deletion, commit
  or push. Phase 11A stops here.
