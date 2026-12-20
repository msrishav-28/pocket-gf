import type { PoolClient } from 'pg'
import { z } from 'zod'
import {
  ConflictError,
  DomainError,
  IdSchema,
  MoneyAmountSchema,
  PageSchema,
  UpdateProviderSettingsSchema,
  parseInput,
  type Page,
  type ProviderKind,
  type ProviderSettingsRecord,
  type SpendEntryType,
  type SpendLedgerRecord,
} from '../../domain/contracts.ts'
import { getPgError, isPool, toIsoString, type DbExecutor } from '../pool.ts'
import { withTransaction } from '../transaction.ts'

const NoteSchema = z.string().trim().min(1).max(500).optional()

interface SettingsRow {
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
}

interface LedgerRow {
  id: string
  owner_id: string
  generation_attempt_id: string | null
  provider: ProviderKind
  entry_type: SpendEntryType
  amount_numeric: string
  delta_numeric: string
  note: string | null
  created_at: Date | string
}

const SETTINGS_COLUMNS = `
  owner_id::text,
  active_provider,
  ollama_base_url,
  ollama_model,
  openrouter_model,
  openrouter_provider,
  openrouter_enabled,
  openrouter_prepaid_cap_numeric::text,
  openrouter_spent_numeric::text,
  revision,
  created_at,
  updated_at
`

const LEDGER_COLUMNS = `
  id::text,
  owner_id::text,
  generation_attempt_id::text,
  provider,
  entry_type,
  amount_numeric::text,
  delta_numeric::text,
  note,
  created_at
`

function mapSettingsRow(row: SettingsRow): ProviderSettingsRecord {
  return {
    ownerId: row.owner_id,
    activeProvider: row.active_provider,
    ollamaBaseUrl: row.ollama_base_url,
    ollamaModel: row.ollama_model,
    openrouterModel: row.openrouter_model,
    openrouterProvider: row.openrouter_provider,
    openrouterEnabled: row.openrouter_enabled,
    openrouterPrepaidCap: row.openrouter_prepaid_cap_numeric,
    openrouterSpent: row.openrouter_spent_numeric,
    revision: row.revision,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapLedgerRow(row: LedgerRow): SpendLedgerRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    generationAttemptId: row.generation_attempt_id,
    provider: row.provider,
    entryType: row.entry_type,
    amount: row.amount_numeric,
    delta: row.delta_numeric,
    note: row.note,
    createdAt: toIsoString(row.created_at),
  }
}

function moneyToMicros(decimal: string): bigint {
  const [whole, frac = ''] = decimal.split('.')
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6))
}

function microsToMoney(micros: bigint): string {
  const negative = micros < 0n
  const abs = negative ? -micros : micros
  const whole = abs / 1_000_000n
  const frac = (abs % 1_000_000n).toString().padStart(6, '0')
  return `${negative ? '-' : ''}${whole}.${frac}`
}

async function lockSettings(client: PoolClient, ownerId: string): Promise<SettingsRow> {
  const existing = await client.query<SettingsRow>(
    `SELECT ${SETTINGS_COLUMNS} FROM provider_settings WHERE owner_id = $1 FOR UPDATE`,
    [ownerId],
  )
  if (!existing.rows[0]) {
    throw new DomainError('NOT_FOUND', 'Provider settings not found for owner.')
  }
  return existing.rows[0]
}

async function reserveSpendInClient(
  client: PoolClient,
  ownerId: string,
  attemptId: string,
  estimatedAmount: string,
  note?: string,
): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
  const settings = await lockSettings(client, ownerId)
  if (!settings.openrouter_enabled) {
    throw new DomainError('FORBIDDEN', 'OpenRouter paid generation is disabled until configured and enabled.')
  }

  const capMicros = moneyToMicros(settings.openrouter_prepaid_cap_numeric)
  const spentMicros = moneyToMicros(settings.openrouter_spent_numeric)
  const reserveMicros = moneyToMicros(estimatedAmount)
  if (capMicros <= 0n || spentMicros + reserveMicros > capMicros) {
    throw new DomainError('SPEND_LIMIT_EXCEEDED', 'Prepaid OpenRouter spend limit exceeded or cap is zero.')
  }

  let ledgerRes
  try {
    ledgerRes = await client.query<LedgerRow>(
      `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
       VALUES ($1, $2, 'openrouter', 'reserve', $3::numeric(12,6), $3::numeric(12,6), $4)
       RETURNING ${LEDGER_COLUMNS}`,
      [ownerId, attemptId, estimatedAmount, note ?? null],
    )
  } catch (error) {
    const pgErr = getPgError(error)
    if (pgErr?.code === '23505') {
      throw new ConflictError('Spend has already been reserved for this generation attempt.', ['generationAttemptId'])
    }
    if (pgErr?.code === '23503') {
      throw new DomainError('NOT_FOUND', 'Generation attempt not found.')
    }
    throw error
  }

  const updated = await client.query<SettingsRow>(
    `UPDATE provider_settings
     SET openrouter_spent_numeric = openrouter_spent_numeric + $2::numeric(12,6),
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1
     RETURNING ${SETTINGS_COLUMNS}`,
    [ownerId, estimatedAmount],
  )

  return {
    settings: mapSettingsRow(updated.rows[0]),
    ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
  }
}

async function settleSpendInClient(
  client: PoolClient,
  ownerId: string,
  attemptId: string,
  actualAmount: string,
  note?: string,
): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
  const settings = await lockSettings(client, ownerId)
  const reserveRes = await client.query<LedgerRow>(
    `SELECT ${LEDGER_COLUMNS}
     FROM spend_ledger
     WHERE owner_id = $1 AND generation_attempt_id = $2 AND entry_type = 'reserve'`,
    [ownerId, attemptId],
  )
  const reserve = reserveRes.rows[0]
  if (!reserve) {
    throw new DomainError('NOT_FOUND', 'Spend reservation not found for generation attempt.')
  }

  const existingClosure = await client.query<{ entry_type: SpendEntryType }>(
    `SELECT entry_type
     FROM spend_ledger
     WHERE owner_id = $1 AND generation_attempt_id = $2 AND entry_type IN ('settle', 'release')`,
    [ownerId, attemptId],
  )
  if (existingClosure.rows[0]) {
    throw new ConflictError(`Spend reservation already closed with '${existingClosure.rows[0].entry_type}'.`)
  }

  const deltaMicros = moneyToMicros(actualAmount) - moneyToMicros(reserve.amount_numeric)
  const capMicros = moneyToMicros(settings.openrouter_prepaid_cap_numeric)
  const projectedSpentMicros = moneyToMicros(settings.openrouter_spent_numeric) + deltaMicros
  if (capMicros <= 0n || projectedSpentMicros > capMicros) {
    throw new DomainError('SPEND_LIMIT_EXCEEDED', 'Actual OpenRouter request cost exceeds prepaid spend cap.')
  }
  const deltaStr = microsToMoney(deltaMicros)

  const ledgerRes = await client.query<LedgerRow>(
    `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
     VALUES ($1, $2, 'openrouter', 'settle', $3::numeric(12,6), $4::numeric(12,6), $5)
     RETURNING ${LEDGER_COLUMNS}`,
    [ownerId, attemptId, actualAmount, deltaStr, note ?? null],
  )

  const updated = await client.query<SettingsRow>(
    `UPDATE provider_settings
     SET openrouter_spent_numeric = GREATEST(0, openrouter_spent_numeric + $2::numeric(12,6)),
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1
     RETURNING ${SETTINGS_COLUMNS}`,
    [ownerId, deltaStr],
  )

  return {
    settings: mapSettingsRow(updated.rows[0]),
    ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
  }
}

async function releaseSpendInClient(
  client: PoolClient,
  ownerId: string,
  attemptId: string,
  note?: string,
): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
  await lockSettings(client, ownerId)
  const reserveRes = await client.query<LedgerRow>(
    `SELECT ${LEDGER_COLUMNS}
     FROM spend_ledger
     WHERE owner_id = $1 AND generation_attempt_id = $2 AND entry_type = 'reserve'`,
    [ownerId, attemptId],
  )
  const reserve = reserveRes.rows[0]
  if (!reserve) {
    throw new DomainError('NOT_FOUND', 'Spend reservation not found for generation attempt.')
  }

  const existingClosure = await client.query<{ entry_type: SpendEntryType }>(
    `SELECT entry_type
     FROM spend_ledger
     WHERE owner_id = $1 AND generation_attempt_id = $2 AND entry_type IN ('settle', 'release')`,
    [ownerId, attemptId],
  )
  if (existingClosure.rows[0]) {
    throw new ConflictError(`Spend reservation already closed with '${existingClosure.rows[0].entry_type}'.`)
  }

  const negativeDelta = microsToMoney(-moneyToMicros(reserve.amount_numeric))
  const ledgerRes = await client.query<LedgerRow>(
    `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
     VALUES ($1, $2, 'openrouter', 'release', $3::numeric(12,6), $4::numeric(12,6), $5)
     RETURNING ${LEDGER_COLUMNS}`,
    [ownerId, attemptId, reserve.amount_numeric, negativeDelta, note ?? null],
  )

  const updated = await client.query<SettingsRow>(
    `UPDATE provider_settings
     SET openrouter_spent_numeric = GREATEST(0, openrouter_spent_numeric + $2::numeric(12,6)),
         updated_at = CURRENT_TIMESTAMP
     WHERE owner_id = $1
     RETURNING ${SETTINGS_COLUMNS}`,
    [ownerId, negativeDelta],
  )

  return {
    settings: mapSettingsRow(updated.rows[0]),
    ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
  }
}

export const SettingsRepo = {
  async getSettings(
    db: DbExecutor,
    ownerId: string,
    options?: { defaultOllamaBaseUrl?: string },
  ): Promise<ProviderSettingsRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    let result = await db.query<SettingsRow>(
      `SELECT ${SETTINGS_COLUMNS} FROM provider_settings WHERE owner_id = $1`,
      [parsedOwnerId],
    )
    if (!result.rows[0]) {
      const initialOllamaUrl = options?.defaultOllamaBaseUrl?.trim() || 'http://127.0.0.1:11434'
      try {
        await db.query(
          `INSERT INTO provider_settings (owner_id, ollama_base_url)
           VALUES ($1, $2)
           ON CONFLICT (owner_id) DO NOTHING`,
          [parsedOwnerId, initialOllamaUrl],
        )
      } catch (error) {
        const pgErr = getPgError(error)
        if (pgErr?.code === '23503') {
          throw new DomainError('NOT_FOUND', 'Owner not found.')
        }
        throw error
      }
      result = await db.query<SettingsRow>(
        `SELECT ${SETTINGS_COLUMNS} FROM provider_settings WHERE owner_id = $1`,
        [parsedOwnerId],
      )
    }
    if (!result.rows[0]) {
      throw new DomainError('NOT_FOUND', 'Provider settings not found.')
    }
    return mapSettingsRow(result.rows[0])
  },

  async getLockedSettings(
    client: PoolClient,
    ownerId: string,
    options?: { defaultOllamaBaseUrl?: string },
  ): Promise<ProviderSettingsRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    await SettingsRepo.getSettings(client, parsedOwnerId, options)
    return mapSettingsRow(await lockSettings(client, parsedOwnerId))
  },

  async updateSettings(
    db: DbExecutor,
    ownerId: string,
    input: {
      activeProvider: ProviderKind
      ollamaBaseUrl: string
      ollamaModel: string | null
      openrouterModel: string | null
      openrouterProvider?: string | null
      openrouterEnabled: boolean
      openrouterPrepaidCap: string | number
      revision: number
    },
  ): Promise<ProviderSettingsRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsed = parseInput(UpdateProviderSettingsSchema, input)
    const hasExplicitProvider = parsed.openrouterProvider !== undefined

    const result = await db.query<SettingsRow>(
      `UPDATE provider_settings
       SET active_provider = $3,
           ollama_base_url = $4,
           ollama_model = $5,
           openrouter_model = $6,
           openrouter_enabled = $7,
           openrouter_prepaid_cap_numeric = $8::numeric(12,6),
           openrouter_provider = CASE WHEN $9::boolean THEN $10::text ELSE openrouter_provider END,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE owner_id = $1 AND revision = $2
       RETURNING ${SETTINGS_COLUMNS}`,
      [
        parsedOwnerId,
        parsed.revision,
        parsed.activeProvider,
        parsed.ollamaBaseUrl,
        parsed.ollamaModel,
        parsed.openrouterModel,
        parsed.openrouterEnabled,
        parsed.openrouterPrepaidCap,
        hasExplicitProvider,
        parsed.openrouterProvider ?? null,
      ],
    )
    if (result.rows[0]) {
      return mapSettingsRow(result.rows[0])
    }

    const exists = await db.query<{ owner_id: string }>(
      `SELECT owner_id::text FROM provider_settings WHERE owner_id = $1`,
      [parsedOwnerId],
    )
    if (exists.rows[0]) {
      throw new ConflictError('Provider settings were modified elsewhere; reload before saving.')
    }
    throw new DomainError('NOT_FOUND', 'Provider settings not found.')
  },

  async reserveOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    estimatedAmount: string | number,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const parsedAmount = parseInput(MoneyAmountSchema, estimatedAmount)
    const parsedNote = parseInput(NoteSchema, note)

    if (isPool(db)) {
      return withTransaction(db, (client) => reserveSpendInClient(client, parsedOwnerId, parsedAttemptId, parsedAmount, parsedNote))
    }
    return reserveSpendInClient(db, parsedOwnerId, parsedAttemptId, parsedAmount, parsedNote)
  },

  async settleOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    actualAmount: string | number,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const parsedAmount = parseInput(MoneyAmountSchema, actualAmount)
    const parsedNote = parseInput(NoteSchema, note)

    if (isPool(db)) {
      return withTransaction(db, (client) => settleSpendInClient(client, parsedOwnerId, parsedAttemptId, parsedAmount, parsedNote))
    }
    return settleSpendInClient(db, parsedOwnerId, parsedAttemptId, parsedAmount, parsedNote)
  },

  async releaseOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    attemptId: string,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAttemptId = parseInput(IdSchema, attemptId)
    const parsedNote = parseInput(NoteSchema, note)

    if (isPool(db)) {
      return withTransaction(db, (client) => releaseSpendInClient(client, parsedOwnerId, parsedAttemptId, parsedNote))
    }
    return releaseSpendInClient(db, parsedOwnerId, parsedAttemptId, parsedNote)
  },

  async ensureSettingsLockOrder(client: PoolClient, ownerId: string): Promise<void> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    await client.query(`SELECT owner_id FROM provider_settings WHERE owner_id = $1 FOR UPDATE`, [parsedOwnerId])
  },

  async releaseOpenReservationsForAttempts(
    client: PoolClient,
    ownerId: string,
    attemptIds: readonly string[],
    note?: string,
  ): Promise<number> {
    if (attemptIds.length === 0) return 0
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedIds = attemptIds.map((id) => parseInput(IdSchema, id))
    const parsedNote = parseInput(NoteSchema, note)

    const openRes = await client.query<{ attempt_id: string; amount_numeric: string }>(
      `SELECT r.generation_attempt_id::text AS attempt_id, r.amount_numeric::text
       FROM spend_ledger r
       WHERE r.owner_id = $1
         AND r.generation_attempt_id = ANY($2::bigint[])
         AND r.entry_type = 'reserve'
         AND NOT EXISTS (
           SELECT 1
           FROM spend_ledger c
           WHERE c.owner_id = r.owner_id
             AND c.generation_attempt_id = r.generation_attempt_id
             AND c.entry_type IN ('settle', 'release')
         )`,
      [parsedOwnerId, parsedIds],
    )
    if (openRes.rows.length === 0) return 0

    await lockSettings(client, parsedOwnerId)
    let releasedCount = 0
    for (const row of openRes.rows) {
      await releaseSpendInClient(client, parsedOwnerId, row.attempt_id, parsedNote)
      releasedCount += 1
    }
    return releasedCount
  },

  async reserveStandaloneOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    estimatedAmount: string | number,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedAmount = parseInput(MoneyAmountSchema, estimatedAmount)
    const parsedNote = parseInput(NoteSchema, note)

    const run = async (client: PoolClient) => {
      const settings = await lockSettings(client, parsedOwnerId)
      if (!settings.openrouter_enabled) {
        throw new DomainError('FORBIDDEN', 'OpenRouter paid generation is disabled until configured and enabled.')
      }
      const capMicros = moneyToMicros(settings.openrouter_prepaid_cap_numeric)
      const spentMicros = moneyToMicros(settings.openrouter_spent_numeric)
      const reserveMicros = moneyToMicros(parsedAmount)
      if (capMicros <= 0n || spentMicros + reserveMicros > capMicros) {
        throw new DomainError('SPEND_LIMIT_EXCEEDED', 'Prepaid OpenRouter spend limit exceeded or cap is zero.')
      }
      const ledgerRes = await client.query<LedgerRow>(
        `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
         VALUES ($1, NULL, 'openrouter', 'reserve', $2::numeric(12,6), $2::numeric(12,6), $3)
         RETURNING ${LEDGER_COLUMNS}`,
        [parsedOwnerId, parsedAmount, parsedNote ?? null],
      )
      const updated = await client.query<SettingsRow>(
        `UPDATE provider_settings
         SET openrouter_spent_numeric = openrouter_spent_numeric + $2::numeric(12,6),
             updated_at = CURRENT_TIMESTAMP
         WHERE owner_id = $1
         RETURNING ${SETTINGS_COLUMNS}`,
        [parsedOwnerId, parsedAmount],
      )
      return {
        settings: mapSettingsRow(updated.rows[0]),
        ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
      }
    }

    if (isPool(db)) {
      return withTransaction(db, run)
    }
    return run(db)
  },

  async settleStandaloneOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    reservationId: string,
    actualAmount: string | number,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedReservationId = parseInput(IdSchema, reservationId)
    const parsedAmount = parseInput(MoneyAmountSchema, actualAmount)
    const parsedNote = parseInput(NoteSchema, note)
    const marker = `[res:${parsedReservationId}]`

    const run = async (client: PoolClient) => {
      await lockSettings(client, parsedOwnerId)
      const reserveRes = await client.query<LedgerRow>(
        `SELECT ${LEDGER_COLUMNS}
         FROM spend_ledger
         WHERE owner_id = $1 AND id = $2 AND entry_type = 'reserve' AND generation_attempt_id IS NULL`,
        [parsedOwnerId, parsedReservationId],
      )
      const reserve = reserveRes.rows[0]
      if (!reserve) {
        throw new DomainError('NOT_FOUND', 'Standalone spend reservation not found.')
      }
      const existingClosure = await client.query<{ entry_type: SpendEntryType }>(
        `SELECT entry_type
         FROM spend_ledger
         WHERE owner_id = $1 AND generation_attempt_id IS NULL AND entry_type IN ('settle', 'release') AND note LIKE $2`,
        [parsedOwnerId, `${marker}%`],
      )
      if (existingClosure.rows[0]) {
        throw new ConflictError(`Spend reservation already closed with '${existingClosure.rows[0].entry_type}'.`)
      }
      const deltaStr = microsToMoney(moneyToMicros(parsedAmount) - moneyToMicros(reserve.amount_numeric))
      const fullNote = parsedNote ? `${marker} ${parsedNote}`.slice(0, 500) : marker
      const ledgerRes = await client.query<LedgerRow>(
        `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
         VALUES ($1, NULL, 'openrouter', 'settle', $2::numeric(12,6), $3::numeric(12,6), $4)
         RETURNING ${LEDGER_COLUMNS}`,
        [parsedOwnerId, parsedAmount, deltaStr, fullNote],
      )
      const updated = await client.query<SettingsRow>(
        `UPDATE provider_settings
         SET openrouter_spent_numeric = GREATEST(0, openrouter_spent_numeric + $2::numeric(12,6)),
             updated_at = CURRENT_TIMESTAMP
         WHERE owner_id = $1
         RETURNING ${SETTINGS_COLUMNS}`,
        [parsedOwnerId, deltaStr],
      )
      return {
        settings: mapSettingsRow(updated.rows[0]),
        ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
      }
    }

    if (isPool(db)) {
      return withTransaction(db, run)
    }
    return run(db)
  },

  async releaseStandaloneOpenRouterSpend(
    db: DbExecutor,
    ownerId: string,
    reservationId: string,
    note?: string,
  ): Promise<{ settings: ProviderSettingsRecord; ledgerEntry: SpendLedgerRecord }> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedReservationId = parseInput(IdSchema, reservationId)
    const parsedNote = parseInput(NoteSchema, note)
    const marker = `[res:${parsedReservationId}]`

    const run = async (client: PoolClient) => {
      await lockSettings(client, parsedOwnerId)
      const reserveRes = await client.query<LedgerRow>(
        `SELECT ${LEDGER_COLUMNS}
         FROM spend_ledger
         WHERE owner_id = $1 AND id = $2 AND entry_type = 'reserve' AND generation_attempt_id IS NULL`,
        [parsedOwnerId, parsedReservationId],
      )
      const reserve = reserveRes.rows[0]
      if (!reserve) {
        throw new DomainError('NOT_FOUND', 'Standalone spend reservation not found.')
      }
      const existingClosure = await client.query<{ entry_type: SpendEntryType }>(
        `SELECT entry_type
         FROM spend_ledger
         WHERE owner_id = $1 AND generation_attempt_id IS NULL AND entry_type IN ('settle', 'release') AND note LIKE $2`,
        [parsedOwnerId, `${marker}%`],
      )
      if (existingClosure.rows[0]) {
        throw new ConflictError(`Spend reservation already closed with '${existingClosure.rows[0].entry_type}'.`)
      }
      const negativeDelta = microsToMoney(-moneyToMicros(reserve.amount_numeric))
      const fullNote = parsedNote ? `${marker} ${parsedNote}`.slice(0, 500) : marker
      const ledgerRes = await client.query<LedgerRow>(
        `INSERT INTO spend_ledger (owner_id, generation_attempt_id, provider, entry_type, amount_numeric, delta_numeric, note)
         VALUES ($1, NULL, 'openrouter', 'release', $2::numeric(12,6), $3::numeric(12,6), $4)
         RETURNING ${LEDGER_COLUMNS}`,
        [parsedOwnerId, reserve.amount_numeric, negativeDelta, fullNote],
      )
      const updated = await client.query<SettingsRow>(
        `UPDATE provider_settings
         SET openrouter_spent_numeric = GREATEST(0, openrouter_spent_numeric + $2::numeric(12,6)),
             updated_at = CURRENT_TIMESTAMP
         WHERE owner_id = $1
         RETURNING ${SETTINGS_COLUMNS}`,
        [parsedOwnerId, negativeDelta],
      )
      return {
        settings: mapSettingsRow(updated.rows[0]),
        ledgerEntry: mapLedgerRow(ledgerRes.rows[0]),
      }
    }

    if (isPool(db)) {
      return withTransaction(db, run)
    }
    return run(db)
  },

  async listSpendLedger(
    db: DbExecutor,
    ownerId: string,
    page: { limit?: number; before?: string } = {},
  ): Promise<Page<SpendLedgerRecord>> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedPage = parseInput(PageSchema, page)
    const params: unknown[] = [parsedOwnerId, parsedPage.limit + 1]
    const cursorClause = parsedPage.before ? `AND id < $3` : ''
    if (parsedPage.before) params.push(parsedPage.before)

    const result = await db.query<LedgerRow>(
      `SELECT ${LEDGER_COLUMNS}
       FROM spend_ledger
       WHERE owner_id = $1 ${cursorClause}
       ORDER BY id DESC
       LIMIT $2`,
      params,
    )
    const hasMore = result.rows.length > parsedPage.limit
    const slice = (hasMore ? result.rows.slice(0, parsedPage.limit) : result.rows).map(mapLedgerRow)
    return {
      items: slice,
      nextCursor: hasMore && slice.length > 0 ? slice[slice.length - 1].id : null,
    }
  },
}
