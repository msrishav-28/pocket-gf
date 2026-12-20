import { getEventListeners } from 'node:events'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs/promises'
import * as http from 'node:http'
import * as net from 'node:net'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { GET as healthGet } from '../../app/api/health/route.ts'
import { POST as postMessage } from '../../app/api/conversations/[conversationId]/messages/route.ts'
import { PATCH as updateSettings } from '../../app/api/settings/route.ts'
import { GET as streamGeneration } from '../../app/api/conversations/[conversationId]/generations/[attemptId]/stream/route.ts'
import { parseNdjsonStream, parseSseStream } from '../../lib/ai/stream-parser.ts'
import { AiProviderError, assertOpenRouterSpendPolicy } from '../../lib/ai/types.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools, createPool } from '../../lib/data/pool.ts'
import { CharacterRepo } from '../../lib/data/repositories/character-repo.ts'
import { ConversationRepo } from '../../lib/data/repositories/conversation-repo.ts'
import { GenerationRepo } from '../../lib/data/repositories/generation-repo.ts'
import { SettingsRepo } from '../../lib/data/repositories/settings-repo.ts'
import { ConflictError, DomainError } from '../../lib/domain/contracts.ts'
import {
  retryGeneration,
  runGeneration,
  setGenerationBackgroundRunner,
} from '../../lib/generation/worker.ts'
import { toErrorResponse } from '../../lib/http/errors.ts'
import {
  publishChannelSignal,
  resetRedisClientForTests,
  subscribeChannelSignals,
} from '../../lib/redis/client.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

function parseRespArrays(buffer: string): { commands: string[][]; remainder: string } {
  const commands: string[][] = []
  let idx = 0
  while (idx < buffer.length) {
    if (buffer[idx] !== '*') break
    const lineEnd = buffer.indexOf('\r\n', idx)
    if (lineEnd === -1) break
    const count = Number.parseInt(buffer.slice(idx + 1, lineEnd), 10)
    if (!Number.isFinite(count) || count < 0) break
    let cursor = lineEnd + 2
    const items: string[] = []
    let incomplete = false
    for (let i = 0; i < count; i += 1) {
      if (cursor >= buffer.length || buffer[cursor] !== '$') {
        incomplete = true
        break
      }
      const lenEnd = buffer.indexOf('\r\n', cursor)
      if (lenEnd === -1) {
        incomplete = true
        break
      }
      const len = Number.parseInt(buffer.slice(cursor + 1, lenEnd), 10)
      const dataStart = lenEnd + 2
      if (dataStart + len + 2 > buffer.length) {
        incomplete = true
        break
      }
      items.push(buffer.slice(dataStart, dataStart + len))
      cursor = dataStart + len + 2
    }
    if (incomplete) break
    commands.push(items)
    idx = cursor
  }
  return { commands, remainder: buffer.slice(idx) }
}

function encodeRespBulk(value: string): string {
  return `$${Buffer.byteLength(value, 'utf8')}\r\n${value}\r\n`
}

async function startHttpFixture(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
) {
  const server = http.createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address() as net.AddressInfo
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: async () =>
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  }
}

function extractSessionCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error('Expected Set-Cookie header from Better Auth sign-in.')
  }
  const match = /(?:^|,\s*)((?:__Secure-)?better-auth\.session_token=[^;]+)/.exec(setCookieHeader)
  if (!match) {
    throw new Error('Missing better-auth.session_token in Set-Cookie header.')
  }
  return match[1]
}

describe('Production stress & adversarial boundary verification', () => {
  let postgres: PostgresFixture
  let workRoot: string
  let savedEnv: Record<string, string | undefined>
  let sessionCookie: string
  let ownerId: string
  let claraId: string
  let pool: ReturnType<typeof createPool>
  const pendingTasks: Array<Promise<void>> = []

  const drainBackgroundTasks = async () => {
    while (pendingTasks.length > 0) {
      const next = pendingTasks.shift()
      if (next) await next
    }
  }

  beforeAll(async () => {
    savedEnv = {
      APP_URL: process.env.APP_URL,
      DATABASE_URL: process.env.DATABASE_URL,
      DATABASE_DIRECT_URL: process.env.DATABASE_DIRECT_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      HOSTED_REQUIRE_2FA: process.env.HOSTED_REQUIRE_2FA,
      STORAGE_DRIVER: process.env.STORAGE_DRIVER,
      LOCAL_PORTRAITS_DIR: process.env.LOCAL_PORTRAITS_DIR,
      OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
      BACKUP_ENCRYPTION_KEY: process.env.BACKUP_ENCRYPTION_KEY,
      REDIS_URL: process.env.REDIS_URL,
      UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
      UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    }

    workRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'maison-stress-'))
    postgres = await createPostgresFixture()
    await runMigrations(postgres.url)
    pool = createPool(postgres.url, { max: 8 })

    process.env.APP_URL = 'http://127.0.0.1:3000'
    process.env.DATABASE_URL = postgres.url
    process.env.DATABASE_DIRECT_URL = postgres.url
    process.env.BETTER_AUTH_SECRET = 'synthetic-stress-suite-secret-at-least-32-chars'
    process.env.HOSTED_REQUIRE_2FA = 'false'
    process.env.STORAGE_DRIVER = 'local'
    process.env.LOCAL_PORTRAITS_DIR = path.join(workRoot, 'portraits')
    process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
    process.env.OPENROUTER_API_KEY = 'sk-or-synthetic-stress-test-key'
    delete process.env.REDIS_URL
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN

    clearAuthCache()
    setGenerationBackgroundRunner((task) => {
      pendingTasks.push(task())
    })

    const env = readServerEnvironment(process.env)
    const init = await initializeOwner(env, {
      email: 'stress-owner@example.test',
      password: 'StressOwnerPassword#2026!',
      name: 'Stress Owner',
      age: 31,
      twoFactorEnforced: false,
    })
    ownerId = init.owner.id
    const characters = await CharacterRepo.list(pool, ownerId)
    claraId = characters[0].id

    const auth = getAuth()
    const signInRes = await auth.handler(
      new Request('http://127.0.0.1:3000/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://127.0.0.1:3000',
        },
        body: JSON.stringify({
          email: 'stress-owner@example.test',
          password: 'StressOwnerPassword#2026!',
        }),
      }),
    )
    expect(signInRes.status).toBe(200)
    sessionCookie = extractSessionCookie(signInRes.headers.get('set-cookie'))
  }, 120_000)

  afterAll(async () => {
    setGenerationBackgroundRunner(null)
    await resetRedisClientForTests()
    await drainBackgroundTasks()
    await closeServerPools()
    await pool?.end()
    await postgres?.close()
    clearAuthCache()
    await fs.rm(workRoot, { recursive: true, force: true })

    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }, 60_000)

  const authedRequest = (url: string, init: RequestInit = {}) =>
    new Request(url, {
      ...init,
      headers: {
        cookie: sessionCookie,
        origin: 'http://127.0.0.1:3000',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    })

  it('survives a 20-way concurrent idempotent POST /messages burst with strictly 1 DB message and attempt', async () => {
    const slowOllama = await startHttpFixture((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write('{"message":{"role":"assistant","content":"Warm twilight. "},"done":false}\n')
      setTimeout(() => {
        res.write('{"message":{"role":"assistant","content":"I am listening."},"done":false}\n')
        res.write('{"done":true}\n')
        res.end()
      }, 60)
    })

    try {
      const currentSettings = await SettingsRepo.getSettings(pool, ownerId)
      await SettingsRepo.updateSettings(pool, ownerId, {
        activeProvider: 'ollama',
        ollamaBaseUrl: slowOllama.url,
        ollamaModel: 'qwen2.5:7b',
        openrouterModel: currentSettings.openrouterModel,
        openrouterEnabled: false,
        openrouterPrepaidCap: currentSettings.openrouterPrepaidCap,
        revision: currentSettings.revision,
      })

      const conv = await ConversationRepo.create(pool, ownerId, {
        characterId: claraId,
        title: 'Concurrency Burst',
        scene: {
          title: 'Salon Study',
          setting: 'Quiet parlor in velvet evening light.',
          userRole: 'Guest',
          intensity: 2,
        },
      })

      const clientRequestId = randomUUID()
      const burst = await Promise.all(
        Array.from({ length: 20 }, () =>
          postMessage(
            authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
              method: 'POST',
              body: JSON.stringify({ clientRequestId, content: 'Bonsoir under burst load.' }),
            }),
            { params: Promise.resolve({ conversationId: conv.id }) },
          ),
        ),
      )

      for (const res of burst) {
        expect(res.status).toBe(202)
      }

      const bodies = (await Promise.all(burst.map((r) => r.json()))) as Array<{
        userMessage: { id: string }
        attempt: { id: string }
        deduplicated: boolean
      }>
      const firstId = bodies[0].userMessage.id
      const firstAttempt = bodies[0].attempt.id
      expect(bodies.every((b) => b.userMessage.id === firstId && b.attempt.id === firstAttempt)).toBe(true)
      expect(bodies.filter((b) => !b.deduplicated)).toHaveLength(1)
      expect(bodies.filter((b) => b.deduplicated)).toHaveLength(19)

      const counts = await pool.query<{ msgs: number; attempts: number }>(
        `SELECT
          (SELECT COUNT(*)::int FROM messages WHERE conversation_id = $1 AND client_request_id = $2) AS msgs,
          (SELECT COUNT(*)::int FROM generation_attempts WHERE conversation_id = $1) AS attempts`,
        [conv.id, clientRequestId],
      )
      expect(counts.rows[0]).toEqual({ msgs: 1, attempts: 1 })

      await drainBackgroundTasks()

      const finished = await GenerationRepo.getById(pool, ownerId, conv.id, firstAttempt)
      expect(finished?.status).toBe('completed')
      expect(finished?.partialContent).toBe('Warm twilight. I am listening.')
    } finally {
      await slowOllama.close()
    }
  })

  it('enforces OpenRouter prepaid cap under 12-way parallel spend contention and locks retry settings', async () => {
    const latest = await SettingsRepo.getSettings(pool, ownerId)
    await SettingsRepo.updateSettings(pool, ownerId, {
      activeProvider: 'openrouter',
      ollamaBaseUrl: latest.ollamaBaseUrl,
      ollamaModel: latest.ollamaModel,
      openrouterModel: 'anthropic/claude-3.5-sonnet',
      openrouterEnabled: true,
      openrouterPrepaidCap: '0.025000',
      revision: latest.revision,
    })

    const results = await Promise.allSettled(
      Array.from({ length: 12 }, (_, idx) =>
        SettingsRepo.reserveStandaloneOpenRouterSpend(pool, ownerId, '0.010000', `Burst #${idx}`),
      ),
    )

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')
    expect(fulfilled).toHaveLength(2)
    expect(rejected).toHaveLength(10)
    for (const fail of rejected) {
      expect(fail.status).toBe('rejected')
      if (fail.status === 'rejected') {
        expect(fail.reason).toBeInstanceOf(DomainError)
        expect((fail.reason as DomainError).code).toBe('SPEND_LIMIT_EXCEEDED')
      }
    }

    const afterBurst = await SettingsRepo.getSettings(pool, ownerId)
    expect(afterBurst.openrouterSpent).toBe('0.020000')

    // Double close (settle then settle / release) fails cleanly with ConflictError without mutating balance.
    if (fulfilled[0].status === 'fulfilled') {
      const resId = fulfilled[0].value.ledgerEntry.id
      await SettingsRepo.settleStandaloneOpenRouterSpend(pool, ownerId, resId, '0.005000', 'Actual settle')
      await expect(
        SettingsRepo.settleStandaloneOpenRouterSpend(pool, ownerId, resId, '0.005000', 'Duplicate settle'),
      ).rejects.toBeInstanceOf(ConflictError)
      await expect(
        SettingsRepo.releaseStandaloneOpenRouterSpend(pool, ownerId, resId, 'Duplicate release'),
      ).rejects.toBeInstanceOf(ConflictError)

      const settledSettings = await SettingsRepo.getSettings(pool, ownerId)
      expect(settledSettings.openrouterSpent).toBe('0.015000')
    }

    // Release second reservation cleanly.
    if (fulfilled[1].status === 'fulfilled') {
      await SettingsRepo.releaseStandaloneOpenRouterSpend(pool, ownerId, fulfilled[1].value.ledgerEntry.id, 'Clean release')
      const finalSettings = await SettingsRepo.getSettings(pool, ownerId)
      expect(finalSettings.openrouterSpent).toBe('0.005000')
    }

    // Exact micro-USD cap boundary math (no float rounding false refusal at 0.025 + 0.005 === 0.030)
    expect(() =>
      assertOpenRouterSpendPolicy({
        enabled: true,
        prepaidCapUsd: 0.03,
        spentUsd: 0.025,
        estimatedMaxRequestCostUsd: 0.005,
        allowAutoTopUp: false,
      }),
    ).not.toThrow()

    // Settling actual cost above prepaid cap rejects cleanly without mutating openrouterSpent past cap
    const overCapConv = await ConversationRepo.create(pool, ownerId, {
      characterId: claraId,
      title: 'Settlement Cap Guard',
      scene: { title: 'Salon', setting: 'Candlelight.', userRole: 'Guest', intensity: 1 },
    })
    const overCapEnq = await GenerationRepo.enqueueSend(pool, ownerId, overCapConv.id, {
      clientRequestId: randomUUID(),
      content: 'Cap settlement check',
      provider: 'openrouter',
      model: 'anthropic/claude-3.5-sonnet',
    })
    await SettingsRepo.reserveOpenRouterSpend(pool, ownerId, overCapEnq.attempt.id, '0.010000', 'Reserve')
    await expect(
      SettingsRepo.settleOpenRouterSpend(pool, ownerId, overCapEnq.attempt.id, '0.030000', 'Overshoot settle'),
    ).rejects.toMatchObject({ code: 'SPEND_LIMIT_EXCEEDED' })
    await SettingsRepo.releaseOpenRouterSpend(pool, ownerId, overCapEnq.attempt.id, 'Clean release')
    await GenerationRepo.failAttempt(pool, ownerId, overCapEnq.attempt.id, {
      status: 'failed',
      errorCode: 'PROVIDER_UNAVAILABLE',
      errorMessage: 'Closed test attempt',
    })

    // True concurrent lock contention: hold open uncommitted transaction disabling OpenRouter while retryGeneration waits on FOR UPDATE
    const conv = await ConversationRepo.create(pool, ownerId, {
      characterId: claraId,
      title: 'Retry Lock Test',
      scene: { title: 'Foyer', setting: 'Marble.', userRole: 'Guest', intensity: 1 },
    })
    const enq = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Try OpenRouter retry lock',
      provider: 'openrouter',
      model: 'anthropic/claude-3.5-sonnet',
    })
    await GenerationRepo.failAttempt(pool, ownerId, enq.attempt.id, {
      status: 'failed',
      errorCode: 'PROVIDER_UNAVAILABLE',
      errorMessage: 'Simulated transient error',
    })

    const lockClient = await pool.connect()
    let retryResolvedBeforeCommit = false
    try {
      await lockClient.query('BEGIN')
      await lockClient.query(
        `UPDATE provider_settings SET openrouter_enabled = FALSE, revision = revision + 1 WHERE owner_id = $1`,
        [ownerId],
      )
      const retryPromise = retryGeneration({
        pool,
        ownerId,
        conversationId: conv.id,
        attemptId: enq.attempt.id,
        openRouterApiKey: 'sk-or-synthetic-stress-test-key',
      }).finally(() => {
        retryResolvedBeforeCommit = true
      })
      await new Promise((r) => setTimeout(r, 60))
      expect(retryResolvedBeforeCommit).toBe(false)
      await lockClient.query('COMMIT')
      await expect(retryPromise).rejects.toMatchObject({ code: 'FORBIDDEN' })
    } finally {
      await lockClient.query('ROLLBACK').catch(() => {})
      lockClient.release()
    }
  })

  it('prevents message resurrection and releases OpenRouter spend on conversation delete and lease expiry', async () => {
    let releaseSecondChunk!: () => void
    let firstChunkSent!: () => void
    const firstChunkPromise = new Promise<void>((r) => { firstChunkSent = r })
    const gateSecondChunk = new Promise<void>((r) => { releaseSecondChunk = r })

    const racingOllama = await startHttpFixture(async (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write('{"message":{"role":"assistant","content":"Partial dawn words..."},"done":false}\n')
      firstChunkSent()
      await gateSecondChunk
      res.write('{"message":{"role":"assistant","content":" never commit."},"done":false}\n')
      res.write('{"done":true}\n')
      res.end()
    })

    try {
      const s = await SettingsRepo.getSettings(pool, ownerId)
      await SettingsRepo.updateSettings(pool, ownerId, {
        activeProvider: 'ollama',
        ollamaBaseUrl: racingOllama.url,
        ollamaModel: 'qwen2.5:7b',
        openrouterModel: s.openrouterModel,
        openrouterEnabled: true,
        openrouterPrepaidCap: '0.100000',
        revision: s.revision,
      })

      const conv = await ConversationRepo.create(pool, ownerId, {
        characterId: claraId,
        title: 'Mid-Stream Delete Race',
        scene: { title: 'Library', setting: 'Rain on tall windows.', userRole: 'Partner', intensity: 3 },
      })

      const enq = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
        clientRequestId: randomUUID(),
        content: 'Tell me before deletion.',
        provider: 'ollama',
        model: 'qwen2.5:7b',
      })

      const workerPromise = runGeneration({
        pool,
        ownerId,
        attemptId: enq.attempt.id,
        flushIntervalMs: 10,
      })

      try {
        await firstChunkPromise
        await Promise.all([
          ConversationRepo.remove(pool, ownerId, conv.id),
          GenerationRepo.expireStaleLeases(pool, ownerId, conv.id),
        ])
      } finally {
        releaseSecondChunk()
      }

      const outcome = await workerPromise
      expect(['cancelled', 'skipped']).toContain(outcome.status)

      expect(await ConversationRepo.isDeleted(pool, ownerId, conv.id)).toBe(true)
      const leftoverMsgs = await pool.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM messages WHERE conversation_id = $1`,
        [conv.id],
      )
      expect(leftoverMsgs.rows[0].count).toBe(0)

      // OpenRouter reservation on a deleted conversation is released BEFORE cascade sets generation_attempt_id = NULL
      const spentBeforeDeleteTest = Number((await SettingsRepo.getSettings(pool, ownerId)).openrouterSpent)
      const paidDelConv = await ConversationRepo.create(pool, ownerId, {
        characterId: claraId,
        title: 'Paid Delete Release Check',
        scene: { title: 'Salon', setting: 'Dusk.', userRole: 'Guest', intensity: 1 },
      })
      const paidDelEnq = await GenerationRepo.enqueueSend(pool, ownerId, paidDelConv.id, {
        clientRequestId: randomUUID(),
        content: 'Paid delete test',
        provider: 'openrouter',
        model: 'anthropic/claude-3.5-sonnet',
      })
      await SettingsRepo.reserveOpenRouterSpend(pool, ownerId, paidDelEnq.attempt.id, '0.020000', 'Pre-delete reserve')
      await ConversationRepo.remove(pool, ownerId, paidDelConv.id)
      const spentAfterDelete = Number((await SettingsRepo.getSettings(pool, ownerId)).openrouterSpent)
      expect(spentAfterDelete).toBeCloseTo(spentBeforeDeleteTest, 6)

      // Expired lease releases open OpenRouter spend reservation cleanly in the same sweep
      const leaseConv = await ConversationRepo.create(pool, ownerId, {
        characterId: claraId,
        title: 'Expired Lease Release Check',
        scene: { title: 'Salon', setting: 'Dusk.', userRole: 'Guest', intensity: 1 },
      })
      const leaseEnq = await GenerationRepo.enqueueSend(pool, ownerId, leaseConv.id, {
        clientRequestId: randomUUID(),
        content: 'Stale lease turn',
        provider: 'openrouter',
        model: 'anthropic/claude-3.5-sonnet',
      })
      await SettingsRepo.reserveOpenRouterSpend(pool, ownerId, leaseEnq.attempt.id, '0.015000', 'Pre-expiry reserve')
      await pool.query(
        `UPDATE generation_attempts SET lease_expires_at = CURRENT_TIMESTAMP - interval '5 seconds' WHERE id = $1`,
        [leaseEnq.attempt.id],
      )
      const expiredCount = await GenerationRepo.expireStaleLeases(pool, ownerId, leaseConv.id)
      expect(expiredCount).toBe(1)
      const expiredAttempt = await GenerationRepo.getById(pool, ownerId, leaseConv.id, leaseEnq.attempt.id)
      expect(expiredAttempt?.status).toBe('interrupted')
      const spentAfterLeaseExpiry = Number((await SettingsRepo.getSettings(pool, ownerId)).openrouterSpent)
      expect(spentAfterLeaseExpiry).toBeCloseTo(spentBeforeDeleteTest, 6)
    } finally {
      await racingOllama.close()
    }
  })

  it('coalesces Redis TCP publishers, cancels stalled subscribes, skips connections in cooldown, and removes SSE listeners', async () => {
    let tcpConnections = 0
    let delaySubscribe = false
    const activeSockets = new Set<net.Socket>()
    const server = net.createServer((socket) => {
      tcpConnections += 1
      activeSockets.add(socket)
      socket.on('close', () => activeSockets.delete(socket))
      let buf = ''
      const subscribed = new Set<string>()
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8')
        const parsed = parseRespArrays(buf)
        buf = parsed.remainder
        for (const cmd of parsed.commands) {
          const op = (cmd[0] ?? '').toUpperCase()
          if (op === 'PING') {
            socket.write('+PONG\r\n')
          } else if (op === 'CLIENT' || op === 'SELECT') {
            socket.write('+OK\r\n')
          } else if (op === 'INFO') {
            socket.write(encodeRespBulk('# Server\r\nredis_version:7.2.0\r\nloading:0\r\n'))
          } else if (op === 'HELLO') {
            socket.write("-ERR unknown command 'HELLO'\r\n")
          } else if (op === 'SUBSCRIBE') {
            const replySubscribe = () => {
              if (socket.destroyed) return
              for (const ch of cmd.slice(1)) {
                subscribed.add(ch)
                socket.write(`*3\r\n${encodeRespBulk('subscribe')}${encodeRespBulk(ch)}:${subscribed.size}\r\n`)
              }
            }
            if (delaySubscribe) {
              setTimeout(replySubscribe, 150)
            } else {
              replySubscribe()
            }
          } else if (op === 'UNSUBSCRIBE') {
            for (const ch of cmd.slice(1)) {
              subscribed.delete(ch)
              socket.write(`*3\r\n${encodeRespBulk('unsubscribe')}${encodeRespBulk(ch)}:${subscribed.size}\r\n`)
            }
          } else if (op === 'PUBLISH') {
            socket.write(':1\r\n')
          } else if (op === 'QUIT') {
            socket.write('+OK\r\n')
            socket.end()
          }
        }
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const port = (server.address() as net.AddressInfo).port
    const prevRedis = process.env.REDIS_URL

    try {
      await resetRedisClientForTests()
      process.env.REDIS_URL = `redis://127.0.0.1:${port}`
      const env = readServerEnvironment(process.env)

      // 10 concurrent publishChannelSignal calls share ONE publisher connection via connectingPromise
      const pubResults = await Promise.all(
        Array.from({ length: 10 }, (_, idx) => publishChannelSignal(env, `burst-${idx}`, String(idx))),
      )
      expect(pubResults.every(Boolean)).toBe(true)
      expect(tcpConnections).toBe(1)

      // Abort mid-handshake while subscribeChannelSignals is blocked waiting for SUBSCRIBE -> closes socket cleanly
      delaySubscribe = true
      const handshakeAbort = new AbortController()
      setTimeout(() => handshakeAbort.abort(), 35)
      const abortedHandshakeSub = await subscribeChannelSignals(env, 'in-flight-abort', () => {}, undefined, handshakeAbort.signal)
      expect(abortedHandshakeSub.active).toBe(false)
      delaySubscribe = false

      // SSE route removes its abort listener cleanly on direct reader.cancel()
      const hangOllama = await startHttpFixture((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
        res.write('{"message":{"role":"assistant","content":"holding"},"done":false}\n')
        setTimeout(() => {
          res.write('{"done":true}\n')
          res.end()
        }, 120)
      })
      try {
        const s = await SettingsRepo.getSettings(pool, ownerId)
        await SettingsRepo.updateSettings(pool, ownerId, {
          activeProvider: 'ollama',
          ollamaBaseUrl: hangOllama.url,
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: s.openrouterModel,
          openrouterEnabled: false,
          openrouterPrepaidCap: s.openrouterPrepaidCap,
          revision: s.revision,
        })
        const conv = await ConversationRepo.create(pool, ownerId, {
          characterId: claraId,
          title: 'Fast Cancel SSE Listener',
          scene: { title: 'Balcony', setting: 'Mist.', userRole: 'Confidant', intensity: 1 },
        })
        const postRes = await postMessage(
          authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ clientRequestId: randomUUID(), content: 'Cancel listener test' }),
          }),
          { params: Promise.resolve({ conversationId: conv.id }) },
        )
        const { attempt } = (await postRes.json()) as { attempt: { id: string } }
        const reqCtrl = new AbortController()
        const sseReq = authedRequest(`http://127.0.0.1:3000/api/conversations/${conv.id}/generations/${attempt.id}/stream`, {
          signal: reqCtrl.signal,
        })
        const sseRes = await streamGeneration(
          sseReq,
          { params: Promise.resolve({ conversationId: conv.id, attemptId: attempt.id }) },
        )
        expect(sseRes.status).toBe(200)
        const reader = sseRes.body!.getReader()
        await reader.read()
        await reader.cancel('client-navigated-away')
        await new Promise((r) => setTimeout(r, 30))
        expect(getEventListeners(sseReq.signal, 'abort')).toHaveLength(0)
        await drainBackgroundTasks()
      } finally {
        await hangOllama.close()
      }

      // Trigger degraded cooldown, keep a tarpit TCP server listening, and assert cooldown skips TCP connects completely (acceptCount === 0)
      for (const sock of activeSockets) sock.destroy()
      await resetRedisClientForTests()
      await new Promise<void>((resolve) => server.close(() => resolve()))

      const failedPub = await publishChannelSignal(env, 'outage', '1')
      expect(failedPub).toBe(false)

      let tarpitAccepts = 0
      const tarpitServer = net.createServer((sock) => {
        tarpitAccepts += 1
        sock.destroy()
      })
      await new Promise<void>((resolve) => tarpitServer.listen(0, '127.0.0.1', () => resolve()))
      try {
        const tarpitPort = (tarpitServer.address() as net.AddressInfo).port
        const tarpitEnv = { ...env, redisUrl: `redis://127.0.0.1:${tarpitPort}` }
        const cooldownSub = await subscribeChannelSignals(tarpitEnv, 'cooldown-skip', () => {})
        expect(cooldownSub.active).toBe(false)
        expect(tarpitAccepts).toBe(0)
      } finally {
        await new Promise<void>((resolve) => tarpitServer.close(() => resolve()))
      }
    } finally {
      for (const sock of activeSockets) sock.destroy()
      await resetRedisClientForTests()
      if (prevRedis === undefined) delete process.env.REDIS_URL
      else process.env.REDIS_URL = prevRedis
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()))
      }
    }
  })

  it('enforces settings payload size/URL boundaries, health isolation, chunk/multi-line bounds, and safe CLI errors', async () => {
    const s = await SettingsRepo.getSettings(pool, ownerId)

    // 1. Settings query/hash URL rejected cleanly
    const badUrlRes = await updateSettings(
      authedRequest('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: 'http://127.0.0.1:11434/api?token=secret#frag',
          ollamaModel: 'qwen2.5:7b',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: s.openrouterPrepaidCap,
          revision: s.revision,
        }),
      }),
    )
    expect(badUrlRes.status).toBe(400)
    expect(((await badUrlRes.json()) as { error: { code: string } }).error.code).toBe('INVALID_INPUT')

    // 2. Chunked stream (no Content-Length header) with schema-valid JSON padded >64 KiB whitespace is rejected by streaming byte cap BEFORE Zod/JSON
    const validBaseJson = JSON.stringify({
      activeProvider: 'ollama',
      ollamaBaseUrl: s.ollamaBaseUrl,
      ollamaModel: 'qwen2.5:7b',
      openrouterModel: s.openrouterModel,
      openrouterEnabled: false,
      openrouterPrepaidCap: s.openrouterPrepaidCap,
      revision: s.revision,
    })
    const whitespacePadding = ' '.repeat(70_000)
    const enc = new TextEncoder()
    const oversizedChunkedStream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(validBaseJson.slice(0, -1)))
        c.enqueue(enc.encode(whitespacePadding))
        c.enqueue(enc.encode('}'))
        c.close()
      },
    })
    const bigRes = await updateSettings(
      new Request('http://127.0.0.1:3000/api/settings', {
        method: 'PATCH',
        headers: {
          cookie: sessionCookie,
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
        },
        body: oversizedChunkedStream,
        // @ts-expect-error Node fetch Request duplex needed for ReadableStream bodies
        duplex: 'half',
      }),
    )
    expect(bigRes.status).toBe(400)
    const bigJson = (await bigRes.json()) as { error: { code: string; message: string } }
    expect(bigJson.error.code).toBe('INVALID_INPUT')
    expect(bigJson.error.message).toContain('64 KiB')

    // 3. Health route stays 200 db='ready' even if SettingsRepo throws during provider inspection
    const spy = vi.spyOn(SettingsRepo, 'getSettings').mockRejectedValueOnce(new Error('Simulated corrupted settings'))
    try {
      const healthRes = await healthGet()
      expect(healthRes.status).toBe(200)
      const healthJson = (await healthRes.json()) as {
        ok: boolean
        checks: { db: string; provider: string }
      }
      expect(healthJson.ok).toBe(true)
      expect(healthJson.checks.db).toBe('ready')
      expect(healthJson.checks.provider).toBe('unknown')
    } finally {
      spy.mockRestore()
    }

    // 4. Stream parser:
    // (a) BOM-prefixed comment passes cleanly
    const bomStream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([0xef, 0xbb, 0xbf]))
        c.enqueue(enc.encode(': keepalive\n\ndata: {"ok":true}\n\n'))
        c.close()
      },
    })
    const frames = []
    for await (const frame of parseSseStream(bomStream)) {
      frames.push(frame)
    }
    expect(frames).toEqual([{ kind: 'data', data: { ok: true } }])

    // (b) Single-chunk 270 KiB NDJSON line ending with '\n' is rejected immediately
    const singleChunkOversizedNdjson = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(`{"message":{"role":"assistant","content":"${'x'.repeat(270_000)}"},"done":false}\n`))
        c.close()
      },
    })
    await expect(
      (async () => {
        for await (const f of parseNdjsonStream(singleChunkOversizedNdjson, 'ollama')) {
          expect(f).toBeDefined()
        }
      })(),
    ).rejects.toMatchObject({ name: 'AiProviderError', code: 'MALFORMED_STREAM' })

    // (c) Schema-valid multi-line JSON SSE exceeding 256 KiB total rejects specifically via aggregate frame limit (not JSON syntax error)
    const bigPart = 'a'.repeat(140_000)
    const multiLineValidJsonOverflow = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(`data: {"parts":["${bigPart}",\n`))
        c.enqueue(enc.encode(`data: "${bigPart}"]}\n\n`))
        c.close()
      },
    })
    await expect(
      (async () => {
        for await (const frame of parseSseStream(multiLineValidJsonOverflow)) {
          expect(frame).toBeDefined()
        }
      })(),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AiProviderError &&
        err.code === 'MALFORMED_STREAM' &&
        err.message.includes('maximum bounded frame size'),
    )

    // 5. Internal unexpected errors never leak secret values in toErrorResponse
    const secretMarker = 'TOP-SECRET-CONNECTION-STRING-XYZ'
    const leakedAttempt = toErrorResponse(new Error(`pg crash with ${secretMarker}`))
    expect(leakedAttempt.status).toBe(500)
    expect(await leakedAttempt.text()).not.toContain(secretMarker)

    // 6. CLI scripts exit cleanly with code 1 on bad env / swallowed flags / malformed --age without leaking credentials
    const secretEnvMarker = 'SECRET-KEY-SHOULD-NOT-ECHO-123'
    const scriptPaths = [
      fileURLToPath(new URL('../../scripts/migrate.ts', import.meta.url)),
      fileURLToPath(new URL('../../scripts/backup.ts', import.meta.url)),
      fileURLToPath(new URL('../../scripts/restore.ts', import.meta.url)),
      fileURLToPath(new URL('../../scripts/owner-init.ts', import.meta.url)),
    ]
    for (const scriptPath of scriptPaths) {
      const cliArgs = scriptPath.endsWith('restore.ts') ? ['--archive', '--overwrite'] : []
      const cliRes = spawnSync(process.execPath, [scriptPath, ...cliArgs], {
        cwd: workRoot,
        env: {
          ...process.env,
          APP_URL: '',
          DATABASE_URL: '',
          BETTER_AUTH_SECRET: '',
          BACKUP_ENCRYPTION_KEY: secretEnvMarker,
          OWNER_PASSWORD: secretEnvMarker,
        },
        encoding: 'utf8',
        timeout: 10_000,
      })
      expect(cliRes.error).toBeUndefined()
      expect(cliRes.status).toBe(1)
      expect(cliRes.stderr.length).toBeGreaterThan(0)
      expect(cliRes.stderr).not.toContain(secretEnvMarker)
      expect(cliRes.stdout).not.toContain(secretEnvMarker)
    }

    const restoreFlagRes = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('../../scripts/restore.ts', import.meta.url)), '--archive', '--overwrite'],
      {
        cwd: workRoot,
        env: { ...process.env, BACKUP_ENCRYPTION_KEY: secretEnvMarker },
        encoding: 'utf8',
        timeout: 10_000,
      },
    )
    expect(restoreFlagRes.status).toBe(1)
    expect(restoreFlagRes.stderr).toContain('Flag --archive requires a value')
    expect(restoreFlagRes.stderr).not.toContain(secretEnvMarker)

    const badAgeInitRes = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('../../scripts/owner-init.ts', import.meta.url)), '--age', '30abc'],
      {
        cwd: workRoot,
        env: { ...process.env, OWNER_PASSWORD: secretEnvMarker },
        encoding: 'utf8',
        timeout: 10_000,
      },
    )
    expect(badAgeInitRes.status).toBe(1)
    expect(badAgeInitRes.stderr).toContain('Age must be a whole integer')
    expect(badAgeInitRes.stderr).not.toContain(secretEnvMarker)
  }, 30_000)
})
