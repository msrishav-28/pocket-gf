# Phase 0 gate and implementation order

**Task:** P0-003. **Decision date:** 2026-11-08 (owner timezone). **Outcome:** Phase 0 baseline established; product implementation may begin in ledger order.

## Evidence supporting the gate

- [Independent code review](CODE_REVIEW.md): 55 first-party files, full lockfile parse, source-backed project map, and 32 findings with repair task IDs.
- [Source inventory](phase-0/source-inventory.json): baseline paths, lengths, and hashes.
- [Design and runtime baseline](phase-0/BASELINE.md): real build/startup outcomes, seven inspected captures, and browser reproductions.
- [Approved design rules](../DESIGN.md): actual fonts, palette, computed typography, shape language, and documented defects that must be corrected.
- [Execution ledger](../TASK_LEDGER.md): dependencies, acceptance criteria, real task transitions, evidence, and next actions.

All 32 findings have existing repair ownership. Planned capabilities remain explicitly separate from current implementation. The original Markdown remains preserved as historical reference. Phase 0 completion means the current product is understood and the next work is actionable; it does not mean release readiness.

## Confirmed implementation decisions

1. Keep the approved website and implement its server functionality within the existing Next.js application. Reuse verified domain content and small helpers. Do not connect the UI directly to the current unauthenticated Express routes.
2. Keep the legacy backend visible as unsupported historical implementation until its replacement behavior and caller map are proven. CR-001 is a blocker for that backend, not a requirement to build a second maintained architecture. The replacement Ollama adapter and runtime are tracked by P2-002/P1-001.
3. Use the supported webpack build path that actually succeeded here. Establish a single pinned pnpm/runtime workflow and explicit lint/type/build checks. A successful build that skips typing is not a typecheck.
4. Remove build-time Google Fonts dependence by serving the same real font assets locally with their redistribution notices. Preserve actual rendered typography; source comments saying 18px/70px are not authority over the observed 20.25px/78.75px styles. Compare before/after renders.
5. Introduce validated server configuration and a configuration-check command before database/authentication functionality. Fail clearly on missing required settings without printing secret values. External AI and backups stay disabled by default.
6. Use real PostgreSQL and versioned migrations in P1-002, followed by real-service test infrastructure in P1-003. Docker/Ollama/PostgreSQL were not found on PATH or at checked standard paths; investigate a disposable real PostgreSQL setup rather than replacing persistence tests with mocks.
7. Implement owner authentication and private storage before the phase 2 send journey. Model credentials, spending authorization, hosted project resources, and actual local model availability remain later setup requirements; do not invent their existence.
8. Preserve the existing MIT license grant. The product minimum is 21+ and must be enforced in application behavior and current guidance; the older license disclaimer does not change that decision.

## Phase 1 task precision

| Task | Concrete next implementation | Acceptance emphasis |
| --- | --- | --- |
| P1-001 | One supported runtime/package workflow; reproducible Next build/start commands; locally served original fonts; server configuration validation; verified setup guide. | Clean install/build/start evidence, preserved font appearance, explicit missing-configuration failures, and no claim that the legacy backend works. |
| P1-002 | Framework-neutral typed contracts and PostgreSQL persistence/migrations, with server-derived ownership and database-enforced integrity. | Real empty-database migration, invalid-state rejection, transaction rollback, stable identifiers, revisions, and idempotency. |
| P1-003 | Vitest integration harness, Playwright production-build journeys, and required root-app CI. | Real storage/database boundaries; checks actually fail on representative broken safeguards; no ignored errors or missing-test success. |
| P1-004 | Single-owner setup and password/authenticator/recovery/session journeys. | Unauthorized reads/writes fail; second-factor challenge is not an authenticated session; public registration is disabled. |
| P1-005 | Private local and hosted asset adapters and server-only secrets. | Authorized reads, traversal rejection, clear storage errors, and no credentials in browser bundles/logs. |
| P1-006 | Fresh foundation qualification. | Every dependency and required acceptance check has evidence before chat integration. |

## Preserved limitations and follow-up

- The default Turbopack command failed here; webpack succeeded. Record both, and verify the selected default rather than assuming the tool issue is fixed.
- Browser QA so far used Chromium and a narrow CSS viewport. Actual phone/touch, Firefox, WebKit, hosted background recovery, real models, and real persistence are not yet qualified.
- Current scrollbars, clipped mobile dialog, still-mode resize failure, transcript reset, and missing Escape handling are tracked defects, not approved final visual details.
- Production deployment and paid model requests require the concrete configuration/authorization recorded at their release tasks. Continue independent local work while external setup is unavailable.
