import { ConfigurationError, readServerEnvironment, type ServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool, type DbExecutor } from '../../../lib/data/pool.ts'
import { OwnerRepo } from '../../../lib/data/repositories/owner-repo.ts'
import { SettingsRepo } from '../../../lib/data/repositories/settings-repo.ts'
import { moneyToMicros } from '../../../lib/generation/send-service.ts'
import { pingRedis, type RedisHealthStatus } from '../../../lib/redis/client.ts'

const REQUIRED_MIGRATIONS = [
  '000001-initial-domain',
  '000002-better-auth-and-owner-profile',
  '000003-generations-suggestions-and-settings',
  '000004-optional-backups-metadata',
  '000005-session-two-factor-assurance',
  '000006-portrait-delete-outbox',
  '000007-openrouter-provider-pinning',
] as const

async function listAppliedMigrations(db: DbExecutor): Promise<string[]> {
  const tableCheck = await db.query<{ exists: boolean }>(
    `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`,
  )
  if (!tableCheck.rows[0]?.exists) return []
  const result = await db.query<{ name: string }>(
    `SELECT name FROM schema_migrations ORDER BY id ASC`,
  )
  return result.rows.map((row) => row.name)
}

export async function GET(): Promise<Response> {
  let env: ServerEnvironment
  try {
    env = readServerEnvironment(process.env)
  } catch (error) {
    const status = error instanceof ConfigurationError ? 'invalid' : 'unavailable'
    return Response.json(
      {
        ok: false,
        status: 'degraded',
        checks: {
          config: status,
          db: 'unknown',
          storage: 'unknown',
          provider: 'unknown',
          redis: 'unknown',
        },
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      },
    )
  }

  let dbStatus: 'ready' | 'unavailable' = 'unavailable'
  let migrationsApplied = 0
  let providerStatus: 'configured' | 'unconfigured' | 'unknown' = 'unknown'

  let pool: ReturnType<typeof getServerPool> | null = null
  try {
    pool = getServerPool(env.databaseUrl)
    await pool.query('SELECT 1')
    const migrations = await listAppliedMigrations(pool)
    migrationsApplied = migrations.length
    const appliedSet = new Set(migrations)
    dbStatus = REQUIRED_MIGRATIONS.every((name) => appliedSet.has(name)) ? 'ready' : 'unavailable'
  } catch (error) {
    console.warn('[health] Database readiness check failed:', error instanceof Error ? error.name : 'UnknownError')
    dbStatus = 'unavailable'
    pool = null
  }

  if (pool && dbStatus === 'ready') {
    try {
      const owner = await OwnerRepo.getOwner(pool)
      if (!owner) {
        providerStatus = 'unconfigured'
      } else {
        const settings = await SettingsRepo.getSettings(pool, owner.id, {
          defaultOllamaBaseUrl: env.ollamaBaseUrl,
        })
        if (settings.activeProvider === 'ollama') {
          providerStatus = settings.ollamaModel ? 'configured' : 'unconfigured'
        } else {
          const hasKey = Boolean(env.openrouterApiKey?.trim())
          const hasRemainingCap =
            moneyToMicros(settings.openrouterPrepaidCap) > moneyToMicros(settings.openrouterSpent)
          providerStatus =
            settings.openrouterEnabled
            && Boolean(settings.openrouterModel?.trim())
            && hasKey
            && hasRemainingCap
              ? 'configured'
              : 'unconfigured'
        }
      }
    } catch (error) {
      console.warn('[health] Provider settings inspection failed:', error instanceof Error ? error.name : 'UnknownError')
      providerStatus = 'unknown'
    }
  }

  const storageStatus =
    env.storageDriver === 'vercel'
      ? (env.blobReadWriteToken?.trim() ? 'configured' : 'unconfigured')
      : 'configured'

  const redisStatus: RedisHealthStatus = await pingRedis(env)

  const ok = dbStatus === 'ready'
  return Response.json(
    {
      ok,
      status: ok ? 'ready' : 'degraded',
      checks: {
        config: 'valid',
        db: dbStatus,
        migrationsApplied,
        storage: storageStatus,
        provider: providerStatus,
        redis: redisStatus,
      },
    },
    {
      status: ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    },
  )
}
