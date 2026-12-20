import type { PoolClient } from 'pg'
import {
  CharacterDraftSchema,
  CharacterProfileSchema,
  ConflictError,
  DomainError,
  IdSchema,
  UpdateCharacterSchema,
  parseInput,
  type ArchetypeId,
  type CharacterDraft,
  type CharacterRecord,
  type SeedPortraitKey,
} from '../../domain/contracts.ts'
import { getPgError, isPool, toIsoString, type DbExecutor } from '../pool.ts'
import { withTransaction } from '../transaction.ts'
import { SettingsRepo } from './settings-repo.ts'

interface CharacterRow {
  id: string
  seed_key: string | null
  name: string
  age: number
  archetype: ArchetypeId
  devotion: number
  boldness: number
  passion: number
  command: number
  profile: unknown
  portrait_seed_key: SeedPortraitKey | null
  portrait_asset_id: string | null
  revision: number
  created_at: Date | string
  updated_at: Date | string
}

const CHARACTER_COLUMNS = `
  id::text,
  seed_key,
  name,
  age,
  archetype,
  devotion,
  boldness,
  passion,
  command,
  profile,
  portrait_seed_key,
  portrait_asset_id::text,
  revision,
  created_at,
  updated_at
`

function mapCharacterRow(row: CharacterRow): CharacterRecord {
  const profile = CharacterProfileSchema.parse(row.profile)
  const portrait = row.portrait_asset_id
    ? { kind: 'private' as const, assetId: row.portrait_asset_id }
    : { kind: 'seed' as const, key: row.portrait_seed_key as SeedPortraitKey }

  return {
    id: row.id,
    seedKey: row.seed_key,
    name: row.name,
    age: row.age,
    archetype: row.archetype,
    traits: {
      devotion: row.devotion,
      boldness: row.boldness,
      passion: row.passion,
      command: row.command,
    },
    profile,
    portrait,
    revision: row.revision,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

async function deleteCharacterInClient(
  client: PoolClient,
  ownerId: string,
  characterId: string,
): Promise<{ deletedId: string; portraitAssetId: string | null }> {
  await SettingsRepo.ensureSettingsLockOrder(client, ownerId)
  const convRows = await client.query<{ id: string }>(
    `SELECT id::text
     FROM conversations
     WHERE owner_id = $1 AND character_id = $2
     FOR UPDATE`,
    [ownerId, characterId],
  )
  const convIds = convRows.rows.map((r) => r.id)

  if (convIds.length > 0) {
    const attemptRows = await client.query<{ id: string }>(
      `SELECT id::text
       FROM generation_attempts
       WHERE owner_id = $1 AND conversation_id = ANY($2::bigint[])
       FOR UPDATE`,
      [ownerId, convIds],
    )
    const attemptIds = attemptRows.rows.map((r) => r.id)

    await client.query(
      `UPDATE generation_attempts
       SET status = 'cancelled',
           error_code = 'DELETED',
           error_message = 'Character deleted during generation.',
           lease_expires_at = NULL,
           finished_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1
         AND conversation_id = ANY($2::bigint[])
         AND status IN ('queued', 'streaming')`,
      [ownerId, convIds],
    )
    if (attemptIds.length > 0) {
      await SettingsRepo.releaseOpenReservationsForAttempts(
        client,
        ownerId,
        attemptIds,
        'Released reservation on character deletion',
      )
    }
    await client.query(
      `INSERT INTO deletion_tombstones (owner_id, entity_type, entity_id)
       SELECT $1, 'conversation', cid
       FROM unnest($2::bigint[]) AS cid
       ON CONFLICT (owner_id, entity_type, entity_id) DO NOTHING`,
      [ownerId, convIds],
    )
  }

  await client.query(
    `INSERT INTO deletion_tombstones (owner_id, entity_type, entity_id)
     VALUES ($1, 'character', $2)
     ON CONFLICT (owner_id, entity_type, entity_id) DO NOTHING`,
    [ownerId, characterId],
  )

  const deleted = await client.query<{ id: string; portrait_asset_id: string | null }>(
    `DELETE FROM characters
     WHERE owner_id = $1 AND id = $2
     RETURNING id::text, portrait_asset_id::text`,
    [ownerId, characterId],
  )
  if (!deleted.rows[0]) {
    throw new DomainError('NOT_FOUND', 'Character not found.')
  }
  return {
    deletedId: deleted.rows[0].id,
    portraitAssetId: deleted.rows[0].portrait_asset_id,
  }
}

export const CharacterRepo = {
  async list(db: DbExecutor, ownerId: string): Promise<CharacterRecord[]> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const result = await db.query<CharacterRow>(
      `SELECT ${CHARACTER_COLUMNS}
       FROM characters
       WHERE owner_id = $1
       ORDER BY id ASC`,
      [parsedOwnerId],
    )
    return result.rows.map(mapCharacterRow)
  },

  async getById(db: DbExecutor, ownerId: string, characterId: string): Promise<CharacterRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedCharacterId = parseInput(IdSchema, characterId)
    const result = await db.query<CharacterRow>(
      `SELECT ${CHARACTER_COLUMNS}
       FROM characters
       WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedCharacterId],
    )
    return result.rows[0] ? mapCharacterRow(result.rows[0]) : null
  },

  async create(db: DbExecutor, ownerId: string, input: CharacterDraft): Promise<CharacterRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const draft = parseInput(CharacterDraftSchema, input)
    const seedKey = draft.portrait.kind === 'seed' ? draft.portrait.key : null
    const assetId = draft.portrait.kind === 'private' ? draft.portrait.assetId : null

    try {
      const result = await db.query<CharacterRow>(
        `INSERT INTO characters (
           owner_id, seed_key, name, age, archetype,
           devotion, boldness, passion, command,
           profile, portrait_seed_key, portrait_asset_id
         )
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
         RETURNING ${CHARACTER_COLUMNS}`,
        [
          parsedOwnerId,
          draft.name,
          draft.age,
          draft.archetype,
          draft.traits.devotion,
          draft.traits.boldness,
          draft.traits.passion,
          draft.traits.command,
          JSON.stringify(draft.profile),
          seedKey,
          assetId,
        ],
      )
      return mapCharacterRow(result.rows[0])
    } catch (error) {
      const pgErr = getPgError(error)
      if (pgErr?.code === '23503') {
        throw new DomainError('NOT_FOUND', 'Referenced owner or portrait asset was not found.', ['portrait'])
      }
      if (pgErr?.code === '23514') {
        throw new DomainError('INVALID_INPUT', 'Character constraints failed.')
      }
      throw error
    }
  },

  async update(
    db: DbExecutor,
    ownerId: string,
    characterId: string,
    input: CharacterDraft & { revision: number },
  ): Promise<CharacterRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedCharacterId = parseInput(IdSchema, characterId)
    const parsed = parseInput(UpdateCharacterSchema, {
      name: input.name,
      age: input.age,
      archetype: input.archetype,
      traits: input.traits,
      profile: input.profile,
      portrait: input.portrait,
      revision: input.revision,
    })
    const seedKey = parsed.portrait.kind === 'seed' ? parsed.portrait.key : null
    const assetId = parsed.portrait.kind === 'private' ? parsed.portrait.assetId : null

    try {
      const result = await db.query<CharacterRow>(
        `UPDATE characters
         SET name = $4,
             age = $5,
             archetype = $6,
             devotion = $7,
             boldness = $8,
             passion = $9,
             command = $10,
             profile = $11::jsonb,
             portrait_seed_key = $12,
             portrait_asset_id = $13,
             revision = revision + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE owner_id = $1 AND id = $2 AND revision = $3
         RETURNING ${CHARACTER_COLUMNS}`,
        [
          parsedOwnerId,
          parsedCharacterId,
          parsed.revision,
          parsed.name,
          parsed.age,
          parsed.archetype,
          parsed.traits.devotion,
          parsed.traits.boldness,
          parsed.traits.passion,
          parsed.traits.command,
          JSON.stringify(parsed.profile),
          seedKey,
          assetId,
        ],
      )
      if (result.rows[0]) {
        return mapCharacterRow(result.rows[0])
      }
    } catch (error) {
      const pgErr = getPgError(error)
      if (pgErr?.code === '23503') {
        throw new DomainError('NOT_FOUND', 'Referenced portrait asset was not found.', ['portrait'])
      }
      throw error
    }

    const exists = await db.query<{ id: string }>(
      `SELECT id::text FROM characters WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedCharacterId],
    )
    if (exists.rows[0]) {
      throw new ConflictError('Character was modified elsewhere; reload before saving.')
    }
    throw new DomainError('NOT_FOUND', 'Character not found.')
  },

  async remove(
    db: DbExecutor,
    ownerId: string,
    characterId: string,
  ): Promise<{ deletedId: string; portraitAssetId: string | null }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedCharacterId = parseInput(IdSchema, characterId)
    if (isPool(db)) {
      return withTransaction(db, (client) => deleteCharacterInClient(client, parsedOwnerId, parsedCharacterId))
    }
    return deleteCharacterInClient(db, parsedOwnerId, parsedCharacterId)
  },
}
