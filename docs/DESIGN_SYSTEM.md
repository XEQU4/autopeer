# Design System B, version 1.0

Status: accepted by owner, 2026-10-18. Frozen baseline. Changes require an explicit owner request or a documented accessibility fix; no screen-by-screen redesign.

## Tokens
| Token | Value |
|---|---|
| background | #F6F3EE |
| surface | #FFFFFF |
| foreground | #141414 |
| muted-foreground | #5C5C5C |
| primary / primary-foreground | #0B59DE / #FFFFFF |
| brand-secondary | #B38144 |
| border / input | #867B6C |
| success | #187049 |
| warning | #936000 |
| danger / danger-foreground | #B42332 / #FFFFFF |
| focus | #0B59DE, 2px outline with 2px offset |
| font | Onest, system-ui, sans-serif |
| font weights | 400, 500, 600, 700 |
| type scale px | 14, 16, 20, 24, 32, 36, 40, 56 |
| body | 16px / 24px |
| metadata | 14px / 20px |
| hero | 56px desktop, 36px mobile; line-height 1.12 |
| other heading line-height | 1.2 |
| spacing px | 8, 16, 24, 32, 48, 64, 96 |
| radii | control 12px, card 16px, modal 24px |
| card padding | desktop 32px, mobile 24px |
| shadow | cards none; floating UI 0 8px 24px rgb(20 20 20 / 8%) |
| motion | fast 160ms, normal 200ms; no nonessential motion under reduced-motion |
| content width | max 1200px; mobile gutters 16px, desktop 32px |
| control height | min 48px |

## Dark theme — owner request, 2026-11-11

The owner explicitly requested a second theme with a moon/sun switch. This
supersedes the earlier light-only restriction; the existing light theme remains
the default. The explicit choice is stored locally and applied before rendering.
The dark theme uses the same typography, spacing, controls and product semantics.

| Token | Dark value |
|---|---|
| background / surface | #141715 / #232925 |
| foreground / muted foreground | #F1F4EF / #B7C2B9 |
| primary / primary foreground | #84D99F / #102016 |
| border | #8F9F92 |
| success / warning / danger | #92E4AB / #EDB96F / #FF9D9D |
| danger foreground | #251112 |

Dark-theme contrast checks include foreground/background 16.27:1, muted/surface
8.08:1, primary/surface 8.77:1 and primary foreground/primary 10.00:1. Statuses
retain descriptive text and icons; the theme choice does not change user data.
Landing story navigation changes its text and background colors immediately to
avoid a low-contrast intermediate state during simultaneous color transitions.

Use white text on the same blue in hover/active; express state with underline for links and inset white borders for primary buttons rather than inventing extra colors. Disabled controls retain readable labels and use disabled semantics with an explanation when necessary. Do not reduce text opacity.
Decorative section rules may use border color at 20% opacity; never use these faint rules as the sole indicator of a control boundary. Functional input borders use the opaque token. No new colored badge backgrounds: status text/icons on white or base.

## Contrast, calculated for opaque sRGB colors
| Foreground | On base | On white |
|---|---:|---:|
| #141414 | 16.64 | 18.42 |
| #5C5C5C | 6.04 | 6.69 |
| #0B59DE | 5.42 | 6.00 |
| #B38144 | 3.09 | 3.42 |
| #867B6C | 3.75 | 4.15 |
| #187049 | 5.50 | 6.08 |
| #936000 | 4.85 | 5.37 |
| #B42332 | 5.88 | 6.51 |

Normal text minimum 4.5:1. Bronze and border tokens fail normal text; use neither for small text. White on blue 6.00:1; white on danger 6.51:1. Recheck actual states if compositing changes. Status always includes text/icon, not color alone.

## Reference interpretation
docs/references/autopeerscreeshots.pdf (historical local-only reference, not committed): screenshots provide structure only. The final design instructions override earlier labels. No pricing, inbox, uploads, bento, dark theme, neon green, gradients, pixel art, fake testimonials or unsupported customer claims.

## Landing motion exception — owner request, 2026-10-20

PHASE 02C explicitly permits visible, restrained motion on the landing only,
superseding the earlier transitions-only/no-icon-animation interpretation.
This is not approval of the finished visual design or permission to change the
Phase 02B composition, palette, typography, global tokens or shared controls.

- One easing: `cubic-bezier(0.22, 1, 0.36, 1)`.
- Landing-scoped durations: press 120ms, hover/focus 200ms, example 240ms,
  entrance 480ms, decorative line drawing 600ms; sibling stagger 60ms,
  at most 180ms total.
- One-time hero and inner-section settling (10px, opacity 0.94 to 1);
  one decorative SVG stroke reveal. Text has full opacity at rest; this transient
  entrance is the narrow exception to the opacity rule. Ruled boundaries remain stationary.
- CTA arrow feedback, content-only press scaling with a stable hit area,
  section-link underlines/smooth anchor navigation, and a single short
  Lucide icon response per process-cell pointer entry.
- Two accessible illustrative explanation tabs; selected indicator travel
  and a short panel transition. These do not extract, confirm or save skills.
- Default content is visible. Observer/animation failure must leave it readable.
  Entrances do not replay on scrolling back or switching locale. Focus and deep
  links expose targets immediately; effects never delay navigation.
- Reduced motion disables entrances, line/icon movement, press scaling,
  animated indicator travel and smooth scrolling. Preference changes cancel
  running effects and leave readable final content.
- No loops, parallax, scroll scrubbing, animated layout dimensions, hidden
  content awaiting entrance, persistent `will-change`, animation libraries,
  reference assets, video embeds or new network calls.

## Landing art-direction exception — owner request, 2026-10-20

The newer “AutoPeer landing art direction and motion redesign” assignment
supersedes the Phase 02B composition and Phase 02C restrictions above for `/`
only. It explicitly authorizes display typography and a substantial scroll scene.
It does not change application/control tokens or establish visual owner approval.

- Onest and the cream/white/blue/bronze palette remain unchanged.
- `--landing-display: clamp(40px, 6.12vw, 96px)` (about 88px at 1440px),
  line-height 1.04, letter-spacing -0.055em, weight 500. At extreme widths
  below 360 CSS px the headline is 36px. Natural language-specific wrapping.
- `--landing-heading: clamp(36px, 4vw, 56px)`; closing display
  `clamp(40px, 6.2vw, 88px)`. Graphic skill title 48/56px and mobile 32px.
  Body stays 16/24px; source excerpts use 20/30 or 24/33.6px.
- Landing composition adds 40/56px section insets, a 64px CTA surface, 48px
  arrow tile with 8px inner radius, and 40px numbered narrative markers.
  Shared Button, control styles, card radii and global spacing remain intact.
- `--landing-intro: 900ms`, `--landing-scene: 700ms`,
  `--landing-feedback: 200ms`; press 120ms; easing remains
  `cubic-bezier(.22, 1, .36, 1)`. Hero groups assemble from distinct directions
  with up to 160ms stagger inside the 900ms sequence. Text does not fade.
- Bounded sticky evidence illustration only at >=1100px width and >=760px
  height with motion enabled. Native scrolling drives a connecting stroke,
  paper orientation, and Python tile alignment. No wheel interception,
  spacers, simulated processing, approval or persistence.
- Every narrative stage is always visible in ordinary document flow and
  addressable by an anchor. At smaller sizes, reduced motion or initialization
  failure the hero supplies the static project/skill/opportunity overview and
  the narrative becomes a centered static sequence. No duplicated tall diagram.
- No animation dependency. Observers/listeners/frames are cleaned up. Hidden
  tabs cancel finite effects and suppress scroll updates. Initial discarded
  Strict Mode setup is canceled before its first animation frame. Language
  changes reflow content without replaying the introduction.
- Focus, hashes and preference changes settle finite effects; native direct
  anchors stay readable. Informational cards are not controls. CTA focus,
  hover and press responses are confined to landing styles.

Reference evidence: [audit](design/REFERENCE_AUDIT.md).
Composition and fallback behavior: [storyboard](design/LANDING_STORYBOARD.md).

## Landing and decorative accents — owner request, 2026-11-06

The owner requested a clearer, less ornamental interface using the references in
`docs/references/` while retaining the existing palette and concept. This update
supersedes the earlier landing display-size, introductory animation, CTA tile and
closing-ribbon details above. The first focused pass changes the landing and removes
the short decorative bronze rule from shared page headings. Source excerpts use a
neutral background instead of a decorative bronze stripe.

- Landing display type is `clamp(40px, 5.5vw, 80px)`; the hero shows a clearly
  labelled illustrative example, and the closing section uses a simple action panel.
- The introduction is a short 480ms vertical movement without rotation; CTA arrows
  give restrained hover/focus feedback. Reduced motion disables these effects.
- The story retains numbered sections and an optional desktop scroll-linked guide.
  It never approves or saves a skill. On smaller screens and with reduced motion,
  the complete narrative remains in normal document flow.
- Onest, the semantic palette, contrast, existing control tokens, explicit review,
  English/Russian support and honest fictional-vacancy labels remain required.

## Workspace and projects — owner request, 2026-11-06

The workspace places recent projects first, with profile direction and vacancy access
beside them on desktop and below them on mobile. Project lists use consistent white
cards with a clearly identified link, draft metadata and a saved date; a missing
description is stated rather than invented. The existing loading, retry, empty and
pagination states remain available. Card links retain visible keyboard focus and
their small arrow feedback respects reduced-motion preferences.

## Project detail and review — owner request, 2026-11-11

Project detail groups the person's role with their contribution and keeps the
project description in a separate surface. Editing is the main project action;
vacancy comparison stays in the review overview. The overview and analysis
controls use the same quiet card treatment as the project list. Suggestions,
source quotations, review decisions, stale-source warnings and AI disclosures
retain their existing behavior and labels.

## Profile and onboarding — owner request, 2026-11-11

The profile editor uses a surface card consistent with projects and vacancies.
The introduction explains privacy and the role of preferences; a localized count
helps users choose between one and three target roles. Onboarding and profile use
the same fields and validation, and existing save and session-recovery behavior
remains unchanged in both light and dark themes.

## Registration and sign-in — owner request, 2026-11-11

Account forms use the same surface-card treatment as the profile editor, with
clear privacy guidance and distinct sign-in and registration progress messages.
Existing password validation, error handling and session behavior are unchanged.

## Future skill card
Vertical layout: skill title/category; AI-suggested status; usage context; verbatim source quote in a base-colored area; optional involvement choices; Confirm/Edit/Remove. No preselection. Teammate/tutorial choices do not create practical personal claims. Manual additions are labeled. User-approved remains self-reported.

## Jobs and comparison — owner request, 2026-11-11

The catalog and saved jobs use the same quiet card treatment as projects; the
filters form a separate surface. The comparison summary, individual requirements
and separately checked conditions use readable surfaces without decorative rules.
The source, dates, sample labels, evidence, review status and save behavior remain
visible and retain their existing meaning.

## Job card requirements
Title/company/location; source and last-check date; vertically stacked Matched (project source), Not found in profile, Verify separately. Separate required/preferred requirements. Optional transparent counts, no offer percentage. Save and Open original posting have different meanings. Synthetic source links never impersonate real postings.
