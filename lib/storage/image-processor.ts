import sharp from 'sharp'
import {
  MAX_PORTRAIT_BYTES,
  MAX_PORTRAIT_DIMENSION,
  StorageError,
  type ImageSanitizerAdapter,
  type InspectedImage,
  type PortraitMediaType,
  type ProcessedPortrait,
  type ProcessPortraitOptions,
} from './types.ts'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

function toBuffer(input: Uint8Array): Buffer {
  return Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength)
}

function assertValidDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_PORTRAIT_DIMENSION ||
    height > MAX_PORTRAIT_DIMENSION
  ) {
    throw new StorageError(
      'INVALID_DIMENSIONS',
      `Portrait dimensions must be between 1x1 and ${MAX_PORTRAIT_DIMENSION}x${MAX_PORTRAIT_DIMENSION} pixels.`,
    )
  }
}

function inspectPng(buf: Buffer): InspectedImage {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new StorageError('INVALID_IMAGE', 'Malformed PNG header.')
  }
  const ihdrLength = buf.readUInt32BE(8)
  const ihdrType = buf.subarray(12, 16).toString('ascii')
  if (ihdrLength !== 13 || ihdrType !== 'IHDR') {
    throw new StorageError('INVALID_IMAGE', 'Malformed PNG IHDR chunk.')
  }
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  assertValidDimensions(width, height)
  return {
    mediaType: 'image/png',
    width,
    height,
    byteLength: buf.length,
  }
}

function inspectJpeg(buf: Buffer): InspectedImage {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    throw new StorageError('INVALID_IMAGE', 'Malformed JPEG header.')
  }

  let offset = 2
  while (offset < buf.length) {
    if (buf[offset] !== 0xff) {
      throw new StorageError('INVALID_IMAGE', 'Malformed JPEG marker stream.')
    }
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1
    }
    if (offset >= buf.length) {
      break
    }

    const marker = buf[offset]
    offset += 1

    if (marker === 0xd9 || marker === 0xda) {
      break
    }
    if (marker === 0x00 || marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue
    }

    if (offset + 2 > buf.length) {
      throw new StorageError('INVALID_IMAGE', 'Truncated JPEG segment header.')
    }
    const segmentLength = buf.readUInt16BE(offset)
    if (segmentLength < 2 || offset + segmentLength > buf.length) {
      throw new StorageError('INVALID_IMAGE', 'Invalid JPEG segment length.')
    }

    if (SOF_MARKERS.has(marker)) {
      if (segmentLength < 7) {
        throw new StorageError('INVALID_IMAGE', 'Truncated JPEG frame header.')
      }
      const height = buf.readUInt16BE(offset + 3)
      const width = buf.readUInt16BE(offset + 5)
      assertValidDimensions(width, height)
      return {
        mediaType: 'image/jpeg',
        width,
        height,
        byteLength: buf.length,
      }
    }

    offset += segmentLength
  }

  throw new StorageError('INVALID_IMAGE', 'JPEG image is missing frame dimensions.')
}

function inspectWebp(buf: Buffer): InspectedImage {
  if (buf.length < 20) {
    throw new StorageError('INVALID_IMAGE', 'Malformed WebP header.')
  }
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new StorageError('INVALID_IMAGE', 'Malformed WebP RIFF signature.')
  }

  const riffSize = buf.readUInt32LE(4)
  if (riffSize < 12 || 8 + riffSize > buf.length) {
    throw new StorageError('INVALID_IMAGE', 'Truncated WebP RIFF container.')
  }

  const chunkTag = buf.subarray(12, 16).toString('ascii')
  const chunkSize = buf.readUInt32LE(16)
  if (20 + chunkSize > buf.length) {
    throw new StorageError('INVALID_IMAGE', 'Truncated WebP chunk payload.')
  }

  if (chunkTag === 'VP8 ') {
    if (chunkSize < 10 || buf.length < 30) {
      throw new StorageError('INVALID_IMAGE', 'Truncated WebP VP8 frame.')
    }
    const isKeyframe = (buf[20] & 0x01) === 0
    if (!isKeyframe || buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      throw new StorageError('INVALID_IMAGE', 'Invalid WebP VP8 keyframe signature.')
    }
    const width = buf.readUInt16LE(26) & 0x3fff
    const height = buf.readUInt16LE(28) & 0x3fff
    assertValidDimensions(width, height)
    return {
      mediaType: 'image/webp',
      width,
      height,
      byteLength: buf.length,
    }
  }

  if (chunkTag === 'VP8L') {
    if (chunkSize < 5 || buf.length < 25 || buf[20] !== 0x2f) {
      throw new StorageError('INVALID_IMAGE', 'Invalid WebP VP8L header.')
    }
    const bits = buf.readUInt32LE(21)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >> 14) & 0x3fff) + 1
    assertValidDimensions(width, height)
    return {
      mediaType: 'image/webp',
      width,
      height,
      byteLength: buf.length,
    }
  }

  if (chunkTag === 'VP8X') {
    if (chunkSize < 10 || buf.length < 30) {
      throw new StorageError('INVALID_IMAGE', 'Invalid WebP VP8X header.')
    }
    const width = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1
    const height = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1
    assertValidDimensions(width, height)
    return {
      mediaType: 'image/webp',
      width,
      height,
      byteLength: buf.length,
    }
  }

  throw new StorageError('INVALID_IMAGE', 'Unsupported WebP bitstream format.')
}

/**
 * Validates portrait byte length, magic bytes, and pixel dimensions for JPEG, PNG, and WebP.
 */
export function inspectPortraitBuffer(input: Uint8Array): InspectedImage {
  const buf = toBuffer(input)
  if (buf.length === 0) {
    throw new StorageError('INVALID_IMAGE', 'Portrait image payload is empty.')
  }
  if (buf.length > MAX_PORTRAIT_BYTES) {
    throw new StorageError('IMAGE_TOO_LARGE', `Portrait image exceeds the ${MAX_PORTRAIT_BYTES} byte limit.`)
  }

  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return inspectPng(buf)
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return inspectJpeg(buf)
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return inspectWebp(buf)
  }

  throw new StorageError('INVALID_IMAGE', 'Portrait must be a valid JPEG, PNG, or WebP image.')
}

function toSharpFormat(mediaType: PortraitMediaType): 'jpeg' | 'png' | 'webp' {
  switch (mediaType) {
    case 'image/jpeg':
      return 'jpeg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
  }
}

/**
 * Returns the sharp-backed metadata-stripping re-encoder.
 */
export function createSharpSanitizerAdapter(): ImageSanitizerAdapter {
  return {
    async reencodeAndStripMetadata(bytes, inspected, options) {
      const targetType = options?.outputFormat ?? inspected.mediaType
      try {
        // Without .withMetadata(), sharp strips EXIF, GPS, XMP, and IPTC metadata.
        const { data, info } = await sharp(bytes, {
          failOn: 'error',
          limitInputPixels: MAX_PORTRAIT_DIMENSION * MAX_PORTRAIT_DIMENSION,
        })
          .rotate()
          .toFormat(toSharpFormat(targetType))
          .toBuffer({ resolveWithObject: true })

        const rechecked = inspectPortraitBuffer(data)
        const width = info.width ?? rechecked.width
        const height = info.height ?? rechecked.height
        assertValidDimensions(width, height)

        return {
          bytes: data,
          mediaType: targetType,
          width,
          height,
          byteLength: data.length,
          metadataStripped: true,
        }
      } catch (error: unknown) {
        if (error instanceof StorageError) {
          throw error
        }
        throw new StorageError(
          'INVALID_IMAGE',
          error instanceof Error ? `Portrait image failed decoding: ${error.message}` : 'Portrait image failed decoding.',
        )
      }
    },
  }
}

/**
 * Validates an uploaded portrait buffer and optionally re-encodes it to strip metadata.
 */
export async function processPortraitUpload(
  input: Uint8Array,
  options?: ProcessPortraitOptions,
): Promise<ProcessedPortrait> {
  const buf = toBuffer(input)
  const inspected = inspectPortraitBuffer(buf)
  const sanitizer = options?.sanitizer === undefined
    ? createSharpSanitizerAdapter()
    : options.sanitizer

  if (sanitizer) {
    const processed = await sanitizer.reencodeAndStripMetadata(buf, inspected, options)
    // Re-verify adapter output so downstream DB/storage invariants always hold.
    const verified = inspectPortraitBuffer(processed.bytes)
    return {
      bytes: processed.bytes,
      mediaType: verified.mediaType,
      width: verified.width,
      height: verified.height,
      byteLength: verified.byteLength,
      metadataStripped: processed.metadataStripped,
    }
  }

  if (options?.requireMetadataStrip) {
    throw new StorageError(
      'PROCESSOR_UNAVAILABLE',
      'Image metadata-stripping processor (sharp) is not installed.',
    )
  }

  return {
    bytes: Buffer.from(buf),
    mediaType: inspected.mediaType,
    width: inspected.width,
    height: inspected.height,
    byteLength: inspected.byteLength,
    metadataStripped: false,
  }
}
