import type { ServerEnvironment } from '../config/environment.ts'
import { LocalPortraitStorage } from './local-storage.ts'
import { StorageError, type PortraitStorage } from './types.ts'
import { VercelBlobPortraitStorage } from './vercel-blob-storage.ts'

export { LocalPortraitStorage, type LocalPortraitStorageOptions } from './local-storage.ts'
export { VercelBlobPortraitStorage, type VercelBlobPortraitStorageOptions } from './vercel-blob-storage.ts'
export {
  createSharpSanitizerAdapter,
  inspectPortraitBuffer,
  processPortraitUpload,
} from './image-processor.ts'
export {
  MAX_OBJECT_KEY_LENGTH,
  MAX_PORTRAIT_BYTES,
  MAX_PORTRAIT_DIMENSION,
  PORTRAIT_MEDIA_TYPES,
  STORAGE_DRIVERS,
  STORAGE_ERROR_CODES,
  StorageError,
  parseObjectKey,
  type ImageSanitizerAdapter,
  type InspectedImage,
  type PortraitMediaType,
  type PortraitStorage,
  type ProcessPortraitOptions,
  type ProcessedPortrait,
  type PutPortraitObjectInput,
  type StorageDriver,
  type StorageErrorCode,
  type StoredPortraitObject,
} from './types.ts'

export type PortraitStorageConfig = Pick<
  ServerEnvironment,
  'storageDriver' | 'localPortraitsDir' | 'blobReadWriteToken'
>

/**
 * Instantiates the configured private portrait storage adapter.
 */
export function getPortraitStorage(env: PortraitStorageConfig): PortraitStorage {
  if (env.storageDriver === 'vercel') {
    const hasToken = Boolean(env.blobReadWriteToken || process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN)
    if (!hasToken) {
      throw new StorageError(
        'IO_ERROR',
        'Vercel Blob storage requires BLOB_READ_WRITE_TOKEN or Vercel OIDC credentials.',
      )
    }
    return new VercelBlobPortraitStorage({ token: env.blobReadWriteToken })
  }

  return new LocalPortraitStorage({ rootDir: env.localPortraitsDir })
}
