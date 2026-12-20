# Contributing to Maison du Désir

![Lint & Typecheck](https://img.shields.io/badge/Checks-ESLint_%2B_Strict_TSC-0e1736?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-Vitest_%2B_Playwright-db404f?style=flat-square)
![Prod Audit](https://img.shields.io/badge/Audit-0_Prod_Vulnerabilities-0e1736?style=flat-square)

Thank you for helping improve **Maison du Désir**. Keep pull requests focused, verified against real behavior, and strictly free of leaked credentials or private user data.

---

## Contribution Flow

```mermaid
flowchart LR
    Fork["Create Feature Branch"] --> Read["Review DESIGN.md & docs/SETUP.md"]
    Read --> Implement["Implement Small Complete Vertical Slice"]
    Implement --> Static["Run pnpm lint && pnpm typecheck"]
    Static --> Tests["Run pnpm test && pnpm build"]
    Tests --> Browser["Run Playwright Across Browsers"]
    Browser --> Audit["Verify pnpm audit --prod (0 Vulnerabilities)"]
    Audit --> PR["Open Pull Request with Evidence"]
```

---

## Development Prerequisites

- **Node.js `24.17.0`** (any Node 24 `< 25`)
- **pnpm `12.5.1`** (`pnpm install --frozen-lockfile`)
- Follow [Setup Guide](docs/SETUP.md) for local `.env.local` configuration. Integration tests provision disposable PostgreSQL instances automatically via `embedded-postgres`.

---

## Engineering & Security Standards

1. **Fail Closed on Auth & Tenancy:** Every API route (excluding public auth/health/setup readiness routes) must enforce `requireOwnerSession` and scope queries by `ownerId`. Never return unauthenticated data or fail open on authorization errors.
2. **Never Commit Sensitive or Local Files:** Never commit `.env.local`, `.data/`, `.local-docs/`, `.cache/`, `.lhcbak` archives, API keys, or private screenshots/transcripts.
3. **Preserve Dual-Theme Editorial UI:** Follow [DESIGN.md](DESIGN.md). Always style components using CSS custom properties (`--surface-*`, `--ink-*`, `--accent-*`, `--plate-*`, `--focus-ring`) instead of raw single-mode hex codes, maintain both **Blush Light** and **Midnight Dark** WCAG contrast, keep zero native scrollbars while preserving scroll input, and keep visible keyboard focus outlines (never `outline-none` without a clear `focus-visible` indicator).
4. **No Emojis or Placeholder Code:** Keep documentation, UI labels, and comments free of emojis, `TODO`/`FIXME` stubs, dead routes, or weakened test assertions.
5. **No Weakened Tests:** Every behavioral fix or feature must ship with tests exercising real validation, persistence (`embedded-postgres`), or browser DOM/pixel verification rather than stubbing out core invariants.

---

## Required Verification Before Opening a PR

Run these checks locally and record honest outcomes in `.github/pull_request_template.md`:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium firefox webkit
PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e
pnpm audit --prod
```

If an external live environment (such as hosted Vercel, live OpenRouter, or live local Ollama inference) was not run in your environment, state that explicitly in the PR checklist instead of extrapolating results.
