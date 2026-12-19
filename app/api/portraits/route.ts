import { randomUUID } from 'node:crypto'
import { requireOwnerSession } from '../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool, toIsoString } from '../../../lib/data/pool.ts'
import { DomainError, type PortraitAssetRecord, type PortraitMediaType, type StorageDriver } from '../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../lib/http/errors.ts'
import { MAX_PORTRAIT_BYTES, StorageError, getPortraitStorage, processPortraitUpload } from '../../../lib/storage/index.ts'
import { flushPortraitDeleteOutbox } from '../../../lib/storage/outbox.ts'

export const runtime = 'nodejs'

interface PortraitAssetRow {
  id: string
  owner_id: string
  storage_driver: StorageDriver
  object_key: string
  media_type: PortraitMediaType
  byte_length: string | number
  width: number
  height: number
  created_at: Date | string
}

const PORTRAIT_ASSET_COLUMNS = `
  id::text,
  owner_id::text,
  storage_driver,
  object_key,
  media_type,
  byte_length,
  width,
  height,
  created_at
`

const PRIVATE_JSON_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}

function mapPortraitAssetRow(row: PortraitAssetRow): PortraitAssetRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    storageDriver: row.storage_driver,
    objectKey: row.object_key,
    mediaType: row.media_type,
    byteLength: typeof row.byte_length === 'number' ? row.byte_length : Number.parseInt(row.byte_length, 10),
    width: row.width,
    height: row.height,
    createdAt: toIsoString(row.created_at),
  }
}

function extensionForMediaType(mediaType: PortraitMediaType): string {
  switch (mediaType) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
  }
}

async function readBoundedBlobBytes(blob: Blob, maxBytes: number): Promise<Buffer> {
  if (blob.size > maxBytes) {
    throw new StorageError('IMAGE_TOO_LARGE', `Portrait upload exceeds the ${maxBytes} byte limit.`)
  }
  const reader = blob.stream().getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel('exceeded_max_bytes').catch(() => {})
        throw new StorageError('IMAGE_TOO_LARGE', `Portrait upload exceeds the ${maxBytes} byte limit.`)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  return Buffer.concat(chunks, total)
}

export async function GET(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)
    await flushPortraitDeleteOutbox(pool, env, session.ownerId)

    const result = await pool.query<PortraitAssetRow>(
      `SELECT ${PORTRAIT_ASSET_COLUMNS}
       FROM portrait_assets
       WHERE owner_id = $1
       ORDER BY created_at DESC, id DESC`,
      [session.ownerId],
    )

    return Response.json(
      { portraits: result.rows.map(mapPortraitAssetRow) },
      { status: 200, headers: PRIVATE_JSON_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)

    const contentType = request.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new DomainError('INVALID_INPUT', 'Portrait upload must use multipart/form-data.', ['file'])
    }

    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader) {
      const parsedLength = Number.parseInt(contentLengthHeader, 10)
      if (Number.isFinite(parsedLength) && parsedLength > MAX_PORTRAIT_BYTES + 262_144) {
        throw new StorageError('IMAGE_TOO_LARGE', `Portrait upload exceeds the ${MAX_PORTRAIT_BYTES} byte limit.`)
      }
    }

    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Malformed multipart portrait upload.', ['file'])
    }

    const file = formData.get('file')
    if (!(file instanceof Blob)) {
      throw new DomainError('INVALID_INPUT', 'Missing portrait file field.', ['file'])
    }

    const rawBytes = await readBoundedBlobBytes(file, MAX_PORTRAIT_BYTES)
    const processed = await processPortraitUpload(rawBytes, { requireMetadataStrip: true })

    const storage = getPortraitStorage(env)
    const objectKey = `owners/${session.ownerId}/${randomUUID()}.${extensionForMediaType(processed.mediaType)}`
    await storage.put({
      key: objectKey,
      bytes: processed.bytes,
      mediaType: processed.mediaType,
    })

    const pool = getServerPool(env.databaseUrl)
    try {
      const inserted = await pool.query<PortraitAssetRow>(
        `INSERT INTO portrait_assets (
           owner_id, storage_driver, object_key, media_type, byte_length, width, height
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${PORTRAIT_ASSET_COLUMNS}`,
        [
          session.ownerId,
          storage.driver,
          objectKey,
          processed.mediaType,
          processed.byteLength,
          processed.width,
          processed.height,
        ],
      )

      return Response.json(
        { portrait: mapPortraitAssetRow(inserted.rows[0]) },
        { status: 201, headers: PRIVATE_JSON_HEADERS },
      )
    } catch (dbError: unknown) {
      try {
        await storage.delete(objectKey)
      } catch (rollbackError: unknown) {
        const code = rollbackError instanceof StorageError ? rollbackError.code : 'STORAGE_DELETE_FAILED'
        console.warn(`Portrait upload rollback delete failed (${code}).`)
      }
      throw dbError
    }
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
