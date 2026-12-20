# Development & Verification Setup

This guide covers local setup, database migrations, owner initialization, verification commands, and current operational boundaries for **L’Heure Corail**.

## Tools and installation

Use **Node.js `24.17.0`** (or a later Node 24 release `< 25`, recorded in `.node-version`) and **pnpm `12.5.1`**. All pages, APIs, authentication, portrait storage, and AI model streaming run inside this single Next.js application (the legacy `backend/` folder and prototype shell scripts have been removed).

From the repository root:

```text
pnpm install --frozen-lockfile
```

## Server configuration

Copy `.env.example` to `.env.local` and supply your own PostgreSQL connection and authentication secret. Never commit `.env.local` or print credentials in logs. Use a separate disposable database for tests/development.

| Setting | Meaning |
| --- | --- |
| `APP_URL` | Exact website origin (e.g. `http://127.0.0.1:3000` locally; remote hostnames require `https://`). |
| `DATABASE_URL` | PostgreSQL connection string for application queries. |
| `DATABASE_DIRECT_URL` | Optional direct PostgreSQL connection for migrations (defaults to `DATABASE_URL`). |
| `BETTER_AUTH_SECRET` | Cryptographically random secret (`>= 32` characters); no default exists. |
| `STORAGE_DRIVER` | `'local'` (default) or `'vercel'`. |
| `LOCAL_PORTRAITS_DIR` | Local private portrait root (default `.data/portraits`, git-ignored; update `.gitignore` if pointing elsewhere). |
| `BLOB_READ_WRITE_TOKEN` | Required only when `STORAGE_DRIVER=vercel`. |
| `HOSTED_REQUIRE_2FA` | Set `true` to require TOTP 2FA even on `http://` local URLs. |
| `OLLAMA_BASE_URL` | Optional Ollama URL env fallback (provider settings default `http://127.0.0.1:11434` is persisted per owner). |
| `OPENROUTER_API_KEY` | Optional OpenRouter API key (remains disabled until configured with a prepaid cap > 0 in `/settings`). |
| `BACKUP_ENCRYPTION_KEY` | Required (`>= 32` chars) when running opt-in `scripts/backup.ts` / `scripts/restore.ts`. |
| `OWNER_AGE` / `OWNER_NAME` / `BACKUP_DIR` | Optional CLI overrides alongside `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_BIRTH_DATE`, and `--backup-dir`. |

Generate a secret in PowerShell without printing it:

```powershell
if (Test-Path -LiteralPath '.env.local') {
  throw 'An existing .env.local was found. Preserve it and edit the required fields instead.'
}
Copy-Item -LiteralPath '.env.example' -Destination '.env.local' -ErrorAction Stop
node -e "const fs=require('node:fs'),crypto=require('node:crypto');const p='.env.local';let s=fs.readFileSync(p,'utf8');if(!/^BETTER_AUTH_SECRET=$/m.test(s))throw Error('Refusing to replace an existing secret');s=s.replace(/^BETTER_AUTH_SECRET=$/m,'BETTER_AUTH_SECRET='+crypto.randomBytes(32).toString('base64url'));fs.writeFileSync(p,s);"
```

Validate configuration:

```text
pnpm config:check
```

## Database migrations and single-owner setup

Apply PostgreSQL migrations (`migrations/000001` through `000007`) and initialize the single adult (`21+`) owner + 8 seeded characters:

```text
pnpm db:migrate
```

Set `OWNER_EMAIL`, `OWNER_PASSWORD` (`12+` chars), and `OWNER_BIRTH_DATE` (`YYYY-MM-DD`, `21+`) in your environment, then run:

```text
pnpm owner:init
```

## Running the application

```text
pnpm dev
```

Or run the production webpack build:

```text
pnpm build
pnpm start
```

Open `http://127.0.0.1:3000`. Visit `/setup` to verify readiness, `/login` to sign in, `/2fa` to enroll TOTP + recovery codes, and `/settings` to select Ollama or OpenRouter.

## Verification commands

| Command | Purpose |
| --- | --- |
| `pnpm lint` | ESLint across the repository. |
| `pnpm typecheck` | Next.js typegen + strict `tsc --noEmit`. |
| `pnpm test:unit` | Vitest unit tests (`tests/unit/`). |
| `pnpm test:integration` | Vitest integration tests against real disposable `embedded-postgres` (`tests/integration/`). |
| `pnpm test` | Runs all unit and integration suites. |
| `pnpm build` | Production Next.js webpack build. |
| `pnpm test:e2e` | Playwright browser suite against production `pnpm start`. |

## Current limitations

- **Live models & hosted deploy:** Live local Ollama qualification (`P6-001`), live OpenRouter qualification, and live Vercel preview/production deployment (`P2-004`, `P2-005`, `P6-003`) are not run by automated CI/unit/integration suites and await the owner's live environment/credentials.
- **Cross-browser Playwright:** Pass `PLAYWRIGHT_ALL_BROWSERS=1` after installing `chromium`, `firefox`, and `webkit` (`pnpm exec playwright install chromium firefox webkit`) to exercise all three engines.

See [Operations Guide](OPERATIONS.md), [Project Plan](../PROJECT_PLAN.md), [Task Ledger](../TASK_LEDGER.md), and [Phase 0 Baseline](phase-0/BASELINE.md).
