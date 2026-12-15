# Phase 13A — landing composition and scroll motion

2026-10-23. Implemented locally for visual review; not owner-approved. Starting checkout was clean on `main`, at `1289e679bdfda284d9974a1f458ef80338319b2b`. No commit, push or deployment in this pass.

## Composition and refinement

The desktop hero now pairs its headline, explanation and entry action with one connected evidence example. The old white strip with three generic boxes is replaced by four readable states: personal quotation → pending Python suggestion linked to that quotation → explicitly illustrative user confirmation → Python requirement comparison for a labeled test vacancy. The example performs no extraction, confirmation, saving or account-data requests. Existing session resolution still serves the real entry actions.

The existing later story now uses a compact blue evidence rail beside the source, suggestion/review and fictional comparison. All explanatory content stays in ordinary document flow; there are no scroll spacers. Docker remains teammate work. Pending suggestions, later user confirmation, self-report limitations, fictional employer, sample date and missing-evidence caveat remain explicit.

After inspecting the first EN/RU renders, a focused refinement shortened the blue rail's row spacing, attached its connector to the rows rather than a fixed heading offset, added an explicit Matched label in the hero and removed introductory CTA movement. At 1440×900 the EN hero is about 726px high, versus 839px before; RU is 742px versus 860px. Mobile uses the complete stacked example, so it is naturally taller than the old abbreviated diagram.

Existing landing typography exceptions, palette, Onest, global tokens, shared controls, workspace navigation and entry logic are unchanged.

## References actually inspected

- Visually rendered `docs/references/autopeerscreeshots.pdf`, pages 2, 3, 5, 7, 13 and 18–20. Used its editorial grids, rules, numbered structure and palette constraints. The current owner assignment supersedes older motion restrictions in that reference.
- [Transform9](https://www.transform9.com/?ref=land-book.com): inspected in a real browser at 1440×900 and 375px, scrolled down through multiple sections and back up, and hovered/clicked the Prescription Refill Management selector in the Tasking Agent region. Observed contrasting sections, thin rules and a selected explanation rail beside a changing visual. Did not inspect every footer interaction or infer its implementation from screenshots.
- [Contents-marker reference](https://cdn.collectui.com/amplify_video/2107441918926082050/vid/avc1/1770x1094/NvlqAyUXeO37zK73-optimized.mp4), actual URL extracted from the PDF: played in-browser and inspected distinct moments. Observed a moving marker beside otherwise stable content.
- [Card-motion reference](https://cdn.collectui.com/amplify_video/2106681918230343680/vid/avc1/2000x2000/DOHoycfAccnpdcUs-optimized.mp4), actual PDF URL: played in-browser and inspected different moments of the card/image composition. These two references are videos, so their original scroll/pointer triggers cannot be verified. AutoPeer's scroll mapping, evidence sequence and blue rail are original adaptations, not copied assets.

Reference captures are local-only under `tmp/phase13a-references/`. No separate landing screenshot accompanied the available Phase 13A text attachment; the complete running baseline hero was inspected and captured instead.

## Motion and fallback

- **Hero:** scroll progress draws the SVG connector; reverse scrolling reverses it. After the marker cleanup below, numbered stages retain single static circular borders. Text and action targets stay fixed within normal page flow.
- **Later story:** section geometry drives the connecting line, row emphasis and current section link. The visual sticks beside the existing narrative only when its measured height plus 24px above and below fits the viewport; otherwise it scrolls normally. It introduces no artificial height.
- **Corrected by the follow-up below:** both scenes enhance viewports at least **1100px wide**, with normal motion preference, regardless of height. The blue desktop rail remains displayed even when it cannot stick. Narrower viewports use the complete static hero and normal-flow narrative. Reduced motion removes scrubbing and spatial transitions; only the redundant decorative rail is omitted. All meaningful content and actions remain.
- Existing finite title/closing introductions remain; obsolete three-box animations were removed. CTA hover/focus/pressed feedback is landing-scoped, with no delayed navigation.
- Motion schedules at most one animation frame per scene, pauses in a hidden tab and removes listeners, observers and pending frames on unmount. CSS remains readable without successful motion initialization.

## Checks actually performed

- `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`: passed from `frontend/`. Vite still warns about a bundle over 500kB; no dependency or bundling changes were attempted.
- `docker compose up -d --build --no-deps web`: passed. Only web was rebuilt/recreated; API, databases, models and `.env` were untouched.
- EN/RU at 375×900, 768×900 and 1440×900: inspected screenshots and checked document width. No horizontal overflow. Both desktop scenes initialized; narrow layouts were static. Complete mobile example captures were also inspected.
- Actual Chrome **200% browser zoom**, EN/RU at all three physical viewport widths: effective CSS widths 187, 384 and 720px, DPR 2. No horizontal overflow or off-screen controls. This was browser zoom, not CSS scaling or device-scale emulation.
- Forward/reverse assertions: hero progress approximately `0 → .229 → .614 → .999 → .614 → .229 → 0`; story `0 → .25 → .50 → .75 → 1 → .50 → 0`. Connector styling changed with progress. Body/action transforms stayed `none`.
- Keyboard Enter on the evidence link changed the hash to `#suggestion`, focused the corresponding article and retained its visible outline. A touch-enabled 375px context also followed that link. CTA hover, focus and pressed styles were inspected.
- EN/RU controlled session responses: both hero and closing CTAs retained guest `/register`, incomplete-profile `/app/onboarding` and complete-profile `/app` destinations. Both actions were disabled during loading; an error-state retry performed a new session read and recovered to the guest action. These were isolated browser response checks, not new real accounts or a rerun of the authenticated product journey.
- Route away/back and language switch: listener counts stayed stable at 3 scroll, 2 resize, 3 hashchange and 3 visibility listeners, with 3 active observers. Leaving for registration removed all of these; returning restored one set. Locale switching did not duplicate them.
- Reduced-motion and forced observer/animation initialization failures left all narrative stages and navigation usable. No uncaught application errors were observed. Guest session reads can produce expected HTTP 401 console entries; deliberate session-error checks used synthetic 503 responses and do not resolve the existing backend 503 observation.
- Observed landing traffic was only the existing `GET /api/auth/me`; no model calls or writes. `git diff --check` passed. No backend suite, live inference or full FLOW-01 acceptance was run.

The earlier live-model omissions, manual-recovery limitations and Phase 11D concurrency-related 503 remain unresolved. This presentation pass does not establish production readiness, clean-machine validation or owner visual approval.

## Local evidence

All paths below are **local-only ignored artifacts**, not repository-hosted evidence links:

- Matching before/after viewport captures: `tmp/phase13a-{before,after}-{en,ru}-{375,1440}.png` (eight files; each 900px high, scroll position zero).
- Tablet: `tmp/phase13a-after-{en,ru}-768.png`.
- Complete mobile example: `tmp/phase13a-example-{en,ru}-375.png`.
- Later scene: `tmp/phase13a-after-story-ru-1440.png`; fallback: `tmp/phase13a-reduced-motion.png`.
- Zoom: `tmp/phase13a-zoom200-{en,ru}-{375,768,1440}.png`.
- **Real browser recording:** `tmp/phase13a-walkthrough.webm`, 29.04 seconds, 1440×900. Contains initial hero, slow downward wheel scrolling through both scenes, reverse scrolling, section-link hover/click and keyboard selection, then reduced-motion fallback. It is a landing walkthrough, not a product/live-AI demo. Metadata and representative decoded frames were inspected.
- Reproducible Playwright function: `tmp/phase13a-browser-check.js`; measurements: `tmp/phase13a-check-results.json`. Uses the existing browser tooling, with synthetic session responses only; no new test framework.

## Changed files

- `frontend/src/features/landing/LandingPage.tsx`
- `frontend/src/features/landing/components/HeroExample.tsx` (new)
- `frontend/src/features/landing/components/ContributionExample.tsx`
- `frontend/src/features/landing/landing.css`
- `frontend/src/features/landing/useEvidenceStory.ts`
- `frontend/src/features/landing/useLandingMotion.ts`
- `frontend/src/locales/en/landing.json`
- `frontend/src/locales/ru/landing.json`
- `docs/PHASE13A_REVIEW.md`

## Owner inspection

With the existing local stack configured and API running:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build --no-deps web
Start-Process 'http://localhost:5173/'
```

1. At 1371×742 and 100% zoom, open `/`. Read the four example states; scroll slowly through the hero and later evidence rail, then reverse direction. Repeat at 1366×650 and 1440×900; fullscreen is not required.
2. Hover the primary action; use Tab/Enter on “Follow the example” and the evidence section link. Check visible focus and immediate navigation.
3. Switch English / Русский. Repeat at 375px and 768px; inspect the full stacked example and fictional comparison. Try 200% browser zoom.
4. Enable reduced motion in browser rendering settings or the OS. Check that all explanations remain readable without scrubbing, and the entry action still works.
5. Compare the before/after captures and inspect the recording. Visual approval remains with the owner; this pass stops here.

## Follow-up — ordinary laptop heights, 2026-10-23

Reproduced the owner's issue at **1371×742 CSS px**: the old combined width/height condition initialized zero scroll scenes and hid the blue rail. The original 1440×900 recording did not cover this condition. This focused owner request supersedes the earlier 760px height restriction in the landing motion exception; it does not authorize a wider redesign.

Only `useEvidenceStory.ts`, `landing.css` and this report were edited in the follow-up. All existing Phase 13A work was preserved. `useLandingMotion.ts` was inspected and needed no further changes.

Scroll decoration now uses matching CSS/JavaScript conditions: `min-width: 1100px` and `prefers-reduced-motion: no-preference`. Sticky eligibility is separate: the translated rail's actual rendered height plus two 24px insets must fit `innerHeight`. A ResizeObserver watches the rail as well as the layout/narrative, so wrapping, font loading and locale changes recalculate eligibility. Resize also schedules a fresh measurement. A non-fitting desktop rail remains visible in normal flow. CSS restores the static layout immediately under reduced motion, and scheduled callbacks clear obsolete enhancement state when the media condition no longer matches.

The current section link now follows the narrative stage at the 40%-of-viewport reading line rather than selecting the next stage halfway through the current one. The rail's continuous interpolation and hero path still reverse naturally; no body text or action target is animated.

### Follow-up verification

| CSS viewport | EN rail, about 533px | RU rail, about 640px | Scroll decoration |
|---|---|---|---|
| 1371×742 | Sticky | Sticky | Both scenes active, forward/reverse |
| 1366×650 | Sticky | Normal flow | Both scenes active, forward/reverse |
| 1440×900 | Sticky | Sticky | Existing composition retained |

- Passed frontend lint, typecheck and production build; only the existing >500kB bundle warning remains. Rebuilt **web only** with the command above. `git diff --check` passed.
- EN/RU browser assertions checked scene availability, reversible progress, current narrative link, stable text/action transforms, no horizontal overflow and full bounds of the rail while pinned. Screenshots at all three desktop sizes were inspected.
- Checked heights 759/760/761, and immediately below/above the measured fit boundaries: EN 580/581 and RU 688/689 at 1371px width. Neither scene disappears across these heights. The thresholds are measured results, not hard-coded breakpoints.
- At 1366×650, switching EN → RU changed sticky to normal flow; switching back restored sticky without a reload. Keyboard anchor and focus survived height changes. Repeated resize/locale changes retained one listener set: 3 scroll, 2 resize, 3 hashchange, 3 visibility and 3 media-change listeners, with 3 observer instances. Leaving the landing removed them; returning restored the same counts.
- EN/RU at 375px, 768px and the 1099/1100 width boundary passed. Reduced motion retained all narrative stages in normal flow. Actual Chrome 200% zoom at a 1371×742 viewport produced 685×371 CSS px / DPR 2: readable static presentation, no horizontal overflow or clipped controls.
- No uncaught application errors in the focused checks. No backend tests, inference or product-journey rerun; existing model and concurrency-related 503 limitations remain unresolved. No commit or push.

Follow-up evidence is **local-only**, under `tmp/`:

- `phase13a-height-{en,ru}-{1371x742,1366x650,1440x900}-{hero,story}.png`; hero captures are at scroll position zero.
- `phase13a-height-{en,ru}-375.png` and `phase13a-height-zoom200-{en,ru}.png`.
- `phase13a-height-1371x742-walkthrough.webm`: **21.96 seconds**, Russian, actual browser viewport verified as **1371×742 CSS px**, showing forward/reverse scrolling through both scenes and the example anchor. The video encoder rounds the output width to 1370 pixels; the browser viewport was not changed. Metadata and decoded initial/downward/reverse frames were inspected.
- `phase13a-height-check.js` and `phase13a-height-results.json`: focused reproducible browser checks and measurements using existing tooling.

Open `http://localhost:5173/` at 1371×742, scroll down through both scenes and back up, then switch to Russian and resize to 1366×650. The rail should scroll normally when too tall, while the hero connector still responds. Repeat at 1440×900 and with reduced motion. No fullscreen or zoom workaround is required for normal laptop viewing.

## Marker cleanup and checkpoint — 2026-10-23

Removed the decorative `.sequence-number::after` rings and the later rail's moving dot (`.trace-route i`) in `landing.css` and `ContributionExample.tsx`. All seven numbered markers retain one static circular border, with unobstructed digits. Connector-line animation, the blue evidence rail, scrolling, layout and keyboard focus outlines remain intact.

The cleanup pass passed frontend lint, typecheck and build (the existing bundle-size warning remains), rebuilt web only, and checked EN/RU at 1371×742 through 11 forward/reverse scroll positions per language. Browser assertions confirmed no marker pseudo-elements, shadows, transforms or animations, single solid circular borders, no rail dot, and reversible connector/rail progress. Keyboard Enter on the evidence link still focused `#suggestion` with a visible outline. Hero/story captures were visually inspected; `tmp/phase13a-markers-{en,ru}-{hero,scroll,story}.png` remain local-only.

This source checkpoint includes Phase 13A and both follow-ups. It reuses the completed checks above: no application source edits, test reruns or Docker builds were performed for the checkpoint. Earlier statements about no commit/push describe their implementation passes. Runtime data, secrets, captures and local reference files are excluded. Owner visual approval and the existing model/concurrency-related 503 limitations remain unresolved.
