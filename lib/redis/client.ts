import { createHmac } from 'node:crypto'
import { Redis } from 'ioredis'
import type { ServerEnvironment } from '../config/environment.ts'

export type RedisHealthStatus = 'disabled' | 'ready' | 'degraded'

export interface RedisSubscriptionHandle {
  readonly active: boolean
  close(): Promise<void>
}

const REDIS_COMMAND_TIMEOUT_MS = 2500
const REDIS_COOLDOWN_MS = 15_000

interface RedisState {
  configKey: string | null
  publisher: Redis | null
  connectingPromise: Promise<Redis | null> | null
  degradedUntilMs: number
}

const state: RedisState = {
  configKey: null,
  publisher: null,
  connectingPromise: null,
  degradedUntilMs: 0,
}

function getConfigFingerprint(env: Pick<ServerEnvironment, 'redisMode' | 'redisUrl' | 'upstashRedisRestUrl' | 'upstashRedisRestToken' | 'authSecret'>): string {
  const raw = `${env.redisMode}|${env.redisUrl ?? ''}|${env.upstashRedisRestUrl ?? ''}|${env.upstashRedisRestToken ?? ''}`
  return createHmac('sha256', env.authSecret).update(raw).digest('hex').slice(0, 24)
}

export function deriveRedisNamespace(authSecret: string): string {
  return createHmac('sha256', authSecret).update('maison-du-desir:redis-ns:v1').digest('hex').slice(0, 16)
}

export function formatScopedChannel(authSecret: string, suffix: string): string {
  return `mdd:${deriveRedisNamespace(authSecret)}:${suffix}`
}

function isInCooldown(): boolean {
  return Date.now() < state.degradedUntilMs
}

function markDegraded(): void {
  state.degradedUntilMs = Date.now() + REDIS_COOLDOWN_MS
}

function clearDegraded(): void {
  state.degradedUntilMs = 0
}

function syncStateConfig(fingerprint: string): void {
  if (state.configKey === fingerprint) return
  if (state.publisher) {
    try {
      state.publisher.disconnect()
    } catch {
      // Ignore stale disconnect errors while rotating client config.
    }
    state.publisher = null
  }
  state.configKey = fingerprint
  state.connectingPromise = null
  state.degradedUntilMs = 0
}

function createTcpClient(redisUrl: string): Redis {
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    enableReadyCheck: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: REDIS_COMMAND_TIMEOUT_MS,
    commandTimeout: REDIS_COMMAND_TIMEOUT_MS,
    retryStrategy: () => null,
  })
  // Attach an error handler so ioredis never crashes Node with unhandled error events.
  client.on('error', () => {
    markDegraded()
  })
  return client
}

async function getReadyTcpPublisher(env: ServerEnvironment): Promise<Redis | null> {
  if (env.redisMode !== 'tcp' || !env.redisUrl) return null
  const fingerprint = getConfigFingerprint(env)
  syncStateConfig(fingerprint)

  if (state.publisher?.status === 'ready') {
    return state.publisher
  }

  if (state.connectingPromise) {
    return state.connectingPromise
  }

  const redisUrl = env.redisUrl
  const connectPromise = (async (): Promise<Redis | null> => {
    if (!state.publisher || state.publisher.status === 'end') {
      state.publisher = createTcpClient(redisUrl)
    }

    const client = state.publisher
    if (client.status === 'ready') {
      return client
    }

    if (client.status === 'wait') {
      await client.connect()
      return client
    }

    if (client.status === 'connecting' || client.status === 'connect') {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup()
          reject(new Error('Redis TCP connection timed out.'))
        }, REDIS_COMMAND_TIMEOUT_MS)
        const onReady = () => {
          cleanup()
          resolve()
        }
        const onError = (err: Error) => {
          cleanup()
          reject(err)
        }
        const cleanup = () => {
          clearTimeout(timer)
          client.off('ready', onReady)
          client.off('error', onError)
        }
        client.once('ready', onReady)
        client.once('error', onError)
      })
      return client
    }

    return null
  })().finally(() => {
    if (state.connectingPromise === connectPromise) {
      state.connectingPromise = null
    }
  })

  state.connectingPromise = connectPromise
  return connectPromise
}

async function callUpstashRestCommand(
  baseUrl: string,
  token: string,
  command: readonly (string | number)[],
): Promise<{ result?: unknown; error?: string }> {
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(REDIS_COMMAND_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Upstash REST status ${response.status}`)
  }

  return (await response.json()) as { result?: unknown; error?: string }
}

export async function pingRedis(env: ServerEnvironment): Promise<RedisHealthStatus> {
  if (env.redisMode === 'disabled') {
    return 'disabled'
  }

  try {
    if (env.redisMode === 'tcp') {
      const client = await getReadyTcpPublisher(env)
      if (!client) {
        markDegraded()
        return 'degraded'
      }
      const pong = await client.ping()
      if (pong === 'PONG') {
        clearDegraded()
        return 'ready'
      }
      markDegraded()
      return 'degraded'
    }

    if (env.redisMode === 'upstash-rest' && env.upstashRedisRestUrl && env.upstashRedisRestToken) {
      const payload = await callUpstashRestCommand(env.upstashRedisRestUrl, env.upstashRedisRestToken, ['PING'])
      if (payload.result === 'PONG' && !payload.error) {
        clearDegraded()
        return 'ready'
      }
      markDegraded()
      return 'degraded'
    }
  } catch {
    markDegraded()
    return 'degraded'
  }

  return 'degraded'
}

export async function publishChannelSignal(
  env: ServerEnvironment,
  channelSuffix: string,
  signalPayload = '1',
): Promise<boolean> {
  if (env.redisMode === 'disabled') {
    return false
  }

  const fingerprint = getConfigFingerprint(env)
  syncStateConfig(fingerprint)
  if (isInCooldown()) {
    return false
  }

  const channel = formatScopedChannel(env.authSecret, channelSuffix)

  try {
    if (env.redisMode === 'tcp') {
      const client = await getReadyTcpPublisher(env)
      if (!client) {
        markDegraded()
        return false
      }
      await client.publish(channel, signalPayload)
      clearDegraded()
      return true
    }

    if (env.redisMode === 'upstash-rest' && env.upstashRedisRestUrl && env.upstashRedisRestToken) {
      const payload = await callUpstashRestCommand(
        env.upstashRedisRestUrl,
        env.upstashRedisRestToken,
        ['PUBLISH', channel, signalPayload],
      )
      if (payload.error) {
        markDegraded()
        return false
      }
      clearDegraded()
      return true
    }
  } catch {
    markDegraded()
    return false
  }

  return false
}

export async function subscribeChannelSignals(
  env: ServerEnvironment,
  channelSuffix: string,
  onSignal: () => void,
  onDegraded?: () => void,
  connectSignal?: AbortSignal,
): Promise<RedisSubscriptionHandle> {
  if (env.redisMode === 'disabled' || isInCooldown() || connectSignal?.aborted) {
    return {
      active: false,
      close: async () => {},
    }
  }

  const channel = formatScopedChannel(env.authSecret, channelSuffix)

  if (env.redisMode === 'tcp' && env.redisUrl) {
    const subscriber = createTcpClient(env.redisUrl)
    let closed = false

    const cleanupSubscriber = async () => {
      if (closed) return
      closed = true
      connectSignal?.removeEventListener('abort', onConnectAbort)
      try {
        subscriber.removeAllListeners('message')
        subscriber.removeAllListeners('error')
        subscriber.removeAllListeners('close')
        if (subscriber.status === 'ready') {
          await subscriber.unsubscribe(channel).catch(() => {})
          await subscriber.quit().catch(() => subscriber.disconnect())
        } else {
          subscriber.disconnect()
        }
      } catch {
        try {
          subscriber.disconnect()
        } catch {
          // Ignore double-disconnect.
        }
      }
    }

    const onConnectAbort = () => {
      void cleanupSubscriber()
    }
    connectSignal?.addEventListener('abort', onConnectAbort, { once: true })

    try {
      await subscriber.connect()
      if (closed || connectSignal?.aborted) {
        await cleanupSubscriber()
        return { active: false, close: async () => {} }
      }
      await subscriber.subscribe(channel)
      if (closed || connectSignal?.aborted) {
        await cleanupSubscriber()
        return { active: false, close: async () => {} }
      }
      connectSignal?.removeEventListener('abort', onConnectAbort)
      subscriber.on('message', (incomingChannel) => {
        if (!closed && incomingChannel === channel) {
          onSignal()
        }
      })
      subscriber.on('error', () => {
        markDegraded()
        if (!closed) onDegraded?.()
      })
      subscriber.on('close', () => {
        if (!closed) onDegraded?.()
      })
      clearDegraded()
      return {
        active: true,
        close: cleanupSubscriber,
      }
    } catch {
      markDegraded()
      await cleanupSubscriber()
      return {
        active: false,
        close: async () => {},
      }
    }
  }

  if (env.redisMode === 'upstash-rest' && env.upstashRedisRestUrl && env.upstashRedisRestToken) {
    const abortController = new AbortController()
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
    let closed = false

    const onConnectAbort = () => {
      abortController.abort()
    }
    connectSignal?.addEventListener('abort', onConnectAbort, { once: true })
    const handshakeTimer = setTimeout(() => {
      abortController.abort(new DOMException('Redis REST subscribe handshake timed out', 'TimeoutError'))
    }, REDIS_COMMAND_TIMEOUT_MS)

    const closeRestStream = async () => {
      if (closed) return
      closed = true
      clearTimeout(handshakeTimer)
      connectSignal?.removeEventListener('abort', onConnectAbort)
      abortController.abort()
      if (reader) {
        try {
          await reader.cancel()
        } catch {
          // Stream reader already cancelled or released.
        }
      }
    }

    try {
      const response = await fetch(`${env.upstashRedisRestUrl}/subscribe`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.upstashRedisRestToken}`,
          Accept: 'text/event-stream',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([channel]),
        signal: abortController.signal,
      })
      clearTimeout(handshakeTimer)
      connectSignal?.removeEventListener('abort', onConnectAbort)

      if (!response.ok || !response.body) {
        markDegraded()
        await closeRestStream()
        return { active: false, close: async () => {} }
      }

      reader = response.body.getReader()
      const activeReader = reader
      const decoder = new TextDecoder()

      const pump = async () => {
        let buffer = ''
        try {
          while (!closed) {
            const { value, done } = await activeReader.read()
            if (done) {
              if (!closed) onDegraded?.()
              break
            }
            buffer += decoder.decode(value, { stream: true })
            const frames = buffer.split(/\r?\n\r?\n/)
            buffer = frames.pop() ?? ''

            for (const frame of frames) {
              const dataLines = frame
                .split(/\r?\n/)
                .filter((line) => line.startsWith('data:'))
                .map((line) => line.slice(5).trim())
              if (dataLines.length === 0) continue
              const joined = dataLines.join('\n')
              if (joined.startsWith('message,')) {
                onSignal()
              }
            }
          }
        } catch {
          if (!closed) {
            markDegraded()
            onDegraded?.()
          }
        }
      }

      void pump()
      clearDegraded()
      return {
        active: true,
        close: closeRestStream,
      }
    } catch {
      markDegraded()
      await closeRestStream()
      return { active: false, close: async () => {} }
    }
  }

  return { active: false, close: async () => {} }
}

export async function resetRedisClientForTests(): Promise<void> {
  if (state.publisher) {
    try {
      await state.publisher.quit().catch(() => state.publisher?.disconnect())
    } catch {
      state.publisher.disconnect()
    }
    state.publisher = null
  }
  state.configKey = null
  state.connectingPromise = null
  state.degradedUntilMs = 0
}
