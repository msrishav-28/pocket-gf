import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
} from 'node:crypto'
import { z } from 'zod'
import {
  ARCHETYPE_IDS,
  DomainError,
  GENERATION_STATUSES,
  IdSchema,
  MEMORY_CATEGORIES,
  MEMORY_SOURCES,
  MEMORY_SUGGESTION_STATUSES,
  PORTRAIT_MEDIA_TYPES,
  PROVIDER_KINDS,
  SEED_PORTRAITS,
  SPEND_ENTRY_TYPES,
  STORAGE_DRIVERS,
} from '../domain/contracts.ts'

const MAGIC_HEADER = Buffer.from('LHCBAK1\0', 'ascii')
const SALT_BYTES = 16
const IV_BYTES = 12
const AUTH_TAG_BYTES = 16
const KEY_BYTES = 32
const MIN_KEY_LENGTH = 32
const HEADER_BYTES = MAGIC_HEADER.length + SALT_BYTES + IV_BYTES + AUTH_TAG_BYTES

export function generateBackupKey(): string {
  return randomBytes(KEY_BYTES).toString('hex')
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function assertBackupEncryptionKey(rawKey: string | undefined): string {
  if (typeof rawKey !== 'string') {
    throw new DomainError('INVALID_INPUT', 'BACKUP_ENCRYPTION_KEY is required for encrypted backups.', ['BACKUP_ENCRYPTION_KEY'])
  }
  const trimmed = rawKey.trim()
  if (trimmed.length < MIN_KEY_LENGTH) {
    throw new DomainError(
      'INVALID_INPUT',
      `BACKUP_ENCRYPTION_KEY must be at least ${MIN_KEY_LENGTH} characters.`,
      ['BACKUP_ENCRYPTION_KEY'],
    )
  }
  return trimmed
}

function deriveAesKey(rawKey: string, salt: Buffer): Buffer {
  return scryptSync(rawKey, salt, KEY_BYTES, { N: 16384, r: 8, p: 1 })
}

export function encryptBackupPayload(plaintext: Uint8Array, rawKey: string): Buffer {
  const keyMaterial = assertBackupEncryptionKey(rawKey)
  const salt = randomBytes(SALT_BYTES)
  const iv = randomBytes(IV_BYTES)
  const derivedKey = deriveAesKey(keyMaterial, salt)

  try {
    const cipher = createCipheriv('aes-256-gcm', derivedKey, iv)
    cipher.setAAD(MAGIC_HEADER)
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
    const authTag = cipher.getAuthTag()
    return Buffer.concat([MAGIC_HEADER, salt, iv, authTag, ciphertext])
  } finally {
    derivedKey.fill(0)
  }
}

export function decryptBackupPayload(encrypted: Uint8Array, rawKey: string): Buffer {
  const keyMaterial = assertBackupEncryptionKey(rawKey)
  const buffer = Buffer.isBuffer(encrypted)
    ? encrypted
    : Buffer.from(encrypted.buffer, encrypted.byteOffset, encrypted.byteLength)

  if (buffer.length <= HEADER_BYTES) {
    throw new DomainError('INVALID_INPUT', 'Encrypted backup archive is truncated or malformed.', ['archive'])
  }

  const magic = buffer.subarray(0, MAGIC_HEADER.length)
  if (!magic.equals(MAGIC_HEADER)) {
    throw new DomainError('INVALID_INPUT', 'Backup archive header is unrecognized.', ['archive'])
  }

  let offset = MAGIC_HEADER.length
  const salt = buffer.subarray(offset, offset + SALT_BYTES)
  offset += SALT_BYTES
  const iv = buffer.subarray(offset, offset + IV_BYTES)
  offset += IV_BYTES
  const authTag = buffer.subarray(offset, offset + AUTH_TAG_BYTES)
  offset += AUTH_TAG_BYTES
  const ciphertext = buffer.subarray(offset)

  const derivedKey = deriveAesKey(keyMaterial, salt)
  try {
    const decipher = createDecipheriv('aes-256-gcm', derivedKey, iv)
    decipher.setAAD(MAGIC_HEADER)
    decipher.setAuthTag(authTag)
    return Buffer.concat([decipher.update(ciphertext), decipher.final()])
  } catch {
    throw new DomainError('FORBIDDEN', 'Failed to decrypt or authenticate backup archive.', ['BACKUP_ENCRYPTION_KEY'])
  } finally {
    derivedKey.fill(0)
  }
}

const IsoTimestampSchema = z.string().datetime({ offset: true })

export const BackupUserSchema = z.strictObject({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(200),
  email: z.string().min(3).max(320),
  emailVerified: z.boolean(),
  image: z.string().nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
  twoFactorEnabled: z.boolean(),
})

export const BackupAccountSchema = z.strictObject({
  id: z.string().min(1).max(128),
  userId: z.string().min(1).max(128),
  accountId: z.string().min(1).max(256),
  providerId: z.string().min(1).max(128),
  accessToken: z.string().nullable(),
  refreshToken: z.string().nullable(),
  idToken: z.string().nullable(),
  accessTokenExpiresAt: IsoTimestampSchema.nullable(),
  refreshTokenExpiresAt: IsoTimestampSchema.nullable(),
  scope: z.string().nullable(),
  password: z.string().nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupTwoFactorSchema = z.strictObject({
  id: z.string().min(1).max(128),
  userId: z.string().min(1).max(128),
  secret: z.string().min(1).max(512),
  backupCodes: z.string().min(1).max(8192),
})

export const BackupOwnerSchema = z.strictObject({
  id: IdSchema,
  authUserId: z.string().min(1).max(128),
  singleton: z.literal(true),
  ageDeclared21Plus: z.boolean(),
  twoFactorEnforced: z.boolean(),
  createdAt: IsoTimestampSchema,
})

export const BackupPortraitAssetSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  storageDriver: z.enum(STORAGE_DRIVERS),
  objectKey: z.string().min(1).max(300),
  mediaType: z.enum(PORTRAIT_MEDIA_TYPES),
  byteLength: z.number().int().min(1).max(3 * 1024 * 1024),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
  createdAt: IsoTimestampSchema,
})

export const BackupPortraitBlobSchema = z.strictObject({
  assetId: IdSchema,
  objectKey: z.string().min(1).max(300),
  mediaType: z.enum(PORTRAIT_MEDIA_TYPES),
  byteLength: z.number().int().min(1).max(3 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  dataBase64: z.string().min(1),
})

export const BackupCharacterSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  seedKey: z.string().nullable(),
  name: z.string().min(1).max(100),
  age: z.number().int().min(21),
  archetype: z.enum(ARCHETYPE_IDS),
  devotion: z.number().int().min(0).max(100),
  boldness: z.number().int().min(0).max(100),
  passion: z.number().int().min(0).max(100),
  command: z.number().int().min(0).max(100),
  profile: z.record(z.string(), z.unknown()),
  portraitSeedKey: z.enum(SEED_PORTRAITS).nullable(),
  portraitAssetId: IdSchema.nullable(),
  revision: z.number().int().min(1),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupConversationSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  characterId: IdSchema,
  title: z.string().min(1).max(200),
  sceneTitle: z.string().min(1).max(200),
  sceneSetting: z.string().min(1).max(12000),
  userRole: z.string().min(1).max(500),
  intensity: z.number().int().min(1).max(5),
  revision: z.number().int().min(1),
  nextMessageSequence: IdSchema,
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupMessageSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  conversationId: IdSchema,
  sequence: IdSchema,
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(64000),
  clientRequestId: z.string().uuid().nullable(),
  createdAt: IsoTimestampSchema,
})

export const BackupMemorySchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  conversationId: IdSchema,
  category: z.enum(MEMORY_CATEGORIES),
  content: z.string().min(1).max(6000),
  pinned: z.boolean(),
  emotionalWeight: z.number().int().min(1).max(100),
  source: z.enum(MEMORY_SOURCES),
  revision: z.number().int().min(1),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupProviderSettingsSchema = z.strictObject({
  ownerId: IdSchema,
  activeProvider: z.enum(PROVIDER_KINDS),
  ollamaBaseUrl: z.string().min(1).max(500),
  ollamaModel: z.string().nullable(),
  openrouterModel: z.string().nullable(),
  openrouterProvider: z.string().nullable().optional(),
  openrouterEnabled: z.boolean(),
  openrouterPrepaidCapNumeric: z.string(),
  openrouterSpentNumeric: z.string(),
  revision: z.number().int().min(1),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupGenerationAttemptSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  conversationId: IdSchema,
  userMessageId: IdSchema,
  assistantMessageId: IdSchema.nullable(),
  provider: z.enum(PROVIDER_KINDS),
  model: z.string().min(1).max(200),
  status: z.enum(GENERATION_STATUSES),
  partialContent: z.string().max(64000),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  costNumeric: z.string().nullable(),
  leaseExpiresAt: IsoTimestampSchema.nullable(),
  startedAt: IsoTimestampSchema.nullable(),
  finishedAt: IsoTimestampSchema.nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupMemorySuggestionSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  conversationId: IdSchema,
  category: z.enum(MEMORY_CATEGORIES),
  content: z.string().min(1).max(6000),
  emotionalWeight: z.number().int().min(1).max(100),
  status: z.enum(MEMORY_SUGGESTION_STATUSES),
  approvedMemoryId: IdSchema.nullable(),
  generationAttemptId: IdSchema.nullable(),
  createdAt: IsoTimestampSchema,
  reviewedAt: IsoTimestampSchema.nullable(),
})

export const BackupSpendLedgerSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  generationAttemptId: IdSchema.nullable(),
  provider: z.enum(PROVIDER_KINDS),
  entryType: z.enum(SPEND_ENTRY_TYPES),
  amountNumeric: z.string(),
  deltaNumeric: z.string(),
  note: z.string().nullable(),
  createdAt: IsoTimestampSchema,
})

export const BackupDeletionTombstoneSchema = z.strictObject({
  id: IdSchema,
  ownerId: IdSchema,
  entityType: z.enum(['character', 'conversation']),
  entityId: IdSchema,
  deletedAt: IsoTimestampSchema,
})

export const BackupSettingsSchema = z.strictObject({
  ownerId: IdSchema,
  enabled: z.boolean(),
  retentionCount: z.number().int().min(1).max(365),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
})

export const BackupArchivePayloadSchema = z.strictObject({
  formatVersion: z.literal(1),
  createdAt: IsoTimestampSchema,
  owner: BackupOwnerSchema,
  users: z.array(BackupUserSchema),
  accounts: z.array(BackupAccountSchema),
  twoFactors: z.array(BackupTwoFactorSchema),
  portraitAssets: z.array(BackupPortraitAssetSchema),
  portraitBlobs: z.array(BackupPortraitBlobSchema),
  characters: z.array(BackupCharacterSchema),
  conversations: z.array(BackupConversationSchema),
  messages: z.array(BackupMessageSchema),
  memories: z.array(BackupMemorySchema),
  providerSettings: z.array(BackupProviderSettingsSchema),
  generationAttempts: z.array(BackupGenerationAttemptSchema),
  memorySuggestions: z.array(BackupMemorySuggestionSchema),
  spendLedger: z.array(BackupSpendLedgerSchema),
  deletionTombstones: z.array(BackupDeletionTombstoneSchema),
  backupSettings: BackupSettingsSchema,
})

export type BackupArchivePayload = z.infer<typeof BackupArchivePayloadSchema>
