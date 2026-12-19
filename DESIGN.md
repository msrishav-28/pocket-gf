# Approved visual system

Recorded under P0-002 on 2026-11-08 (owner timezone). This describes the current approved interface, grounded in source and inspected browser captures. Product behavior and accessibility fixes must preserve this identity. Read [the project plan](PROJECT_PLAN.md) and [baseline evidence](docs/phase-0/BASELINE.md) together with this document.

## Visual identity

L’Heure Corail is an editorial character salon on warm blush paper. Its signature is the combination of expressive Sansita headings, literary Lora italics, coral writing, large curved portrait vessels, wax-seal-like pills, angled photographic bleeds, and a midnight memory plate. New screens should feel like further chapters of the same salon.

| Role | Existing value |
| --- | --- |
| Paper | #fce1e3 |
| Coral | #db404f |
| Midnight | #0e1736 |
| White | #ffffff |
| Display/headings | Sansita, principally weight 700 |
| Body/control copy | Nunito Sans, 400/600/700 |
| Literary prose | Lora, normal/italic; the code's Clarkson alias maps to Lora |
| Main content width | 1200px maximum with responsive gutters |
| Portrait/surface curvature | 90px |
| Primary pill curvature | 300px |
| Dialogue/message curvature | Existing 48px and related nested radii |
| Editorial rhythm | Existing 11/15/28/40/48/58/86/95/144px spacing patterns |

The actual CSS has an 18px root. Its .type-body and prose classes compute to **20.25px**, and the display maximum computes to **78.75px**, despite source comments describing 18px/70px. At the captured 390px viewport, the display computes to **51.3px**. Preserve observed rendering; do not normalize these values merely to match an inaccurate comment.

## Composition and controls

- Preserve the magazine-like asymmetry, staggered character folio, generous vertical space, underlined wayfinding, blush-glass treatments, diagonal bleeds, and dark memory chapter.
- Keep the existing character portraits and authored voice/scene material as seed content. Treat starter memories as labelled fictional context under the agreed conversation model.
- Extend existing buttons, fields, surfaces, typography, and icons for setup, sign-in, history, provider settings, recovery, and failure states. Avoid introducing an unrelated dashboard theme.
- Keep visible focus, semantic controls, usable keyboard behavior, and honest pending/empty/error states. Existing accessibility defects do not become design requirements.
- Preserve scrolling by touch, wheel, trackpad, and keyboard while removing all native/custom scrollbar tracks and handles, including in textareas and menus. Current screenshot scrollbars are documented defects, not approved final details.

## Atmosphere and motion

The current paper is a GLSL WebGL canvas with Liquid Silk, Soft Breath, and Still Cotton modes. Sounds are generated locally through Web Audio and default to muted. Use purposeful motion; reduced-motion preferences, resource cleanup, low-power behavior, and usable no-GPU fallbacks are release requirements.

Preserve the exact font families and appearance when removing build-time network dependencies. Compare real renders and font-file provenance rather than substituting an approximate font. Do not enable sound automatically.

## Baseline and known failures

[Baseline evidence](docs/phase-0/BASELINE.md) links the six representative captures and one explicit failure capture. Desktop images are 1524×727; mobile images are a 390×844 narrow Chromium viewport. They are evidence of current appearance, not a claim that mobile usability or the final release gates pass.

The black canvas after resizing Still Cotton, clipped/cramped mobile chat, sticky-header anchor overlap, missing dialog keyboard handling, and visible scrollbars require fixes. Preserve the visual language while correcting those failures.
