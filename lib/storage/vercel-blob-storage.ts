import { BlobNotFoundError, del, get, put } from '@vercel/blob'
import {
  MAX_PORTRAIT_BYTES,
  PORTRAIT_MEDIA_TYPES,
  StorageError,
  parseObjectKey,
  type PortraitStorage,
  type PutPortraitObjectInput,
  type StoredPortraitObject,
} from './types.ts'

export interface VercelBlobPortraitStorageOptions {
  token?: string
}

/**
 * Private Vercel Blob portrait storage enforcing `access: 'private'` on all objects.
 */
export class VercelBlobPortraitStorage implements PortraitStorage {
  readonly driver = 'vercel' as const
  private readonly token?: string

  constructor(options: VercelBlobPortraitStorageOptions = {}) {
    this.token = options.token
  }

  async put(input: PutPortraitObjectInput): Promise<StoredPortraitObject> {
    parseObjectKey(input.key)
    if (!PORTRAIT_MEDIA_TYPES.includes(input.mediaType)) {
      throw new StorageError('INVALID_IMAGE', `Unsupported portrait media type: ${input.mediaType}.`)
    }
    if (input.bytes.byteLength === 0) {
      throw new StorageError('INVALID_IMAGE', 'Portrait payload cannot be empty.')
    }
    if (input.bytes.byteLength > MAX_PORTRAIT_BYTES) {
      throw new StorageError('IMAGE_TOO_LARGE', `Portrait payload exceeds ${MAX_PORTRAIT_BYTES} bytes.`)
    }

    const body = Buffer.isBuffer(input.bytes)
      ? input.bytes
      : Buffer.from(input.bytes.buffer, input.bytes.byteOffset, input.bytes.byteLength)

    try {
      await put(input.key, body, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: input.mediaType,
        token: this.token,
      })
      return {
        key: input.key,
        mediaType: input.mediaType,
        byteLength: body.byteLength,
      }
    } catch (error: unknown) {
      if (error instanceof StorageError) {
        throw error
      }
      throw new StorageError('IO_ERROR', 'Failed to store private portrait in Vercel Blob.')
    }
  }

  async getStream(key: string): Promise<ReadableStream<Uint8Array>> {
    parseObjectKey(key)
    try {
      const result = await get(key, {
        access: 'private',
        useCache: false,
        token: this.token,
      })
      if (!result || result.statusCode !== 200 || !result.stream) {
        throw new StorageError('NOT_FOUND', 'Portrait object not found.')
      }
      return result.stream
    } catch (error: unknown) {
      if (error instanceof StorageError) {
        throw error
      }
      if (error instanceof BlobNotFoundError) {
        throw new StorageError('NOT_FOUND', 'Portrait object not found.')
      }
      throw new StorageError('IO_ERROR', 'Failed to read private portrait from Vercel Blob.')
    }
  }

  async delete(key: string): Promise<void> {
    parseObjectKey(key)
    try {
      await del(key, { token: this.token })
    } catch (error: unknown) {
      if (error instanceof BlobNotFoundError) {
        return
      }
      throw new StorageError('IO_ERROR', 'Failed to delete private portrait from Vercel Blob.')
    }
  }
}
