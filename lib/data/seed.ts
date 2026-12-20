import type { PoolClient } from 'pg'
import { INITIAL_CHARACTERS, type CharacterMuse } from '../characters-data.ts'
import {
  CharacterDraftSchema,
  DomainError,
  MemoryDraftSchema,
  SEED_PORTRAITS,
  parseInput,
  type CharacterDraft,
  type CharacterRecord,
  type MemoryDraft,
  type OwnerRecord,
  type SeedPortraitKey,
} from '../domain/contracts.ts'
import { isPool, type DbExecutor } from './pool.ts'
import { withTransaction } from './transaction.ts'
import { OwnerRepo } from './repositories/owner-repo.ts'
import { CharacterRepo } from './repositories/character-repo.ts'

const SEED_PORTRAIT_SET = new Set<string>(SEED_PORTRAITS)

export function extractSeedPortraitKey(portraitPath: string): SeedPortraitKey {
  const match = /^\/images\/char-([a-z]+)\.png$/.exec(portraitPath)
  if (!match || !SEED_PORTRAIT_SET.has(match[1])) {
    throw new DomainError('INVALID_INPUT', `Unsupported seed portrait reference: ${portraitPath}`, ['portrait'])
  }
  return match[1] as SeedPortraitKey
}

export function buildSeedCharacterDraft(muse: CharacterMuse): CharacterDraft {
  return parseInput(CharacterDraftSchema, {
    name: muse.name,
    age: muse.age,
    archetype: muse.archetype,
    traits: muse.traits,
    profile: {
      epithet: muse.epithet,
      location: muse.location,
      hour: muse.hour,
      quote: muse.quote,
      editorialBio: muse.editorialBio,
      voiceSignature: muse.voiceSignature,
      openingMessage: muse.openingMessage,
      traitPills: muse.traitPills,
      sensoryNotes: muse.sensoryNotes,
      defaultScene: {
        title: muse.defaultScenarioTitle,
        setting: muse.defaultScenarioSetting,
        userRole: muse.defaultUserRole,
        intensity: muse.defaultIntensity,
      },
    },
    portrait: {
      kind: 'seed',
      key: extractSeedPortraitKey(muse.portrait),
    },
  })
}

export function getStarterMemoriesForSeedKey(seedKey: string): MemoryDraft[] {
  const muse = INITIAL_CHARACTERS.find((item) => item.id === seedKey)
  if (!muse) return []
  return muse.memories.map((memory) =>
    parseInput(MemoryDraftSchema, {
      category: memory.category,
      content: memory.content,
      pinned: memory.pinned,
      emotionalWeight: memory.emotionalWeight,
    }),
  )
}

export interface EnsureOwnerAndSeedResult {
  owner: OwnerRecord
  characters: CharacterRecord[]
  newlySeededCount: number
}

async function seedInsideClient(
  client: PoolClient,
  authUserId: string,
  options?: { ageDeclared21Plus?: boolean; twoFactorEnforced?: boolean; defaultOllamaBaseUrl?: string },
): Promise<EnsureOwnerAndSeedResult> {
  let owner = await OwnerRepo.getOwnerByAuthUserId(client, authUserId)
  if (!owner) {
    owner = await OwnerRepo.createOwner(client, {
      authUserId,
      ageDeclared21Plus: options?.ageDeclared21Plus ?? false,
      twoFactorEnforced: options?.twoFactorEnforced ?? false,
    })
  } else if (
    (options?.ageDeclared21Plus !== undefined && options.ageDeclared21Plus && !owner.ageDeclared21Plus)
    || (options?.twoFactorEnforced !== undefined && options.twoFactorEnforced && !owner.twoFactorEnforced)
  ) {
    owner = await OwnerRepo.updateOwnerSecurityFlags(client, owner.id, {
      ageDeclared21Plus: options?.ageDeclared21Plus ? true : undefined,
      twoFactorEnforced: options?.twoFactorEnforced ? true : undefined,
    })
  }

  const initialOllamaBaseUrl =
    options?.defaultOllamaBaseUrl?.trim() || process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434'
  await client.query(
    `INSERT INTO provider_settings (owner_id, ollama_base_url) VALUES ($1, $2) ON CONFLICT (owner_id) DO NOTHING`,
    [owner.id, initialOllamaBaseUrl],
  )

  let newlySeededCount = 0
  for (const muse of INITIAL_CHARACTERS) {
    const draft = buildSeedCharacterDraft(muse)
    if (draft.portrait.kind !== 'seed') continue
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO characters (
         owner_id, seed_key, name, age, archetype,
         devotion, boldness, passion, command,
         profile, portrait_seed_key, portrait_asset_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, NULL)
       ON CONFLICT (owner_id, seed_key) DO NOTHING
       RETURNING id`,
      [
        owner.id,
        muse.id,
        draft.name,
        draft.age,
        draft.archetype,
        draft.traits.devotion,
        draft.traits.boldness,
        draft.traits.passion,
        draft.traits.command,
        JSON.stringify(draft.profile),
        draft.portrait.key,
      ],
    )
    if (inserted.rowCount && inserted.rowCount > 0) {
      newlySeededCount += 1
    }
  }

  const characters = await CharacterRepo.list(client, owner.id)
  return { owner, characters, newlySeededCount }
}

export async function ensureOwnerAndSeedCharacters(
  db: DbExecutor,
  authUserId: string,
  options?: { ageDeclared21Plus?: boolean; twoFactorEnforced?: boolean; defaultOllamaBaseUrl?: string },
): Promise<EnsureOwnerAndSeedResult> {
  if (isPool(db)) {
    return withTransaction(db, (client) => seedInsideClient(client, authUserId, options))
  }
  return seedInsideClient(db, authUserId, options)
}
