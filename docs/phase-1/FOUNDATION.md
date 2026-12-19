# Application foundation verification

**Task:** P1-001. **Verified:** 2026-11-07T22:07:20Z. This is a foundation milestone; the phase 1 gate and product capabilities remain subject to their separate tasks.

## Changes

- Pinned the package-manager workflow to pnpm 12.5.1 and Node 24.17+ within Node 24; toolchain checks reject unsupported invocations.
- Selected the webpack build path that works in this environment. Removed ignoreBuildErrors; production builds now perform TypeScript validation.
- Served the exact existing Sansita/Nunito Sans/Lora WOFF2 files locally, preserving all 36 binaries, 84 subset/style/weight faces, three fallback faces, and ten Latin preloads. Bundled their OFL notices and provenance manifest.
- Removed production analytics and its runtime dependency.
- Added typed server-configuration validation and a CLI check. Startup checks configuration first; errors identify fields without printing their values. Configuration validation does not establish database connectivity or owner setup.
- Added actual configuration/toolchain/CLI tests and the current setup guide.

## Executed evidence

| Check | Result |
| --- | --- |
| Main-workspace pnpm test | PASS: 35 tests across three files. |
| Main-workspace pnpm typecheck | PASS: Next route type generation and strict TypeScript check. |
| Main-workspace pnpm build in default restricted environment | PASS: webpack compile, TypeScript validation, and static route generation; no Google Fonts access required. |
| Clean source copy | 146 first-party files copied into .cache/verification/p1-001-clean-20261108, with no node_modules or .next cache copied. |
| Clean-copy pnpm install --frozen-lockfile | PASS: unchanged lock accepted, 373 packages installed from the package store, toolchain preinstall check passed. This verifies a clean dependency tree using an existing store, not a cold internet download. |
| Clean-copy pnpm typecheck, pnpm test, pnpm build | PASS: route/type checks, all 35 tests, production compile/type validation/static generation. |
| Clean-copy pnpm start --port 3150 | PASS on localhost with explicitly synthetic configuration; HTTP 200 and expected heading/font references observed. No live database or model request was made. |
| Font manifest verification | PASS: all 36 current font files match the pre-change binary hashes. |
| Browser resource inspection | No off-origin resource requests on the checked page; no Google Fonts/analytics markup. |
| Rendered style inspection | Root 18px, body class 20.25px, display 78.75px, original families and palette retained. Native screenshot visually inspected. |
| git diff --check | PASS at verification. Existing Git LF/CRLF notices for active files are informational. |

## Failures and limitations retained

- The first two CLI tests failed on a real CommonJS/ESM import mismatch in @next/env. Switched the command to the module's supported default import and reran all tests successfully; assertions were retained.
- Added type:module to resolve Node/Vite module-format warnings rather than suppressing them.
- An additional frozen-lock check in the restricted main workspace stalled on supply-chain network verification and was stopped. The network-enabled isolated clean install completed successfully; the stalled invocation is not counted as passed.
- Initial comparison captures occurred during the entrance animation or triggered the already-known still-canvas resize bug. Native capture after waiting for the actual animation state was inspected. Whole-image masks differed under compositor/background/timing changes and are not presented as a passing pixel-equality test.
- The canonical native render is [desktop-native-after-foundation.png](desktop-native-after-foundation.png). The earlier [comparison capture](desktop-home-after-foundation.png) is diagnostic only. The approved pre-change baseline was not overwritten.
- The standalone configuration command validates values, not service reachability. PostgreSQL transactions, owner authentication, private asset authorization, provider behavior, spending, and hosted recovery are not yet established.
- Full lint/CI/browser integration harness work remains P1-003. No phase 1 or release gate is marked complete by these unit checks.

Current setup: [SETUP.md](../SETUP.md). Next task: P1-002, typed contracts and real PostgreSQL persistence.
