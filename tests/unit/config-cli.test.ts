import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const command = fileURLToPath(new URL('../../scripts/check-config.ts', import.meta.url))

function runConfig(values: Record<string, string>) {
  const parent = resolve(tmpdir())
  const directory = mkdtempSync(join(parent, 'lheure-config-'))
  try {
    return spawnSync(process.execPath, [command], {
      cwd: directory,
      env: { ...process.env, APP_URL: '', DATABASE_URL: '', DATABASE_DIRECT_URL: '', BETTER_AUTH_SECRET: '', ...values },
      encoding: 'utf8',
      timeout: 10_000,
    })
  } finally {
    if (dirname(directory) !== parent) throw new Error('Temporary test directory escaped its expected parent')
    rmSync(directory, { recursive: true })
  }
}

describe('configuration command', () => {
  it('exits unsuccessfully with field names and no credential values', () => {
    const marker = 'PRIVATE-CLI-MARKER'
    const result = runConfig({ DATABASE_URL: `https://user:${marker}@db.example`, BETTER_AUTH_SECRET: marker })
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('APP_URL')
    expect(result.stderr).toContain('DATABASE_URL')
    expect(result.stderr).not.toContain(marker)
    expect(result.stdout).not.toContain(marker)
  })

  it('validates local configuration without claiming the database is connected', () => {
    const result = runConfig({ APP_URL: 'http://127.0.0.1:3000', DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:5432/test_only', BETTER_AUTH_SECRET: 'synthetic-test-only-secret-with-at-least-32-characters' })
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Database connectivity and owner setup are separate checks')
    expect(result.stdout).not.toContain('synthetic-test-only-secret')
  })
})
