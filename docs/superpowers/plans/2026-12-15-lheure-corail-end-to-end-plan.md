# L’Heure Corail (Pocket GF) — End-to-End Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` / `/swarm` coordinator orchestration with the installed worker CLIs (`codex`, `kiro-cli`, `devin`, `opencode`, `qodercli`, `copilot`). Before exploring any files, query `graphify` (`graphify query "<question>"` or MCP `query_graph`). Update `TASK_LEDGER.md` (`IN_PROGRESS` / `DONE` / `BLOCKED`) for every tracked task and run `graphify update .` after code changes. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete L’Heure Corail from the verified `P1-001` foundation through `P6-003` release across both independent installations (local laptop + Ollama, and Vercel + Neon + Vercel Blob + OpenRouter) without breaking the approved Blush Paper visual identity.

**Architecture:** Extend the existing Next.js `16.4.3` App Router application in `pocket-gf-main-github-cleanup` with strict Zod contracts (`lib/domain/`), PostgreSQL repositories and forward-only migrations (`migrations/`, `lib/data/`), Better Auth single-owner + TOTP 2FA (`lib/auth/`), private portrait adapters (`lib/storage/`), explicit Ollama/OpenRouter streaming adapters with spend caps (`lib/ai/`), and bounded durable background generation (`lib/generation/`). Retire `backend/` only after equivalent Next.js behavior is proven.

**Tech Stack:** Node `>=24.17.0 <25`, `pnpm 12.5.1`, Next.js `16.4.3` (webpack), React `19`, TypeScript `5.7.3`, Tailwind CSS `4.3.3`, `zod 4.6.7`, `pg 8.23.1`, `node-pg-migrate 9.0.0`, `embedded-postgres 18.6.0-beta.19`, `vitest 5.1.0`, `better-auth` (with `twoFactor`), `sharp` (portrait decode/re-encode/metadata strip), `@vercel/blob` (private storage), `@playwright/test`.

**Spec:** `docs/superpowers/specs/2026-12-15-lheure-corail-end-to-end-design.md` (grounded in `PROJECT_PLAN.md`, `DESIGN.md`, `AGENTS.md`, `TASK_LEDGER.md`, `docs/PHASE_0_GATE.md`).

## Global Constraints

- Preserve Node `24.17+` / `pnpm 12.5.1` (`scripts/check-toolchain.ts`) and webpack production builds with strict TypeScript checking (`ignoreBuildErrors` stays absent).
- Preserve all visual tokens in `DESIGN.md` (`#fce1e3`, `#db404f`, `#0e1736`, `#ffffff`, Sansita / Nunito Sans / Lora local fonts, `90px`/`300px` radii, staggered salon, midnight vault).
- Zero visible scrollbar tracks or handles anywhere (`html`, `body`, modals, transcripts, textareas, custom dropdowns), while retaining wheel/touch/trackpad/keyboard scrolling.
- Single owner per installation; no public signup; owner and all characters `>= 21` enforced server-side; hosted installs require verified TOTP 2FA.
- Real PostgreSQL (`embedded-postgres` in `tests/helpers/postgres.ts`) for persistence/auth/concurrency tests; never mock DB or auth in tests claiming to prove those boundaries.
- Explicit model/provider choice only; no silent fallback; OpenRouter disabled until API key + prepaid cap are configured; backups opt-in and disabled by default (`retention = 7` when opted in).
- Never claim a task `DONE` without running its verification commands after the final edit and recording exact evidence in `TASK_LEDGER.md`.

---

## Multi-CLI & `/swarm` Execution Topology

To execute cleanly without file collisions, each phase splits into **disjoint file-ownership lanes** coordinated by the `/swarm` board (with Graphify queries for context and `graphify update .` after edits):

| Worker Role | CLI / Agent | Primary Ownership Scope | Never Touches |
| --- | --- | --- | --- |
| **DB & Contracts Author** | `codex exec` | `migrations/*`, `lib/domain/*`, `lib/data/*`, `tests/integration/db-*` | `components/*`, `app/(auth)/*`, `lib/ai/*` |
| **Auth & Storage Author** | `kiro-cli` / `opencode` | `lib/auth/*`, `lib/storage/*`, `app/api/auth/*`, `app/api/portraits/*`, `app/api/setup/*` | `lib/ai/*`, `components/correspondence-*` |
| **AI & Generation Author** | `devin -p` / `codex` | `lib/ai/*`, `lib/generation/*`, `app/api/conversations/*/messages*`, `app/api/conversations/*/generations/*` | `lib/auth/*`, `components/blush-*` |
| **UI & Accessibility Author** | `copilot -p` / `qodercli` | `app/**/page.tsx`, `app/globals.css`, `components/*`, `lib/sound-engine.ts` | `migrations/*`, `lib/data/*` |
| **Verifier & CI Gate** | Dedicated verifier (`research` / `codex`) | `tests/integration/*`, `tests/e2e/*`, `.github/workflows/ci.yml`, sensitivity break-runs | Never edits production code it is reviewing |

---

## Phase 1 — Reproducible Foundation, Schema, Auth, Storage & CI (`P1-002` to `P1-006`)

### File Map (Phase 1)
- Modify: `lib/config/environment.ts`, `lib/domain/contracts.ts`, `lib/data/migrations.ts`, `vitest.config.ts`, `package.json`, `.github/workflows/ci.yml`, `.env.example`, `docs/SETUP.md`
- Create: `migrations/000002-better-auth-and-owner-profile.sql`, `migrations/000003-generations-suggestions-and-settings.sql`, `lib/data/pool.ts`, `lib/data/seed.ts`, `lib/data/repositories/*.ts`, `lib/auth/*`, `lib/storage/*`, `app/api/health/route.ts`, `app/api/auth/[...all]/route.ts`, `app/api/setup/status/route.ts`, `app/api/portraits/route.ts`, `app/api/portraits/[assetId]/route.ts`, `scripts/owner-init.ts`, `tests/integration/*.test.ts`, `tests/e2e/*.spec.ts`, `playwright.config.ts`, `eslint.config.mjs`

### Task 1 (`P1-002`): Complete PostgreSQL Pool, Repositories, Seed & Real-PG Integration Proof

**Files:**
- Modify: `lib/domain/contracts.ts` (add `MemorySuggestionSchema`, `ProviderSettingsSchema`, `GenerationAttemptRecord`, `ConflictError` / `AUTH_REQUIRED` / `FORBIDDEN` / `SPEND_LIMIT_EXCEEDED` error codes)
- Modify: `lib/data/migrations.ts` (expose migration runner + pool helper cleanly without logging DSNs)
- Create: `lib/data/pool.ts`, `lib/data/seed.ts`, `lib/data/repositories/owner-repo.ts`, `lib/data/repositories/character-repo.ts`, `lib/data/repositories/conversation-repo.ts`, `lib/data/repositories/message-repo.ts`, `lib/data/repositories/memory-repo.ts`
- Create: `migrations/000002-better-auth-and-owner-profile.sql`, `migrations/000003-generations-suggestions-and-settings.sql`
- Test: `tests/integration/persistence-p1-002.test.ts`

**Interfaces:**
- Consumes: `withTransaction` (`lib/data/transaction.ts`), `runMigrations` (`lib/data/migrations.ts`), `createPostgresFixture` (`tests/helpers/postgres.ts`), `INITIAL_CHARACTERS` (`lib/characters-data.ts`).
- Produces: `createPool(databaseUrl)`, `ensureOwnerAndSeedCharacters(client, authUserId)`, `CharacterRepo`, `ConversationRepo`, `MessageRepo`, `MemoryRepo`.

- [ ] **Step 1: Write failing integration test against `embedded-postgres`**
  Create `tests/integration/persistence-p1-002.test.ts` testing:
  1) `runMigrations` on an empty DB succeeds cleanly and creates all tables/constraints.
  2) `ensureOwnerAndSeedCharacters` seeds all 8 characters idempotently (`seed_key` uniqueness).
  3) PostgreSQL rejects `age < 21`, invalid `intensity` (`0` or `6`), duplicate `client_request_id`, and cross-owner composite FK violations.
  4) `CharacterRepo.update` rejects stale `revision` with `DomainError('CONFLICT', ...)`.
  5) `withTransaction` rolls back partial writes when an inner step throws.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/integration/persistence-p1-002.test.ts`
  Expected: FAIL (`Cannot find module '../../lib/data/pool.ts'`).

- [ ] **Step 3: Implement migrations `000002` & `000003`, `pool.ts`, `seed.ts`, and repositories**
  - Add Better Auth tables (`user`, `session`, `account`, `verification`, `two_factor`), `owners.age_declared_21_plus`, `owners.two_factor_enforced`, `provider_settings`, `generation_attempts` (with partial unique index `generation_attempts_one_active_per_owner`), `memory_suggestions`, and `spend_ledger`.
  - Implement strict `owner_id`-scoped SQL queries with explicit column projections and `revision = revision + 1` optimistic locking.

- [ ] **Step 4: Run integration test + `pnpm typecheck` + `pnpm test`**
  Run: `pnpm vitest run tests/integration/persistence-p1-002.test.ts` and `pnpm typecheck` and `pnpm test`
  Expected: PASS (all unit + P1-002 PostgreSQL tests green).

- [ ] **Step 5: Update `TASK_LEDGER.md` (`P1-002` -> `DONE`) with exact evidence.**

---

### Task 2 (`P1-003`): Test Infrastructure (Unit + Integration + Playwright + Lint) & Required CI

**Files:**
- Modify: `package.json` (add `lint`, `test:unit`, `test:integration`, `test:e2e`, `test:all` scripts; install `eslint`, `eslint-config-next`, `@playwright/test`)
- Modify: `vitest.config.ts` (include `tests/unit/**/*.test.ts` and `tests/integration/**/*.test.ts` via explicit projects or separate command)
- Create: `eslint.config.mjs`, `playwright.config.ts`, `tests/e2e/smoke-baseline.spec.ts`
- Modify: `.github/workflows/ci.yml` (replace legacy `backend/` workflow with root Next.js strict CI)

**Interfaces:**
- Consumes: `createPostgresFixture` (`tests/helpers/postgres.ts`), `pnpm build` / `pnpm start`.
- Produces: Required CI gates (`lint`, `typecheck`, `test:unit`, `test:integration`, `build`, `test:e2e`) with zero `|| true` or `ignoreBuildErrors`.

- [ ] **Step 1: Add ESLint flat config and Playwright production-build config**
  Configure `playwright.config.ts` (`webServer: { command: 'pnpm start --port 3199', url: 'http://127.0.0.1:3199' }`) and `tests/e2e/smoke-baseline.spec.ts` verifying desktop (`1524x727`) and mobile (`390x844`) render with zero console/page errors and zero off-origin requests.
- [ ] **Step 2: Run checks and intentionally break one guard in an isolated check**
  Verify `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm build`, and `pnpm test:e2e` all pass, AND run an isolated failure test (e.g., temporary syntax/type error or missing assertion) to prove CI/test scripts exit non-zero on failure, then restore.
- [ ] **Step 3: Replace `.github/workflows/ci.yml`**
  Wire `ubuntu-latest` Node 24 + `pnpm 12.5.1` job running `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm build`, and `pnpm test:e2e`.
- [ ] **Step 4: Mark `P1-003` `DONE` in `TASK_LEDGER.md`.**

---

### Task 3 (`P1-004`): Private Single-Owner Authentication (Better Auth + TOTP 2FA + 21+ Gate)

**Files:**
- Modify: `lib/config/environment.ts` (add `HOSTED_REQUIRE_2FA` / origin validation)
- Create: `lib/auth/auth.ts`, `lib/auth/session.ts`, `lib/auth/age-gate.ts`, `scripts/owner-init.ts`, `app/api/auth/[...all]/route.ts`, `app/api/setup/status/route.ts`, `app/api/health/route.ts`
- Test: `tests/integration/auth-p1-004.test.ts`

**Interfaces:**
- Consumes: `createPool` (`lib/data/pool.ts`), `ensureOwnerAndSeedCharacters` (`lib/data/seed.ts`), `readServerEnvironment` (`lib/config/environment.ts`).
- Produces: `requireOwnerSession(request)` returning `{ ownerId, authUserId, twoFactorVerified }` or throwing `AUTH_REQUIRED` / `TWO_FACTOR_REQUIRED` / `AGE_VERIFICATION_REQUIRED`.

- [ ] **Step 1: Write failing integration tests in `tests/integration/auth-p1-004.test.ts`**
  Cover:
  1) Public sign-up endpoint returns `403`/`404` (`disableSignUp: true`).
  2) `pnpm owner:init` fails if owner age `< 21`, succeeds for `>= 21`, and refuses creating a second owner.
  3) Login returns a pending second-factor challenge when TOTP is enabled; accessing protected routes with a pending 2FA cookie fails closed (`401`/`403`).
  4) Hosted mode (`APP_URL` is `https://` or `HOSTED_REQUIRE_2FA=true`) rejects protected access until 2FA setup is completed.
  5) Recovery code use & session revocation invalidate old sessions.
- [ ] **Step 2: Run test to verify failure**, then implement `better-auth` (`twoFactor` plugin, `pg` pool adapter, disabled public registration), `scripts/owner-init.ts`, `requireOwnerSession`, and `/api/health`.
- [ ] **Step 3: Re-run `tests/integration/auth-p1-004.test.ts` + deliberate-break sensitivity test** (verify test fails when `twoFactorVerified` check is removed in a temporary run, then restore).
- [ ] **Step 4: Mark `P1-004` `DONE` in `TASK_LEDGER.md`.**

---

### Task 4 (`P1-005`) & Gate (`P1-006`): Private Portrait Storage, Image Sanitization, & Foundation Gate

**Files:**
- Modify: `lib/config/environment.ts` (add `STORAGE_DRIVER: 'local' | 'vercel'`, `LOCAL_PORTRAITS_DIR`, `BLOB_READ_WRITE_TOKEN`)
- Create: `lib/storage/types.ts`, `lib/storage/image-processor.ts`, `lib/storage/local-storage.ts`, `lib/storage/vercel-blob-storage.ts`, `lib/storage/index.ts`, `app/api/portraits/route.ts`, `app/api/portraits/[assetId]/route.ts`
- Test: `tests/integration/storage-p1-005.test.ts`

**Interfaces:**
- Consumes: `requireOwnerSession` (`lib/auth/session.ts`), `portrait_assets` table.
- Produces: `processPortraitUpload(buffer)` (magic-byte verify, `<= 3 MiB`, `<= 4096x4096`, strip EXIF via `sharp`, re-encode), `getPortraitStorage()`.

- [ ] **Step 1: Write failing tests in `tests/integration/storage-p1-005.test.ts`**
  Test: unauthenticated `GET /api/portraits/[id]` -> `401`; path traversal `../` key -> rejected; non-image / oversized / malformed buffer -> `400 INVALID_INPUT`; valid JPEG/PNG/WebP -> strips EXIF metadata, writes private file, returns bytes only to authenticated owner, and deletes cleanly.
- [ ] **Step 2: Implement storage adapters & `/api/portraits` routes** (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`).
- [ ] **Step 3: Verify `P1-005` tests pass**, then execute **`P1-006` Phase 1 Gate**: clean-checkout setup check, migrations on empty `embedded-postgres`, `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm build`, `pnpm test:e2e`. Update `TASK_LEDGER.md` (`P1-005`, `P1-006` -> `DONE`).

---

## Phase 2 — One Complete Durable Conversation Journey (`P2-001` to `P2-005`)

### File Map (Phase 2)
- Create: `lib/ai/types.ts`, `lib/ai/stream-parser.ts`, `lib/ai/prompt-builder.ts`, `lib/ai/ollama-adapter.ts`, `lib/ai/openrouter-adapter.ts`, `lib/data/repositories/settings-repo.ts`, `lib/data/repositories/generation-repo.ts`, `lib/generation/send-service.ts`, `lib/generation/worker.ts`
- Create: `app/api/conversations/route.ts`, `app/api/conversations/[conversationId]/route.ts`, `app/api/conversations/[conversationId]/messages/route.ts`, `app/api/conversations/[conversationId]/generations/[attemptId]/route.ts`, `app/api/conversations/[conversationId]/generations/[attemptId]/stream/route.ts`, `app/api/settings/route.ts`
- Modify: `components/correspondence-chamber-modal.tsx`, `app/page.tsx`
- Test: `tests/unit/stream-parser.test.ts`, `tests/unit/prompt-builder.test.ts`, `tests/integration/durable-chat-p2.test.ts`, `tests/e2e/durable-chat.spec.ts`

### Task 5 (`P2-001`): Conversations, Bounded History Pagination & Idempotent Sends

- [ ] **Step 1:** Write failing `tests/integration/durable-chat-p2.test.ts` cases for: creating conversations, cursor-paginated messages, concurrent duplicate `POST /messages` with identical `clientRequestId` creating **one** user message and **one** generation attempt, second concurrent send while active returning `409 GENERATION_IN_PROGRESS`, and failed DB transactions returning `500` without committing a ghost turn.
- [ ] **Step 2:** Implement `ConversationRepo`, `MessageRepo`, `GenerationRepo.enqueueSend(...)` inside `withTransaction`, and `/api/conversations*` routes.
- [ ] **Step 3:** Verify tests pass and mark `P2-001` `DONE`.

### Task 6 (`P2-002`): Explicit Ollama & OpenRouter Adapters, Stream Parser, & Prepaid Spend Cap

- [ ] **Step 1:** Write failing unit tests (`tests/unit/stream-parser.test.ts`, `tests/unit/prompt-builder.test.ts`): split UTF-8 multi-byte chunks, split/combined NDJSON & SSE frames, malformed JSON errors, refusals (`400`/`finish_reason: content_filter`), `402`/`429`/timeout errors, OpenRouter blocked when unconfigured or cap reached, zero automatic fallback to another provider, and prompt context isolating only `approved` memories of that `conversationId`.
- [ ] **Step 2:** Implement `stream-parser.ts`, `prompt-builder.ts`, `ollama-adapter.ts`, `openrouter-adapter.ts`, `settings-repo.ts` (with atomic reservation in `spend_ledger`), and `/api/settings`.
- [ ] **Step 3:** Verify against deterministic local HTTP mock server fixtures + record live Ollama/OpenRouter status honestly (`BLOCKED` if local Ollama or OpenRouter key is absent, without faking pass). Mark `P2-002` `DONE` when deterministic + contract checks pass.

### Task 7 (`P2-003` to `P2-005`): Bounded `after()` Background Runner, SSE Recovery, UI Wiring & Vercel Preview Journey

- [ ] **Step 1:** Implement `lib/generation/worker.ts` using Next.js `after()` (`maxDuration = 240`, internal deadline `180_000 ms`): acquires lease (`lease_expires_at`), flushes `partial_content` periodically, commits `assistant` message + `status = 'completed'` atomically before closing, marks expired leases `interrupted` on read/reconnect, and exposes `POST .../retry` that creates a fresh attempt referencing the existing `user_message_id` (no duplicate user message, no auto-replay of charged requests).
- [ ] **Step 2:** Wire `CorrespondenceChamberModal` (`components/correspondence-chamber-modal.tsx`) and `app/page.tsx` to real `/api/conversations*` + SSE stream, binding active generation state strictly to `(conversationId, attemptId)` (`CR-006` fix) and removing `generateContextualRoleplayReply` mock timer (`CR-003` fix).
- [ ] **Step 3:** Run `tests/integration/durable-chat-p2.test.ts` (including simulated mid-stream disconnect, server restart/expired lease recovery, and retry) and `tests/e2e/durable-chat.spec.ts` (open chat -> send -> close/reload mid-stream -> recover persisted reply).
- [ ] **Step 4:** Deploy isolated Vercel preview (`P2-004`) once Neon/Blob/Vercel credentials are provided by owner, verify closing the browser mid-generation with laptop off recovers the reply, and close `P2-005` gate.

---

## Phase 3 — Complete Product Capabilities (`P3-001` to `P3-007`)

### File Map (Phase 3)
- Create: `app/api/characters/route.ts`, `app/api/characters/[characterId]/route.ts`, `app/api/conversations/[conversationId]/memories/route.ts`, `app/api/conversations/[conversationId]/memories/[memoryId]/route.ts`, `app/api/conversations/[conversationId]/memory-suggestions/route.ts`, `app/api/conversations/[conversationId]/memory-suggestions/[suggestionId]/approve/route.ts`, `app/api/conversations/[conversationId]/memory-suggestions/[suggestionId]/reject/route.ts`
- Modify: `app/page.tsx`, `components/character-salon-gallery.tsx`, `components/scenario-setup-atelier.tsx`, `components/memory-vault-section.tsx`, `components/correspondence-chamber-modal.tsx`
- Create: `components/conflict-resolution-dialog.tsx`, `components/confirm-delete-dialog.tsx`, `components/conversation-history-drawer.tsx`, `components/memory-suggestions-panel.tsx`
- Test: `tests/integration/features-p3.test.ts`, `tests/e2e/features-p3.spec.ts`

### Task 8 (`P3-001` & `P3-002`): Persistent Character Profiles, Explicit Save, `21+` Guard & Private Portrait Pipeline
- Fix `CR-014` (`isCreatingNewMuse` uses dedicated draft state so editing sliders doesn't mutate `activeCharacter`; `age >= 21` enforced server + client).
- Fix `CR-004` & `CR-005`: Explicit `Save` button calls `PATCH /api/characters/[id]` or `PATCH /api/conversations/[id]` with `revision`; shows `dirty` state, `beforeunload`/navigation warning, draft preservation on failure, and conflict merge/reload banner on `409`; editing character never resets chat transcript.
- Wire portrait upload drag/drop and file picker (`CR-016`) to `POST /api/portraits`, preserving previous portrait if upload fails.

### Task 9 (`P3-003` to `P3-007`): Named Conversations, Memories Isolation, AI Suggestions & Deletion Without Resurrection
- **Named Conversations (`P3-003`):** Multiple named conversations per character, switch/rename/create, bounded cursor loading for long histories, per-conversation scene & intensity.
- **Conversation-Scoped Memories & Starter Stories (`P3-004`):** New conversations default to **fresh (0 memories)**; optional "Preview Starter Memories" modal copies selected entries with explicit `"Fictional starter context"` badge; Memory Vault clearly displays active conversation title and isolates memories across conversations.
- **On-Demand AI Memory Suggestions (`P3-005`):** Explicit "Suggest Memories" action generates `pending` rows in `memory_suggestions` using the active provider & spend rules; pending/rejected items never enter prompts; `approve` is idempotent.
- **Confirmed Deletion (`P3-006`):** Confirmation dialog lists affected records (messages, memories, private portraits) and notes that external provider logs (if used) follow provider retention; server marks conversation/character deleted inside a transaction and rejects in-flight generation completion writes (`DELETED` check inside completion commit) so deleted data never resurrects.
- Verify all `P3-001..P3-007` integration + Playwright tests pass and update `TASK_LEDGER.md`.

---

## Phase 4 — Complete Supporting UI, Zero Scrollbars, Accessibility & Performance (`P4-001` to `P4-004`)

### File Map (Phase 4)
- Create: `app/setup/page.tsx`, `app/login/page.tsx`, `app/2fa/page.tsx`, `app/settings/page.tsx`, `components/ui/blush-select.tsx`
- Modify: `app/globals.css`, `components/correspondence-chamber-modal.tsx`, `components/scenario-setup-atelier.tsx`, `components/memory-vault-section.tsx`, `components/character-salon-gallery.tsx`, `components/blush-shader-canvas.tsx`, `components/editorial-header.tsx`, `lib/sound-engine.ts`, `next.config.mjs`
- Test: `tests/e2e/visual-a11y-p4.spec.ts`

### Task 10 (`P4-001` to `P4-004`): Supporting Pages, Custom Dropdowns, Scrollbar Suppression & Accessibility/WebGL Fixes
- **`P4-001`:** Build `/setup`, `/login`, `/2fa`, `/settings`, and empty/pending/forbidden/error states matching `DESIGN.md` typography, `#fce1e3` / `#db404f` / `#0e1736` palette, and `90px`/`300px` geometry.
- **`P4-002`:** Replace all 3 native `<select>` elements (`CR-025`) with `components/ui/blush-select.tsx` (keyboard accessible ARIA listbox with hidden scrollbar); add cross-browser scrollbar-hiding CSS rules (`scrollbar-width: none`, `-ms-overflow-style: none`, `::-webkit-scrollbar { display: none }`) on every scrollable element while verifying wheel, touch, trackpad, and keyboard scrolling reach the bottom.
- **`P4-003`:** Fix `correspondence-chamber-modal.tsx` `Escape`, focus trap, focus restoration, background `inert`, and responsive mobile chat height (`CR-026`); fix `blush-shader-canvas.tsx` `prefers-reduced-motion`, `still` mode resize redraw (`CR-027`), GL resource cleanup on unmount, and CSS fallback; fix `lib/sound-engine.ts` pending-stop race and surface audio error state (`CR-028`); optimize portrait delivery (`next/image` or sized WebP + lazy loading, `CR-029`); fix sticky-header anchor offset.
- **`P4-004`:** Run Playwright across **Chromium, Firefox, and WebKit** at `1524x727`, `768x1024`, `390x844`, `200%` zoom, keyboard-only navigation, and `reducedMotion: 'reduce'`; visually inspect screenshots against `docs/phase-0/BASELINE.md`.

---

## Phase 5 & Phase 6 — Operations, Optional Backups, Live Qualification & Release (`P5-001` to `P6-003`)

### File Map (Phase 5 & 6)
- Create: `migrations/000004-optional-backups-metadata.sql`, `lib/backup/crypto.ts`, `lib/backup/exporter.ts`, `lib/backup/restorer.ts`, `scripts/backup.ts`, `scripts/restore.ts`, `docs/OPERATIONS.md`, `docs/RELEASE_EVIDENCE.md`
- Modify: `app/api/health/route.ts`, `lib/config/environment.ts`, `docs/SETUP.md`, `README.md`
- Remove (only after `P5-001` confirms zero remaining references and owner approves): legacy `backend/` + `docker-compose.yml` legacy service
- Test: `tests/integration/backup-security-p5.test.ts`, `tests/e2e/acceptance-p6.spec.ts`

### Task 11 (`P5-001` to `P5-004`): Fresh Ops, Content-Free Security Audit & Disabled-by-Default Encrypted Backups
- **`P5-001`:** Test fresh local setup from empty PostgreSQL and fresh Vercel preview with synthetic data; verify actionable errors on missing DB/model/storage config.
- **`P5-002`:** Audit all logs/responses for zero private content or secrets, verify `/api/health` distinguishes process liveness vs DB/storage/model readiness, verify CSP/security headers and `pnpm audit`.
- **`P5-003`:** Implement opt-in AES-256-GCM encrypted backup/restore CLI (`scripts/backup.ts`, `scripts/restore.ts`, default `enabled = false`, `retention = 7` snapshots); prove disabled mode schedules zero jobs and creates zero files; test restore into an isolated disposable DB + local portrait directory.
- **`P5-004`:** Run concurrency, realistic history load (`1000+` messages bounded pagination), and failure-injection tests; close Phase 5 gate.

### Task 12 (`P6-001` to `P6-003`): Model Qualification, Full Acceptance Suite & Release
- **`P6-001`:** Qualify the owner's installed local Ollama model (requires Ollama installed & model pulled on laptop) and explicitly configured OpenRouter model within configured spend cap; record exact versions, latency, context isolation, and refusal/timeout handling.
- **`P6-002`:** Run complete unit + integration + sensitivity + Playwright matrix + production build checks locally and on Vercel.
- **`P6-003`:** Obtain final production deploy authorization, deploy verified candidate, validate live health/login/chat/recovery, update docs and `TASK_LEDGER.md`, and hand over.
