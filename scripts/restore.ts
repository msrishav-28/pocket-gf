import nextEnv from '@next/env'
import { ConfigurationError, readServerEnvironment } from '../lib/config/environment.ts'
import { restoreOwnerBackup } from '../lib/backup/restorer.ts'
import { closeServerPools, getServerPool } from '../lib/data/pool.ts'
import { DomainError } from '../lib/domain/contracts.ts'
import { getPortraitStorage } from '../lib/storage/index.ts'

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  if (index === -1 || index + 1 >= process.argv.length) return undefined
  return process.argv[index + 1]
}

try {
  const config = readServerEnvironment(process.env)
  const archivePath = parseArg('--archive') ?? process.env.BACKUP_ARCHIVE_PATH
  const encryptionKey = process.env.BACKUP_ENCRYPTION_KEY
  if (!archivePath) {
    throw new DomainError('INVALID_INPUT', 'Specify --archive <path> or BACKUP_ARCHIVE_PATH.', ['archivePath'])
  }
  if (!encryptionKey) {
    throw new DomainError('INVALID_INPUT', 'BACKUP_ENCRYPTION_KEY is required to restore an encrypted backup.', ['BACKUP_ENCRYPTION_KEY'])
  }

  const pool = getServerPool(config.databaseUrl)
  const portraitStorage = getPortraitStorage(config)
  const allowOverwrite = process.argv.includes('--overwrite')

  const result = await restoreOwnerBackup({
    pool,
    archivePath,
    encryptionKey,
    portraitStorage,
    allowOverwrite,
  })

  console.log(
    `Restored owner ${result.ownerId}: ${result.restoredCharacters} character(s), ${result.restoredConversations} conversation(s), ${result.restoredMessages} message(s), ${result.restoredMemories} memor(y/ies), ${result.restoredPortraits} portrait(s).`,
  )
} catch (error) {
  if (error instanceof ConfigurationError || error instanceof DomainError) {
    console.error(error.message)
  } else {
    console.error('Encrypted backup restore failed. Verify archive path, encryption key, and target database state; no secrets were logged.')
  }
  process.exitCode = 1
} finally {
  await closeServerPools()
}
