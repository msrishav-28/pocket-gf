import { z } from 'zod'

function hasProtocol(value: string, protocols: string[]): boolean {
  try {
    return protocols.includes(new URL(value).protocol)
  } catch {
    return false
  }
}

function emptyToUndefined(value: unknown): unknown {
  return value === '' ? undefined : value
}

const databaseUrl = z.string().trim().min(1).refine(
  (value) => hasProtocol(value, ['postgres:', 'postgresql:']),
)

const httpBaseUrl = z.string().trim().url().refine((value) => {
  if (!hasProtocol(value, ['http:', 'https:'])) return false
  const url = new URL(value)
  return !url.username && !url.password && !url.search && !url.hash
})

const schema = z.object({
  APP_URL: z.string().trim().url().refine((value) => {
    if (!hasProtocol(value, ['http:', 'https:'])) return false
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    return !url.username && !url.password && !url.search && !url.hash &&
      url.pathname === '/' && (url.protocol === 'https:' || (loopback && url.protocol === 'http:'))
  }),
  DATABASE_URL: databaseUrl,
  DATABASE_DIRECT_URL: z.preprocess(emptyToUndefined, databaseUrl.optional()),
  BETTER_AUTH_SECRET: z.string().min(32).refine((value) => value.trim().length >= 32),
  STORAGE_DRIVER: z.preprocess(emptyToUndefined, z.enum(['local', 'vercel']).optional()),
  LOCAL_PORTRAITS_DIR: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).max(500).refine((value) => !value.includes('\0')).optional(),
  ),
  BLOB_READ_WRITE_TOKEN: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  HOSTED_REQUIRE_2FA: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
  OLLAMA_BASE_URL: z.preprocess(emptyToUndefined, httpBaseUrl.optional()),
  OPENROUTER_API_KEY: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  BACKUP_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
})

export class ConfigurationError extends Error {
  readonly fields: readonly string[]

  constructor(fields: string[]) {
    const uniqueFields = [...new Set(fields)].sort()
    super(`Invalid server configuration: ${uniqueFields.join(', ')}. See .env.example and docs/SETUP.md.`)
    this.name = 'ConfigurationError'
    this.fields = Object.freeze(uniqueFields)
  }
}

// Parse only explicitly named fields. Returning process.env would expose unrelated
// credentials to callers and make accidental logging much more dangerous.
export function readServerEnvironment(input: Record<string, string | undefined>) {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new ConfigurationError(result.error.issues.map((issue) => String(issue.path[0])))
  }
  const config = result.data
  const appOrigin = new URL(config.APP_URL).origin
  const isHttpsApp = appOrigin.startsWith('https://')

  return Object.freeze({
    appUrl: appOrigin,
    databaseUrl: config.DATABASE_URL,
    databaseDirectUrl: config.DATABASE_DIRECT_URL ?? config.DATABASE_URL,
    authSecret: config.BETTER_AUTH_SECRET,
    storageDriver: config.STORAGE_DRIVER ?? 'local',
    localPortraitsDir: config.LOCAL_PORTRAITS_DIR ?? '.data/portraits',
    blobReadWriteToken: config.BLOB_READ_WRITE_TOKEN,
    hostedRequire2fa: isHttpsApp || config.HOSTED_REQUIRE_2FA === 'true',
    ollamaBaseUrl: config.OLLAMA_BASE_URL ? config.OLLAMA_BASE_URL.replace(/\/+$/, '') : undefined,
    openrouterApiKey: config.OPENROUTER_API_KEY,
    backupEncryptionKey: config.BACKUP_ENCRYPTION_KEY,
  })
}

export type ServerEnvironment = ReturnType<typeof readServerEnvironment>
