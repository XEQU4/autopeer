# Phase 11E — Focus for collapsed project-date errors

Date: 2026-10-22. **P10-07 is resolved in the working tree.** P10-07 is an audit
finding, not a PRD acceptance ID. This change covers project-form validation only.

## Root cause and implementation

The submit handler set validation errors and immediately called `focus()`. React
had not yet committed the error-dependent `open` attribute on Optional details,
so the date input was still inside a collapsed section and could not receive
focus. Manually collapsing a section with existing errors also required handling:
the next error render could have the same `open` prop as the previous render.

An explicit local validation failure now increments a focus request counter.
`useLayoutEffect` handles that request after the error markup commits, selects
the first enabled invalid named control in DOM/form order, opens its containing
`details`, then focuses the control. Reversed dates still belong to `end_month`
under the existing validation rule. The field values, validation rules,
`aria-invalid`, error IDs, `aria-describedby` and focus styles are unchanged.

The effect depends only on an explicit validation request, so input renders,
language changes and server responses do not trigger it. It uses no timer,
animation frame or deferred callback. There is no scheduled focus to survive an
unmount; the existing owner/project key creates a new editor with a zero counter
after an account or project-context change. The existing StrictMode wrapper is
unchanged. Layout, translations, typography, tokens and shared controls are
unchanged.

## Changed files

- `frontend/src/features/projects/ProjectForm.tsx`: render-aware focus after
  explicit local validation failure.
- [scripts/check-project-date-focus.js](../../scripts/check-project-date-focus.js):
  focused regression using the existing Playwright MCP browser tooling.
- This report and appended dated P10-07 references in
  [the audit](../audit/PHASE10_AUDIT.md) and [the backlog](../audit/FRONTEND_BACKLOG.md).

## Actual validation

Frontend lint, typecheck and production build passed. The existing Vite
chunk-size advisory remains. Only the `web` image/container was rebuilt; the API
was neither rebuilt nor restarted. No backend tests or live inference were run.

The focused browser check passed **20 named checks in each of two executions**
against the actual production frontend and API at `http://localhost:5173`. It used
fresh synthetic account data and tested EN/RU at 375px and 1440px, with keyboard
activation of Save. The second run followed a screenshot-framing adjustment in
the check script; application code did not change between runs.

- Collapsed, already open and manually re-collapsed unchanged date errors all
  focus `end_month`. Assertions inspect `document.activeElement`, `details.open`,
  rendered field/error rectangles, `aria-invalid`, the error ID association and
  the visible keyboard outline. These are executable assertions, not conclusions
  inferred from screenshots.
- An empty title receives focus before date errors in all four combinations.
  Multiple overlong text fields additionally follow the DOM order: summary,
  personal contribution, then role.
- Every local invalid create/update sends zero project POST/PATCH requests.
  Entered values survive validation and locale switches. Ordinary input renders
  retain input focus; locale switches retain focus on their language control.
- Corrected dates save successfully through explicit create and update actions.
- A deliberately controlled HTTP 422 response checks existing server-error
  behavior: field/error association and values remain, and focus stays on the
  language control selected while the request was pending. This is a browser
  response double, not an observed backend rejection of valid dates.
- Zero page errors, extraction requests or horizontal overflow were observed.

Each run observed seven project POSTs: four corrected creates, one controlled
422 response, one real creation whose successful response was discarded, and
its replay. Each run observed one valid PATCH. Two synthetic accounts and ten
projects remain locally; no records were cleaned up.

Five final screenshots were inspected: the four locale/width combinations and
the recovered editor in EN at 1440px. Details are expanded, the end-month focus
outline and associated error are readable, and controls do not overflow. Native
month names follow the browser/system locale, including in the English UI.
After assertions, the screenshot helper scrolls the details region into frame
without moving focus; application focus/scroll behavior was not changed.

These are local-only artifacts under ignored `tmp/`, not repository evidence
links: `phase11e-browser-results.json`, `phase11e-initial-browser-results.json`,
`phase11e-date-focus-en-1440.png`, `phase11e-date-focus-ru-1440.png`,
`phase11e-date-focus-en-375.png`, `phase11e-date-focus-ru-375.png`, and
`phase11e-recovered-date-focus-en-1440.png`. Screenshots and sanitized results
contain no passwords, cookies or raw authentication responses.

Read-only before/after row hashes found all **347 preexisting business rows and
the SQLite sequence row unchanged**. Sessions and Alembic's revision row are
excluded from that digest. The only additions are the synthetic accounts,
profiles, projects and creation receipts. `.env` is unchanged. Hash comparisons
against the 153-file starting snapshot preserve all earlier Phase 10/11A–11D
work except the intentional form change and appended audit/backlog references.
No backend, migration, prior review report, original PRD or frozen-style file was
changed. Git remains on `main` at
`9da4ef7efc58df9848eb6835f7ca4002f4e7919d`, with no staging or commit.

## Phase 11C compatibility

The existing `if (!attempt)` validation guard is unchanged. The browser check
performs a real successful creation, then aborts delivery of its HTTP 201 response.
It changes the local end month to a reversed date and changes the role. Explicit
recovery still POSTs the identical original snapshot and request ID, retrieves
the same project, and opens its editor with the newer unsaved input intact.
The account contains one copy of that project; its stored dates, role and version
remain those of the original submission until an explicit update.

Saving the newer reversed dates in the recovered editor opens Optional details,
focuses `end_month` with its associated error and sends no PATCH. Correcting the
end month and explicitly saving sends one PATCH and advances the saved version.
No idempotency, account-recovery or navigation semantics were changed.

In the final execution the original and recovered project ID was
`a60fb7ad-a5eb-41b0-8f0d-22dbb658506f`, with one matching project and saved version
2 after the corrected explicit update.

## Manual verification

With the existing API running, rebuild only the frontend if needed:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app/projects/new'
```

1. Sign in with a synthetic account and complete onboarding if needed. Open
   **Projects → Add project** (`/app/projects/new`). Enter a valid title and some
   text in the summary, personal contribution and role.
2. Expand **Optional details / Дополнительные сведения**. Enter start month
   September 2026 (`2026-09`) and end month January 2026 (`2026-01`). Leave
   **Ongoing / Ещё работаю над проектом** unchecked.
3. Focus the details summary and press Enter to collapse it. Tab to
   **Save draft / Сохранить черновик** and press Enter. The section opens, focus
   reaches **End month / Месяц окончания**, and its translated inline error and
   focus outline appear. All entered values remain. DevTools can confirm
   `document.activeElement.id === 'end_month'`, `aria-invalid="true"`, and
   `aria-describedby` containing `end_month-error`.
4. Submit again with the section open, then collapse it and submit again without
   editing the errors. Focus must still reach the end month. Clear the title and
   submit: the title must receive focus before either date.
5. Restore the title, type in the role and switch between English and Русский.
   Input focus stays on the edited control while typing; language-switch focus
   stays on the selected language control. Text and dates remain unchanged.
6. Correct the end month to October 2026 (`2026-10`) and explicitly save. The
   project view opens with the saved values. In DevTools Network, invalid local
   submissions must have no project POST/PATCH; the corrected save has one POST.
7. Repeat at 375px and 1440px in both languages. In an existing project's editor,
   reversed dates must likewise block PATCH; corrected dates save explicitly.

To repeat the focused checks in the available Playwright MCP, first set optional
screenshot configuration using `mcp__playwright__browser_run_code_unsafe`:

```javascript
async (page) => {
  await page.evaluate(() => {
    window.__AUTOPEER_DATE_FOCUS_CHECK__ = {
      baseUrl: 'http://localhost:5173',
      artifactsDirectory: 'D:/MyProjects/MyOwnProjects/autopeer/tmp'
    }
  })
}
```

Then invoke the same tool with:

```json
{"filename":"D:/MyProjects/MyOwnProjects/autopeer/scripts/check-project-date-focus.js"}
```

Each run creates one fresh account and five projects and retains them locally.
Credentials are generated in memory. The script includes the controlled lost-201
response case needed to prove Phase 11C compatibility; merely taking the browser
offline before creation does not establish that a creation committed. This is a
Playwright MCP function, not an npm runner; syntax checking alone does not run it.

Frontend checks, from PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer\frontend'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

## Limits and stop

This is a focused Chromium check, not a full accessibility, screen-reader,
cross-browser or physical-device audit. Production browser checks do not exercise
development-only StrictMode effect replay; the wrapper remains enabled in source.
Unmount/account isolation of focus is established by the synchronous layout
effect and existing editor key, not by a new cross-account browser scenario.

**The Phase 11D concurrency-related 503 observation remains unresolved.** This
frontend fix neither investigates nor fixes it, and does not classify it as merely
a harness issue. See [PHASE11D_REVIEW.md](PHASE11D_REVIEW.md) for its exact evidence
and limitations. Other findings, live AI omissions, manual recovery and
fictional/fixture disclosures remain unchanged.

No backend, migration, model/prompt, dependency, configuration, iz2, commit, push
or deployment changes. Stop after Phase 11E.
