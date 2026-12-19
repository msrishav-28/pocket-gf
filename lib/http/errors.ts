import { AiProviderError, type AiErrorCode } from '../ai/types.ts'
import { ConfigurationError } from '../config/environment.ts'
import { DomainError, type ErrorCode } from '../domain/contracts.ts'
import { StorageError, type StorageErrorCode } from '../storage/types.ts'

export interface HttpErrorPayload {
  error: {
    code: string
    message: string
    fields?: readonly string[]
  }
}

const DOMAIN_STATUS: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  AUTH_REQUIRED: 401,
  TWO_FACTOR_REQUIRED: 403,
  AGE_VERIFICATION_REQUIRED: 403,
  FORBIDDEN: 403,
  SPEND_LIMIT_EXCEEDED: 403,
  NOT_FOUND: 404,
  DELETED: 404,
  CONFLICT: 409,
  IDEMPOTENCY_CONFLICT: 409,
  GENERATION_IN_PROGRESS: 409,
  UNAVAILABLE: 503,
}

const STORAGE_STATUS: Record<StorageErrorCode, number> = {
  INVALID_KEY: 400,
  PATH_TRAVERSAL: 400,
  SYMLINK_DETECTED: 400,
  INVALID_IMAGE: 400,
  IMAGE_TOO_LARGE: 400,
  INVALID_DIMENSIONS: 400,
  NOT_FOUND: 404,
  PROCESSOR_UNAVAILABLE: 503,
  IO_ERROR: 503,
}

const AI_STATUS: Record<AiErrorCode, number> = {
  REFUSAL: 400,
  INSUFFICIENT_FUNDS: 403,
  MODEL_NOT_FOUND: 404,
  RATE_LIMITED: 429,
  TIMEOUT: 502,
  MALFORMED_STREAM: 502,
  PROVIDER_UNAVAILABLE: 503,
}

function jsonError(status: number, code: string, message: string, fields?: readonly string[]): Response {
  const payload: HttpErrorPayload = {
    error: {
      code,
      message,
      ...(fields && fields.length > 0 ? { fields } : {}),
    },
  }
  return Response.json(payload, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export function toErrorResponse(error: unknown): Response {
  if (error instanceof DomainError) {
    return jsonError(DOMAIN_STATUS[error.code] ?? 500, error.code, error.message, error.fields)
  }

  if (error instanceof StorageError) {
    return jsonError(STORAGE_STATUS[error.code] ?? 500, error.code, error.message)
  }

  if (error instanceof AiProviderError) {
    return jsonError(AI_STATUS[error.code] ?? 502, error.code, error.message)
  }

  if (error instanceof ConfigurationError) {
    return jsonError(503, 'UNAVAILABLE', 'Server configuration is incomplete or invalid.')
  }

  const name = error instanceof Error ? error.name : 'UnknownError'
  console.error(`Unhandled server error (${name}).`)
  return jsonError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.')
}
