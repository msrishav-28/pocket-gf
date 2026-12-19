# Pocket GF Integration Findings

## Scope and evidence standard

This report compares the existing backend with the newer frontend drop in this
repository. It is based on executable source, manifests, configuration, assets,
and build/install checks. Repository markdown was not used as the source of
truth.

No application code, data, dependencies, or Git history was deleted or
permanently altered. The only change in this review is this report.

## Executive conclusion

The two systems were built independently and are not currently integrated.

- The frontend is a static, client-only experience. It keeps characters,
  scenarios, memories, chat messages, intensity, and uploaded portraits in
  React state. It has no `fetch`, API client, WebSocket client, authentication,
  persistence, or backend base URL.
- The backend is an Express/Ollama/SQLite API with REST and WebSocket routes,
  but it has no authentication or authorization and trusts caller-supplied
  `userId` values.
- The backend currently cannot be imported or started because
  `backend/src/ollama_client.js` contains `yield` inside a normal `async`
  method.
- The documented/automated backend install path cannot run because
  `backend/package-lock.json` is absent while CI and the Dockerfile use
  `npm ci`.
- The frontend production build completes, but `next.config.mjs` disables
  TypeScript build errors, so that result is not a full type-safety sign-off.

This means the next step is a product and contract decision, not a wiring
exercise. The team must decide which concepts survive: the eight hard-coded
frontend muses versus backend personality presets, browser-only memories versus
SQLite conversations, the frontend's five intensity tiers versus backend
content-intensity guidelines, and REST versus WebSocket chat.

## Project map

### Frontend

- Entry point: [app/page.tsx](app/page.tsx)
- Page shell and metadata: [app/layout.tsx](app/layout.tsx)
- Visual system and global styles: [app/globals.css](app/globals.css)
- Character and scenario data: [lib/characters-data.ts](lib/characters-data.ts)
- Chat modal: [components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx)
- Scenario, traits, portrait upload, and intensity controls:
  [components/scenario-setup-atelier.tsx](components/scenario-setup-atelier.tsx)
- Memory editor: [components/memory-vault-section.tsx](components/memory-vault-section.tsx)
- WebGL and audio atmosphere:
  [components/blush-shader-canvas.tsx](components/blush-shader-canvas.tsx) and
  [lib/sound-engine.ts](lib/sound-engine.ts)
- Static image assets: [public/images/](public/images/)

The UI presents eight adult character records, five roleplay tiers, scenario
presets, editable traits, memories, a custom-muse form, portrait uploads, and a
chat-like modal. None of those operations leave the browser.

### Backend

- HTTP/WebSocket server and all routes: [backend/src/main.js](backend/src/main.js)
- Ollama client: [backend/src/ollama_client.js](backend/src/ollama_client.js)
- In-memory and SQLite conversation storage:
  [backend/src/memory_manager.js](backend/src/memory_manager.js)
- Backend personality/intensity prompt helpers:
  [backend/src/personality.js](backend/src/personality.js)
- Runtime packaging: [backend/package.json](backend/package.json) and
  [backend/Dockerfile](backend/Dockerfile)
- Local service composition: [docker-compose.yml](docker-compose.yml)

The backend exposes health, model listing, conversation CRUD/archive, REST chat,
WebSocket streaming chat, and user-preference routes. It has no user/session
identity mechanism.

## Integration contract inventory

| Frontend capability | Current implementation | Backend equivalent | Status |
|---|---|---|---|
| Select a muse | React state using `CharacterMuse` | No character/muse resource | Must be designed |
| Create/edit muse | React state; custom image is a data URL | No character route or table | Must be designed |
| Scenario title/setting/user role | React state | No scenario fields or route | Must be designed |
| Intensity 1–5 | `INTENSITY_TIERS`; controls local reply text | `content_intensity` exists only in preferences and prompt helper | Semantics not connected |
| Chat | Canned `generateContextualRoleplayReply` after 650 ms | Ollama-backed REST/WebSocket chat | Completely disconnected |
| Opening message | Hard-coded per frontend muse | Backend creates an empty conversation | Different product behavior |
| Memories | Character-local React array | Only conversation messages are stored; no memory table/API | Completely disconnected |
| Save configuration | Shows a temporary “saved” notice only | No scenario configuration endpoint | False success |
| Portrait upload | Reads any image into browser memory | No upload route/storage/size policy | Local preview only |
| User identity | No identity at all | Caller supplies arbitrary `userId` | Unsafe and unusable for real accounts |
| Conversation list/history | Not exposed in UI | REST endpoints exist | Backend surface has no frontend caller |
| Streaming | Not used | WebSocket route exists | Backend surface has no frontend caller |
| Sound/WebGL | Browser-only enhancement | No backend dependency | Independent and retainable |

## Findings

### Critical

#### F-01 — Backend module parse failure

`backend/src/ollama_client.js:128-143` defines `async pullModel(model)` but
uses `yield`. Only an async generator (`async *`) may yield. `node --check`
fails with `SyntaxError: Unexpected strict mode reserved word`, so importing
the Ollama client prevents the server from starting.

**Decision:** Fix before any integration work. Add a syntax/startup regression
check.

#### F-02 — No frontend/backend integration

The frontend chat calls
`generateContextualRoleplayReply` locally at
[components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx:105)
and never calls `/api/chat`, `/ws/chat`, or any other backend route. The
backend's Ollama model, SQLite persistence, preferences, and streaming behavior
are therefore unreachable from the new UI.

**User impact:** Users see simulated replies, not model replies; closing or
refreshing loses the conversation.

#### F-03 — All frontend product data is volatile

The page initializes characters, intensity, scenario fields, sound mode, and
modal state with `useState` in
[app/page.tsx](app/page.tsx:21). Messages are initialized/reset in the modal
with `useState` and `useEffect` at
[components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx:61).
Memories and character edits are only passed through React callbacks.
There is no browser persistence or server persistence.

**User impact:** A reload, new tab, crash, or deployment loses custom muses,
memories, portraits, and conversations.

### High

#### F-04 — Every backend resource is unauthenticated and caller-controlled

The backend enables unrestricted CORS at
[backend/src/main.js](backend/src/main.js:28), accepts arbitrary `userId`
values in conversation creation and chat, and has no authentication middleware.
Conversation reads, deletion, archiving, and user-preference routes only use
URL/body identifiers:

- [backend/src/main.js](backend/src/main.js:113)
- [backend/src/main.js](backend/src/main.js:147)
- [backend/src/main.js](backend/src/main.js:178)
- [backend/src/main.js](backend/src/main.js:194)
- [backend/src/main.js](backend/src/main.js:211)
- [backend/src/main.js](backend/src/main.js:401)
- [backend/src/main.js](backend/src/main.js:417)

The chat path also loads an existing conversation by ID without checking that
the supplied user owns it at
[backend/src/main.js](backend/src/main.js:245).

**Risk:** Anyone who can reach the API can enumerate/use supplied IDs, read or
delete another user's conversation, change another user's preferences, or
charge the Ollama service with arbitrary requests.

#### F-05 — Backend request validation is insufficient

The chat and conversation routes only check truthiness of a few values. There
are no schema checks for string types, lengths, allowed roles, personality
values, intensity range, title size, message size, IDs, or preference fields.
The global JSON limit is 10 MB at
[backend/src/main.js](backend/src/main.js:29), which is not a business-level
message limit.

The preferences writer stores arbitrary values and uses `||`, so values such as
zero are silently replaced by defaults at
[backend/src/memory_manager.js](backend/src/memory_manager.js:222).

**Risk:** malformed data, oversized model prompts, prompt abuse, resource
exhaustion, and inconsistent stored preferences.

#### F-06 — Age verification is stored but never enforced

SQLite has `age_verified` at
[backend/src/memory_manager.js](backend/src/memory_manager.js:117), and the
frontend labels custom-muse age as “21+”, but no route requires verification
before creating a conversation, chatting, or using higher intensity. The
frontend input also does not validate the entered number beyond HTML hints.

**Decision:** Define the legal/product gate and enforcement point before
connecting the adult-content UI.

#### F-07 — Persistence duplicates every message on each save

`saveConversation` re-inserts the full in-memory message list on every chat
using a new random message ID for every row at
[backend/src/memory_manager.js](backend/src/memory_manager.js:135).
Loading then returns all duplicates at
[backend/src/memory_manager.js](backend/src/memory_manager.js:174).
There is no transaction around conversation and message writes.

**Impact:** history grows incorrectly, prompts can contain repeated messages,
and a failed halfway write can leave inconsistent data.

#### F-08 — Conversation ownership is lost when loading from SQLite

When a conversation is already in the database, the chat route constructs
memory from `loaded.user_id` but never compares it with the request's `userId`
at [backend/src/main.js](backend/src/main.js:249). This is both an authorization
failure and a data-integrity failure.

#### F-09 — Backend database path is not configurable

`main.js` hard-codes `./data/conversations.db` at
[backend/src/main.js](backend/src/main.js:34), ignoring the documented
`DATABASE_PATH` environment variable. The path is relative to the process
working directory, not the backend module or a managed data directory.
`ConversationDatabase` opens it immediately at
[backend/src/memory_manager.js](backend/src/memory_manager.js:87) without
creating its parent directory.

**Impact:** deployments from another working directory can fail or write data
to an unexpected location.

#### F-10 — Clean install and Docker/CI install are broken

The backend has no `package-lock.json`, but both
[backend/Dockerfile](backend/Dockerfile:6) and
[.github/workflows/ci.yml](.github/workflows/ci.yml:27) run `npm ci`.
The verified command `npm ci` fails because npm requires a lockfile.
The frontend uses pnpm and a separate root lockfile, so there is no unified
backend reproducibility story.

#### F-11 — Health check reports success while Ollama is unavailable

`/health` returns HTTP 200 with `"status":"ok"` even when Ollama is reported as
`"disconnected"` at [backend/src/main.js](backend/src/main.js:49).
The Docker healthcheck calls `/health`, so the backend container can be marked
healthy while chat is guaranteed to fail. `/api/health` has different behavior
and returns 503, creating two conflicting health contracts.

#### F-12 — WebSocket streaming parser is not robust

Even after the syntax failure is fixed, `streamChat` parses each transport
chunk as one JSON document at
[backend/src/ollama_client.js](backend/src/ollama_client.js:90).
Transport chunks can contain partial or multiple newline-delimited records.
The code logs and drops parse failures instead of buffering complete lines.
`pullModel` repeats the same issue.

#### F-13 — Error responses leak internal details

Several routes return `error.message` directly, including chat and health
responses, and the WebSocket sends `error.message`. This exposes upstream,
filesystem, database, and implementation details to clients. The generic error
handler only hides details outside development at
[backend/src/main.js](backend/src/main.js:441); route-level handlers bypass
that policy.

#### F-14 — In-memory conversation cache is unbounded and process-local

The module-level `Map` at [backend/src/main.js](backend/src/main.js:37) stores
every active conversation forever. It has no eviction, maximum size, TTL, or
shutdown flush. Multiple backend instances do not share it, and simultaneous
REST/WebSocket messages can mutate one conversation concurrently.

**Impact:** memory growth, inconsistent context across replicas, and race
conditions under concurrent sends.

### Medium

#### F-15 — Frontend intensity and personality do not reach the model

The frontend has five detailed tiers in
[lib/characters-data.ts](lib/characters-data.ts:46), but the generated local
reply only chooses a canned branch. The backend chat request accepts only
`conversationId`, `userId`, `message`, and `personality`; it does not receive
scenario, role, traits, memories, or frontend intensity. Backend prompt
intensity defaults to 3 when conversations are created and is not read from
preferences in the chat path.

#### F-16 — Backend personality and frontend archetype models are incompatible

Backend personalities are `girlfriend`, `companion`, `mentor`, `playful`, and
`romantic` in [backend/src/personality.js](backend/src/personality.js).
Frontend archetypes are `traditional`, `shy`, `outgoing`, `sexy`, `seductive`,
`playful`, `horny`, and `edgy` in
[lib/characters-data.ts](lib/characters-data.ts:1). There is no mapping, stored
character record, or custom prompt contract. Frontend traits are not consumed by
the backend.

#### F-17 — Frontend “Save configuration” is a false success

The button only sets a temporary notice and clears it after 2.6 seconds at
[components/scenario-setup-atelier.tsx](components/scenario-setup-atelier.tsx:740).
It does not save to the backend, browser storage, or even a durable client
store.

#### F-18 — Portrait uploads have no validation, limits, or storage strategy

The frontend accepts any browser-recognized image and converts it to a data URL
at [components/scenario-setup-atelier.tsx](components/scenario-setup-atelier.tsx:91).
There is no byte limit, pixel/dimension limit, decode verification, sanitizing
policy, persistence, or server upload. Large images can inflate React state and
future request payloads.

#### F-19 — SQLite schema/runtime behavior is incomplete

- Foreign keys are declared but SQLite foreign-key enforcement is not enabled.
- There are no migrations or schema versioning; startup mutates schema.
- `deleteConversation` and `archiveConversation` do not report whether a row
  existed.
- `INSERT OR REPLACE` can replace the conversation row and reset omitted
  fields, including archive state.
- Message IDs are generated from `Date.now()` plus `Math.random()` rather than
  stable message identity.
- The configured `maxContextLength` is unused; trimming is a fixed last-20
  message count at [backend/src/memory_manager.js](backend/src/memory_manager.js:57),
  not a token/context calculation.

#### F-20 — Backend dependencies and services are misleading or unused

`redis` is listed in [backend/package.json](backend/package.json) and supplied
by [docker-compose.yml](docker-compose.yml), but no backend source imports or
uses Redis. `sqlite3` is also listed while `better-sqlite3` is used. This
creates operational cost and an unclear source of truth.

#### F-21 — No backend tests, frontend tests, or integration tests exist

The repository contains no test files. The backend declares Jest scripts but
has no tests, and the frontend has no test script. There is no test proving
startup, route authorization, WebSocket framing, persistence round trips,
frontend API compatibility, or data-loss behavior.

#### F-22 — Frontend build suppresses type failures

[next.config.mjs](next.config.mjs:4) sets `typescript.ignoreBuildErrors` to
`true`. The verified `pnpm build` succeeds but explicitly reports “Skipping
validation of types”; therefore it is only a compilation/prerender result,
not a type-checked production result.

#### F-23 — Modal interaction is incomplete for keyboard and assistive use

The correspondence modal has a dialog role and label at
[components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx:138),
but does not implement Escape-to-close, focus trapping, initial focus, focus
restoration, or background inertness. The underlying page remains available
behind the modal in the DOM.

#### F-24 — Response timing and stale state can produce incorrect chat replies

Every local reply is scheduled with `setTimeout` at
[components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx:104).
There is no cancellation on close, character change, or unmount, and multiple
messages can be sent while a prior reply is pending. A delayed reply can be
added after the user has changed context or reopened the modal.

### Low / cleanup

#### F-25 — Dead or unfinished frontend signals

`savedNotice` exists only to display a temporary fake save confirmation.
`components/ui/button.tsx` is a generated button abstraction that is not used
by the page. The frontend package contains shadcn/Base UI dependencies without
this page using the shared button. These are not safe to delete until external
callers and the intended design system are decided.

#### F-26 — Asset and delivery weight is high

The ten PNG assets under [public/images/](public/images/) are approximately
1.5–1.8 MB each. They are loaded as full-size `<img>` elements with no
responsive image pipeline, dimensions, lazy-loading strategy, or format
negotiation. This will materially affect first load and mobile data usage.

#### F-27 — Environment and deployment contracts diverge

`backend/.env.example` defines `DATABASE_PATH`, `REDIS_URL`, and `LOG_LEVEL`,
but the server only reads the Ollama URL, model, port, and environment.
`docker-compose.yml` supplies Redis even though it is unused and mounts
`./backend/data` without establishing a checked-in schema/migration lifecycle.

#### F-28 — API surface is broader than the UI needs and includes privileged operations

`/api/models` exposes model inventory, and the client class includes model
pulling support, but there is no auth or operator boundary. Before exposing any
frontend contract, model management should be separated from end-user chat or
removed from the public service.

#### F-29 — Docker publishes internal services without access controls

`docker-compose.yml` publishes Ollama on port 11434 and Redis on port 6379 in
addition to the backend on port 8000. Redis has no password or network
restriction, and Ollama is an expensive model-execution service. A host or
network peer that can reach those ports can inspect/use the services directly.

**Decision:** Bind internal services to the Docker network only, and expose
only the intentionally public edge service.

#### F-30 — Docker uses a mutable Ollama image and does not provision the model

The compose file uses `ollama/ollama:latest`. The healthcheck only checks
`/api/tags`; it does not pull or verify `dolphin-mixtral`. The separate
[`scripts/download_models.sh`](scripts/download_models.sh) requires a host
Ollama installation and is not run by Compose. A clean deployment can report
the service healthy while the configured model is absent.

#### F-31 — Backend “health” and model failures are converted into success-shaped data

`OllamaClient.listModels()` returns an empty array after logging an error, and
`isHealthy()` returns `false` after logging an error at
[backend/src/ollama_client.js](backend/src/ollama_client.js:17). The `/api/models`
route then returns HTTP 200 with an empty list. This prevents clients and
monitoring from distinguishing “no models exist” from “Ollama is unreachable”.

#### F-32 — Broad silent catches hide browser failures

The sound engine catches and ignores audio creation, resume, oscillator,
cleanup, and playback failures at
[lib/sound-engine.ts](lib/sound-engine.ts:21) and throughout its playback
methods. The WebGL component returns silently on context, shader compilation,
and program-link failures at
[components/blush-shader-canvas.tsx](components/blush-shader-canvas.tsx:119).
Atmosphere is optional, but these paths provide no diagnosable signal and can
leave controls claiming a feature is active when it is not.

#### F-33 — No rate limiting, request timeout policy, or concurrency budget

The backend has no rate limiter, per-user quota, maximum concurrent Ollama
requests, or queue. Ollama requests use a two-minute Axios timeout in
[backend/src/ollama_client.js](backend/src/ollama_client.js:6), while the
Express routes allow unlimited callers and 10 MB bodies. This is especially
important because the service is an expensive local model runner and the API
currently has no identity boundary.

#### F-34 — No content-safety enforcement exists at the application boundary

The backend's content-intensity strings are prompt instructions, not a policy
enforcement layer. Level 5 explicitly says there are “no content filters”, and
the frontend locally generates replies without any moderation, age gate, or
policy check. A prompt can be overridden by user content, model behavior, or a
future model change. Safety requirements must be defined before the UI is
connected to a real model.

#### F-35 — Server startup is coupled to module import

`backend/src/main.js` calls `app.listen` at module load time and exports the
already-started app at [backend/src/main.js](backend/src/main.js:459). This
makes isolated route tests, health probes, and graceful startup/error handling
harder, and causes importing the module to open the database and bind a port.
The startup path also has no explicit handling for database-open or port-bind
errors.

#### F-36 — Backend route behavior is inconsistent and silently defaults invalid values

`loadPersonality()` falls back to `girlfriend` for an unknown personality, but
the create-conversation response returns the original invalid value. The
conversation route does not accept or use `customPrompt`, content intensity, or
age verification even though the storage and helper layers define those
concepts. This creates a contract where the response can claim one personality
while the model receives another.

#### F-37 — Frontend local chat has no failure, cancellation, or send backpressure state

The modal keeps `isTyping` as display-only state. The composer remains usable
while a response is pending, and each send schedules another timer. There is no
cancel-on-close/unmount, retry state, error state, or response correlation.
This can interleave replies and add a delayed reply to a reopened conversation.

#### F-38 — Frontend character edits can reset the visible conversation

The modal reinitializes its message list whenever `character` changes at
[components/correspondence-chamber-modal.tsx](components/correspondence-chamber-modal.tsx:67).
The parent passes the entire active character object, and trait, portrait, and
memory edits create a new object. Editing the active muse while the chamber is
open can therefore replace the current visible transcript with the opening
letter.

#### F-39 — Custom muse input constraints are presentation-only

The custom age field advertises `min={21}` and `max={65}`, but
`handleCompleteNewMuse` accepts the state without range validation and stores
`Number(draftAge) || 25` at
[components/scenario-setup-atelier.tsx](components/scenario-setup-atelier.tsx:149).
Names, epithets, quotes, traits, scenario text, and memory text have no length
limits. The same issue will matter more once these fields become API inputs.

#### F-40 — Uploaded data URLs can create oversized React state and future payloads

Portraits are held as base64 data URLs inside `CharacterMuse`. There is no
client-side byte cap, image decode check, dimension cap, compression, or object
URL cleanup. The current 10 MB backend body limit is not a suitable upload
contract, and sending the full character object later could multiply the
payload.

#### F-41 — No user-visible error or persistence status exists

The frontend has no loading, offline, API error, retry, unsaved-change,
conflict, or persistence-failure surface. The only “saved” feedback is the
temporary local notice described in F-17. Once API calls are added, failures
must not leave the UI displaying a successful-looking state.

#### F-42 — Frontend package has no validation/test/lint workflow

The root package defines only `dev`, `build`, and `start`. There is no lint,
test, or typecheck script. The direct `pnpm exec tsc --noEmit` check passed in
this review, but it is not enforced by the package or CI. The CI workflow
only installs and tests the backend; it does not build, typecheck, or test the
new frontend.

#### F-43 — CI depends on unavailable or placeholder external configuration

The SonarCloud job uses `your-org` as the organization and assumes
`SONAR_TOKEN` is configured. The backend test job relies on the missing npm
lockfile, and the workflow has no frontend job. The pipeline therefore cannot
serve as a reliable gate for the current combined project.

#### F-44 — Security response headers are incomplete for a model-backed web app

The frontend adds `nosniff`, referrer policy, HSTS, and a permissions policy,
but no Content Security Policy, frame-ancestor/clickjacking protection, or
explicit cache policy for private future conversation data. HSTS is also
present without an environment-specific HTTPS deployment contract. These
headers need to be designed with the eventual API/auth architecture rather
than copied into the integration blindly.

#### F-45 — Large visual assets have no fallback or loading strategy

The page uses direct `<img>` tags for roughly 1.5–1.8 MB PNGs and has no
loading/error fallback. A missing or slow portrait produces a broken visual
surface while the rest of the interaction remains enabled. This matters for
custom uploads and any eventual remote asset storage.

#### F-46 — Runtime dependencies contain duplicate or unused implementation paths

The backend declares both `sqlite3` and `better-sqlite3`, and both `body-parser`
and Express's built-in body parsing are present. Redis is declared and
provisioned but not imported. The frontend includes generated UI/dependency
surfaces that the page does not use. These are candidates for pruning only
after a repository-wide reference check and an explicit dependency decision.

## Verified checks

| Check | Result |
|---|---|
| `node --check backend/src/main.js` | Passed |
| `node --check backend/src/ollama_client.js` | Failed: `yield` in non-generator `async pullModel` |
| `npm ci` in `backend` | Failed: no `package-lock.json` |
| `pnpm install --frozen-lockfile` | Passed |
| `pnpm exec tsc --noEmit` | Passed |
| `pnpm build` | Passed compilation/prerender; type validation explicitly skipped |
| Repository test-file search | No test files found |

## Decisions required before creating the frontend contract

1. **Identity:** anonymous local use, or real accounts with server-owned identity?
2. **Character model:** keep the eight frontend muses, keep backend personalities,
   or introduce a mapped character resource with explicit fields?
3. **Memory model:** are memories first-class records separate from chat
   messages, and are they per user, per character, or per conversation?
4. **Chat transport:** REST response, WebSocket streaming, or both?
5. **Safety gate:** what adult-content and age-verification rules apply, and
   where are they enforced?
6. **Persistence:** which scenario, trait, portrait, and intensity edits are
   saved, and what is the size/retention policy?
7. **Backend runtime:** SQLite for one instance or a server database for
   multiple instances; Redis only if there is a concrete cache/queue use?
8. **Operational boundary:** should model listing/pulling be private operator
   functionality rather than a user-facing API?
9. **Deployment boundary:** which ports are public, where does the model run,
   and is one backend instance enough for the expected load?
10. **Failure behavior:** what should a user see when the model, database,
    network, upload, or browser capabilities fail?

These decisions should precede pruning. Deleting either side before answering
them would risk removing the only implementation of a behavior the final
frontend contract still needs.
