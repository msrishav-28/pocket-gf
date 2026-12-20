import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import sharp from 'sharp'
import { LocalPortraitStorage } from '../../lib/storage/local-storage.ts'
import {
  createSharpSanitizerAdapter,
  inspectPortraitBuffer,
  processPortraitUpload,
} from '../../lib/storage/image-processor.ts'
import { getPortraitStorage } from '../../lib/storage/index.ts'
import { MAX_PORTRAIT_BYTES, StorageError } from '../../lib/storage/types.ts'

// Real 1x1 transparent PNG so optional sharp re-encode paths can also be exercised end-to-end.
const REAL_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

function createValidPng(width: number, height: number, extraBytes = 0): Buffer {
  const ihdr = Buffer.alloc(33 + extraBytes)
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(ihdr, 0)
  // IHDR length = 13
  ihdr.writeUInt32BE(13, 8)
  ihdr.write('IHDR', 12, 'ascii')
  ihdr.writeUInt32BE(width, 16)
  ihdr.writeUInt32BE(height, 20)
  ihdr[24] = 8 // bit depth
  ihdr[25] = 6 // RGBA
  return ihdr
}

function createValidJpeg(width: number, height: number, marker = 0xc0): Buffer {
  // SOI + APP0 (4-byte payload) + SOF + EOI
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46])
  const sof = Buffer.alloc(11)
  sof[0] = 0xff
  sof[1] = marker
  sof.writeUInt16BE(9, 2) // segment length
  sof[4] = 8 // precision
  sof.writeUInt16BE(height, 5)
  sof.writeUInt16BE(width, 7)
  sof[9] = 3 // components
  sof[10] = 1
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    app0,
    sof,
    Buffer.from([0xff, 0xd9]),
  ])
}

function createValidWebpVp8(width: number, height: number): Buffer {
  // RIFF (12) + 'VP8 ' (8) + 10 bytes VP8 header = 30 bytes
  const buf = Buffer.alloc(30)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(22, 4) // 4 ('WEBP') + 8 + 10
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8 ', 12, 'ascii')
  buf.writeUInt32LE(10, 16)
  buf[20] = 0x00 // keyframe bit = 0
  buf[23] = 0x9d
  buf[24] = 0x01
  buf[25] = 0x2a
  buf.writeUInt16LE(width & 0x3fff, 26)
  buf.writeUInt16LE(height & 0x3fff, 28)
  return buf
}

function createValidWebpVp8L(width: number, height: number): Buffer {
  // RIFF (12) + 'VP8L' (8) + 5 bytes header = 25 bytes
  const buf = Buffer.alloc(25)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(17, 4)
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8L', 12, 'ascii')
  buf.writeUInt32LE(5, 16)
  buf[20] = 0x2f // VP8L signature
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14)
  buf.writeUInt32LE(packed >>> 0, 21)
  return buf
}

function createValidWebpVp8X(width: number, height: number): Buffer {
  // RIFF (12) + 'VP8X' (8) + 10 bytes payload = 30 bytes
  const buf = Buffer.alloc(30)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(22, 4)
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8X', 12, 'ascii')
  buf.writeUInt32LE(10, 16)
  const w = width - 1
  const h = height - 1
  buf[24] = w & 0xff
  buf[25] = (w >> 8) & 0xff
  buf[26] = (w >> 16) & 0xff
  buf[27] = h & 0xff
  buf[28] = (h >> 8) & 0xff
  buf[29] = (h >> 16) & 0xff
  return buf
}

async function readStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const arrayBuffer = await new Response(stream).arrayBuffer()
  return Buffer.from(arrayBuffer)
}

async function expectStorageError(promise: Promise<unknown>, expectedCodes: string[]): Promise<void> {
  try {
    await promise
    expect.fail(`Expected StorageError (${expectedCodes.join(' | ')}) but succeeded`)
  } catch (error) {
    expect(error).toBeInstanceOf(StorageError)
    expect(expectedCodes).toContain((error as StorageError).code)
  }
}

describe('LocalPortraitStorage', () => {
  let tempRoot: string
  let outsideDir: string
  let storage: LocalPortraitStorage

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lheure-portraits-'))
    outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lheure-outside-'))
    storage = new LocalPortraitStorage({ rootDir: tempRoot })
  })

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true })
    await fs.rm(outsideDir, { recursive: true, force: true })
  })

  it('supports put, getStream, and delete lifecycle in a private root directory', async () => {
    const payload = createValidPng(640, 960)
    const putResult = await storage.put({
      key: 'owners/1/clara-portrait.png',
      bytes: payload,
      mediaType: 'image/png',
    })

    expect(putResult).toEqual({
      key: 'owners/1/clara-portrait.png',
      mediaType: 'image/png',
      byteLength: payload.byteLength,
    })

    const stream = await storage.getStream('owners/1/clara-portrait.png')
    const readBack = await readStreamBytes(stream)
    expect(readBack.equals(payload)).toBe(true)

    await storage.delete('owners/1/clara-portrait.png')
    await expectStorageError(storage.getStream('owners/1/clara-portrait.png'), ['NOT_FOUND'])

    // Deleting an already absent valid key stays idempotent
    await expect(storage.delete('owners/1/clara-portrait.png')).resolves.toBeUndefined()
  })

  it.each([
    '',
    ' ',
    '../escape.png',
    'owners/../../escape.png',
    'owners/./clara.png',
    '/absolute/path.png',
    '\\windows\\path.png',
    'owners\\escape.png',
    'C:/drive-letter.png',
    'owners//double-slash.png',
    'owners/trailing/',
    '.hidden.png',
    'owners/.hidden.png',
    'owners/bad..name.png',
    'owners/%2e%2e/encoded.png',
    'owners/null\x00byte.png',
    'owners/query.png?token=1',
    'owners/space name.png',
    `owners/${'a'.repeat(300)}.png`,
  ])('rejects unsafe or invalid object key: %j', async (badKey) => {
    const payload = createValidPng(64, 64)
    await expectStorageError(
      storage.put({ key: badKey, bytes: payload, mediaType: 'image/png' }),
      ['INVALID_KEY', 'PATH_TRAVERSAL'],
    )
    await expectStorageError(storage.getStream(badKey), ['INVALID_KEY', 'PATH_TRAVERSAL'])
    await expectStorageError(storage.delete(badKey), ['INVALID_KEY', 'PATH_TRAVERSAL'])
  })

  it('closes file handle cleanly under repeated early stream cancellations', async () => {
    const payload = createValidPng(64, 64, 128 * 1024)
    await storage.put({
      key: 'owners/1/cancel-test.png',
      bytes: payload,
      mediaType: 'image/png',
    })

    for (let i = 0; i < 20; i += 1) {
      const stream = await storage.getStream('owners/1/cancel-test.png')
      const reader = stream.getReader()
      const firstChunk = await reader.read()
      expect(firstChunk.done).toBe(false)
      await reader.cancel(`abort-early-${i}`)
      await expect(reader.closed).resolves.toBeUndefined()
    }

    const activeResources = (
      process as unknown as { getActiveResourcesInfo?: () => string[] }
    ).getActiveResourcesInfo?.()
    if (activeResources) {
      expect(activeResources.filter((r) => r === 'FSReqCallback' || r === 'FileHandle')).toHaveLength(0)
    }

    await expect(storage.delete('owners/1/cancel-test.png')).resolves.toBeUndefined()
  })

  it('rejects empty or oversized payloads in put', async () => {
    await expectStorageError(
      storage.put({ key: 'owners/1/empty.png', bytes: Buffer.alloc(0), mediaType: 'image/png' }),
      ['INVALID_IMAGE'],
    )
    await expectStorageError(
      storage.put({
        key: 'owners/1/oversized.png',
        bytes: Buffer.alloc(MAX_PORTRAIT_BYTES + 1),
        mediaType: 'image/png',
      }),
      ['IMAGE_TOO_LARGE'],
    )
  })

  it('rejects symlinked directories and symlinked files inside root directory', async () => {
    const secretFile = path.join(outsideDir, 'secret.txt')
    await fs.writeFile(secretFile, 'do-not-expose')

    const linkedDir = path.join(tempRoot, 'linked-dir')
    const linkedFile = path.join(tempRoot, 'linked-file.png')

    let dirLinked = false
    try {
      await fs.symlink(outsideDir, linkedDir, 'dir')
      dirLinked = true
    } catch {
      if (process.platform === 'win32') {
        try {
          await fs.symlink(outsideDir, linkedDir, 'junction')
          dirLinked = true
        } catch {
          dirLinked = false
        }
      }
    }

    let fileLinked = false
    try {
      await fs.symlink(secretFile, linkedFile, 'file')
      fileLinked = true
    } catch {
      fileLinked = false
    }

    const payload = createValidPng(64, 64)
    if (dirLinked) {
      await expectStorageError(
        storage.put({ key: 'linked-dir/escape.png', bytes: payload, mediaType: 'image/png' }),
        ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'],
      )
      await expectStorageError(storage.getStream('linked-dir/secret.txt'), ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'])
      await expectStorageError(storage.delete('linked-dir/secret.txt'), ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'])
    }

    if (fileLinked) {
      await expectStorageError(storage.getStream('linked-file.png'), ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'])
      await expectStorageError(storage.delete('linked-file.png'), ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'])
      await expectStorageError(
        storage.put({ key: 'linked-file.png', bytes: payload, mediaType: 'image/png' }),
        ['SYMLINK_DETECTED', 'PATH_TRAVERSAL'],
      )
    }

    if (process.platform !== 'win32') {
      expect(dirLinked).toBe(true)
      expect(fileLinked).toBe(true)
    } else {
      expect(dirLinked || fileLinked).toBe(true)
    }

    // Outside file must remain untouched
    expect(await fs.readFile(secretFile, 'utf8')).toBe('do-not-expose')
  })
})

describe('Portrait image inspection and processing', () => {
  it('accepts valid PNG, JPEG, and WebP (VP8, VP8L, VP8X) headers up to 4096px and 3 MiB', () => {
    const png = inspectPortraitBuffer(createValidPng(1200, 1800))
    expect(png).toEqual({
      mediaType: 'image/png',
      width: 1200,
      height: 1800,
      byteLength: 33,
    })

    const jpeg = inspectPortraitBuffer(createValidJpeg(4096, 4096, 0xc2))
    expect(jpeg.mediaType).toBe('image/jpeg')
    expect(jpeg.width).toBe(4096)
    expect(jpeg.height).toBe(4096)

    const vp8 = inspectPortraitBuffer(createValidWebpVp8(800, 1200))
    expect(vp8).toEqual({
      mediaType: 'image/webp',
      width: 800,
      height: 1200,
      byteLength: 30,
    })

    const vp8l = inspectPortraitBuffer(createValidWebpVp8L(1024, 1536))
    expect(vp8l).toEqual({
      mediaType: 'image/webp',
      width: 1024,
      height: 1536,
      byteLength: 25,
    })

    const vp8x = inspectPortraitBuffer(createValidWebpVp8X(2048, 3072))
    expect(vp8x).toEqual({
      mediaType: 'image/webp',
      width: 2048,
      height: 3072,
      byteLength: 30,
    })

    const exactCapPng = createValidPng(512, 512, MAX_PORTRAIT_BYTES - 33)
    expect(exactCapPng.byteLength).toBe(MAX_PORTRAIT_BYTES)
    expect(inspectPortraitBuffer(exactCapPng).byteLength).toBe(MAX_PORTRAIT_BYTES)
  })

  it('rejects empty and >3 MiB buffers', () => {
    expect(() => inspectPortraitBuffer(Buffer.alloc(0))).toThrowError(StorageError)
    try {
      inspectPortraitBuffer(Buffer.alloc(0))
    } catch (error) {
      expect((error as StorageError).code).toBe('INVALID_IMAGE')
    }

    const oversized = createValidPng(512, 512, MAX_PORTRAIT_BYTES - 33 + 1)
    expect(oversized.byteLength).toBe(MAX_PORTRAIT_BYTES + 1)
    try {
      inspectPortraitBuffer(oversized)
      expect.fail('Expected IMAGE_TOO_LARGE')
    } catch (error) {
      expect(error).toBeInstanceOf(StorageError)
      expect((error as StorageError).code).toBe('IMAGE_TOO_LARGE')
    }
  })

  it('rejects non-image payloads and malformed headers', () => {
    const samples: Buffer[] = [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00'),
      Buffer.from('BM\x00\x00\x00\x00'),
      Buffer.from('<html><body>not an image</body></html>'),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), // truncated PNG
      Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02]), // JPEG SOS without SOF
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x20, 0x4a]), // truncated JPEG segment
      Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 \x04\x00\x00\x00\x00\x00\x00\x00'), // malformed WebP
    ]

    for (const sample of samples) {
      expect(() => inspectPortraitBuffer(sample)).toThrowError(StorageError)
    }
  })

  it('rejects 0px and >4096px dimensions across PNG, JPEG, and WebP', () => {
    const invalidDimensionBuffers = [
      createValidPng(0, 500),
      createValidPng(500, 0),
      createValidPng(4097, 500),
      createValidPng(500, 4097),
      createValidJpeg(0, 500),
      createValidJpeg(4097, 500),
      createValidJpeg(500, 4097),
      createValidWebpVp8(0, 500),
      createValidWebpVp8(4097, 500),
      createValidWebpVp8L(4097, 500),
      createValidWebpVp8X(4097, 500),
    ]

    for (const buf of invalidDimensionBuffers) {
      try {
        inspectPortraitBuffer(buf)
        expect.fail('Expected INVALID_DIMENSIONS')
      } catch (error) {
        expect(error).toBeInstanceOf(StorageError)
        expect((error as StorageError).code).toBe('INVALID_DIMENSIONS')
      }
    }
  })

  it('supports optional metadata-stripping sanitizer adapter and fails closed when required without sharp', async () => {
    const input = createValidJpeg(800, 1200)
    const cleanWebp = createValidWebpVp8(800, 1200)

    const processedWithAdapter = await processPortraitUpload(input, {
      outputFormat: 'image/webp',
      sanitizer: {
        async reencodeAndStripMetadata(_bytes, inspected) {
          expect(inspected.mediaType).toBe('image/jpeg')
          return {
            bytes: cleanWebp,
            mediaType: 'image/webp',
            width: 800,
            height: 1200,
            byteLength: cleanWebp.byteLength,
            metadataStripped: true,
          }
        },
      },
    })

    expect(processedWithAdapter.metadataStripped).toBe(true)
    expect(processedWithAdapter.mediaType).toBe('image/webp')
    expect(processedWithAdapter.bytes.equals(cleanWebp)).toBe(true)

    const headerOnly = await processPortraitUpload(input, { sanitizer: null })
    expect(headerOnly.mediaType).toBe('image/jpeg')
    expect(headerOnly.width).toBe(800)
    expect(headerOnly.height).toBe(1200)
    expect(headerOnly.metadataStripped).toBe(false)

    await expectStorageError(
      processPortraitUpload(input, { sanitizer: null, requireMetadataStrip: true }),
      ['PROCESSOR_UNAVAILABLE'],
    )

    const sharpAdapter = createSharpSanitizerAdapter()
    if (sharpAdapter) {
      const reencoded = await processPortraitUpload(REAL_1X1_PNG, {
        outputFormat: 'image/webp',
        sanitizer: sharpAdapter,
      })
      expect(reencoded.metadataStripped).toBe(true)
      expect(reencoded.mediaType).toBe('image/webp')
      expect(reencoded.width).toBe(1)
      expect(reencoded.height).toBe(1)

      // Header-only synthetic JPEG lacks scan entropy, so sharp must reject it with StorageError('INVALID_IMAGE').
      await expectStorageError(
        processPortraitUpload(input, { sanitizer: sharpAdapter }),
        ['INVALID_IMAGE'],
      )
    }
  })

  it('strips EXIF metadata via sharp re-encode and resolves storage driver via factory', async () => {
    const withExif = await sharp(REAL_1X1_PNG)
      .resize(16, 24)
      .jpeg({ quality: 90 })
      .withMetadata({
        exif: {
          IFD0: {
            ImageDescription: 'PRIVATE-EXIF-MARKER',
            Software: 'SecretCamera',
          },
        },
      })
      .toBuffer()

    expect(withExif.includes(Buffer.from('PRIVATE-EXIF-MARKER'))).toBe(true)

    const sanitized = await processPortraitUpload(withExif)
    expect(sanitized.metadataStripped).toBe(true)
    expect(sanitized.mediaType).toBe('image/jpeg')
    expect(sanitized.width).toBe(16)
    expect(sanitized.height).toBe(24)
    expect(sanitized.bytes.includes(Buffer.from('PRIVATE-EXIF-MARKER'))).toBe(false)
    const meta = await sharp(sanitized.bytes).metadata()
    expect(meta.exif).toBeUndefined()

    const local = getPortraitStorage({
      storageDriver: 'local',
      localPortraitsDir: '.data/portraits',
      blobReadWriteToken: undefined,
    })
    expect(local.driver).toBe('local')

    const vercel = getPortraitStorage({
      storageDriver: 'vercel',
      localPortraitsDir: '.data/portraits',
      blobReadWriteToken: 'vercel_blob_rw_synthetic_token',
    })
    expect(vercel.driver).toBe('vercel')
  })
})
