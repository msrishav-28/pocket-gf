import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../lib/data/pool.ts'
import { MessageRepo } from '../../../../../lib/data/repositories/message-repo.ts'
import { DomainError, IdSchema, PageSchema, UserMessageSchema, parseInput } from '../../../../../lib/domain/contracts.ts'
import { enqueueSend } from '../../../../../lib/generation/send-service.ts'
import { scheduleGeneration } from '../../../../../lib/generation/worker.ts'
import { toErrorResponse } from '../../../../../lib/http/errors.ts'

export const maxDuration = 240

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' } as const

interface RouteContext {
  params: Promise<{ conversationId: string }>
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawId } = await context.params
    const conversationId = parseInput(IdSchema, rawId)

    const url = new URL(request.url)
    const limitParam = url.searchParams.get('limit')
    const beforeParam = url.searchParams.get('before')
    const parsedLimit = limitParam !== null ? Number(limitParam) : undefined
    const page = parseInput(PageSchema, {
      ...(parsedLimit !== undefined ? { limit: parsedLimit } : {}),
      ...(beforeParam ? { before: beforeParam } : {}),
    })

    const result = await MessageRepo.listByConversation(pool, session.ownerId, conversationId, page)
    return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawId } = await context.params
    const conversationId = parseInput(IdSchema, rawId)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const parsed = parseInput(UserMessageSchema, body)
    const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim() || undefined
    const openRouterBaseUrl = process.env.OPENROUTER_BASE_URL?.trim() || undefined

    const enqueued = await enqueueSend({
      pool,
      ownerId: session.ownerId,
      conversationId,
      clientRequestId: parsed.clientRequestId,
      content: parsed.content,
      openRouterApiKey,
    })

    if (!enqueued.deduplicated) {
      scheduleGeneration({
        pool,
        ownerId: session.ownerId,
        attemptId: enqueued.attempt.id,
        openRouterApiKey,
        openRouterBaseUrl,
      })
    }

    return NextResponse.json(
      {
        userMessage: enqueued.userMessage,
        attempt: enqueued.attempt,
        deduplicated: enqueued.deduplicated,
      },
      { status: 202, headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    return toErrorResponse(error)
  }
}
