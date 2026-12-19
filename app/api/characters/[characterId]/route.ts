import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../lib/data/pool.ts'
import { CharacterRepo } from '../../../../lib/data/repositories/character-repo.ts'
import { withTransaction } from '../../../../lib/data/transaction.ts'
import {
  DomainError,
  IdSchema,
  UpdateCharacterSchema,
  parseInput,
  type StorageDriver,
} from '../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'
import { enqueuePortraitDelete, flushPortraitDeleteOutbox } from '../../../../lib/storage/outbox.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

interface RouteContext {
  params: Promise<{ characterId: string }>
}

interface DeletedPortraitRow {
  id: string
  storage_driver: StorageDriver
  object_key: string
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { characterId: rawId } = await context.params
    const characterId = parseInput(IdSchema, rawId)

    const character = await CharacterRepo.getById(pool, session.ownerId, characterId)
    if (!character) {
      throw new DomainError('NOT_FOUND', 'Character not found.')
    }
    return NextResponse.json({ character }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { characterId: rawId } = await context.params
    const characterId = parseInput(IdSchema, rawId)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const parsed = parseInput(UpdateCharacterSchema, body)
    const character = await CharacterRepo.update(pool, session.ownerId, characterId, parsed)
    return NextResponse.json({ character }, { status: 200, headers: NO_STORE_HEADERS })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    const { characterId: rawId } = await context.params
    const characterId = parseInput(IdSchema, rawId)

    const outcome = await withTransaction(pool, async (client) => {
      const removed = await CharacterRepo.remove(client, session.ownerId, characterId)
      let deletedPortraitAssetId: string | null = null

      if (removed.portraitAssetId) {
        const refCheck = await client.query<{ id: string }>(
          `SELECT id::text
           FROM characters
           WHERE owner_id = $1 AND portrait_asset_id = $2
           LIMIT 1`,
          [session.ownerId, removed.portraitAssetId],
        )
        if (!refCheck.rows[0]) {
          const deletedAsset = await client.query<DeletedPortraitRow>(
            `DELETE FROM portrait_assets
             WHERE owner_id = $1 AND id = $2
             RETURNING id::text, storage_driver, object_key`,
            [session.ownerId, removed.portraitAssetId],
          )
          const orphanedPortrait = deletedAsset.rows[0] ?? null
          if (orphanedPortrait) {
            await enqueuePortraitDelete(client, {
              ownerId: session.ownerId,
              assetId: orphanedPortrait.id,
              storageDriver: orphanedPortrait.storage_driver,
              objectKey: orphanedPortrait.object_key,
            })
            deletedPortraitAssetId = orphanedPortrait.id
          }
        }
      }

      return {
        deletedId: removed.deletedId,
        deletedPortraitAssetId,
      }
    })

    await flushPortraitDeleteOutbox(pool, env, session.ownerId)

    return NextResponse.json(
      {
        deletedId: outcome.deletedId,
        deletedPortraitAssetId: outcome.deletedPortraitAssetId,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
