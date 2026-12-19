export const STORAGE_DRIVERS = ['local', 'vercel'] as const
export type StorageDriver = typeof STORAGE_DRIVERS[number]

export const PORTRAIT_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type PortraitMediaType = typeof PORTRAIT_MEDIA_TYPES[number]

export const MAX_PORTRAIT_BYTES = 3 * 1024 * 1024 // 3 MiB (matches portrait_assets.byte_length CHECK)
export const MAX_PORTRAIT_DIMENSION = 4096 // matches portrait_assets.width / height CHECK
export const MAX_OBJECT_KEY_LENGTH = 300 // matches portrait_assets.object_key CHECK

export const STORAGE_ERROR_CODES = [
  'INVALID_KEY',
  'PATH_TRAVERSAL',
  'SYMLINK_DETECTED',
  'NOT_FOUND',
  'INVALID_IMAGE',
  'IMAGE_TOO_LARGE',
  'INVALID_DIMENSIONS',
  'PROCESSOR_UNAVAILABLE',
  'IO_ERROR',
] as const

export type StorageErrorCode = typeof STORAGE_ERROR_CODES[number]

export class StorageError extends Error {
  readonly code: StorageErrorCode

  constructor(code: StorageErrorCode, message: string) {
    super(message)
    this.name = 'StorageError'
    this.code = code
  }
}

const SAFE_OBJECT_KEY_SEGMENT = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

/**
 * Validates and splits a portrait object key into safe path segments.
 * Shared across local and Vercel Blob adapters to reject traversal or malformed keys.
 */
export function parseObjectKey(key: string): string[] {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_OBJECT_KEY_LENGTH) {
    throw new StorageError('INVALID_KEY', `Object key must be between 1 and ${MAX_OBJECT_KEY_LENGTH} characters.`)
  }
  if (key.includes('\0') || key.includes('\\') || key.startsWith('/') || key.endsWith('/') || key.includes('//')) {
    throw new StorageError('PATH_TRAVERSAL', 'Object key contains forbidden path characters.')
  }
  if (/^[a-zA-Z]:/.test(key)) {
    throw new StorageError('PATH_TRAVERSAL', 'Object key must not include a drive prefix.')
  }

  const segments = key.split('/')
  for (const segment of segments) {
    if (segment === '.' || segment === '..' || segment.includes('..')) {
      throw new StorageError('PATH_TRAVERSAL', 'Object key must not contain path traversal segments.')
    }
    if (!SAFE_OBJECT_KEY_SEGMENT.test(segment)) {
      throw new StorageError('INVALID_KEY', 'Object key contains unsupported characters.')
    }
  }
  return segments
}

export interface PutPortraitObjectInput {
  key: string
  bytes: Uint8Array
  mediaType: PortraitMediaType
}

export interface StoredPortraitObject {
  key: string
  mediaType: PortraitMediaType
  byteLength: number
}

export interface PortraitStorage {
  readonly driver: StorageDriver
  put(input: PutPortraitObjectInput): Promise<StoredPortraitObject>
  getStream(key: string): Promise<ReadableStream<Uint8Array>>
  delete(key: string): Promise<void>
}

export interface InspectedImage {
  mediaType: PortraitMediaType
  width: number
  height: number
  byteLength: number
}

export interface ProcessedPortrait extends InspectedImage {
  bytes: Buffer
  metadataStripped: boolean
}

export interface ProcessPortraitOptions {
  outputFormat?: PortraitMediaType
  /**
   * Inject a custom sanitizer adapter, pass `null` to skip metadata-stripping
   * re-encode (header validation only), or omit to auto-detect `sharp`.
   */
  sanitizer?: ImageSanitizerAdapter | null
  /**
   * When true, fails closed with PROCESSOR_UNAVAILABLE if no metadata-stripping
   * sanitizer (e.g. sharp) is available.
   */
  requireMetadataStrip?: boolean
}

export interface ImageSanitizerAdapter {
  reencodeAndStripMetadata(
    bytes: Buffer,
    inspected: InspectedImage,
    options?: ProcessPortraitOptions,
  ): Promise<ProcessedPortrait>
}
