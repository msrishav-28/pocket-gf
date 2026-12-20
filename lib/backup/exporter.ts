import { randomUUID } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import type { Pool, PoolClient } from 'pg'
import {
  DomainError,
  type ArchetypeId,
  type GenerationStatus,
  type MemoryCategory,
  type MemorySource,
  type MemorySuggestionStatus,
  type PortraitMediaType,
  type ProviderKind,
  type SeedPortraitKey,
  type SpendEntryType,
  type StorageDriver,
} from '../domain/contracts.ts'
import { toIsoString, type DbExecutor } from '../data/pool.ts'
import { withTransaction } from '../data/transaction.ts'
import type { PortraitStorage } from '../storage/types.ts'
import {
  assertBackupEncryptionKey,
  BackupArchivePayloadSchema,
  encryptBackupPayload,
  sha256Hex,
  type BackupArchivePayload,
} from './crypto.ts'

export interface BackupSettingsRecord {
  ownerId: string
  enabled: boolean
  retentionCount: number
  createdAt: string
  updatedAt: string
}

export interface BackupSnapshotRecord {
  id: string
  ownerId: string
  snapshotKey: string
  byteLength: number
  sha256: string
  recordCounts: Record<string, number>
  createdAt: string
}

export interface ExportBackupOptions {
  pool: Pool
  ownerId?: string
  backupDir: string
  encryptionKey?: string
  portraitStorage: PortraitStorage
}

export type ExportBackupResult =
  | { skipped: true; reason: 'backups_disabled' }
  | {
      skipped: false
      snapshot: BackupSnapshotRecord
      archivePath: string
      prunedCount: number
    }

const DEFAULT_RETENTION_COUNT = 7
const NO_FOLLOW_FLAG = fsConstants.O_NOFOLLOW ?? 0
const SAFE_SNAPSHOT_KEY = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.lhcbak$/

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

async function resolveOwnerId(db: DbExecutor, explicitOwnerId?: string): Promise<string | null> {
  if (explicitOwnerId) {
    const res = await db.query<{ id: string }>(
      `SELECT id::text FROM owners WHERE id = $1`,
      [explicitOwnerId],
    )
    return res.rows[0]?.id ?? null
  }
  const res = await db.query<{ id: string }>(
    `SELECT id::text FROM owners ORDER BY id ASC LIMIT 1`,
  )
  return res.rows[0]?.id ?? null
}

export async function getBackupSettings(
  db: DbExecutor,
  ownerId: string,
): Promise<BackupSettingsRecord | null> {
  const res = await db.query<{
    owner_id: string
    enabled: boolean
    retention_count: number
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT owner_id::text, enabled, retention_count, created_at, updated_at
       FROM backup_settings
      WHERE owner_id = $1`,
    [ownerId],
  )
  const row = res.rows[0]
  if (!row) return null
  return {
    ownerId: row.owner_id,
    enabled: row.enabled,
    retentionCount: row.retention_count,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

export async function listBackupSnapshots(
  db: DbExecutor,
  ownerId: string,
  limit = 20,
): Promise<BackupSnapshotRecord[]> {
  const safeLimit = Number.isInteger(limit) && limit >= 1 && limit <= 100 ? limit : 20
  const res = await db.query<{
    id: string
    owner_id: string
    snapshot_key: string
    byte_length: string
    sha256: string
    record_counts: Record<string, number>
    created_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, snapshot_key, byte_length::text, sha256, record_counts, created_at
       FROM backup_snapshots
      WHERE owner_id = $1
      ORDER BY id DESC
      LIMIT $2`,
    [ownerId, safeLimit],
  )
  return res.rows.map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    snapshotKey: row.snapshot_key,
    byteLength: Number.parseInt(row.byte_length, 10),
    sha256: row.sha256,
    recordCounts: row.record_counts,
    createdAt: toIsoString(row.created_at),
  }))
}

export async function setBackupSettings(
  db: DbExecutor,
  ownerId: string,
  input: { enabled: boolean; retentionCount?: number },
): Promise<BackupSettingsRecord> {
  const retentionCount = input.retentionCount ?? DEFAULT_RETENTION_COUNT
  if (!Number.isInteger(retentionCount) || retentionCount < 1 || retentionCount > 365) {
    throw new DomainError('INVALID_INPUT', 'Retention count must be an integer between 1 and 365.', ['retentionCount'])
  }

  const res = await db.query<{
    owner_id: string
    enabled: boolean
    retention_count: number
    created_at: Date | string
    updated_at: Date | string
  }>(
    `INSERT INTO backup_settings (owner_id, enabled, retention_count)
     VALUES ($1, $2, $3)
     ON CONFLICT (owner_id) DO UPDATE
       SET enabled = EXCLUDED.enabled,
           retention_count = EXCLUDED.retention_count,
           updated_at = CURRENT_TIMESTAMP
     RETURNING owner_id::text, enabled, retention_count, created_at, updated_at`,
    [ownerId, input.enabled, retentionCount],
  )
  const row = res.rows[0]
  return {
    ownerId: row.owner_id,
    enabled: row.enabled,
    retentionCount: row.retention_count,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

async function readStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) chunks.push(value)
    }
    return Buffer.concat(chunks)
  } finally {
    reader.releaseLock()
  }
}

async function ensureCanonicalBackupDir(backupDir: string): Promise<string> {
  if (!backupDir || backupDir.includes('\0')) {
    throw new DomainError('INVALID_INPUT', 'Backup directory path is invalid.', ['backupDir'])
  }
  const resolved = path.resolve(backupDir)
  await fs.mkdir(resolved, { recursive: true, mode: 0o700 })
  const stat = await fs.lstat(resolved)
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new DomainError('FORBIDDEN', 'Backup directory must be a real directory, not a symlink.', ['backupDir'])
  }
  return fs.realpath(resolved)
}

async function writeEncryptedArchive(
  canonicalDir: string,
  snapshotKey: string,
  payload: Buffer,
): Promise<string> {
  if (!SAFE_SNAPSHOT_KEY.test(snapshotKey)) {
    throw new DomainError('INVALID_INPUT', 'Snapshot archive filename is invalid.', ['snapshotKey'])
  }
  const targetPath = path.join(canonicalDir, snapshotKey)
  const tempPath = path.join(canonicalDir, `.tmp-${randomUUID()}`)
  let handle: fs.FileHandle | null = null

  try {
    handle = await fs.open(
      tempPath,
      fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_WRONLY | NO_FOLLOW_FLAG,
      0o600,
    )
    let written = 0
    while (written < payload.length) {
      const { bytesWritten } = await handle.write(payload, written, payload.length - written, written)
      written += bytesWritten
    }
    await handle.close()
    handle = null
    await fs.rename(tempPath, targetPath)
    return targetPath
  } catch (error) {
    if (handle) {
      await handle.close().catch(() => {})
    }
    await fs.unlink(tempPath).catch(() => {})
    throw error
  }
}

async function readConsistentOwnerData(
  client: PoolClient,
  ownerId: string,
  settings: BackupSettingsRecord,
) {
  const ownerRes = await client.query<{
    id: string
    auth_user_id: string
    singleton: true
    age_declared_21_plus: boolean
    two_factor_enforced: boolean
    created_at: Date | string
  }>(
    `SELECT id::text, auth_user_id, singleton, age_declared_21_plus, two_factor_enforced, created_at
       FROM owners
      WHERE id = $1`,
    [ownerId],
  )
  const owner = ownerRes.rows[0]
  if (!owner) {
    throw new DomainError('NOT_FOUND', 'Owner record not found.')
  }

  const usersRes = await client.query<{
    id: string
    name: string
    email: string
    emailVerified: boolean
    image: string | null
    createdAt: Date | string
    updatedAt: Date | string
    twoFactorEnabled: boolean
  }>(
    `SELECT id, name, email, "emailVerified", image, "createdAt", "updatedAt", "twoFactorEnabled"
       FROM "user"
      WHERE id = $1`,
    [owner.auth_user_id],
  )

  const accountsRes = await client.query<{
    id: string
    userId: string
    accountId: string
    providerId: string
    accessToken: string | null
    refreshToken: string | null
    idToken: string | null
    accessTokenExpiresAt: Date | string | null
    refreshTokenExpiresAt: Date | string | null
    scope: string | null
    password: string | null
    createdAt: Date | string
    updatedAt: Date | string
  }>(
    `SELECT id, "userId", "accountId", "providerId", "accessToken", "refreshToken", "idToken",
            "accessTokenExpiresAt", "refreshTokenExpiresAt", scope, password, "createdAt", "updatedAt"
       FROM account
      WHERE "userId" = $1
      ORDER BY id ASC`,
    [owner.auth_user_id],
  )

  const twoFactorRes = await client.query<{
    id: string
    userId: string
    secret: string
    backupCodes: string
  }>(
    `SELECT id, "userId", secret, "backupCodes"
       FROM "twoFactor"
      WHERE "userId" = $1
      ORDER BY id ASC`,
    [owner.auth_user_id],
  )

  const portraitAssetsRes = await client.query<{
    id: string
    owner_id: string
    storage_driver: StorageDriver
    object_key: string
    media_type: PortraitMediaType
    byte_length: string
    width: number
    height: number
    created_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, storage_driver, object_key, media_type, byte_length::text, width, height, created_at
       FROM portrait_assets
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const charactersRes = await client.query<{
    id: string
    owner_id: string
    seed_key: string | null
    name: string
    age: number
    archetype: ArchetypeId
    devotion: number
    boldness: number
    passion: number
    command: number
    profile: Record<string, unknown>
    portrait_seed_key: SeedPortraitKey | null
    portrait_asset_id: string | null
    revision: number
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, seed_key, name, age, archetype, devotion, boldness, passion, command,
            profile, portrait_seed_key, portrait_asset_id::text, revision, created_at, updated_at
       FROM characters
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const conversationsRes = await client.query<{
    id: string
    owner_id: string
    character_id: string
    title: string
    scene_title: string
    scene_setting: string
    user_role: string
    intensity: number
    revision: number
    next_message_sequence: string
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, character_id::text, title, scene_title, scene_setting, user_role,
            intensity, revision, next_message_sequence::text, created_at, updated_at
       FROM conversations
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const messagesRes = await client.query<{
    id: string
    owner_id: string
    conversation_id: string
    sequence: string
    role: 'user' | 'assistant'
    content: string
    client_request_id: string | null
    created_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, conversation_id::text, sequence::text, role, content, client_request_id, created_at
       FROM messages
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const memoriesRes = await client.query<{
    id: string
    owner_id: string
    conversation_id: string
    category: MemoryCategory
    content: string
    pinned: boolean
    emotional_weight: number
    source: MemorySource
    revision: number
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, conversation_id::text, category, content, pinned,
            emotional_weight, source, revision, created_at, updated_at
       FROM conversation_memories
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const providerSettingsRes = await client.query<{
    owner_id: string
    active_provider: ProviderKind
    ollama_base_url: string
    ollama_model: string | null
    openrouter_model: string | null
    openrouter_provider: string | null
    openrouter_enabled: boolean
    openrouter_prepaid_cap_numeric: string
    openrouter_spent_numeric: string
    revision: number
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT owner_id::text, active_provider, ollama_base_url, ollama_model, openrouter_model,
            openrouter_provider, openrouter_enabled, openrouter_prepaid_cap_numeric::text,
            openrouter_spent_numeric::text, revision, created_at, updated_at
       FROM provider_settings
      WHERE owner_id = $1`,
    [ownerId],
  )

  const attemptsRes = await client.query<{
    id: string
    owner_id: string
    conversation_id: string
    user_message_id: string
    assistant_message_id: string | null
    provider: ProviderKind
    model: string
    status: GenerationStatus
    partial_content: string
    error_code: string | null
    error_message: string | null
    cost_numeric: string | null
    lease_expires_at: Date | string | null
    started_at: Date | string | null
    finished_at: Date | string | null
    created_at: Date | string
    updated_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, conversation_id::text, user_message_id::text, assistant_message_id::text,
            provider, model, status, partial_content, error_code, error_message, cost_numeric::text,
            lease_expires_at, started_at, finished_at, created_at, updated_at
       FROM generation_attempts
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const suggestionsRes = await client.query<{
    id: string
    owner_id: string
    conversation_id: string
    category: MemoryCategory
    content: string
    emotional_weight: number
    status: MemorySuggestionStatus
    approved_memory_id: string | null
    generation_attempt_id: string | null
    created_at: Date | string
    reviewed_at: Date | string | null
  }>(
    `SELECT id::text, owner_id::text, conversation_id::text, category, content, emotional_weight,
            status, approved_memory_id::text, generation_attempt_id::text, created_at, reviewed_at
       FROM memory_suggestions
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const spendLedgerRes = await client.query<{
    id: string
    owner_id: string
    generation_attempt_id: string | null
    provider: ProviderKind
    entry_type: SpendEntryType
    amount_numeric: string
    delta_numeric: string
    note: string | null
    created_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, generation_attempt_id::text, provider, entry_type,
            amount_numeric::text, delta_numeric::text, note, created_at
       FROM spend_ledger
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  const tombstonesRes = await client.query<{
    id: string
    owner_id: string
    entity_type: 'character' | 'conversation'
    entity_id: string
    deleted_at: Date | string
  }>(
    `SELECT id::text, owner_id::text, entity_type, entity_id::text, deleted_at
       FROM deletion_tombstones
      WHERE owner_id = $1
      ORDER BY id ASC`,
    [ownerId],
  )

  return {
    owner: {
      id: owner.id,
      authUserId: owner.auth_user_id,
      singleton: owner.singleton,
      ageDeclared21Plus: owner.age_declared_21_plus,
      twoFactorEnforced: owner.two_factor_enforced,
      createdAt: toIsoString(owner.created_at),
    },
    users: usersRes.rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: row.emailVerified,
      image: row.image,
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
      twoFactorEnabled: row.twoFactorEnabled,
    })),
    accounts: accountsRes.rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      accountId: row.accountId,
      providerId: row.providerId,
      accessToken: row.accessToken,
      refreshToken: row.refreshToken,
      idToken: row.idToken,
      accessTokenExpiresAt: row.accessTokenExpiresAt ? toIsoString(row.accessTokenExpiresAt) : null,
      refreshTokenExpiresAt: row.refreshTokenExpiresAt ? toIsoString(row.refreshTokenExpiresAt) : null,
      scope: row.scope,
      password: row.password,
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
    })),
    twoFactors: twoFactorRes.rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      secret: row.secret,
      backupCodes: row.backupCodes,
    })),
    portraitAssets: portraitAssetsRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      storageDriver: row.storage_driver,
      objectKey: row.object_key,
      mediaType: row.media_type,
      byteLength: Number.parseInt(row.byte_length, 10),
      width: row.width,
      height: row.height,
      createdAt: toIsoString(row.created_at),
    })),
    characters: charactersRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      seedKey: row.seed_key,
      name: row.name,
      age: row.age,
      archetype: row.archetype,
      devotion: row.devotion,
      boldness: row.boldness,
      passion: row.passion,
      command: row.command,
      profile: row.profile,
      portraitSeedKey: row.portrait_seed_key,
      portraitAssetId: row.portrait_asset_id,
      revision: row.revision,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    })),
    conversations: conversationsRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      characterId: row.character_id,
      title: row.title,
      sceneTitle: row.scene_title,
      sceneSetting: row.scene_setting,
      userRole: row.user_role,
      intensity: row.intensity,
      revision: row.revision,
      nextMessageSequence: row.next_message_sequence,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    })),
    messages: messagesRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      conversationId: row.conversation_id,
      sequence: row.sequence,
      role: row.role,
      content: row.content,
      clientRequestId: row.client_request_id,
      createdAt: toIsoString(row.created_at),
    })),
    memories: memoriesRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      conversationId: row.conversation_id,
      category: row.category,
      content: row.content,
      pinned: row.pinned,
      emotionalWeight: row.emotional_weight,
      source: row.source,
      revision: row.revision,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    })),
    providerSettings: providerSettingsRes.rows.map((row) => ({
      ownerId: row.owner_id,
      activeProvider: row.active_provider,
      ollamaBaseUrl: row.ollama_base_url,
      ollamaModel: row.ollama_model,
      openrouterModel: row.openrouter_model,
      openrouterProvider: row.openrouter_provider,
      openrouterEnabled: row.openrouter_enabled,
      openrouterPrepaidCapNumeric: row.openrouter_prepaid_cap_numeric,
      openrouterSpentNumeric: row.openrouter_spent_numeric,
      revision: row.revision,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    })),
    generationAttempts: attemptsRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      conversationId: row.conversation_id,
      userMessageId: row.user_message_id,
      assistantMessageId: row.assistant_message_id,
      provider: row.provider,
      model: row.model,
      status: row.status,
      partialContent: row.partial_content,
      errorCode: row.error_code,
      errorMessage: row.error_message,
      costNumeric: row.cost_numeric,
      leaseExpiresAt: row.lease_expires_at ? toIsoString(row.lease_expires_at) : null,
      startedAt: row.started_at ? toIsoString(row.started_at) : null,
      finishedAt: row.finished_at ? toIsoString(row.finished_at) : null,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    })),
    memorySuggestions: suggestionsRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      conversationId: row.conversation_id,
      category: row.category,
      content: row.content,
      emotionalWeight: row.emotional_weight,
      status: row.status,
      approvedMemoryId: row.approved_memory_id,
      generationAttemptId: row.generation_attempt_id,
      createdAt: toIsoString(row.created_at),
      reviewedAt: row.reviewed_at ? toIsoString(row.reviewed_at) : null,
    })),
    spendLedger: spendLedgerRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      generationAttemptId: row.generation_attempt_id,
      provider: row.provider,
      entryType: row.entry_type,
      amountNumeric: row.amount_numeric,
      deltaNumeric: row.delta_numeric,
      note: row.note,
      createdAt: toIsoString(row.created_at),
    })),
    deletionTombstones: tombstonesRes.rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      deletedAt: toIsoString(row.deleted_at),
    })),
    backupSettings: settings,
  }
}

export async function exportOwnerBackup(options: ExportBackupOptions): Promise<ExportBackupResult> {
  const ownerId = await resolveOwnerId(options.pool, options.ownerId)
  if (!ownerId) {
    return { skipped: true, reason: 'backups_disabled' }
  }

  const settings = await getBackupSettings(options.pool, ownerId)
  if (!settings || settings.enabled !== true) {
    // Disabled by default: perform zero filesystem or snapshot operations.
    return { skipped: true, reason: 'backups_disabled' }
  }

  const encryptionKey = assertBackupEncryptionKey(options.encryptionKey)

  const snapshotData = await withTransaction(options.pool, async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    return readConsistentOwnerData(client, ownerId, settings)
  })

  const portraitBlobs: BackupArchivePayload['portraitBlobs'] = []
  for (const asset of snapshotData.portraitAssets) {
    const stream = await options.portraitStorage.getStream(asset.objectKey)
    const bytes = await readStreamBytes(stream)
    if (bytes.byteLength !== asset.byteLength) {
      throw new DomainError(
        'CONFLICT',
        `Portrait asset ${asset.id} byte length does not match database metadata.`,
      )
    }
    portraitBlobs.push({
      assetId: asset.id,
      objectKey: asset.objectKey,
      mediaType: asset.mediaType,
      byteLength: bytes.byteLength,
      sha256: sha256Hex(bytes),
      dataBase64: bytes.toString('base64'),
    })
  }

  const payload = BackupArchivePayloadSchema.parse({
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    ...snapshotData,
    portraitBlobs,
  })

  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
  const encryptedArchive = encryptBackupPayload(plaintext, encryptionKey)
  const archiveSha256 = sha256Hex(encryptedArchive)

  const timestampSlug = payload.createdAt.replace(/[:.]/g, '-')
  const snapshotKey = `backup-${timestampSlug}-${randomUUID().slice(0, 8)}.lhcbak`
  const canonicalDir = await ensureCanonicalBackupDir(options.backupDir)
  const archivePath = await writeEncryptedArchive(canonicalDir, snapshotKey, encryptedArchive)

  const recordCounts: Record<string, number> = {
    characters: payload.characters.length,
    conversations: payload.conversations.length,
    messages: payload.messages.length,
    memories: payload.memories.length,
    portraitAssets: payload.portraitAssets.length,
    generationAttempts: payload.generationAttempts.length,
    memorySuggestions: payload.memorySuggestions.length,
  }

  let insertedSnapshot: BackupSnapshotRecord
  let prunedKeys: string[] = []

  try {
    const dbOutcome = await withTransaction(options.pool, async (client) => {
      const inserted = await client.query<{
        id: string
        owner_id: string
        snapshot_key: string
        byte_length: string
        sha256: string
        record_counts: Record<string, number>
        created_at: Date | string
      }>(
        `INSERT INTO backup_snapshots (owner_id, snapshot_key, byte_length, sha256, record_counts)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING id::text, owner_id::text, snapshot_key, byte_length::text, sha256, record_counts, created_at`,
        [ownerId, snapshotKey, encryptedArchive.byteLength, archiveSha256, JSON.stringify(recordCounts)],
      )

      const prunedRes = await client.query<{ snapshot_key: string }>(
        `WITH ranked AS (
           SELECT id, snapshot_key,
                  ROW_NUMBER() OVER (ORDER BY id DESC) AS row_num
             FROM backup_snapshots
            WHERE owner_id = $1
         ),
         deleted AS (
           DELETE FROM backup_snapshots
            WHERE id IN (SELECT id FROM ranked WHERE row_num > $2)
            RETURNING snapshot_key
         )
         SELECT snapshot_key FROM deleted`,
        [ownerId, settings.retentionCount],
      )

      return {
        row: inserted.rows[0],
        prunedKeys: prunedRes.rows.map((row) => row.snapshot_key),
      }
    })

    insertedSnapshot = {
      id: dbOutcome.row.id,
      ownerId: dbOutcome.row.owner_id,
      snapshotKey: dbOutcome.row.snapshot_key,
      byteLength: Number.parseInt(dbOutcome.row.byte_length, 10),
      sha256: dbOutcome.row.sha256,
      recordCounts: dbOutcome.row.record_counts,
      createdAt: toIsoString(dbOutcome.row.created_at),
    }
    prunedKeys = dbOutcome.prunedKeys
  } catch (error) {
    await fs.unlink(archivePath).catch(() => {})
    throw error
  }

  for (const oldKey of prunedKeys) {
    if (!SAFE_SNAPSHOT_KEY.test(oldKey)) continue
    const oldPath = path.join(canonicalDir, oldKey)
    try {
      const stat = await fs.lstat(oldPath)
      if (!stat.isSymbolicLink() && stat.isFile()) {
        await fs.unlink(oldPath)
      }
    } catch (error) {
      if (!isErrnoException(error) || error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  return {
    skipped: false,
    snapshot: insertedSnapshot,
    archivePath,
    prunedCount: prunedKeys.length,
  }
}
