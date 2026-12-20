import { NextResponse } from 'next/server'
import { z } from 'zod'
import { streamOllamaChat } from '../../../../../lib/ai/ollama-adapter.ts'
import { streamOpenRouterChat } from '../../../../../lib/ai/openrouter-adapter.ts'
import { buildConversationPrompt } from '../../../../../lib/ai/prompt-builder.ts'
import { AiProviderError, type ChatMessage, type StreamUsage } from '../../../../../lib/ai/types.ts'
import { requireOwnerSession } from '../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../lib/data/pool.ts'
import { CharacterRepo } from '../../../../../lib/data/repositories/character-repo.ts'
import { ConversationRepo } from '../../../../../lib/data/repositories/conversation-repo.ts'
import { MemoryRepo } from '../../../../../lib/data/repositories/memory-repo.ts'
import { MessageRepo } from '../../../../../lib/data/repositories/message-repo.ts'
import { SettingsRepo } from '../../../../../lib/data/repositories/settings-repo.ts'
import { withTransaction } from '../../../../../lib/data/transaction.ts'
import {
  DomainError,
  IdSchema,
  MEMORY_CATEGORIES,
  MEMORY_SUGGESTION_STATUSES,
  MemorySuggestionSchema,
  parseInput,
  type MemorySuggestionInput,
  type MemorySuggestionStatus,
  type ProviderKind,
} from '../../../../../lib/domain/contracts.ts'
import { computeOpenRouterReserveAmount, resolveExplicitProviderAndModel } from '../../../../../lib/generation/send-service.ts'
import { toErrorResponse } from '../../../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

const StatusFilterSchema = z.enum(MEMORY_SUGGESTION_STATUSES)
const SuggestBodySchema = z.strictObject({
  maxSuggestions: z.number().int().min(1).max(5).optional(),
})
const SuggestionListSchema = z.array(MemorySuggestionSchema.omit({ generationAttemptId: true })).min(1).max(5)

interface RouteContext {
  params: Promise<{ conversationId: string }>
}

function extractSuggestionJson(rawText: string, provider: ProviderKind): MemorySuggestionInput[] {
  const trimmed = rawText.trim()
  if (!trimmed) {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Provider returned empty memory suggestion response.')
  }

  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed

  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Provider returned invalid JSON for memory suggestions.')
  }

  const rawArray =
    Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { suggestions?: unknown }).suggestions)
        ? (parsed as { suggestions: unknown[] }).suggestions
        : null

  if (!rawArray) {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Provider response did not include a suggestions array.')
  }

  const validated = SuggestionListSchema.safeParse(rawArray)
  if (!validated.success) {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Provider returned memory suggestions failing schema validation.')
  }

  return validated.data
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawId } = await context.params
    const conversationId = parseInput(IdSchema, rawId)

    const conversation = await ConversationRepo.getById(pool, session.ownerId, conversationId)
    if (!conversation) {
      throw new DomainError('NOT_FOUND', 'Conversation not found.')
    }

    const statusParam = new URL(request.url).searchParams.get('status')
    const status: MemorySuggestionStatus | undefined =
      statusParam !== null ? parseInput(StatusFilterSchema, statusParam) : undefined

    const suggestions = await MemoryRepo.listSuggestions(pool, session.ownerId, conversationId, status)
    return NextResponse.json({ conversationId, suggestions }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawId } = await context.params
    const conversationId = parseInput(IdSchema, rawId)

    let maxSuggestions = 3
    const rawBody = await request.text()
    if (rawBody.trim().length > 0) {
      let jsonBody: unknown
      try {
        jsonBody = JSON.parse(rawBody)
      } catch {
        throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
      }
      const parsedBody = parseInput(SuggestBodySchema, jsonBody)
      if (parsedBody.maxSuggestions !== undefined) {
        maxSuggestions = parsedBody.maxSuggestions
      }
    }

    const conversation = await ConversationRepo.getById(pool, session.ownerId, conversationId)
    if (!conversation) {
      throw new DomainError('NOT_FOUND', 'Conversation not found.')
    }

    const character = await CharacterRepo.getById(pool, session.ownerId, conversation.characterId)
    if (!character) {
      throw new DomainError('NOT_FOUND', 'Character not found.')
    }

    const activeAttempt = await pool.query<{ id: string }>(
      `SELECT id::text
       FROM generation_attempts
       WHERE owner_id = $1 AND status IN ('queued', 'streaming')
       LIMIT 1`,
      [session.ownerId],
    )
    if (activeAttempt.rows[0]) {
      throw new DomainError('GENERATION_IN_PROGRESS', 'Wait for the active reply to finish before generating memory suggestions.')
    }

    const settings = await SettingsRepo.getSettings(pool, session.ownerId, {
      defaultOllamaBaseUrl: env.ollamaBaseUrl,
    })
    const openRouterApiKey = env.openrouterApiKey?.trim() || process.env.OPENROUTER_API_KEY?.trim() || undefined
    const selection = resolveExplicitProviderAndModel(settings, openRouterApiKey)

    let standaloneReservationId: string | null = null
    let reservedAmount: string | null = null
    let settingsForStream = settings

    if (selection.provider === 'openrouter') {
      reservedAmount = computeOpenRouterReserveAmount(settings)
      const reservation = await SettingsRepo.reserveStandaloneOpenRouterSpend(
        pool,
        session.ownerId,
        reservedAmount,
        'Pre-flight memory suggestion reservation',
      )
      standaloneReservationId = reservation.ledgerEntry.id
      settingsForStream = reservation.settings
    }

    const [approvedMemories, historyPage] = await Promise.all([
      MemoryRepo.listApprovedForPrompt(pool, session.ownerId, conversationId),
      MessageRepo.listByConversation(pool, session.ownerId, conversationId, { limit: 30 }),
    ])

    const prompt = buildConversationPrompt({
      conversationId,
      character: {
        id: character.id,
        name: character.name,
        age: character.age,
        archetype: character.archetype,
        traits: character.traits,
        profile: character.profile,
      },
      scene: conversation.scene,
      memories: approvedMemories,
      history: historyPage.items,
    })

    const suggestionInstruction: ChatMessage = {
      role: 'user',
      content:
        `Review only the approved context and messages above for this conversation and propose 1 to ${maxSuggestions} ` +
        `concise candidate memories as JSON: {"suggestions":[{"category":...,"content":...,"emotionalWeight":1..100}]}. ` +
        `Allowed categories: ${MEMORY_CATEGORIES.join(', ')}. Return JSON only.`,
    }
    const messages: ChatMessage[] = [...prompt.messages, suggestionInstruction]

    let collectedText = ''
    let finalUsage: StreamUsage | undefined

    try {
      if (selection.provider === 'ollama') {
        const baseUrl = settings.ollamaBaseUrl || env.ollamaBaseUrl || 'http://127.0.0.1:11434'
        for await (const chunk of streamOllamaChat({
          baseUrl,
          model: selection.model,
          messages,
          signal: request.signal,
        })) {
          collectedText += chunk.delta
          if (chunk.usage) finalUsage = chunk.usage
        }
      } else {
        const openRouterBaseUrl = process.env.OPENROUTER_BASE_URL?.trim() || undefined
        const capNum = Number(settingsForStream.openrouterPrepaidCap)
        const priorSpentNum = Math.max(0, Number(settingsForStream.openrouterSpent) - Number(reservedAmount ?? '0'))
        for await (const chunk of streamOpenRouterChat({
          apiKey: openRouterApiKey,
          baseUrl: openRouterBaseUrl,
          providerName: settingsForStream.openrouterProvider,
          model: selection.model,
          messages,
          maxTokens: 1024,
          appUrl: env.appUrl,
          appTitle: 'Maison du Désir',
          signal: request.signal,
          spendPolicy: {
            enabled: settingsForStream.openrouterEnabled,
            prepaidCapUsd: capNum,
            spentUsd: priorSpentNum,
            estimatedMaxRequestCostUsd: reservedAmount ? Number(reservedAmount) : undefined,
            allowAutoTopUp: false,
          },
        })) {
          collectedText += chunk.delta
          if (chunk.usage) finalUsage = chunk.usage
        }
      }
    } catch (providerError: unknown) {
      if (standaloneReservationId !== null) {
        if (collectedText.trim().length > 0 && finalUsage?.costUsd !== undefined) {
          await SettingsRepo.settleStandaloneOpenRouterSpend(
            pool,
            session.ownerId,
            standaloneReservationId,
            finalUsage.costUsd.toFixed(6),
            'Memory suggestions partial stream failure',
          ).catch(() => {})
        } else {
          await SettingsRepo.releaseStandaloneOpenRouterSpend(
            pool,
            session.ownerId,
            standaloneReservationId,
            'Memory suggestions provider failure before completion',
          ).catch(() => {})
        }
      }
      throw providerError
    }

    if (selection.provider === 'openrouter' && standaloneReservationId !== null) {
      const settledAmount =
        finalUsage?.costUsd !== undefined && Number.isFinite(finalUsage.costUsd) && finalUsage.costUsd >= 0
          ? finalUsage.costUsd.toFixed(6)
          : reservedAmount ?? '0.000000'
      await SettingsRepo.settleStandaloneOpenRouterSpend(
        pool,
        session.ownerId,
        standaloneReservationId,
        settledAmount,
        'On-demand memory suggestion generation',
      )
    }

    const candidates = extractSuggestionJson(collectedText, selection.provider).slice(0, maxSuggestions)

    const suggestions = await withTransaction(pool, async (client) => {
      if (await ConversationRepo.isDeleted(client, session.ownerId, conversationId)) {
        throw new DomainError('DELETED', 'Conversation was deleted before suggestions could be saved.')
      }

      return MemoryRepo.createSuggestions(client, session.ownerId, conversationId, candidates)
    })

    return NextResponse.json({ conversationId, suggestions }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
