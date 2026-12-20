# Setup & Configuration Guide

![Node 24.17+](https://img.shields.io/badge/Node.js-24.17%2B_%3C25-0e1736?style=flat-square&logo=nodedotjs&logoColor=fce1e3)
![pnpm 12.5.1](https://img.shields.io/badge/pnpm-12.5.1-db404f?style=flat-square&logo=pnpm&logoColor=ffffff)
![PostgreSQL Required](https://img.shields.io/badge/PostgreSQL-Required-0e1736?style=flat-square&logo=postgresql&logoColor=fce1e3)
![Redis Optional](https://img.shields.io/badge/Redis-Optional_(Off_by_Default)-db404f?style=flat-square&logo=redis&logoColor=ffffff)

This guide covers full local and hosted configuration for **Maison du Désir**, including exact commands, custom service options, database migrations, single-owner initialization, and verification suites.

---

## Setup Flow

```mermaid
flowchart TD
    Install["1. Install Node 24.17+, pnpm 12.5.1 & PostgreSQL"] --> Deps["2. pnpm install --frozen-lockfile"]
    Deps --> Env["3. Copy .env.example to .env.local & set secrets"]
    Env --> Check["4. pnpm config:check"]
    Check --> Migrate["5. pnpm db:migrate"]
    Migrate --> Init["6. pnpm owner:init (sets 21+ single owner)"]
    Init --> Custom{"Optional Services?"}
    Custom -->|"Local LLM"| Ollama["Install Ollama & pull model"]
    Custom -->|"Cloud LLM"| OpenRouter["Add OPENROUTER_API_KEY & set cap in /settings"]
    Custom -->|"Fast SSE Wakeups"| Redis["Add Upstash REST OR REDIS_URL"]
    Ollama --> Run["7. pnpm dev or pnpm build && pnpm start"]
    OpenRouter --> Run
    Redis --> Run
```

---

## 1. Install Dependencies

Ensure **Node.js `24.17.0`** (or Node `24.x < 25`, recorded in `.node-version`) and **pnpm `12.5.1`** are active:

```bash
pnpm install --frozen-lockfile
```

If you plan to run multi-engine browser E2E checks:

```bash
pnpm exec playwright install chromium firefox webkit
```

---

## 2. Configure `.env.local`

Copy `.env.example` to `.env.local` (never commit `.env.local` or print live secrets).

### Required Core Variables

| Variable | Description | Example |
| --- | --- | --- |
| `APP_URL` | Exact site origin (`http://` allowed only for loopback; remote requires `https://`) | `http://127.0.0.1:3000` |
| `DATABASE_URL` | PostgreSQL connection URL for runtime queries | `postgresql://postgres:pass@127.0.0.1:5432/lheure` |
| `BETTER_AUTH_SECRET` | Random secret (`>= 32` characters); no fallback exists | Generated 32-byte base64url |

### Custom Service & Security Variables

| Variable | Default / Status | Description |
| --- | --- | --- |
| `DATABASE_DIRECT_URL` | Defaults to `DATABASE_URL` | Unpooled PostgreSQL URL used by `pnpm db:migrate` (recommended for Neon). |
| `STORAGE_DRIVER` | `local` | `'local'` writes sanitized WebP portraits to disk; `'vercel'` uses private Vercel Blob. |
| `LOCAL_PORTRAITS_DIR` | `.data/portraits` | Directory for local portrait files. Keep inside a git-ignored path. |
| `BLOB_READ_WRITE_TOKEN` | Required if `STORAGE_DRIVER=vercel` | Vercel Blob read/write token for private portrait blobs. |
| `HOSTED_REQUIRE_2FA` | `false` (`true` auto on `https://`) | Set `'true'` to enforce TOTP 2FA on local `http://` setups as well. |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` (optional) | Initial base URL saved into `provider_settings`; runtime provider selection lives in `/settings`. |
| `OPENROUTER_API_KEY` | Optional (blank = disabled) | Enables OpenRouter once turned on with a prepaid spend cap `> 0` in `/settings`. |
| `BACKUP_ENCRYPTION_KEY` | Optional (`>= 32` chars when enabled) | Passphrase/key required to export or restore AES-256-GCM `.lhcbak` archives. |
| `REDIS_URL` | Optional (blank = disabled) | TCP/TLS Redis connection (`redis://127.0.0.1:6379` locally, `rediss://` required on remote `https://` apps). Do not combine with Upstash REST vars. |
| `UPSTASH_REDIS_REST_URL` | Optional (blank = disabled) | Upstash REST HTTPS base URL (`https://...upstash.io`). Must pair with `UPSTASH_REDIS_REST_TOKEN`. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional (blank = disabled) | Upstash REST bearer token paired with `UPSTASH_REDIS_REST_URL`. |

### Generate `.env.local` Secret Safely

**PowerShell (Windows):**

```powershell
if (Test-Path -LiteralPath '.env.local') {
  throw 'An existing .env.local was found. Edit the required fields directly instead.'
}
Copy-Item -LiteralPath '.env.example' -Destination '.env.local' -ErrorAction Stop
node -e "const fs=require('node:fs'),crypto=require('node:crypto');const p='.env.local';let s=fs.readFileSync(p,'utf8');if(!/^BETTER_AUTH_SECRET=$/m.test(s))throw Error('Refusing to overwrite secret');s=s.replace(/^BETTER_AUTH_SECRET=$/m,'BETTER_AUTH_SECRET='+crypto.randomBytes(32).toString('base64url'));fs.writeFileSync(p,s);"
```

**macOS / Linux (`bash` / `zsh`):**

```bash
cp -n .env.example .env.local
SECRET=$(node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))")
node -e "const fs=require('node:fs');const p='.env.local';let s=fs.readFileSync(p,'utf8');s=s.replace(/^BETTER_AUTH_SECRET=$/m,'BETTER_AUTH_SECRET='+process.argv[1]);fs.writeFileSync(p,s);" "$SECRET"
```

Validate configuration syntax and invariants:

```bash
pnpm config:check
```

---

## 3. Run Migrations & Create the Single Owner (`21+`)

Apply migrations (`000001` through `000007`):

```bash
pnpm db:migrate
```

Create the single owner account (enforces `age >= 21`, seeds 8 default characters and provider settings, and fails closed if run a second time):

**PowerShell:**

```powershell
$env:OWNER_EMAIL="owner@example.com"
$env:OWNER_PASSWORD="replace-with-12-plus-char-passphrase"
$env:OWNER_BIRTH_DATE="1995-06-15"
pnpm owner:init
```

**macOS / Linux:**

```bash
OWNER_EMAIL="owner@example.com" \
OWNER_PASSWORD="replace-with-12-plus-char-passphrase" \
OWNER_BIRTH_DATE="1995-06-15" \
pnpm owner:init
```

---

## 4. Configure Your AI Provider & Optional Services

### Option A: Local Ollama (Free, Local Hardware)

```bash
# Install Ollama from https://ollama.com and pull a chat model
ollama pull llama3.2
```

Start the app, sign in at `/login`, open `/settings`, confirm **Ollama** is active with your Ollama Base URL (`http://127.0.0.1:11434`), pick your installed model, and save.

### Option B: OpenRouter (Cloud API, Prepaid Cap Guard)

Add `OPENROUTER_API_KEY` to `.env.local`, restart the server, then open `/settings`, enable **OpenRouter**, enter a pinned model slug and a prepaid USD spend cap (`> 0`), and save.

### Option C: Optional Zero-Cost Redis Wakeups (Upstash Free Tier or Local Redis)

Redis is **not required**. When omitted, SSE generation streams query PostgreSQL cleanly every `200ms`. When configured:
- **Upstash Redis Free Tier (`$0/month`, 250 MB storage, 500,000 monthly commands, 10 GB bandwidth):** Paste `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` into `.env.local` (ideal for Vercel serverless), OR use Upstash's `rediss://` URL in `REDIS_URL`.
- **Local Redis (`REDIS_URL=redis://127.0.0.1:6379`):** Ideal for persistent Node processes.
- Verify live connection status via `/api/health` or the diagnostics panel on `/settings` and `/setup`.

---

## 5. Run & Verify

```bash
# Development server (http://127.0.0.1:3000)
pnpm dev

# Production build & start
pnpm build
pnpm start
```

### Verification Commands

| Command | Scope |
| --- | --- |
| `pnpm lint` | ESLint across all workspace source & test files |
| `pnpm typecheck` | Next.js typegen + strict `tsc --noEmit` |
| `pnpm test:unit` | Unit suites (`tests/unit/`: env validation, theme store, crypto, adapters) |
| `pnpm test:integration` | Integration suites (`tests/integration/`) using real disposable `embedded-postgres`, local HTTP/RESP2 fixtures |
| `pnpm test` | Runs both `test:unit` and `test:integration` |
| `pnpm build` | Full Next.js webpack production build |
| `pnpm test:e2e` | Playwright E2E suite against `pnpm start` (pass `PLAYWRIGHT_ALL_BROWSERS=1` for Chromium + Firefox + WebKit) |
| `pnpm audit --prod` | Verifies zero production dependency advisories |
