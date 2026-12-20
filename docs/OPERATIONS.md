# Operations & Deployment Guide

This guide documents operational procedures for running **L’Heure Corail** across its two independent single-owner installations: **local laptop** and **hosted Vercel**. All commands reflect implemented repository scripts; live Ollama, OpenRouter, and Vercel deployments remain unexecuted until the owner supplies live credentials and authorization.

---

## 1. Local Installation (Laptop + Local PostgreSQL + Local Portraits + Ollama)

1. **Install dependencies (Node `24.17+ <25`, `pnpm 12.5.1`):**
   ```text
   pnpm install --frozen-lockfile
   ```
2. **Create `.env.local` from `.env.example` (never commit `.env.local`):**
   - `APP_URL=http://127.0.0.1:3000`
   - `DATABASE_URL=postgresql://...` (your local PostgreSQL database)
   - `DATABASE_DIRECT_URL=` (optional; defaults to `DATABASE_URL`)
   - `BETTER_AUTH_SECRET=` (at least 32 cryptographically random characters)
   - `STORAGE_DRIVER=local`
   - `LOCAL_PORTRAITS_DIR=.data/portraits` (git-ignored; if overridden outside `.data/`, add that custom folder to `.gitignore`)
   - `OLLAMA_BASE_URL=http://127.0.0.1:11434` (stored as default in `provider_settings.ollama_base_url` via migrations; chat & suggestions read saved `/settings`)
   - `HOSTED_REQUIRE_2FA=false` (set `true` to enforce 2FA locally too)
3. **Validate config, migrate schema, and initialize the single owner (`21+`):**
   ```powershell
   pnpm config:check
   pnpm db:migrate
   $env:OWNER_EMAIL="owner@example.com"
   $env:OWNER_PASSWORD="<12+ char passphrase>"
   $env:OWNER_BIRTH_DATE="YYYY-MM-DD" # or $env:OWNER_AGE="25" / flags --email, --birth-date, --age, --name
   pnpm owner:init
   ```
   `pnpm owner:init` enforces `age >= 21`, refuses a second run once an owner exists (`ConflictError` — run once on an empty DB), and seeds the 8 characters plus default `provider_settings` (`ollama` active using `OLLAMA_BASE_URL` if configured, `openrouter_enabled = false`).
4. **Build and run:**
   ```text
   pnpm build
   pnpm start
   ```
5. **Select your local Ollama model in `/settings`:**
   After signing in at `/login` (and optionally enrolling TOTP in `/2fa`), open `/settings` to choose your installed Ollama model and save.

---

## 2. Hosted Installation (Vercel + Neon PostgreSQL + Private Vercel Blob + OpenRouter)

The hosted installation is completely independent from the laptop installation (no automatic cross-device sync).

1. **Provision Neon PostgreSQL:**
   - Set `DATABASE_URL` to Neon's pooled connection string.
   - Set `DATABASE_DIRECT_URL` to Neon's direct (unpooled) connection string for `pnpm db:migrate`.
2. **Provision Private Vercel Blob:**
   - Set `STORAGE_DRIVER=vercel`.
   - Set `BLOB_READ_WRITE_TOKEN` (private access only; portraits are served exclusively through authenticated `/api/portraits/[assetId]` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`).
3. **Configure Vercel Environment Variables:**
   - `APP_URL=https://<your-vercel-domain>` (HTTPS required for remote hostnames; automatically enforces mandatory TOTP 2FA).
   - `BETTER_AUTH_SECRET=<32+ random chars>`
   - `HOSTED_REQUIRE_2FA=true`
   - `OPENROUTER_API_KEY=<your-openrouter-key>` (optional; OpenRouter stays disabled in DB until you explicitly enable it and set a prepaid cap > 0 in `/settings`).
4. **Run migrations & single-owner bootstrap against Neon before opening traffic:**
   ```text
   pnpm db:migrate
   pnpm owner:init
   ```
5. **Deploy & Enroll 2FA:**
   - Deploy from the verified candidate (or preview first with synthetic data only).
   - Sign in at `/login`, enroll TOTP + save recovery codes at `/2fa`, and configure OpenRouter model + prepaid cap in `/settings`.
   - **Spend rules:** OpenRouter never falls back to Ollama, never auto-tops-up, and never auto-replays potentially charged requests. Reservations are recorded atomically in `spend_ledger`.
   - **Current status:** Live Vercel deployment and live OpenRouter/Ollama qualification have **not** yet been executed and remain pending owner credentials and deployment authorization.

---

## 3. Optional Encrypted Backups & Restore (Disabled by Default)

Backups are **opt-in and disabled by default** (`backup_settings.enabled = false`). When disabled, `exportOwnerBackup` returns `{ skipped: true, reason: 'backups_disabled' }` and `node scripts/backup.ts` performs zero DB snapshot writes and creates zero files (printing `Backups are disabled for this installation; no backup created.`).

- **Encryption key:** `BACKUP_ENCRYPTION_KEY` (`>= 32` characters) is required whenever backups are **enabled** and creating/exporting or restoring snapshots (`scripts/backup.ts`, `scripts/restore.ts`, or `POST /api/backups`). When `backup_settings.enabled = false`, `exportOwnerBackup` returns early before validating the key. Keep the key in environment variables and never store it in PostgreSQL.
- **Storage & scheduling scope:** `scripts/backup.ts`, `scripts/restore.ts`, and `/api/backups` honor `STORAGE_DRIVER` (`local` or `vercel`) via `getPortraitStorage`. Archives themselves are written locally to `BACKUP_DIR` (default `.data/backups`). Next.js does not run an automatic daemon cron in serverless mode — trigger snapshots on demand in `/settings` (`POST /api/backups`, requires an authenticated owner session) or schedule `node scripts/backup.ts [--backup-dir <dir>]` externally on your server host (OS Task Scheduler / system cron).
- **Enable & run backup (only if explicitly desired):**
  1. Open `/settings` → **Encrypted Backups** (or set `backup_settings`), tick opt-in enable, configure snapshot retention (`1..365`, default `7`), and save. You can create, download (`.lhcbak`), or delete snapshots right from `/settings` (`POST /api/backups`, `GET/DELETE /api/backups/[snapshotId]`).
  2. Or run `node scripts/backup.ts [--backup-dir <dir>]` to produce an AES-256-GCM `.lhcbak` archive (git-ignored) with SHA-256 verified portrait blobs.
- **Restore into an isolated target:**
  ```text
  node scripts/restore.ts --archive <path-to-archive.lhcbak>
  ```
  (`BACKUP_ARCHIVE_PATH` may be used instead of `--archive <path>`; pass `--overwrite` only if intentionally replacing data in a non-empty target database, otherwise non-empty targets are refused.)

---

## 4. Health, Diagnostics, Deletion Boundaries & Maintenance

- **Health endpoint (`GET /api/health`):** Returns `{ ok, status, checks: { config, db, storage, provider, migrationsApplied? } }` (`migrationsApplied` is included once server configuration parses and DB checks run, and omitted if `503` config failure occurs) without secrets, DSNs, URLs, emails, or user content, and verifies all required migrations (`000001..000007`) are applied before reporting `ready`.
- **Execution limits & timeouts:** Both Ollama and OpenRouter adapters default to a `120s` per-request timeout when called standalone and enforce a `256 KiB` single stream frame limit (`MAX_STREAM_LINE_CHARS`). Chat generation workers enforce an overall `180s` generation deadline (passing remaining time down to the model adapter), a `45s` lease renewed via background heartbeat, and a `350ms` partial-content flush interval.
- **Log hygiene:** Server logs record only error names or PostgreSQL error codes (`lib/http/errors.ts`, `lib/data/pool.ts`, `app/api/portraits/route.ts`), never prompts, messages, portraits, or credentials.
- **Confirmed deletion:** Deleting a character or conversation records `deletion_tombstones`, cancels active `generation_attempts`, removes active database rows and queues/flushes private portrait objects via `portrait_delete_outbox`, and prevents in-flight generation workers from resurrecting removed data. Independent external AI provider logs (if OpenRouter was used) or platform-level database backups remain governed by those providers' retention policies.
- **Dependency & security maintenance:** `next`, `@next/env`, and `eslint-config-next` have been upgraded to `16.5.3`, `shadcn` moved to `devDependencies`, and scoped transitive overrides in `pnpm-workspace.yaml` resolved all remaining production advisories (`pnpm audit --prod` exits `0` with `No known vulnerabilities found`). Continue running `pnpm audit --prod` on future dependency updates.
