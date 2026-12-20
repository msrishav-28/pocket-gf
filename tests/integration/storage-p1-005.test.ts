import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DELETE as deleteCharacter } from '../../app/api/characters/[characterId]/route.ts'
import { GET as listPortraits, POST as uploadPortrait } from '../../app/api/portraits/route.ts'
import { DELETE as deletePortrait, GET as getPortrait } from '../../app/api/portraits/[assetId]/route.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools } from '../../lib/data/pool.ts'
import { CharacterRepo } from '../../lib/data/repositories/character-repo.ts'
import { MAX_PORTRAIT_BYTES, StorageError } from '../../lib/storage/types.ts'
import { LocalPortraitStorage } from '../../lib/storage/local-storage.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

const REAL_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

function extractSessionCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error('Expected Set-Cookie header from Better Auth sign-in.')
  }
  const match = /(?:^|,\s*)((?:__Secure-)?better-auth\.session_token=[^;]+)/.exec(setCookieHeader)
  if (!match) {
    throw new Error('Missing better-auth.session_token in Set-Cookie header.')
  }
  return match[1]
}

describe('P1-005 private portrait storage integration', () => {
  let postgres: PostgresFixture
  let portraitsDir: string
  let savedEnv: Record<string, string | undefined>
  let sessionCookie: string
  let ownerId: string

  beforeAll(async () => {
    savedEnv = {
      APP_URL: process.env.APP_URL,
      DATABASE_URL: process.env.DATABASE_URL,
      DATABASE_DIRECT_URL: process.env.DATABASE_DIRECT_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      STORAGE_DRIVER: process.env.STORAGE_DRIVER,
      LOCAL_PORTRAITS_DIR: process.env.LOCAL_PORTRAITS_DIR,
      HOSTED_REQUIRE_2FA: process.env.HOSTED_REQUIRE_2FA,
    }

    postgres = await createPostgresFixture()
    await runMigrations(postgres.url)
    portraitsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lheure-p1-005-'))

    process.env.APP_URL = 'http://127.0.0.1:3000'
    process.env.DATABASE_URL = postgres.url
    process.env.DATABASE_DIRECT_URL = postgres.url
    process.env.BETTER_AUTH_SECRET = 'synthetic-p1-005-integration-secret-at-least-32-chars'
    process.env.STORAGE_DRIVER = 'local'
    process.env.LOCAL_PORTRAITS_DIR = portraitsDir
    process.env.HOSTED_REQUIRE_2FA = 'false'

    clearAuthCache()
    const env = readServerEnvironment(process.env)
    const email = 'owner-p1-005@salon.example'
    const password = 'synthetic-owner-passphrase-2026'

    const init = await initializeOwner(env, { email, password, age: 25 })
    ownerId = init.owner.id

    const auth = getAuth(env)
    const signInResponse = await auth.handler(
      new Request(`${env.appUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: env.appUrl,
        },
        body: JSON.stringify({ email, password }),
      }),
    )
    expect(signInResponse.status).toBe(200)
    sessionCookie = extractSessionCookie(signInResponse.headers.get('set-cookie'))
  }, 60_000)

  afterAll(async () => {
    clearAuthCache()
    await closeServerPools()
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
    if (portraitsDir) {
      await fs.rm(portraitsDir, { recursive: true, force: true })
    }
    if (postgres) {
      await postgres.close()
    }
  })

  it('rejects unauthenticated requests to portrait endpoints with 401', async () => {
    const listRes = await listPortraits(new Request('http://127.0.0.1:3000/api/portraits'))
    expect(listRes.status).toBe(401)

    const getRes = await getPortrait(new Request('http://127.0.0.1:3000/api/portraits/1'), {
      params: Promise.resolve({ assetId: '1' }),
    })
    expect(getRes.status).toBe(401)

    const deleteRes = await deletePortrait(new Request('http://127.0.0.1:3000/api/portraits/1', { method: 'DELETE' }), {
      params: Promise.resolve({ assetId: '1' }),
    })
    expect(deleteRes.status).toBe(401)

    const form = new FormData()
    form.append('file', new Blob([REAL_1X1_PNG], { type: 'image/png' }), 'portrait.png')
    const uploadRes = await uploadPortrait(
      new Request('http://127.0.0.1:3000/api/portraits', { method: 'POST', body: form }),
    )
    expect(uploadRes.status).toBe(401)
  })

  it('rejects path traversal and invalid asset IDs', async () => {
    const localStorage = new LocalPortraitStorage({ rootDir: portraitsDir })
    await expect(localStorage.getStream('../etc/passwd')).rejects.toBeInstanceOf(StorageError)
    await expect(
      localStorage.put({ key: 'owners/../../escape.png', bytes: REAL_1X1_PNG, mediaType: 'image/png' }),
    ).rejects.toBeInstanceOf(StorageError)

    const badIdRes = await getPortrait(
      new Request('http://127.0.0.1:3000/api/portraits/..%2F..%2Fsecret', {
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: '../../secret' }) },
    )
    expect(badIdRes.status).toBe(400)
  })

  it('rejects malformed, non-image, oversized, and >4096px uploads', async () => {
    const sendUpload = async (bytes: Buffer, filename: string, mime = 'image/png') => {
      const form = new FormData()
      form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), filename)
      return uploadPortrait(
        new Request('http://127.0.0.1:3000/api/portraits', {
          method: 'POST',
          headers: { cookie: sessionCookie },
          body: form,
        }),
      )
    }

    const svgRes = await sendUpload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'xss.svg', 'image/svg+xml')
    expect(svgRes.status).toBe(400)
    expect(((await svgRes.json()) as { error: { code: string } }).error.code).toBe('INVALID_IMAGE')

    const corruptJpegRes = await sendUpload(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x00]), 'broken.jpg', 'image/jpeg')
    expect(corruptJpegRes.status).toBe(400)
    expect(((await corruptJpegRes.json()) as { error: { code: string } }).error.code).toBe('INVALID_IMAGE')

    const oversizedRes = await sendUpload(Buffer.alloc(MAX_PORTRAIT_BYTES + 1, 0x41), 'too-big.png')
    expect(oversizedRes.status).toBe(400)
    expect(((await oversizedRes.json()) as { error: { code: string } }).error.code).toBe('IMAGE_TOO_LARGE')

    const hugePng = await sharp({
      create: {
        width: 4097,
        height: 16,
        channels: 3,
        background: { r: 219, g: 64, b: 79 },
      },
    })
      .png()
      .toBuffer()
    const tooWideRes = await sendUpload(hugePng, 'too-wide.png')
    expect(tooWideRes.status).toBe(400)
    expect(((await tooWideRes.json()) as { error: { code: string } }).error.code).toBe('INVALID_DIMENSIONS')

    const dbCountAfterRejections = await postgres.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM portrait_assets WHERE owner_id = $1`,
      [ownerId],
    )
    expect(dbCountAfterRejections.rows[0].count).toBe(0)
    expect(await fs.readdir(portraitsDir)).toEqual([])
  })

  it('strips EXIF metadata on upload, stores privately, serves authenticated bytes, and deletes file + row', async () => {
    const jpegWithExif = await sharp(REAL_1X1_PNG)
      .resize(24, 36)
      .jpeg({ quality: 92 })
      .withMetadata({
        exif: {
          IFD0: {
            ImageDescription: 'PRIVATE-EXIF-INTEGRATION-MARKER',
            Artist: 'HiddenOwnerTag',
          },
        },
      })
      .toBuffer()

    expect(jpegWithExif.includes(Buffer.from('PRIVATE-EXIF-INTEGRATION-MARKER'))).toBe(true)

    const form = new FormData()
    // Also pass an adversarial client filename to verify server generates safe UUID keys.
    form.append('file', new Blob([new Uint8Array(jpegWithExif)], { type: 'image/jpeg' }), '../../evil-name.jpg')

    const uploadRes = await uploadPortrait(
      new Request('http://127.0.0.1:3000/api/portraits', {
        method: 'POST',
        headers: { cookie: sessionCookie },
        body: form,
      }),
    )
    expect(uploadRes.status).toBe(201)
    const uploadJson = (await uploadRes.json()) as {
      portrait: {
        id: string
        ownerId: string
        storageDriver: string
        objectKey: string
        mediaType: string
        byteLength: number
        width: number
        height: number
      }
    }
    const asset = uploadJson.portrait
    expect(asset.ownerId).toBe(ownerId)
    expect(asset.storageDriver).toBe('local')
    expect(asset.mediaType).toBe('image/jpeg')
    expect(asset.width).toBe(24)
    expect(asset.height).toBe(36)
    expect(asset.objectKey.startsWith(`owners/${ownerId}/`)).toBe(true)
    expect(asset.objectKey).not.toContain('evil-name')

    // Stored file must exist inside portraitsDir without EXIF metadata.
    const storedPath = path.resolve(portraitsDir, asset.objectKey)
    const diskBytes = await fs.readFile(storedPath)
    expect(diskBytes.includes(Buffer.from('PRIVATE-EXIF-INTEGRATION-MARKER'))).toBe(false)
    const diskMeta = await sharp(diskBytes).metadata()
    expect(diskMeta.exif).toBeUndefined()

    // List endpoint includes the uploaded asset.
    const listRes = await listPortraits(
      new Request('http://127.0.0.1:3000/api/portraits', {
        headers: { cookie: sessionCookie },
      }),
    )
    expect(listRes.status).toBe(200)
    const listJson = (await listRes.json()) as { portraits: Array<{ id: string }> }
    expect(listJson.portraits.some((item) => item.id === asset.id)).toBe(true)

    // Authenticated GET streams exact sanitized bytes with strict private headers.
    const readRes = await getPortrait(
      new Request(`http://127.0.0.1:3000/api/portraits/${asset.id}`, {
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: asset.id }) },
    )
    expect(readRes.status).toBe(200)
    expect(readRes.headers.get('cache-control')).toBe('private, no-store')
    expect(readRes.headers.get('x-content-type-options')).toBe('nosniff')
    expect(readRes.headers.get('content-type')).toBe('image/jpeg')
    const streamedBytes = Buffer.from(await readRes.arrayBuffer())
    expect(streamedBytes.equals(diskBytes)).toBe(true)

    // Also verify the asset can be linked to a character and rejects DELETE with 409 while referenced.
    const characters = await CharacterRepo.list(postgres.pool, ownerId)
    const firstChar = characters[0]
    const updatedChar = await CharacterRepo.update(postgres.pool, ownerId, firstChar.id, {
      name: firstChar.name,
      age: firstChar.age,
      archetype: firstChar.archetype,
      traits: firstChar.traits,
      profile: firstChar.profile,
      portrait: { kind: 'private', assetId: asset.id },
      revision: firstChar.revision,
    })
    const conflictDeleteRes = await deletePortrait(
      new Request(`http://127.0.0.1:3000/api/portraits/${asset.id}`, {
        method: 'DELETE',
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: asset.id }) },
    )
    expect(conflictDeleteRes.status).toBe(409)

    // Restore seed portrait so asset can be deleted cleanly.
    await CharacterRepo.update(postgres.pool, ownerId, updatedChar.id, {
      name: updatedChar.name,
      age: updatedChar.age,
      archetype: updatedChar.archetype,
      traits: updatedChar.traits,
      profile: updatedChar.profile,
      portrait: firstChar.portrait,
      revision: updatedChar.revision,
    })

    // If storage deletion fails transiently, the DB row moves atomically to the delete outbox
    // without touching storage before commit, allowing clean retries without 404 or orphans.
    const deleteSpy = vi
      .spyOn(LocalPortraitStorage.prototype, 'delete')
      .mockRejectedValueOnce(new StorageError('IO_ERROR', 'Simulated transient storage delete failure'))
    const failedDeleteRes = await deletePortrait(
      new Request(`http://127.0.0.1:3000/api/portraits/${asset.id}`, {
        method: 'DELETE',
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: asset.id }) },
    )
    expect(failedDeleteRes.status).toBe(503)
    deleteSpy.mockRestore()
    const rowAfterFailure = await postgres.pool.query('SELECT id FROM portrait_assets WHERE id = $1', [asset.id])
    expect(rowAfterFailure.rowCount).toBe(0)
    const outboxAfterFailure = await postgres.pool.query<{ last_error: string | null }>(
      'SELECT last_error FROM portrait_delete_outbox WHERE owner_id = $1 AND asset_id = $2',
      [ownerId, asset.id],
    )
    expect(outboxAfterFailure.rowCount).toBe(1)
    expect(outboxAfterFailure.rows[0]?.last_error).toBe('IO_ERROR')
    await expect(fs.stat(storedPath)).resolves.toBeDefined()

    // Retry authenticated DELETE drains the outbox and removes the private file.
    const deleteRes = await deletePortrait(
      new Request(`http://127.0.0.1:3000/api/portraits/${asset.id}`, {
        method: 'DELETE',
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: asset.id }) },
    )
    expect(deleteRes.status).toBe(200)

    await expect(fs.stat(storedPath)).rejects.toThrow()
    const rowCheck = await postgres.pool.query('SELECT id FROM portrait_assets WHERE id = $1', [asset.id])
    expect(rowCheck.rowCount).toBe(0)
    const outboxCleared = await postgres.pool.query(
      'SELECT id FROM portrait_delete_outbox WHERE owner_id = $1 AND asset_id = $2',
      [ownerId, asset.id],
    )
    expect(outboxCleared.rowCount).toBe(0)

    const afterDeleteGet = await getPortrait(
      new Request(`http://127.0.0.1:3000/api/portraits/${asset.id}`, {
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ assetId: asset.id }) },
    )
    expect(afterDeleteGet.status).toBe(404)

    // Verify DELETE /api/characters/[characterId] uses the same outbox + post-commit storage cleanup.
    const secondForm = new FormData()
    secondForm.append('file', new Blob([new Uint8Array(REAL_1X1_PNG)], { type: 'image/png' }), 'char-portrait.png')
    const secondUpload = await uploadPortrait(
      new Request('http://127.0.0.1:3000/api/portraits', {
        method: 'POST',
        headers: { cookie: sessionCookie },
        body: secondForm,
      }),
    )
    expect(secondUpload.status).toBe(201)
    const secondAsset = ((await secondUpload.json()) as { portrait: { id: string; objectKey: string } }).portrait
    const secondStoredPath = path.resolve(portraitsDir, secondAsset.objectKey)

    const tempChar = await CharacterRepo.create(postgres.pool, ownerId, {
      name: 'Temp Outbox Muse',
      age: 25,
      archetype: firstChar.archetype,
      traits: firstChar.traits,
      profile: firstChar.profile,
      portrait: { kind: 'private', assetId: secondAsset.id },
    })

    const charDeleteSpy = vi
      .spyOn(LocalPortraitStorage.prototype, 'delete')
      .mockRejectedValueOnce(new StorageError('IO_ERROR', 'Transient storage failure after char delete'))
    const charDeleteRes = await deleteCharacter(
      new Request(`http://127.0.0.1:3000/api/characters/${tempChar.id}`, {
        method: 'DELETE',
        headers: { cookie: sessionCookie },
      }),
      { params: Promise.resolve({ characterId: tempChar.id }) },
    )
    expect(charDeleteRes.status).toBe(200)
    charDeleteSpy.mockRestore()
    await expect(fs.stat(secondStoredPath)).resolves.toBeDefined()

    // Subsequent portrait list request drains the outbox and cleans up the orphaned file.
    const drainListRes = await listPortraits(
      new Request('http://127.0.0.1:3000/api/portraits', {
        headers: { cookie: sessionCookie },
      }),
    )
    expect(drainListRes.status).toBe(200)
    await expect(fs.stat(secondStoredPath)).rejects.toThrow()
    const remainingOutbox = await postgres.pool.query(
      'SELECT id FROM portrait_delete_outbox WHERE owner_id = $1',
      [ownerId],
    )
    expect(remainingOutbox.rowCount).toBe(0)
  })
})
