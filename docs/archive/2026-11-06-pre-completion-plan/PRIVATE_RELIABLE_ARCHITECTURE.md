# Private, Reliable Pocket GF Architecture

## Scope and status

This document is primarily a **backend and private-deployment architecture**.
It defines the server-side source of truth, authentication and authorization,
database model, durable message protocol, memory persistence, Ollama boundary,
uploads, backups, recovery, observability, and safety enforcement.

It is **not** a frontend implementation specification and it does not approve
the current frontend for integration. References to the browser, Next.js,
browser states, or frontend connection are boundary requirements and future
integration constraints only. The frontend contract must be written separately
after the backend resources, ownership rules, persistence behavior, and product
decisions are approved.

| Area | Covered here | Status |
|---|---|---|
| Backend API and services | Yes | Architecture target |
| PostgreSQL schema and durable records | Yes | Architecture target |
| Authentication and authorization | Yes | Required before remote access or frontend integration |
| Ollama/model adapter | Yes | Private backend dependency |
| Memory and conversation durability | Yes | Backend source of truth |
| Backups, recovery, and observability | Yes | Required reliability controls |
| Frontend visual design and components | No | Existing frontend remains unapproved |
| Frontend API client implementation | No | Deferred |
| Final frontend-backend contract | No | Create after backend decisions |

The current repository is evidence for risks and migration requirements, not
an implementation of this target architecture. No application code has been
changed by this architecture document.

## Executive recommendation

Do not connect the current frontend directly to the current backend. First
build and validate the private, server-owned backend around the product that
already exists. Only after that backend is reliable should the visual
experience be migrated onto an explicit contract.

The recommended backend and deployment shape is:

1. An application API with strict request schemas.
2. A private PostgreSQL database for durable owner data, characters, scenarios,
   memories, conversations, messages, and audit records.
3. Private Ollama networking; the browser never talks to Ollama directly.
4. Private object storage for portraits, with database references rather than
   base64 images in JSON.
5. A single trusted model-worker path with bounded concurrency.
6. Encrypted transport, encrypted storage, no conversation content in logs,
   and owner access separated from service internals.
7. Automated backups, point-in-time recovery, restore drills, and message
   idempotency so a crash cannot silently lose or duplicate a message.

“No fail” is not a realistic engineering promise. The reliable promise is:
every failure is bounded, visible, retryable where safe, and recoverable from a
durable record. The system must never tell the user that something was saved
until the database has committed it.

## Why this backend architecture fits this product

The product contains unusually private data:

- Intimate conversations.
- Relationship memories.
- User-written desires and boundaries.
- Portraits.
- Personality and scenario configuration.

The current frontend keeps this data only in browser memory. The current
backend has persistence, but no verified identity, no authorization, and no
safe message-write protocol. The new backend design makes the server the
source of truth while keeping the model and data inside the private
deployment boundary.

The frontend is relevant only as a future client: it must eventually consume
these server-owned records instead of treating React state or canned replies
as durable product behavior.

The browser should own presentation state only:

- Current open panel.
- Input draft.
- Scroll position.
- Temporary connection state.
- Optimistic visual state that is clearly marked unsaved.

The server should own every durable business fact.

## Target system boundary

```text
Browser
  |
  | HTTPS, same-origin authenticated session
  v
Next.js app + API
  |-- PostgreSQL (durable source of truth)
  |-- Private object storage (portraits)
  |-- Ollama (private model network only)
  |-- Optional queue/Redis later, only if measured need exists
```

### What must not be public

- Ollama port.
- PostgreSQL port.
- Redis port, if Redis is eventually used.
- Object-storage administration.
- Model listing and model pulling.
- Database administration.

Only the web/API edge should be reachable by a user’s browser. Docker
Compose's internal-network guidance recommends keeping databases and caches
unpublished and using service-to-service networking instead of host ports:
[Docker networking](https://docs.docker.com/compose/how-tos/networking/).

## Privacy model

### Reality of “private”

If Ollama runs on the same private host/network, conversation text does not
need to leave that deployment. That is the recommended model.

This is not end-to-end encryption against the application server: the server
must read the conversation to build the model prompt. The honest promise is
“not sent to an external model provider” only if deployment, telemetry, model
images, backups, and support access are controlled accordingly.

### Data rules

- Use HTTPS for every browser request.
- Use encrypted database storage and encrypted backups.
- Use encrypted object storage for portraits.
- Do not log message text, prompts, memories, portraits, tokens, cookies, or
  authorization headers.
- Do not send conversation text to analytics.
- Keep operational logs separate from application content.
- Give each operator the minimum access needed.
- Record access to private data without recording the private data itself.
- Define retention and deletion before launch.
- Make export and deletion explicit product operations.
- Avoid collecting email, date of birth, contacts, or other data the product
  does not need.

OWASP ASVS 5.0 groups the relevant requirements under authentication,
authorization, cryptography, configuration, data protection, and security
logging:
[OWASP ASVS](https://asvs.owasp.org/).

OWASP's privacy guidance also supports data minimization, purpose limitation,
secure deletion, and preventing sensitive data from appearing in logs:
[User Privacy Protection Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/User_Privacy_Protection_Cheat_Sheet.html).

## Identity and sessions

### Recommended approach

Use a small, well-maintained authentication library rather than inventing
password and session handling. This project has one owner per deployment:
forks and installations are independent private instances, not shared
accounts or a hosted multi-user service.

- Secure, HTTP-only, secure, same-site session cookies.
- Short idle timeout and a maximum session lifetime.
- Server-side session invalidation.
- A controlled local owner-account recovery flow.
- Passkeys/WebAuthn or MFA only if the owner exposes the instance beyond the
  local machine.
- Reauthentication before export, deletion, or account/security changes.

NIST SP 800-63B-4 requires protected session secrets, secure transport,
bounded session lifetimes, secure cookies, and reauthentication controls:
[NIST session management](https://pages.nist.gov/800-63-4/sp800-63b/session/).

### Authorization rule

Every request must derive the actor from the verified session and authorize the
requested resource in the same server-side operation.

Never accept ownership from:

- `userId` in JSON.
- `userId` in a URL.
- A hidden form field.
- A browser cookie that the server did not issue.
- A character or conversation ID alone.

Every conversation, character, memory, scenario, and portrait must be scoped
to an owner, and every read/write/delete must enforce that scope.

## Canonical product model

The frontend's `CharacterMuse` object is too large and presentation-specific to
be the database contract. Split it into durable business records and derive
the editorial display model in the API.

### Core records

#### `users`

- `id`
- authentication-provider identity
- account status
- age-verification status and timestamp, if legally required
- created/updated timestamps

#### `characters`

- `id`
- `owner_id`
- name
- age or adult-status representation chosen by product/legal review
- archetype
- system personality/instructions
- opening message
- sensory profile
- traits
- portrait asset ID
- active/archived state
- revision/version
- timestamps

Do not allow arbitrary raw system prompts from an untrusted browser to become
privileged model instructions without validation and explicit product rules.

#### `scenarios`

- `id`
- `owner_id`
- optional `character_id`
- title
- setting
- user role
- intensity tier
- revision/version
- timestamps

#### `memories`

- `id`
- `owner_id`
- `character_id`
- category
- content
- pinned flag
- emotional weight
- source (`manual`, `chat`, `import`)
- created/updated/deleted timestamps
- revision/version

Memories should be first-class records. They are not the same thing as chat
messages and should not be reconstructed by duplicating an entire transcript.

#### `conversations`

- `id`
- `owner_id`
- `character_id`
- `scenario_id`
- status (`active`, `archived`, `deleted`)
- title
- current model identifier
- current prompt/config revision
- created/updated timestamps

#### `messages`

- `id`
- `conversation_id`
- client idempotency key
- sequence number
- role
- content
- generation status
- model metadata that is safe to retain
- created/committed timestamps

Use a unique constraint on `(conversation_id, idempotency_key)` and another on
`(conversation_id, sequence_number)`. This prevents retries from creating
duplicate user messages.

#### `portrait_assets`

- `id`
- `owner_id`
- private storage key
- content type verified by the server
- byte size
- image dimensions
- checksum
- created/deleted timestamps

The browser should upload through an authorized endpoint and receive an asset
ID. It should not send base64 portraits inside every character object.

#### `audit_events`

Record security- and data-lifecycle events such as login, failed login,
export, deletion, portrait replacement, and privileged maintenance access. Do not store
conversation contents in the audit record.

## Message durability protocol

This is the most important reliability design.

### User message flow

1. The client creates a unique idempotency key for the send attempt.
2. The API authenticates the session and authorizes the conversation.
3. The API validates the message and configuration.
4. In one database transaction, the API:
   - locks or safely sequences the conversation;
   - inserts the user message;
   - records a generation job/status;
   - commits.
5. Only after commit does the API start model generation.
6. The API returns or streams the committed message ID.

If the server crashes after step 4, the user message still exists. A recovery
worker can resume or mark the generation failed without losing the user’s
input.

### Assistant generation flow

1. Create an assistant message with status `generating`.
2. Send the bounded prompt to Ollama.
3. Stream chunks to the browser as temporary display events.
4. Append received text to a server-side generation buffer or durable staging
   record.
5. On a valid Ollama completion, commit the final assistant content and mark it
   `complete`.
6. On timeout/disconnect, mark it `failed` or `retryable` with a safe public
   error.
7. Never present a failed generation as a completed assistant message.

The browser may reconnect and ask for messages after the last committed
sequence. It must not treat a streamed chunk as durable until the server says
the message is committed.

### Retry rules

- Retrying a user send with the same idempotency key returns the original
  result.
- Retrying a model generation must not duplicate the user message.
- A failed assistant generation can be retried against the same user message.
- The UI must show whether a response is generating, complete, failed, or
  retryable.

PostgreSQL transactions and WAL provide durable commit behavior. PostgreSQL's
official recovery documentation describes continuous archiving and
point-in-time recovery:
[PostgreSQL continuous archiving and PITR](https://www.postgresql.org/docs/current/continuous-archiving.html).

## Database choice and recovery

### Recommendation: PostgreSQL for the server product

SQLite can work for one local process, but this product needs reliable
concurrent writes, ownership constraints, durable message sequencing, backups,
and future multi-device access. PostgreSQL is the safer default for the
private server product.

Use constraints rather than relying only on application code:

- Foreign keys.
- `NOT NULL` for required fields.
- Check constraints for enums/ranges.
- Unique idempotency keys.
- Unique sequence numbers.
- Owner-scoped indexes.
- Soft deletion where recovery is required.

Do not add vector search or automatic semantic memory extraction in the first
reliable slice. Those features introduce privacy, relevance, deletion, and
debugging complexity. Start with explicit pinned memories and bounded recent
context. Add embeddings only after measuring a real retrieval problem.

### Backup policy

At minimum:

- Automated encrypted base backups.
- Continuous WAL archiving/PITR.
- A second failure domain for backups.
- Defined recovery point objective (maximum acceptable lost time).
- Defined recovery time objective (maximum acceptable outage).
- Regular restore drills into an isolated database.
- Monitoring that alerts when backup or WAL archiving fails.

A backup that has never been restored is not verified protection.

## Prompt and memory construction

The model prompt should be assembled server-side from typed, bounded records:

1. Safety and application policy.
2. Character system configuration.
3. Selected scenario.
4. Selected intensity policy.
5. Selected pinned memories.
6. Bounded recent conversation history.
7. Current user message.

Never allow arbitrary browser text to replace the safety policy or system
boundary. User-authored character customization should be represented as data
and passed through an explicit policy-aware prompt builder.

### Context limits

Use a token budget, not “last 20 messages”.

- Reserve tokens for system policy.
- Reserve tokens for the current request.
- Include pinned memories within a bounded budget.
- Include recent messages newest-first until the budget is reached.
- Truncate individual fields at validated limits.
- Record the prompt/config revision used for each generation.

If context cannot fit, the system should intentionally omit lower-priority
context and expose a diagnostic metric, not silently exceed the model limit.

## Model integration

The browser talks only to the application API. The application API talks to
Ollama over a private network.

Ollama's streaming API uses newline-delimited JSON. The server must buffer raw
transport data until complete newline-delimited records exist; it must not
assume one network chunk equals one JSON object. Official references:
[Ollama streaming](https://docs.ollama.com/api/streaming) and
[Ollama API](https://docs.ollama.com/api).

The model adapter should:

- Verify the configured model exists at startup/readiness.
- Use a pinned model identifier, not an implicit mutable default.
- Apply request timeouts and cancellation.
- Limit concurrent generations.
- Record model name and generation status, not private prompt text.
- Handle Ollama disconnects and malformed records explicitly.
- Keep model listing/pulling operator-only.

Do not make model pulling part of the end-user request path.

## Upload architecture

Follow a defense-in-depth upload flow:

1. Authenticate and authorize the upload.
2. Enforce a small request byte limit before reading the whole body.
3. Allow only approved image formats.
4. Inspect the file signature, not only the browser MIME type.
5. Decode and verify the image.
6. Enforce pixel dimensions and decompression limits.
7. Strip metadata unless it is explicitly needed.
8. Re-encode to an approved format.
9. Store under a generated non-user-controlled key.
10. Keep storage private and serve through authorized retrieval.
11. Record checksum, size, and ownership.

OWASP recommends allow-lists, size limits, authorization, generated names,
safe storage, and scanning where appropriate:
[OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

## API shape for the first contract

Keep the first contract small and explicit:

```text
GET    /api/me
GET    /api/characters
POST   /api/characters
PATCH  /api/characters/:id
DELETE /api/characters/:id

GET    /api/characters/:id/memories
POST   /api/characters/:id/memories
PATCH  /api/memories/:id
DELETE /api/memories/:id

POST   /api/portraits
DELETE /api/portraits/:id

POST   /api/conversations
GET    /api/conversations
GET    /api/conversations/:id
POST   /api/conversations/:id/messages
GET    /api/conversations/:id/messages?after=<sequence>
POST   /api/conversations/:id/generations/:generationId/retry
POST   /api/conversations/:id/archive
```

Use one consistent error envelope:

```json
{
  "error": {
    "code": "MESSAGE_GENERATION_UNAVAILABLE",
    "message": "The reply could not be completed. Your message was saved.",
    "requestId": "..."
  }
}
```

Never return raw database, filesystem, or upstream error messages to the
browser.

## Streaming contract

Use WebSocket or Server-Sent Events only for delivery of generation progress.
The database remains the source of truth.

Every stream event should contain:

- Conversation ID.
- Message or generation ID.
- Event sequence.
- Event type.
- Partial content, if applicable.
- Final committed status, when applicable.

The client must be able to reconnect and retrieve all committed messages using
the last known conversation sequence. A dropped connection must not lose a
completed response or duplicate a user message.

## Reliability and observability

### Health endpoints

Separate:

- Liveness: process is running.
- Readiness: database and required model are available.
- Dependency status: Ollama/database details for protected operator checks.

Health checks must not return success-shaped data when a required dependency is
unavailable.

### Metrics

Track counts and timings, without content:

- Request latency.
- Model generation latency.
- Generation failures/timeouts.
- Active generations.
- Database transaction failures.
- WebSocket reconnects.
- Backup age and last successful restore test.
- Upload rejection counts.
- Rate-limit events.

### Request correlation

Generate a request ID at the edge, return it in the error envelope, and include
it in protected logs. Never include conversation content merely to make an
incident easier to debug.

OWASP recommends security-relevant logging, tamper resistance, monitoring, and
excluding secrets and sensitive personal data:
[OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

## Browser and security controls

Add a deliberate security-header policy:

- Strict HTTPS transport.
- Content Security Policy designed for the actual Next.js/font/analytics
  setup.
- Frame-ancestors or equivalent clickjacking protection.
- `X-Content-Type-Options`.
- Strict referrer policy.
- Permissions policy limited to actual requirements.
- No caching of private API responses.

OWASP's secure-header and CSP guidance should be used as the checklist:
[HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)
and
[Content Security Policy Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html).

The UI must include:

- Loading state.
- Model unavailable state.
- Save pending/saved/failed state.
- Retry state.
- Reconnect state.
- Message generation state.
- Failed generation state.
- Empty states.
- Keyboard-accessible modal focus management.
- Reduced-motion behavior.

The UI must never show “saved” before a committed server response.

## Safety and policy boundary

The product contains adult-themed controls, so safety cannot be left to
character prompt wording.

Before implementation, define a policy layer that decides:

- Who may access adult features.
- What age verification means.
- Which content is allowed.
- What content is always blocked.
- How consent and boundaries are represented.
- How user reports and deletion work.
- Whether policy decisions are logged without storing conversation text.

The model prompt may communicate policy, but the application must enforce
access gates, input constraints, account status, and operational limits before
the model call.

## Build order

### Phase 0 — Freeze and define

- Do not delete the existing frontend or backend.
- Approve the canonical character, scenario, memory, and conversation model.
- Approve identity and adult-feature policy.
- Approve retention, deletion, export, backup, and recovery targets.
- Choose PostgreSQL and private object storage.

### Phase 1 — Prove the backend foundation

- Fix the syntax failure.
- Establish reproducible dependency installation.
- Add configuration validation.
- Add migrations.
- Add authenticated sessions.
- Add owner-scoped authorization.
- Add database constraints and transactions.
- Add health/readiness endpoints.
- Add startup and shutdown tests.

### Phase 2 — Prove durable chat

- Implement conversation and message tables.
- Implement idempotent user-message creation.
- Implement model-generation status records.
- Implement bounded Ollama adapter.
- Implement retry and reconnect behavior.
- Add tests for crash/retry/duplicate scenarios.

### Phase 3 — Add product resources

- Characters.
- Scenarios.
- Memories.
- Portrait assets.
- Preferences.
- Revision/conflict handling.

### Phase 4 — Connect the frontend

- Replace local canned replies with the API client.
- Load server-owned characters and memories.
- Add save states and failure states.
- Add streaming/reconnect handling.
- Remove false-success local save behavior.

### Phase 5 — Recovery and hardening

- Automated encrypted backups.
- PITR.
- Restore drill.
- Rate limits and generation budgets.
- Security headers.
- Upload validation.
- Owner-only maintenance boundary.
- Dependency and asset cleanup.
- Production runbook.

## Minimum acceptance tests before calling it reliable

The system should not be considered ready until these are automated:

1. A request without a valid session cannot access another user's data.
2. A user message is still present after the model process is killed.
3. Retrying the same idempotency key does not duplicate the message.
4. A dropped stream can reconnect and recover committed messages.
5. A failed model generation is visible as failed, not successful.
6. A database transaction failure does not display a save confirmation.
7. A conversation can be restored from backup into an isolated environment.
8. A portrait that violates type, size, or dimension rules is rejected.
9. Ollama absence makes readiness fail clearly.
10. The frontend build runs typecheck, lint, and tests in CI.
11. No private message or portrait content appears in logs or analytics.
12. Deletion behavior is tested and matches the retention policy.

## Recommended immediate next step

Do not start by wiring the current chat modal to `/api/chat`.

Start with a short architecture decision record covering:

- Confirm single-owner scope for this deployment.
- PostgreSQL deployment.
- Canonical character model.
- Memory ownership.
- Age/safety policy.
- Retention and deletion.
- Backup targets.
- REST plus streaming contract.

Once those are approved, implement one complete vertical slice:

```text
sign in
  -> select one character
  -> create one conversation
  -> save one user message transactionally
  -> generate one model response
  -> persist the response
  -> reload the page
  -> see the same conversation
```

That slice should be tested under normal success, model failure, database
failure, browser refresh, duplicate retry, and stream disconnect before adding
the full salon, custom-muse editor, uploads, and automatic memory features.
