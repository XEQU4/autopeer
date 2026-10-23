# Landing redesign handoff — 2026-10-20

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

## Result

A new landing composition at `/`: dominant two-line Onest display type, an original
project/skill/opportunity graphic, a three-stage narrative with a connected sticky
evidence illustration, and a large split closing statement/action scene. The
intro assembles over 900ms; native scroll draws the evidence route and aligns the
same Python tile with a requirement frame; the closing ribbon resolves over 700ms.
CTA arrows have hover/focus movement and content-only press feedback.

Static composition and motion were inspected in Chromium, including intermediate
frames. The design is ready for owner visual review; it is not owner-approved.
No claim of exact reference fidelity or cross-browser performance parity is made.

## References and exceptions

All 20 unique external PDF links were inspected: Transform9, 16 videos, 3 stills.
None were unavailable. Videos decoded during playback and were sampled at nine
timestamps each; those stills establish states, not smoothness or original easing.
See [the complete audit](REFERENCE_AUDIT.md) and [storyboard](LANDING_STORYBOARD.md).

The owner-authorized landing exceptions are documented in
[DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md): 40–96px responsive display type, larger
closing typography, 40/56px insets, landing CTA arrow tile, 900/700ms scene timing,
and a bounded native-scroll illustration. Shared palette/control tokens stay intact.

## Files changed

- `frontend/src/features/landing/LandingPage.tsx`
- `frontend/src/features/landing/components/ContributionExample.tsx`
- `frontend/src/features/landing/components/ExampleMatch.tsx`
- `frontend/src/features/landing/landing.css`
- `frontend/src/features/landing/useLandingMotion.ts`
- `frontend/src/features/landing/useEvidenceStory.ts` (new)
- `frontend/src/locales/en/landing.json`
- `frontend/src/locales/ru/landing.json`
- `docs/DESIGN_SYSTEM.md`
- `docs/design/REFERENCE_AUDIT.md` (new)
- `docs/design/LANDING_STORYBOARD.md` (new)
- `docs/design/LANDING_REVIEW.md` (new)
- `README.md`

Existing uncommitted work was preserved. Hash comparisons found no changes to
the protected shared styles/Button, routing/shell, i18n initialization, dependency
manifests/locks, backend app files, Compose, `.env`, scope or original PRDs.
No dependencies were added, no data changed, no unrelated services stopped,
and no commit, push or deployment performed.

## Checks performed

| Check | Result |
|---|---|
| Frontend lint, typecheck, production build | Passed |
| Docker web image rebuild and startup | Passed; source copied into rebuilt image |
| EN/RU at 375, 768, 1440, 1920px, 100% zoom | No horizontal overflow; inspected screenshots |
| Same widths/languages at true Chrome 200% zoom | No horizontal overflow; CSS widths 187, 384, 720, 960px |
| Hero intermediate frame and final state | No clipping observed; 7 coordinated finite animations, total 900ms |
| React Strict Mode and language change | One actual 7-animation intro; locale change does not replay it |
| Story stages and reverse/rapid scrolling | Source stays connected; reversible line/tile transforms; text always visible |
| Direct stage links, anchor reload and focus | Correct target/hash/focus, approximately 24px top margin |
| Keyboard | All 12 real controls visibly focused, including white closing CTA focus |
| Touch at 375px | Language selection, stage navigation and CTA work with one tap |
| Reduced motion, initial and toggled during intro | Zero running effects after preference event; static complete narrative |
| Missing/throwing animation/observer APIs | All three stages readable; no sticky enhancement required |
| Simulated hidden-tab event | Seven running hero effects canceled immediately |
| Text contrast | 79 rendered text elements sampled; minimum 5.37:1; no failures below 4.5:1 |
| Hover/selected contrast | Blue/white combinations switch immediately; no low-contrast color interpolation |
| Both CTAs and `/app` | Existing preview destination and main focus preserved |
| Translated 404 and language persistence | Preserved |
| Landing network | No API or external requests during reload |
| Existing API health | Direct health endpoint returns `status: ok` |

The static source, exact evidence, pending status and later comparison are distinct.
The illustrative vacancy retains its fictional employer, Astana, sample creation
date and no original-listing link. Scrolling does not confirm or save anything.

The implementation/review/correction cycle fixed Cyrillic transport corruption,
tablet word splitting, a diagram label overlap, premature stage indication,
unnecessary tall fallback graphics, and color interpolation that could reduce
contrast. A visible illustrative label also identifies the whole story.

Limits: Chromium/Chrome on this Windows environment, simulated touch and OS motion
preference. No physical-device, Safari/Firefox, screen-reader or low-end GPU testing.
No authentication behavior exists in this checkout to exercise; its existing
unauthenticated `/app` shell was preserved. Core PRD gates remain unimplemented.

## Review artifacts

All artifacts are local, under the ignored `tmp/` folder.

| View | Before | After |
|---|---|---|
| Desktop EN, 1440×900 viewport | Before (local-only: `tmp/redesign-before-en-1440.png`) | After (local-only: `tmp/redesign-en-1440-zoom100.png`) |
| Desktop RU, 1440×900 viewport | Before (local-only: `tmp/redesign-before-ru-1440.png`) | After (local-only: `tmp/redesign-ru-1440-zoom100.png`) |
| Mobile EN, 375×812 viewport | Before (local-only: `tmp/redesign-before-en-375.png`) | After (local-only: `tmp/redesign-en-375-zoom100.png`) |
| Mobile RU, 375×812 viewport | Before (local-only: `tmp/redesign-before-ru-375.png`) | After (local-only: `tmp/redesign-ru-375-zoom100.png`) |

Additional screenshots: `tmp/redesign-{en,ru}-{375,768,1440,1920}-zoom{100,200}.png`;
hero viewport crops: `tmp/redesign-hero-{en,ru}-{375,768,1440,1920}.png`.
Desktop full-page screenshots capture a sticky illustration at one document
position; use the viewport story captures and recording to inspect its continuity.
Playwright's normal screenshot helper produced blank scrolled captures at true
200% zoom. A direct Chrome DevTools viewport capture verified the visible focused
stage instead: Russian evidence at 200% (local-only: `tmp/redesign-zoom200-cdp.png`).

Intermediate hero: 260ms frame (local-only: `tmp/redesign-hero-intermediate.png`).
Story: source (local-only: `tmp/redesign-story-0.png`),
evidence (local-only: `tmp/redesign-story-1.png`),
comparison (local-only: `tmp/redesign-story-2.png`).

Walkthrough: desktop video, 37.64 seconds, 1440×900 (local-only: `tmp/redesign-desktop-walkthrough.webm`).
Exact path:
`D:\MyProjects\MyOwnProjects\autopeer\tmp\redesign-desktop-walkthrough.webm`.
The recording shows load → forward/reverse story scrolling → keyboard stage link →
closing → CTA → existing `/app`. Screenshots alone do not demonstrate smoothness.
The final recording was made in an isolated Chrome instance to avoid a capture
glitch in the shared browser. Playback decoding and nine presented frames across
the sequence were checked; the closing remains correctly visible at 33 seconds.

## Launch and click-through

From PowerShell, with Docker Desktop running:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build web
Start-Process 'http://localhost:5173/'
```

For a full application launch after the existing environment setup:
`docker compose up -d --build`.

1. Review the opening at 100% zoom; compare the linked baseline.
2. Scroll forward/back through the story, then use the three numbered links.
3. Read the pending Python suggestion and the explicitly later comparison.
4. Switch to Russian, refresh, and repeat on mobile and at 200% zoom.
5. Enable reduced motion; check the complete static sequence.
6. Tab to and activate both preview CTAs; verify `/app`.

Stop here for visual review. No next phase is authorized by this deliverable.
