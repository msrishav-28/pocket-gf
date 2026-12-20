import { after } from 'next/server'
import type { Pool, PoolClient } from 'pg'
import { streamOllamaChat } from '../ai/ollama-adapter.ts'
import { streamOpenRouterChat } from '../ai/openrouter-adapter.ts'
import { buildConversationPrompt } from '../ai/prompt-builder.ts'
import { AiProviderError, type StreamChunk, type StreamUsage } from '../ai/types.ts'
import { CharacterRepo } from '../data/repositories/character-repo.ts'
import { ConversationRepo } from '../data/repositories/conversation-repo.ts'
import { GenerationRepo } from '../data/repositories/generation-repo.ts'
import { MemoryRepo } from '../data/repositories/memory-repo.ts'
import { MessageRepo } from '../data/repositories/message-repo.ts'
import { notifyGenerationUpdateFromEnv } from './wakeup.ts'
import { SettingsRepo } from '../data/repositories/settings-repo.ts'
import { withTransaction } from '../data/transaction.ts'
import {
  DomainError,
  IdSchema,
  parseInput,
  type GenerationAttemptRecord,
  type MessageRecord,
  type ProviderSettingsRecord,
} from '../domain/contracts.ts'
import {
  computeOpenRouterReserveAmount,
  microsToMoney,
  moneyToMicros,
  resolveExplicitProviderAndModel,
} from './send-service.ts'

export const GENERATION_DEADLINE_MS = 180_000
export const DEFAULT_LEASE_DURATION_MS = 45_000
export const DEFAULT_FLUSH_INTERVAL_MS = 350
export const MAX_GENERATION_CONTENT_CHARS = 64_000

export type BackgroundTaskRunner = (task: () => Promise<void>) => void

let testBackgroundRunner: BackgroundTaskRunner | null = null

export function setGenerationBackgroundRunner(runner: BackgroundTaskRunner | null): void {
  testBackgroundRunner = runner
}

export interface GenerationWorkerOptions {
  readonly pool: Pool
  readonly ownerId: string
  readonly attemptId: string
  readonly openRouterApiKey?: string
  readonly openRouterBaseUrl?: string
  readonly deadlineMs?: number
  readonly leaseDurationMs?: number
  readonly flushIntervalMs?: number
  readonly now?: () => number
  readonly signal?: AbortSignal
}

export interface GenerationWorkerResult {
  readonly status: 'completed' | 'failed' | 'interrupted' | 'cancelled' | 'skipped'
  readonly attempt: GenerationAttemptRecord | null
  readonly assistantMessage: MessageRecord | null
}

async function getOpenSpendReservation(
  db: Pool | PoolClient,
  ownerId: string,
  attemptId: string,
): Promise<string | null> {
  const res = await db.query<{ entry_type: string; amount_numeric: string }>(
    `SELECT entry_type, amount_numeric::text
     FROM spend_ledger
     WHERE owner_id = $1 AND generation_attempt_id = $2
     ORDER BY id ASC`,
    [ownerId, attemptId],
  )
  let reserved: string | null = null
  for (const row of res.rows) {
    if (row.entry_type === 'reserve') reserved = row.amount_numeric
    if (row.entry_type === 'settle' || row.entry_type === 'release') return null
  }
  return reserved
}

async function releaseOpenRouterReservationIfOpen(
  pool: Pool,
  ownerId: string,
  attemptId: string,
  note: string,
): Promise<void> {
  const openReservation = await getOpenSpendReservation(pool, ownerId, attemptId)
  if (!openReservation) return
  try {
    await SettingsRepo.releaseOpenRouterSpend(pool, ownerId, attemptId, note)
  } catch (error) {
    if (error instanceof DomainError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) {
      return
    }
    throw error
  }
}

function buildOpenRouterSpendPolicy(settings: ProviderSettingsRecord, openReservationUsd: string | null) {
  const capUsd = Number(settings.openrouterPrepaidCap)
  const currentSpentMicros = moneyToMicros(settings.openrouterSpent)
  const reservedMicros = openReservationUsd ? moneyToMicros(openReservationUsd) : 0n
  const spentBeforeThisAttemptMicros =
    currentSpentMicros > reservedMicros ? currentSpentMicros - reservedMicros : 0n

  return {
    enabled: settings.openrouterEnabled,
    prepaidCapUsd: capUsd,
    spentUsd: Number(microsToMoney(spentBeforeThisAttemptMicros)),
    estimatedMaxRequestCostUsd: openReservationUsd ? Number(openReservationUsd) : undefined,
    allowAutoTopUp: false,
  }
}

function formatSettledCost(
  usage: StreamUsage | undefined,
  reservedUsd: string | null,
  hasOutput: boolean,
): string | null {
  if (usage?.costUsd !== undefined && Number.isFinite(usage.costUsd) && usage.costUsd >= 0) {
    return usage.costUsd.toFixed(6)
  }
  if (reservedUsd !== null) {
    return hasOutput ? reservedUsd : '0.000000'
  }
  return null
}

function createDeadlineAbortScope(deadlineMs: number, externalSignal?: AbortSignal) {
  const controller = new AbortController()
  let deadlineExceeded = false

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason)
  }

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason)
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    deadlineExceeded = true
    controller.abort(new DOMException('Generation deadline exceeded', 'TimeoutError'))
  }, deadlineMs)

  return {
    signal: controller.signal,
    abort: () => controller.abort(),
    didExceedDeadline: () => deadlineExceeded,
    dispose: () => {
      clearTimeout(timer)
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort)
      }
    },
  }
}

export async function runGeneration(options: GenerationWorkerOptions): Promise<GenerationWorkerResult> {
  const ownerId = parseInput(IdSchema, options.ownerId)
  const attemptId = parseInput(IdSchema, options.attemptId)
  const deadlineMs = options.deadlineMs ?? GENERATION_DEADLINE_MS
  const leaseDurationMs = options.leaseDurationMs ?? DEFAULT_LEASE_DURATION_MS
  const flushIntervalMs = options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS
  const now = options.now ?? (() => Date.now())

  if (!Number.isFinite(deadlineMs) || deadlineMs <= 0) {
    throw new DomainError('INVALID_INPUT', 'deadlineMs must be positive.', ['deadlineMs'])
  }

  const leased = await GenerationRepo.acquireLease(options.pool, ownerId, attemptId, leaseDurationMs)
  if (!leased) {
    await releaseOpenRouterReservationIfOpen(
      options.pool,
      ownerId,
      attemptId,
      'Released reservation for unstarted or cancelled attempt',
    )
    return { status: 'skipped', attempt: null, assistantMessage: null }
  }

  let accumulated = ''
  let abortedForDeletionOrCancel = false
  const deadlineScope = createDeadlineAbortScope(deadlineMs, options.signal)
  const startedAtMs = now()
  const deadlineAtMs = startedAtMs + deadlineMs
  const heartbeatIntervalMs = Math.max(5_000, Math.floor(leaseDurationMs / 3))
  const leaseHeartbeat = setInterval(() => {
    void GenerationRepo.renewLease(options.pool, ownerId, attemptId, leaseDurationMs)
      .then((renewed) => {
        if (!renewed) {
          deadlineScope.abort()
        }
      })
      .catch(() => {
        deadlineScope.abort()
      })
  }, heartbeatIntervalMs)
  leaseHeartbeat.unref?.()

  try {
    const deleted = await ConversationRepo.isDeleted(options.pool, ownerId, leased.conversationId)
    if (deleted) {
      const cancelled = await GenerationRepo.failAttempt(options.pool, ownerId, attemptId, {
        status: 'cancelled',
        errorCode: 'DELETED',
        errorMessage: 'Conversation deleted before generation started.',
      })
      if (leased.provider === 'openrouter') {
        await releaseOpenRouterReservationIfOpen(options.pool, ownerId, attemptId, 'Conversation deleted')
      }
      await notifyGenerationUpdateFromEnv(attemptId)
      return { status: 'cancelled', attempt: cancelled, assistantMessage: null }
    }

    const conversation = await ConversationRepo.getById(options.pool, ownerId, leased.conversationId)
    if (!conversation) {
      const cancelled = await GenerationRepo.failAttempt(options.pool, ownerId, attemptId, {
        status: 'cancelled',
        errorCode: 'DELETED',
        errorMessage: 'Conversation no longer exists.',
      })
      if (leased.provider === 'openrouter') {
        await releaseOpenRouterReservationIfOpen(options.pool, ownerId, attemptId, 'Conversation missing')
      }
      await notifyGenerationUpdateFromEnv(attemptId)
      return { status: 'cancelled', attempt: cancelled, assistantMessage: null }
    }

    const character = await CharacterRepo.getById(options.pool, ownerId, conversation.characterId)
    if (!character) {
      const failed = await GenerationRepo.failAttempt(options.pool, ownerId, attemptId, {
        status: 'failed',
        errorCode: 'NOT_FOUND',
        errorMessage: 'Target character no longer exists.',
      })
      if (leased.provider === 'openrouter') {
        await releaseOpenRouterReservationIfOpen(options.pool, ownerId, attemptId, 'Character missing')
      }
      await notifyGenerationUpdateFromEnv(attemptId)
      return { status: 'failed', attempt: failed, assistantMessage: null }
    }

    const [approvedMemories, historyPage, settings, openReservation] = await Promise.all([
      MemoryRepo.listApprovedForPrompt(options.pool, ownerId, conversation.id),
      MessageRepo.listByConversation(options.pool, ownerId, conversation.id, { limit: 100 }),
      SettingsRepo.getSettings(options.pool, ownerId, {
        defaultOllamaBaseUrl: process.env.OLLAMA_BASE_URL,
      }),
      leased.provider === 'openrouter' ? getOpenSpendReservation(options.pool, ownerId, attemptId) : Promise.resolve(null),
    ])

    const builtPrompt = buildConversationPrompt({
      conversationId: conversation.id,
      character,
      scene: conversation.scene,
      memories: approvedMemories,
      history: historyPage.items,
    })

    const remainingTimeoutMs = Math.max(1, deadlineAtMs - now())
    const stream: AsyncGenerator<StreamChunk, void, undefined> =
      leased.provider === 'ollama'
        ? streamOllamaChat({
            baseUrl: settings.ollamaBaseUrl,
            model: leased.model,
            messages: builtPrompt.messages,
            timeoutMs: remainingTimeoutMs,
            signal: deadlineScope.signal,
          })
        : streamOpenRouterChat({
            apiKey: options.openRouterApiKey,
            baseUrl: options.openRouterBaseUrl,
            providerName: settings.openrouterProvider,
            model: leased.model,
            messages: builtPrompt.messages,
            spendPolicy: buildOpenRouterSpendPolicy(settings, openReservation),
            timeoutMs: remainingTimeoutMs,
            signal: deadlineScope.signal,
          })

    let lastFlushMs = now()
    let lastFlushedLen = 0
    let finalUsage: StreamUsage | undefined

    for await (const chunk of stream) {
      if (now() >= deadlineAtMs || deadlineScope.didExceedDeadline()) {
        throw new AiProviderError('TIMEOUT', leased.provider, 'Generation exceeded 180s execution deadline.')
      }

      if (chunk.usage !== undefined) {
        finalUsage = chunk.usage
      }

      if (chunk.delta) {
        const remainingRoom = MAX_GENERATION_CONTENT_CHARS - accumulated.length
        if (remainingRoom > 0) {
          accumulated += chunk.delta.slice(0, remainingRoom)
        }
      }

      const currentMs = now()
      const shouldFlush =
        accumulated.length > lastFlushedLen &&
        (currentMs - lastFlushMs >= flushIntervalMs || accumulated.length - lastFlushedLen >= 256 || chunk.done)

      if (shouldFlush) {
        const flushed = await GenerationRepo.flushPartialContent(
          options.pool,
          ownerId,
          attemptId,
          accumulated,
          leaseDurationMs,
        )
        if (!flushed) {
          abortedForDeletionOrCancel = true
          deadlineScope.abort()
          if (leased.provider === 'openrouter') {
            await releaseOpenRouterReservationIfOpen(
              options.pool,
              ownerId,
              attemptId,
              'Generation cancelled or conversation deleted mid-stream',
            )
          }
          const latest = await GenerationRepo.getById(options.pool, ownerId, leased.conversationId, attemptId)
          await notifyGenerationUpdateFromEnv(attemptId)
          return { status: 'cancelled', attempt: latest, assistantMessage: null }
        }
        await notifyGenerationUpdateFromEnv(attemptId)
        lastFlushMs = currentMs
        lastFlushedLen = accumulated.length
      }
    }

    if (now() >= deadlineAtMs || deadlineScope.didExceedDeadline()) {
      throw new AiProviderError('TIMEOUT', leased.provider, 'Generation exceeded 180s execution deadline.')
    }

    if (!accumulated.trim()) {
      throw new AiProviderError('MALFORMED_STREAM', leased.provider, 'Provider completed without generating text.')
    }

    const settledCost = leased.provider === 'openrouter'
      ? formatSettledCost(finalUsage, openReservation, accumulated.trim().length > 0)
      : null

    const completed = await withTransaction(options.pool, async (client) => {
      const result = await GenerationRepo.completeAttempt(client, ownerId, attemptId, {
        content: accumulated,
        cost: settledCost,
      })

      if (leased.provider === 'openrouter') {
        const openRes = await getOpenSpendReservation(client, ownerId, attemptId)
        if (openRes !== null) {
          await SettingsRepo.settleOpenRouterSpend(
            client,
            ownerId,
            attemptId,
            settledCost ?? '0.000000',
            'Generation completed',
          )
        }
      }

      return result
    })

    await notifyGenerationUpdateFromEnv(attemptId)

    return {
      status: 'completed',
      attempt: completed.attempt,
      assistantMessage: completed.assistantMessage,
    }
  } catch (error) {
    if (
      abortedForDeletionOrCancel ||
      (error instanceof DomainError && error.code === 'DELETED') ||
      (await ConversationRepo.isDeleted(options.pool, ownerId, leased.conversationId).catch(() => false))
    ) {
      if (leased.provider === 'openrouter') {
        await releaseOpenRouterReservationIfOpen(options.pool, ownerId, attemptId, 'Conversation deleted before commit')
      }
      await notifyGenerationUpdateFromEnv(attemptId)
      return { status: 'cancelled', attempt: null, assistantMessage: null }
    }

    const isTimeout =
      deadlineScope.didExceedDeadline() ||
      (error instanceof AiProviderError && error.code === 'TIMEOUT') ||
      now() >= deadlineAtMs

    const errorCode =
      error instanceof AiProviderError
        ? error.code
        : error instanceof DomainError
          ? error.code
          : 'PROVIDER_UNAVAILABLE'

    const safeMessage =
      error instanceof AiProviderError || error instanceof DomainError
        ? error.message.slice(0, 900)
        : 'Generation failed unexpectedly.'

    const targetStatus: 'interrupted' | 'failed' = isTimeout ? 'interrupted' : 'failed'

    const updated = await GenerationRepo.failAttempt(options.pool, ownerId, attemptId, {
      status: targetStatus,
      errorCode: isTimeout ? 'TIMEOUT' : errorCode,
      errorMessage: safeMessage,
      partialContent: accumulated,
    })

    if (leased.provider === 'openrouter') {
      await releaseOpenRouterReservationIfOpen(
        options.pool,
        ownerId,
        attemptId,
        `Released reservation after ${targetStatus} generation`,
      )
    }

    await notifyGenerationUpdateFromEnv(attemptId)

    return {
      status: targetStatus,
      attempt: updated,
      assistantMessage: null,
    }
  } finally {
    clearInterval(leaseHeartbeat)
    deadlineScope.dispose()
  }
}

export function scheduleGeneration(options: GenerationWorkerOptions): void {
  const task = async () => {
    await runGeneration(options)
  }

  if (testBackgroundRunner) {
    testBackgroundRunner(task)
    return
  }

  after(task)
}

export interface RetryGenerationParams {
  readonly pool: Pool
  readonly ownerId: string
  readonly conversationId: string
  readonly attemptId: string
  readonly openRouterApiKey?: string
  readonly estimatedOpenRouterCost?: string | number
}

export async function retryGeneration(
  params: RetryGenerationParams,
): Promise<{ attempt: GenerationAttemptRecord; spendReserved: boolean; reservedAmount: string | null }> {
  const ownerId = parseInput(IdSchema, params.ownerId)
  const conversationId = parseInput(IdSchema, params.conversationId)
  const attemptId = parseInput(IdSchema, params.attemptId)

  return withTransaction(params.pool, async (client) => {
    const settings = await SettingsRepo.getLockedSettings(client, ownerId, {
      defaultOllamaBaseUrl: process.env.OLLAMA_BASE_URL,
    })
    const selection = resolveExplicitProviderAndModel(settings, params.openRouterApiKey)

    const retryAttempt = await GenerationRepo.createRetryAttempt(client, ownerId, conversationId, attemptId, {
      provider: selection.provider,
      model: selection.model,
    })

    let spendReserved = false
    let reservedAmount: string | null = null

    if (selection.provider === 'openrouter') {
      reservedAmount = computeOpenRouterReserveAmount(settings, params.estimatedOpenRouterCost)
      await SettingsRepo.reserveOpenRouterSpend(
        client,
        ownerId,
        retryAttempt.id,
        reservedAmount,
        'Pre-flight OpenRouter retry reservation',
      )
      spendReserved = true
    }

    return {
      attempt: retryAttempt,
      spendReserved,
      reservedAmount,
    }
  })
}
