# Design and runtime baseline

**Task:** P0-002. **Recorded:** 2026-11-07T21:40:28.677Z. **Owner timezone date:** 2026-11-08. Source review: [CODE_REVIEW.md](../CODE_REVIEW.md). Design rules: [DESIGN.md](../../DESIGN.md).

## Build and startup results

| Actual command / action | Result |
| --- | --- |
| node node_modules/next/dist/bin/next build, telemetry disabled, default sandbox | FAIL: Google Fonts downloads unavailable. |
| Same Turbopack build with network-enabled execution | FAIL: CSS/PostCSS worker exits before Turbopack connects; no valid build success claimed. |
| node node_modules/next/dist/bin/next build --webpack, telemetry disabled, network-enabled execution | PASS: compiled and generated / and /_not-found. Current config explicitly skipped type validation; the separate TypeScript check passed under P0-001. |
| node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3148 in default sandbox | Server reported ready, but the external browser connection timed out. This instance was stopped. |
| Same localhost-only start with network-enabled execution | PASS: ready and reached by ego-browser. No public deployment was made. |

No application source/configuration was changed to capture this baseline. Build cache output is generated evidence, not committed implementation. Successful webpack compilation does not fix or establish the default Turbopack path.

## Capture conditions

- Browser: ego-browser Chromium, guide version 2.2.0. Captures were inspected with the image viewer.
- Seed state: Clara Vance, Tier II, signature scene, muted sound. No external model request was made.
- Desktop: actual native viewport 1524×727, Still Cotton selected using the existing control.
- Mobile: CDP CSS viewport 390×844 with mobile:false; this is responsive viewport inspection, not a real-device/touch qualification. Home uses Liquid Silk after reload to avoid the known still-mode resize failure.
- Desktop viewport overrides do not persist across ego-browser script rounds; dimensions were read from actual output PNGs rather than assumed from an earlier override.
- Fonts were allowed to finish loading. Computed root/body/display sizes are in [browser-evidence.json](browser-evidence.json).
- Capture hashes and dimensions are in that same evidence file. Animated paper is time-dependent; do not treat whole-image equality as a universal visual acceptance test.

## Captures

| Capture | Purpose |
| --- | --- |
| [Desktop home](screenshots/desktop-home.png) | Existing brand, navigation, type hierarchy, editorial composition. |
| [Desktop scene](screenshots/desktop-scene.png) | Existing scene chapter and character selector; sticky-header overlap is visible. |
| [Desktop memories](screenshots/desktop-memory.png) | Midnight surface, display typography, category controls. |
| [Desktop chat](screenshots/desktop-chat.png) | Existing correspondence composition, portrait sidebar, composer, and visible native bars. |
| [Mobile home](screenshots/mobile-home.png) | Approved paper/typography at 390px width. |
| [Mobile chat](screenshots/mobile-chat.png) | Current layout defect: cramped transcript and clipped heading/send edges. |
| [Still-mode resize failure](screenshots/mobile-still-resize-defect.png) | Explicit defect evidence: canvas becomes black after resize. This is not an approved color/background target. |

## Runtime reproductions

1. Sent the synthetic text Audit persistence check through the actual UI. The current timed browser generator produced the reply; this was not a live-model test.
2. Observed three transcript bubbles, then saved the synthetic user message as memory. The transcript reset to one opening bubble. The marker remained visible in the memory sidebar because it had been added to character memory. This reproduces CR-005 without implying durable storage.
3. Pressed Escape while the dialog was open. It remained open, reproducing the missing keyboard behavior in CR-026.
4. Closed and reloaded the page. Memory count returned to the initial three seed memories, confirming the browser-only state limitation.
5. At 390×844, the transcript region had only 80px client height for 1207px of content. The screenshot also shows clipping around the rounded dialog's header and composer.
6. Resizing after selecting Still Cotton cleared its canvas without a redraw. Preserved the black capture separately and recaptured the proper mobile home after reload in Liquid Silk mode.

These observations establish the baseline and regression requirements. They are not a passing production test suite. Cross-browser, actual phone/touch, real database/model, private access, and hosted recovery gates remain pending in the ledger.
