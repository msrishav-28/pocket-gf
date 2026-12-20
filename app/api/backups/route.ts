import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireOwnerSession } from '../../../lib/auth/session.ts'
import { assertBackupEncryptionKey } from '../../../lib/backup/crypto.ts'
import {
  exportOwnerBackup,
  getBackupSettings,
  listBackupSnapshots,
  setBackupSettings,
  type BackupSettingsRecord,
} from '../../../lib/backup/exporter.ts'
import { readServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool } from '../../../lib/data/pool.ts'
import { DomainError, parseInput } from '../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../lib/http/errors.ts'
import { getPortraitStorage } from '../../../lib/storage/index.ts'

export const runtime = 'nodejs'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const

const UpdateBackupSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  retentionCount: z.number().int().min(1).max(365),
})

function hasValidEncryptionKey(rawKey: string | undefined): boolean {
  return typeof rawKey === 'string' && rawKey.trim().length >= 32
}

function defaultDisabledSettings(ownerId: string): BackupSettingsRecord {
  const nowIso = new Date().toISOString()
  return {
    ownerId,
    enabled: false,
    retentionCount: 7,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)

    const [settings, snapshots] = await Promise.all([
      getBackupSettings(pool, session.ownerId),
      listBackupSnapshots(pool, session.ownerId, 20),
    ])

    return NextResponse.json(
      {
        settings: settings ?? defaultDisabledSettings(session.ownerId),
        snapshots,
        encryptionKeyConfigured: hasValidEncryptionKey(env.backupEncryptionKey),
        storageDriver: env.storageDriver,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const parsed = parseInput(UpdateBackupSettingsSchema, body)
    const settings = await setBackupSettings(pool, session.ownerId, parsed)

    return NextResponse.json(
      {
        settings,
        encryptionKeyConfigured: hasValidEncryptionKey(env.backupEncryptionKey),
        storageDriver: env.storageDriver,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const pool = getServerPool(env.databaseUrl)

    const settings = await getBackupSettings(pool, session.ownerId)
    if (!settings?.enabled) {
      throw new DomainError(
        'FORBIDDEN',
        'Enable opt-in encrypted backups before creating a snapshot.',
        ['enabled'],
      )
    }

    const encryptionKey = assertBackupEncryptionKey(env.backupEncryptionKey)
    const backupDir = process.env.BACKUP_DIR?.trim() || '.data/backups'
    const portraitStorage = getPortraitStorage(env)

    const result = await exportOwnerBackup({
      pool,
      ownerId: session.ownerId,
      backupDir,
      encryptionKey,
      portraitStorage,
    })

    if (result.skipped) {
      throw new DomainError('FORBIDDEN', 'Encrypted backups are disabled for this installation.')
    }

    const snapshots = await listBackupSnapshots(pool, session.ownerId, 20)
    return NextResponse.json(
      {
        snapshot: result.snapshot,
        prunedCount: result.prunedCount,
        snapshots,
      },
      { status: 201, headers: NO_STORE_HEADERS },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
