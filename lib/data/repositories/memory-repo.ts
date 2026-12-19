import type { PoolClient } from 'pg'
import { z } from 'zod'
import {
  ConflictError,
  DomainError,
  IdSchema,
  MEMORY_SOURCES,
  MEMORY_SUGGESTION_STATUSES,
  MemoryDraftSchema,
  MemorySuggestionSchema,
  PinMemorySchema,
  UpdateMemorySchema,
  parseInput,
  type MemoryCategory,
  type MemoryDraft,
  type MemoryRecord,
  type MemorySource,
  type MemorySuggestionInput,
  type MemorySuggestionRecord,
  type MemorySuggestionStatus,
} from '../../domain/contracts.ts'
import { getPgError, isPool, toIsoString, type DbExecutor } from '../pool.ts'
import { withTransaction } from '../transaction.ts'

const CreateSuggestionsSchema = z.array(MemorySuggestionSchema).min(1).max(20)
const SourceSchema = z.enum(MEMORY_SOURCES)
const SuggestionStatusSchema = z.enum(MEMORY_SUGGESTION_STATUSES)

interface MemoryRow {
  id: string
  conversation_id: string
  category: MemoryCategory
  content: string
  pinned: boolean
  emotional_weight: number
  source: MemorySource
  revision: number
  created_at: Date | string
  updated_at: Date | string
}

interface SuggestionRow {
  id: string
  conversation_id: string
  category: MemoryCategory
  content: string
  emotional_weight: number
  status: MemorySuggestionStatus
  approved_memory_id: string | null
  generation_attempt_id: string | null
  created_at: Date | string
  reviewed_at: Date | string | null
}

const MEMORY_COLUMNS = `
  id::text,
  conversation_id::text,
  category,
  content,
  pinned,
  emotional_weight,
  source,
  revision,
  created_at,
  updated_at
`

const SUGGESTION_COLUMNS = `
  id::text,
  conversation_id::text,
  category,
  content,
  emotional_weight,
  status,
  approved_memory_id::text,
  generation_attempt_id::text,
  created_at,
  reviewed_at
`

function mapMemoryRow(row: MemoryRow): MemoryRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    category: row.category,
    content: row.content,
    pinned: row.pinned,
    emotionalWeight: row.emotional_weight,
    source: row.source,
    revision: row.revision,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapSuggestionRow(row: SuggestionRow): MemorySuggestionRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    category: row.category,
    content: row.content,
    emotionalWeight: row.emotional_weight,
    status: row.status,
    approvedMemoryId: row.approved_memory_id,
    generationAttemptId: row.generation_attempt_id,
    createdAt: toIsoString(row.created_at),
    reviewedAt: row.reviewed_at ? toIsoString(row.reviewed_at) : null,
  }
}

async function createSuggestionsInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
  suggestions: MemorySuggestionInput[],
): Promise<MemorySuggestionRecord[]> {
  const parsed = parseInput(CreateSuggestionsSchema, suggestions)
  const created: MemorySuggestionRecord[] = []
  try {
    for (const item of parsed) {
      const result = await client.query<SuggestionRow>(
        `INSERT INTO memory_suggestions (
           owner_id, conversation_id, category, content, emotional_weight, generation_attempt_id
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${SUGGESTION_COLUMNS}`,
        [
          ownerId,
          conversationId,
          item.category,
          item.content,
          item.emotionalWeight,
          item.generationAttemptId ?? null,
        ],
      )
      created.push(mapSuggestionRow(result.rows[0]))
    }
  } catch (error) {
    const pgErr = getPgError(error)
    if (pgErr?.code === '23503') {
      throw new DomainError('NOT_FOUND', 'Conversation or generation attempt not found.')
    }
    throw error
  }
  return created
}

async function approveSuggestionInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
  suggestionId: string,
): Promise<{ suggestion: MemorySuggestionRecord; memory: MemoryRecord }> {
  const existing = await client.query<SuggestionRow>(
    `SELECT ${SUGGESTION_COLUMNS}
     FROM memory_suggestions
     WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
     FOR UPDATE`,
    [ownerId, conversationId, suggestionId],
  )
  const row = existing.rows[0]
  if (!row) {
    throw new DomainError('NOT_FOUND', 'Memory suggestion not found.')
  }
  if (row.status === 'rejected') {
    throw new ConflictError('Rejected memory suggestions cannot be approved.', ['status'])
  }
  if (row.status === 'approved') {
    if (!row.approved_memory_id) {
      throw new ConflictError('Approved memory was already removed.', ['approvedMemoryId'])
    }
    const memRes = await client.query<MemoryRow>(
      `SELECT ${MEMORY_COLUMNS}
       FROM conversation_memories
       WHERE owner_id = $1 AND conversation_id = $2 AND id = $3`,
      [ownerId, conversationId, row.approved_memory_id],
    )
    if (!memRes.rows[0]) {
      throw new ConflictError('Approved memory was already removed.', ['approvedMemoryId'])
    }
    return {
      suggestion: mapSuggestionRow(row),
      memory: mapMemoryRow(memRes.rows[0]),
    }
  }

  const memInsert = await client.query<MemoryRow>(
    `INSERT INTO conversation_memories (
       owner_id, conversation_id, category, content, pinned, emotional_weight, source
     )
     VALUES ($1, $2, $3, $4, FALSE, $5, 'story')
     RETURNING ${MEMORY_COLUMNS}`,
    [ownerId, conversationId, row.category, row.content, row.emotional_weight],
  )
  const memory = mapMemoryRow(memInsert.rows[0])

  const sugUpdate = await client.query<SuggestionRow>(
    `UPDATE memory_suggestions
     SET status = 'approved',
         approved_memory_id = $4,
         reviewed_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
     RETURNING ${SUGGESTION_COLUMNS}`,
    [ownerId, conversationId, suggestionId, memory.id],
  )
  return {
    suggestion: mapSuggestionRow(sugUpdate.rows[0]),
    memory,
  }
}

async function rejectSuggestionInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
  suggestionId: string,
): Promise<MemorySuggestionRecord> {
  const existing = await client.query<SuggestionRow>(
    `SELECT ${SUGGESTION_COLUMNS}
     FROM memory_suggestions
     WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
     FOR UPDATE`,
    [ownerId, conversationId, suggestionId],
  )
  const row = existing.rows[0]
  if (!row) {
    throw new DomainError('NOT_FOUND', 'Memory suggestion not found.')
  }
  if (row.status === 'approved') {
    throw new ConflictError('Approved memory suggestions cannot be rejected.', ['status'])
  }
  if (row.status === 'rejected') {
    return mapSuggestionRow(row)
  }

  const updated = await client.query<SuggestionRow>(
    `UPDATE memory_suggestions
     SET status = 'rejected',
         reviewed_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
     RETURNING ${SUGGESTION_COLUMNS}`,
    [ownerId, conversationId, suggestionId],
  )
  return mapSuggestionRow(updated.rows[0])
}

export const MemoryRepo = {
  async listByConversation(db: DbExecutor, ownerId: string, conversationId: string): Promise<MemoryRecord[]> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const result = await db.query<MemoryRow>(
      `SELECT ${MEMORY_COLUMNS}
       FROM conversation_memories
       WHERE owner_id = $1 AND conversation_id = $2
       ORDER BY pinned DESC, emotional_weight DESC, id ASC
       LIMIT 200`,
      [parsedOwnerId, parsedConversationId],
    )
    return result.rows.map(mapMemoryRow)
  },

  /**
   * Returns ONLY approved/committed memories belonging to this exact conversationId.
   * Pending or rejected memory_suggestions are never read here.
   */
  async listApprovedForPrompt(db: DbExecutor, ownerId: string, conversationId: string): Promise<MemoryRecord[]> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const result = await db.query<MemoryRow>(
      `SELECT ${MEMORY_COLUMNS}
       FROM conversation_memories
       WHERE owner_id = $1 AND conversation_id = $2
       ORDER BY pinned DESC, emotional_weight DESC, id DESC
       LIMIT 100`,
      [parsedOwnerId, parsedConversationId],
    )
    return result.rows.map(mapMemoryRow)
  },

  async create(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    input: MemoryDraft & { source?: MemorySource },
  ): Promise<MemoryRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsed = parseInput(MemoryDraftSchema, {
      category: input.category,
      content: input.content,
      pinned: input.pinned,
      emotionalWeight: input.emotionalWeight,
    })
    const source = input.source ? parseInput(SourceSchema, input.source) : 'manual'

    try {
      const result = await db.query<MemoryRow>(
        `INSERT INTO conversation_memories (
           owner_id, conversation_id, category, content, pinned, emotional_weight, source
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${MEMORY_COLUMNS}`,
        [
          parsedOwnerId,
          parsedConversationId,
          parsed.category,
          parsed.content,
          parsed.pinned,
          parsed.emotionalWeight,
          source,
        ],
      )
      return mapMemoryRow(result.rows[0])
    } catch (error) {
      const pgErr = getPgError(error)
      if (pgErr?.code === '23503') {
        throw new DomainError('NOT_FOUND', 'Conversation not found.')
      }
      throw error
    }
  },

  async update(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    memoryId: string,
    input: MemoryDraft & { revision: number },
  ): Promise<MemoryRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedMemoryId = parseInput(IdSchema, memoryId)
    const parsed = parseInput(UpdateMemorySchema, input)

    const result = await db.query<MemoryRow>(
      `UPDATE conversation_memories
       SET category = $5,
           content = $6,
           pinned = $7,
           emotional_weight = $8,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1 AND conversation_id = $2 AND id = $3 AND revision = $4
       RETURNING ${MEMORY_COLUMNS}`,
      [
        parsedOwnerId,
        parsedConversationId,
        parsedMemoryId,
        parsed.revision,
        parsed.category,
        parsed.content,
        parsed.pinned,
        parsed.emotionalWeight,
      ],
    )
    if (result.rows[0]) {
      return mapMemoryRow(result.rows[0])
    }

    const exists = await db.query<{ id: string }>(
      `SELECT id::text FROM conversation_memories WHERE owner_id = $1 AND conversation_id = $2 AND id = $3`,
      [parsedOwnerId, parsedConversationId, parsedMemoryId],
    )
    if (exists.rows[0]) {
      throw new ConflictError('Memory was modified elsewhere; reload before saving.')
    }
    throw new DomainError('NOT_FOUND', 'Memory not found.')
  },

  async setPinned(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    memoryId: string,
    input: { pinned: boolean; revision: number },
  ): Promise<MemoryRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedMemoryId = parseInput(IdSchema, memoryId)
    const parsed = parseInput(PinMemorySchema, input)

    const result = await db.query<MemoryRow>(
      `UPDATE conversation_memories
       SET pinned = $5,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1 AND conversation_id = $2 AND id = $3 AND revision = $4
       RETURNING ${MEMORY_COLUMNS}`,
      [parsedOwnerId, parsedConversationId, parsedMemoryId, parsed.revision, parsed.pinned],
    )
    if (result.rows[0]) {
      return mapMemoryRow(result.rows[0])
    }

    const exists = await db.query<{ id: string }>(
      `SELECT id::text FROM conversation_memories WHERE owner_id = $1 AND conversation_id = $2 AND id = $3`,
      [parsedOwnerId, parsedConversationId, parsedMemoryId],
    )
    if (exists.rows[0]) {
      throw new ConflictError('Memory was modified elsewhere; reload before saving.')
    }
    throw new DomainError('NOT_FOUND', 'Memory not found.')
  },

  async remove(db: DbExecutor, ownerId: string, conversationId: string, memoryId: string): Promise<void> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedMemoryId = parseInput(IdSchema, memoryId)
    const deleted = await db.query<{ id: string }>(
      `DELETE FROM conversation_memories
       WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
       RETURNING id::text`,
      [parsedOwnerId, parsedConversationId, parsedMemoryId],
    )
    if (!deleted.rows[0]) {
      throw new DomainError('NOT_FOUND', 'Memory not found.')
    }
  },

  async listSuggestions(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    status?: MemorySuggestionStatus,
  ): Promise<MemorySuggestionRecord[]> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedStatus = status ? parseInput(SuggestionStatusSchema, status) : null
    const params: unknown[] = [parsedOwnerId, parsedConversationId]
    const statusClause = parsedStatus ? `AND status = $3` : ''
    if (parsedStatus) params.push(parsedStatus)

    const result = await db.query<SuggestionRow>(
      `SELECT ${SUGGESTION_COLUMNS}
       FROM memory_suggestions
       WHERE owner_id = $1 AND conversation_id = $2 ${statusClause}
       ORDER BY id DESC
       LIMIT 100`,
      params,
    )
    return result.rows.map(mapSuggestionRow)
  },

  async createSuggestions(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    suggestions: MemorySuggestionInput[],
  ): Promise<MemorySuggestionRecord[]> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    if (isPool(db)) {
      return withTransaction(db, (client) => createSuggestionsInClient(client, parsedOwnerId, parsedConversationId, suggestions))
    }
    return createSuggestionsInClient(db, parsedOwnerId, parsedConversationId, suggestions)
  },

  async approveSuggestion(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    suggestionId: string,
  ): Promise<{ suggestion: MemorySuggestionRecord; memory: MemoryRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedSuggestionId = parseInput(IdSchema, suggestionId)
    if (isPool(db)) {
      return withTransaction(db, (client) => approveSuggestionInClient(client, parsedOwnerId, parsedConversationId, parsedSuggestionId))
    }
    return approveSuggestionInClient(db, parsedOwnerId, parsedConversationId, parsedSuggestionId)
  },

  async rejectSuggestion(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    suggestionId: string,
  ): Promise<MemorySuggestionRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedSuggestionId = parseInput(IdSchema, suggestionId)
    if (isPool(db)) {
      return withTransaction(db, (client) => rejectSuggestionInClient(client, parsedOwnerId, parsedConversationId, parsedSuggestionId))
    }
    return rejectSuggestionInClient(db, parsedOwnerId, parsedConversationId, parsedSuggestionId)
  },
}
