import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../../lib/data/pool.ts'
import { GenerationRepo } from '../../../../../../lib/data/repositories/generation-repo.ts'
import { MessageRepo } from '../../../../../../lib/data/repositories/message-repo.ts'
import { DomainError, IdSchema, parseInput } from '../../../../../../lib/domain/contracts.ts'
import { retryGeneration, scheduleGeneration } from '../../../../../../lib/generation/worker.ts'
import { toErrorResponse } from '../../../../../../lib/http/errors.ts'

export const maxDuration = 240

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' } as const

interface RouteContext {
  params: Promise<{ conversationId: string; attemptId: string }>
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, attemptId: rawAttemptId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const attemptId = parseInput(IdSchema, rawAttemptId)

    await GenerationRepo.expireStaleLeases(pool, session.ownerId, conversationId)
    const attempt = await GenerationRepo.getById(pool, session.ownerId, conversationId, attemptId)
    if (!attempt) {
      throw new DomainError('NOT_FOUND', 'Generation attempt not found.')
    }

    const assistantMessage = attempt.assistantMessageId
      ? await MessageRepo.getById(pool, session.ownerId, attempt.assistantMessageId)
      : null

    return NextResponse.json({ attempt, assistantMessage }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, attemptId: rawAttemptId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const attemptId = parseInput(IdSchema, rawAttemptId)

    const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim() || undefined
    const openRouterBaseUrl = process.env.OPENROUTER_BASE_URL?.trim() || undefined

    const retried = await retryGeneration({
      pool,
      ownerId: session.ownerId,
      conversationId,
      attemptId,
      openRouterApiKey,
    })

    scheduleGeneration({
      pool,
      ownerId: session.ownerId,
      attemptId: retried.attempt.id,
      openRouterApiKey,
      openRouterBaseUrl,
    })

    return NextResponse.json({ attempt: retried.attempt }, { status: 202, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}
