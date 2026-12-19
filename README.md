# L’Heure Corail

A private single-owner adult (`21+`) AI character-conversation web application, also known in this repository as Pocket GF. Built with Next.js App Router, PostgreSQL, Better Auth + TOTP 2FA, private portrait storage, and explicit Ollama / OpenRouter streaming adapters while preserving the approved Blush Paper editorial design.

## Start here

- [Development & Verification Setup](docs/SETUP.md): toolchain, environment configuration, migrations, owner initialization, and verification commands.
- [Operations & Deployment Guide](docs/OPERATIONS.md): local laptop vs. hosted Vercel + Neon + Vercel Blob + OpenRouter setup, opt-in encrypted backups, diagnostics, and security boundaries.
- [Project plan](PROJECT_PLAN.md): agreed product behavior, architecture, phases, and acceptance gates.
- [Task ledger](TASK_LEDGER.md): live task status, verification evidence, and remaining live-environment gates.
- [Working instructions](AGENTS.md): rules for humans and agents, including mandatory ledger tracking.
- [Approved design](DESIGN.md): preserved visual identity, typography, palette, and geometry.
- [Phase 0 evidence](docs/PHASE_0_GATE.md): source review, baseline captures, defects, and implementation order.
- [Historical documentation archive](docs/archive/2026-11-06-pre-completion-plan/ARCHIVE_INDEX.md): all 16 original Markdown files, preserved unchanged.

## Current status

Core application implementation across Phases 1–5 (PostgreSQL schema/repositories, Better Auth + TOTP 2FA + `21+` gate, private local/Vercel Blob portrait storage with `sharp` sanitization, durable conversations + SSE generation recovery, explicit Ollama/OpenRouter adapters + prepaid spend ledger, supporting UI pages, scrollbar suppression, accessibility/WebGL/audio fixes, and opt-in disabled-by-default encrypted backup/restore) is implemented and verified against real `embedded-postgres` and production builds.

Live local Ollama qualification (`P6-001`), live OpenRouter qualification, and live Vercel preview/production deployment (`P2-004`, `P2-005`, `P6-003`) remain pending owner credentials and deployment authorization. Consult [the task ledger](TASK_LEDGER.md) for exact command results and open blockers.

## Contributing

Read [AGENTS.md](AGENTS.md), [PROJECT_PLAN.md](PROJECT_PLAN.md), and [TASK_LEDGER.md](TASK_LEDGER.md) before editing. Never commit `.env.local`, `.data/`, `.lhcbak` archives, secrets, or private records.

## License

See [LICENSE](LICENSE).
