import { randomUUID } from 'node:crypto'
import * as http from 'node:http'
import * as net from 'node:net'
import type { AddressInfo } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { POST as createOrListConversations } from '../../app/api/conversations/route.ts'
import { GET as streamGeneration } from '../../app/api/conversations/[conversationId]/generations/[attemptId]/stream/route.ts'
import { POST as postMessage } from '../../app/api/conversations/[conversationId]/messages/route.ts'
import { GET as healthGet } from '../../app/api/health/route.ts'
import { GET as getSettings, PATCH as updateSettings } from '../../app/api/settings/route.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools, createPool, getServerPool } from '../../lib/data/pool.ts'
import { CharacterRepo } from '../../lib/data/repositories/character-repo.ts'
import {
  GENERATION_FALLBACK_POLL_MS,
  subscribeGenerationUpdates,
} from '../../lib/generation/wakeup.ts'
import { runGeneration, setGenerationBackgroundRunner } from '../../lib/generation/worker.ts'
import { publishChannelSignal, resetRedisClientForTests, formatScopedChannel } from '../../lib/redis/client.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

interface UpstashRestFixture {
  url: string
  token: string
  publishedChannels: string[]
  publishedPayloads: string[]
  setFailAll: (fail: boolean) => void
  setChunkedSubscribe: (chunked: boolean) => void
  pushRawChunkedSignal: (channel: string, payload: string) => void
  close: () => Promise<void>
}

interface TcpRespFixture {
  url: string
  publishedChannels: string[]
  publishedPayloads: string[]
  dropAllClients: () => void
  close: () => Promise<void>
}

async function startUpstashRestFixture(): Promise<UpstashRestFixture> {
  const token = 'synthetic-upstash-fixture-token'
  const subscribers = new Map<string, Set<http.ServerResponse>>()
  const publishedChannels: string[] = []
  const publishedPayloads: string[] = []
  let failAll = false
  let chunkedSubscribe = false

  const server = http.createServer((req, res) => {
    if (failAll) {
      res.writeHead(503, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Fixture outage simulated' }))
      return
    }

    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unauthorized' }))
      return
    }

    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let parsed: unknown
      try {
        parsed = raw ? JSON.parse(raw) : []
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid JSON' }))
        return
      }

      if (req.url === '/subscribe') {
        const channels = Array.isArray(parsed) ? parsed.map(String) : []
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        })
        for (const ch of channels) {
          if (!subscribers.has(ch)) subscribers.set(ch, new Set())
          subscribers.get(ch)?.add(res)
          if (chunkedSubscribe) {
            res.write(': comment heartbeat\n\ndata: sub')
            setTimeout(() => res.write(`scribe,${ch},1\n\n`), 5)
          } else {
            res.write(`data: subscribe,${ch},1\n\n`)
          }
        }
        res.on('close', () => {
          for (const ch of channels) {
            subscribers.get(ch)?.delete(res)
          }
        })
        return
      }

      const cmd = Array.isArray(parsed) ? parsed.map(String) : []
      const op = cmd[0]?.toUpperCase()
      if (op === 'PING') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ result: 'PONG' }))
        return
      }

      if (op === 'PUBLISH') {
        const channel = cmd[1] ?? ''
        const payload = cmd[2] ?? ''
        publishedChannels.push(channel)
        publishedPayloads.push(payload)
        const targets = subscribers.get(channel) ?? new Set<http.ServerResponse>()
        for (const subRes of targets) {
          subRes.write(`data: message,${channel},${payload}\n\n`)
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ result: targets.size }))
        return
      }

      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: `Unsupported command: ${op}` }))
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    token,
    publishedChannels,
    publishedPayloads,
    setFailAll: (fail: boolean) => {
      failAll = fail
      if (fail) {
        for (const set of subscribers.values()) {
          for (const r of set) r.end()
          set.clear()
        }
      }
    },
    setChunkedSubscribe: (chunked: boolean) => {
      chunkedSubscribe = chunked
    },
    pushRawChunkedSignal: (channel: string, payload: string) => {
      const targets = subscribers.get(channel) ?? new Set<http.ServerResponse>()
      const full = `data: message,${channel},${payload}\n\n`
      const splitAt = Math.floor(full.length / 2)
      for (const subRes of targets) {
        subRes.write(full.slice(0, splitAt))
        setTimeout(() => subRes.write(full.slice(splitAt)), 10)
      }
    },
    close: async () => {
      for (const set of subscribers.values()) {
        for (const r of set) r.end()
        set.clear()
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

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

async function startTcpRespFixture(): Promise<TcpRespFixture> {
  const subscribers = new Map<string, Set<net.Socket>>()
  const sockets = new Set<net.Socket>()
  const publishedChannels: string[] = []
  const publishedPayloads: string[] = []

  const server = net.createServer((socket) => {
    sockets.add(socket)
    let buf = ''
    const subscribed = new Set<string>()

    socket.on('close', () => {
      sockets.delete(socket)
      for (const ch of subscribed) {
        subscribers.get(ch)?.delete(socket)
      }
    })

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
          for (const ch of cmd.slice(1)) {
            subscribed.add(ch)
            if (!subscribers.has(ch)) subscribers.set(ch, new Set())
            subscribers.get(ch)?.add(socket)
            socket.write(`*3\r\n${encodeRespBulk('subscribe')}${encodeRespBulk(ch)}:${subscribed.size}\r\n`)
          }
        } else if (op === 'UNSUBSCRIBE') {
          const targets = cmd.slice(1)
          for (const ch of targets) {
            subscribed.delete(ch)
            subscribers.get(ch)?.delete(socket)
            socket.write(`*3\r\n${encodeRespBulk('unsubscribe')}${encodeRespBulk(ch)}:${subscribed.size}\r\n`)
          }
        } else if (op === 'PUBLISH') {
          const ch = cmd[1] ?? ''
          const payload = cmd[2] ?? ''
          publishedChannels.push(ch)
          publishedPayloads.push(payload)
          const targets = subscribers.get(ch) ?? new Set<net.Socket>()
          for (const subSocket of targets) {
            subSocket.write(`*3\r\n${encodeRespBulk('message')}${encodeRespBulk(ch)}${encodeRespBulk(payload)}`)
          }
          socket.write(`:${targets.size}\r\n`)
        } else if (op === 'QUIT') {
          socket.write('+OK\r\n')
          socket.end()
        } else {
          socket.write(`-ERR unsupported ${op}\r\n`)
        }
      }
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const { port } = server.address() as AddressInfo

  return {
    url: `redis://127.0.0.1:${port}`,
    publishedChannels,
    publishedPayloads,
    dropAllClients: () => {
      for (const sock of sockets) sock.destroy()
      sockets.clear()
    },
    close: async () => {
      for (const sock of sockets) sock.destroy()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

async function startOllamaFixture(replyText: string) {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      if (req.url?.includes('/api/chat')) {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
        const parts = [replyText.slice(0, 12), replyText.slice(12)]
        res.write(JSON.stringify({ message: { role: 'assistant', content: parts[0] }, done: false }) + '\n')
        setTimeout(() => {
          res.write(JSON.stringify({ message: { role: 'assistant', content: parts[1] }, done: true }) + '\n')
          res.end()
        }, 35)
        return
      }
      res.writeHead(404)
      res.end()
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}

async function readSseStream(response: Response): Promise<Array<{ event: string; data: unknown }>> {
  const reader = response.body?.getReader()
  if (!reader) return []
  const decoder = new TextDecoder()
  let buffer = ''
  const events: Array<{ event: string; data: unknown }> = []

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const frames = buffer.split(/\r?\n\r?\n/)
    buffer = frames.pop() ?? ''

    for (const frame of frames) {
      if (!frame.trim() || frame.startsWith(':')) continue
      let eventName = 'message'
      let dataRaw = ''
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim()
        else if (line.startsWith('data:')) dataRaw += line.slice(5).trim()
      }
      if (dataRaw) {
        events.push({ event: eventName, data: JSON.parse(dataRaw) })
      }
    }
  }
  return events
}

describe('optional zero-cost Redis wakeup (TCP + Upstash REST) with PostgreSQL fail-open', () => {
  let fixture: PostgresFixture
  let pool: ReturnType<typeof createPool>
  let ownerId: string
  let cookie: string
  let characterId: string
  let pendingTasks: Promise<void>[] = []
  const closers: Array<() => Promise<void>> = []
  const savedEnv: Record<string, string | undefined> = {}

  beforeAll(async () => {
    for (const key of [
      'APP_URL',
      'DATABASE_URL',
      'BETTER_AUTH_SECRET',
      'HOSTED_REQUIRE_2FA',
      'REDIS_URL',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
    ]) {
      savedEnv[key] = process.env[key]
    }

    fixture = await createPostgresFixture()
    await runMigrations(fixture.url)

    process.env.APP_URL = 'http://127.0.0.1:3000'
    process.env.DATABASE_URL = fixture.url
    process.env.BETTER_AUTH_SECRET = 'synthetic-redis-integration-secret-at-least-32-chars'
    process.env.HOSTED_REQUIRE_2FA = 'false'
    delete process.env.REDIS_URL
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN

    clearAuthCache()
    await closeServerPools()
    pool = getServerPool(fixture.url)

    const env = readServerEnvironment(process.env)
    const seeded = await initializeOwner(env, {
      email: 'owner-redis@synthetic.local',
      password: 'synthetic-password-1234',
      name: 'Redis Test Owner',
      age: 26,
      twoFactorEnforced: false,
    })
    ownerId = seeded.owner.id

    const auth = getAuth(env)
    const signInRes = await auth.handler(
      new Request(`${env.appUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.appUrl },
        body: JSON.stringify({ email: 'owner-redis@synthetic.local', password: 'synthetic-password-1234' }),
      }),
    )
    const match = /(?:__Secure-)?better-auth\.session_token=[^;]+/.exec(signInRes.headers.get('set-cookie') ?? '')
    cookie = match?.[0] ?? ''

    const characters = await CharacterRepo.list(pool, ownerId)
    characterId = characters[0].id
  }, 120_000)

  afterEach(async () => {
    await Promise.allSettled(pendingTasks)
    pendingTasks = []
    setGenerationBackgroundRunner(null)
    await resetRedisClientForTests()
    delete process.env.REDIS_URL
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN

    while (closers.length > 0) {
      const fn = closers.pop()
      if (fn) await fn()
    }
  })

  afterAll(async () => {
    setGenerationBackgroundRunner(null)
    await resetRedisClientForTests()
    clearAuthCache()
    await closeServerPools()
    await fixture?.close()
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  it('reports disabled when unconfigured and stays ready/fail-open in /api/health', async () => {
    const disabledRes = await healthGet()
    expect(disabledRes.status).toBe(200)
    const disabledBody = (await disabledRes.json()) as { ok: boolean; checks: { redis: string } }
    expect(disabledBody.ok).toBe(true)
    expect(disabledBody.checks.redis).toBe('disabled')

    const upstash = await startUpstashRestFixture()
    closers.push(upstash.close)
    process.env.UPSTASH_REDIS_REST_URL = upstash.url
    process.env.UPSTASH_REDIS_REST_TOKEN = upstash.token

    const readyRes = await healthGet()
    expect(readyRes.status).toBe(200)
    const readyBody = (await readyRes.json()) as { ok: boolean; checks: { redis: string } }
    expect(readyBody.ok).toBe(true)
    expect(readyBody.checks.redis).toBe('ready')

    upstash.setFailAll(true)
    const degradedRes = await healthGet()
    expect(degradedRes.status).toBe(200)
    const degradedText = await degradedRes.text()
    expect(degradedText).not.toContain(upstash.token)
    expect(JSON.parse(degradedText)).toMatchObject({
      ok: true,
      checks: { db: 'ready', redis: 'degraded' },
    })
  })

  it('delivers opaque TCP RESP2 pub/sub signals without exposing secrets or message payloads', async () => {
    const tcpRedis = await startTcpRespFixture()
    closers.push(tcpRedis.close)
    process.env.REDIS_URL = tcpRedis.url

    const env = readServerEnvironment(process.env)
    const healthRes = await healthGet()
    expect((await healthRes.json()).checks.redis).toBe('ready')

    let wokeCount = 0
    let degradedCount = 0
    const sub = await subscribeGenerationUpdates(
      env,
      'attempt-tcp-1',
      () => {
        wokeCount += 1
      },
      () => {
        degradedCount += 1
      },
    )
    expect(sub.active).toBe(true)

    const published = await publishChannelSignal(env, 'gen:attempt-tcp-1', 'wake')
    expect(published).toBe(true)

    await new Promise((r) => setTimeout(r, 80))
    expect(wokeCount).toBeGreaterThanOrEqual(1)

    // Mid-stream TCP drop must notify onDegraded cleanly so SSE streams drop back to 200ms polling.
    tcpRedis.dropAllClients()
    await new Promise((r) => setTimeout(r, 60))
    expect(degradedCount).toBeGreaterThanOrEqual(1)
    await sub.close()

    expect(tcpRedis.publishedChannels[0]).toMatch(/^mdd:[0-9a-f]{16}:gen:attempt-tcp-1$/)
    expect(tcpRedis.publishedChannels[0]).not.toContain(env.authSecret)
    expect(tcpRedis.publishedPayloads[0]).toBe('wake')
  })

  it('handles Upstash SSE partial chunk frames cleanly without dropping wakes', async () => {
    const upstash = await startUpstashRestFixture()
    closers.push(upstash.close)
    upstash.setChunkedSubscribe(true)
    process.env.UPSTASH_REDIS_REST_URL = upstash.url
    process.env.UPSTASH_REDIS_REST_TOKEN = upstash.token

    const env = readServerEnvironment(process.env)
    let wokeCount = 0
    const sub = await subscribeGenerationUpdates(env, 'attempt-chunk-1', () => {
      wokeCount += 1
    })
    expect(sub.active).toBe(true)

    await new Promise((r) => setTimeout(r, 40))
    upstash.pushRawChunkedSignal(formatScopedChannel(env.authSecret, 'gen:attempt-chunk-1'), 'wake')
    await new Promise((r) => setTimeout(r, 80))
    const published = await publishChannelSignal(env, 'gen:attempt-chunk-1', 'wake')
    expect(published).toBe(true)
    await new Promise((r) => setTimeout(r, 80))
    await sub.close()

    expect(wokeCount).toBeGreaterThanOrEqual(2)
  })

  it('streams SSE completions identically via Upstash REST wakeup and fails open when Redis is unreachable', async () => {
    const ollama = await startOllamaFixture('Candlelight warms the blush ledger cleanly.')
    closers.push(ollama.close)

    const upstash = await startUpstashRestFixture()
    closers.push(upstash.close)

    const env = readServerEnvironment(process.env)
    const currentSettingsRes = await getSettings(
      new Request(`${env.appUrl}/api/settings`, { headers: { cookie } }),
    )
    expect(currentSettingsRes.status).toBe(200)
    const currentSettingsJson = (await currentSettingsRes.json()) as { settings: { revision: number } }

    const patchSettingsRes = await updateSettings(
      new Request(`${env.appUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', origin: env.appUrl, cookie },
        body: JSON.stringify({
          activeProvider: 'ollama',
          ollamaBaseUrl: ollama.url,
          ollamaModel: 'llama3.2',
          openrouterModel: null,
          openrouterEnabled: false,
          openrouterPrepaidCap: '0.000000',
          revision: currentSettingsJson.settings.revision,
        }),
      }),
    )
    expect(patchSettingsRes.status).toBe(200)

    const convRes = await createOrListConversations(
      new Request(`${env.appUrl}/api/conversations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.appUrl, cookie },
        body: JSON.stringify({
          characterId,
          title: 'Redis Wakeup Thread',
          scene: {
            title: 'Conservatory',
            setting: 'Rain on the tall glass panes.',
            userRole: 'Partner',
            intensity: 1,
          },
        }),
      }),
    )
    expect(convRes.status).toBe(201)
    const convBody = (await convRes.json()) as { conversation: { id: string } }
    const conversationId = convBody.conversation.id

    // Pass 1: Healthy Upstash REST wakeup enabled
    process.env.UPSTASH_REDIS_REST_URL = upstash.url
    process.env.UPSTASH_REDIS_REST_TOKEN = upstash.token
    setGenerationBackgroundRunner((task) => {
      pendingTasks.push(task())
    })

    const send1Res = await postMessage(
      new Request(`${env.appUrl}/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.appUrl, cookie },
        body: JSON.stringify({
          content: 'Secret prompt text MUST NEVER touch Redis',
          clientRequestId: randomUUID(),
        }),
      }),
      { params: Promise.resolve({ conversationId }) },
    )
    expect(send1Res.status).toBe(202)
    const send1Body = (await send1Res.json()) as { attempt: { id: string } }

    const sse1Res = await streamGeneration(
      new Request(`${env.appUrl}/api/conversations/${conversationId}/generations/${send1Body.attempt.id}/stream`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ conversationId, attemptId: send1Body.attempt.id }) },
    )
    const events1 = await readSseStream(sse1Res)
    expect(events1.some((e) => e.event === 'completed')).toBe(true)
    expect(upstash.publishedChannels.some((c) => c.endsWith(`:gen:${send1Body.attempt.id}`))).toBe(true)
    expect(JSON.stringify(upstash.publishedPayloads)).not.toContain('Candlelight')
    expect(JSON.stringify(upstash.publishedPayloads)).not.toContain('Secret prompt text')

    // Pass 2: Simulate complete Redis outage -> must fall back cleanly to Postgres polling and succeed
    upstash.setFailAll(true)
    await resetRedisClientForTests()

    const send2Res = await postMessage(
      new Request(`${env.appUrl}/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.appUrl, cookie },
        body: JSON.stringify({
          content: 'Second prompt when Redis is down',
          clientRequestId: randomUUID(),
        }),
      }),
      { params: Promise.resolve({ conversationId }) },
    )
    expect(send2Res.status).toBe(202)
    const send2Body = (await send2Res.json()) as { attempt: { id: string } }
    expect(GENERATION_FALLBACK_POLL_MS).toBe(200)

    const sse2Res = await streamGeneration(
      new Request(`${env.appUrl}/api/conversations/${conversationId}/generations/${send2Body.attempt.id}/stream`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ conversationId, attemptId: send2Body.attempt.id }) },
    )
    const events2 = await readSseStream(sse2Res)
    const completed2 = events2.find((e) => e.event === 'completed') as
      | { event: string; data: { assistantMessage: { content: string } | null } }
      | undefined
    expect(completed2?.data.assistantMessage?.content).toBe('Candlelight warms the blush ledger cleanly.')

    // Silence unused-import warning guard when runGeneration isn't invoked directly.
    expect(typeof runGeneration).toBe('function')
  })
})
