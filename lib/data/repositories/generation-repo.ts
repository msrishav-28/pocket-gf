import type { PoolClient } from 'pg'
import { z } from 'zod'
import {
  ConflictError,
  DomainError,
  IdSchema,
  MoneyAmountSchema,
  PROVIDER_KINDS,
  UserMessageSchema,
  parseInput,
  type GenerationAttemptRecord,
  type GenerationStatus,
  type MessageRecord,
  type ProviderKind,
} from '../../domain/contracts.ts'
import { getPgError, isPool, toIsoString, type DbExecutor } from '../pool.ts'
import { withTransaction } from '../transaction.ts'
import { mapMessageRow } from './message-repo.ts'
import { SettingsRepo } from './settings-repo.ts'

const ProviderModelSchema = z.strictObject({
  provider: z.enum(PROVIDER_KINDS),
  model: z.string().trim().min(1).max(200),
})

const EnqueueSendSchema = z.strictObject({
  ...UserMessageSchema.shape,
  ...ProviderModelSchema.shape,
})

const CompleteAttemptSchema = z.strictObject({
  content: z.string().max(64000).refine((v) => v.trim().length > 0),
  cost: MoneyAmountSchema.nullable().optional(),
})

const FailAttemptSchema = z.strictObject({
  status: z.enum(['failed', 'interrupted', 'cancelled']),
  errorCode: z.string().trim().min(1).max(100).nullable().optional(),
  errorMessage: z.string().trim().min(1).max(1000).nullable().optional(),
  partialContent: z.string().max(64000).optional(),
})

interface AttemptRow {
  id: string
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
}

const ATTEMPT_COLUMNS = `
  id::text,
  conversation_id::text,
  user_message_id::text,
  assistant_message_id::text,
  provider,
  model,
  status,
  partial_content,
  error_code,
  error_message,
  cost_numeric::text,
  lease_expires_at,
  started_at,
  finished_at,
  created_at,
  updated_at
`

function mapAttemptRow(row: AttemptRow): GenerationAttemptRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    userMessageId: row.user_message_id,
    assistantMessageId: row.assistant_message_id,
    provider: row.provider,
    model: row.model,
    status: row.status,
    partialContent: row.partial_content,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    cost: row.cost_numeric,
    leaseExpiresAt: row.lease_expires_at ? toIsoString(row.lease_expires_at) : null,
    startedAt: row.started_at ? toIsoString(row.started_at) : null,
    finishedAt: row.finished_at ? toIsoString(row.finished_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

async function lookupIdempotentSend(
  db: DbExecutor,
  ownerId: string,
  conversationId: string,
  clientRequestId: string,
  content: string,
): Promise<{ userMessage: MessageRecord; attempt: GenerationAttemptRecord; deduplicated: true } | null> {
  const existingMsg = await db.query<{
    id: string
    conversation_id: string
    sequence: string
    role: 'user' | 'assistant'
    content: string
    client_request_id: string | null
    created_at: Date | string
  }>(
    `SELECT id::text, conversation_id::text, sequence::text, role, content, client_request_id::text, created_at
     FROM messages
     WHERE owner_id = $1 AND client_request_id = $2`,
    [ownerId, clientRequestId],
  )
  const msgRow = existingMsg.rows[0]
  if (!msgRow) return null
  if (msgRow.conversation_id !== conversationId || msgRow.content !== content) {
    throw new DomainError('IDEMPOTENCY_CONFLICT', 'clientRequestId was already used with a different message or conversation.', ['clientRequestId'])
  }
  const attemptRes = await db.query<AttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS}
     FROM generation_attempts
     WHERE owner_id = $1 AND user_message_id = $2
     ORDER BY id DESC
     LIMIT 1`,
    [ownerId, msgRow.id],
  )
  if (!attemptRes.rows[0]) {
    throw new DomainError('CONFLICT', 'Original message exists without an associated generation attempt.')
  }
  return {
    userMessage: mapMessageRow(msgRow),
    attempt: mapAttemptRow(attemptRes.rows[0]),
    deduplicated: true,
  }
}

async function assertConversationNotTombstoned(
  db: DbExecutor,
  ownerId: string,
  conversationId: string,
): Promise<void> {
  const tombstone = await db.query<{ id: string }>(
    `SELECT id::text
     FROM deletion_tombstones
     WHERE owner_id = $1 AND entity_type = 'conversation' AND entity_id = $2`,
    [ownerId, conversationId],
  )
  if (tombstone.rows[0]) {
    throw new DomainError('DELETED', 'Conversation was deleted.')
  }
}

async function enqueueSendInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
  parsed: z.infer<typeof EnqueueSendSchema>,
): Promise<{ userMessage: MessageRecord; attempt: GenerationAttemptRecord; deduplicated: boolean }> {
  const convRes = await client.query<{ id: string; next_message_sequence: string }>(
    `SELECT id::text, next_message_sequence::text
     FROM conversations
     WHERE owner_id = $1 AND id = $2
     FOR UPDATE`,
    [ownerId, conversationId],
  )
  if (!convRes.rows[0]) {
    await assertConversationNotTombstoned(client, ownerId, conversationId)
    throw new DomainError('NOT_FOUND', 'Conversation not found.')
  }

  // Run idempotency lookup after acquiring the conversation row lock so concurrent
  // retries with the same clientRequestId serialize instead of racing into activeCheck.
  const existing = await lookupIdempotentSend(client, ownerId, conversationId, parsed.clientRequestId, parsed.content)
  if (existing) return existing

  const activeCheck = await client.query<{ id: string }>(
    `SELECT id::text
     FROM generation_attempts
     WHERE owner_id = $1 AND status IN ('queued', 'streaming')
     LIMIT 1`,
    [ownerId],
  )
  if (activeCheck.rows[0]) {
    throw new DomainError('GENERATION_IN_PROGRESS', 'Another generation is already in progress.')
  }

  const nextSequence = convRes.rows[0].next_message_sequence
  await client.query(
    `UPDATE conversations
     SET next_message_sequence = next_message_sequence + 1,
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1 AND id = $2`,
    [ownerId, conversationId],
  )

  const msgRes = await client.query<{
    id: string
    conversation_id: string
    sequence: string
    role: 'user' | 'assistant'
    content: string
    client_request_id: string | null
    created_at: Date | string
  }>(
    `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
     VALUES ($1, $2, $3, 'user', $4, $5)
     RETURNING id::text, conversation_id::text, sequence::text, role, content, client_request_id::text, created_at`,
    [ownerId, conversationId, nextSequence, parsed.content, parsed.clientRequestId],
  )
  const userMessage = mapMessageRow(msgRes.rows[0])

  const attemptRes = await client.query<AttemptRow>(
    `INSERT INTO generation_attempts (
       owner_id, conversation_id, user_message_id, provider, model, status, lease_expires_at
     )
     VALUES ($1, $2, $3, $4, $5, 'queued', CURRENT_TIMESTAMP + interval '45 seconds')
     RETURNING ${ATTEMPT_COLUMNS}`,
    [ownerId, conversationId, userMessage.id, parsed.provider, parsed.model],
  )

  return {
    userMessage,
    attempt: mapAttemptRow(attemptRes.rows[0]),
    deduplicated: false,
  }
}

async function completeAttemptInClient(
  client: PoolClient,
  ownerId: string,
  attemptId: string,
  parsed: z.infer<typeof CompleteAttemptSchema>,
): Promise<{ attempt: GenerationAttemptRecord; assistantMessage: MessageRecord }> {
  const attemptLookup = await client.query<{ conversation_id: string }>(
    `SELECT conversation_id::text
     FROM generation_attempts
     WHERE owner_id = $1 AND id = $2`,
    [ownerId, attemptId],
  )
  const targetConversationId = attemptLookup.rows[0]?.conversation_id
  if (!targetConversationId) {
    throw new DomainError('DELETED', 'Generation attempt no longer exists (target conversation may have been deleted).')
  }

  // Lock conversation BEFORE generation_attempts to match deleteCharacterInClient
  // and enqueueSendInClient lock ordering and prevent concurrent deadlocks.
  const convRes = await client.query<{ id: string; character_id: string; next_message_sequence: string }>(
    `SELECT id::text, character_id::text, next_message_sequence::text
     FROM conversations
     WHERE owner_id = $1 AND id = $2
     FOR UPDATE`,
    [ownerId, targetConversationId],
  )
  if (!convRes.rows[0]) {
    await assertConversationNotTombstoned(client, ownerId, targetConversationId)
    throw new DomainError('DELETED', 'Conversation was deleted before completion.')
  }

  await assertConversationNotTombstoned(client, ownerId, targetConversationId)

  const attemptRes = await client.query<AttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS}
     FROM generation_attempts
     WHERE owner_id = $1 AND id = $2
     FOR UPDATE`,
    [ownerId, attemptId],
  )
  const attemptRow = attemptRes.rows[0]
  if (!attemptRow) {
    throw new DomainError('DELETED', 'Generation attempt no longer exists (target conversation may have been deleted).')
  }

  if (attemptRow.status === 'cancelled') {
    throw new DomainError('DELETED', 'Generation attempt was cancelled.')
  }
  if (attemptRow.status !== 'queued' && attemptRow.status !== 'streaming') {
    throw new ConflictError(`Cannot complete generation attempt in status '${attemptRow.status}'.`, ['status'])
  }

  const nextSequence = convRes.rows[0].next_message_sequence
  await client.query(
    `UPDATE conversations
     SET next_message_sequence = next_message_sequence + 1,
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1 AND id = $2`,
    [ownerId, attemptRow.conversation_id],
  )

  const msgRes = await client.query<{
    id: string
    conversation_id: string
    sequence: string
    role: 'user' | 'assistant'
    content: string
    client_request_id: string | null
    created_at: Date | string
  }>(
    `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
     VALUES ($1, $2, $3, 'assistant', $4, NULL)
     RETURNING id::text, conversation_id::text, sequence::text, role, content, client_request_id::text, created_at`,
    [ownerId, attemptRow.conversation_id, nextSequence, parsed.content],
  )
  const assistantMessage = mapMessageRow(msgRes.rows[0])

  const updatedAttempt = await client.query<AttemptRow>(
    `UPDATE generation_attempts
     SET status = 'completed',
         assistant_message_id = $3,
         partial_content = $4,
         cost_numeric = COALESCE($5::numeric(12,6), cost_numeric),
         lease_expires_at = NULL,
         finished_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1 AND id = $2
     RETURNING ${ATTEMPT_COLUMNS}`,
    [ownerId, attemptId, assistantMessage.id, parsed.content, parsed.cost ?? null],
  )

  return {
    attempt: mapAttemptRow(updatedAttempt.rows[0]),
    assistantMessage,
  }
}

async function createRetryAttemptInClient(
  client: PoolClient,
  ownerId: string,
  conversationId: string,
  failedAttemptId: string,
  parsed: z.infer<typeof ProviderModelSchema>,
): Promise<GenerationAttemptRecord> {
  await assertConversationNotTombstoned(client, ownerId, conversationId)

  const prevRes = await client.query<AttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS}
     FROM generation_attempts
     WHERE owner_id = $1 AND conversation_id = $2 AND id = $3
     FOR UPDATE`,
    [ownerId, conversationId, failedAttemptId],
  )
  const prev = prevRes.rows[0]
  if (!prev) {
    throw new DomainError('NOT_FOUND', 'Original generation attempt not found.')
  }
  if (prev.status !== 'failed' && prev.status !== 'interrupted' && prev.status !== 'cancelled') {
    throw new ConflictError(`Cannot retry generation attempt in status '${prev.status}'.`, ['status'])
  }

  try {
    const inserted = await client.query<AttemptRow>(
      `INSERT INTO generation_attempts (
         owner_id, conversation_id, user_message_id, provider, model, status, lease_expires_at
       )
       VALUES ($1, $2, $3, $4, $5, 'queued', CURRENT_TIMESTAMP + interval '45 seconds')
       RETURNING ${ATTEMPT_COLUMNS}`,
      [ownerId, conversationId, prev.user_message_id, parsed.provider, parsed.model],
    )
    return mapAttemptRow(inserted.rows[0])
  } catch (error) {
    const pgErr = getPgError(error)
    if (pgErr?.code === '23505' && pgErr.constraint === 'generation_attempts_one_active_per_owner') {
      throw new DomainError('GENERATION_IN_PROGRESS', 'Another generation is already in progress.')
    }
    throw error
  }
}

export const GenerationRepo = {
  async enqueueSend(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    input: { clientRequestId: string; content: string; provider: ProviderKind; model: string },
  ): Promise<{ userMessage: MessageRecord; attempt: GenerationAttemptRecord; deduplicated: boolean }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsed = parseInput(EnqueueSendSchema, input)

    if (!isPool(db)) {
      return enqueueSendInClient(db, parsedOwnerId, parsedConversationId, parsed)
    }

    try {
      return await withTransaction(db, (client) => enqueueSendInClient(client, parsedOwnerId, parsedConversationId, parsed))
    } catch (error) {
      const pgErr = getPgError(error)
      if (pgErr?.code === '23505') {
        if (pgErr.constraint === 'generation_attempts_one_active_per_owner') {
          throw new DomainError('GENERATION_IN_PROGRESS', 'Another generation is already in progress.')
        }
        // Handle simultaneous duplicate send race after transaction rollback.
        const deduplicated = await lookupIdempotentSend(db, parsedOwnerId, parsedConversationId, parsed.clientRequestId, parsed.content)
        if (deduplicated) return deduplicated
      }
      throw error
    }
  },

  async getById(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    attemptId: string,
  ): Promise<GenerationAttemptRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const result = await db.query<AttemptRow>(
      `SELECT ${ATTEMPT_COLUMNS}
       FROM generation_attempts
       WHERE owner_id = $1 AND conversation_id = $2 AND id = $3`,
      [parsedOwnerId, parsedConversationId, parsedAttemptId],
    )
    return result.rows[0] ? mapAttemptRow(result.rows[0]) : null
  },

  async getLatestByConversation(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
  ): Promise<GenerationAttemptRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const result = await db.query<AttemptRow>(
      `SELECT ${ATTEMPT_COLUMNS}
       FROM generation_attempts
       WHERE owner_id = $1 AND conversation_id = $2
       ORDER BY id DESC
       LIMIT 1`,
      [parsedOwnerId, parsedConversationId],
    )
    return result.rows[0] ? mapAttemptRow(result.rows[0]) : null
  },

  async acquireLease(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    leaseDurationMs = 45_000,
  ): Promise<GenerationAttemptRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const duration = z.number().int().min(1000).max(300_000).parse(leaseDurationMs)

    const result = await db.query<AttemptRow>(
      `UPDATE generation_attempts AS ga
       SET status = 'streaming',
           started_at = COALESCE(ga.started_at, CURRENT_TIMESTAMP),
           lease_expires_at = CURRENT_TIMESTAMP + ($3 * interval '1 millisecond'),
           updated_at = CURRENT_TIMESTAMP
       WHERE ga.owner_id = $1
         AND ga.id = $2
         AND ga.status IN ('queued', 'streaming')
         AND NOT EXISTS (
           SELECT 1 FROM deletion_tombstones dt
           WHERE dt.owner_id = ga.owner_id
             AND dt.entity_type = 'conversation'
             AND dt.entity_id = ga.conversation_id
         )
       RETURNING ${ATTEMPT_COLUMNS}`,
      [parsedOwnerId, parsedAttemptId, duration],
    )
    return result.rows[0] ? mapAttemptRow(result.rows[0]) : null
  },

  async renewLease(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    extendLeaseMs = 45_000,
  ): Promise<boolean> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const duration = z.number().int().min(1000).max(300_000).parse(extendLeaseMs)

    const result = await db.query<{ id: string }>(
      `UPDATE generation_attempts AS ga
       SET lease_expires_at = CURRENT_TIMESTAMP + ($3 * interval '1 millisecond'),
           updated_at = CURRENT_TIMESTAMP
       WHERE ga.owner_id = $1
         AND ga.id = $2
         AND ga.status = 'streaming'
         AND NOT EXISTS (
           SELECT 1 FROM deletion_tombstones dt
           WHERE dt.owner_id = ga.owner_id
             AND dt.entity_type = 'conversation'
             AND dt.entity_id = ga.conversation_id
         )
       RETURNING ga.id::text`,
      [parsedOwnerId, parsedAttemptId, duration],
    )
    return result.rows.length > 0
  },

  async flushPartialContent(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    partialContent: string,
    extendLeaseMs = 45_000,
  ): Promise<boolean> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const content = z.string().max(64000).parse(partialContent)
    const duration = z.number().int().min(1000).max(300_000).parse(extendLeaseMs)

    const result = await db.query<{ id: string }>(
      `UPDATE generation_attempts AS ga
       SET partial_content = $3,
           lease_expires_at = CURRENT_TIMESTAMP + ($4 * interval '1 millisecond'),
           updated_at = CURRENT_TIMESTAMP
       WHERE ga.owner_id = $1
         AND ga.id = $2
         AND ga.status = 'streaming'
         AND NOT EXISTS (
           SELECT 1 FROM deletion_tombstones dt
           WHERE dt.owner_id = ga.owner_id
             AND dt.entity_type = 'conversation'
             AND dt.entity_id = ga.conversation_id
         )
       RETURNING ga.id::text`,
      [parsedOwnerId, parsedAttemptId, content, duration],
    )
    return result.rows.length > 0
  },

  async completeAttempt(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    input: { content: string; cost?: string | number | null },
  ): Promise<{ attempt: GenerationAttemptRecord; assistantMessage: MessageRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const parsed = parseInput(CompleteAttemptSchema, input)

    if (isPool(db)) {
      return withTransaction(db, (client) => completeAttemptInClient(client, parsedOwnerId, parsedAttemptId, parsed))
    }
    return completeAttemptInClient(db, parsedOwnerId, parsedAttemptId, parsed)
  },

  async failAttempt(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    input: { status: 'failed' | 'interrupted' | 'cancelled'; errorCode?: string | null; errorMessage?: string | null; partialContent?: string },
  ): Promise<GenerationAttemptRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const parsed = parseInput(FailAttemptSchema, input)

    const result = await db.query<AttemptRow>(
      `UPDATE generation_attempts
       SET status = $3,
           error_code = $4,
           error_message = $5,
           partial_content = COALESCE($6, partial_content),
           lease_expires_at = NULL,
           finished_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1
         AND id = $2
         AND status IN ('queued', 'streaming')
       RETURNING ${ATTEMPT_COLUMNS}`,
      [
        parsedOwnerId,
        parsedAttemptId,
        parsed.status,
        parsed.errorCode ?? null,
        parsed.errorMessage ?? null,
        parsed.partialContent ?? null,
      ],
    )
    return result.rows[0] ? mapAttemptRow(result.rows[0]) : null
  },

  async expireStaleLeases(db: DbExecutor, ownerId: string, conversationId?: string): Promise<number> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const params: unknown[] = [parsedOwnerId]
    let convFilter = ''
    if (conversationId !== undefined) {
      params.push(parseInput(IdSchema, conversationId))
      convFilter = `AND conversation_id = $2`
    }

    const expireInClient = async (client: PoolClient): Promise<number> => {
      await SettingsRepo.ensureSettingsLockOrder(client, parsedOwnerId)
      const result = await client.query<{ id: string }>(
        `UPDATE generation_attempts
         SET status = 'interrupted',
             error_code = 'INTERRUPTED',
             error_message = 'Generation lease expired before completion.',
             lease_expires_at = NULL,
             finished_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE owner_id = $1
           ${convFilter}
           AND status IN ('queued', 'streaming')
           AND (
             (lease_expires_at IS NOT NULL AND lease_expires_at < CURRENT_TIMESTAMP)
             OR (lease_expires_at IS NULL AND created_at < CURRENT_TIMESTAMP - interval '45 seconds')
           )
         RETURNING id::text`,
        params,
      )
      const expiredIds = result.rows.map((r) => r.id)
      if (expiredIds.length > 0) {
        await SettingsRepo.releaseOpenReservationsForAttempts(
          client,
          parsedOwnerId,
          expiredIds,
          'Released reservation after generation lease expiration',
        )
      }
      return expiredIds.length
    }

    if (isPool(db)) {
      const candidateCheck = await db.query<{ exists: boolean }>(
        `SELECT EXISTS(
           SELECT 1
           FROM generation_attempts
           WHERE owner_id = $1
             ${convFilter}
             AND status IN ('queued', 'streaming')
             AND (
               (lease_expires_at IS NOT NULL AND lease_expires_at < CURRENT_TIMESTAMP)
               OR (lease_expires_at IS NULL AND created_at < CURRENT_TIMESTAMP - interval '45 seconds')
             )
         ) AS exists`,
        params,
      )
      if (!candidateCheck.rows[0]?.exists) return 0
      return withTransaction(db, expireInClient)
    }
    return expireInClient(db)
  },

  async createRetryAttempt(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    failedAttemptId: string,
    input: { provider: ProviderKind; model: string },
  ): Promise<GenerationAttemptRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedFailedAttemptId = parseInput(IdSchema, failedAttemptId)
    const parsed = parseInput(ProviderModelSchema, input)

    if (isPool(db)) {
      return withTransaction(db, (client) => createRetryAttemptInClient(client, parsedOwnerId, parsedConversationId, parsedFailedAttemptId, parsed))
    }
    return createRetryAttemptInClient(db, parsedOwnerId, parsedConversationId, parsedFailedAttemptId, parsed)
  },
}
