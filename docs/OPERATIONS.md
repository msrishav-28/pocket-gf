# Operations & Hosting Guide

This guide covers running, hosting, scaling, backing up, and auditing **Maison du Désir** across supported single-owner topologies.

---

## Hosting & Service Topologies

```mermaid
flowchart LR
    subgraph Local["Topology 1: Local Laptop / Workstation"]
        LApp["Next.js (127.0.0.1:3000)"] --> LPG[("Local PostgreSQL")]
        LApp --> LDisk["Local Disk (.data/portraits)"]
        LApp --> LOllama["Local Ollama (:11434)"]
        LApp -.-> LRedis["Optional Local Redis (:6379)"]
    end

    subgraph Hosted["Topology 2: Hosted Serverless (Vercel)"]
        HApp["Vercel App (https://)"] --> Neon[("Neon PostgreSQL (Pooled + Direct)")]
        HApp --> VBlob["Private Vercel Blob"]
        HApp --> OR["OpenRouter (Prepaid Cap Ledger)"]
        HApp -.-> Upstash["Optional Upstash Redis REST ($0 Free Tier)"]
    end
```

### Platform & Cost Matrix

| Component | Local Workstation | Hosted Serverless (Vercel) | Self-Hosted Linux VPS (No Docker Needed) |
| --- | --- | --- | --- |
| **App Server** | Node `24.17+` (`pnpm start`) | Vercel Hobby / Pro (`$0+`) | Node `24.17+` behind Caddy / Nginx (`https://`) |
| **Database** | Local PostgreSQL 16/18 (`$0`) | Neon Postgres Free / Launch (`$0+`) | Local or Managed PostgreSQL 16/18 |
| **Portraits** | Disk (`STORAGE_DRIVER=local`) | Private Vercel Blob (`STORAGE_DRIVER=vercel`) | Disk (`STORAGE_DRIVER=local`) |
| **AI Provider** | Ollama (`$0`, local GPU/CPU) | OpenRouter (`pay-as-you-go` with hard cap) | Ollama or OpenRouter |
| **Redis Wakeup (Optional)** | Local Redis (`REDIS_URL`) | Upstash Redis Free (`$0/mo`, 500k cmds) | Local Redis or Upstash Redis |

---

## 1. Local Deployment Checklist

1. Follow [Setup Guide](SETUP.md) to populate `.env.local` (`APP_URL=http://127.0.0.1:3000`, `STORAGE_DRIVER=local`, `DATABASE_URL`, `BETTER_AUTH_SECRET`).
2. Run migrations and initialize the single owner:
   ```bash
   pnpm config:check
   pnpm db:migrate
   pnpm owner:init
   ```
3. Build and run production mode (`pnpm build && pnpm start`).
4. Sign in at `/login`, enroll TOTP in `/2fa` (recommended even locally; set `HOSTED_REQUIRE_2FA=true` to require it), and configure Ollama or OpenRouter in `/settings`.

---

## 2. Hosted Vercel + Neon + Vercel Blob Deployment

Hosted and local installations are completely isolated and do not sync data automatically.

1. **Neon PostgreSQL:**
   - Set `DATABASE_URL` to Neon's **pooled** connection string.
   - Set `DATABASE_DIRECT_URL` to Neon's **direct (unpooled)** connection string so `pnpm db:migrate` runs schema changes cleanly.
2. **Private Vercel Blob:**
   - Set `STORAGE_DRIVER=vercel` and `BLOB_READ_WRITE_TOKEN`.
   - Use a **Private** Blob store. All portraits are delivered strictly through authenticated `/api/portraits/[assetId]` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
3. **Security & AI Provider Env Vars:**
   - `APP_URL=https://<your-domain>` (HTTPS enables strict `HOSTED_REQUIRE_2FA` automatically).
   - `HOSTED_REQUIRE_2FA=true`
   - `BETTER_AUTH_SECRET=<32+ random characters>`
   - `OPENROUTER_API_KEY=<your-openrouter-key>` (remains inactive until enabled with a prepaid cap `> 0` in `/settings`).
4. **Optional Zero-Cost Redis Wakeups (Recommended on Multi-Instance / Serverless):**
   - Create a free **Upstash Redis** database (`$0/month` free tier: `250 MB` storage, `500,000` monthly commands, `10 GB` bandwidth).
   - Copy `UPSTASH_REDIS_REST_URL` (`https://...upstash.io`) and `UPSTASH_REDIS_REST_TOKEN` into Vercel Environment Variables.
   - Alternatively, set `REDIS_URL=rediss://...` on long-lived Node runtimes. Never set both `REDIS_URL` and Upstash REST variables together.
5. **Bootstrap Database Before Opening Traffic:**
   Run migrations and owner bootstrap once against your Neon target:
   ```bash
   pnpm db:migrate
   pnpm owner:init
   ```
6. **Verify After Deploy:**
   Check `GET /api/health` (`200`, `db: "ready"`, `redis: "ready"` or `"disabled"`), sign in at `/login`, enroll TOTP + save recovery codes at `/2fa`, and configure OpenRouter model + prepaid cap in `/settings`.

---

## 3. OpenRouter Spend Governance

- OpenRouter **never** silently falls back to Ollama and **never** auto-replays requests that could double-charge.
- Every OpenRouter request reserves worst-case estimated spend in PostgreSQL (`spend_ledger`) inside a transaction before upstream streaming begins, then settles actual usage cost or releases the reservation cleanly on cancellation/failure.
- Requests stop cleanly (`SPEND_CAP_EXCEEDED`) whenever cumulative spend hits the owner's configured cap.

---

## 4. Encrypted Backups & Atomic Restore

Backups are **opt-in and disabled by default** (`backup_settings.enabled = false`).

- **Archive format:** Authenticated **AES-256-GCM** `.lhcbak` archive containing owner metadata (excluding active sessions), characters, conversations, messages, memories, safety/provider settings, spend ledger, deletion tombstones, and SHA-256 verified portrait blobs.
- **Required key:** Set `BACKUP_ENCRYPTION_KEY` (`>= 32` characters) in `.env.local` or Vercel Environment Variables before enabling snapshots.
- **Enable & Export via UI or CLI:**
  - In `/settings` under **Encrypted Backups**, enable snapshots, configure snapshot retention (`1..365`), and click **Create snapshot now** or download existing `.lhcbak` archives.
  - Via CLI on an operator machine or cron:
    ```bash
    node scripts/backup.ts --backup-dir .data/backups
    ```
- **Atomic Restore into PostgreSQL:**
  ```bash
  node scripts/restore.ts --archive path/to/snapshot.lhcbak
  ```
  Restores run inside a single database transaction and refuse non-empty databases unless `--overwrite` is explicitly supplied.

---

## 5. Health, Execution Limits & Maintenance

- **Health Check (`GET /api/health`):** Returns redacted readiness checks (`config`, `db`, `migrationsApplied`, `storage`, `provider`, `redis`) without exposing connection strings, secrets, or user content. Returns HTTP `200` (`ok: true`) whenever config and all required migrations (`000001..000007`) pass — an unavailable optional Redis reports `checks.redis: "degraded"` without failing application readiness.
- **Worker Limits & Leases:** AI HTTP adapters enforce a `256 KiB` single stream line guard and `120s` standalone timeout; background generation workers enforce a `180s` execution deadline, `45s` heartbeat-renewed DB leases, and `350ms` partial-content DB flushes.
- **Fail-Open Streaming & Privacy:** Redis channels are scoped via an HMAC namespace derived from `BETTER_AUTH_SECRET` (`mdd:{hash}:gen:{attemptId}`) and transmit only opaque `"wake"` signals — never prompts, messages, portraits, or keys.
- **Confirmed Deletions:** Deleting characters or conversations writes `deletion_tombstones`, cancels active `generation_attempts`, and removes private portrait blobs through `portrait_delete_outbox` so active workers cannot resurrect deleted records.
- **Dependency Hygiene:** Keep `pnpm audit --prod` at `0` known production vulnerabilities whenever upgrading packages.
