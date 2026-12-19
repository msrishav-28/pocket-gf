import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool } from '../../../lib/data/pool.ts'
import { ConversationRepo } from '../../../lib/data/repositories/conversation-repo.ts'
import { CreateConversationSchema, DomainError, IdSchema, PageSchema, parseInput } from '../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../lib/http/errors.ts'

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' } as const

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)

    const url = new URL(request.url)
    const characterIdParam = url.searchParams.get('characterId')
    if (!characterIdParam) {
      throw new DomainError('INVALID_INPUT', 'characterId query parameter is required.', ['characterId'])
    }
    const characterId = parseInput(IdSchema, characterIdParam)

    const limitParam = url.searchParams.get('limit')
    const beforeParam = url.searchParams.get('before')
    const parsedLimit = limitParam !== null ? Number(limitParam) : undefined
    const page = parseInput(PageSchema, {
      ...(parsedLimit !== undefined ? { limit: parsedLimit } : {}),
      ...(beforeParam ? { before: beforeParam } : {}),
    })

    const result = await ConversationRepo.listByCharacter(pool, session.ownerId, characterId, page)
    return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const parsed = parseInput(CreateConversationSchema, body)
    const conversation = await ConversationRepo.create(pool, session.ownerId, parsed)
    return NextResponse.json({ conversation }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (error) {
    return toErrorResponse(error)
  }
}
