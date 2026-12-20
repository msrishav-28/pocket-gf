import { constants as fsConstants } from 'node:fs'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../lib/data/pool.ts'
import { withTransaction } from '../../../../lib/data/transaction.ts'
import { DomainError, IdSchema, parseInput } from '../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'

export const runtime = 'nodejs'

const NO_FOLLOW_FLAG = fsConstants.O_NOFOLLOW ?? 0
const SAFE_SNAPSHOT_KEY = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.lhcbak$/

interface RouteContext {
  params: Promise<{ snapshotId: string }>
}

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

async function resolveSafeSnapshotPath(backupDir: string, snapshotKey: string): Promise<string> {
  if (!SAFE_SNAPSHOT_KEY.test(snapshotKey)) {
    throw new DomainError('INVALID_INPUT', 'Snapshot archive filename is invalid.')
  }
  const canonicalRoot = await fs.realpath(path.resolve(backupDir))
  const target = path.join(canonicalRoot, snapshotKey)
  const stat = await fs.lstat(target)
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new DomainError('FORBIDDEN', 'Snapshot archive path must be a regular file.')
  }
  const canonicalFile = await fs.realpath(target)
  if (!canonicalFile.startsWith(canonicalRoot + path.sep)) {
    throw new DomainError('FORBIDDEN', 'Snapshot archive path escaped backup directory.')
  }
  return canonicalFile
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const { snapshotId: rawId } = await context.params
    const snapshotId = parseInput(IdSchema, rawId)
    const pool = getServerPool(env.databaseUrl)

    const res = await pool.query<{ snapshot_key: string }>(
      `SELECT snapshot_key
         FROM backup_snapshots
        WHERE owner_id = $1 AND id = $2
        LIMIT 1`,
      [session.ownerId, snapshotId],
    )
    const row = res.rows[0]
    if (!row) {
      throw new DomainError('NOT_FOUND', 'Backup snapshot not found.')
    }

    const backupDir = process.env.BACKUP_DIR?.trim() || '.data/backups'
    let archivePath: string
    try {
      archivePath = await resolveSafeSnapshotPath(backupDir, row.snapshot_key)
    } catch (error) {
      if (isErrnoException(error) && error.code === 'ENOENT') {
        throw new DomainError('NOT_FOUND', 'Backup snapshot archive file is missing on disk.')
      }
      throw error
    }

    const handle = await fs.open(archivePath, fsConstants.O_RDONLY | NO_FOLLOW_FLAG)
    let bytes: Buffer
    try {
      bytes = await handle.readFile()
    } finally {
      await handle.close()
    }

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${row.snapshot_key}"`,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const session = await requireOwnerSession(request, env)
    const { snapshotId: rawId } = await context.params
    const snapshotId = parseInput(IdSchema, rawId)
    const pool = getServerPool(env.databaseUrl)

    const backupDir = process.env.BACKUP_DIR?.trim() || '.data/backups'
    await withTransaction(pool, async (client) => {
      const deleted = await client.query<{ snapshot_key: string }>(
        `DELETE FROM backup_snapshots
          WHERE owner_id = $1 AND id = $2
          RETURNING snapshot_key`,
        [session.ownerId, snapshotId],
      )
      const row = deleted.rows[0]
      if (!row) {
        throw new DomainError('NOT_FOUND', 'Backup snapshot not found.')
      }

      try {
        const archivePath = await resolveSafeSnapshotPath(backupDir, row.snapshot_key)
        await fs.unlink(archivePath)
      } catch (error) {
        if (!(isErrnoException(error) && error.code === 'ENOENT')) {
          throw error
        }
      }
    })

    return NextResponse.json(
      { deletedId: snapshotId },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    )
  } catch (error: unknown) {
    return toErrorResponse(error)
  }
}
