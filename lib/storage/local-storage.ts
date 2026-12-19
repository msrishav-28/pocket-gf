import { randomUUID } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import {
  MAX_PORTRAIT_BYTES,
  PORTRAIT_MEDIA_TYPES,
  StorageError,
  parseObjectKey,
  type PortraitStorage,
  type PutPortraitObjectInput,
  type StoredPortraitObject,
} from './types.ts'

const READ_CHUNK_SIZE = 64 * 1024
const NO_FOLLOW_FLAG = fsConstants.O_NOFOLLOW ?? 0

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

function isWithinRoot(canonicalRoot: string, candidate: string, allowEqual: boolean): boolean {
  const rel = path.relative(canonicalRoot, candidate)
  if (rel === '') {
    return allowEqual
  }
  return !rel.startsWith('..') && !path.isAbsolute(rel)
}

function assertWithinRoot(canonicalRoot: string, candidate: string, allowEqual: boolean): void {
  if (!isWithinRoot(canonicalRoot, candidate, allowEqual)) {
    throw new StorageError('PATH_TRAVERSAL', 'Resolved path escapes the portrait storage root.')
  }
}

async function lstatOrNull(targetPath: string): Promise<Awaited<ReturnType<typeof fs.lstat>> | null> {
  try {
    return await fs.lstat(targetPath)
  } catch (error: unknown) {
    if (isErrnoException(error) && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export interface LocalPortraitStorageOptions {
  rootDir: string
}

/**
 * Private filesystem portrait storage locked to a canonical root directory.
 */
export class LocalPortraitStorage implements PortraitStorage {
  readonly driver = 'local' as const
  private readonly configuredRoot: string

  constructor(options: LocalPortraitStorageOptions) {
    if (!options.rootDir || options.rootDir.includes('\0')) {
      throw new StorageError('INVALID_KEY', 'Portrait storage root directory is invalid.')
    }
    this.configuredRoot = path.resolve(options.rootDir)
  }

  private async ensureCanonicalRoot(): Promise<string> {
    await fs.mkdir(this.configuredRoot, { recursive: true, mode: 0o700 })
    const rootStat = await fs.lstat(this.configuredRoot)
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      throw new StorageError('SYMLINK_DETECTED', 'Portrait storage root must be a real directory.')
    }
    return fs.realpath(this.configuredRoot)
  }

  private async resolveTargetPath(
    key: string,
    mode: 'create' | 'read' | 'delete',
  ): Promise<{ canonicalRoot: string; targetPath: string; missingParent: boolean }> {
    const segments = parseObjectKey(key)
    const canonicalRoot = await this.ensureCanonicalRoot()
    const targetPath = path.resolve(canonicalRoot, ...segments)
    assertWithinRoot(canonicalRoot, targetPath, false)

    // Walk intermediate directories one segment at a time so we never traverse or create through a symlink.
    let currentDir = canonicalRoot
    for (const dirSegment of segments.slice(0, -1)) {
      currentDir = path.join(currentDir, dirSegment)
      assertWithinRoot(canonicalRoot, currentDir, false)

      let stat = await lstatOrNull(currentDir)
      if (!stat) {
        if (mode !== 'create') {
          return { canonicalRoot, targetPath, missingParent: true }
        }
        try {
          await fs.mkdir(currentDir, { mode: 0o700 })
        } catch (error: unknown) {
          if (!isErrnoException(error) || error.code !== 'EEXIST') {
            throw error
          }
        }
        stat = await lstatOrNull(currentDir)
        if (!stat) {
          throw new StorageError('IO_ERROR', 'Failed to verify created portrait directory.')
        }
      }

      if (stat.isSymbolicLink()) {
        throw new StorageError('SYMLINK_DETECTED', 'Symbolic links are forbidden in portrait storage.')
      }
      if (!stat.isDirectory()) {
        throw new StorageError('INVALID_KEY', 'Portrait parent path collides with an existing file.')
      }
    }

    const parentDir = path.dirname(targetPath)
    const realParent = await fs.realpath(parentDir)
    assertWithinRoot(canonicalRoot, realParent, true)

    return { canonicalRoot, targetPath, missingParent: false }
  }

  async put(input: PutPortraitObjectInput): Promise<StoredPortraitObject> {
    if (!PORTRAIT_MEDIA_TYPES.includes(input.mediaType)) {
      throw new StorageError('INVALID_IMAGE', `Unsupported portrait media type: ${input.mediaType}.`)
    }
    if (input.bytes.byteLength === 0) {
      throw new StorageError('INVALID_IMAGE', 'Portrait payload cannot be empty.')
    }
    if (input.bytes.byteLength > MAX_PORTRAIT_BYTES) {
      throw new StorageError('IMAGE_TOO_LARGE', `Portrait payload exceeds ${MAX_PORTRAIT_BYTES} bytes.`)
    }

    const { targetPath } = await this.resolveTargetPath(input.key, 'create')
    const existingStat = await lstatOrNull(targetPath)
    if (existingStat) {
      if (existingStat.isSymbolicLink()) {
        throw new StorageError('SYMLINK_DETECTED', 'Refusing to overwrite a symbolic link.')
      }
      if (!existingStat.isFile()) {
        throw new StorageError('INVALID_KEY', 'Target portrait path is not a regular file.')
      }
    }

    const tempPath = path.join(path.dirname(targetPath), `.tmp-${randomUUID()}`)
    const buffer = Buffer.isBuffer(input.bytes)
      ? input.bytes
      : Buffer.from(input.bytes.buffer, input.bytes.byteOffset, input.bytes.byteLength)

    let handle: fs.FileHandle | null = null
    try {
      handle = await fs.open(
        tempPath,
        fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_WRONLY | NO_FOLLOW_FLAG,
        0o600,
      )
      let written = 0
      while (written < buffer.length) {
        const result = await handle.write(buffer, written, buffer.length - written, written)
        written += result.bytesWritten
      }
      await handle.close()
      handle = null

      await fs.rename(tempPath, targetPath)
      return {
        key: input.key,
        mediaType: input.mediaType,
        byteLength: buffer.length,
      }
    } catch (error: unknown) {
      if (handle) {
        await handle.close().catch(() => {})
      }
      await fs.unlink(tempPath).catch(() => {})
      if (error instanceof StorageError) {
        throw error
      }
      throw new StorageError('IO_ERROR', error instanceof Error ? error.message : 'Failed to store portrait.')
    }
  }

  async getStream(key: string): Promise<ReadableStream<Uint8Array>> {
    const { canonicalRoot, targetPath, missingParent } = await this.resolveTargetPath(key, 'read')
    if (missingParent) {
      throw new StorageError('NOT_FOUND', 'Portrait object not found.')
    }

    const stat = await lstatOrNull(targetPath)
    if (!stat) {
      throw new StorageError('NOT_FOUND', 'Portrait object not found.')
    }
    if (stat.isSymbolicLink()) {
      throw new StorageError('SYMLINK_DETECTED', 'Symbolic links are forbidden in portrait storage.')
    }
    if (!stat.isFile()) {
      throw new StorageError('INVALID_KEY', 'Portrait object path is not a regular file.')
    }

    const realTarget = await fs.realpath(targetPath)
    assertWithinRoot(canonicalRoot, realTarget, false)

    let handle: fs.FileHandle
    try {
      handle = await fs.open(targetPath, fsConstants.O_RDONLY | NO_FOLLOW_FLAG)
    } catch (error: unknown) {
      if (isErrnoException(error) && error.code === 'ENOENT') {
        throw new StorageError('NOT_FOUND', 'Portrait object not found.')
      }
      if (isErrnoException(error) && error.code === 'ELOOP') {
        throw new StorageError('SYMLINK_DETECTED', 'Symbolic links are forbidden in portrait storage.')
      }
      throw new StorageError('IO_ERROR', 'Failed to open portrait object.')
    }

    try {
      const fdStat = await handle.stat()
      if (!fdStat.isFile()) {
        await handle.close().catch(() => {})
        throw new StorageError('INVALID_KEY', 'Portrait object path is not a regular file.')
      }
    } catch (error: unknown) {
      await handle.close().catch(() => {})
      if (error instanceof StorageError) {
        throw error
      }
      throw new StorageError('IO_ERROR', 'Failed to stat portrait object.')
    }

    let position = 0
    let closed = false
    const closeHandle = async (): Promise<void> => {
      if (!closed) {
        closed = true
        await handle.close().catch(() => {})
      }
    }

    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const chunk = Buffer.allocUnsafe(READ_CHUNK_SIZE)
          const { bytesRead } = await handle.read(chunk, 0, READ_CHUNK_SIZE, position)
          if (bytesRead === 0) {
            await closeHandle()
            controller.close()
            return
          }
          position += bytesRead
          controller.enqueue(new Uint8Array(chunk.buffer, chunk.byteOffset, bytesRead))
        } catch (error: unknown) {
          await closeHandle()
          controller.error(error)
        }
      },
      async cancel() {
        await closeHandle()
      },
    })
  }

  async delete(key: string): Promise<void> {
    const { canonicalRoot, targetPath, missingParent } = await this.resolveTargetPath(key, 'delete')
    if (missingParent) {
      return
    }

    const stat = await lstatOrNull(targetPath)
    if (!stat) {
      return
    }
    if (stat.isSymbolicLink()) {
      throw new StorageError('SYMLINK_DETECTED', 'Symbolic links are forbidden in portrait storage.')
    }
    if (!stat.isFile()) {
      throw new StorageError('INVALID_KEY', 'Refusing to delete a non-file path.')
    }

    const realTarget = await fs.realpath(targetPath)
    assertWithinRoot(canonicalRoot, realTarget, false)

    try {
      await fs.unlink(targetPath)
    } catch (error: unknown) {
      if (isErrnoException(error) && error.code === 'ENOENT') {
        return
      }
      throw new StorageError('IO_ERROR', 'Failed to delete portrait object.')
    }
  }
}
