# Independent code-only review

**Task:** P0-001. **Reviewed:** 2026-11-07T21:29:58Z. **Source baseline:** a69060ab0271e19db7ea5205da74de80f98b42db plus the previously approved documentation bootstrap.

## Project map

L’Heure Corail currently presents an editorial character salon, scene editor, portrait selector, memory vault, and chat chamber. The interface has a coherent visual identity, but its saved-looking data and chat replies live in browser memory. A separate legacy server contains intended conversation storage and local-model access; the interface does not call it, and a syntax error prevents that server from loading.

The moving parts are a Next.js website, an unconnected Express server, SQLite code, an Ollama client, optional sound and WebGL effects, static portraits, shell setup scripts, and backend-only deployment/CI files. There are no implemented staff tools, jobs, emails, PostgreSQL migrations, owner sign-in, hosted model integration, or application tests.

Healthy foundations include reusable character seed content, cohesive visual components, strict TypeScript configuration that passes its current check, and a dependency lockfile with integrity entries. Release blockers include the disconnected send/save journeys, missing ownership boundary, unreliable storage semantics, unavailable fresh build font downloads, and absent meaningful quality gates.

This review changes documentation/evidence only. Product changes follow the ledger dependencies. Archived findings and prose were excluded as proof; all observations below came from current code or the commands recorded here.

## Technical appendix

- **Website:** Next 16.4.3 / React 19.2.4 / TypeScript 5.7.3 / Tailwind 4.3.3. Root Node is v24.17.0; installed pnpm reports 12.5.1 while the package requests 12.3.4.
- **Frontend state:** app/page.tsx owns character/scenario/memory state; the chamber owns local messages and a timed reply generator. No fetch/WebSocket/storage bridge or Next API route exists in the source inventory.
- **Legacy server:** Express ESM JavaScript, import-time SQLite initialization and listener, caller-supplied identities, process-local conversation cache, REST plus WebSocket chat. No authorization boundary exists.
- **Data definitions:** three inline SQLite tables; no versioned migrations. Message IDs are regenerated on every save. The declared Redis service is unused by runtime code.
- **Deployment:** backend-only Node 18 Dockerfile and Compose, with unpinned Ollama latest image and public port mappings. No current Vercel configuration or independent local/hosted database setup exists.
- **Dependencies:** the entire 3,520-line lock was loaded and parsed using the installed js-yaml package. One root importer, 397 packages/snapshots, integrity present for every package, and no custom tarball/repository/directory resolutions. This structural review is not a vulnerability scan or a clean-install proof.
- **Assets:** 19 assets were inventoried and hashed; SVG content was inspected for executable/external references. Raster assets were inspected as binary inventory, not source code. Visual qualification belongs to P0-002. Ten product images total 16,475,785 bytes.
- **Repository boundaries:** all top-level first-party areas were included. Dependencies, .git internals, generated .next artifacts, TypeScript cache, and historical Markdown were excluded from source coverage.

## Executed checks and limitations

| Check | Actual result |
| --- | --- |
| node node_modules/typescript/bin/tsc --noEmit --incremental false | PASS, exit 0; establishes current frontend typing only. |
| node --check backend/src/main.js | PASS syntax only. |
| node --check backend/src/memory_manager.js | PASS syntax only. |
| node --check backend/src/personality.js | PASS syntax only. |
| node --check backend/src/ollama_client.js | FAIL, exit 1: yield at line 140 is invalid in an ordinary async method. |
| NEXT_TELEMETRY_DISABLED=1; node node_modules/next/dist/bin/next build | FAIL, exit 1: cannot fetch all three Google font families. Type checking is also explicitly bypassed by current build configuration. |
| Complete lockfile parse | PASS: one importer, 397 packages and snapshots, all integrity entries, no custom resolution sources. |
| Search for API/storage calls, schemas, tests, ownership checks, and duplicate patterns | Recorded against the complete file inventory and the findings below. |
| Legacy server/database/model end-to-end | NOT RUN: backend dependencies, backend lockfile, and data directory are absent; module syntax already blocks loading. No real-driver/database success is claimed. |
| Docker, Ollama, PostgreSQL local availability | Not on PATH and not found at checked standard install paths. This does not prove no alternate installation exists. |
| Hosted deployment, external model, and real model output | NOT RUN. These are later required gates; fixtures/source inspection cannot substitute. |

An initial lockfile helper looked for a yaml package that was not installed and failed before parsing. It was corrected to use the installed js-yaml package; the full parse succeeded. No product source was changed to make an audit check pass.

## Findings and repair ownership

Priority is relative to release readiness: Blocker prevents a required startup/journey; High risks privacy, integrity, or core functionality; Medium/Low requires planned completion or qualification. Static findings are not represented as exploited vulnerabilities or runtime reproductions.

| ID | Priority | Finding and source | Evidence / consequence | Tracked repair |
| --- | --- | --- | --- | --- |
| CR-001 | Blocker | **Backend cannot be parsed** — [backend/src/ollama_client.js:128](../backend/src/ollama_client.js#L128) | pullModel contains yield in an ordinary async method; node --check fails at line 140, so main.js cannot import this module. | P1-001, P2-002 |
| CR-002 | Blocker | **Backend resource access has no owner boundary** — [backend/src/main.js:113](../backend/src/main.js#L113) | Routes and WebSocket messages trust supplied userId or conversationId. Reads, writes, deletion, preferences, and model access have no session or per-record authorization; CORS is unrestricted at line 28. | P1-004, P5-002 |
| CR-003 | Blocker | **Visible chat uses canned browser replies** — [components/correspondence-chamber-modal.tsx:88](../components/correspondence-chamber-modal.tsx#L88) | Send appends local state and invokes generateContextualRoleplayReply after 650 ms. There is no frontend HTTP/WebSocket client or Next API route; refreshing loses the session. | P2-001, P2-002, P2-003 |
| CR-004 | High | **Save configuration reports success without saving** — [components/scenario-setup-atelier.tsx:741](../components/scenario-setup-atelier.tsx#L741) | The action only sets savedNotice and clears it after 2600 ms. All page data is held in useState at app/page.tsx:21; there is no durable save or leave warning. | P3-001 |
| CR-005 | High | **Saving a memory or editing a character resets chat** — [components/correspondence-chamber-modal.tsx:66](../components/correspondence-chamber-modal.tsx#L66) | The initialization effect depends on the whole character object and replaces messages with the opening letter. Memory handlers replace that object in app/page.tsx:110; reopening also resets history. | P2-003, P3-001, P3-004 |
| CR-006 | High | **Reply timers outlive their intended conversation** — [components/correspondence-chamber-modal.tsx:104](../components/correspondence-chamber-modal.tsx#L104) | The timer is not cancelled or tied to an attempt/conversation. Closing, reopening, changing character, or sending repeatedly can append stale replies; there is no in-flight send guard. | P2-001, P2-003 |
| CR-007 | High | **Repeated saves can duplicate stored messages** — [backend/src/memory_manager.js:135](../backend/src/memory_manager.js#L135) | Each save loops over all supplied messages and allocates a new random ID for every message. It does not retain message IDs or enclose the conversation/messages in a transaction. This is a static SQL/code finding; the actual driver was not executed. | P1-002, P2-001 |
| CR-008 | High | **Saving replaces conversation metadata** — [backend/src/memory_manager.js:137](../backend/src/memory_manager.js#L137) | INSERT OR REPLACE omits created_at/is_archived, and chat callers omit title. Repeated saves can reset metadata and archive state. createdAt/lastUpdated are also recreated rather than restored on reload in main.js:157. | P1-002, P3-003 |
| CR-009 | High | **User sends are not durable before generation** — [backend/src/main.js:258](../backend/src/main.js#L258) | Both paths append user data only to memory before calling the model. Persistence occurs after the reply; the WebSocket confirmation is sent before the save at line 334. Failure or restart can lose an acknowledged turn. | P2-001, P2-003 |
| CR-010 | High | **History and context handling are not durable or bounded by tokens** — [backend/src/memory_manager.js:55](../backend/src/memory_manager.js#L55) | Adding a message drops all but the last 20 in-memory messages. maxContextLength is unused; individual messages are not size/token bounded and the process-level conversation Map has no eviction. | P1-002, P2-001, P2-002 |
| CR-011 | High | **Streaming assumes one JSON object per transport chunk** — [backend/src/ollama_client.js:90](../backend/src/ollama_client.js#L90) | Each chunk is decoded independently and parsed as one JSON value. Split/combined NDJSON records or UTF-8 characters can be lost, while parse failures are only logged. | P2-002 |
| CR-012 | High | **Sends and deletion race without durable attempt identity** — [backend/src/main.js:298](../backend/src/main.js#L298) | Concurrent async WebSocket handlers mutate shared memory without idempotency or serialization. Completion can save after deletion, and ws.send can throw after the browser disconnects. No persisted attempt state or recovery lease exists. | P2-001, P2-003, P3-006 |
| CR-013 | High | **Age and saved preference settings are not enforced in generation** — [backend/src/main.js:233](../backend/src/main.js#L233) | Chat builds generic personality prompts without consulting stored content_intensity/age_verified. Unknown personality names silently fall back; isValidPersonality is unused. The five backend personalities do not represent the eight frontend characters. | P1-004, P2-002, P3-001 |
| CR-014 | High | **Custom character controls can change the existing character** — [components/scenario-setup-atelier.tsx:110](../components/scenario-setup-atelier.tsx#L110) | Creation mode still wires trait/archetype controls to activeCharacter. The new character receives hardcoded traits at line 167 instead of those controls; age is only converted/defaulted, so the input min attribute does not enforce 21+. | P3-001 |
| CR-015 | High | **Memories are character-wide and seeded without a conversation choice** — [app/page.tsx:100](../app/page.tsx#L100) | All memory operations update activeCharacter.memories. There is no conversation identity, pending-suggestion state, approval process, or fresh-versus-starter choice. Current copy claims permanent memory without persistence. | P3-004, P3-005 |
| CR-016 | High | **Portrait uploads are unbounded browser data URLs** — [components/scenario-setup-atelier.tsx:91](../components/scenario-setup-atelier.tsx#L91) | The only validation is a declared image MIME prefix. No byte/dimension cap, server decoding, metadata removal, private asset store, or upload error state exists. | P1-005, P3-002 |
| CR-017 | High | **Production analytics is included** — [app/layout.tsx:71](../app/layout.tsx#L71) | Analytics is rendered in production. This contradicts the agreed private-by-default release and is separate from build-time font fetching. | P5-002 |
| CR-018 | Blocker | **Fresh production build depends on inaccessible font downloads** — [app/layout.tsx:3](../app/layout.tsx#L3) | A real build failed fetching Sansita, Nunito Sans, and Lora from Google Fonts. Runtime success from a previously cached build cannot prove a fresh setup works. | P0-002, P1-001 |
| CR-019 | Blocker | **Backend container and CI require an absent lockfile** — [backend/Dockerfile:9](../backend/Dockerfile#L9) | npm ci and CI's cache/dependency setup require backend/package-lock.json, which is absent. Compose contains no frontend service; its backend healthcheck also assumes curl without an installation step in the Dockerfile. Images were not built. | P1-001, P1-003, P5-001 |
| CR-020 | High | **Required quality gates do not cover the application** — [next.config.mjs:3](../next.config.mjs#L3) | ignoreBuildErrors permits production builds despite type errors. Root scripts contain only dev/build/start, no test files exist, CI is backend-only, lint is optional, audit is ignored, and Sonar configuration includes a placeholder. | P1-003 |
| CR-021 | Medium | **Configured environment settings are unused** — [backend/src/main.js:34](../backend/src/main.js#L34) | Database path is hardcoded. DATABASE_PATH, REDIS_URL, and LOG_LEVEL are declared but unused in runtime code. Redis is deployed and several dependencies/helpers exist without active callers. | P1-001, P5-001 |
| CR-022 | High | **Operational responses conceal upstream failures** — [backend/src/ollama_client.js:28](../backend/src/ollama_client.js#L28) | listModels returns [] after an error; /health says status ok with disconnected Ollama while /api/health returns 503. Dependency failures lack a consistent actionable contract. | P2-002, P5-002 |
| CR-023 | High | **Errors may expose private request details** — [backend/src/main.js:280](../backend/src/main.js#L280) | Full upstream errors are logged, several routes return raw error.message in all environments, and startup logs include the configured model endpoint. Logging an Axios error can include request configuration; actual logs were not exercised. | P5-002 |
| CR-024 | Medium | **Importing the backend starts services and assumes a data directory** — [backend/src/main.js:34](../backend/src/main.js#L34) | Import constructs SQLite and app.listen runs at line 459. The data directory does not exist here, factories/dependency injection are absent, and real integration tests cannot import the app without side effects. | P1-001, P1-003 |
| CR-025 | High | **Required scrollbar behavior is absent** — [app/globals.css:116](../app/globals.css#L116) | There are no scrollbar suppression rules. The modal has two overflow-y-auto surfaces and the UI has three native select controls that can show operating-system scrollbars. | P4-002 |
| CR-026 | High | **Dialog and control accessibility needs completion** — [components/correspondence-chamber-modal.tsx:136](../components/correspondence-chamber-modal.tsx#L136) | role=dialog is present, but there is no focus trap, Escape handler, focus restoration, or background inertness. Several composer/sliders/select controls rely on placeholders or visual text; tab/radio groups lack corresponding keyboard behavior. | P4-001, P4-003 |
| CR-027 | Medium | **Motion preferences and graphics lifecycle are incomplete** — [components/blush-shader-canvas.tsx:113](../components/blush-shader-canvas.tsx#L113) | The canvas never observes prefers-reduced-motion, redraws continuously outside still mode, and cleanup removes listeners but does not delete program/shaders/buffer. A still-mode resize resets the canvas without scheduling another frame. | P4-003 |
| CR-028 | Medium | **Sound state can disagree with actual playback** — [lib/sound-engine.ts:30](../lib/sound-engine.ts#L30) | Audio startup/resume failures are swallowed while enabled remains true. Delayed stop cleanup can leave rapid off/on toggles enabled without ambient sound. This is a static lifecycle risk, not a runtime-reproduced defect. | P4-003 |
| CR-029 | Medium | **Large portraits are eagerly requested and image optimization is disabled** — [components/character-salon-gallery.tsx:253](../components/character-salon-gallery.tsx#L253) | Ten source images total 16,475,785 bytes, with plain img tags, no intrinsic dimensions/lazy loading policy, and images.unoptimized enabled. Performance must be measured rather than inferred from visual appearance. | P4-003 |
| CR-030 | Medium | **Active tooling version differs from the requested version** — [package.json:5](../package.json#L5) | The manifest requests pnpm 12.3.4, but the command reports 12.5.1. pmOnFail: ignore permits tooling mismatch; runtime support is not pinned through engines. | P1-001 |
| CR-031 | Medium | **Deletion has no consequence confirmation or failure state** — [components/memory-vault-section.tsx:318](../components/memory-vault-section.tsx#L318) | Delete calls the state handler immediately. The release requires explicit confirmation and consistent active-record/asset removal, including generation races. | P3-006 |
| CR-032 | Low | **Historical legal/discovery text differs from product policy** — [LICENSE:24](../LICENSE#L24) | The existing license disclaimer mentions 18+, while the agreed application minimum is 21+. Preserve the existing license grant; record and enforce the 21+ product policy without silently rewriting license terms. | P0-003, P1-004 |

## File coverage inventory

All 55 first-party non-Markdown, non-generated files are listed below. Each text source/configuration file was inspected; the lockfile was parsed in full; asset inspection has the limits stated above. Exact byte lengths and SHA-256 hashes are in [source-inventory.json](phase-0/source-inventory.json).

| File | Coverage | Bytes |
| --- | --- | ---: |
| [.github/workflows/ci.yml](../.github/workflows/ci.yml) | Source/configuration inspected | 3114 |
| [.gitignore](../.gitignore) | Source/configuration inspected | 710 |
| [LICENSE](../LICENSE) | Source/configuration inspected | 1348 |
| [app/globals.css](../app/globals.css) | Source/configuration inspected | 9524 |
| [app/layout.tsx](../app/layout.tsx) | Source/configuration inspected | 1894 |
| [app/page.tsx](../app/page.tsx) | Source/configuration inspected | 8904 |
| [backend/.env.example](../backend/.env.example) | Source/configuration inspected | 295 |
| [backend/Dockerfile](../backend/Dockerfile) | Source/configuration inspected | 538 |
| [backend/package.json](../backend/package.json) | Source/configuration inspected | 840 |
| [backend/src/main.js](../backend/src/main.js) | Source/configuration inspected | 14008 |
| [backend/src/memory_manager.js](../backend/src/memory_manager.js) | Source/configuration inspected | 6731 |
| [backend/src/ollama_client.js](../backend/src/ollama_client.js) | Source/configuration inspected | 3801 |
| [backend/src/personality.js](../backend/src/personality.js) | Source/configuration inspected | 5631 |
| [components.json](../components.json) | Source/configuration inspected | 428 |
| [components/angled-letter-interlude.tsx](../components/angled-letter-interlude.tsx) | Source/configuration inspected | 5056 |
| [components/blush-shader-canvas.tsx](../components/blush-shader-canvas.tsx) | Source/configuration inspected | 7910 |
| [components/character-salon-gallery.tsx](../components/character-salon-gallery.tsx) | Source/configuration inspected | 15869 |
| [components/correspondence-chamber-modal.tsx](../components/correspondence-chamber-modal.tsx) | Source/configuration inspected | 15318 |
| [components/editorial-footer.tsx](../components/editorial-footer.tsx) | Source/configuration inspected | 1967 |
| [components/editorial-header.tsx](../components/editorial-header.tsx) | Source/configuration inspected | 5054 |
| [components/memory-vault-section.tsx](../components/memory-vault-section.tsx) | Source/configuration inspected | 18221 |
| [components/scenario-setup-atelier.tsx](../components/scenario-setup-atelier.tsx) | Source/configuration inspected | 30687 |
| [components/ui/button.tsx](../components/ui/button.tsx) | Source/configuration inspected | 3198 |
| [docker-compose.yml](../docker-compose.yml) | Source/configuration inspected | 1542 |
| [lib/characters-data.ts](../lib/characters-data.ts) | Source/configuration inspected | 30818 |
| [lib/sound-engine.ts](../lib/sound-engine.ts) | Source/configuration inspected | 6462 |
| [lib/utils.ts](../lib/utils.ts) | Source/configuration inspected | 166 |
| [next-env.d.ts](../next-env.d.ts) | Source/configuration inspected | 295 |
| [next.config.mjs](../next.config.mjs) | Source/configuration inspected | 607 |
| [package.json](../package.json) | Source/configuration inspected | 767 |
| [pnpm-lock.yaml](../pnpm-lock.yaml) | Complete structured parse | 113003 |
| [pnpm-workspace.yaml](../pnpm-workspace.yaml) | Source/configuration inspected | 67 |
| [postcss.config.mjs](../postcss.config.mjs) | Source/configuration inspected | 144 |
| [public/apple-icon.png](../public/apple-icon.png) | Binary inventory; visual review pending | 2626 |
| [public/icon-dark-32x32.png](../public/icon-dark-32x32.png) | Binary inventory; visual review pending | 585 |
| [public/icon-light-32x32.png](../public/icon-light-32x32.png) | Binary inventory; visual review pending | 566 |
| [public/icon.svg](../public/icon.svg) | SVG source inspected | 1304 |
| [public/images/char-chloe.png](../public/images/char-chloe.png) | Binary inventory; visual review pending | 1601690 |
| [public/images/char-clara.png](../public/images/char-clara.png) | Binary inventory; visual review pending | 1799011 |
| [public/images/char-delphine.png](../public/images/char-delphine.png) | Binary inventory; visual review pending | 1624933 |
| [public/images/char-nadia.png](../public/images/char-nadia.png) | Binary inventory; visual review pending | 1646171 |
| [public/images/char-roxy.png](../public/images/char-roxy.png) | Binary inventory; visual review pending | 1829639 |
| [public/images/char-sienna.png](../public/images/char-sienna.png) | Binary inventory; visual review pending | 1767397 |
| [public/images/char-valentina.png](../public/images/char-valentina.png) | Binary inventory; visual review pending | 1523127 |
| [public/images/char-yuki.png](../public/images/char-yuki.png) | Binary inventory; visual review pending | 1582574 |
| [public/images/salon-bleed-1.png](../public/images/salon-bleed-1.png) | Binary inventory; visual review pending | 1498706 |
| [public/images/salon-bleed-2.png](../public/images/salon-bleed-2.png) | Binary inventory; visual review pending | 1602537 |
| [public/placeholder-logo.png](../public/placeholder-logo.png) | Binary inventory; visual review pending | 568 |
| [public/placeholder-logo.svg](../public/placeholder-logo.svg) | SVG source inspected | 3208 |
| [public/placeholder-user.jpg](../public/placeholder-user.jpg) | Binary inventory; visual review pending | 1635 |
| [public/placeholder.jpg](../public/placeholder.jpg) | Binary inventory; visual review pending | 1064 |
| [public/placeholder.svg](../public/placeholder.svg) | SVG source inspected | 3253 |
| [scripts/download_models.sh](../scripts/download_models.sh) | Source/configuration inspected | 2632 |
| [scripts/setup.sh](../scripts/setup.sh) | Source/configuration inspected | 2963 |
| [tsconfig.json](../tsconfig.json) | Source/configuration inspected | 647 |

## Next actions

P0-002 must capture the approved interface and record the real startup/build limits. P0-003 maps every finding to the implementation order and closes phase 0. Do not start implementation by wiring the current insecure server directly to the website; use the agreed shared Next.js server architecture and prove the replacement boundaries.
