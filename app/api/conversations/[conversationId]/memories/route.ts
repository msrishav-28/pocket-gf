import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../lib/data/pool.ts'
import { CharacterRepo } from '../../../../../lib/data/repositories/character-repo.ts'
import { ConversationRepo } from '../../../../../lib/data/repositories/conversation-repo.ts'
import { MemoryRepo } from '../../../../../lib/data/repositories/memory-repo.ts'
import { getStarterMemoriesForSeedKey } from '../../../../../lib/data/seed.ts'
import { DomainError, IdSchema, MemoryDraftSchema, parseInput } from '../../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

interface RouteContext {
  params: Promise<{ conversationId: string }>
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

    const [character, memories] = await Promise.all([
      CharacterRepo.getById(pool, session.ownerId, conversation.characterId),
      MemoryRepo.listByConversation(pool, session.ownerId, conversationId),
    ])

    const starterMemories = character?.seedKey ? getStarterMemoriesForSeedKey(character.seedKey) : []

    return NextResponse.json(
      {
        conversationId: conversation.id,
        conversationTitle: conversation.title,
        memories,
        starterStoryPreview: {
          label: 'Fictional starter context',
          characterName: character?.name ?? null,
          seedKey: character?.seedKey ?? null,
          memories: starterMemories,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    )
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

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const draft = parseInput(MemoryDraftSchema, body)
    const memory = await MemoryRepo.create(pool, session.ownerId, conversationId, {
      ...draft,
      source: 'manual',
    })
    return NextResponse.json({ memory }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
