import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../../lib/data/pool.ts'
import { MemoryRepo } from '../../../../../../lib/data/repositories/memory-repo.ts'
import {
  DomainError,
  IdSchema,
  PinMemorySchema,
  UpdateMemorySchema,
  parseInput,
} from '../../../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

interface RouteContext {
  params: Promise<{ conversationId: string; memoryId: string }>
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, memoryId: rawMemoryId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const memoryId = parseInput(IdSchema, rawMemoryId)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new DomainError('INVALID_INPUT', 'Request body must be a JSON object.')
    }

    const record = body as Record<string, unknown>
    const isPinOnly =
      record.category === undefined &&
      record.content === undefined &&
      record.emotionalWeight === undefined &&
      record.pinned !== undefined

    const memory = isPinOnly
      ? await MemoryRepo.setPinned(pool, session.ownerId, conversationId, memoryId, parseInput(PinMemorySchema, body))
      : await MemoryRepo.update(pool, session.ownerId, conversationId, memoryId, parseInput(UpdateMemorySchema, body))

    return NextResponse.json({ memory }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, memoryId: rawMemoryId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const memoryId = parseInput(IdSchema, rawMemoryId)

    await MemoryRepo.remove(pool, session.ownerId, conversationId, memoryId)
    return NextResponse.json({ deletedId: memoryId }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
