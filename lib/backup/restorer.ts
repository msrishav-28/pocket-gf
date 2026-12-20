import { constants as fsConstants } from 'node:fs'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import type { Pool, PoolClient } from 'pg'
import type { PortraitMediaType } from '../domain/contracts.ts'
import { ConflictError, DomainError, parseInput } from '../domain/contracts.ts'
import { withTransaction } from '../data/transaction.ts'
import { StorageError, type PortraitStorage } from '../storage/types.ts'
import {
  BackupArchivePayloadSchema,
  decryptBackupPayload,
  sha256Hex,
  type BackupArchivePayload,
} from './crypto.ts'

export interface RestoreBackupOptions {
  pool: Pool
  archivePath: string
  encryptionKey: string
  portraitStorage: PortraitStorage
  allowOverwrite?: boolean
}

export interface RestoreBackupResult {
  ownerId: string
  restoredPortraits: number
  restoredCharacters: number
  restoredConversations: number
  restoredMessages: number
  restoredMemories: number
}

const NO_FOLLOW_FLAG = fsConstants.O_NOFOLLOW ?? 0

async function readArchiveBytes(archivePath: string): Promise<Buffer> {
  if (!archivePath || archivePath.includes('\0')) {
    throw new DomainError('INVALID_INPUT', 'Backup archive path is invalid.', ['archivePath'])
  }
  const resolved = path.resolve(archivePath)
  const stat = await fs.lstat(resolved)
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new DomainError('INVALID_INPUT', 'Backup archive must be a regular file.', ['archivePath'])
  }
  const handle = await fs.open(resolved, fsConstants.O_RDONLY | NO_FOLLOW_FLAG)
  try {
    return await handle.readFile()
  } finally {
    await handle.close()
  }
}

function decodeAndVerifyPortraitBlobs(payload: BackupArchivePayload): Array<{
  objectKey: string
  mediaType: BackupArchivePayload['portraitBlobs'][number]['mediaType']
  bytes: Buffer
}> {
  const assetIds = new Set(payload.portraitAssets.map((asset) => asset.id))
  if (payload.portraitBlobs.length !== assetIds.size) {
    throw new DomainError('INVALID_INPUT', 'Backup archive portrait binary count does not match metadata.', ['portraitBlobs'])
  }

  const decoded: Array<{
    objectKey: string
    mediaType: BackupArchivePayload['portraitBlobs'][number]['mediaType']
    bytes: Buffer
  }> = []

  for (const blob of payload.portraitBlobs) {
    if (!assetIds.has(blob.assetId)) {
      throw new DomainError('INVALID_INPUT', `Unexpected portrait blob ${blob.assetId} in archive.`, ['portraitBlobs'])
    }
    const bytes = Buffer.from(blob.dataBase64, 'base64')
    if (bytes.byteLength !== blob.byteLength || sha256Hex(bytes) !== blob.sha256) {
      throw new DomainError('INVALID_INPUT', `Portrait blob ${blob.assetId} failed integrity verification.`, ['portraitBlobs'])
    }
    decoded.push({
      objectKey: blob.objectKey,
      mediaType: blob.mediaType,
      bytes,
    })
  }

  return decoded
}

const ALLOWED_IDENTITY_TABLES = new Set([
  'owners',
  'portrait_assets',
  'characters',
  'conversations',
  'messages',
  'conversation_memories',
  'generation_attempts',
  'memory_suggestions',
  'spend_ledger',
  'deletion_tombstones',
])

async function resetIdentitySequence(client: PoolClient, table: string): Promise<void> {
  if (!ALLOWED_IDENTITY_TABLES.has(table)) {
    throw new DomainError('INVALID_INPUT', `Unsupported identity sequence table: ${table}`)
  }
  await client.query(
    `SELECT setval(
       pg_get_serial_sequence($1, 'id'),
       COALESCE((SELECT MAX(id) FROM ${table}), 1),
       EXISTS (SELECT 1 FROM ${table})
     )`,
    [table],
  )
}

function inferMediaTypeFromKey(key: string): PortraitMediaType {
  if (key.endsWith('.jpg') || key.endsWith('.jpeg')) return 'image/jpeg'
  if (key.endsWith('.webp')) return 'image/webp'
  return 'image/png'
}

async function readStreamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks)
}

export async function restoreOwnerBackup(options: RestoreBackupOptions): Promise<RestoreBackupResult> {
  const encryptedBytes = await readArchiveBytes(options.archivePath)
  const plaintext = decryptBackupPayload(encryptedBytes, options.encryptionKey)

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(plaintext.toString('utf8'))
  } catch {
    throw new DomainError('INVALID_INPUT', 'Decrypted backup archive is not valid JSON.', ['archive'])
  }

  const payload = parseInput(BackupArchivePayloadSchema, parsedJson)
  const portraitBlobs = decodeAndVerifyPortraitBlobs(payload)
  const addedPortraitKeys: string[] = []
  const overwrittenPortraits: Array<{ key: string; bytes: Buffer; mediaType: PortraitMediaType }> = []

  const identityTables = [
    'owners',
    'portrait_assets',
    'characters',
    'conversations',
    'messages',
    'conversation_memories',
    'generation_attempts',
    'memory_suggestions',
    'spend_ledger',
    'deletion_tombstones',
  ]

  try {
    await withTransaction(options.pool, async (client) => {
      const existingOwners = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM owners`,
      )
      const existingUsers = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "user"`,
      )
      const hasExistingData =
        Number.parseInt(existingOwners.rows[0].count, 10) > 0 ||
        Number.parseInt(existingUsers.rows[0].count, 10) > 0

      if (hasExistingData) {
        if (!options.allowOverwrite) {
          throw new ConflictError(
            'Target database is not empty; pass allowOverwrite to replace existing records.',
            ['database'],
          )
        }
        await client.query(`DELETE FROM owners`)
        await client.query(`DELETE FROM "user"`)
      }

      for (const user of payload.users) {
        await client.query(
          `INSERT INTO "user" (id, name, email, "emailVerified", image, "createdAt", "updatedAt", "twoFactorEnabled")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            user.id,
            user.name,
            user.email,
            user.emailVerified,
            user.image,
            user.createdAt,
            user.updatedAt,
            user.twoFactorEnabled,
          ],
        )
      }

      for (const account of payload.accounts) {
        await client.query(
          `INSERT INTO account (
             id, "userId", "accountId", "providerId", "accessToken", "refreshToken", "idToken",
             "accessTokenExpiresAt", "refreshTokenExpiresAt", scope, password, "createdAt", "updatedAt"
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            account.id,
            account.userId,
            account.accountId,
            account.providerId,
            account.accessToken,
            account.refreshToken,
            account.idToken,
            account.accessTokenExpiresAt,
            account.refreshTokenExpiresAt,
            account.scope,
            account.password,
            account.createdAt,
            account.updatedAt,
          ],
        )
      }

      for (const twoFactor of payload.twoFactors) {
        await client.query(
          `INSERT INTO "twoFactor" (id, "userId", secret, "backupCodes")
           VALUES ($1, $2, $3, $4)`,
          [twoFactor.id, twoFactor.userId, twoFactor.secret, twoFactor.backupCodes],
        )
      }

      await client.query(
        `INSERT INTO owners (id, auth_user_id, singleton, age_declared_21_plus, two_factor_enforced, created_at)
         OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          payload.owner.id,
          payload.owner.authUserId,
          payload.owner.singleton,
          payload.owner.ageDeclared21Plus,
          payload.owner.twoFactorEnforced,
          payload.owner.createdAt,
        ],
      )

      for (const asset of payload.portraitAssets) {
        await client.query(
          `INSERT INTO portrait_assets (id, owner_id, storage_driver, object_key, media_type, byte_length, width, height, created_at)
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            asset.id,
            asset.ownerId,
            asset.storageDriver,
            asset.objectKey,
            asset.mediaType,
            asset.byteLength,
            asset.width,
            asset.height,
            asset.createdAt,
          ],
        )
      }

      for (const char of payload.characters) {
        await client.query(
          `INSERT INTO characters (
             id, owner_id, seed_key, name, age, archetype, devotion, boldness, passion, command,
             profile, portrait_seed_key, portrait_asset_id, revision, created_at, updated_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15, $16)`,
          [
            char.id,
            char.ownerId,
            char.seedKey,
            char.name,
            char.age,
            char.archetype,
            char.devotion,
            char.boldness,
            char.passion,
            char.command,
            JSON.stringify(char.profile),
            char.portraitSeedKey,
            char.portraitAssetId,
            char.revision,
            char.createdAt,
            char.updatedAt,
          ],
        )
      }

      for (const conv of payload.conversations) {
        await client.query(
          `INSERT INTO conversations (
             id, owner_id, character_id, title, scene_title, scene_setting, user_role,
             intensity, revision, next_message_sequence, created_at, updated_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            conv.id,
            conv.ownerId,
            conv.characterId,
            conv.title,
            conv.sceneTitle,
            conv.sceneSetting,
            conv.userRole,
            conv.intensity,
            conv.revision,
            conv.nextMessageSequence,
            conv.createdAt,
            conv.updatedAt,
          ],
        )
      }

      for (const msg of payload.messages) {
        await client.query(
          `INSERT INTO messages (id, owner_id, conversation_id, sequence, role, content, client_request_id, created_at)
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            msg.id,
            msg.ownerId,
            msg.conversationId,
            msg.sequence,
            msg.role,
            msg.content,
            msg.clientRequestId,
            msg.createdAt,
          ],
        )
      }

      for (const mem of payload.memories) {
        await client.query(
          `INSERT INTO conversation_memories (
             id, owner_id, conversation_id, category, content, pinned,
             emotional_weight, source, revision, created_at, updated_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            mem.id,
            mem.ownerId,
            mem.conversationId,
            mem.category,
            mem.content,
            mem.pinned,
            mem.emotionalWeight,
            mem.source,
            mem.revision,
            mem.createdAt,
            mem.updatedAt,
          ],
        )
      }

      for (const settings of payload.providerSettings) {
        await client.query(
          `INSERT INTO provider_settings (
             owner_id, active_provider, ollama_base_url, ollama_model, openrouter_model,
             openrouter_provider, openrouter_enabled, openrouter_prepaid_cap_numeric,
             openrouter_spent_numeric, revision, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            settings.ownerId,
            settings.activeProvider,
            settings.ollamaBaseUrl,
            settings.ollamaModel,
            settings.openrouterModel,
            settings.openrouterProvider ?? null,
            settings.openrouterEnabled,
            settings.openrouterPrepaidCapNumeric,
            settings.openrouterSpentNumeric,
            settings.revision,
            settings.createdAt,
            settings.updatedAt,
          ],
        )
      }

      for (const attempt of payload.generationAttempts) {
        await client.query(
          `INSERT INTO generation_attempts (
             id, owner_id, conversation_id, user_message_id, assistant_message_id,
             provider, model, status, partial_content, error_code, error_message,
             cost_numeric, lease_expires_at, started_at, finished_at, created_at, updated_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
          [
            attempt.id,
            attempt.ownerId,
            attempt.conversationId,
            attempt.userMessageId,
            attempt.assistantMessageId,
            attempt.provider,
            attempt.model,
            attempt.status,
            attempt.partialContent,
            attempt.errorCode,
            attempt.errorMessage,
            attempt.costNumeric,
            attempt.leaseExpiresAt,
            attempt.startedAt,
            attempt.finishedAt,
            attempt.createdAt,
            attempt.updatedAt,
          ],
        )
      }

      for (const suggestion of payload.memorySuggestions) {
        await client.query(
          `INSERT INTO memory_suggestions (
             id, owner_id, conversation_id, category, content, emotional_weight,
             status, approved_memory_id, generation_attempt_id, created_at, reviewed_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            suggestion.id,
            suggestion.ownerId,
            suggestion.conversationId,
            suggestion.category,
            suggestion.content,
            suggestion.emotionalWeight,
            suggestion.status,
            suggestion.approvedMemoryId,
            suggestion.generationAttemptId,
            suggestion.createdAt,
            suggestion.reviewedAt,
          ],
        )
      }

      for (const entry of payload.spendLedger) {
        await client.query(
          `INSERT INTO spend_ledger (
             id, owner_id, generation_attempt_id, provider, entry_type,
             amount_numeric, delta_numeric, note, created_at
           )
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            entry.id,
            entry.ownerId,
            entry.generationAttemptId,
            entry.provider,
            entry.entryType,
            entry.amountNumeric,
            entry.deltaNumeric,
            entry.note,
            entry.createdAt,
          ],
        )
      }

      for (const tombstone of payload.deletionTombstones) {
        await client.query(
          `INSERT INTO deletion_tombstones (id, owner_id, entity_type, entity_id, deleted_at)
           OVERRIDING SYSTEM VALUE
           VALUES ($1, $2, $3, $4, $5)`,
          [
            tombstone.id,
            tombstone.ownerId,
            tombstone.entityType,
            tombstone.entityId,
            tombstone.deletedAt,
          ],
        )
      }

      await client.query(
        `INSERT INTO backup_settings (owner_id, enabled, retention_count, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          payload.backupSettings.ownerId,
          payload.backupSettings.enabled,
          payload.backupSettings.retentionCount,
          payload.backupSettings.createdAt,
          payload.backupSettings.updatedAt,
        ],
      )

      for (const blob of portraitBlobs) {
        try {
          const priorStream = await options.portraitStorage.getStream(blob.objectKey)
          const priorBytes = await readStreamToBuffer(priorStream)
          overwrittenPortraits.push({
            key: blob.objectKey,
            bytes: priorBytes,
            mediaType: inferMediaTypeFromKey(blob.objectKey),
          })
        } catch (readError) {
          if (!(readError instanceof StorageError && readError.code === 'NOT_FOUND')) {
            throw readError
          }
        }
        await options.portraitStorage.put({
          key: blob.objectKey,
          bytes: blob.bytes,
          mediaType: blob.mediaType,
        })
        if (!overwrittenPortraits.some((item) => item.key === blob.objectKey)) {
          addedPortraitKeys.push(blob.objectKey)
        }
      }
    })
  } catch (error) {
    for (const prior of overwrittenPortraits) {
      await options.portraitStorage
        .put({ key: prior.key, bytes: prior.bytes, mediaType: prior.mediaType })
        .catch(() => {})
    }
    for (const key of addedPortraitKeys) {
      await options.portraitStorage.delete(key).catch(() => {})
    }
    throw error
  }

  // Advance sequences ONLY after DB and portrait storage have durably committed,
  // because PostgreSQL setval() mutations are non-transactional and survive rollbacks.
  await withTransaction(options.pool, async (client) => {
    for (const table of identityTables) {
      await resetIdentitySequence(client, table)
    }
  })

  return {
    ownerId: payload.owner.id,
    restoredPortraits: portraitBlobs.length,
    restoredCharacters: payload.characters.length,
    restoredConversations: payload.conversations.length,
    restoredMessages: payload.messages.length,
    restoredMemories: payload.memories.length,
  }
}
