# Repository working instructions

## Purpose and reading order

Work with the accountability expected of a principal full-stack engineer: understand the system, preserve the owner's work, make small complete changes, verify real behavior, and leave an accurate handoff.

Before starting, read:

1. This file.
2. [PROJECT_PLAN.md](PROJECT_PLAN.md), the agreed product destination and phase gates.
3. [TASK_LEDGER.md](TASK_LEDGER.md), especially Current handoff, the task registry, and the intended task's acceptance criteria.

The owner's current instructions and applicable higher-priority instructions take precedence. Inspected code, configuration, and executable checks establish current behavior. The project plan establishes intended behavior. Historical pre-completion documents originally archived under `DOC-001` were later retired from the working tree (remaining preserved in Git history at `a69060ab0271e19db7ea5205da74de80f98b42db`) and are never current instructions or proof that a feature works.

Do not claim a code review, successful build, passing test, or finished feature without actual evidence. The documentation bootstrap does not constitute the independent code-only review.

## Mandatory task tracking

1. Choose an unclaimed TODO task with all dependencies DONE. Read its objective and acceptance criteria before editing.
2. **Before implementation, update TASK_LEDGER.md:** set IN_PROGRESS, identify the responsible human or agent, record the actual UTC start time, and append a transition event.
3. Keep implementation notes, relevant paths, validation commands/results, blockers, and next action current. Use stable task IDs in reports and pull requests.
4. If scope needs decomposition, add actionable child tasks with explicit dependencies and acceptance criteria before doing the added work. Preserve the original requirement and history.
5. When blocked, record the actual condition and what unblocks it. Continue independent authorized work when possible; never substitute a fake success.
6. **Before marking DONE:** satisfy every acceptance criterion, run the relevant checks, record actual evidence and completion time, and append the transition event.
7. If a required check cannot run, record blocked/not run. Do not count it as passed or close a gate that depends on it.
8. Reopening, rescoping, or handing off a task requires a new history event. Do not erase earlier failures, completion evidence, or another owner's claim.
9. End every work session with an accurate Current handoff: active tasks and owners, unfinished work, blockers, evidence, and the next executable task.
10. Ledger housekeeping is part of the tracked task; it does not recursively require another task.

Only use TODO, IN_PROGRESS, BLOCKED, and DONE as task statuses. The registry is authoritative for status/owner/current-attempt timestamps; keep detailed task records and history consistent with it. Preserve superseded requirements in notes with the decision that replaced them.

Respect execution-mode and filesystem restrictions. If writing the ledger is prohibited, disclose that no update was written; do not begin implementation or pretend task state was persisted. Read-only investigation may continue when allowed. Do not claim someone else's active work without a recorded handoff.

## Survey before material work

For a session that changes code, inspect or revalidate the repository map: top-level applications/services; manifests and lockfiles; entrypoints; instructions; environment samples without secret values; CI/deployment configuration; data definitions; identity/authorization; shared helpers and duplicate patterns; tests; and disconnected surfaces.

Inspect the target area, callers, dependents, and similar implementations before editing. Do not assume an unopened directory is irrelevant. Record inaccessible areas as unknowns.

The independent code-only review is P0-001. It must cover every first-party source, configuration, script, data definition, and CI/deployment file, produce source-backed findings and a project map, and distinguish inspection from runtime verification.

## Product rules that must survive every change

- Preserve the approved L’Heure Corail design: typography, colors, editorial styling, shapes, character presentation, and atmosphere. New screens use that visual language; functional work is not permission to redesign the product.
- No visible native or custom scrollbar tracks/handles, including dropdowns and textareas. Preserve wheel, touch, trackpad, keyboard, and focus access. Do not hide overflow globally and clip content.
- Single owner per independent installation; Vercel and local are both release targets. No automatic data synchronization or public registration.
- Owner and characters are 21+. Enforce relevant checks on the server; age declaration is not identity verification.
- Persist multiple named conversations per character. Scene/intensity and memories belong to the selected conversation. Character edits must not reset transcripts or rewrite history.
- Memories are manual or explicitly approved AI suggestions. Pending suggestions cannot influence replies. New conversations default to fresh; optional starter memories are previewed and labelled fictional context.
- All edits use explicit Save, visible unsaved state, leave warnings, preserved drafts on failure, and honest conflict handling.
- Model/provider choice is explicit. No silent external fallback, automatic top-ups, or automatic replay of potentially charged requests. Paid AI remains disabled until configured with an explicit spending limit.
- Save user messages durably before acknowledging sends. Persist generation state, recover after browser closure within the bounded execution window, and show explicit failure after interruption.
- Confirm deletion consequences. Remove affected active records consistently; concurrent work cannot recreate them. Do not promise deletion from independent provider/platform retention.
- Keep portraits private, credentials server-side, and logs free of private conversation content and secrets. Remove production analytics under the implementation plan.
- Backups are optional and disabled for this owner. Do not enable them or introduce mandatory backup infrastructure without an instruction to do so.
- Voice, image generation, branching stories, and multiuser SaaS are outside the agreed release.

## Engineering standards

- Prefer simple, maintainable, production-ready implementations and small reversible changes. Reuse established patterns; avoid unrelated rewrites.
- Use strict types, validated boundary input, server-side identity and per-record authorization, explicit outputs/errors, and bounded work. Hiding a control is not authorization.
- Do not catch and ignore errors, fabricate successful saves, return dummy records, weaken validation to silence errors, or bypass required checks. Explain any unavoidable type suppression with its reason and removal condition.
- Complete the entire affected journey: implementation, validation, ownership, pending/empty/error states, meaningful tests, and accurate documentation. Do not present stubs or partial wiring as completed work.
- Comment on reasons, invariants, and tradeoffs rather than narrating obvious code.
- Inspect PostgreSQL migrations before changing queries. Prefer BIGINT GENERATED ALWAYS AS IDENTITY for ordinary surrogate keys; use supported UUIDv7 only when distributed generation, global uniqueness, or opaque IDs justify it.
- Use TIMESTAMPTZ for instants, DATE for dates, INTERVAL for durations, NUMERIC for exact money, and TEXT for ordinary strings. Define domain constraints and indexes for proven access paths, including relevant referencing foreign keys.
- Normalize first. Plan data changes around locks, realistic volume, compatibility, rollback, and staged deployment. Use soft deletion only when the domain requires it; the agreed active-app deletion behavior remains authoritative.
- Use semantic HTML, visible focus, keyboard navigation, sufficient contrast, and appropriate ARIA. Respect reduced motion and provide a usable fallback for expensive/GPU effects.
- Keep shader parameters named and document performance/fallback assumptions. Do not change rendering technology solely to satisfy a stylistic preference.
- Confirm uncertain APIs, commands, versions, and platform capabilities from local implementation or primary documentation. Do not invent flags, configuration, or library behavior.

## Testing and evidence

Follow the matrix and phase gates in PROJECT_PLAN.md. Tests must prove behavior and credible failure handling.

- Reproduce behavioral defects before fixing them and retain meaningful regression coverage.
- Use disposable real PostgreSQL/storage for tests that claim to verify persistence. Do not mock authorization or repositories in tests claiming to establish those boundaries.
- Deterministic provider fixtures belong at the HTTP boundary. They do not replace live Ollama/OpenRouter qualification.
- Test duplicate/concurrent sends, rollback, provider framing and disconnects, browser closure on actual Vercel, timeouts, restart recovery, memory isolation, stale saves, deletion during generation, and unauthorized private asset reads.
- Verify critical-test sensitivity by deliberately breaking the relevant safeguard in an isolated test run. Do not weaken the product or commit intentionally broken safeguards.
- Run required lint, strict type checking, tests, build, and browser checks as appropriate to the change. Missing credentials/models mean blocked/not run.
- Never make a suite green by removing assertions, blindly accepting screenshots, silencing failures, or changing expected values without a justified behavior change.
- Keep fixtures synthetic. Do not copy private records into tests/previews or expose secrets in logs/artifacts.
- Documentation-only changes require integrity, link, consistency, and diff checks; do not manufacture application tests for them.
- A passing check only establishes what it exercised. Record exact commands, results, environment, and limitations without implying unrun checks passed.

## Authorization, safety, and communication

Respect authorization already given in the conversation; do not ask again for unchanged approved scope. The original documentation-bootstrap request ended at a handoff. On 2026-11-08 the owner requested proceeding with actual work, authorizing execution of the agreed plan in dependency order. Consult the current ledger and conversation for later scope changes and consequential external actions.

Before a new out-of-scope destructive change, production/shared-environment action, data rewrite, permission change, major dependency replacement, or irreversible operation, explain the user-visible consequence and recovery plan and obtain the required informed authorization. Prepare a concrete reviewable result before asking for a final consequential action. Never discard user edits or rewrite Git history without authorization.

Keep file moves within checked absolute workspace boundaries and preserve originals. Stage or commit only when requested, using named paths; do not include credentials or unrelated work.

Communicate plainly for a nontechnical owner: what changed, why it matters, how it was checked, and material limitations. Ask only questions that affect product intent, constraints, or safety and cannot be answered from the repository. Explain technical choices rather than asking the owner to choose frameworks.

Finish with an honest result and the next recorded task. Do not start the next phase merely because the current task is complete when the requested scope ends at a handoff.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
