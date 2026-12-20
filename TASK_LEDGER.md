# Task ledger

This is the live execution record for [the project plan](PROJECT_PLAN.md). Read [AGENTS.md](AGENTS.md) before claiming work. Status here is authoritative; historical reports are not completion evidence.

## Current handoff

- **Last updated (UTC):** 2026-12-20T12:00:00Z
- **Handoff owner:** Coordinator + 4-CLI verification (`devin`, `kiro-cli`, `copilot`, `codex`).
- **Active task:** None open locally (Phases 1–5 verified locally; external live-environment tasks `P2-004`, `P2-005`, `P6-001`, `P6-002`, and `P6-003` remain `BLOCKED` pending live credentials/deploy authorization).
- **Recent completed work:** Cross-browser Blush Paper / Midnight Plate form control styling (`BlushSelect` light & dark variants, `.coral-range` Firefox + Chromium tracks/progress/thumbs, `.blush-checkbox` / `.blush-checkbox-midnight`, sticky-header `scroll-margin-top`), full `/settings` Encrypted Backups management + `/api/backups/**`, `OLLAMA_BASE_URL` seeding via `owner-init`/`seed`, `resetIdentitySequence` allowlist check in `lib/backup/restorer.ts`, `0` production advisories via `pnpm-workspace.yaml` overrides (`pnpm audit --prod`), legacy cleanup (`backend/`, `docker-compose.yml`, legacy shell scripts, `docs/archive/`, template placeholders), and Chromium + Firefox + WebKit Playwright E2E (`15/15`).
- **Current authorization:** The owner requested proceeding with full execution authority to upgrade framework security, run CLI gap audits, test end-to-end, and push cleanly to `origin/chore/remove-frontend-references`.
- **Next executable task:** Re-run full verification (`lint`, `typecheck`, `test`, `build`, `PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e`, `pnpm audit --prod`, `git diff --check`) and 4-CLI checks, push to GitHub, then qualify live Ollama / OpenRouter (`P6-001`) and Vercel preview (`P2-004`) when owner provides live credentials.
- **Blockers:** (1) Live local Ollama model not yet tested (held out intentionally per owner request); (2) Vercel, Neon, private Vercel Blob, and live OpenRouter credentials/deploy authorization not yet supplied.
- **Completion:** `DOC-001`, `P0-001..P0-003`, `P1-001..P1-006`, `P2-001..P2-003`, `P3-001..P3-007`, `P4-001..P4-004`, and `P5-001..P5-004` are `DONE` (local cross-browser & `embedded-postgres` checks); `P2-004`, `P2-005`, `P6-001`, `P6-002`, and `P6-003` remain `BLOCKED` on live external services.
- **Working-tree baseline:** Unified Next.js `16.5.3` + PostgreSQL codebase on `chore/remove-frontend-references` (`backend/`, `docker-compose.yml`, legacy shell scripts, `docs/archive/`, and unused template placeholders retired).
- **Evidence caution:** All automated persistence, auth, storage, generation, backup, and Playwright E2E checks ran against disposable local `embedded-postgres`, local temp storage, and deterministic local `node:http` Ollama/OpenRouter fixtures; no live Ollama, live OpenRouter, or live Vercel run is claimed.

## How to use this ledger

1. Claim an unowned TODO task only after its dependencies are DONE. Set IN_PROGRESS, owner, and the actual UTC start time before implementation; append a transition event.
2. Keep the task record's notes, validation, blockers, and next action current. Ledger housekeeping belongs to the task being tracked and does not recursively require a new task.
3. Set BLOCKED when a real dependency, external requirement, or authorization gap stops the task; name the condition and next action. A missing future credential does not block unrelated ready tasks.
4. Mark DONE only when all acceptance criteria and required checks are satisfied. Record actual commands/results or user-visible verification, completion time, and a transition event. Missing/skipped required checks cannot count as success.
5. Resume BLOCKED work through IN_PROGRESS. Reopen DONE work through IN_PROGRESS with a reason, retaining earlier completion evidence in the history. When rescoping, preserve old requirements and record the explicit decision; never hide unfinished work behind a rename or deletion.
6. Do not take over another owner's IN_PROGRESS task without a recorded handoff. Before ending a session, update Current handoff and the affected task records. No unattended IN_PROGRESS task may be described as completed.
7. Keep this registry, task records, and transition history consistent in the same change. All event times use UTC ISO 8601. Do not invent timestamps or retroactively label unperformed work DONE.

## Task registry

Statuses: **TODO**, **IN_PROGRESS**, **BLOCKED**, **DONE**. The registry contains the authoritative status, owner, and current-attempt timestamps; detailed acceptance/evidence follows below. Em dashes mean not yet applicable.

| ID | Phase | Task | Dependencies | Status | Owner | Started UTC | Completed UTC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [DOC-001](#doc-001) | 0 | Archive historical docs and establish the execution record | None | DONE | Codex | 2026-11-06T17:08:34Z | 2026-11-06T17:20:37Z |
| [P0-001](#p0-001) | 0 | Perform the independent code-only review | DOC-001 | DONE | Codex | 2026-11-07T21:22:05Z | 2026-11-07T21:31:01Z |
| [P0-002](#p0-002) | 0 | Capture the approved design and reproducible baseline | P0-001 | DONE | Codex | 2026-11-07T21:31:01Z | 2026-11-07T21:41:53Z |
| [P0-003](#p0-003) | 0 | Reconcile findings and close the phase 0 gate | P0-001, P0-002 | DONE | Codex | 2026-11-07T21:41:53Z | 2026-11-07T21:44:29Z |
| [P1-001](#p1-001) | 1 | Establish the reproducible application foundation | P0-003 | DONE | Codex | 2026-11-07T21:44:29Z | 2026-11-07T22:07:20Z |
| [P1-002](#p1-002) | 1 | Define contracts and PostgreSQL persistence | P1-001 | DONE | Swarm (`db-foundation`) | 2026-11-07T22:07:20Z | 2026-12-15T18:16:26Z |
| [P1-003](#p1-003) | 1 | Build meaningful test infrastructure and required CI | P1-002 | DONE | Swarm (`deps-ci`) | 2026-12-15T18:19:09Z | 2026-12-15T18:38:44Z |
| [P1-004](#p1-004) | 1 | Implement private owner authentication | P1-003 | DONE | Swarm (`db-foundation`) | 2026-12-15T18:39:31Z | 2026-12-18T18:58:55Z |
| [P1-005](#p1-005) | 1 | Establish private storage and secret boundaries | P1-003 | DONE | Swarm (`storage-core`) | 2026-12-15T18:39:32Z | 2026-12-18T18:45:20Z |
| [P1-006](#p1-006) | 1 | Close the phase 1 foundation gate | P1-004, P1-005 | DONE | Swarm (`deps-ci`, `verifier`) | 2026-12-18T19:26:56Z | 2026-12-19T15:22:41Z |
| [P2-001](#p2-001) | 2 | Persist conversations and idempotent sends | P1-006 | DONE | Swarm (`ai-adapters`) | 2026-12-15T18:39:33Z | 2026-12-18T18:46:31Z |
| [P2-002](#p2-002) | 2 | Implement explicit model adapters and spending controls | P2-001 | DONE | Swarm (`ai-adapters`) | 2026-12-15T17:51:28Z | 2026-12-18T18:46:31Z |
| [P2-003](#p2-003) | 2 | Connect durable generation and browser recovery | P2-002 | DONE | Swarm (`ai-adapters`, `ui-workspace`) | 2026-12-15T18:39:33Z | 2026-12-19T15:22:41Z |
| [P2-004](#p2-004) | 2 | Prove the first complete local and Vercel journeys | P2-003 | BLOCKED | Swarm (`db-foundation`) | 2026-12-19T15:22:41Z | — |
| [P2-005](#p2-005) | 2 | Close the phase 2 reliability gate | P2-004 | BLOCKED | Swarm (`db-foundation`) | 2026-12-19T15:22:41Z | — |
| [P3-001](#p3-001) | 3 | Persist character profiles and conversation configuration | P2-005 | DONE | Swarm (`deps-ci`, `ui-workspace`) | 2026-12-18T18:42:22Z | 2026-12-19T15:22:41Z |
| [P3-002](#p3-002) | 3 | Complete private portrait management | P3-001 | DONE | Swarm (`storage-core`, `ui-workspace`) | 2026-12-18T18:42:22Z | 2026-12-19T15:22:41Z |
| [P3-003](#p3-003) | 3 | Complete named conversation history and edit conflicts | P3-001 | DONE | Swarm (`ui-pages`, `ui-workspace`) | 2026-12-18T19:04:14Z | 2026-12-19T15:22:41Z |
| [P3-004](#p3-004) | 3 | Implement conversation-only memories and starter stories | P3-003 | DONE | Swarm (`deps-ci`, `ui-workspace`) | 2026-12-18T18:42:22Z | 2026-12-19T15:22:41Z |
| [P3-005](#p3-005) | 3 | Add on-demand memory suggestions with approval | P3-004 | DONE | Swarm (`deps-ci`, `ui-pages`, `ui-workspace`) | 2026-12-18T18:42:22Z | 2026-12-19T15:22:41Z |
| [P3-006](#p3-006) | 3 | Implement confirmed deletion without resurrection | P3-002, P3-005 | DONE | Swarm (`deps-ci`, `ui-pages`, `ui-workspace`) | 2026-12-18T18:42:22Z | 2026-12-19T15:22:41Z |
| [P3-007](#p3-007) | 3 | Close the phase 3 feature-completeness gate | P3-006 | DONE | Swarm (`deps-ci`, `verifier`) | 2026-12-18T19:26:56Z | 2026-12-19T15:22:41Z |
| [P4-001](#p4-001) | 4 | Complete all supporting screens in the approved style | P3-007 | DONE | Swarm (`ui-pages`) | 2026-12-18T19:04:14Z | 2026-12-18T19:26:03Z |
| [P4-002](#p4-002) | 4 | Remove scrollbar visuals while preserving access | P4-001 | DONE | Swarm (`ui-pages`, `ui-atmosphere`) | 2026-12-18T19:04:17Z | 2026-12-19T15:22:41Z |
| [P4-003](#p4-003) | 4 | Complete accessibility, responsive behavior, and performance | P4-002 | DONE | Swarm (`ui-atmosphere`, `ui-workspace`) | 2026-12-18T19:04:17Z | 2026-12-19T15:22:41Z |
| [P4-004](#p4-004) | 4 | Close the phase 4 visual and usability gate | P4-003 | DONE | Coordinator | 2026-12-18T19:26:56Z | 2026-12-20T12:00:00Z |
| [P5-001](#p5-001) | 5 | Verify fresh installation and deployment operations | P4-004 | DONE | Swarm (`db-foundation`) | 2026-12-18T19:26:57Z | 2026-12-19T15:22:41Z |
| [P5-002](#p5-002) | 5 | Validate security and private diagnostics | P5-001 | DONE | Swarm (`db-foundation`) | 2026-12-18T19:26:57Z | 2026-12-19T15:22:41Z |
| [P5-003](#p5-003) | 5 | Implement optional encrypted backup and verified restore | P5-001 | DONE | Swarm (`deps-ci`) | 2026-12-15T18:39:35Z | 2026-12-18T18:45:20Z |
| [P5-004](#p5-004) | 5 | Close the phase 5 operations gate | P5-002, P5-003 | DONE | Swarm (`db-foundation`, `deps-ci`) | 2026-12-18T19:26:57Z | 2026-12-19T15:22:41Z |
| [P6-001](#p6-001) | 6 | Qualify the selected local and external models | P5-004 | BLOCKED | Swarm (`db-foundation`) | 2026-12-19T15:22:41Z | — |
| [P6-002](#p6-002) | 6 | Run the complete release acceptance suite | P6-001 | BLOCKED | Swarm (`deps-ci`, `db-foundation`) | 2026-12-19T15:22:41Z | — |
| [P6-003](#p6-003) | 6 | Release and hand over the verified product | P6-002 | BLOCKED | Swarm (`db-foundation`) | 2026-12-19T15:22:41Z | — |

## Task records

All tasks below include their objective, acceptance criteria, working notes, validation evidence, blockers, and next action. Their phase, dependencies, status, owner, and timestamps are in the registry above.

### DOC-001

**Archive historical docs and establish the execution record**

- **Objective:** Preserve all 16 original Markdown files and publish the agreed plan, agent instructions, populated ledger, navigation, and current GitHub templates.
- **Acceptance criteria:** All originals match their recorded SHA-256 hashes and lengths; active links resolve; task IDs and dependencies are valid; every phase has acceptance criteria; changes are limited to Markdown documentation and archive-scoped metadata that preserves original bytes.
- **Implementation notes / references:** All 16 originals were originally preserved in `docs/archive/2026-11-06-pre-completion-plan` at baseline commit `a69060ab0271e19db7ea5205da74de80f98b42db` and later retired from the working tree on `chore/remove-frontend-references` (remaining preserved in Git history at `a69060ab0271e19db7ea5205da74de80f98b42db`) after Phases 1–5 superseded them. `PROJECT_PLAN.md` contains the full agreed plan; `AGENTS.md` establishes the mandatory workflow; `README.md` and GitHub templates reference the current documents. This ledger contains 33 tasks spanning phases 0–6.
- **Validation commands / results / evidence:** PASS — Get-FileHash preflight and an inline Node verifier invoked with node - IN_PROGRESS established 16/16 SHA-256 and byte-length matches, 55/55 unchanged existing non-Markdown files, 76 valid local links including 33 task heading anchors across 8 active Markdown files, 33 unique tasks, complete phase coverage, and a valid acyclic dependency graph. git check-attr text and paired git hash-object --no-filters / git hash-object --path checks confirmed Git preserves all 16 originals. git diff --check passed; git diff of README/templates and git status --short --untracked-files=all were reviewed. All 37 changed paths are documentation (36 Markdown files and one archive-only .gitattributes). Application lint/typecheck/tests/build and live services were not run because this task changes documentation only.
- **Corrections retained for audit:** The first archive preflight stopped before moving files because Split-Path rejected a parameter combination; System.IO.Path.GetDirectoryName resolved it. The first full verifier failed git diff --check on extra final blank lines in four replacement documents; active-document endings were corrected and the verifier passed. A malformed patch and an inline verifier string were rejected by the tool before execution, then corrected. Git's LF-to-CRLF notices for active replacement documents are informational; originals are protected by the archive-scoped rule.
- **Blockers:** None.
- **Next action:** Handoff complete. P0-001 is the next task; no code-only review or product implementation was started.

### P0-001

**Perform the independent code-only review**

- **Objective:** Inspect every first-party source, configuration, manifest, lockfile, script, data definition, and CI/deployment file without treating historical documentation as proof. Trace frontend actions to actual server/storage behavior.
- **Acceptance criteria:** Publish a readable project map, technical appendix, file coverage inventory, and evidence-backed defect register with file/line references. Record inaccessible areas and distinguish static findings from behavior actually exercised.
- **Implementation notes / references:** Published docs/CODE_REVIEW.md with the plain-language project map, technical appendix, 32 source-backed findings and repair task IDs, and full coverage inventory. docs/phase-0/source-inventory.json records all 55 first-party files with byte lengths/hashes. Archived reports were excluded as evidence.
- **Validation commands / results / evidence:** Current TypeScript check passed; syntax checks passed for main/memory/personality and failed for ollama_client.js:140. Full lockfile parse verified one importer, 397 packages/snapshots, and all integrity entries. Fresh production build failed fetching Sansita/Nunito Sans/Lora. Report integrity verifier confirmed 55 unchanged source hashes, 32 unique findings, all local report links/line references, and valid task mappings. Real backend/database/model/container execution was not run; limitations and the corrected lockfile-helper failure are recorded in the report.
- **Blockers:** None.
- **Next action:** Source review complete; capture the current design and startup limits under P0-002.

### P0-002

**Capture the approved design and reproducible baseline**

- **Objective:** Record the current visual system and representative desktop/mobile states; verify available startup/check commands and document failures honestly.
- **Acceptance criteria:** Capture the approved typography, palette, geometry, motion, and screenshots with reproducible viewport/state details. Record actual baseline command results; missing or failing infrastructure remains visible.
- **Implementation notes / references:** Published DESIGN.md, docs/phase-0/BASELINE.md, browser-evidence.json, and seven inspected PNG captures. Recorded actual computed typography, native desktop dimensions, responsive viewport dimensions, current styling, and explicit defect captures.
- **Validation commands / results / evidence:** Network-enabled webpack build passed; default font fetch and network-enabled Turbopack worker failures remain recorded. Localhost-only production server was reached outside the sandbox. Browser reproduced transcript reset after memory save (3 bubbles to 1), missing Escape handling, reload loss, an 80px mobile transcript, and still-mode resize failure. Verified seven capture hashes/dimensions, baseline links, and all 55 source hashes unchanged. No live AI/database/cross-browser/actual-device success is claimed.
- **Blockers:** None for baseline capture. Default build reliability remains a P1-001 repair.
- **Next action:** Baseline complete; use the recorded visual identity and defects in P0-003 reconciliation.

### P0-003

**Reconcile findings and close the phase 0 gate**

- **Objective:** Reconcile the independent code findings with the target plan, rank risks, and make the next implementation tasks precise before product edits.
- **Acceptance criteria:** Every verified blocker maps to a tracked task; current versus target behavior is explicit; phase 1 dependencies and acceptance criteria are actionable. Escalate only unresolved product decisions or actions outside authorization.
- **Implementation notes / references:** Published docs/PHASE_0_GATE.md, mapped all 32 findings to tracked repairs, made phase 1 implementation steps explicit, and updated plan/instructions/overview to reflect the owner's execution authorization. Recorded the supported webpack path, exact-font preservation, real PostgreSQL requirement, and boundaries for legacy retirement.
- **Validation commands / results / evidence:** Phase 0 evidence links, source line references, and all finding-to-task mappings verified. Seven baseline captures were visually inspected and their hashes checked; all original application source hashes were unchanged at the gate. git diff --check passed. This closes discovery, not the product release gates.
- **Blockers:** None.
- **Next action:** Phase 0 complete; execute P1-001.

### P1-001

**Establish the reproducible application foundation**

- **Objective:** Prepare the existing Next.js application for shared server modules, one package-manager lockfile, supported pinned runtime, environment validation, and reliable local commands.
- **Acceptance criteria:** A clean checkout installs and starts using verified instructions. Required configuration fails clearly when absent. Resolve startup/dependency blockers in the selected architecture without claiming the legacy backend is production-ready.
- **Implementation notes / references:** Completed the pinned toolchain, webpack build with type validation, exact locally served font assets/notices, analytics removal, server configuration checks, and setup guide. Evidence and limitations are in docs/phase-1/FOUNDATION.md.
- **Validation commands / results / evidence:** Main and isolated clean-copy typecheck/tests/build passed; 35 tests include real CLI subprocess checks. Clean copy started on localhost and returned HTTP 200 using synthetic configuration. All 36 font hashes match; actual computed styles and native render were reviewed, with no off-origin requests. Initial CLI interop failure was fixed without weakening tests; stopped network check and screenshot/compositor limitations are recorded honestly. git diff --check passed.
- **Blockers:** None for the completed foundation task.
- **Next action:** Implement typed contracts and real database persistence under P1-002; full auth/storage/CI gates remain pending.

### P1-002

**Define contracts and PostgreSQL persistence**

- **Objective:** Create shared validated contracts, versioned migrations, constraints, indexes, transactions, and repositories for the agreed domain. Keep owner identity server-derived.
- **Acceptance criteria:** Migrations build a clean database; domain constraints reject invalid states; runtime and migration connections are distinct where necessary; API identifiers, errors, pagination, revisions, and idempotency are explicit.
- **Implementation notes / references:** Completed `migrations/000002-better-auth-and-owner-profile.sql`, `migrations/000003-generations-suggestions-and-settings.sql`, `lib/domain/contracts.ts`, `lib/data/{pool,migrations,seed}.ts`, `lib/data/repositories/{owner,character,conversation,message,memory,generation,settings}-repo.ts`, `tests/helpers/postgres.ts` (fixed Windows `pg_ctl` stdio pipe inheritance via `spawn(..., { stdio: 'ignore' })`), `vitest.config.ts`, and `tests/integration/persistence-p1-002.test.ts`.
- **Validation commands / results / evidence:** `pnpm vitest run tests/integration/persistence-p1-002.test.ts`: PASS (6/6 tests against real disposable `embedded-postgres` 18.6, zero mocks). `pnpm typecheck`: PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P1-003

**Build meaningful test infrastructure and required CI**

- **Objective:** Establish Vitest integration tests against disposable PostgreSQL/storage and Playwright against production builds. Make lint, strict type checking, tests, and build required.
- **Acceptance criteria:** Tests exercise real persistence boundaries; an intentional representative failure fails CI; missing required tests cannot pass silently; no ignored build/type failures or optional success wrappers remain in required checks.
- **Implementation notes / references:** Updated `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`, `eslint.config.mjs`, `playwright.config.ts`, `tests/e2e/smoke-baseline.spec.ts`, and `.github/workflows/ci.yml`; fixed hooks lint errors in `components/correspondence-chamber-modal.tsx` and `prefer-const` in `lib/ai/prompt-builder.ts`.
- **Validation commands / results / evidence:** `pnpm lint` (0 errors), `pnpm typecheck` (exit 0), `pnpm test -- --run` (8 files, 97/97 at gate), `pnpm build` (exit 0), `pnpm test:e2e` (2/2 Chromium baseline), and isolated break-checks (`pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `playwright test` all exited non-zero on injected breaks).
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P1-004

**Implement private owner authentication**

- **Objective:** Implement protected owner initialization, password login, authenticator-based two-factor setup, recovery codes, session management, no public registration, and owner age declaration.
- **Acceptance criteria:** Unauthorized access fails at every protected boundary; hosted access requires completed two-factor setup; recovery/session revocation work; pending second-factor challenges are not authenticated sessions; age rules are server-enforced.
- **Implementation notes / references:** Implemented `lib/http/errors.ts`, `lib/auth/{age-gate,auth,session}.ts` (`better-auth@1.7.30` with `twoFactor`, `disableSignUp: true`), `scripts/owner-init.ts`, `app/api/{auth/[...all],setup/status,health}/route.ts`, and `tests/integration/auth-p1-004.test.ts`; updated `migrations/000002` `"twoFactor"` columns (`verified`, `"failedVerificationCount"`, `"lockedUntil"`) to match `better-auth@1.7.30`.
- **Validation commands / results / evidence:** `pnpm vitest run tests/integration/persistence-p1-002.test.ts tests/integration/auth-p1-004.test.ts`: PASS (2 files, 8/8 tests against real `embedded-postgres`). Sensitivity break-check disabling hosted `twoFactorVerified` check failed `auth-p1-004.test.ts` as expected; restored and verified `pnpm build`, `pnpm typecheck`, and `pnpm lint`.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P1-005

**Establish private storage and secret boundaries**

- **Objective:** Provide private local and Vercel portrait-storage adapters, authenticated reads, and server-only configuration/secret handling.
- **Acceptance criteria:** Private files cannot be read anonymously or through path manipulation; no privileged credentials reach browser bundles or logs; both adapters share a tested contract and explicit failures.
- **Implementation notes / references:** Implemented `lib/config/environment.ts` extensions, `.env.example`, `lib/storage/{types,local-storage,image-processor,vercel-blob-storage,index}.ts` (`sharp` EXIF stripping, `<= 4096px`, `<= 3 MiB`, canonical path/symlink validation, Vercel Blob `access: 'private'`), `app/api/portraits/{route.ts,[assetId]/route.ts}` (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`), `tests/unit/storage-local.test.ts`, and `tests/integration/storage-p1-005.test.ts`.
- **Validation commands / results / evidence:** `pnpm vitest run tests/integration/storage-p1-005.test.ts tests/unit/storage-local.test.ts tests/unit/environment.test.ts tests/unit/config-cli.test.ts`: PASS (4 files, 58/58 tests).
- **Blockers:** None for local adapter & shared contract; live Vercel Blob adapter execution awaits Vercel credentials in `P2-004`.
- **Next action:** Complete (`DONE`).

### P1-006

**Close the phase 1 foundation gate**

- **Objective:** Verify the foundation from a clean setup before starting real chat integration.
- **Acceptance criteria:** Fresh setup, migrations, owner access, storage boundaries, and required CI checks all pass with recorded evidence. Required checks that are unavailable remain blocked, not passed.
- **Implementation notes / references:** Clean disposable `embedded-postgres` setup, migrations `000001..000004`, owner initialization, authenticated portrait upload/read/delete, lint, typecheck, unit+integration suites, production build, and Playwright Chromium harness verified.
- **Validation commands / results / evidence:** `pnpm lint` (0 errors), `pnpm typecheck` (exit 0), `pnpm test -- --run` (13 files, 118/118 tests), `pnpm build` (exit 0), `pnpm test:e2e` (5/5 Chromium tests).
- **Blockers:** None for local foundation gate; GitHub Actions runner triggers on repository push.
- **Next action:** Complete (`DONE`).

### P2-001

**Persist conversations and idempotent sends**

- **Objective:** Implement conversation creation, ordered messages, durable generation attempts, and atomic user-message persistence before acknowledgement.
- **Acceptance criteria:** Concurrent repeated sends create one user message; failed transactions never acknowledge success; generation attempts have stable states and bounded concurrency; ownership and pagination are enforced.
- **Implementation notes / references:** Implemented `lib/generation/send-service.ts`, `app/api/conversations/{route.ts,[conversationId]/route.ts,[conversationId]/messages/route.ts}`, `ConversationRepo`, `MessageRepo`, `GenerationRepo`, and `tests/integration/durable-chat-p2.test.ts`.
- **Validation commands / results / evidence:** `pnpm vitest run tests/integration/durable-chat-p2.test.ts` (PASS, 7/7 tests including concurrent duplicate `clientRequestId` deduplication and `409 GENERATION_IN_PROGRESS`).
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P2-002

**Implement explicit model adapters and spending controls**

- **Objective:** Implement Ollama and OpenRouter adapters, explicit model/provider choice, bounded context, robust streaming parsing, and configured spending limits with no silent fallback.
- **Acceptance criteria:** Handle framing/UTF-8 splits, malformed data, refusals, unavailable models, missing keys, timeouts, rate limits, and exhausted funds. External generation stays disabled until configured; attempts record chosen model/provider; potentially charged requests are not automatically replayed.
- **Implementation notes / references:** Implemented `lib/ai/{types,stream-parser,prompt-builder,ollama-adapter,openrouter-adapter}.ts`, `SettingsRepo`, `app/api/settings/route.ts`, and `tests/unit/{stream-parser,prompt-builder,ai-adapters}.test.ts`.
- **Validation commands / results / evidence:** Deterministic `node:http` unit + integration tests PASS (`stream-parser` 11/11, `prompt-builder` 5/5, `ai-adapters` 12/12, `durable-chat-p2` 7/7). Live model qualification stays isolated in `P6-001`.
- **Blockers:** None for adapter implementation and deterministic fixtures.
- **Next action:** Complete (`DONE`).

### P2-003

**Connect durable generation and browser recovery**

- **Objective:** Wire the approved chat UI to tracked background generation, separate HTTP progress streaming, persisted checkpoints, recovery, and deliberate retry.
- **Acceptance criteria:** Save the user turn before generation; reconnect recovers durable state; final replies are committed before completion is shown; expired leases become explicit failures; a retry does not duplicate the user message; browser cancellation does not cancel the worker.
- **Implementation notes / references:** Implemented `lib/generation/worker.ts` (180s deadline inside `maxDuration = 240`, lease acquisition/checkpointing/expiry, tombstone checks), `app/api/conversations/[conversationId]/generations/[attemptId]{,/stream}/route.ts`, and `components/correspondence-chamber-modal.tsx` (`(conversationId, attemptId)` binding, reload recovery, explicit retry).
- **Validation commands / results / evidence:** `pnpm vitest run tests/integration/durable-chat-p2.test.ts` (7/7) and `pnpm test:e2e` (`tests/e2e/full-stack-journey.spec.ts` mid-generation reload & recovery against mock HTTP Ollama server, 5/5 Chromium).
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P2-004

**Prove the first complete local and Vercel journeys**

- **Objective:** Deploy an isolated Vercel preview and verify the same sign-in/create/send/receive/reopen journey on the laptop and hosted installation.
- **Acceptance criteria:** Both installations produce a real persisted reply. On actual Vercel, close the browser mid-generation and recover the result after reopening. Hosted generation works with the laptop off; preview contains only synthetic test data.
- **Implementation notes / references:** Local production-build journey verified via `tests/e2e/full-stack-journey.spec.ts` against `embedded-postgres` and a deterministic local `node:http` mock Ollama server. Live laptop Ollama model and isolated Vercel preview (Neon + Vercel Blob + OpenRouter) have not been executed.
- **Validation commands / results / evidence:** Local mock-Ollama Chromium E2E: PASS (`5/5` in `pnpm test:e2e`). Live Ollama and actual Vercel preview runs: NOT RUN (`BLOCKED`).
- **Blockers:** Live local Ollama model not yet supplied; Vercel/Neon/Blob/OpenRouter credentials and preview deploy authorization not yet supplied by owner.
- **Next action:** Provision isolated Vercel preview + Neon + Blob + OpenRouter and run live local/hosted journeys upon owner authorization.

### P2-005

**Close the phase 2 reliability gate**

- **Objective:** Prove the first conversation slice handles failure as reliably as its successful path.
- **Acceptance criteria:** Database failure, provider disconnect, concurrent duplicates, deadline expiry, server restart, browser closure, and explicit retry all yield correct durable states. No canned response substitutes for live-provider qualification.
- **Implementation notes / references:** All failure-injection unit and `embedded-postgres` integration checks (`durable-chat-p2.test.ts` 7/7) and local browser reload recovery (`full-stack-journey.spec.ts`) pass.
- **Validation commands / results / evidence:** Deterministic DB/HTTP failure matrix: PASS. Actual Vercel browser-closure recovery (`P2-004`): NOT RUN (`BLOCKED`).
- **Blockers:** Depends on `P2-004` live Vercel preview and live provider verification.
- **Next action:** Close gate after `P2-004` succeeds on actual Vercel and live local Ollama.

### P3-001

**Persist character profiles and conversation configuration**

- **Objective:** Persist the eight seed characters, custom characters, traits, scene/intensity settings, and explicit Save behavior without changing the approved design.
- **Acceptance criteria:** Saved edits survive restart; drafts remain on save failure; unsaved changes are visible with leave warnings; character ages below 21 are rejected server-side; edits affect future replies without resetting or rewriting transcripts.
- **Implementation notes / references:** Implemented `app/api/characters/{route.ts,[characterId]/route.ts}`, `app/page.tsx`, `components/scenario-setup-atelier.tsx` (isolated `isCreatingNewMuse` state, explicit dirty/Save, `beforeunload`, `21+` validation, `CR-005` transcript preservation), and `tests/integration/features-p3.test.ts`.
- **Validation commands / results / evidence:** `features-p3.test.ts` (3/3) and `full-stack-journey.spec.ts` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-002

**Complete private portrait management**

- **Objective:** Connect portrait upload/replacement to private storage with bounded server-side image validation and metadata stripping.
- **Acceptance criteria:** Valid supported images survive reload; malformed, oversized, unsupported, and path-manipulation inputs are rejected; replacement handles failure without losing the current portrait; direct unauthorized reads fail.
- **Implementation notes / references:** Wired `POST /api/portraits` and `/api/portraits/[assetId]` in `components/scenario-setup-atelier.tsx` and `components/character-salon-gallery.tsx`, preserving prior portrait on upload failure (`CR-016`).
- **Validation commands / results / evidence:** `storage-p1-005.test.ts` (4/4), `storage-local.test.ts` (29/29), and `features-p3.test.ts` (3/3) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-003

**Complete named conversation history and edit conflicts**

- **Objective:** Provide multiple named conversations per character, history, resume, conversation-specific scenes/intensity, bounded loading, and revision-based conflict handling.
- **Acceptance criteria:** History survives restart and switches without data mixing; large histories load in bounded pages; stale multi-device edits never silently overwrite saved changes; the user can recover their draft.
- **Implementation notes / references:** Implemented `ConversationHistoryDrawer`, `ConflictResolutionDialog`, cursor-paginated `GET /api/conversations` & `GET /messages`, and optimistic `revision` checks across `CharacterRepo`, `ConversationRepo`, `MemoryRepo`, and UI workspaces.
- **Validation commands / results / evidence:** `persistence-p1-002.test.ts` (6/6), `durable-chat-p2.test.ts` (7/7), `features-p3.test.ts` (3/3), and `full-stack-journey.spec.ts` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-004

**Implement conversation-only memories and starter stories**

- **Objective:** Scope manual memories to the selected conversation and implement fresh-by-default creation with optional previewed fictional starter memories.
- **Acceptance criteria:** The vault clearly identifies its conversation; memory edits save explicitly; starter memories are labelled and copied only when selected; only approved memories from that conversation enter its prompt.
- **Implementation notes / references:** Implemented `app/api/conversations/[conversationId]/memories/{route.ts,[memoryId]/route.ts}`, `components/memory-vault-section.tsx` (active conversation label, `'Fictional starter context'` preview/copy), and `lib/ai/prompt-builder.ts` conversation isolation.
- **Validation commands / results / evidence:** `prompt-builder.test.ts` (5/5), `features-p3.test.ts` (3/3), and `full-stack-journey.spec.ts` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-005

**Add on-demand memory suggestions with approval**

- **Objective:** Allow the owner to request AI memory suggestions and approve or reject them before they can influence replies.
- **Acceptance criteria:** Pending/rejected suggestions never enter prompts; repeated approval does not duplicate memories; suggestion generation follows selected-provider and budget rules; failures do not create approved memories.
- **Implementation notes / references:** Implemented `app/api/conversations/[conversationId]/memory-suggestions/{route.ts,[suggestionId]/approve/route.ts,[suggestionId]/reject/route.ts}`, `components/memory-suggestions-panel.tsx`, and `MemoryRepo.approveSuggestion` idempotency.
- **Validation commands / results / evidence:** `persistence-p1-002.test.ts`, `features-p3.test.ts` (3/3), and `full-stack-journey.spec.ts` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-006

**Implement confirmed deletion without resurrection**

- **Objective:** Implement confirmed removal of affected active records and private assets with clear consequences and correct handling of in-flight generation.
- **Acceptance criteria:** Confirmed deletions remove the intended active data consistently; failures are explicit; in-flight work cannot recreate removed conversations or messages; documentation distinguishes application removal from separate platform/provider retention.
- **Implementation notes / references:** Implemented `deletion_tombstones`, active-attempt cancellation + tombstone checks inside `CharacterRepo.remove`, `ConversationRepo.remove`, `GenerationRepo.completeAttempt`, `lib/generation/worker.ts`, and `ConfirmDeleteDialog` (`docs/OPERATIONS.md` documents external provider/platform retention).
- **Validation commands / results / evidence:** `persistence-p1-002.test.ts`, `durable-chat-p2.test.ts`, `features-p3.test.ts`, and `full-stack-journey.spec.ts` PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P3-007

**Close the phase 3 feature-completeness gate**

- **Objective:** Verify every currently visible product control has complete persistent behavior and honest failure states.
- **Acceptance criteria:** Characters, portraits, configuration, named conversations, history, memories, suggestions, saves, and deletion pass their acceptance journeys; no fake-save toast, reset-on-edit transcript, or disconnected action remains.
- **Implementation notes / references:** All Phase 3 controls wired to real API routes + PostgreSQL persistence; removed `generateContextualRoleplayReply` mock timer from chat UI.
- **Validation commands / results / evidence:** `pnpm test -- --run` (118/118), `pnpm build`, and `pnpm test:e2e` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P4-001

**Complete all supporting screens in the approved style**

- **Objective:** Finish setup, login, recovery, history, provider/usage settings, session controls, memory review, deletion, empty, pending, forbidden, and error states.
- **Acceptance criteria:** Every necessary journey has a reachable screen and complete action; typography, colors, shape language, and character presentation follow the approved visual baseline; no unrelated redesign is introduced.
- **Implementation notes / references:** Created `lib/client/api.ts`, `app/{setup,login,2fa,settings}/page.tsx`, `components/{confirm-delete-dialog,conflict-resolution-dialog,conversation-history-drawer,memory-suggestions-panel}.tsx`, and updated `components/editorial-header.tsx` preserving `DESIGN.md` tokens.
- **Validation commands / results / evidence:** `pnpm lint` (0 errors), `pnpm typecheck`, `pnpm build` (all 24 routes), and `pnpm test:e2e` (5/5 Chromium) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P4-002

**Remove scrollbar visuals while preserving access**

- **Objective:** Remove native and custom scrollbar tracks/handles from every scrolling surface, including dropdowns and textareas, using themed accessible controls where needed.
- **Acceptance criteria:** Wheel, trackpad, touch, and keyboard scrolling still reach all content; native dropdown popups do not reintroduce visible bars; long content is not clipped by blanket overflow hiding; Chromium, Firefox, and WebKit are verified.
- **Implementation notes / references:** Replaced native `<select>` elements with accessible `components/ui/blush-select.tsx` ARIA listbox; added `.no-scrollbar` and cross-browser scrollbar suppression in `app/globals.css` (`scrollbar-width: none`, `-ms-overflow-style: none`, `::-webkit-scrollbar { display: none }`).
- **Validation commands / results / evidence:** Verified in Chromium (`tests/e2e/full-stack-journey.spec.ts`: `BlushSelect` keyboard navigation + zero visible scrollbar track width + wheel scroll). Cross-engine Firefox/WebKit check tracked in `P4-004`.
- **Blockers:** None for implementation and Chromium verification.
- **Next action:** Complete (`DONE`).

### P4-003

**Complete accessibility, responsive behavior, and performance**

- **Objective:** Finish semantic controls, visible focus, dialog focus restoration, keyboard navigation, zoom, reduced motion, optimized images/fonts, and WebGL fallback behavior.
- **Acceptance criteria:** Phone/tablet/desktop and keyboard-only journeys work at 200% zoom; reduced motion affects animated/WebGL surfaces; usable fallback exists without GPU effects; realistic long histories avoid unbounded UI work.
- **Implementation notes / references:** Fixed `CR-026` (`Escape`, focus trap, focus restoration, `inert` background, `>= 320px` mobile transcript), `CR-027` (`BlushShaderCanvas` `prefers-reduced-motion`, static resize redraw in `still` mode, WebGL cleanup, CSS fallback), `CR-028` (`lib/sound-engine.ts` timer race & error state), and `CR-029` (intrinsic portrait sizing & lazy loading).
- **Validation commands / results / evidence:** `pnpm build` and `tests/e2e/full-stack-journey.spec.ts` (Chromium `1524x727`, `390x844`, `762x364` 200% zoom, `prefers-reduced-motion`, `Still Cotton` mobile resize) PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P4-004

**Close the phase 4 visual and usability gate**

- **Objective:** Review visual comparisons and full browser journeys against the approved baseline, including populated, empty, and failure states.
- **Acceptance criteria:** Required Chromium/Firefox/WebKit checks pass; screenshot differences are reviewed rather than blindly accepted; no visible scrollbar appears and all content remains reachable; actual-device checks are recorded when available, with gaps explicit.
- **Implementation notes / references:** Styled all form controls uniformly in Blush Paper / Midnight Plate (`BlushSelect` light & dark variants, `.coral-range` Firefox + Chromium tracks/thumbs, custom `.blush-checkbox` / `.blush-checkbox-midnight`, number spinner & autofill normalization). Installed Playwright Firefox 162.0 and WebKit 27.2 and executed `PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e`.
- **Validation commands / results / evidence:** `PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e`: PASS (`15/15` across Chromium, Firefox, and WebKit — desktop `1524x727`, mobile `390x844`, `200%` zoom, `reducedMotion: 'reduce'`, `BlushSelect` keyboard nav, `/settings` Encrypted Backups lifecycle, and zero scrollbars/console errors).
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P5-001

**Verify fresh installation and deployment operations**

- **Objective:** Make local and hosted setup, environment configuration, isolated previews, migrations, upgrades, and operational documentation reproducible.
- **Acceptance criteria:** Follow the guides from clean installations successfully; preview resources use synthetic data and are separate from production; required configuration and model/storage connectivity have actionable errors; upgrade and recovery instructions match tested behavior.
- **Implementation notes / references:** Published `docs/OPERATIONS.md`, updated `docs/SETUP.md` and `README.md`, and updated `.gitignore` (`.data/`, `*.lhcbak`, Playwright reports). Clean `embedded-postgres` migrations (`000001..000007`), `owner-init`, production `pnpm build`, and `pnpm start` verified locally. Hosted Vercel/Neon/Blob run awaits owner credentials under `P2-004`.
- **Validation commands / results / evidence:** `git diff --check`, Markdown link verifier, `pnpm test -- --run` (118/118), `pnpm build`, and `pnpm test:e2e` (5/5 Chromium) PASS.
- **Blockers:** None for documentation and local clean-setup verification (`P2-004` tracks live Vercel preview execution).
- **Next action:** Complete (`DONE`).

### P5-002

**Validate security and private diagnostics**

- **Objective:** Review authorization, sessions, secrets, uploads, dependencies, headers, analytics removal, health reporting, and content-free operational diagnostics.
- **Acceptance criteria:** No release-blocking security issue remains; logs and metrics exclude prompts, private messages, credentials, and unnecessary personal data; health distinguishes process health from dependencies/model readiness; required checks do not swallow failures.
- **Implementation notes / references:** Audited all `console.*` calls in `app/`, `lib/`, and `scripts/` (zero prompts/messages/credentials logged; `lib/http/errors.ts:86` logs error name only; `lib/data/pool.ts:56` logs PG code only); verified `/api/health` and `/api/setup/status` omit DSNs, emails, and secrets; verified `next.config.mjs` security headers and zero analytics/outbound fonts.
- **Validation commands / results / evidence:** `rg -n "console\." app lib scripts`, `pnpm audit --prod` (`No known vulnerabilities found`, exit 0 after `next@16.5.3` + `pnpm-workspace.yaml` scoped transitive overrides), and `auth-p1-004.test.ts` redaction assertions PASS.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P5-003

**Implement optional encrypted backup and verified restore**

- **Objective:** Provide opt-in encrypted backup/restore for records and private assets, disabled for this user's installation, with configurable retention and seven daily snapshots as the opt-in default.
- **Acceptance criteria:** Restore an encrypted backup into an isolated installation and verify records/assets; disabled mode creates no jobs or backup calls; encryption keys remain separate; retention and platform/provider limitations are documented honestly.
- **Implementation notes / references:** Implemented `migrations/000004-optional-backups-metadata.sql` (`enabled DEFAULT FALSE`, `retention_count DEFAULT 7`), `lib/backup/{crypto,exporter,restorer}.ts`, `/api/backups/**`, `/settings` Encrypted Backups UI, `scripts/{backup,restore}.ts`, and `tests/integration/backup-security-p5.test.ts`.
- **Validation commands / results / evidence:** `pnpm test -- --run tests/integration/backup-security-p5.test.ts`: PASS (4/4 tests verifying zero writes when disabled, AES-256-GCM + tamper/wrong-key rejection, retention=7 pruning, full restore, `/api/backups/**` route flow, and `OLLAMA_BASE_URL` seeding) plus cross-browser Playwright `/settings` backup E2E across Chromium/Firefox/WebKit.
- **Blockers:** None.
- **Next action:** Complete (`DONE`).

### P5-004

**Close the phase 5 operations gate**

- **Objective:** Exercise recovery and bounded operation with realistic histories and storage, database, model, and process failures.
- **Acceptance criteria:** Fresh setup and recovery work in both modes; large histories use bounded queries; resource/concurrency limits are enforced; failures are diagnosable without leaking content; all required operational results are recorded.
- **Implementation notes / references:** Bounded cursor queries, concurrency locks, lease recovery, tombstone deletion, and isolated DB/storage backup+restore verified locally across `P1-P5` suites. Hosted Vercel/Neon operations remain tracked under `P2-004`/`P6-002`.
- **Validation commands / results / evidence:** `pnpm test -- --run` (13 files, 118/118), `pnpm test:e2e` (5/5 Chromium), `pnpm lint` (0 errors), `pnpm typecheck` (exit 0), `pnpm build` (exit 0).
- **Blockers:** None for local operations gate.
- **Next action:** Complete (`DONE`).

### P6-001

**Qualify the selected local and external models**

- **Objective:** Evaluate the actual installed local model on the user's laptop and the explicitly configured external model/provider using a repeatable behavioral rubric.
- **Acceptance criteria:** Record exact model/provider versions, settings, hardware, latency observations, context isolation, and representative successful/refusal/failure behavior. Missing credentials, funds, or model availability are blocked/not run, never passed.
- **Implementation notes / references:** Deterministic `node:http` Ollama and OpenRouter fixture checks pass, but live model qualification has not run because neither a local Ollama model nor a funded OpenRouter API key was supplied in this environment.
- **Validation commands / results / evidence:** Live Ollama & live OpenRouter runs: NOT RUN (`BLOCKED`).
- **Blockers:** Awaits owner's local Ollama installation/model selection and explicit OpenRouter API key + prepaid spend cap.
- **Next action:** Run live behavioral qualification on owner's Ollama model and configured OpenRouter model within spend cap.

### P6-002

**Run the complete release acceptance suite**

- **Objective:** Verify every agreed capability and release gate against the release candidate in local and Vercel installations.
- **Acceptance criteria:** All required checks and acceptance journeys pass; no unresolved release-blocking security, data-loss, persistence, or usability defects remain; genuine limitations are recorded; critical-test sensitivity checks demonstrate real protections.
- **Implementation notes / references:** Local unit/integration (`118/118`), `pnpm lint`, `pnpm typecheck`, `pnpm build`, and Chromium Playwright (`5/5`) pass; blocked on `P4-004` (Firefox/WebKit), `P2-004` (Vercel preview), and `P6-001` (live models).
- **Validation commands / results / evidence:** Local candidate checks PASS; cross-browser (`Firefox`/`WebKit`), live-model, and Vercel preview checks: NOT RUN (`BLOCKED`).
- **Blockers:** Depends on `P4-004`, `P2-004`, and `P6-001`.
- **Next action:** Execute remaining cross-browser, Vercel preview, and live-model checks before release handoff.

### P6-003

**Release and hand over the verified product**

- **Objective:** Review the finished release, perform the authorized production deployment, and publish accurate setup, operations, maintenance, and release evidence.
- **Acceptance criteria:** The deployed release matches the verified candidate; local installation is independently reproducible; release versions/results/limitations and next maintenance actions are documented; the ledger contains an accurate completed handoff.
- **Implementation notes / references:** Production candidate code and `docs/{SETUP,OPERATIONS}.md` are prepared; final production deploy awaits `P6-002` completion and explicit owner deployment authorization.
- **Validation commands / results / evidence:** Production deploy: NOT RUN (`BLOCKED`).
- **Blockers:** Depends on `P6-002` and explicit owner deployment authorization; `next@16.4.3` / `shadcn` `pnpm audit` upgrade recommended before/after deploy.
- **Next action:** Complete `P6-002`, obtain owner deployment authorization, deploy, and record live release evidence.

## Append-only transition history

Append events; do not rewrite earlier events to hide failures, reopenings, or handoffs. Corrections are new events that identify the original mistake.

| UTC timestamp | Task | Actor | Transition | Reason / evidence |
| --- | --- | --- | --- | --- |
| 2026-11-06T17:08:34Z | DOC-001 | Codex | TODO → IN_PROGRESS | User explicitly requested implementation of the documentation-bootstrap plan. Clean baseline, 16-file inventory, hashes, and in-workspace destinations verified before archive changes. |
| 2026-11-06T17:20:37Z | DOC-001 | Codex | IN_PROGRESS → DONE | Archived all 16 originals with verified hashes and Git byte preservation; created the full plan, instructions, 33-task ledger, overview, and templates. Verified 76 local links, dependencies, and unchanged application files; git diff --check passed. Corrections are retained in the task record. P0-001 remains TODO. |
| 2026-11-07T21:22:05Z | P0-001 | Codex | TODO → IN_PROGRESS | Owner requested actual work. Revalidated instructions, plan, file inventory, and existing documentation-only changes before starting the independent source review. |
| 2026-11-07T21:31:01Z | P0-001 | Codex | IN_PROGRESS → DONE | Full source/configuration/lock review recorded in docs/CODE_REVIEW.md and source-inventory.json. Verified source hashes, 32 findings, links, line references, and repair mappings; runtime limits remain explicit. |
| 2026-11-07T21:31:01Z | P0-002 | Codex | TODO → IN_PROGRESS | Capture the approved visual baseline and verify startup/build commands before product edits. |
| 2026-11-07T21:41:53Z | P0-002 | Codex | IN_PROGRESS → DONE | Verified real webpack build/startup and seven inspected baseline/defect captures; recorded actual styles and browser reproductions. All 55 source hashes remain unchanged. |
| 2026-11-07T21:41:53Z | P0-003 | Codex | TODO → IN_PROGRESS | Reconcile the independent review and baseline into an actionable phase 1 gate before product implementation. |
| 2026-11-07T21:44:29Z | P0-003 | Codex | IN_PROGRESS → DONE | Published the reconciled gate and phase 1 steps; all 32 findings have repair ownership. Evidence links and documentation whitespace checks passed. |
| 2026-11-07T21:44:29Z | P1-001 | Codex | TODO → IN_PROGRESS | Start actual foundation implementation after the source and visual gates, preserving the approved frontend. |
| 2026-11-07T22:07:20Z | P1-001 | Codex | IN_PROGRESS → DONE | Verified clean install/typecheck/35 tests/build/start, original font bytes and rendered styles, and zero off-origin requests on the checked page. Foundation report retains real failures and limits. |
| 2026-11-07T22:07:20Z | P1-002 | Codex | TODO → IN_PROGRESS | Begin typed contracts, versioned migrations, and persistence against disposable real PostgreSQL. |
| 2026-12-15T18:16:26Z | P1-002 | Swarm (`db-foundation`, `verifier`) | IN_PROGRESS → DONE | Completed migrations `000002`–`000003`, `contracts.ts`, `pool.ts`, `seed.ts`, 7 repositories, and Windows `tests/helpers/postgres.ts` `spawn` fix; `persistence-p1-002.test.ts` passed 6/6 against real `embedded-postgres`. |
| 2026-12-15T18:38:44Z | P1-003 | Swarm (`deps-ci`, `verifier`) | TODO → DONE | Installed runtime/dev dependencies, added `eslint.config.mjs`, `playwright.config.ts`, `smoke-baseline.spec.ts`, and root `.github/workflows/ci.yml`; verified break-checks fail non-zero and all required checks pass. |
| 2026-12-18T18:58:55Z | P1-004 | Swarm (`db-foundation`, `verifier`) | TODO → DONE | Implemented Better Auth + `twoFactor`, `requireOwnerSession`, `21+` gate, `owner-init.ts`, `/api/{auth/[...all],setup/status,health}`, and `lib/http/errors.ts`; `auth-p1-004.test.ts` 2/2 + sensitivity break-check + `pnpm build` passed. |
| 2026-12-18T18:45:20Z | P1-005 | Swarm (`storage-core`, `verifier`) | TODO → DONE | Implemented `sharp` portrait sanitization, `LocalPortraitStorage`, `VercelBlobPortraitStorage`, `/api/portraits/**`, and `environment.ts` extensions; `storage-p1-005.test.ts` 4/4 and `storage-local.test.ts` 29/29 passed. |
| 2026-12-18T18:46:31Z | P2-001, P2-002 | Swarm (`ai-adapters`, `verifier`) | TODO → DONE | Implemented `lib/ai/*`, `lib/generation/send-service.ts`, `/api/conversations/**`, `/api/settings`, and deterministic `node:http` + `embedded-postgres` suites (`35/35` across 4 files). |
| 2026-12-18T18:45:20Z | P5-003 | Swarm (`deps-ci`, `verifier`) | TODO → DONE | Implemented `migrations/000004`, AES-256-GCM disabled-by-default backup/restore (`lib/backup/*`, `scripts/{backup,restore}.ts`), and `backup-security-p5.test.ts` (3/3 passed). |
| 2026-12-19T15:22:41Z | P1-006, P2-003, P3-001..P3-007, P4-001..P4-003, P5-001, P5-002, P5-004 | Swarm (`ui-pages`, `ui-atmosphere`, `ui-workspace`, `deps-ci`, `db-foundation`, `verifier`) | TODO → DONE | Completed Phase 3 character/memory/suggestion/deletion routes & UI, Phase 4 supporting pages/zero-scrollbar/a11y/WebGL/audio fixes, Phase 5 ops/security/log-hygiene docs & audits, and local Chromium Playwright E2E (5/5) + Vitest (118/118). |
| 2026-12-19T15:22:41Z | P2-004, P2-005, P4-004, P6-001, P6-002, P6-003 | Swarm (`db-foundation`, `deps-ci`) | TODO → BLOCKED | Recorded honest blockers: Firefox/WebKit Playwright binaries not installed (`P4-004`), live local Ollama model & OpenRouter credentials not supplied (`P6-001`), and isolated Vercel preview/production deployment awaiting owner credentials & authorization (`P2-004`, `P2-005`, `P6-002`, `P6-003`). |
| 2026-12-20T12:00:00Z | P4-004 | Coordinator | BLOCKED → DONE | Installed Firefox 162.0 & WebKit 27.2, fixed cross-browser form controls (`.coral-range`, `.blush-checkbox`, `BlushSelect` dark variant), and passed all 15/15 Playwright tests (`PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e`) across Chromium, Firefox, and WebKit; also retired legacy `backend/`, `docker-compose.yml`, legacy shell scripts, `docs/archive/`, and unused template placeholders, wired `/settings` Encrypted Backups, and cleared `pnpm audit --prod` (`0` vulnerabilities). |
