import type { PoolClient } from 'pg'
import {
  ConflictError,
  CreateConversationSchema,
  DomainError,
  IdSchema,
  PageSchema,
  UpdateConversationSchema,
  parseInput,
  type ConversationRecord,
  type MemoryDraft,
  type Page,
  type Scene,
} from '../../domain/contracts.ts'
import { getPgError, isPool, toIsoString, type DbExecutor } from '../pool.ts'
import { withTransaction } from '../transaction.ts'
import { SettingsRepo } from './settings-repo.ts'

interface ConversationRow {
  id: string
  character_id: string
  title: string
  scene_title: string
  scene_setting: string
  user_role: string
  intensity: number
  revision: number
  created_at: Date | string
  updated_at: Date | string
}

const CONVERSATION_COLUMNS = `
  id::text,
  character_id::text,
  title,
  scene_title,
  scene_setting,
  user_role,
  intensity,
  revision,
  created_at,
  updated_at
`

function mapConversationRow(row: ConversationRow): ConversationRecord {
  return {
    id: row.id,
    characterId: row.character_id,
    title: row.title,
    scene: {
      title: row.scene_title,
      setting: row.scene_setting,
      userRole: row.user_role,
      intensity: row.intensity,
    },
    revision: row.revision,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

async function createConversationInClient(
  client: PoolClient,
  ownerId: string,
  input: { characterId: string; title: string; scene: Scene; starterMemories?: MemoryDraft[] },
): Promise<ConversationRecord> {
  const parsed = parseInput(CreateConversationSchema, input)
  let row: ConversationRow
  try {
    const result = await client.query<ConversationRow>(
      `INSERT INTO conversations (
         owner_id, character_id, title, scene_title, scene_setting, user_role, intensity
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${CONVERSATION_COLUMNS}`,
      [
        ownerId,
        parsed.characterId,
        parsed.title,
        parsed.scene.title,
        parsed.scene.setting,
        parsed.scene.userRole,
        parsed.scene.intensity,
      ],
    )
    row = result.rows[0]
  } catch (error) {
    const pgErr = getPgError(error)
    if (pgErr?.code === '23503') {
      throw new DomainError('NOT_FOUND', 'Character not found.', ['characterId'])
    }
    throw error
  }

  if (parsed.starterMemories && parsed.starterMemories.length > 0) {
    for (const memory of parsed.starterMemories) {
      await client.query(
        `INSERT INTO conversation_memories (
           owner_id, conversation_id, category, content, pinned, emotional_weight, source
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'story')`,
        [ownerId, row.id, memory.category, memory.content, memory.pinned, memory.emotionalWeight],
      )
    }
  }

  return mapConversationRow(row)
}

async function deleteConversationInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
): Promise<{ deletedId: string }> {
  // Enforce canonical lock DAG: provider_settings -> conversations -> generation_attempts.
  await SettingsRepo.ensureSettingsLockOrder(client, ownerId)
  const convLock = await client.query<{ id: string }>(
    `SELECT id::text
     FROM conversations
     WHERE owner_id = $1 AND id = $2
     FOR UPDATE`,
    [ownerId, conversationId],
  )
  if (!convLock.rows[0]) {
    throw new DomainError('NOT_FOUND', 'Conversation not found.')
  }

  const attemptRows = await client.query<{ id: string }>(
    `SELECT id::text
     FROM generation_attempts
     WHERE owner_id = $1 AND conversation_id = $2
     FOR UPDATE`,
    [ownerId, conversationId],
  )
  const attemptIds = attemptRows.rows.map((r) => r.id)

  await client.query(
    `UPDATE generation_attempts
     SET status = 'cancelled',
         error_code = 'DELETED',
         error_message = 'Conversation deleted during generation.',
         lease_expires_at = NULL,
         finished_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1
       AND conversation_id = $2
       AND status IN ('queued', 'streaming')`,
    [ownerId, conversationId],
  )

  if (attemptIds.length > 0) {
    await SettingsRepo.releaseOpenReservationsForAttempts(
      client,
      ownerId,
      attemptIds,
      'Released reservation on conversation deletion',
    )
  }

  await client.query(
    `INSERT INTO deletion_tombstones (owner_id, entity_type, entity_id)
     VALUES ($1, 'conversation', $2)
     ON CONFLICT (owner_id, entity_type, entity_id) DO NOTHING`,
    [ownerId, conversationId],
  )

  const deleted = await client.query<{ id: string }>(
    `DELETE FROM conversations
     WHERE owner_id = $1 AND id = $2
     RETURNING id::text`,
    [ownerId, conversationId],
  )
  if (!deleted.rows[0]) {
    throw new DomainError('NOT_FOUND', 'Conversation not found.')
  }
  return { deletedId: deleted.rows[0].id }
}

export const ConversationRepo = {
  async listByCharacter(
    db: DbExecutor,
    ownerId: string,
    characterId: string,
    page: { limit?: number; before?: string } = {},
  ): Promise<Page<ConversationRecord>> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedCharacterId = parseInput(IdSchema, characterId)
    const parsedPage = parseInput(PageSchema, page)
    const params: unknown[] = [parsedOwnerId, parsedCharacterId, parsedPage.limit + 1]
    const cursorClause = parsedPage.before ? `AND id < $4` : ''
    if (parsedPage.before) params.push(parsedPage.before)

    const result = await db.query<ConversationRow>(
      `SELECT ${CONVERSATION_COLUMNS}
       FROM conversations
       WHERE owner_id = $1 AND character_id = $2 ${cursorClause}
       ORDER BY id DESC
       LIMIT $3`,
      params,
    )
    const hasMore = result.rows.length > parsedPage.limit
    const slice = (hasMore ? result.rows.slice(0, parsedPage.limit) : result.rows).map(mapConversationRow)
    return {
      items: slice,
      nextCursor: hasMore && slice.length > 0 ? slice[slice.length - 1].id : null,
    }
  },

  async getById(db: DbExecutor, ownerId: string, conversationId: string): Promise<ConversationRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const result = await db.query<ConversationRow>(
      `SELECT ${CONVERSATION_COLUMNS}
       FROM conversations
       WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedConversationId],
    )
    return result.rows[0] ? mapConversationRow(result.rows[0]) : null
  },

  async create(
    db: DbExecutor,
    ownerId: string,
    input: { characterId: string; title: string; scene: Scene; starterMemories?: MemoryDraft[] },
  ): Promise<ConversationRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    if (isPool(db)) {
      return withTransaction(db, (client) => createConversationInClient(client, parsedOwnerId, input))
    }
    return createConversationInClient(db, parsedOwnerId, input)
  },

  async update(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    input: { title: string; scene: Scene; revision: number },
  ): Promise<ConversationRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsed = parseInput(UpdateConversationSchema, input)

    const result = await db.query<ConversationRow>(
      `UPDATE conversations
       SET title = $4,
           scene_title = $5,
           scene_setting = $6,
           user_role = $7,
           intensity = $8,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1 AND id = $2 AND revision = $3
       RETURNING ${CONVERSATION_COLUMNS}`,
      [
        parsedOwnerId,
        parsedConversationId,
        parsed.revision,
        parsed.title,
        parsed.scene.title,
        parsed.scene.setting,
        parsed.scene.userRole,
        parsed.scene.intensity,
      ],
    )
    if (result.rows[0]) {
      return mapConversationRow(result.rows[0])
    }

    const exists = await db.query<{ id: string }>(
      `SELECT id::text FROM conversations WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedConversationId],
    )
    if (exists.rows[0]) {
      throw new ConflictError('Conversation was modified elsewhere; reload before saving.')
    }
    throw new DomainError('NOT_FOUND', 'Conversation not found.')
  },

  async remove(db: DbExecutor, ownerId: string, conversationId: string): Promise<{ deletedId: string }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    if (isPool(db)) {
      return withTransaction(db, (client) => deleteConversationInClient(client, parsedOwnerId, parsedConversationId))
    }
    return deleteConversationInClient(db, parsedOwnerId, parsedConversationId)
  },

  async isDeleted(db: DbExecutor, ownerId: string, conversationId: string): Promise<boolean> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const result = await db.query<{ id: string }>(
      `SELECT id::text
       FROM deletion_tombstones
       WHERE owner_id = $1 AND entity_type = 'conversation' AND entity_id = $2`,
      [parsedOwnerId, parsedConversationId],
    )
    return result.rows.length > 0
  },
}
