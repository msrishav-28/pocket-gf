import { requireOwnerSession } from '../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../lib/config/environment.ts'
import { getPgError, getServerPool } from '../../../../lib/data/pool.ts'
import { withTransaction } from '../../../../lib/data/transaction.ts'
import {
  ConflictError,
  DomainError,
  IdSchema,
  parseInput,
  type PortraitMediaType,
  type StorageDriver,
} from '../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'
import { getPortraitStorage } from '../../../../lib/storage/index.ts'
import {
  enqueuePortraitDelete,
  flushPortraitDeleteOutbox,
  hasPendingPortraitDelete,
} from '../../../../lib/storage/outbox.ts'

export const runtime = 'nodejs'

interface PortraitObjectRow {
  id: string
  storage_driver: StorageDriver
  object_key: string
  media_type: PortraitMediaType
  byte_length: string | number
}

const PRIVATE_JSON_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}

export async function GET(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const { assetId } = await context.params
    const parsedAssetId = parseInput(IdSchema, assetId)

    const pool = getServerPool(env.databaseUrl)
    const result = await pool.query<PortraitObjectRow>(
      `SELECT id::text, storage_driver, object_key, media_type, byte_length
       FROM portrait_assets
       WHERE owner_id = $1 AND id = $2`,
      [session.ownerId, parsedAssetId],
    )

    const row = result.rows[0]
    if (!row) {
      throw new DomainError('NOT_FOUND', 'Portrait asset not found.')
    }

    const storage = getPortraitStorage({
      ...env,
      storageDriver: row.storage_driver,
    })
    const stream = await storage.getStream(row.object_key)
    const byteLength = typeof row.byte_length === 'number'
      ? row.byte_length
      : Number.parseInt(row.byte_length, 10)

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': row.media_type,
        'Content-Length': String(byteLength),
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const { assetId } = await context.params
    const parsedAssetId = parseInput(IdSchema, assetId)

    const pool = getServerPool(env.databaseUrl)
    await withTransaction(pool, async (client) => {
      let deletedRow: PortraitObjectRow | undefined
      try {
        const result = await client.query<PortraitObjectRow>(
          `DELETE FROM portrait_assets
           WHERE owner_id = $1 AND id = $2
           RETURNING id::text, storage_driver, object_key, media_type, byte_length`,
          [session.ownerId, parsedAssetId],
        )
        deletedRow = result.rows[0]
      } catch (error: unknown) {
        const pgErr = getPgError(error)
        if (pgErr?.code === '23503') {
          throw new ConflictError('Portrait asset is currently referenced by a character.', ['assetId'])
        }
        throw error
      }

      if (deletedRow) {
        await enqueuePortraitDelete(client, {
          ownerId: session.ownerId,
          assetId: deletedRow.id,
          storageDriver: deletedRow.storage_driver,
          objectKey: deletedRow.object_key,
        })
        return
      }

      const pendingRetry = await hasPendingPortraitDelete(client, session.ownerId, parsedAssetId)
      if (!pendingRetry) {
        throw new DomainError('NOT_FOUND', 'Portrait asset not found.')
      }
    })

    await flushPortraitDeleteOutbox(pool, env, session.ownerId, { strictAssetId: parsedAssetId })

    return Response.json(
      { deletedId: parsedAssetId },
      { status: 200, headers: PRIVATE_JSON_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
