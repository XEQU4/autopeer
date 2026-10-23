# Phase 12B — compact authenticated mobile navigation

Date: 2026-10-22. This addresses the focused navigation presentation proposal P10-UX02 (an audit identifier, not a PRD acceptance ID). Visual owner approval remains pending.

## Scope and changes

The starting checkout retained the uncommitted Phase 12A changes on checkpoint `688af3e3b51919f9538de471a577c54e036ac444`. Hash comparisons confirmed all ten Phase 12A source/locale files and its review document remained unchanged throughout this task. No commit or push was made.

Changed for Phase 12B:

- `frontend/src/app/AppShell.tsx`: delegates authenticated, non-landing navigation to the new component. The language controls retain their existing labels, persistence and handlers. The landing branch, route-focus effect, logout handler and error feedback remain intact.
- `frontend/src/app/WorkspaceNavigation.tsx`: small responsive disclosure with current-section text, translated Menu button, Lucide Menu/X icons, `aria-expanded`, `aria-controls`, native links and `hidden` semantics. Completed route changes reset only navigation state, not page/editor state. Same-route selection closes explicitly; blocked navigation preserves the existing leave-page dialog. Escape within the header closes and restores toggle focus, including from language controls. Resize focus moves to a visible toggle/current link or preserves the selected language control. Listeners are cleaned up on unmount.
- `frontend/src/styles/account.css`: authenticated mobile header spacing and a vertical navigation list, active-link treatment and a separate logout row. Existing desktop navigation styles remain in use at 768px and above. No fixed header height, clipping, overlay, page-height animation or new palette/type/control tokens.
- `frontend/src/locales/en/common.json` and `frontend/src/locales/ru/common.json`: Menu / Open menu / Close menu translations only.
- `docs/PHASE12B_REVIEW.md`: this report.

At mobile widths, keyboard order follows the visual sequence: branding, English, Русский, menu toggle, then expanded links/logout. Collapsed links are removed from keyboard navigation. At desktop widths, links remain directly available with the existing branding/navigation/language order. Initial-onboarding destination restrictions remain unchanged. The disclosure uses no separate animation/enhancement initialization that could strand invisible content.

## Measurements and visual inspection

Before and after captures use the same synthetic project, saved version/content, route, 375×900 viewport, 100% browser zoom and scroll position (0, 0). Its title is “Navigation sample project”; personal Python work remains distinct from a teammate's Docker work. No extraction was run for this scenario.

| Locale | Before header | Collapsed after | Difference |
| --- | --- | --- | --- |
| EN / 375px | 208.8px | 120.8px | −88px |
| RU / 375px | 208.8px | 120.8px | −88px |

Both meet the requested ≤128 CSS-pixel target while retaining the existing 48px minimum controls and readable text. The expanded RU header is 433.6px tall, with all five destinations and logout visible within the 900px viewport. It remains in normal document flow.

EN/RU screenshots at 375px, 768px and 1440px were actually inspected; no horizontal overflow or overlapping controls was observed. The 1440px header is 80.8px in both languages. Existing desktop wrapping at 768px remains: EN 176.8px, RU 272.8px. This phase deliberately keeps that directly available desktop layout; it does not claim the tablet header became compact. A supplementary 320px RU check found no horizontal overflow and a 121px collapsed header.

Actual Chrome 200% zoom at a 1440×900 physical viewport produced a 720 CSS-pixel viewport and device pixel ratio 2. EN/RU expanded navigation was visually inspected through Chrome screenshot captures, with no horizontal overflow, readable controls, keyboard traversal and Escape focus return. Zoom was restored to 100% afterward. This was not a physical-device or screen-reader study.

## Actual checks

- Frontend `npm run lint`, `npm run typecheck`, `npm run build`: passed on final source. The existing >500 kB bundle warning remains; no dependency or bundle optimization was attempted.
- `docker compose up -d --build --no-deps web`: passed. Only web rebuilt/recreated; the normal API was not restarted.
- Focused browser checks passed for Enter and Space opening, Tab traversal, hidden collapsed links, visible focus, Escape and focus restoration, all five destinations, active labels, same-route closing and existing main-content route focus. Emulated touch opened the menu and selected Saved jobs successfully.
- Resizing mobile → desktop with toggle focus moved focus to a visible current link; desktop → mobile with link focus moved it to the toggle. Language-button focus survived either resize direction.
- Unsaved project title/contribution and profile display name survived disclosure toggling and EN/RU changes. Language switching preserved route and focus. The existing dirty-project leave-page dialog still blocked navigation, and canceling retained input. No automatic create/update/delete request occurred during these interactions.
- Workspace, project detail, project editor, Jobs, Saved jobs and Profile routes were checked. The isolated catalog and saved-jobs pages were empty; job matching/content was not retested.
- Authenticated landing header and primary CTAs retained `/app`; clicking the header entry opened the workspace. Guest header entry retained `/login` and primary CTAs retained `/register`; both entry routes were exercised. Protected project navigation after logout redirected to login.
- A browser-controlled logout 503 kept error feedback and navigation visible; removing the interception allowed real logout. Held authentication reads showed the existing loading state; a controlled read failure showed retry feedback, and retry recovered the guest landing entry. These injected failures do not diagnose the separate Phase 11D observation.
- RU 404 text and language persistence across refresh were verified. StrictMode remains enabled. Frozen tokens, shared Button, auth context/router, forms and Phase 12A review logic were not changed.
- `git diff --check` passed. Phase 12A hashes matched their recorded start-of-task values.

The main local browser script reported eight passed groups, zero page runtime errors, zero project/profile writes during navigation checks and zero extraction requests. The final Escape extension covering language controls was checked separately afterward, along with Space opening, route focus, 404 and locale refresh. Expected network-error console messages occurred during deliberately injected failures; these are not runtime exceptions.

## Test isolation and limits

Checks used synthetic accounts and the existing `scripts/check_extraction_ordering_server.py` helper on `http://127.0.0.1:5184`, serving the actual production frontend build with its own fresh local SQLite database. Setup registered/onboarded synthetic accounts and created one sample project through supported APIs. No existing owner record, normal database, `.env`, Ollama or iz2 setting was changed. The helper reported zero provider calls and zero live model calls. Local test artifacts were retained; only this task's helper was stopped after verification.

The local focused script is `tmp/phase12b-navigation-check.js`, with results in `tmp/phase12b-navigation-results.json`. It expects the recorded synthetic account/project in that isolated server and ends with logout; it is not a fresh-database setup script. No test framework or dependency was introduced. Broad backend/model suites and the Phase 11 recovery/concurrency regressions were not rerun for this header-only change. Existing profile behavior has no dirty-route confirmation; no new guard is claimed or introduced. The dirty-project guard was exercised.

Phase 11D's concurrency-related 503 remains explicitly unresolved; this task neither fixes it nor dismisses it as a harness issue. Live model omissions and grounding defects remain unchanged. Height measurements demonstrate a structural change, not measured usability improvement or owner approval.

## Local-only screenshots

These are ignored `tmp/` files available in this checkout, not committed portable evidence:

- `tmp/phase12b-before-en-375.png`
- `tmp/phase12b-after-en-375.png`
- `tmp/phase12b-before-ru-375.png`
- `tmp/phase12b-after-ru-375.png`
- `tmp/phase12b-menu-open-ru-375.png`
- `tmp/phase12b-desktop-en-1440.png`

Additional inspected captures: `tmp/phase12b-desktop-en-768.png`, `tmp/phase12b-desktop-ru-768.png`, `tmp/phase12b-desktop-ru-1440.png`, `tmp/phase12b-zoom200-en.png`, `tmp/phase12b-zoom200-ru.png`. Captures contain synthetic project content and no account passwords or session tokens. The final header Escape-listener adjustment does not alter their rendered layout.

## Preview and manual review

Normal preview: `http://localhost:5173/app`. The synthetic screenshot project belongs to the isolated check server, not the normal application database.

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/app'
```

1. Sign in and set the browser viewport to 375px at 100% zoom. Confirm branding, English / Русский, current section and Menu remain visible. Compare the local before/after captures.
2. Tab to Menu; press Enter or Space. Traverse Workspace → Projects → Jobs → Saved jobs → Profile → Logout. Press Escape and check that focus returns to Menu. Reopen and select a destination; confirm the active section and closed menu on arrival.
3. In an unsaved synthetic project/profile form, toggle the menu and switch language. Verify text remains. In the project form, attempt to leave and cancel the existing warning; do not save or discard owner data merely to inspect navigation.
4. Resize through 768px to 1440px while focusing the toggle, a link and a language control. Verify a visible focus target and directly available desktop links. Repeat at 200% zoom and with reduced motion, then restore zoom.
5. Visit the landing while signed in to inspect its workspace entry. Log out using the separated menu action, then inspect guest login/registration entry links.

Stop after Phase 12B; visual owner review is the next step.

## Breakpoint follow-up — 2026-10-22

The owner requested correction of the intermediate-width header. The earlier
768px wrapping observations above are retained as historical evidence and are
superseded by this follow-up. Compact navigation now applies at **width < 1100px**;
the existing full desktop header applies at **width >= 1100px**.

Before choosing the boundary, the rendered full header was inspected in EN/RU
at 1024px. English fitted on one row (80.8px high), but Russian placed language
controls on a second row (176.8px high). At 1100px, both languages fitted on one
row, including branding, all five destinations, logout, language controls and
the existing 48px gaps. This justifies a higher boundary than 1024px without
shrinking controls or changing the desktop composition.

Only these files changed in this follow-up:

- `frontend/src/app/WorkspaceNavigation.tsx`: `matchMedia('(width < 1100px)')`,
  with a comment identifying the paired CSS rule. Existing state, native links,
  language placement, visibility, Escape, route reset and resize focus logic
  continue to use this same responsive state.
- `frontend/src/styles/account.css`: moved the authenticated header's compact
  padding/gap rule into `@media (width < 1100px)`. The strict comparison matches
  JavaScript exactly, including fractional widths. Other 767px/1024px rules,
  global responsive rules and landing styles remain unchanged. Existing
  `data-mobile` selectors govern the vertical disclosure and toggle; `hidden`
  continues to remove collapsed links from focus traversal.
- `docs/PHASE12B_REVIEW.md`: this appended record. `AppShell.tsx` needed no change.

### Measured results

The same synthetic workspace route `/app`, content and account were used at
100% zoom, a 900px viewport height and scroll position zero. Values include the
header border and are CSS pixels. EN and RU were measured separately and agreed:

| Viewport width | EN header height | RU header height | Navigation |
| --- | --- | --- | --- |
| 375 | 120.8 | 120.8 | Compact, closed |
| 768 | 120.8 | 120.8 | Compact, closed |
| 1024 | 120.8 | 120.8 | Compact, closed |
| 1099 | 120.8 | 120.8 | Compact, closed |
| 1100 | 80.8 | 80.8 | Desktop, links visible |
| 1101 | 80.8 | 80.8 | Desktop, links visible |
| 1440 | 80.8 | 80.8 | Desktop, links visible |

The expanded Russian header at 768px measures 433.6px. All five destinations and
logout fit in the captured viewport in normal flow. The previous 768px RU
272.8px three-row collapsed header is eliminated. The 375px composition and
1440px full desktop composition are preserved. There is no fixed height or
content clipping. All listed EN/RU widths, boundary header captures and the five
required screenshots were visually inspected; no horizontal overflow was found.

### Checks performed

- Frontend lint, typecheck and production build passed. The existing >500 kB
  bundle warning remains. Only web was rebuilt with
  `docker compose up -d --build --no-deps web`.
- At 1099, 1100 and 1101px, assertions checked responsive state, actual computed
  header padding/gap, toggle/link visibility and the desktop items sharing one
  row. This verifies both sides and the exact boundary.
- Keyboard Enter opening, Tab traversal, Escape/focus return and exclusion of
  collapsed links from focus traversal passed. Selecting Jobs closed the menu
  and retained the existing main-content route focus.
- Crossing the boundary in both directions transferred focus between the
  toggle and visible navigation links. Language-button focus survived resizing.
- A synthetic unsaved project title and contribution survived menu toggling,
  language switching and resizing between 768px and 1440px. Attempted navigation
  still opened the existing leave-page dialog; cancel retained the draft.
  The navigation/form checks recorded zero create/update/delete requests.
- Guest and authenticated landing headers retained their existing login,
  registration and workspace destinations and had no workspace disclosure.
- Actual Chrome 200% zoom at a 1440px physical viewport produced a 720 CSS-pixel
  viewport. EN/RU open menus were visually inspected; keyboard traversal and
  Escape/focus return passed without horizontal overflow. Zoom was restored
  to 100% afterward.
- Start-of-follow-up file hashes were checked to preserve all other uncommitted
  Phase 12A/12B work. `git diff --check` passed. No backend or broad model suite
  was run; no inference was requested.

Checks used a new isolated synthetic account and the existing local browser
helper on port 5184, not owner records or the normal API database. The local-only
script and results are `tmp/phase12b-followup-check.js` and
`tmp/phase12b-followup-results.json`. The script expects an authenticated synthetic
account in that isolated server. The helper is stopped after verification;
its ignored local artifacts are retained.

Required captures, all taken at scroll position zero and inspected:

- `tmp/phase12b-followup-ru-768-closed.png`
- `tmp/phase12b-followup-ru-768-open.png`
- `tmp/phase12b-followup-en-1024.png`
- `tmp/phase12b-followup-ru-1024.png`
- `tmp/phase12b-followup-ru-1440.png`

Additional local-only captures include the pre-change EN/RU 1024px headers,
the other checked widths and `phase12b-followup-header-{en|ru}-{width}.png`.
These are local evidence, not committed repository links. This remains a
focused browser check, not a screen-reader/device matrix or owner approval.
The unrelated concurrency-related 503 and model defects remain unresolved.
No token, dependency, page-content, backend, `.env`, Ollama or iz2 changes,
commit, push or deployment were made.

For visual review, open `http://localhost:5173/app`, sign in, resize to 768px,
open Menu, then resize through 1099/1100px to 1440px. Repeat in English and
Russian. The exact rebuild command from the repository root remains:

```powershell
docker compose up -d --build --no-deps web
```
