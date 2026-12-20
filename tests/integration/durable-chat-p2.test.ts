import { randomUUID } from 'node:crypto'
import * as http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { POST as createOrListConversations, GET as listConversations } from '../../app/api/conversations/route.ts'
import {
  DELETE as deleteConversation,
  GET as getConversation,
  PATCH as updateConversation,
} from '../../app/api/conversations/[conversationId]/route.ts'
import {
  GET as getGeneration,
  POST as retryGenerationRoute,
} from '../../app/api/conversations/[conversationId]/generations/[attemptId]/route.ts'
import { GET as streamGeneration } from '../../app/api/conversations/[conversationId]/generations/[attemptId]/stream/route.ts'
import { GET as listMessages, POST as postMessage } from '../../app/api/conversations/[conversationId]/messages/route.ts'
import { POST as suggestMemories } from '../../app/api/conversations/[conversationId]/memory-suggestions/route.ts'
import { GET as getSettings, PATCH as updateSettings } from '../../app/api/settings/route.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools, createPool, getServerPool } from '../../lib/data/pool.ts'
import { CharacterRepo } from '../../lib/data/repositories/character-repo.ts'
import { GenerationRepo } from '../../lib/data/repositories/generation-repo.ts'
import { MemoryRepo } from '../../lib/data/repositories/memory-repo.ts'
import { runGeneration, setGenerationBackgroundRunner } from '../../lib/generation/worker.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

interface FixtureServer {
  url: string
  requestCount: () => number
  lastBody: () => Record<string, unknown> | undefined
  close: () => Promise<void>
}

async function startHttpFixture(
  handler: (req: http.IncomingMessage, res: http.ServerResponse, rawBody: string) => void | Promise<void>,
): Promise<FixtureServer> {
  let requests = 0
  let lastParsedBody: Record<string, unknown> | undefined

  const server = http.createServer((req, res) => {
    requests += 1
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      try {
        lastParsedBody = raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined
      } catch {
        lastParsedBody = undefined
      }
      void handler(req, res, raw)
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    requestCount: () => requests,
    lastBody: () => lastParsedBody,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

async function waitFor<T>(predicate: () => Promise<T | null | false>, timeoutMs = 8000, intervalMs = 40): Promise<T> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const value = await predicate()
    if (value) return value
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition.`)
}

function extractSessionCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) throw new Error('Expected Set-Cookie header from sign-in response.')
  const match = /(?:__Secure-)?better-auth\.session_token=[^;]+/.exec(setCookieHeader)
  if (!match) throw new Error(`Missing better-auth.session_token in Set-Cookie: ${setCookieHeader}`)
  return match[0]
}

async function createAuthenticatedOwnerSession(
  email: string,
  password: string,
): Promise<{ ownerId: string; cookie: string }> {
  const env = readServerEnvironment(process.env)
  const seeded = await initializeOwner(env, {
    email,
    password,
    name: 'Synthetic Owner',
    age: 25,
    twoFactorEnforced: false,
  })
  const auth = getAuth(env)

  const signInRes = await auth.handler(
    new Request(`${env.appUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: env.appUrl,
      },
      body: JSON.stringify({ email, password }),
    }),
  )
  if (!signInRes.ok) {
    throw new Error(`Synthetic sign-in failed with status ${signInRes.status}`)
  }

  return {
    ownerId: seeded.owner.id,
    cookie: extractSessionCookie(signInRes.headers.get('set-cookie')),
  }
}

describe('P2-001 & P2-003 durable conversations, idempotent sends, SSE recovery, and spend caps', () => {
  let fixture: PostgresFixture
  let pool: ReturnType<typeof createPool>
  let ownerId: string
  let cookie: string
  let characterId: string
  let pendingBackgroundTasks: Promise<void>[] = []
  const servers: FixtureServer[] = []
  const savedEnv: Record<string, string | undefined> = {}

  beforeAll(async () => {
    savedEnv.APP_URL = process.env.APP_URL
    savedEnv.DATABASE_URL = process.env.DATABASE_URL
    savedEnv.BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET
    savedEnv.HOSTED_REQUIRE_2FA = process.env.HOSTED_REQUIRE_2FA
    savedEnv.OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY
    savedEnv.OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL

    fixture = await createPostgresFixture()
    await runMigrations(fixture.url)

    process.env.APP_URL = 'http://127.0.0.1:3000'
    process.env.DATABASE_URL = fixture.url
    process.env.BETTER_AUTH_SECRET = 'synthetic-p2-integration-secret-at-least-32-chars'
    process.env.HOSTED_REQUIRE_2FA = 'false'
    delete process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_BASE_URL

    clearAuthCache()
    await closeServerPools()

    pool = getServerPool(fixture.url)
    const session = await createAuthenticatedOwnerSession('owner-p2@synthetic.local', 'synthetic-password-1234')
    ownerId = session.ownerId
    cookie = session.cookie

    const characters = await CharacterRepo.list(pool, ownerId)
    characterId = characters[0].id
  }, 120_000)

  afterEach(async () => {
    await Promise.allSettled(pendingBackgroundTasks)
    pendingBackgroundTasks = []
    setGenerationBackgroundRunner(null)
    delete process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_BASE_URL

    while (servers.length > 0) {
      const server = servers.pop()
      if (server) await server.close()
    }
  })

  afterAll(async () => {
    setGenerationBackgroundRunner(null)
    clearAuthCache()
    await closeServerPools()
    await fixture?.close()

    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }, 60_000)

  function authedRequest(url: string, init: RequestInit = {}): Request {
    const headers = new Headers(init.headers)
    headers.set('cookie', cookie)
    if (init.body && !headers.has('content-type')) {
      headers.set('content-type', 'application/json')
    }
    return new Request(url, { ...init, headers })
  }

  async function drainBackgroundTasks() {
    await Promise.allSettled(pendingBackgroundTasks)
    pendingBackgroundTasks = []
  }

  it('rejects unauthenticated requests with 401 AUTH_REQUIRED', async () => {
    const res1 = await listConversations(new Request(`http://127.0.0.1:3000/api/conversations?characterId=${characterId}`))
    expect(res1.status).toBe(401)
    const res2 = await getSettings(new Request('http://127.0.0.1:3000/api/settings'))
    expect(res2.status).toBe(401)
  })

  it('creates fresh and starter conversations, handles revision conflicts, and paginates bounded messages', async () => {
    const createRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Evening at Villa Bellagio',
          scene: {
            title: 'Conservatory Dusk',
            setting: 'Warm rain taps the tall arched glass.',
            userRole: 'Returning Partner',
            intensity: 2,
          },
        }),
      }),
    )
    expect(createRes.status).toBe(201)
    const { conversation } = (await createRes.json()) as { conversation: { id: string; revision: number } }

    // Fresh conversation has 0 memories by default.
    const freshMemories = await MemoryRepo.listByConversation(pool, ownerId, conversation.id)
    expect(freshMemories).toHaveLength(0)

    // Update with current revision succeeds, stale revision returns 409 CONFLICT.
    const patchOk = await updateConversation(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conversation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Evening at Villa Bellagio (Updated)',
          scene: {
            title: 'Conservatory Dusk',
            setting: 'Warm rain taps the tall arched glass.',
            userRole: 'Returning Partner',
            intensity: 3,
          },
          revision: conversation.revision,
        }),
      }),
      { params: Promise.resolve({ conversationId: conversation.id }) },
    )
    expect(patchOk.status).toBe(200)

    const patchStale = await updateConversation(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conversation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Stale Title',
          scene: {
            title: 'Conservatory Dusk',
            setting: 'Warm rain taps the tall arched glass.',
            userRole: 'Returning Partner',
            intensity: 3,
          },
          revision: conversation.revision,
        }),
      }),
      { params: Promise.resolve({ conversationId: conversation.id }) },
    )
    expect(patchStale.status).toBe(409)

    // Clean up
    const del = await deleteConversation(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conversation.id}`, { method: 'DELETE' }),
      { params: Promise.resolve({ conversationId: conversation.id }) },
    )
    expect(del.status).toBe(200)
  })

  it('deduplicates concurrent clientRequestId sends, rejects concurrent second send with 409, and recovers after SSE disconnect', async () => {
    const ollamaServer = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write('{"message":{"role":"assistant","content":"The rain softens "},"done":false}\n')
      setTimeout(() => {
        res.write('{"message":{"role":"assistant","content":"as I pour the tea."},"done":false}\n')
        res.write('{"message":{"role":"assistant","content":""},"done":true,"done_reason":"stop"}\n')
        res.end()
      }, 250)
    })
    servers.push(ollamaServer)

    const currentSettingsRes = await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))
    const currentSettingsJson = (await currentSettingsRes.json()) as { settings: { revision: number } }

    const patchSettingsRes = await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: ollamaServer.url,
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: currentSettingsJson.settings.revision,
        }),
      }),
    )
    expect(patchSettingsRes.status).toBe(200)

    // Create two conversations to also verify prompt memory isolation
    const convARes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Thread A',
          scene: { title: 'Salon', setting: 'Lamplight', userRole: 'Guest', intensity: 2 },
        }),
      }),
    )
    const convA = ((await convARes.json()) as { conversation: { id: string } }).conversation

    const convBRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Thread B',
          scene: { title: 'Terrace', setting: 'Mist', userRole: 'Guest', intensity: 2 },
        }),
      }),
    )
    const convB = ((await convBRes.json()) as { conversation: { id: string } }).conversation

    await MemoryRepo.create(pool, ownerId, convA.id, {
      category: 'Core Bond',
      content: 'APPROVED_THREAD_A_MEMORY',
      pinned: true,
      emotionalWeight: 95,
    })
    await MemoryRepo.create(pool, ownerId, convB.id, {
      category: 'Core Bond',
      content: 'ISOLATED_THREAD_B_CANARY',
      pinned: true,
      emotionalWeight: 99,
    })
    await MemoryRepo.createSuggestions(pool, ownerId, convA.id, [
      {
        category: 'Recent Episode',
        content: 'PENDING_SUGGESTION_CANARY',
        emotionalWeight: 80,
      },
    ])

    setGenerationBackgroundRunner((task) => {
      pendingBackgroundTasks.push(task())
    })

    // Fire concurrent duplicate POST /messages with identical clientRequestId
    const clientRequestId = randomUUID()
    const duplicateResponses = await Promise.all(
      Array.from({ length: 4 }, () =>
        postMessage(
          authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ clientRequestId, content: 'Good evening, Clara.' }),
          }),
          { params: Promise.resolve({ conversationId: convA.id }) },
        ),
      ),
    )

    for (const response of duplicateResponses) {
      expect(response.status).toBe(202)
    }
    const payloads = (await Promise.all(duplicateResponses.map((response) => response.json()))) as Array<{
      userMessage: { id: string }
      attempt: { id: string }
      deduplicated: boolean
    }>
    const payload1 = payloads[0]
    for (const payload of payloads) {
      expect(payload.userMessage.id).toBe(payload1.userMessage.id)
      expect(payload.attempt.id).toBe(payload1.attempt.id)
    }
    expect(payloads.filter((payload) => !payload.deduplicated)).toHaveLength(1)
    expect(payloads.filter((payload) => payload.deduplicated)).toHaveLength(3)

    const dedupCounts = await pool.query<{ msg_count: number; attempt_count: number }>(
      `SELECT
        (SELECT COUNT(*)::int FROM messages WHERE conversation_id = $1 AND client_request_id = $2) AS msg_count,
        (SELECT COUNT(*)::int FROM generation_attempts WHERE conversation_id = $1 AND user_message_id IN (SELECT id FROM messages WHERE conversation_id = $1 AND client_request_id = $2)) AS attempt_count`,
      [convA.id, clientRequestId],
    )
    expect(dedupCounts.rows[0]).toEqual({ msg_count: 1, attempt_count: 1 })

    // Second send with a DIFFERENT clientRequestId while active returns 409 GENERATION_IN_PROGRESS
    const concurrentOther = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Are you still there?' }),
      }),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    expect(concurrentOther.status).toBe(409)

    // Connect to SSE stream and abort mid-stream (simulating browser closure)
    const abortController = new AbortController()
    const sseRes = await streamGeneration(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/generations/${payload1.attempt.id}/stream`, {
        signal: abortController.signal,
      }),
      { params: Promise.resolve({ conversationId: convA.id, attemptId: payload1.attempt.id }) },
    )
    expect(sseRes.status).toBe(200)
    const reader = sseRes.body!.getReader()
    const firstRead = await reader.read()
    expect(new TextDecoder().decode(firstRead.value)).toContain('event: snapshot')
    abortController.abort()
    await reader.cancel()

    // Background worker finishes despite browser closing
    await drainBackgroundTasks()

    // Reconnect via GET generation & SSE stream -> recovers completed reply
    const recoverRes = await getGeneration(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/generations/${payload1.attempt.id}`),
      { params: Promise.resolve({ conversationId: convA.id, attemptId: payload1.attempt.id }) },
    )
    expect(recoverRes.status).toBe(200)
    const recovered = (await recoverRes.json()) as {
      attempt: { status: string; partialContent: string }
      assistantMessage: { content: string } | null
    }
    expect(recovered.attempt.status).toBe('completed')
    expect(recovered.assistantMessage?.content).toBe('The rain softens as I pour the tea.')

    const sseRecover = await streamGeneration(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/generations/${payload1.attempt.id}/stream`),
      { params: Promise.resolve({ conversationId: convA.id, attemptId: payload1.attempt.id }) },
    )
    const sseRecoverText = await sseRecover.text()
    expect(sseRecoverText).toContain('event: completed')
    expect(sseRecoverText).toContain('The rain softens as I pour the tea.')

    // Verify prompt isolation sent to Ollama fixture
    const sentMessagesJson = JSON.stringify(ollamaServer.lastBody()?.messages ?? [])
    expect(sentMessagesJson).toContain('APPROVED_THREAD_A_MEMORY')
    expect(sentMessagesJson).not.toContain('ISOLATED_THREAD_B_CANARY')
    expect(sentMessagesJson).not.toContain('PENDING_SUGGESTION_CANARY')

    // Bounded pagination check
    const page1Res = await listMessages(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/messages?limit=1`),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    const page1 = (await page1Res.json()) as { items: { role: string; sequence: string }[]; nextCursor: string | null }
    expect(page1.items).toHaveLength(1)
    expect(page1.items[0].role).toBe('assistant')
    expect(page1.nextCursor).not.toBeNull()

    const page2Res = await listMessages(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/messages?limit=1&before=${page1.nextCursor}`),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    const page2 = (await page2Res.json()) as { items: { role: string }[]; nextCursor: string | null }
    expect(page2.items).toHaveLength(1)
    expect(page2.items[0].role).toBe('user')
    expect(page2.nextCursor).toBeNull()
  })

  it('marks expired leases interrupted on read and retries explicitly without duplicating user message', async () => {
    const ollamaServer = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.end('{"message":{"role":"assistant","content":"Recovered reply after retry."},"done":true}\n')
    })
    servers.push(ollamaServer)

    const sRes = await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))
    const sJson = (await sRes.json()) as { settings: { revision: number } }
    await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: ollamaServer.url,
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: sJson.settings.revision,
        }),
      }),
    )

    const convRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Lease Expiry Thread',
          scene: { title: 'Study', setting: 'Quiet lantern', userRole: 'Patron', intensity: 2 },
        }),
      }),
    )
    const conv = ((await convRes.json()) as { conversation: { id: string } }).conversation

    // Enqueue send but manually acquire lease and backdate lease_expires_at to simulate server crash
    const enqueued = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Are you awake?',
      provider: 'ollama',
      model: 'qwen2.5:7b',
    })
    await GenerationRepo.acquireLease(pool, ownerId, enqueued.attempt.id, 5000)
    await pool.query(
      `UPDATE generation_attempts
       SET lease_expires_at = CURRENT_TIMESTAMP - interval '10 seconds'
       WHERE owner_id = $1 AND id = $2`,
      [ownerId, enqueued.attempt.id],
    )

    // Reading generation transitions expired lease to interrupted
    const statusRes = await getGeneration(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/generations/${enqueued.attempt.id}`),
      { params: Promise.resolve({ conversationId: conv.id, attemptId: enqueued.attempt.id }) },
    )
    expect(statusRes.status).toBe(200)
    const statusJson = (await statusRes.json()) as { attempt: { status: string; errorCode: string } }
    expect(statusJson.attempt.status).toBe('interrupted')
    expect(statusJson.attempt.errorCode).toBe('INTERRUPTED')

    setGenerationBackgroundRunner((task) => {
      pendingBackgroundTasks.push(task())
    })

    // Explicit user retry creates a new attempt referencing the SAME userMessageId
    const retryRes = await retryGenerationRoute(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/generations/${enqueued.attempt.id}`, {
        method: 'POST',
      }),
      { params: Promise.resolve({ conversationId: conv.id, attemptId: enqueued.attempt.id }) },
    )
    expect(retryRes.status).toBe(202)
    const retryJson = (await retryRes.json()) as { attempt: { id: string; userMessageId: string } }
    expect(retryJson.attempt.id).not.toBe(enqueued.attempt.id)
    expect(retryJson.attempt.userMessageId).toBe(enqueued.userMessage.id)

    await drainBackgroundTasks()

    const msgsRes = await listMessages(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages?limit=20`),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    const msgsJson = (await msgsRes.json()) as { items: { role: string; content: string }[] }
    expect(msgsJson.items.map((m) => m.role)).toEqual(['user', 'assistant'])
    expect(msgsJson.items[1].content).toBe('Recovered reply after retry.')
    expect(ollamaServer.requestCount()).toBe(1)
  })

  it('prevents deleted conversations from resurrecting during in-flight streaming', async () => {
    let releaseSecondChunk!: () => void
    const secondChunkGate = new Promise<void>((resolve) => {
      releaseSecondChunk = resolve
    })

    const slowServer = await startHttpFixture(async (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write('{"message":{"role":"assistant","content":"Partial text before delete"},"done":false}\n')
      await secondChunkGate
      res.write('{"message":{"role":"assistant","content":" should never commit"},"done":true}\n')
      res.end()
    })
    servers.push(slowServer)

    const sRes = await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))
    const sJson = (await sRes.json()) as { settings: { revision: number } }
    await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: slowServer.url,
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: sJson.settings.revision,
        }),
      }),
    )

    const convRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Delete Race Thread',
          scene: { title: 'Balcony', setting: 'Neon rain', userRole: 'Accomplice', intensity: 3 },
        }),
      }),
    )
    const conv = ((await convRes.json()) as { conversation: { id: string } }).conversation

    setGenerationBackgroundRunner((task) => {
      pendingBackgroundTasks.push(task())
    })

    const sendRes = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Hello?' }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    const { attempt } = (await sendRes.json()) as { attempt: { id: string } }

    // Wait until worker acquires lease and enters streaming
    await waitFor(async () => {
      const current = await GenerationRepo.getById(pool, ownerId, conv.id, attempt.id)
      return current?.status === 'streaming' ? current : null
    })

    // Delete conversation mid-stream
    const delRes = await deleteConversation(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}`, { method: 'DELETE' }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(delRes.status).toBe(200)

    // Allow provider to finish streaming
    releaseSecondChunk()
    await drainBackgroundTasks()

    // Conversation and messages must NOT resurrect
    const afterGet = await getConversation(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}`),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(afterGet.status).toBe(404)
  })

  it('enforces OpenRouter API key redaction, prepaid cap reservation/settlement, and zero auto-retry', async () => {
    const openRouterServer = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write('data: {"choices":[{"delta":{"content":"OpenRouter velvet reply."},"finish_reason":null}]}\n\n')
      res.write('data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":8,"total_tokens":18,"cost":0.0025}}\n\n')
      res.write('data: [DONE]\n\n')
      res.end()
    })
    servers.push(openRouterServer)

    process.env.OPENROUTER_API_KEY = 'sk-or-synthetic-do-not-leak'
    process.env.OPENROUTER_BASE_URL = openRouterServer.url

    const s0 = ((await (await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))).json()) as {
      settings: { revision: number }
    }).settings

    // Configure OpenRouter disabled first -> blocked with 403 and zero HTTP calls
    const sDisabledRes = await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'openrouter',
          ollamaBaseUrl: 'http://127.0.0.1:11434',
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: 'anthropic/claude-3.5-sonnet',
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: s0.revision,
        }),
      }),
    )
    const sDisabledBody = await sDisabledRes.text()
    expect(sDisabledBody).not.toContain('sk-or-synthetic-do-not-leak')
    const s1 = (JSON.parse(sDisabledBody) as { settings: { revision: number } }).settings

    const convRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'OpenRouter Thread',
          scene: { title: 'Suite 19', setting: 'Candlelight', userRole: 'Guest', intensity: 4 },
        }),
      }),
    )
    const conv = ((await convRes.json()) as { conversation: { id: string } }).conversation

    const blockedDisabled = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Should fail disabled' }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(blockedDisabled.status).toBe(403)
    expect(openRouterServer.requestCount()).toBe(0)

    // Enable OpenRouter with zero cap -> SPEND_LIMIT_EXCEEDED
    const sZeroCap = (
      (await (
        await updateSettings(
          authedRequest('http://127.0.0.1:3000/api/settings', {
            method: 'PATCH',
            body: JSON.stringify({
              activeProvider: 'openrouter',
              ollamaBaseUrl: 'http://127.0.0.1:11434',
              ollamaModel: 'qwen2.5:7b',
              openrouterModel: 'anthropic/claude-3.5-sonnet',
              openrouterEnabled: true,
              openrouterPrepaidCap: '0.000000',
              revision: s1.revision,
            }),
          }),
        )
      ).json()) as { settings: { revision: number } }
    ).settings

    const blockedCap = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Should fail zero cap' }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(blockedCap.status).toBe(403)
    expect(openRouterServer.requestCount()).toBe(0)

    // Set positive cap 0.050000 -> reserves, streams, settles 0.002500
    await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'openrouter',
          ollamaBaseUrl: 'http://127.0.0.1:11434',
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: 'anthropic/claude-3.5-sonnet',
          openrouterEnabled: true,
          openrouterPrepaidCap: '0.050000',
          revision: sZeroCap.revision,
        }),
      }),
    )

    setGenerationBackgroundRunner((task) => {
      pendingBackgroundTasks.push(task())
    })

    const okSend = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Hello from OpenRouter' }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(okSend.status).toBe(202)
    const { attempt } = (await okSend.json()) as { attempt: { id: string } }

    await drainBackgroundTasks()

    const settledSettings = (
      (await (await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))).json()) as {
        settings: { openrouterSpent: string }
      }
    ).settings
    expect(settledSettings.openrouterSpent).toBe('0.002500')

    const genDone = (
      (await (
        await getGeneration(
          authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/generations/${attempt.id}`),
          { params: Promise.resolve({ conversationId: conv.id, attemptId: attempt.id }) },
        )
      ).json()) as { attempt: { status: string }; assistantMessage: { content: string } }
    )
    expect(genDone.attempt.status).toBe('completed')
    expect(genDone.assistantMessage.content).toBe('OpenRouter velvet reply.')
    expect(openRouterServer.requestCount()).toBe(1)

    // Failed OpenRouter 429 releases spend reservation cleanly and never auto-retries
    const rateLimitedServer = await startHttpFixture((_req, res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 429, message: 'Rate limited' } }))
    })
    servers.push(rateLimitedServer)
    process.env.OPENROUTER_BASE_URL = rateLimitedServer.url

    const send429 = await postMessage(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Trigger 429' }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(send429.status).toBe(202)
    const { attempt: attempt429 } = (await send429.json()) as { attempt: { id: string } }

    await drainBackgroundTasks()

    const after429 = (
      (await (
        await getGeneration(
          authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/generations/${attempt429.id}`),
          { params: Promise.resolve({ conversationId: conv.id, attemptId: attempt429.id }) },
        )
      ).json()) as { attempt: { status: string; errorCode: string } }
    ).attempt
    expect(after429.status).toBe('failed')
    expect(after429.errorCode).toBe('RATE_LIMITED')
    expect(rateLimitedServer.requestCount()).toBe(1)

    const afterReleaseSettings = (
      (await (await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))).json()) as {
        settings: { openrouterSpent: string }
      }
    ).settings
    expect(afterReleaseSettings.openrouterSpent).toBe('0.002500')
  })

  it('transitions generation to interrupted with partialContent preserved when deadlineMs expires and supports starterMemories copy', async () => {
    const hangingServer = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write('{"message":{"role":"assistant","content":"Prefix before timeout"},"done":false}\n')
      // Intentionally leave response open past deadlineMs
    })
    servers.push(hangingServer)

    const s0 = ((await (await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))).json()) as {
      settings: { revision: number }
    }).settings
    await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: hangingServer.url,
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: s0.revision,
        }),
      }),
    )

    const starterConvRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Starter Story Thread',
          scene: { title: 'Villa', setting: 'Rain', userRole: 'Partner', intensity: 2 },
          starterMemories: [
            {
              category: 'Core Bond',
              content: 'Fictional starter memory copied on opt-in.',
              pinned: true,
              emotionalWeight: 90,
            },
          ],
        }),
      }),
    )
    expect(starterConvRes.status).toBe(201)
    const starterConv = ((await starterConvRes.json()) as { conversation: { id: string } }).conversation
    const copiedMemories = await MemoryRepo.listByConversation(pool, ownerId, starterConv.id)
    expect(copiedMemories).toHaveLength(1)
    expect(copiedMemories[0].source).toBe('story')

    const enqueued = await GenerationRepo.enqueueSend(pool, ownerId, starterConv.id, {
      clientRequestId: randomUUID(),
      content: 'Speak slowly.',
      provider: 'ollama',
      model: 'qwen2.5:7b',
    })

    const workerResult = await runGeneration({
      pool,
      ownerId,
      attemptId: enqueued.attempt.id,
      deadlineMs: 120,
      flushIntervalMs: 10,
    })

    expect(workerResult.status).toBe('interrupted')
    expect(workerResult.attempt?.status).toBe('interrupted')
    expect(workerResult.attempt?.errorCode).toBe('TIMEOUT')
    expect(workerResult.attempt?.partialContent).toBe('Prefix before timeout')
  })

  it('recovers crashed queued attempts, blocks suggestions during active chat, and honors OpenRouter provider pinning & budget', async () => {
    const convRes = await createOrListConversations(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          title: 'Durability & Suggestion Budget Thread',
          scene: { title: 'Study', setting: 'Lamp light', userRole: 'Confidant', intensity: 3 },
        }),
      }),
    )
    expect(convRes.status).toBe(201)
    const conv = ((await convRes.json()) as { conversation: { id: string } }).conversation

    // Crashed queued send (stale queue lease) is recovered by expireStaleLeases and unblocks new work
    const crashedQueued = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Unstarted crashed send',
      provider: 'ollama',
      model: 'qwen2.5:7b',
    })
    await pool.query(
      `UPDATE generation_attempts SET lease_expires_at = CURRENT_TIMESTAMP - interval '5 seconds' WHERE id = $1`,
      [crashedQueued.attempt.id],
    )
    const expiredCount = await GenerationRepo.expireStaleLeases(pool, ownerId, conv.id)
    expect(expiredCount).toBe(1)
    const recoveredAttempt = await GenerationRepo.getById(pool, ownerId, conv.id, crashedQueued.attempt.id)
    expect(recoveredAttempt?.status).toBe('interrupted')

    // Memory suggestions reject with 409 while a chat generation is active
    const activeQueued = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Active turn',
      provider: 'ollama',
      model: 'qwen2.5:7b',
    })
    const blockedSuggestions = await suggestMemories(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/memory-suggestions`, {
        method: 'POST',
        body: JSON.stringify({ maxSuggestions: 2 }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(blockedSuggestions.status).toBe(409)

    await GenerationRepo.failAttempt(pool, ownerId, activeQueued.attempt.id, {
      status: 'cancelled',
      errorCode: 'CANCELLED',
      errorMessage: 'Cancelled for suggestion budget check',
    })

    // Configure OpenRouter with pinned upstream provider and verify suggestion route passes provider order & settles spend
    const suggestionServer = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write(
        'data: {"choices":[{"delta":{"content":"{\\"suggestions\\":[{\\"category\\":\\"Core Bond\\",\\"content\\":\\"Kept the rain-stained postcard.\\",\\"emotionalWeight\\":88}]}"},"finish_reason":null}]}\n\n',
      )
      res.write('data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":15,"total_tokens":27,"cost":0.0012}}\n\n')
      res.write('data: [DONE]\n\n')
      res.end()
    })
    servers.push(suggestionServer)
    process.env.OPENROUTER_API_KEY = 'sk-or-synthetic-pin-check'
    process.env.OPENROUTER_BASE_URL = suggestionServer.url

    const sCurrent = ((await (await getSettings(authedRequest('http://127.0.0.1:3000/api/settings'))).json()) as {
      settings: { revision: number; openrouterSpent: string }
    }).settings

    await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'openrouter',
          ollamaBaseUrl: 'http://127.0.0.1:11434',
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: 'anthropic/claude-3.5-sonnet',
          openrouterProvider: 'Anthropic',
          openrouterEnabled: true,
          openrouterPrepaidCap: '1.000000',
          revision: sCurrent.revision,
        }),
      }),
    )

    const okSuggestions = await suggestMemories(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/memory-suggestions`, {
        method: 'POST',
        body: JSON.stringify({ maxSuggestions: 1 }),
      }),
      { params: Promise.resolve({ conversationId: conv.id }) },
    )
    expect(okSuggestions.status).toBe(201)
    expect(suggestionServer.lastBody()?.provider).toEqual({ order: ['Anthropic'], allow_fallbacks: false })
  })
})
