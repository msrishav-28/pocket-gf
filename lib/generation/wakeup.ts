import { readServerEnvironment, type ServerEnvironment } from '../config/environment.ts'
import { publishChannelSignal, subscribeChannelSignals, type RedisSubscriptionHandle } from '../redis/client.ts'

export const GENERATION_FALLBACK_POLL_MS = 200
export const GENERATION_RECONCILE_POLL_MS = 2000

export function getGenerationChannelSuffix(attemptId: string): string {
  return `gen:${attemptId}`
}

export async function notifyGenerationUpdate(
  env: ServerEnvironment,
  attemptId: string,
): Promise<boolean> {
  if (env.redisMode === 'disabled') return false
  return publishChannelSignal(env, getGenerationChannelSuffix(attemptId), 'wake')
}

export async function notifyGenerationUpdateFromEnv(attemptId: string): Promise<void> {
  if (!process.env.REDIS_URL && !process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return
  }
  try {
    const env = readServerEnvironment(process.env)
    if (env.redisMode === 'disabled') return
    await notifyGenerationUpdate(env, attemptId)
  } catch {
    // Generation durability never fails on missing optional Redis configuration or transient Redis issues.
  }
}

export async function subscribeGenerationUpdates(
  env: ServerEnvironment,
  attemptId: string,
  onWake: () => void,
  onDegraded?: () => void,
  connectSignal?: AbortSignal,
): Promise<RedisSubscriptionHandle> {
  if (env.redisMode === 'disabled') {
    return {
      active: false,
      close: async () => {},
    }
  }
  return subscribeChannelSignals(env, getGenerationChannelSuffix(attemptId), onWake, onDegraded, connectSignal)
}
