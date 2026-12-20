import nextEnv from '@next/env'
import { ConfigurationError, readServerEnvironment } from '../lib/config/environment.ts'
import { exportOwnerBackup } from '../lib/backup/exporter.ts'
import { closeServerPools, getServerPool } from '../lib/data/pool.ts'
import { DomainError } from '../lib/domain/contracts.ts'
import { getPortraitStorage } from '../lib/storage/index.ts'

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  if (index === -1) return undefined
  const value = process.argv[index + 1]
  if (!value || value.startsWith('--')) {
    throw new DomainError('INVALID_INPUT', `Flag ${flag} requires a value.`)
  }
  return value
}

try {
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')
  const config = readServerEnvironment(process.env)
  const pool = getServerPool(config.databaseUrl)
  const backupDir = parseArg('--backup-dir') ?? process.env.BACKUP_DIR ?? '.data/backups'
  const portraitStorage = getPortraitStorage(config)

  const result = await exportOwnerBackup({
    pool,
    backupDir,
    encryptionKey: process.env.BACKUP_ENCRYPTION_KEY,
    portraitStorage,
  })

  if (result.skipped) {
    console.log('Backups are disabled for this installation; no backup created.')
  } else {
    console.log(
      `Created encrypted backup snapshot ${result.snapshot.snapshotKey} (${result.snapshot.byteLength} bytes, pruned ${result.prunedCount} old snapshot(s)).`,
    )
  }
} catch (error) {
  if (error instanceof ConfigurationError || error instanceof DomainError) {
    console.error(error.message)
  } else {
    console.error('Encrypted backup export failed. Verify database, portrait storage, and backup directory configuration; no secrets were logged.')
  }
  process.exitCode = 1
} finally {
  await closeServerPools().catch(() => {})
}
