import { NextResponse } from 'next/server'
import { requireOwnerSession } from '../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../lib/config/environment.ts'
import { getServerPool } from '../../../lib/data/pool.ts'
import { SettingsRepo } from '../../../lib/data/repositories/settings-repo.ts'
import {
  DomainError,
  UpdateProviderSettingsSchema,
  parseInput,
  type ProviderSettingsRecord,
} from '../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../lib/http/errors.ts'
import { moneyToMicros } from '../../../lib/generation/send-service.ts'

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' } as const
const MAX_SETTINGS_BODY_BYTES = 65_536

async function readBoundedUtf8Body(request: Request, maxBytes: number): Promise<string> {
  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      throw new DomainError('INVALID_INPUT', 'Settings payload exceeds 64 KiB limit.')
    }
  }

  if (!request.body) {
    const text = await request.text()
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new DomainError('INVALID_INPUT', 'Settings payload exceeds 64 KiB limit.')
    }
    return text
  }

  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: false })
  let totalBytes = 0
  let decoded = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new DomainError('INVALID_INPUT', 'Settings payload exceeds 64 KiB limit.')
      }
      decoded += decoder.decode(value, { stream: true })
    }
    decoded += decoder.decode()
    return decoded
  } finally {
    reader.releaseLock()
  }
}

function buildProviderStatus(settings: ProviderSettingsRecord, openrouterApiKey?: string) {
  const openrouterKeyConfigured = Boolean(openrouterApiKey?.trim())
  const openrouterHasRemainingCap =
    moneyToMicros(settings.openrouterPrepaidCap) > moneyToMicros(settings.openrouterSpent)
  const openrouterModelConfigured = Boolean(settings.openrouterModel?.trim())
  return {
    ollamaConfigured: Boolean(settings.ollamaModel?.trim()),
    openrouterKeyConfigured,
    openrouterReady:
      openrouterKeyConfigured &&
      settings.openrouterEnabled &&
      openrouterHasRemainingCap &&
      openrouterModelConfigured,
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)

    const settings = await SettingsRepo.getSettings(pool, session.ownerId, {
      defaultOllamaBaseUrl: env.ollamaBaseUrl,
    })
    return NextResponse.json(
      { settings, providerStatus: buildProviderStatus(settings, env.openrouterApiKey) },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)

    const rawBody = await readBoundedUtf8Body(request, MAX_SETTINGS_BODY_BYTES)

    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      throw new DomainError('INVALID_INPUT', 'Request body must be valid JSON.')
    }

    const parsed = parseInput(UpdateProviderSettingsSchema, body)
    const settings = await SettingsRepo.updateSettings(pool, session.ownerId, parsed)
    return NextResponse.json(
      { settings, providerStatus: buildProviderStatus(settings, env.openrouterApiKey) },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    return toErrorResponse(error)
  }
}
