# Maison du Désir (Pocket GF)

![Next.js 16.5](https://img.shields.io/badge/Next.js-16.5.3-0e1736?style=flat-square&logo=nextdotjs&logoColor=fce1e3)
![React 19](https://img.shields.io/badge/React-19-0e1736?style=flat-square&logo=react&logoColor=ff8797)
![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7.3-0e1736?style=flat-square&logo=typescript&logoColor=fce1e3)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16_%7C_18-db404f?style=flat-square&logo=postgresql&logoColor=ffffff)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-db404f?style=flat-square&logo=tailwindcss&logoColor=ffffff)
![Better Auth](https://img.shields.io/badge/Auth-Better_Auth_%2B_TOTP-0e1736?style=flat-square)
![Redis Optional](https://img.shields.io/badge/Redis-Optional_(Upstash_%2F_TCP)-db404f?style=flat-square&logo=redis&logoColor=ffffff)
![Playwright](https://img.shields.io/badge/E2E-Chromium_%7C_Firefox_%7C_WebKit-0e1736?style=flat-square)
![Vitest](https://img.shields.io/badge/Tests-Vitest-db404f?style=flat-square&logo=vitest&logoColor=ffffff)

A private single-owner adult (`21+`) AI character-conversation web application built with **Next.js App Router**, **PostgreSQL**, **Better Auth + TOTP 2FA**, private `sharp`-sanitized portrait storage, explicit **Ollama** and **OpenRouter** streaming adapters, optional zero-cost **Redis** stream wakeups, and a dual-theme editorial interface (**Blush Light** and **Midnight Dark**).

---

## Core Capabilities

- **Single-Owner Security & `21+` Gate:** One owner initialized via `pnpm owner:init` with fail-closed `Better Auth` sessions, mandatory adult age verification (`age >= 21`), optional TOTP 2FA (mandatory automatically on `https://` deployments or when `HOSTED_REQUIRE_2FA=true`), and recovery codes.
- **Dual Editorial Appearance (`Blush Light` + `Midnight Dark`):** Supports both the warm **Blush Paper** light palette (`#fce1e3` / `#db404f` / `#0e1736`) and the **Midnight Crimson** dark palette (`#0e1736` / `#182448` / `#ff8797`), including synchronized WebGL ink-wash shaders, OS preference tracking, zero-flash pre-paint boot, and accessible controls.
- **Durable Streaming Correspondence:** Prompt assembly, conversation-scoped memories, idempotent send handling, leased generation workers (`180s` deadline, `45s` heartbeat lease), SSE streaming, and clean retry/recovery without losing partial text.
- **Explicit AI Provider Isolation:** Supports local **Ollama** and hosted **OpenRouter** (with prepaid spend caps and atomic `spend_ledger` reservations). Switching is explicit in `/settings` with zero silent provider fallback.
- **Optional Zero-Cost Redis Wakeups:** Disabled by default. Supports either **Upstash Redis REST** (serverless HTTPS) or standard **Redis TCP/TLS** (`REDIS_URL`) to wake active SSE streams immediately while PostgreSQL stays the sole source of truth and fails open to `200ms` DB polling on any Redis error.
- **Opt-In AES-256-GCM Backups:** Disabled by default. Supports encrypted `.lhcbak` snapshots and atomic restore via CLI (`scripts/backup.ts`, `scripts/restore.ts`) or `/settings`.

---

## System Architecture

```mermaid
flowchart TB
    Owner["Single Owner Browser (Blush Light / Midnight Dark)"] -->|HTTPS / Session Cookie + TOTP| NextApp["Next.js 16.5 App Router"]

    subgraph Server["Unified Application Server (Node 24.17+)"]
        UI["Editorial Salon & Management Routes (/, /login, /setup, /2fa, /settings)"]
        Auth["Better Auth + 2FA Assurance + Age 21+ Guard"]
        Worker["Leased Generation Worker (180s Deadline, 45s Lease)"]
        SSE["SSE Stream Endpoint (/api/conversations/.../stream)"]
        Media["Private Portrait & Backup Service (sharp + AES-256-GCM)"]
    end

    NextApp --> UI
    NextApp --> Auth
    NextApp --> Worker
    NextApp --> SSE
    NextApp --> Media

    Auth --> PG[("PostgreSQL 16/18 (Sole Source of Truth)")]
    Worker -->|"Commit deltas & terminal state"| PG
    SSE -->|"Snapshot + Delta Reads"| PG

    Worker -.->|"Optional opaque wakeups (gen:attemptId)"| Redis[("Optional Redis: Upstash REST or TCP")]
    Redis -.->|"Immediate SSE re-read trigger"| SSE

    Media -->|"STORAGE_DRIVER=local"| Disk["Private Disk (.data/portraits)"]
    Media -->|"STORAGE_DRIVER=vercel"| Blob["Private Vercel Blob"]

    Worker -->|"Explicit Provider Selection"| Ollama["Local Ollama (http://127.0.0.1:11434)"]
    Worker -->|"Explicit + Prepaid Cap Ledger"| OpenRouter["OpenRouter API"]
```

---

## Durable Streaming & Fail-Open Redis Sequence

PostgreSQL commits every partial flush and terminal reply. When Redis is enabled, workers publish an opaque channel wake signal containing zero message or secret content; if Redis is disabled or unreachable, streams fail open automatically to `200ms` PostgreSQL polling.

```mermaid
sequenceDiagram
    participant Client as Owner Browser (SSE)
    participant Stream as Stream Route (/stream)
    participant Redis as Optional Redis (Upstash / TCP)
    participant PG as PostgreSQL
    participant Worker as Generation Worker

    Client->>Stream: GET /generations/{attemptId}/stream
    Stream->>PG: Read initial attempt snapshot
    Stream->>Redis: Subscribe mdd:{namespace}:gen:{attemptId}
    alt Redis unavailable or disabled
        Stream->>PG: Poll every 200ms (fail-open)
    else Redis subscription active
        Stream->>PG: Poll every 2000ms safety reconciliation
    end
    Worker->>PG: Flush partial reply / Complete attempt
    Worker-->>Redis: PUBLISH opaque "wake" signal
    Redis-->>Stream: Wake notification
    Stream->>PG: Re-read new deltas or completed message
    Stream-->>Client: SSE event: delta / completed
```

---

## Quick Start

### Prerequisites

- **Node.js `24.17.0`** (any Node 24 release `< 25`, see `.node-version`)
- **pnpm `12.5.1`**
- **PostgreSQL 16+** (local PostgreSQL or Neon PostgreSQL)
- **At least one AI provider** ready before chatting: local **Ollama** or an **OpenRouter** API key

### Install, Configure & Run Locally

```bash
# 1. Install dependencies cleanly from lockfile
pnpm install --frozen-lockfile

# 2. Create .env.local from template and populate DATABASE_URL + BETTER_AUTH_SECRET
cp .env.example .env.local

# 3. Validate configuration boundary
pnpm config:check

# 4. Run database migrations (000001..000007)
pnpm db:migrate

# 5. Create the single adult owner (21+) and seed the 8 salon characters
OWNER_EMAIL="owner@example.com" OWNER_PASSWORD="your-strong-passphrase" OWNER_BIRTH_DATE="1995-06-15" pnpm owner:init

# 6. Start development or production server
pnpm dev
```

For PowerShell setup commands, secret generation helpers, custom configurations, and production build commands, see the complete [Setup Guide](docs/SETUP.md).

---

## Hosting & Service Options

| Service Role | Local Laptop Option | Cloud / Hosted Option | Notes |
| --- | --- | --- | --- |
| **App Runtime** | Local Node `24.17+` (`pnpm start`) | Vercel (Next.js App Router) or Node VPS | Unified full-stack server; no separate backend service |
| **PostgreSQL** | Local PostgreSQL 16/18 | Neon PostgreSQL (Free / Paid) | Pooled `DATABASE_URL` + direct `DATABASE_DIRECT_URL` |
| **Portrait Storage** | Local disk (`.data/portraits`) | Private Vercel Blob (`STORAGE_DRIVER=vercel`) | Always authenticated & `sharp`-sanitized |
| **AI Model Provider** | Ollama (`http://127.0.0.1:11434`) | OpenRouter (`OPENROUTER_API_KEY`) | Explicit switch in `/settings`; strict prepaid cap on OpenRouter |
| **Stream Wakeup (Optional)** | Local Redis (`REDIS_URL`) | Upstash Redis Free Tier (`$0/mo`, HTTPS REST) | Completely optional; disabled by default |

See the [Operations & Deployment Guide](docs/OPERATIONS.md) for deployment checklists, custom configuration patterns, backup/restore steps, and security controls.

---

## Documentation Map

- [Setup Guide](docs/SETUP.md): prerequisites, custom `.env.local` reference, migrations, owner creation, local Ollama/Redis commands, and test suites.
- [Operations & Deployment Guide](docs/OPERATIONS.md): local vs. Vercel + Neon + Blob + Upstash deployments, OpenRouter spend governance, encrypted `.lhcbak` backups, `/api/health`, and security hardening.
- [Design System](DESIGN.md): approved **Blush Paper** light mode and **Midnight Crimson** dark mode tokens, WebGL canvas shaders, typography, geometry, and accessibility rules.
- [Contributing Guide](CONTRIBUTING.md): local setup, test expectations across Chromium/Firefox/WebKit, code/security rules, and pull request workflow.
- [Font Licensing Notice](public/fonts/NOTICE.md): SIL OFL 1.1 provenance for locally served Sansita, Nunito Sans, and Lora WOFF2 fonts.

---

## License

See [LICENSE](LICENSE).
