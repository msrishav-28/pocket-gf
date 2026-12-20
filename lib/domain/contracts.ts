import { z } from 'zod'

export const ARCHETYPE_IDS = ['traditional', 'shy', 'outgoing', 'sexy', 'seductive', 'playful', 'horny', 'edgy'] as const
export const MEMORY_CATEGORIES = ['Core Bond', 'Shared Secret', 'Sensory Preference', 'Boundary & Desire', 'Recent Episode'] as const
export const SEED_PORTRAITS = ['clara', 'yuki', 'sienna', 'valentina', 'delphine', 'chloe', 'nadia', 'roxy'] as const
export const PROVIDER_KINDS = ['ollama', 'openrouter'] as const
export const STORAGE_DRIVERS = ['local', 'vercel'] as const
export const PORTRAIT_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MEMORY_SOURCES = ['manual', 'story'] as const
export const MEMORY_SUGGESTION_STATUSES = ['pending', 'approved', 'rejected'] as const
export const GENERATION_STATUSES = ['queued', 'streaming', 'completed', 'failed', 'interrupted', 'cancelled'] as const
export const SPEND_ENTRY_TYPES = ['reserve', 'settle', 'release'] as const

export type ArchetypeId = typeof ARCHETYPE_IDS[number]
export type MemoryCategory = typeof MEMORY_CATEGORIES[number]
export type SeedPortraitKey = typeof SEED_PORTRAITS[number]
export type ProviderKind = typeof PROVIDER_KINDS[number]
export type StorageDriver = typeof STORAGE_DRIVERS[number]
export type PortraitMediaType = typeof PORTRAIT_MEDIA_TYPES[number]
export type MemorySource = typeof MEMORY_SOURCES[number]
export type MemorySuggestionStatus = typeof MEMORY_SUGGESTION_STATUSES[number]
export type GenerationStatus = typeof GENERATION_STATUSES[number]
export type SpendEntryType = typeof SPEND_ENTRY_TYPES[number]

// PostgreSQL BIGINT identifiers stay decimal strings across JSON boundaries.
export const IdSchema = z.string().refine((id) => /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n)
export const RevisionSchema = z.number().int().min(1).max(2147483646)
const text = (maximum: number) => z.string().max(maximum).refine((value) => value.trim().length > 0)

function normalizeNonNegativeMoney(value: string | number): string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 999999.999999) return null
    return value.toFixed(6)
  }
  const trimmed = value.trim()
  const match = /^(\d{1,6})(?:\.(\d{1,6}))?$/.exec(trimmed)
  if (!match) return null
  const whole = String(Number.parseInt(match[1], 10))
  const frac = (match[2] ?? '').padEnd(6, '0')
  return `${whole}.${frac}`
}

export const MoneyAmountSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const normalized = normalizeNonNegativeMoney(value)
    if (normalized === null) {
      ctx.addIssue({ code: 'custom', message: 'Expected non-negative decimal amount with up to 6 decimal places.' })
      return z.NEVER
    }
    return normalized
  })

const HttpUrlSchema = z.string().trim().min(1).max(500).refine((value) => {
  try {
    const url = new URL(value)
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
})

export const TraitsSchema = z.strictObject({
  devotion: z.number().int().min(0).max(100),
  boldness: z.number().int().min(0).max(100),
  passion: z.number().int().min(0).max(100),
  command: z.number().int().min(0).max(100),
})
export type CharacterTraits = z.infer<typeof TraitsSchema>

export const SceneSchema = z.strictObject({
  title: text(200),
  setting: text(12000),
  userRole: text(500),
  intensity: z.number().int().min(1).max(5),
})

export const CharacterProfileSchema = z.strictObject({
  epithet: text(200),
  location: text(200),
  hour: text(100),
  quote: text(8000),
  editorialBio: text(8000),
  voiceSignature: text(2000),
  openingMessage: text(16000),
  traitPills: z.array(z.string().trim().min(1).max(60)).min(1).max(16),
  sensoryNotes: z.strictObject({ scent: text(500), soundtrack: text(500), libation: text(500), attire: text(500) }),
  defaultScene: SceneSchema,
})

export const PortraitReferenceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('seed'), key: z.enum(SEED_PORTRAITS) }),
  z.strictObject({ kind: z.literal('private'), assetId: IdSchema }),
])

export const CharacterDraftSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  age: z.number().int().min(21).max(32767),
  archetype: z.enum(ARCHETYPE_IDS),
  traits: TraitsSchema,
  profile: CharacterProfileSchema,
  portrait: PortraitReferenceSchema,
})
export const UpdateCharacterSchema = z.strictObject({
  ...CharacterDraftSchema.shape,
  revision: RevisionSchema,
})
export type CharacterDraft = z.infer<typeof CharacterDraftSchema>
export type Scene = z.infer<typeof SceneSchema>

export const MemoryDraftSchema = z.strictObject({
  category: z.enum(MEMORY_CATEGORIES),
  content: text(6000),
  pinned: z.boolean(),
  emotionalWeight: z.number().int().min(1).max(100),
})
export type MemoryDraft = z.infer<typeof MemoryDraftSchema>

export const UpdateMemorySchema = z.strictObject({
  ...MemoryDraftSchema.shape,
  revision: RevisionSchema,
})

export const PinMemorySchema = z.strictObject({
  pinned: z.boolean(),
  revision: RevisionSchema,
})

export const CreateConversationSchema = z.strictObject({
  characterId: IdSchema,
  title: z.string().trim().min(1).max(200),
  scene: SceneSchema,
  starterMemories: z.array(MemoryDraftSchema).max(32).optional(),
})

export const UpdateConversationSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  scene: SceneSchema,
  revision: RevisionSchema,
})

export const UserMessageSchema = z.strictObject({
  clientRequestId: z.string().uuid(),
  content: text(64000),
})

export const MemorySuggestionSchema = z.strictObject({
  category: z.enum(MEMORY_CATEGORIES),
  content: text(6000),
  emotionalWeight: z.number().int().min(1).max(100),
  generationAttemptId: IdSchema.optional(),
})
export type MemorySuggestionInput = z.infer<typeof MemorySuggestionSchema>

export const ProviderSettingsSchema = z.strictObject({
  activeProvider: z.enum(PROVIDER_KINDS),
  ollamaBaseUrl: HttpUrlSchema,
  ollamaModel: z.string().trim().min(1).max(200).nullable(),
  openrouterModel: z.string().trim().min(1).max(200).nullable(),
  openrouterProvider: z.string().trim().min(1).max(120).nullable().optional(),
  openrouterEnabled: z.boolean(),
  openrouterPrepaidCap: MoneyAmountSchema,
})

export const UpdateProviderSettingsSchema = z.strictObject({
  ...ProviderSettingsSchema.shape,
  revision: RevisionSchema,
})

export const PageSchema = z.strictObject({
  limit: z.number().int().min(1).max(100).default(30),
  before: IdSchema.optional(),
})

export const ERROR_CODES = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'GENERATION_IN_PROGRESS',
  'DELETED',
  'AUTH_REQUIRED',
  'TWO_FACTOR_REQUIRED',
  'AGE_VERIFICATION_REQUIRED',
  'FORBIDDEN',
  'SPEND_LIMIT_EXCEEDED',
  'UNAVAILABLE',
] as const
export type ErrorCode = typeof ERROR_CODES[number]

export class DomainError extends Error {
  readonly code: ErrorCode
  readonly fields: readonly string[]

  constructor(code: ErrorCode, message: string, fields: string[] = []) {
    super(message)
    this.name = 'DomainError'
    this.code = code
    this.fields = Object.freeze([...new Set(fields)])
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'The record was modified elsewhere; reload and review before saving.', fields: string[] = ['revision']) {
    super('CONFLICT', message, fields)
    this.name = 'ConflictError'
  }
}

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new DomainError('INVALID_INPUT', 'Some supplied fields are invalid.', result.error.issues.map((issue) => issue.path.join('.') || 'input'))
  }
  return result.data
}

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

export interface OwnerRecord {
  id: string
  authUserId: string
  ageDeclared21Plus: boolean
  twoFactorEnforced: boolean
  createdAt: string
}

export interface PortraitAssetRecord {
  id: string
  ownerId: string
  storageDriver: StorageDriver
  objectKey: string
  mediaType: PortraitMediaType
  byteLength: number
  width: number
  height: number
  createdAt: string
}

export interface CharacterRecord extends CharacterDraft {
  id: string
  seedKey: string | null
  revision: number
  createdAt: string
  updatedAt: string
}

export interface ConversationRecord {
  id: string
  characterId: string
  title: string
  scene: Scene
  revision: number
  createdAt: string
  updatedAt: string
}

export interface MessageRecord {
  id: string
  conversationId: string
  sequence: string
  role: 'user' | 'assistant'
  content: string
  clientRequestId: string | null
  createdAt: string
}

export interface MemoryRecord {
  id: string
  conversationId: string
  category: MemoryCategory
  content: string
  pinned: boolean
  emotionalWeight: number
  source: MemorySource
  revision: number
  createdAt: string
  updatedAt: string
}

export interface MemorySuggestionRecord {
  id: string
  conversationId: string
  category: MemoryCategory
  content: string
  emotionalWeight: number
  status: MemorySuggestionStatus
  approvedMemoryId: string | null
  generationAttemptId: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface GenerationAttemptRecord {
  id: string
  conversationId: string
  userMessageId: string
  assistantMessageId: string | null
  provider: ProviderKind
  model: string
  status: GenerationStatus
  partialContent: string
  errorCode: string | null
  errorMessage: string | null
  cost: string | null
  leaseExpiresAt: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProviderSettingsRecord {
  ownerId: string
  activeProvider: ProviderKind
  ollamaBaseUrl: string
  ollamaModel: string | null
  openrouterModel: string | null
  openrouterProvider: string | null
  openrouterEnabled: boolean
  openrouterPrepaidCap: string
  openrouterSpent: string
  revision: number
  createdAt: string
  updatedAt: string
}

export interface SpendLedgerRecord {
  id: string
  ownerId: string
  generationAttemptId: string | null
  provider: ProviderKind
  entryType: SpendEntryType
  amount: string
  delta: string
  note: string | null
  createdAt: string
}
