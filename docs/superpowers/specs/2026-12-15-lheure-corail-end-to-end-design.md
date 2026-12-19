# L’Heure Corail (Pocket GF) — End-to-End Architecture & Product Design Specification

**Date:** 2026-12-15  
**Target Repository:** `pocket-gf-main-github-cleanup` (`lheure-corail`, Next.js `16.4.3` / React `19` / TypeScript `5.7.3`)  
**Authoritative Inputs:** `PROJECT_PLAN.md`, `TASK_LEDGER.md`, `AGENTS.md`, `DESIGN.md`, `docs/PHASE_0_GATE.md`, `docs/CODE_REVIEW.md`, `migrations/000001-initial-domain.sql`, and inspected source under `app/`, `components/`, `lib/`, `scripts/`, `tests/`.

---

## 1. Product Goal & Fixed Boundaries

Deliver **L’Heure Corail**, a private, single-owner adult (`21+`) AI character-conversation web application across two independent installations running the same codebase:

1. **Local installation:** Runs on the owner's laptop (`127.0.0.1`) with local PostgreSQL, local private portrait files, and local **Ollama** models.
2. **Hosted installation (Vercel):** Runs on Vercel (`https://`) with **Neon PostgreSQL**, private **Vercel Blob** portrait storage, and **OpenRouter** (or explicitly configured remote OpenAI-compatible provider).

### Non-Negotiable Constraints

- **Visual identity preserved:** Keep the approved Blush Paper (`#fce1e3`), Coral Crimson (`#db404f`), Midnight Ink (`#0e1736`), and Pure White (`#ffffff`) system; Sansita / Nunito Sans / Lora typography served locally from `public/fonts/`; `90px` portrait curvature, `300px` pill curvature, diagonal bleeds, and dark Memory Vault chapter (`DESIGN.md`).
- **Zero visible scrollbars:** No native or custom scrollbar tracks or handles anywhere (pages, dialogs, transcripts, textareas, custom dropdowns), while preserving mouse wheel, touch, trackpad, and keyboard scrolling across Chromium, Firefox, and WebKit.
- **Single-owner privacy & fail-closed security:** No public registration, no multi-user SaaS, no production analytics, no automatic cross-device data sync. Owner and all characters must be `21+`, enforced server-side. Hosted access requires completed two-factor authentication (TOTP + recovery codes).
- **Explicit AI provider & spend control:** No silent fallback between Ollama and OpenRouter. External paid generation stays disabled until credentials and an explicit prepaid spend cap are configured; automatic top-ups stay off; potentially charged requests are never automatically replayed.
- **Durable generation & recovery:** Commit the user message and generation record before returning `202 Accepted`; execute generation inside bounded server work (`180s` deadline inside `240s` hosted window); stream progress via a separate SSE endpoint; recover completed or interrupted state on browser reload/reopen; allow only deliberate user-triggered retry without duplicating the user turn.
- **Conversation-scoped memory & explicit edits:** Multiple named conversations per character; scene and intensity belong to each conversation; character edits affect future replies only and never reset transcripts. Memories belong strictly to one conversation; AI suggestions stay `pending` until explicitly approved; new conversations default to fresh with optional previewed starter memories. All edits use explicit `Save`, visible dirty indicators, leave warnings, draft preservation on failure, and optimistic-revision conflict handling (`revision`).
- **Confirmed deletion without resurrection:** Confirm deletion consequences, remove active DB rows and portrait blobs consistently, and prevent in-flight generation from recreating deleted records.
- **Legacy backend retirement:** `backend/` (unauthenticated Express + broken `ollama_client.js:140` + SQLite) stays untouched until equivalent Next.js server modules are verified, and is never wired into the UI.
- **Out of scope:** Voice input/synthesis, image generation, branching story trees, multiuser billing/SaaS, and automatic enabled backups (backups must be opt-in and disabled by default for this owner).

---

## 2. Current Baseline vs. Target Gap

### Already Completed (`DOC-001`, `P0-001..P0-003`, `P1-001`)
- Pinned Node `24.17+ (<25)` and `pnpm 12.5.1` (`scripts/check-toolchain.ts`).
- Webpack production build with strict TypeScript checking enabled (`next.config.mjs`, `tsconfig.json`).
- Self-hosted fonts (`public/fonts/`, `app/fonts.css`, `app/layout.tsx`) and analytics removal.
- Validated server environment loader (`lib/config/environment.ts`, `scripts/check-config.ts`) and 35 passing unit tests (`tests/unit/`).
- In-progress `P1-002` artifacts present on disk: `migrations/000001-initial-domain.sql`, `lib/domain/contracts.ts`, `lib/data/migrations.ts`, `lib/data/transaction.ts`, `tests/helpers/postgres.ts`.

### Remaining Work (`P1-002` through `P6-003`)
- Complete `P1-002` schema/repositories/seed logic and verify against disposable real `embedded-postgres`.
- Add real-DB Vitest integration suite, Playwright production-build browser suite, and root Next.js CI (`P1-003`).
- Implement Better Auth single-owner setup, login, TOTP 2FA, recovery codes, session revocation, and `21+` server checks (`P1-004`).
- Implement private local filesystem & Vercel Blob portrait storage + authenticated `/api/portraits/[assetId]` + server-side image decode/re-encode/metadata strip (`P1-005`).
- Implement durable conversations, idempotent message sends, `generation_attempts` lease/recovery, Ollama + OpenRouter streaming adapters, and spend limits (`P2-001..P2-005`).
- Connect character CRUD, conversation switching/history pagination, optimistic revision conflict UI, conversation-scoped memories, on-demand AI memory suggestions, and confirmed deletion (`P3-001..P3-007`).
- Build missing editorial auth/setup/recovery/settings/history/error screens, replace native `<select>`, eliminate scrollbars globally, fix dialog accessibility & WebGL `Still Cotton` resize / `prefers-reduced-motion` / sound-engine bugs, and optimize portrait delivery (`P4-001..P4-004`).
- Verify clean local + Vercel deployments, security/diagnostics hygiene, optional disabled-by-default encrypted backup/restore, and live model qualification (`P5-001..P6-003`).

---

## 3. Target System Architecture

```text
Browser (Next.js App Router + Approved Blush Paper UI)
  ├── /login, /setup, /2fa, /settings, / (Salon + Atelier + Vault + Chamber)
  ├── Explicit Save / Revision Conflict / Dirty Leave Guard
  ├── Separate SSE Stream (/api/conversations/[id]/generations/[attemptId]/stream)
  └── Authenticated Portrait Fetch (/api/portraits/[assetId])
         │
         ▼
Next.js Route Handlers (Validated by Zod, Authenticated by Better Auth Session)
  ├── lib/auth/*          (Better Auth, owner bootstrap CLI, 2FA gate, age 21+ check)
  ├── lib/domain/*        (Strict Zod contracts, DomainError, prompt builder, spend rules)
  ├── lib/data/*          (PostgreSQL Pool, withTransaction, repositories, migrations)
  ├── lib/storage/*       (PortraitStorage interface: local private dir | Vercel Blob private)
  ├── lib/ai/*            (OllamaAdapter | OpenRouterAdapter, NDJSON/SSE stream parser)
  ├── lib/generation/*    (Idempotent send tx, bounded after() runner, lease & retry)
  └── lib/backup/*        (Disabled-by-default encrypted export/restore CLI & scheduler guard)
         │
         ▼
PostgreSQL (Local PG / Neon) + Private Portrait Store (Local FS / Vercel Blob)
```

---

## 4. Database Schema Plan (PostgreSQL Versioned Migrations)

Extend `migrations/000001-initial-domain.sql` with forward-only migrations:

1. **`000001-initial-domain.sql` (existing):** `owners`, `portrait_assets`, `characters`, `conversations`, `messages`, `conversation_memories`.
2. **`000002-better-auth-and-owner-profile.sql`:**
   - Better Auth core + `twoFactor` tables (`user`, `session`, `account`, `verification`, `two_factor`) plus `owners.age_declared_21_plus BOOLEAN NOT NULL DEFAULT FALSE`, `owners.two_factor_enforced BOOLEAN NOT NULL DEFAULT FALSE`, and FK linkage from `owners.auth_user_id` to `user.id` (`ON DELETE CASCADE`).
3. **`000003-generations-suggestions-and-settings.sql`:**
   - `provider_settings` (per-owner singleton row: `active_provider` `'ollama'|'openrouter'`, `ollama_base_url`, `ollama_model`, `openrouter_model`, `openrouter_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `openrouter_prepaid_cap_numeric NUMERIC(12,6) NOT NULL DEFAULT 0`, `openrouter_spent_numeric NUMERIC(12,6) NOT NULL DEFAULT 0`, `revision INTEGER`).
   - `generation_attempts` (`id`, `owner_id`, `conversation_id`, `user_message_id`, `assistant_message_id`, `provider`, `model`, `status` `'queued'|'streaming'|'completed'|'failed'|'interrupted'|'cancelled'`, `partial_content TEXT`, `error_code`, `error_message`, `cost_numeric NUMERIC(12,6)`, `lease_expires_at TIMESTAMPTZ`, `started_at`, `finished_at`, `created_at`) with **partial unique index** guaranteeing at most one active (`queued` or `streaming`) attempt per owner (`CREATE UNIQUE INDEX generation_attempts_one_active_per_owner ON generation_attempts (owner_id) WHERE status IN ('queued', 'streaming')`).
   - `memory_suggestions` (`id`, `owner_id`, `conversation_id`, `category`, `content`, `emotional_weight`, `status` `'pending'|'approved'|'rejected'`, `approved_memory_id`, `generation_attempt_id`, `created_at`, `reviewed_at`).
   - `spend_ledger` (append-only external request charge reservations & settlements, preventing automatic replay or budget overrun).
4. **`000004-optional-backups-metadata.sql`:**
   - `backup_settings` (`owner_id`, `enabled BOOLEAN NOT NULL DEFAULT FALSE`, `retention_count INTEGER NOT NULL DEFAULT 7`) and `backup_snapshots` (metadata only; encryption key stays outside DB).

---

## 5. Module Ownership & API Surface

### Server Modules (`lib/`)
- **`lib/config/environment.ts`:** Extend optional typed runtime settings (`STORAGE_DRIVER`, `LOCAL_PORTRAITS_DIR`, `BLOB_READ_WRITE_TOKEN`, `OLLAMA_BASE_URL`, `OPENROUTER_API_KEY`, `BACKUP_ENCRYPTION_KEY`, `HOSTED_REQUIRE_2FA`) while keeping startup fail-closed for required base settings and disabled-by-default for OpenRouter and backups.
- **`lib/data/repositories/`:**
  - `owner-repo.ts`: Resolve single owner, seed 8 characters idempotently on first setup.
  - `character-repo.ts`: List, get, create, update with optimistic `revision` check (`409 CONFLICT`), delete (unless forbidden for active state).
  - `conversation-repo.ts`: List by character with cursor pagination, create (fresh or previewed starter-story copy), update scene/intensity/title with `revision`, delete with tombstones/in-flight cancellation.
  - `message-repo.ts`: Bounded cursor pagination (`before` sequence), atomic user-turn + generation-attempt creation keyed by `clientRequestId`.
  - `memory-repo.ts`: Conversation-scoped CRUD, pin toggle, and atomic suggestion approval (single DB transaction flipping `pending -> approved` and inserting `conversation_memories` once).
  - `generation-repo.ts`: Lease acquisition, partial checkpoint flush, completion transaction (inserting `assistant` message + updating `status = 'completed'`), stale lease expiration (`interrupted`), and explicit retry.
  - `settings-repo.ts`: Provider choice, OpenRouter prepaid cap enforcement, atomic spend reservation/settlement.
- **`lib/storage/`:**
  - `types.ts`: `PortraitStorage` contract (`put`, `getStream`, `delete`).
  - `image-processor.ts`: Magic-byte + sharp/canvas-free or `sharp` validation, dimension cap (`<= 4096`), byte cap (`<= 3 MiB`), EXIF/metadata stripping and re-encoding to WebP/PNG/JPEG.
  - `local-storage.ts`: Safe canonical path validation inside `LOCAL_PORTRAITS_DIR` (rejects traversal/symlinks).
  - `vercel-blob-storage.ts`: Private Vercel Blob adapter (`access: 'private'`).
- **`lib/ai/`:**
  - `prompt-builder.ts`: Combines character traits/profile + conversation `scene`/`intensity` + **only `approved` memories belonging to `conversationId`** + bounded recent transcript window (`maxPromptTokens`).
  - `stream-parser.ts`: Incremental `TextDecoder({ stream: true })` + line buffer handling split UTF-8 multi-byte sequences and split/combined JSON frames for NDJSON (Ollama) and SSE `data:` (OpenRouter).
  - `ollama-adapter.ts` & `openrouter-adapter.ts`: Explicit provider calls with typed errors (`PROVIDER_UNAVAILABLE`, `MODEL_NOT_FOUND`, `REFUSAL`, `RATE_LIMITED`, `INSUFFICIENT_FUNDS`, `TIMEOUT`).

### HTTP API Surface (`app/api/`)
- `/api/health` (`GET`): Process health + redacted dependency readiness (`db`, `storage`, `providerConfigured`).
- `/api/auth/[...all]` (`GET`, `POST`): Better Auth handler (public sign-up disabled).
- `/api/setup/status` (`GET`) & CLI `pnpm owner:init`: Protected single-owner bootstrap + `21+` verification + mandatory TOTP enrollment on hosted installs.
- `/api/characters` (`GET`, `POST`) & `/api/characters/[characterId]` (`PATCH`, `DELETE`).
- `/api/portraits` (`POST`) & `/api/portraits/[assetId]` (`GET` authenticated stream, `DELETE`).
- `/api/conversations` (`GET`, `POST`) & `/api/conversations/[conversationId]` (`GET`, `PATCH`, `DELETE`).
- `/api/conversations/[conversationId]/messages` (`GET` paginated, `POST` idempotent send returning `202` + `attemptId`).
- `/api/conversations/[conversationId]/generations/[attemptId]` (`GET` status/recovery, `POST` explicit retry) & `/api/conversations/[conversationId]/generations/[attemptId]/stream` (`GET` SSE).
- `/api/conversations/[conversationId]/memories` (`GET`, `POST`), `/api/conversations/[conversationId]/memories/[memoryId]` (`PATCH`, `DELETE`).
- `/api/conversations/[conversationId]/memory-suggestions` (`GET`, `POST` on-demand generate, `POST .../approve`, `POST .../reject`).
- `/api/settings` (`GET`, `PATCH`).

---

## 6. UI, Accessibility, & Visual Repairs (Preserving Approved Design)

1. **Auth, Setup, & Supporting Views (`app/` & `components/`):** Add `/setup`, `/login`, `/2fa` challenge/enrollment, `/settings` (sessions, 2FA recovery codes, Ollama/OpenRouter model & spend cap, diagnostics), and inline Conversation History + Memory Suggestions drawers using the Blush Paper editorial palette, `90px`/`300px` radii, and Sansita/Nunito Sans/Lora tokens.
2. **State & Save Integrity (`app/page.tsx`, `scenario-setup-atelier.tsx`, `memory-vault-section.tsx`, `correspondence-chamber-modal.tsx`):**
   - Replace in-memory `useState` mock persistence with real API clients, explicit `Save` states (`clean` / `dirty` / `saving` / `error` / `conflict`), `beforeunload` + in-app navigation dirty warnings, and draft preservation on save/conflict errors.
   - Fix `CR-005`: Character edits update the active character without resetting `CorrespondenceChamberModal` messages.
   - Fix `CR-014`: Separate `isCreatingNewMuse` state from `activeCharacter` so trait/archetype controls do not mutate the existing character during creation, and enforce `21+` server-side and client-side.
   - Fix `CR-006`: Bind generation streaming and reconnect to `(conversationId, attemptId)` so modal close/reopen/switch never appends stale replies.
3. **Zero-Scrollbar Policy (`app/globals.css`, custom select component):**
   - Replace native `<select>` elements in `scenario-setup-atelier.tsx` and `memory-vault-section.tsx` with an accessible keyboard-navigable Blush Paper listbox/popover (`@base-ui/react` or custom ARIA listbox) so OS native dropdown scrollbars never appear.
   - Apply scrollbar-hiding rules (`scrollbar-width: none`, `-ms-overflow-style: none`, `::-webkit-scrollbar { display: none }`) on all scrollable containers (`html`, `body`, transcripts, textareas, custom menus) without clipping content via `overflow: hidden`.
4. **Accessibility & Graphics/Audio Lifecycle:**
   - `correspondence-chamber-modal.tsx`: `Escape` close, focus trap, focus restoration to trigger, background `inert`, mobile full-height responsive layout (`>= 320px` transcript height on `390x844`).
   - `blush-shader-canvas.tsx`: Observe `prefers-reduced-motion`, render a static frame on resize in `still` mode (fixing `mobile-still-resize-defect.png`), clean up GL program/shaders/buffers on unmount, and provide CSS blush paper fallback when WebGL is unavailable.
   - `lib/sound-engine.ts`: Cancel pending fade-out timers on re-enable, surface accurate playback state instead of swallowing failures silently.
   - `character-salon-gallery.tsx` & `next.config.mjs`: Enable proper image sizing/lazy loading and reduce/optimize portrait delivery without degrading visual fidelity.

---

## 7. Security, Privacy, & Observability Invariants

- Every `/api/*` route (except `/api/health`, `/api/auth/*`, and `/api/setup/status`) derives `ownerId` from a validated Better Auth session (and requires `twoFactorVerified` when hosted). Pending 2FA challenges never grant data access.
- Every SQL query scopes by `owner_id = $1` and enforces composite foreign keys `(owner_id, id)` at PostgreSQL level.
- Zero private conversation text, memories, prompts, portraits, or secret values in server logs, error payloads, or `/api/health`.
- Response headers (`X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, `CSP`) verified; no third-party analytics or outbound font calls.

---

## 8. Quality Gates, Testing, & Dual-Environment Verification

- **Unit & Contract Tests (`Vitest`):** Schema validation, prompt isolation, UTF-8/NDJSON/SSE framing splits, spend-cap math, path-traversal guards, conflict revision logic.
- **Integration Tests (`Vitest` + `tests/helpers/postgres.ts` `embedded-postgres`):** Clean migrations, constraints (`age >= 21`, single active generation per owner, composite FKs), idempotent duplicate sends, transaction rollback, lease expiry recovery, deletion-vs-generation races, unauthorized private portrait access, and **intentional-failure sensitivity runs** proving tests fail if guards are removed.
- **Browser & Visual E2E (`Playwright` against `pnpm build && pnpm start`):** Chromium, Firefox, WebKit; desktop (`1524x727`) and mobile (`390x844`); keyboard-only navigation, `200%` zoom, reduced motion, zero visible scrollbars, and full login → chat → close mid-generation → reopen recovery journey locally and on an isolated Vercel preview.
- **CI (`.github/workflows/ci.yml`):** Replace legacy backend-only pipeline with root Next.js pipeline running `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (unit + real-PG integration), `pnpm build`, and Playwright browser suite—failing hard on any error.
