import { DomainError, IdSchema, PageSchema, parseInput, type MessageRecord, type Page } from '../../domain/contracts.ts'
import { toIsoString, type DbExecutor } from '../pool.ts'

interface MessageRow {
  id: string
  conversation_id: string
  sequence: string
  role: 'user' | 'assistant'
  content: string
  client_request_id: string | null
  created_at: Date | string
}

const MESSAGE_COLUMNS = `
  id::text,
  conversation_id::text,
  sequence::text,
  role,
  content,
  client_request_id::text,
  created_at
`

export function mapMessageRow(row: MessageRow): MessageRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    sequence: row.sequence,
    role: row.role,
    content: row.content,
    clientRequestId: row.client_request_id,
    createdAt: toIsoString(row.created_at),
  }
}

export const MessageRepo = {
  /**
   * Returns up to `limit` messages strictly older than `before` sequence (or the latest `limit` messages),
   * ordered chronologically (`sequence ASC`). `nextCursor` is the oldest returned sequence when older rows remain.
   */
  async listByConversation(
    db: DbExecutor,
    ownerId: string,
    conversationId: string,
    page: { limit?: number; before?: string } = {},
  ): Promise<Page<MessageRecord>> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedConversationId = parseInput(IdSchema, conversationId)
    const parsedPage = parseInput(PageSchema, page)

    const convCheck = await db.query<{ id: string }>(
      `SELECT id::text FROM conversations WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedConversationId],
    )
    if (!convCheck.rows[0]) {
      throw new DomainError('NOT_FOUND', 'Conversation not found.')
    }

    const params: unknown[] = [parsedOwnerId, parsedConversationId, parsedPage.limit + 1]
    const cursorClause = parsedPage.before ? `AND sequence < $4` : ''
    if (parsedPage.before) params.push(parsedPage.before)

    const result = await db.query<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS}
       FROM messages
       WHERE owner_id = $1 AND conversation_id = $2 ${cursorClause}
       ORDER BY sequence DESC
       LIMIT $3`,
      params,
    )

    const hasMore = result.rows.length > parsedPage.limit
    const sliceDesc = hasMore ? result.rows.slice(0, parsedPage.limit) : result.rows
    const items = sliceDesc.reverse().map(mapMessageRow)
    return {
      items,
      nextCursor: hasMore && items.length > 0 ? items[0].sequence : null,
    }
  },

  async getById(db: DbExecutor, ownerId: string, messageId: string): Promise<MessageRecord | null> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedMessageId = parseInput(IdSchema, messageId)
    const result = await db.query<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS}
       FROM messages
       WHERE owner_id = $1 AND id = $2`,
      [parsedOwnerId, parsedMessageId],
    )
    return result.rows[0] ? mapMessageRow(result.rows[0]) : null
  },
}
