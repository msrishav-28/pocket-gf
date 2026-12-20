import { Pool, type PoolClient } from 'pg'
import { DomainError } from '../domain/contracts.ts'

export type DbExecutor = Pool | PoolClient

export interface PoolOptions {
  max?: number
  connectionTimeoutMillis?: number
  idleTimeoutMillis?: number
  queryTimeoutMillis?: number
}

export interface PgErrorDetails {
  code?: string
  constraint?: string
}

export function getPgError(error: unknown): PgErrorDetails | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null
  const record = error as { code?: unknown; constraint?: unknown }
  if (typeof record.code !== 'string') return null
  return {
    code: record.code,
    constraint: typeof record.constraint === 'string' ? record.constraint : undefined,
  }
}

export function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function assertPostgresUrl(databaseUrl: string): void {
  let protocol = ''
  try {
    protocol = new URL(databaseUrl).protocol
  } catch {
    throw new DomainError('INVALID_INPUT', 'Database connection string is invalid.', ['databaseUrl'])
  }
  if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
    throw new DomainError('INVALID_INPUT', 'Database connection string must use PostgreSQL.', ['databaseUrl'])
  }
}

export function createPool(databaseUrl: string, options: PoolOptions = {}): Pool {
  assertPostgresUrl(databaseUrl)
  const pool = new Pool({
    connectionString: databaseUrl,
    max: options.max ?? 10,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5000,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30000,
    query_timeout: options.queryTimeoutMillis ?? 15000,
  })
  // Prevent unhandled pool error events from crashing the process; redact DSNs.
  pool.on('error', (error: unknown) => {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'UNKNOWN'
    console.error(`PostgreSQL idle client error (${code}).`)
  })
  return pool
}

const globalForPool = globalThis as { __maisonDuDesirPools?: Map<string, Pool> }

export function getServerPool(databaseUrl: string): Pool {
  assertPostgresUrl(databaseUrl)
  if (!globalForPool.__maisonDuDesirPools) {
    globalForPool.__maisonDuDesirPools = new Map()
  }
  const existing = globalForPool.__maisonDuDesirPools.get(databaseUrl)
  if (existing) return existing
  const pool = createPool(databaseUrl)
  globalForPool.__maisonDuDesirPools.set(databaseUrl, pool)
  return pool
}

export async function closeServerPools(): Promise<void> {
  if (!globalForPool.__maisonDuDesirPools) return
  const pools = [...globalForPool.__maisonDuDesirPools.values()]
  globalForPool.__maisonDuDesirPools.clear()
  await Promise.all(pools.map((pool) => pool.end()))
}

export function isPool(executor: DbExecutor): executor is Pool {
  // Both Pool and PoolClient expose .connect() in pg; only Pool exposes pool counters.
  return executor instanceof Pool || ('totalCount' in executor && typeof executor.totalCount === 'number')
}
