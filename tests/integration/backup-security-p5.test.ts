import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as getBackupsRoute, PATCH as patchBackupsRoute, POST as postBackupsRoute } from '../../app/api/backups/route.ts'
import {
  DELETE as deleteBackupSnapshotRoute,
  GET as downloadBackupSnapshotRoute,
} from '../../app/api/backups/[snapshotId]/route.ts'
import { GET as getSettingsRoute } from '../../app/api/settings/route.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import {
  decryptBackupPayload,
  encryptBackupPayload,
  generateBackupKey,
} from '../../lib/backup/crypto.ts'
import {
  exportOwnerBackup,
  setBackupSettings,
} from '../../lib/backup/exporter.ts'
import { restoreOwnerBackup } from '../../lib/backup/restorer.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools } from '../../lib/data/pool.ts'
import { ensureOwnerAndSeedCharacters } from '../../lib/data/seed.ts'
import { withTransaction } from '../../lib/data/transaction.ts'
import { LocalPortraitStorage } from '../../lib/storage/local-storage.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

describe('P5-003 optional encrypted backups and verified restore', () => {
  let sourceDb: PostgresFixture
  let targetDb: PostgresFixture
  let workRoot: string

  beforeAll(async () => {
    const cacheRoot = resolve('.cache')
    await mkdir(cacheRoot, { recursive: true })
    workRoot = await mkdtemp(join(cacheRoot, 'backup-p5-'))
    sourceDb = await createPostgresFixture()
    targetDb = await createPostgresFixture()
    await runMigrations(sourceDb.url)
    await runMigrations(targetDb.url)
  }, 120_000)

  afterAll(async () => {
    await sourceDb?.close()
    await targetDb?.close()
    if (workRoot) {
      await rm(workRoot, { recursive: true, force: true })
    }
  }, 60_000)

  it('rejects wrong encryption keys, short keys, and tampered ciphertext', () => {
    const keyA = generateBackupKey()
    const keyB = generateBackupKey()
    const plaintext = Buffer.from(JSON.stringify({ secret: 'synthetic-archive' }), 'utf8')

    expect(() => encryptBackupPayload(plaintext, 'too-short')).toThrow(/at least 32 characters/i)
    const sealed = encryptBackupPayload(plaintext, keyA)
    expect(sealed.includes(Buffer.from('synthetic-archive'))).toBe(false)

    expect(decryptBackupPayload(sealed, keyA).equals(plaintext)).toBe(true)
    expect(() => decryptBackupPayload(sealed, keyB)).toThrow(/decrypt|corrupted|key/i)

    const tampered = Buffer.from(sealed)
    tampered[tampered.length - 1] ^= 0xff
    expect(() => decryptBackupPayload(tampered, keyA)).toThrow(/decrypt|corrupted|key/i)
  })

  it('defaults to disabled and writes zero files or snapshot rows when disabled', async () => {
    const authUserId = 'owner-user-disabled-check'
    await withTransaction(sourceDb.pool, async (client) => {
      await client.query(
        `INSERT INTO "user" (id, name, email, "emailVerified") VALUES ($1, $2, $3, TRUE)`,
        [authUserId, 'Owner One', 'owner-disabled@example.test'],
      )
      await ensureOwnerAndSeedCharacters(client, authUserId, {
        ageDeclared21Plus: true,
        twoFactorEnforced: false,
      })
    })

    const ownerRow = await sourceDb.pool.query<{ id: string }>(
      `SELECT id::text FROM owners WHERE auth_user_id = $1`,
      [authUserId],
    )
    const ownerId = ownerRow.rows[0].id

    const settingsRow = await sourceDb.pool.query<{ enabled: boolean; retention_count: number }>(
      `INSERT INTO backup_settings (owner_id) VALUES ($1)
       ON CONFLICT (owner_id) DO UPDATE SET owner_id = EXCLUDED.owner_id
       RETURNING enabled, retention_count`,
      [ownerId],
    )
    expect(settingsRow.rows[0].enabled).toBe(false)
    expect(settingsRow.rows[0].retention_count).toBe(7)

    const backupDir = join(workRoot, 'disabled-backups')
    const portraitsDir = join(workRoot, 'disabled-portraits')
    const result = await exportOwnerBackup({
      pool: sourceDb.pool,
      ownerId,
      backupDir,
      encryptionKey: generateBackupKey(),
      portraitStorage: new LocalPortraitStorage({ rootDir: portraitsDir }),
    })

    expect(result).toEqual({ skipped: true, reason: 'backups_disabled' })
    await expect(readdir(backupDir)).rejects.toThrow()
    const snapshots = await sourceDb.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM backup_snapshots WHERE owner_id = $1`,
      [ownerId],
    )
    expect(snapshots.rows[0].count).toBe('0')
  })

  it('exports encrypted snapshots, enforces retention=7, and restores DB records + portraits into a clean DB', async () => {
    const ownerRow = await sourceDb.pool.query<{ id: string }>(
      `SELECT id::text FROM owners LIMIT 1`,
    )
    const ownerId = ownerRow.rows[0].id

    const sourcePortraitsDir = join(workRoot, 'source-portraits')
    const sourceStorage = new LocalPortraitStorage({ rootDir: sourcePortraitsDir })
    const portraitKey = `owners/${ownerId}/custom-portrait.png`
    const portraitKey2 = `owners/${ownerId}/custom-portrait-2.png`
    const secondPng = await sharp({
      create: { width: 2, height: 2, channels: 3, background: { r: 192, g: 43, b: 61 } },
    })
      .png()
      .toBuffer()
    expect(secondPng.equals(TINY_PNG)).toBe(false)
    await sourceStorage.put({
      key: portraitKey,
      bytes: TINY_PNG,
      mediaType: 'image/png',
    })
    await sourceStorage.put({
      key: portraitKey2,
      bytes: secondPng,
      mediaType: 'image/png',
    })

    let conversationId = ''
    await withTransaction(sourceDb.pool, async (client) => {
      const assetRes = await client.query<{ id: string }>(
        `INSERT INTO portrait_assets (owner_id, storage_driver, object_key, media_type, byte_length, width, height)
         VALUES ($1, 'local', $2, 'image/png', $3, 1, 1)
         RETURNING id::text`,
        [ownerId, portraitKey, TINY_PNG.length],
      )
      const assetId = assetRes.rows[0].id

      const assetRes2 = await client.query<{ id: string }>(
        `INSERT INTO portrait_assets (owner_id, storage_driver, object_key, media_type, byte_length, width, height)
         VALUES ($1, 'local', $2, 'image/png', $3, 2, 2)
         RETURNING id::text`,
        [ownerId, portraitKey2, secondPng.length],
      )
      const assetId2 = assetRes2.rows[0].id

      const charRes = await client.query<{ id: string }>(
        `UPDATE characters
            SET portrait_seed_key = NULL, portrait_asset_id = $1, revision = revision + 1
          WHERE owner_id = $2 AND portrait_seed_key = 'clara'
          RETURNING id::text`,
        [assetId, ownerId],
      )
      expect(charRes.rowCount).toBe(1)
      const characterId = charRes.rows[0].id

      const charRes2 = await client.query<{ id: string }>(
        `UPDATE characters
            SET portrait_seed_key = NULL, portrait_asset_id = $1, revision = revision + 1
          WHERE owner_id = $2 AND portrait_seed_key = 'sienna'
          RETURNING id::text`,
        [assetId2, ownerId],
      )
      expect(charRes2.rowCount).toBe(1)

      const convRes = await client.query<{ id: string }>(
        `INSERT INTO conversations (owner_id, character_id, title, scene_title, scene_setting, user_role, intensity, next_message_sequence)
         VALUES ($1, $2, 'Midnight Salon', 'Rain on Rue Coral', 'Candlelit drawing room.', 'Confidant', 3, 3)
         RETURNING id::text`,
        [ownerId, characterId],
      )
      conversationId = convRes.rows[0].id

      await client.query(
        `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
         VALUES ($1, $2, 1, 'user', 'Good evening, Clara.', $3),
                ($1, $2, 2, 'assistant', 'The rain softens everything tonight.', NULL)`,
        [ownerId, conversationId, randomUUID()],
      )

      await client.query(
        `INSERT INTO conversation_memories (owner_id, conversation_id, category, content, pinned, emotional_weight, source)
         VALUES ($1, $2, 'Shared Secret', 'She keeps a pressed camellia inside her ledger.', TRUE, 88, 'manual')`,
        [ownerId, conversationId],
      )
    })

    await setBackupSettings(sourceDb.pool, ownerId, {
      enabled: true,
      retentionCount: 7,
    })

    const backupKey = generateBackupKey()
    const backupDir = join(workRoot, 'enabled-backups')

    let latestArchivePath = ''
    const createdSnapshots: Array<{ id: string; snapshotKey: string }> = []
    for (let i = 0; i < 9; i += 1) {
      const exported = await exportOwnerBackup({
        pool: sourceDb.pool,
        ownerId,
        backupDir,
        encryptionKey: backupKey,
        portraitStorage: sourceStorage,
      })
      expect(exported.skipped).toBe(false)
      if (!exported.skipped) {
        latestArchivePath = exported.archivePath
        createdSnapshots.push({ id: exported.snapshot.id, snapshotKey: exported.snapshot.snapshotKey })
      }
    }

    const expectedNewestSeven = createdSnapshots.slice(-7)
    const filesAfterPrune = (await readdir(backupDir)).filter((name) => name.endsWith('.lhcbak')).sort()
    expect(filesAfterPrune).toHaveLength(7)
    expect(filesAfterPrune).toEqual(expectedNewestSeven.map((s) => s.snapshotKey).sort())

    const snapshotRows = await sourceDb.pool.query<{ id: string; snapshot_key: string }>(
      `SELECT id::text, snapshot_key FROM backup_snapshots WHERE owner_id = $1 ORDER BY id ASC`,
      [ownerId],
    )
    expect(snapshotRows.rows).toHaveLength(7)
    expect(snapshotRows.rows.map((r) => r.id)).toEqual(expectedNewestSeven.map((s) => s.id))

    // Verify encrypted archive rejects wrong key before restore.
    const encryptedBytes = await readFile(latestArchivePath)
    expect(() => decryptBackupPayload(encryptedBytes, generateBackupKey())).toThrow(/decrypt|corrupted|key/i)

    // Verify tampered archive on disk fails restore cleanly without mutating target DB.
    const tamperedPath = join(workRoot, 'tampered.lhcbak')
    const tamperedBytes = Buffer.from(encryptedBytes)
    tamperedBytes[tamperedBytes.length - 1] ^= 0xff
    await writeFile(tamperedPath, tamperedBytes)

    const targetPortraitsDir = join(workRoot, 'restored-portraits')
    const targetStorage = new LocalPortraitStorage({ rootDir: targetPortraitsDir })

    await expect(
      restoreOwnerBackup({
        pool: targetDb.pool,
        archivePath: tamperedPath,
        encryptionKey: backupKey,
        portraitStorage: targetStorage,
      }),
    ).rejects.toMatchObject({ name: 'DomainError', code: 'FORBIDDEN' })

    const preRestoreCounts = await targetDb.pool.query<{
      owners: number
      chars: number
      convs: number
      msgs: number
      memories: number
      portraits: number
    }>(
      `SELECT
        (SELECT COUNT(*)::int FROM owners) AS owners,
        (SELECT COUNT(*)::int FROM characters) AS chars,
        (SELECT COUNT(*)::int FROM conversations) AS convs,
        (SELECT COUNT(*)::int FROM messages) AS msgs,
        (SELECT COUNT(*)::int FROM conversation_memories) AS memories,
        (SELECT COUNT(*)::int FROM portrait_assets) AS portraits`,
    )
    expect(preRestoreCounts.rows[0]).toEqual({
      owners: 0,
      chars: 0,
      convs: 0,
      msgs: 0,
      memories: 0,
      portraits: 0,
    })

    // Perform full verified restore into targetDb + targetPortraitsDir.
    const restored = await restoreOwnerBackup({
      pool: targetDb.pool,
      archivePath: latestArchivePath,
      encryptionKey: backupKey,
      portraitStorage: targetStorage,
    })
    expect(restored.ownerId).toBe(ownerId)
    expect(restored.restoredPortraits).toBe(2)

    const restoredChars = await targetDb.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM characters WHERE owner_id = $1`,
      [ownerId],
    )
    expect(restoredChars.rows[0].count).toBe('8')

    const restoredMessages = await targetDb.pool.query<{ role: string; content: string }>(
      `SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY sequence ASC`,
      [conversationId],
    )
    expect(restoredMessages.rows).toEqual([
      { role: 'user', content: 'Good evening, Clara.' },
      { role: 'assistant', content: 'The rain softens everything tonight.' },
    ])

    const restoredMemories = await targetDb.pool.query<{ content: string }>(
      `SELECT content FROM conversation_memories WHERE conversation_id = $1`,
      [conversationId],
    )
    expect(restoredMemories.rows).toEqual([
      { content: 'She keeps a pressed camellia inside her ledger.' },
    ])

    // Verify portrait file bytes match distinct expected buffers for both restored portraits.
    const expectedPortraitBytes: Record<string, Buffer> = {
      [portraitKey]: TINY_PNG,
      [portraitKey2]: secondPng,
    }
    for (const [key, expectedBytes] of Object.entries(expectedPortraitBytes)) {
      const stream = await targetStorage.getStream(key)
      const reader = stream.getReader()
      const chunks: Uint8Array[] = []
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) chunks.push(value)
      }
      reader.releaseLock()
      expect(Buffer.concat(chunks).equals(expectedBytes)).toBe(true)
    }

    // Verify identity sequences were advanced across tables so new inserts work after restore.
    const postRestoreChar = await targetDb.pool.query<{ id: string }>(
      `INSERT INTO characters (
         owner_id, seed_key, name, age, archetype, passion, boldness, devotion,
         command, profile, portrait_seed_key
       )
       SELECT owner_id, NULL, 'Camille', 27, archetype, 70, 50, 80, 40, profile, 'clara'
       FROM characters WHERE owner_id = $1 LIMIT 1
       RETURNING id::text`,
      [ownerId],
    )
    expect(Number(postRestoreChar.rows[0].id)).toBeGreaterThan(0)

    const postRestoreConv = await targetDb.pool.query<{ id: string }>(
      `INSERT INTO conversations (owner_id, character_id, title, scene_title, scene_setting, user_role, intensity)
       SELECT owner_id, id, 'Follow-up', 'Dawn', 'Quiet terrace.', 'Reader', 2
       FROM characters WHERE owner_id = $1 AND portrait_seed_key = 'yuki'
       RETURNING id::text`,
      [ownerId],
    )
    const followUpConvId = postRestoreConv.rows[0].id
    expect(Number(followUpConvId)).toBeGreaterThan(0)

    const postRestoreMsg = await targetDb.pool.query<{ id: string }>(
      `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
       VALUES ($1, $2, 1, 'user', 'Sequence advance check.', $3)
       RETURNING id::text`,
      [ownerId, followUpConvId, randomUUID()],
    )
    expect(Number(postRestoreMsg.rows[0].id)).toBeGreaterThan(0)

    const postRestoreMem = await targetDb.pool.query<{ id: string }>(
      `INSERT INTO conversation_memories (owner_id, conversation_id, category, content, pinned, emotional_weight, source)
       VALUES ($1, $2, 'Shared Secret', 'Prefers Darjeeling at dusk.', FALSE, 60, 'manual')
       RETURNING id::text`,
      [ownerId, followUpConvId],
    )
    expect(Number(postRestoreMem.rows[0].id)).toBeGreaterThan(0)

    // Verify real partial-overwrite failure: let portrait 1 overwrite disk bytes, fail on portrait 2,
    // and assert BOTH portrait 1 original bytes and pre-restore DB state are rolled back cleanly.
    const existingBytes = Buffer.from('EXISTING-ORIGINAL-BYTES')
    await targetStorage.put({
      key: portraitKey,
      bytes: existingBytes,
      mediaType: 'image/png',
    })
    await targetStorage.delete(portraitKey2)

    let putAttempts = 0
    const failingStorage = {
      driver: 'local' as const,
      async getStream(key: string) {
        return targetStorage.getStream(key)
      },
      async put(input: { key: string; bytes: Uint8Array; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' }) {
        putAttempts += 1
        if (input.key === portraitKey && putAttempts === 1) {
          // Physically overwrite portrait 1 on disk BEFORE the second portrait fails.
          return targetStorage.put(input)
        }
        if (input.key === portraitKey2) {
          throw new Error('Simulated storage failure during overwrite restore')
        }
        return targetStorage.put(input)
      },
      async delete(key: string) {
        return targetStorage.delete(key)
      },
    }
    await expect(
      restoreOwnerBackup({
        pool: targetDb.pool,
        archivePath: latestArchivePath,
        encryptionKey: backupKey,
        portraitStorage: failingStorage,
        allowOverwrite: true,
      }),
    ).rejects.toThrow('Simulated storage failure')

    const preservedStream = await targetStorage.getStream(portraitKey)
    const preservedReader = preservedStream.getReader()
    const preservedChunks: Uint8Array[] = []
    while (true) {
      const { done, value } = await preservedReader.read()
      if (done) break
      if (value) preservedChunks.push(value)
    }
    preservedReader.releaseLock()
    expect(Buffer.concat(preservedChunks).equals(existingBytes)).toBe(true)

    const rolledBackFollowUp = await targetDb.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM conversations WHERE id = $1`,
      [followUpConvId],
    )
    expect(rolledBackFollowUp.rows[0].count).toBe(1)
  })

  it('serves /api/backups endpoints safely (disabled default, opt-in, export, download, delete) and seeds OLLAMA_BASE_URL', async () => {
    const routeDb = await createPostgresFixture()
    const routePortraits = join(workRoot, 'route-portraits')
    const routeBackups = join(workRoot, 'route-backups')
    const backupKey = generateBackupKey()
    const savedEnv: Record<string, string | undefined> = {
      APP_URL: process.env.APP_URL,
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      HOSTED_REQUIRE_2FA: process.env.HOSTED_REQUIRE_2FA,
      BACKUP_ENCRYPTION_KEY: process.env.BACKUP_ENCRYPTION_KEY,
      BACKUP_DIR: process.env.BACKUP_DIR,
      LOCAL_PORTRAITS_DIR: process.env.LOCAL_PORTRAITS_DIR,
      STORAGE_DRIVER: process.env.STORAGE_DRIVER,
      OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
    }

    try {
      await runMigrations(routeDb.url)
      process.env.APP_URL = 'http://127.0.0.1:3000'
      process.env.DATABASE_URL = routeDb.url
      process.env.BETTER_AUTH_SECRET = 'synthetic-backup-route-secret-at-least-32-chars'
      process.env.HOSTED_REQUIRE_2FA = 'false'
      process.env.BACKUP_ENCRYPTION_KEY = backupKey
      process.env.BACKUP_DIR = routeBackups
      process.env.LOCAL_PORTRAITS_DIR = routePortraits
      process.env.STORAGE_DRIVER = 'local'
      process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11439'

      clearAuthCache()
      await closeServerPools()

      const env = readServerEnvironment(process.env)
      const email = 'backup-route@synthetic.local'
      const password = 'synthetic-backup-password-1234'
      await initializeOwner(env, {
        email,
        password,
        name: 'Synthetic Backup Owner',
        age: 26,
        twoFactorEnforced: false,
      })

      const signInRes = await getAuth(env).handler(
        new Request(`${env.appUrl}/api/auth/sign-in/email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: env.appUrl },
          body: JSON.stringify({ email, password }),
        }),
      )
      expect(signInRes.ok).toBe(true)
      const setCookie = signInRes.headers.get('set-cookie') ?? ''
      const cookieMatch = /(?:__Secure-)?better-auth\.session_token=[^;]+/.exec(setCookie)
      if (!cookieMatch) throw new Error('Expected session cookie from sign-in')
      const cookie = cookieMatch[0]

      const unauthRes = await getBackupsRoute(new Request(`${env.appUrl}/api/backups`))
      expect(unauthRes.status).toBe(401)

      const settingsRes = await getSettingsRoute(
        new Request(`${env.appUrl}/api/settings`, { headers: { cookie } }),
      )
      expect(settingsRes.status).toBe(200)
      const settingsBody = (await settingsRes.json()) as {
        settings: { ollamaBaseUrl: string }
        providerStatus: { ollamaConfigured: boolean; openrouterReady: boolean }
      }
      expect(settingsBody.settings.ollamaBaseUrl).toBe('http://127.0.0.1:11439')
      expect(settingsBody.providerStatus.ollamaConfigured).toBe(false)
      expect(settingsBody.providerStatus.openrouterReady).toBe(false)

      const initialRes = await getBackupsRoute(
        new Request(`${env.appUrl}/api/backups`, { headers: { cookie } }),
      )
      expect(initialRes.status).toBe(200)
      const initialBody = (await initialRes.json()) as {
        settings: { enabled: boolean; retentionCount: number }
        snapshots: unknown[]
        encryptionKeyConfigured: boolean
      }
      expect(initialBody.settings.enabled).toBe(false)
      expect(initialBody.snapshots).toHaveLength(0)
      expect(initialBody.encryptionKeyConfigured).toBe(true)

      const blockedPostRes = await postBackupsRoute(
        new Request(`${env.appUrl}/api/backups`, {
          method: 'POST',
          headers: { cookie, origin: env.appUrl },
        }),
      )
      expect(blockedPostRes.status).toBe(403)

      const enableRes = await patchBackupsRoute(
        new Request(`${env.appUrl}/api/backups`, {
          method: 'PATCH',
          headers: { cookie, 'content-type': 'application/json', origin: env.appUrl },
          body: JSON.stringify({ enabled: true, retentionCount: 5 }),
        }),
      )
      expect(enableRes.status).toBe(200)

      const createRes = await postBackupsRoute(
        new Request(`${env.appUrl}/api/backups`, {
          method: 'POST',
          headers: { cookie, origin: env.appUrl },
        }),
      )
      expect(createRes.status).toBe(201)
      const createBody = (await createRes.json()) as {
        snapshot: { id: string; snapshotKey: string; byteLength: number }
        snapshots: Array<{ id: string }>
      }
      expect(createBody.snapshot.id).toBeTruthy()
      expect(createBody.snapshots).toHaveLength(1)

      const downloadRes = await downloadBackupSnapshotRoute(
        new Request(`${env.appUrl}/api/backups/${createBody.snapshot.id}`, { headers: { cookie } }),
        { params: Promise.resolve({ snapshotId: createBody.snapshot.id }) },
      )
      expect(downloadRes.status).toBe(200)
      expect(downloadRes.headers.get('content-disposition')).toContain('.lhcbak')
      const downloadedBytes = Buffer.from(await downloadRes.arrayBuffer())
      expect(downloadedBytes.byteLength).toBe(createBody.snapshot.byteLength)
      const decrypted = JSON.parse(decryptBackupPayload(downloadedBytes, backupKey).toString('utf8')) as {
        providerSettings: Array<{ ollamaBaseUrl: string }>
      }
      expect(decrypted.providerSettings[0]?.ollamaBaseUrl).toBe('http://127.0.0.1:11439')

      const deleteRes = await deleteBackupSnapshotRoute(
        new Request(`${env.appUrl}/api/backups/${createBody.snapshot.id}`, {
          method: 'DELETE',
          headers: { cookie, origin: env.appUrl },
        }),
        { params: Promise.resolve({ snapshotId: createBody.snapshot.id }) },
      )
      expect(deleteRes.status).toBe(200)
      await expect(stat(join(routeBackups, createBody.snapshot.snapshotKey))).rejects.toThrow()
    } finally {
      for (const [key, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
      clearAuthCache()
      await closeServerPools()
      await routeDb.close()
    }
  }, 60_000)
})
