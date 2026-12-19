import type { Pool, PoolClient } from 'pg'
import type { ServerEnvironment } from '../config/environment.ts'
import type { StorageDriver } from '../domain/contracts.ts'
import { getPortraitStorage } from './index.ts'
import { StorageError } from './types.ts'

interface PortraitDeleteOutboxRow {
  id: string
  owner_id: string
  asset_id: string
  storage_driver: StorageDriver
  object_key: string
}

export interface PortraitDeleteTarget {
  ownerId: string
  assetId: string
  storageDriver: StorageDriver
  objectKey: string
}

export async function enqueuePortraitDelete(
  client: PoolClient,
  target: PortraitDeleteTarget,
): Promise<void> {
  await client.query(
    `INSERT INTO portrait_delete_outbox (owner_id, asset_id, storage_driver, object_key)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (owner_id, asset_id) DO NOTHING`,
    [target.ownerId, target.assetId, target.storageDriver, target.objectKey],
  )
}

export async function hasPendingPortraitDelete(
  client: PoolClient,
  ownerId: string,
  assetId: string,
): Promise<boolean> {
  const result = await client.query<{ id: string }>(
    `SELECT id::text
     FROM portrait_delete_outbox
     WHERE owner_id = $1 AND asset_id = $2
     LIMIT 1`,
    [ownerId, assetId],
  )
  return Boolean(result.rows[0])
}

/**
 * Deletes queued storage objects after database deletions have committed so neither
 * failed commits nor transient storage failures leave dangling DB pointers or orphans.
 */
export async function flushPortraitDeleteOutbox(
  pool: Pool,
  env: ServerEnvironment,
  ownerId: string,
  options?: { strictAssetId?: string },
): Promise<void> {
  const pending = await pool.query<PortraitDeleteOutboxRow>(
    `SELECT id::text, owner_id::text, asset_id::text, storage_driver, object_key
     FROM portrait_delete_outbox
     WHERE owner_id = $1
     ORDER BY CASE WHEN asset_id = $2::bigint THEN 0 ELSE 1 END, id ASC
     LIMIT 20`,
    [ownerId, options?.strictAssetId ?? null],
  )

  for (const row of pending.rows) {
    const storage = getPortraitStorage({
      ...env,
      storageDriver: row.storage_driver,
    })

    try {
      await storage.delete(row.object_key)
      await pool.query(
        `DELETE FROM portrait_delete_outbox WHERE id = $1 AND owner_id = $2`,
        [row.id, ownerId],
      )
    } catch (error: unknown) {
      const code = error instanceof StorageError ? error.code : 'STORAGE_DELETE_FAILED'
      await pool
        .query(
          `UPDATE portrait_delete_outbox SET last_error = $2 WHERE id = $1 AND owner_id = $3`,
          [row.id, code, ownerId],
        )
        .catch(() => {})

      if (options?.strictAssetId && options.strictAssetId === row.asset_id) {
        throw error
      }
    }
  }
}
