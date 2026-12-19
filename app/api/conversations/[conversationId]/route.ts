import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../lib/data/pool.ts'
import { ConversationRepo } from '../../../../lib/data/repositories/conversation-repo.ts'
import { GenerationRepo } from '../../../../lib/data/repositories/generation-repo.ts'
import { DomainError, IdSchema, UpdateConversationSchema, parseInput } from '../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'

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

    await GenerationRepo.expireStaleLeases(pool, session.ownerId, conversationId)
    const conversation = await ConversationRepo.getById(pool, session.ownerId, conversationId)
    if (!conversation) {
      throw new DomainError('NOT_FOUND', 'Conversation not found.')
    }
    const latestAttempt = await GenerationRepo.getLatestByConversation(pool, session.ownerId, conversationId)
    return NextResponse.json({ conversation, latestAttempt }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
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

    const parsed = parseInput(UpdateConversationSchema, body)
    const conversation = await ConversationRepo.update(pool, session.ownerId, conversationId, parsed)
    return NextResponse.json({ conversation }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawId } = await context.params
    const conversationId = parseInput(IdSchema, rawId)

    const result = await ConversationRepo.remove(pool, session.ownerId, conversationId)
    return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}
