## Outcome and tracked work

- Related issue(s):
- What a user can observe or do after this change:
- Why this change is needed:

## Scope and decisions

Describe affected boundaries, design/token impact (`Blush Light` and `Midnight Dark`), and any auth, data, privacy, or cost consequences.

## Verification evidence

List exact commands executed against real services/browsers (`vitest`, `next build`, Playwright across Chromium/Firefox/WebKit, `pnpm audit --prod`) and summarize real results. Do not extrapolate skipped or unrun checks.

| Check | Environment | Result |
| --- | --- | --- |
| `pnpm lint && pnpm typecheck` | | |
| `pnpm test` | | |
| `pnpm build` | | |
| `PLAYWRIGHT_ALL_BROWSERS=1 pnpm test:e2e` | | |
| `pnpm audit --prod` | | |

Checks not run or waiting on external services (e.g., live Ollama/OpenRouter, hosted Vercel):

## Review checklist

- [ ] Both **Blush Light** and **Midnight Dark** modes preserve WCAG contrast, accessible focus outlines, and scrollbar-free scrolling.
- [ ] All server routes enforce fail-closed owner authentication, `ownerId` scoping, and input validation.
- [ ] Zero secrets, `.env.local` values, `.data/` files, `.lhcbak` archives, or private user records are present in code, tests, or screenshots.
- [ ] Zero weakened tests or placeholder stubs (`TODO`/`FIXME`).
- [ ] Documentation (`README.md`, `DESIGN.md`, `docs/SETUP.md`, `docs/OPERATIONS.md`) reflects real behavior and contains zero emojis.

Repository guides: [Contributing Guide](../CONTRIBUTING.md), [Setup Guide](../docs/SETUP.md), [Operations Guide](../docs/OPERATIONS.md), [Design System](../DESIGN.md).
