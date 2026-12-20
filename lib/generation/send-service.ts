import type { Pool, PoolClient } from 'pg'
import {
  DomainError,
  IdSchema,
  MoneyAmountSchema,
  UserMessageSchema,
  parseInput,
  type GenerationAttemptRecord,
  type MessageRecord,
  type ProviderKind,
  type ProviderSettingsRecord,
} from '../domain/contracts.ts'
import { getPgError } from '../data/pool.ts'
import { withTransaction } from '../data/transaction.ts'
import { GenerationRepo } from '../data/repositories/generation-repo.ts'
import { MessageRepo } from '../data/repositories/message-repo.ts'
import { SettingsRepo } from '../data/repositories/settings-repo.ts'

export const DEFAULT_OPENROUTER_RESERVE_USD = '0.010000'

export interface ExplicitProviderSelection {
  readonly provider: ProviderKind
  readonly model: string
}

export interface EnqueueSendParams {
  readonly pool: Pool
  readonly ownerId: string
  readonly conversationId: string
  readonly clientRequestId: string
  readonly content: string
  readonly openRouterApiKey?: string
  readonly defaultOllamaBaseUrl?: string
  readonly estimatedOpenRouterCost?: string | number
}

export interface EnqueueSendResult {
  readonly userMessage: MessageRecord
  readonly attempt: GenerationAttemptRecord
  readonly deduplicated: boolean
  readonly spendReserved: boolean
  readonly reservedAmount: string | null
}

export function moneyToMicros(decimal: string): bigint {
  const [whole, frac = ''] = decimal.split('.')
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6))
}

export function microsToMoney(micros: bigint): string {
  const negative = micros < 0n
  const abs = negative ? -micros : micros
  const whole = abs / 1_000_000n
  const frac = (abs % 1_000_000n).toString().padStart(6, '0')
  return `${negative ? '-' : ''}${whole}.${frac}`
}

export function resolveExplicitProviderAndModel(
  settings: ProviderSettingsRecord,
  openRouterApiKey?: string,
): ExplicitProviderSelection {
  if (settings.activeProvider === 'ollama') {
    const model = settings.ollamaModel?.trim()
    if (!model) {
      throw new DomainError('UNAVAILABLE', 'No Ollama model is selected in provider settings.', ['ollamaModel'])
    }
    return { provider: 'ollama', model }
  }

  const model = settings.openrouterModel?.trim()
  if (!model) {
    throw new DomainError('UNAVAILABLE', 'No OpenRouter model is selected in provider settings.', ['openrouterModel'])
  }
  if (!openRouterApiKey?.trim()) {
    throw new DomainError('UNAVAILABLE', 'OpenRouter API key is not configured on the server.')
  }
  if (!settings.openrouterEnabled) {
    throw new DomainError('FORBIDDEN', 'Paid OpenRouter generation is disabled until configured and enabled.')
  }
  return { provider: 'openrouter', model }
}

export function computeOpenRouterReserveAmount(
  settings: ProviderSettingsRecord,
  estimatedCost?: string | number,
): string {
  const capMicros = moneyToMicros(settings.openrouterPrepaidCap)
  const spentMicros = moneyToMicros(settings.openrouterSpent)
  const remainingMicros = capMicros - spentMicros

  if (capMicros <= 0n || remainingMicros <= 0n) {
    throw new DomainError('SPEND_LIMIT_EXCEEDED', 'Prepaid OpenRouter spend limit exceeded or cap is zero.')
  }

  if (estimatedCost !== undefined) {
    const normalized = parseInput(MoneyAmountSchema, estimatedCost)
    const requestedMicros = moneyToMicros(normalized)
    if (requestedMicros <= 0n) {
      throw new DomainError('INVALID_INPUT', 'Estimated OpenRouter cost must be positive.', ['estimatedOpenRouterCost'])
    }
    if (requestedMicros > remainingMicros) {
      throw new DomainError('SPEND_LIMIT_EXCEEDED', 'Estimated request cost exceeds remaining OpenRouter prepaid cap.')
    }
    return normalized
  }

  const defaultMicros = moneyToMicros(DEFAULT_OPENROUTER_RESERVE_USD)
  if (remainingMicros < defaultMicros) {
    throw new DomainError(
      'SPEND_LIMIT_EXCEEDED',
      'Remaining OpenRouter prepaid cap is below the minimum request reservation.',
    )
  }
  return microsToMoney(defaultMicros)
}

async function findExistingIdempotentSend(
  clientOrPool: Pool | PoolClient,
  ownerId: string,
  conversationId: string,
  clientRequestId: string,
  content: string,
): Promise<EnqueueSendResult | null> {
  const existingMsgRes = await clientOrPool.query<{ id: string; conversation_id: string; content: string }>(
    `SELECT id::text, conversation_id::text, content
     FROM messages
     WHERE owner_id = $1 AND client_request_id = $2`,
    [ownerId, clientRequestId],
  )
  const row = existingMsgRes.rows[0]
  if (!row) return null

  if (row.conversation_id !== conversationId || row.content !== content) {
    throw new DomainError(
      'IDEMPOTENCY_CONFLICT',
      'clientRequestId was already used with a different message or conversation.',
      ['clientRequestId'],
    )
  }

  const userMessage = await MessageRepo.getById(clientOrPool, ownerId, row.id)
  if (!userMessage) return null

  const attemptRes = await clientOrPool.query<{ id: string }>(
    `SELECT id::text
     FROM generation_attempts
     WHERE owner_id = $1 AND user_message_id = $2
     ORDER BY id DESC
     LIMIT 1`,
    [ownerId, userMessage.id],
  )
  const attemptId = attemptRes.rows[0]?.id
  if (!attemptId) {
    throw new DomainError('CONFLICT', 'Original message exists without an associated generation attempt.')
  }
  const attempt = await GenerationRepo.getById(clientOrPool, ownerId, conversationId, attemptId)
  if (!attempt) {
    throw new DomainError('CONFLICT', 'Original message exists without an associated generation attempt.')
  }

  return {
    userMessage,
    attempt,
    deduplicated: true,
    spendReserved: false,
    reservedAmount: null,
  }
}

export async function enqueueSend(params: EnqueueSendParams): Promise<EnqueueSendResult> {
  const ownerId = parseInput(IdSchema, params.ownerId)
  const conversationId = parseInput(IdSchema, params.conversationId)
  const parsedMessage = parseInput(UserMessageSchema, {
    clientRequestId: params.clientRequestId,
    content: params.content,
  })

  try {
    return await withTransaction(params.pool, async (client) => {
      const existing = await findExistingIdempotentSend(
        client,
        ownerId,
        conversationId,
        parsedMessage.clientRequestId,
        parsedMessage.content,
      )
      if (existing) return existing

      const settings = await SettingsRepo.getLockedSettings(client, ownerId, {
        defaultOllamaBaseUrl: params.defaultOllamaBaseUrl ?? process.env.OLLAMA_BASE_URL,
      })
      const selection = resolveExplicitProviderAndModel(settings, params.openRouterApiKey)

      const enqueued = await GenerationRepo.enqueueSend(client, ownerId, conversationId, {
        clientRequestId: parsedMessage.clientRequestId,
        content: parsedMessage.content,
        provider: selection.provider,
        model: selection.model,
      })

      let spendReserved = false
      let reservedAmount: string | null = null

      if (!enqueued.deduplicated && selection.provider === 'openrouter') {
        reservedAmount = computeOpenRouterReserveAmount(settings, params.estimatedOpenRouterCost)
        await SettingsRepo.reserveOpenRouterSpend(
          client,
          ownerId,
          enqueued.attempt.id,
          reservedAmount,
          'Pre-flight OpenRouter send reservation',
        )
        spendReserved = true
      }

      return {
        userMessage: enqueued.userMessage,
        attempt: enqueued.attempt,
        deduplicated: enqueued.deduplicated,
        spendReserved,
        reservedAmount,
      }
    })
  } catch (error) {
    const pgErr = getPgError(error)
    if (pgErr?.code === '23505') {
      if (pgErr.constraint === 'generation_attempts_one_active_per_owner') {
        throw new DomainError('GENERATION_IN_PROGRESS', 'Another generation is already in progress.')
      }
      const existing = await withTransaction(params.pool, (client) =>
        findExistingIdempotentSend(
          client,
          ownerId,
          conversationId,
          parsedMessage.clientRequestId,
          parsedMessage.content,
        ),
      )
      if (existing) return existing
    }
    throw error
  }
}
