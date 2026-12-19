import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool } from '../../../lib/data/pool.ts'
import { CharacterRepo } from '../../../lib/data/repositories/character-repo.ts'
import { CharacterDraftSchema, DomainError, parseInput } from '../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

export async function GET(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)

    const characters = await CharacterRepo.list(pool, session.ownerId)
    return NextResponse.json({ characters }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const draft = parseInput(CharacterDraftSchema, body)
    const character = await CharacterRepo.create(pool, session.ownerId, draft)
    return NextResponse.json({ character }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
