import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../../../lib/data/pool.ts'
import { MemoryRepo } from '../../../../../../../lib/data/repositories/memory-repo.ts'
import { IdSchema, parseInput } from '../../../../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

interface RouteContext {
  params: Promise<{ conversationId: string; suggestionId: string }>
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, suggestionId: rawSuggestionId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const suggestionId = parseInput(IdSchema, rawSuggestionId)

    const suggestion = await MemoryRepo.rejectSuggestion(pool, session.ownerId, conversationId, suggestionId)
    return NextResponse.json({ suggestion }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
