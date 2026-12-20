import { describe, expect, it } from 'vitest'
import { ConfigurationError, readServerEnvironment } from '../../lib/config/environment.ts'

const valid = {
  APP_URL: 'http://127.0.0.1:3000',
  DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:5432/test_only',
  BETTER_AUTH_SECRET: 'synthetic-test-only-secret-with-at-least-32-characters',
}

describe('server configuration boundary', () => {
  it('accepts local and hosted origins and a separate migration connection', () => {
    const config = readServerEnvironment({ ...valid, APP_URL: 'https://salon.example/', DATABASE_DIRECT_URL: 'postgres://synthetic:synthetic@db.example/test_only' })
    expect(config.appUrl).toBe('https://salon.example')
    expect(config.databaseDirectUrl).toContain('@db.example/')
    expect(Object.isFrozen(config)).toBe(true)
  })

  it.each(['APP_URL', 'DATABASE_URL', 'BETTER_AUTH_SECRET'] as const)('rejects missing %s without supplying a default', (field) => {
    const input: Record<string, string | undefined> = { ...valid, [field]: undefined }
    expect(() => readServerEnvironment(input)).toThrow(ConfigurationError)
  })

  it.each(['', 'not-an-origin', 'http://salon.example', 'https://user:password@salon.example', 'https://salon.example/path', 'https://salon.example/?token=private', 'https://salon.example/#private', 'file:///private'])('rejects an unsafe application origin: %s', (APP_URL) => {
    expect(() => readServerEnvironment({ ...valid, APP_URL })).toThrow(ConfigurationError)
  })

  it.each(['sqlite://local', 'https://db.example', 'not-a-connection-string'])('requires PostgreSQL instead of accepting %s', (DATABASE_URL) => {
    expect(() => readServerEnvironment({ ...valid, DATABASE_URL })).toThrow(ConfigurationError)
  })

  it.each(['', 'too-short', ' '.repeat(64)])('rejects empty, short, or whitespace-only authentication secrets', (BETTER_AUTH_SECRET) => {
    expect(() => readServerEnvironment({ ...valid, BETTER_AUTH_SECRET })).toThrow(ConfigurationError)
  })

  it('does not leak connection passwords, secrets, or unrelated variables in its error', () => {
    const sensitive = 'PRIVATE-MARKER-DO-NOT-LOG'
    try {
      readServerEnvironment({ ...valid, DATABASE_URL: `https://user:${sensitive}@db.example`, BETTER_AUTH_SECRET: sensitive, UNRELATED_TOKEN: sensitive })
      expect.fail('Invalid configuration was accepted')
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigurationError)
      expect(String(error)).toContain('DATABASE_URL')
      expect(String(error)).not.toContain(sensitive)
    }
  })

  it('does not return unrelated environment secrets', () => {
    expect(readServerEnvironment({ ...valid, UNRELATED_TOKEN: 'private-marker' })).not.toHaveProperty('UNRELATED_TOKEN')
  })

  it('accepts a blank optional direct URL from the example file and uses the runtime URL', () => {
    const config = readServerEnvironment({ ...valid, DATABASE_DIRECT_URL: '' })
    expect(config.databaseDirectUrl).toBe(valid.DATABASE_URL)
  })

  it('rejects an explicitly configured invalid direct migration connection', () => {
    expect(() => readServerEnvironment({ ...valid, DATABASE_DIRECT_URL: 'https://db.example' })).toThrow(ConfigurationError)
  })

  it('provides safe defaults and validates optional storage, 2FA, AI, and backup settings', () => {
    const localDefaults = readServerEnvironment(valid)
    expect(localDefaults.storageDriver).toBe('local')
    expect(localDefaults.localPortraitsDir).toBe('.data/portraits')
    expect(localDefaults.hostedRequire2fa).toBe(false)
    expect(localDefaults.blobReadWriteToken).toBeUndefined()
    expect(localDefaults.ollamaBaseUrl).toBeUndefined()
    expect(localDefaults.openrouterApiKey).toBeUndefined()
    expect(localDefaults.backupEncryptionKey).toBeUndefined()

    const configured = readServerEnvironment({
      ...valid,
      APP_URL: 'https://salon.example/',
      STORAGE_DRIVER: 'vercel',
      LOCAL_PORTRAITS_DIR: '/var/private/portraits',
      BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_synthetic_token',
      OLLAMA_BASE_URL: 'http://127.0.0.1:11434/',
      OPENROUTER_API_KEY: 'sk-or-synthetic',
      BACKUP_ENCRYPTION_KEY: 'synthetic-backup-key-material-32-chars',
    })
    expect(configured.storageDriver).toBe('vercel')
    expect(configured.localPortraitsDir).toBe('/var/private/portraits')
    expect(configured.hostedRequire2fa).toBe(true)
    expect(configured.ollamaBaseUrl).toBe('http://127.0.0.1:11434')
    expect(configured.blobReadWriteToken).toBe('vercel_blob_rw_synthetic_token')
    expect(configured.openrouterApiKey).toBe('sk-or-synthetic')
    expect(configured.backupEncryptionKey).toBe('synthetic-backup-key-material-32-chars')
    expect(configured.redisMode).toBe('disabled')

    expect(() => readServerEnvironment({ ...valid, STORAGE_DRIVER: 's3' })).toThrow(ConfigurationError)
    expect(() => readServerEnvironment({ ...valid, OLLAMA_BASE_URL: 'ftp://127.0.0.1:11434' })).toThrow(ConfigurationError)
  })

  it('validates optional Redis TCP and Upstash REST modes safely without leaking credentials', () => {
    const tcpLocal = readServerEnvironment({ ...valid, REDIS_URL: 'redis://127.0.0.1:6379' })
    expect(tcpLocal.redisMode).toBe('tcp')
    expect(tcpLocal.redisUrl).toBe('redis://127.0.0.1:6379')

    const hostedTls = readServerEnvironment({
      ...valid,
      APP_URL: 'https://salon.example',
      REDIS_URL: 'rediss://default:synthetic-pass@redis.example:6379',
    })
    expect(hostedTls.redisMode).toBe('tcp')

    const upstash = readServerEnvironment({
      ...valid,
      APP_URL: 'https://salon.example',
      UPSTASH_REDIS_REST_URL: 'https://example-db.upstash.io/',
      UPSTASH_REDIS_REST_TOKEN: 'synthetic-upstash-token',
    })
    expect(upstash.redisMode).toBe('upstash-rest')
    expect(upstash.upstashRedisRestUrl).toBe('https://example-db.upstash.io')

    expect(() => readServerEnvironment({ ...valid, UPSTASH_REDIS_REST_URL: 'https://example-db.upstash.io' })).toThrow(ConfigurationError)
    expect(() => readServerEnvironment({ ...valid, UPSTASH_REDIS_REST_TOKEN: 'synthetic-only-token' })).toThrow(ConfigurationError)
    expect(() =>
      readServerEnvironment({
        ...valid,
        REDIS_URL: 'redis://127.0.0.1:6379',
        UPSTASH_REDIS_REST_URL: 'https://example-db.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'synthetic-upstash-token',
      }),
    ).toThrow(ConfigurationError)

    expect(() =>
      readServerEnvironment({
        ...valid,
        APP_URL: 'https://salon.example',
        REDIS_URL: 'redis://default:SECRET-PASS@remote-redis.example:6379',
      }),
    ).toThrow(ConfigurationError)

    try {
      readServerEnvironment({
        ...valid,
        APP_URL: 'https://salon.example',
        UPSTASH_REDIS_REST_URL: 'http://remote.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'SUPER-SECRET-TOKEN',
      })
      expect.fail('Expected non-TLS hosted Upstash configuration to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigurationError)
      expect(String(error)).not.toContain('SUPER-SECRET-TOKEN')
    }
  })
})
