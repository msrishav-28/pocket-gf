# Complete L’Heure Corail, phase by phase

**Status:** Execution authorized on 2026-11-08; capabilities below are targets until their ledger acceptance gates pass. The current task status and handoff are in [TASK_LEDGER.md](TASK_LEDGER.md); working rules are in [AGENTS.md](AGENTS.md). [Phase 0 evidence](docs/PHASE_0_GATE.md) and [the approved visual system](DESIGN.md) ground implementation.

**Established:** 2026-11-06. The user approved the current frontend as the product's visual identity and requested a documentation reset before the independent code-only review.

## 1. Product outcome and boundaries

Deliver a complete, private, single-owner product in two independently verified installations:

- **Vercel:** accessible through a normal website URL and usable while the owner's laptop is off.
- **Local:** runs on the owner's laptop with its own database, portraits, and Ollama connection.
- The installations use the same application code and keep separate records; automatic synchronization is outside this release.
- The project remains suitable for open-source self-hosting, with one owner per installation. Public signup, multiuser SaaS, and user billing are outside this release.
- There are no existing user records to import.

Preserve the current frontend's visual identity: its typography, colors, editorial styling, shapes, character presentation, and atmosphere. Missing screens and states must follow that design.

Scrolling remains available through touch, mouse wheel, trackpad, and keyboard. **No visible native or custom scrollbar tracks or handles** should appear on pages, dialogs, transcripts, text areas, or dropdowns. Content must remain reachable.

The completed release covers characters, portraits, scenes, real conversations, history, conversation memories, settings, authentication, privacy, and reliable operation. Voice, image generation, branching stories, and multiuser SaaS features remain outside this release.

Tests and documentation accompany every phase. Essential failures block progression.

## 2. Technical decisions

### Shared application and persistent storage

Extend the existing Next.js application with shared server modules and validated HTTP APIs. Replace the disconnected Express implementation incrementally after equivalent behavior is verified. Consolidate dependencies and commands under one lockfile. Do not remove old implementation paths before mapping their callers, proving replacement behavior, and confirming the removal is within the authorized scope.

Use PostgreSQL in both environments: Neon for Vercel and local PostgreSQL for the laptop. Use versioned migrations, transactions, database constraints, and explicit ownership checks. Existing fictional character content becomes seed data; there are no existing user records to migrate.

Store uploaded portraits in private Vercel Blob storage when hosted and a private directory locally. Serve them through authenticated application endpoints. Validate and re-encode uploads on the server; reject unsupported or oversized files. Vercel supports private server-controlled Blob access. [Vercel Blob security](https://vercel.com/docs/vercel-blob/security)

### Single-owner authentication

Use Better Auth with password authentication, authenticator-based two-factor authentication, recovery codes, and session management. Create the owner through a protected installation command; disable public registration. Require completed two-factor setup for the hosted installation. Owner and character age requirements are **21+**, enforced server-side. Owner age declaration is not identity verification. [Better Auth two-factor support](https://better-auth.com/docs/plugins/2fa)

### Explicit model selection

Support Ollama and OpenRouter through separate adapters. The owner selects the model and, for external requests, the provider. Disable automatic fallback and disclose what leaves the installation. Paid generation remains disabled until credentials and an explicit prepaid spending limit are configured; automatic top-ups remain off.

Provider refusals, insufficient funds, unavailable models, and timeouts receive truthful application states. Provider privacy and retention terms vary; do not promise universal zero retention. Hosted operation cannot depend on the laptop's localhost service. [OpenRouter provider controls](https://openrouter.ai/docs/guides/routing/provider-selection)

### Generation and recovery

Generation survives browser closure within a bounded execution window:

- Commit the user message and generation record before acknowledging the send.
- Run generation through tracked server background work; stream progress through a separate HTTP connection.
- Persist progress and final results so reopening the browser recovers the conversation.
- Use a 180-second generation deadline within a 240-second hosted function allowance.
- Mark interrupted or expired attempts explicitly; retry requires a deliberate action and never duplicates the user message.
- Initially allow one generation at a time per installation, keeping local resource usage and external spending predictable.
- Keep complete stored conversation history while bounding the prompt sent to the selected model. Only approved memories from the current conversation may enter that prompt.

Next.js supports post-response work, but this is bounded execution rather than a guarantee against server termination. Vercel cannot host the existing WebSocket server, so delivery uses HTTP streaming. Revalidate platform constraints when implementing. [Next.js background work](https://nextjs.org/docs/app/api-reference/functions/after), [Vercel limits](https://vercel.com/docs/limits)

### Shared contracts

Add typed, server-validated interfaces for characters, conversations, messages, memories, portraits, and settings. Include stable identifiers, pagination, save revisions, send idempotency, and explicit generation states. Derive ownership from the authenticated session. Reject stale edits instead of silently overwriting another device's changes.

## 3. Delivery phases and acceptance gates

The documentation bootstrap is tracked as **DOC-001** (original pre-completion files archived during `DOC-001` remain preserved in Git history at `a69060ab0271e19db7ea5205da74de80f98b42db` and were removed from the active workspace after Phases 1–5 superseded them). Current documentation replaces their guidance without rewriting historical commits.

| Phase | Work | Required evidence before proceeding |
| --- | --- | --- |
| **0 — Establish the truthful baseline** | Reconcile all 16 reviewed Markdown files with the agreed product decisions through the archive and new authoritative documentation. Distinguish implemented behavior, planned behavior, and historical findings. Record the approved visual system. Then perform the separate **code-only review**, covering every first-party source, configuration, deployment, and CI file. Capture visual baselines and a prioritized defect register. | Every documentation claim has an appropriate status; the code-only pass produces a verified implementation map and identifies blockers before product changes begin. |
| **1 — Make the foundation reproducible** | Establish shared server modules, PostgreSQL migrations, owner authentication, private storage interfaces, environment validation, and a real test harness. Resolve startup and dependency blockers. Enable strict type checking and required CI checks. | A fresh checkout starts using documented commands. Migrations work on an empty database. Authentication and resource access are tested against real PostgreSQL. CI fails on actual failures and missing required tests. |
| **2 — Complete one durable conversation** | Connect the existing interface to one complete journey: sign in, select a character, create a conversation, send a message, receive a real reply, close the browser, and resume. Implement both provider adapters, persisted generation state, streaming, explicit retry, and budget enforcement. Deploy an isolated Vercel preview early. | The journey works locally and on Vercel. Closing the browser during generation preserves the result. Duplicate sends, database failures, provider failures, and execution timeouts produce correct persistent states. |
| **3 — Complete the product's existing capabilities** | Persist all characters, traits, scenes, intensity settings, portraits, named conversations, and history. Implement conversation-scoped memories, pending AI suggestions, starter-story choices, explicit saves, conflict handling, and confirmed deletion. | Every visible product action has real behavior. Saved data survives reload and restart. Character edits never reset transcripts. Memories cannot cross conversation boundaries. Failed saves preserve the user's draft. |
| **4 — Complete the interface without changing its identity** | Add the missing setup, login, recovery, history, settings, memory-review, and failure states in the existing style. Replace native dropdowns where necessary. Remove scrollbar visuals throughout. Finish responsive behavior, keyboard access, focus handling, reduced motion, image optimization, and WebGL fallback behavior. | Approved visual comparisons pass. Long content remains reachable with no visible scrollbars. Phone, tablet, desktop, keyboard-only, zoomed, and reduced-motion journeys work. |
| **5 — Prove operational reliability** | Validate fresh local installation and hosted deployment, isolation of preview data, migration procedures, private asset access, session controls, dependency security, health reporting, and content-free diagnostics. Implement optional encrypted backup and restore support, disabled by default. | Failure-recovery tests pass against real services. Optional backups restore successfully into an isolated installation; disabled backups create no jobs. Both installation guides are executed successfully from a clean setup. |
| **6 — Qualify and release** | Run the full release suite, qualify the selected local model on the laptop, test the configured external model, review the finished product, and deploy the verified release. Update documentation to match the released behavior. | Both installations pass their acceptance journeys. No unresolved release-blocking security, data-loss, persistence, or usability defects remain. Release evidence records versions, results, and genuine limitations. |

Interface integration happens throughout these phases. Phase 4 completes and verifies the experience already being built.

The ledger decomposes each phase into actionable tasks and explicit gate tasks. A gate is complete only when all its dependencies and required acceptance checks are complete.

## 4. Production-quality testing

Use **Vitest** for domain and integration tests and **Playwright** against production builds for browser tests. Integration tests use disposable PostgreSQL databases and real storage implementations. Deterministic provider simulators operate at the HTTP boundary; live-model qualification remains a separate, mandatory release gate.

| Area | What the tests must establish |
| --- | --- |
| **Persistence and retries** | Concurrent duplicate requests create one user message; failed transactions never produce false success; restarting after a committed send preserves recoverable state; partial replies cannot appear completed. |
| **Browser and server interruption** | Closing a browser on an actual Vercel preview does not cancel tracked generation. Reconnection recovers committed progress. Server termination and expired generation leases become explicit interrupted states. |
| **Authentication and privacy** | Unauthenticated requests cannot access conversations, settings, or portraits. Two-factor challenges cannot be bypassed. Ownership checks operate at the server boundary. Secrets and private conversation content do not enter application logs. |
| **Conversation isolation** | Only approved memories from the selected conversation enter its prompt. Pending suggestions and another conversation's memories stay excluded. Fresh conversations contain no starter memories unless explicitly selected. |
| **Provider transport and spending** | Handle split and combined streaming frames, split UTF-8 characters, malformed responses, refusals, rate limits, exhausted funds, missing models, and timeouts. Never silently switch providers or automatically repeat a potentially charged request. |
| **Saving and deletion** | Failed saves retain drafts; stale edits return a recoverable conflict; deletion removes affected active records and assets; an in-flight generation cannot recreate deleted content. |
| **Interface and accessibility** | Verify Chromium, Firefox, and WebKit; narrow phones through desktop; keyboard operation, dialog focus, zoom, reduced motion, long transcripts, oversized text, and all scrollbar-free scrolling regions. |
| **Operations** | Verify empty-database installation, migrations, realistic history sizes, bounded queries, private uploads, optional backup restoration, and complete local and Vercel acceptance journeys. |

Additional rules:

- Write regression tests that reproduce the defect before its fix.
- Demonstrate that critical tests fail when the relevant authorization, transaction, or idempotency protection is deliberately broken in an isolated test run.
- Do not mock the database or authorization layer in tests claiming to prove those boundaries.
- Do not treat snapshots, coverage percentages, or canned AI responses as evidence of working product behavior.
- Missing live-provider credentials or models mean **blocked/not run**, never passed.
- Require lint, strict type checking, integration tests, production builds, and browser checks in CI. Remove error-swallowing and optional-check patterns.
- Review visual baseline changes deliberately; never update screenshots merely to make a failure disappear.
- Keep all test records synthetic and disposable. Never copy private production conversations into previews or tests.
- Record exact commands, environment, outcomes, and relevant model/provider versions. Do not invent test counts, builds, screenshots, or performance results.
- For documentation-only tasks, verify document integrity, links, task consistency, and change scope. Do not invent application tests to manufacture a passing result.

## 5. Product behavior and release defaults

- **Conversations:** multiple named conversations per character. Scene and intensity belong to the selected conversation. Profile changes affect future replies without rewriting history.
- **Memories:** conversation-only. Manual memories save explicitly. AI suggestions are requested on demand and require approval before use.
- **Starter stories:** new conversations default to fresh; optional character memories are previewed, copied into that conversation, and labelled as fictional starter context.
- **Editing:** explicit Save, visible unsaved state, leave warnings, preserved drafts on failure, and clear conflict resolution.
- **Deletion:** confirmation explains affected records; deletion immediately removes them from the active application. There is no trash feature in this release. Documentation accurately explains any separate provider or platform retention.
- **Privacy:** remove production analytics, keep credentials server-side, and exclude private content from operational diagnostics.
- **Backups:** optional for self-hosters and disabled for this user's installation. Opt-in encrypted daily backups default to seven retained snapshots, with configurable retention and tested restoration.
- **Model qualification:** select an installed local model that passes testing on the owner's actual hardware; do not assume the old documented model is suitable. Record the exact external model/provider used for release qualification.
- **Completion:** a fresh installation can be configured, used, interrupted, resumed, maintained, and recovered according to its enabled features, with accurate documentation and repeatable evidence.

## 6. Execution record and change control

- [TASK_LEDGER.md](TASK_LEDGER.md) records status, ownership, dependencies, acceptance criteria, real start/completion times, evidence, blockers, and next actions.
- Mark a task IN_PROGRESS before implementation and DONE only after its acceptance criteria and required checks pass.
- Preserve failures and status transitions in the append-only history. Do not rewrite history to make progress appear cleaner.
- Update this plan when an agreed decision changes, recording the reason in the ledger. Do not silently reinterpret a requirement.
- The owner requested proceeding with actual work on 2026-11-08. Execute in dependency order and keep the ledger current. The initial documentation bootstrap ended at P0-001 TODO; that historical handoff has now been superseded by the execution instruction.
- Archived documents are historical evidence. Do not execute their commands or accept their completion claims without verifying current code and configuration.
