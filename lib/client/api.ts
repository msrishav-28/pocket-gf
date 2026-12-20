import type {
  CharacterDraft,
  CharacterRecord,
  ConversationRecord,
  GenerationAttemptRecord,
  MemoryDraft,
  MemoryRecord,
  MemorySuggestionRecord,
  MemorySuggestionStatus,
  MessageRecord,
  Page,
  PortraitAssetRecord,
  ProviderKind,
  ProviderSettingsRecord,
  Scene,
} from '@/lib/domain/contracts'

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: readonly string[]
  readonly currentRevision?: number

  constructor(options: {
    status: number
    code: string
    message: string
    fields?: readonly string[]
    currentRevision?: number
  }) {
    super(options.message)
    this.name = 'ApiClientError'
    this.status = options.status
    this.code = options.code
    this.fields = Object.freeze([...(options.fields ?? [])])
    this.currentRevision = options.currentRevision
  }
}

export interface SetupStatusResponse {
  initialized: boolean
  hostedRequire2fa: boolean
  twoFactorEnabled: boolean
  ageDeclared21Plus: boolean
  authenticated: boolean
  twoFactorPending: boolean
}

export interface HealthResponse {
  ok: boolean
  status: 'ready' | 'degraded'
  checks: {
    config: 'valid' | 'invalid' | 'unavailable'
    db: 'ready' | 'unavailable' | 'unknown'
    migrationsApplied?: number
    storage: 'configured' | 'unconfigured' | 'unknown'
    provider: 'configured' | 'unconfigured' | 'unknown'
    redis: 'disabled' | 'ready' | 'degraded' | 'unknown'
  }
}

export interface ProviderStatusSummary {
  ollamaConfigured: boolean
  openrouterKeyConfigured: boolean
  openrouterReady: boolean
}

export interface SettingsResponse {
  settings: ProviderSettingsRecord
  providerStatus: ProviderStatusSummary
}

export interface UpdateProviderSettingsInput {
  activeProvider: ProviderKind
  ollamaBaseUrl: string
  ollamaModel: string | null
  openrouterModel: string | null
  openrouterProvider?: string | null
  openrouterEnabled: boolean
  openrouterPrepaidCap: string
  revision: number
}

export interface UpdateCharacterInput extends CharacterDraft {
  revision: number
}

export interface CreateConversationInput {
  characterId: string
  title: string
  scene: Scene
  starterMemories?: MemoryDraft[]
}

export interface UpdateConversationInput {
  title: string
  scene: Scene
  revision: number
}

export interface ConversationDetailResponse {
  conversation: ConversationRecord
  latestAttempt: GenerationAttemptRecord | null
}

export interface SendMessageResponse {
  userMessage: MessageRecord
  attempt: GenerationAttemptRecord
  deduplicated: boolean
}

export interface GenerationStatusResponse {
  attempt: GenerationAttemptRecord
  assistantMessage: MessageRecord | null
}

export interface StarterStoryPreview {
  label: string
  characterName: string | null
  seedKey: string | null
  memories: MemoryDraft[]
}

export interface MemoriesListResponse {
  conversationId: string
  conversationTitle: string
  memories: MemoryRecord[]
  starterStoryPreview: StarterStoryPreview
}

export interface UpdateMemoryInput extends MemoryDraft {
  revision: number
}

export interface PinMemoryInput {
  pinned: boolean
  revision: number
}

export interface AuthSessionUser {
  id: string
  email: string
  name: string
  twoFactorEnabled?: boolean | null
}

export interface AuthSessionRecord {
  id: string
  token: string
  userId: string
  expiresAt: string
  createdAt: string
  updatedAt: string
  ipAddress?: string | null
  userAgent?: string | null
}

export interface AuthSessionResponse {
  session: AuthSessionRecord
  user: AuthSessionUser
}

export interface SignInEmailResponse {
  redirect?: boolean
  token?: string
  url?: string
  user?: AuthSessionUser
  twoFactorRedirect?: boolean
  twoFactorMethods?: string[]
}

export interface EnableTwoFactorResponse {
  method?: 'totp' | 'otp'
  totpURI?: string
  backupCodes?: string[]
}

export interface StreamGenerationSnapshotEvent {
  attempt: GenerationAttemptRecord
  offset: number
}

export interface StreamGenerationDeltaEvent {
  attemptId: string
  delta: string
  offset: number
  status: GenerationAttemptRecord['status']
}

export interface StreamGenerationCompletedEvent {
  attempt: GenerationAttemptRecord
  assistantMessage: MessageRecord | null
}

export interface StreamGenerationFailedEvent {
  attempt?: GenerationAttemptRecord
  errorCode?: string
  errorMessage?: string
}

export interface StreamGenerationOptions {
  conversationId: string
  attemptId: string
  signal?: AbortSignal
  onSnapshot?: (event: StreamGenerationSnapshotEvent) => void
  onDelta?: (event: StreamGenerationDeltaEvent) => void
  onCompleted?: (event: StreamGenerationCompletedEvent) => void
  onFailed?: (event: StreamGenerationFailedEvent) => void
}

interface RawErrorShape {
  error?: {
    code?: unknown
    message?: unknown
    fields?: unknown
    currentRevision?: unknown
  }
  code?: unknown
  message?: unknown
  fields?: unknown
  currentRevision?: unknown
}

function parseErrorPayload(status: number, body: unknown, fallbackMessage: string): ApiClientError {
  if (typeof body === 'object' && body !== null) {
    const raw = body as RawErrorShape
    const source = raw.error && typeof raw.error === 'object' ? raw.error : raw
    const code = typeof source.code === 'string' && source.code.trim().length > 0 ? source.code : `HTTP_${status}`
    const message =
      typeof source.message === 'string' && source.message.trim().length > 0 ? source.message : fallbackMessage
    const fields = Array.isArray(source.fields)
      ? source.fields.filter((item): item is string => typeof item === 'string')
      : []
    const currentRevision =
      typeof source.currentRevision === 'number' && Number.isInteger(source.currentRevision)
        ? source.currentRevision
        : undefined
    return new ApiClientError({ status, code, message, fields, currentRevision })
  }

  return new ApiClientError({
    status,
    code: `HTTP_${status}`,
    message: fallbackMessage,
  })
}

async function readErrorFromResponse(response: Response): Promise<ApiClientError> {
  const fallbackMessage = response.statusText || `Request failed with status ${response.status}.`
  const contentType = response.headers.get('content-type') ?? ''

  if (contentType.includes('application/json')) {
    let parsed: unknown
    try {
      parsed = await response.json()
    } catch {
      return new ApiClientError({
        status: response.status,
        code: `HTTP_${response.status}`,
        message: fallbackMessage,
      })
    }
    return parseErrorPayload(response.status, parsed, fallbackMessage)
  }

  const text = await response.text().catch(() => '')
  return new ApiClientError({
    status: response.status,
    code: `HTTP_${response.status}`,
    message: text.trim() || fallbackMessage,
  })
}

async function requestJson<T>(
  input: string,
  init: RequestInit = {},
  options: { allowStatuses?: readonly number[] } = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  })

  const allowed = options.allowStatuses?.includes(response.status) ?? false
  if (!response.ok && !allowed) {
    throw await readErrorFromResponse(response)
  }

  const text = await response.text()
  if (!text.trim()) {
    return {} as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiClientError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: 'Server returned malformed JSON.',
    })
  }
}

function buildPaginationQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).length > 0) {
      search.set(key, String(value))
    }
  }
  const encoded = search.toString()
  return encoded ? `?${encoded}` : ''
}

export interface BackupSettingsSummary {
  ownerId: string
  enabled: boolean
  retentionCount: number
  createdAt: string
  updatedAt: string
}

export interface BackupSnapshotSummary {
  id: string
  ownerId: string
  snapshotKey: string
  byteLength: number
  sha256: string
  recordCounts: Record<string, number>
  createdAt: string
}

export interface BackupsStatusResponse {
  settings: BackupSettingsSummary
  snapshots: BackupSnapshotSummary[]
  encryptionKeyConfigured: boolean
  storageDriver: 'local' | 'vercel'
}

export function getPortraitAssetUrl(assetId: string): string {
  return `/api/portraits/${encodeURIComponent(assetId)}`
}

export function getBackupDownloadUrl(snapshotId: string): string {
  return `/api/backups/${encodeURIComponent(snapshotId)}`
}

export const api = {
  getSetupStatus(signal?: AbortSignal): Promise<SetupStatusResponse> {
    return requestJson<SetupStatusResponse>('/api/setup/status', { method: 'GET', signal })
  },

  getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health', { method: 'GET', signal }, { allowStatuses: [503] })
  },

  getBackups(signal?: AbortSignal): Promise<BackupsStatusResponse> {
    return requestJson<BackupsStatusResponse>('/api/backups', { method: 'GET', signal })
  },

  updateBackupSettings(
    input: { enabled: boolean; retentionCount: number },
    signal?: AbortSignal,
  ): Promise<Omit<BackupsStatusResponse, 'snapshots'>> {
    return requestJson<Omit<BackupsStatusResponse, 'snapshots'>>('/api/backups', {
      method: 'PATCH',
      body: JSON.stringify(input),
      signal,
    })
  },

  createBackupSnapshot(signal?: AbortSignal): Promise<{
    snapshot: BackupSnapshotSummary
    prunedCount: number
    snapshots: BackupSnapshotSummary[]
  }> {
    return requestJson<{
      snapshot: BackupSnapshotSummary
      prunedCount: number
      snapshots: BackupSnapshotSummary[]
    }>('/api/backups', {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    })
  },

  deleteBackupSnapshot(snapshotId: string, signal?: AbortSignal): Promise<{ deletedId: string }> {
    return requestJson<{ deletedId: string }>(`/api/backups/${encodeURIComponent(snapshotId)}`, {
      method: 'DELETE',
      signal,
    })
  },

  getSettings(signal?: AbortSignal): Promise<SettingsResponse> {
    return requestJson<SettingsResponse>('/api/settings', { method: 'GET', signal })
  },

  updateSettings(input: UpdateProviderSettingsInput, signal?: AbortSignal): Promise<SettingsResponse> {
    return requestJson<SettingsResponse>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
      signal,
    })
  },

  listCharacters(signal?: AbortSignal): Promise<{ characters: CharacterRecord[] }> {
    return requestJson<{ characters: CharacterRecord[] }>('/api/characters', { method: 'GET', signal })
  },

  createCharacter(draft: CharacterDraft, signal?: AbortSignal): Promise<{ character: CharacterRecord }> {
    return requestJson<{ character: CharacterRecord }>('/api/characters', {
      method: 'POST',
      body: JSON.stringify(draft),
      signal,
    })
  },

  getCharacter(characterId: string, signal?: AbortSignal): Promise<{ character: CharacterRecord }> {
    return requestJson<{ character: CharacterRecord }>(`/api/characters/${encodeURIComponent(characterId)}`, {
      method: 'GET',
      signal,
    })
  },

  updateCharacter(
    characterId: string,
    input: UpdateCharacterInput,
    signal?: AbortSignal,
  ): Promise<{ character: CharacterRecord }> {
    return requestJson<{ character: CharacterRecord }>(`/api/characters/${encodeURIComponent(characterId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      signal,
    })
  },

  deleteCharacter(
    characterId: string,
    signal?: AbortSignal,
  ): Promise<{ deletedId: string; deletedPortraitAssetId: string | null }> {
    return requestJson<{ deletedId: string; deletedPortraitAssetId: string | null }>(
      `/api/characters/${encodeURIComponent(characterId)}`,
      { method: 'DELETE', signal },
    )
  },

  listConversations(
    characterId: string,
    options: { limit?: number; before?: string; signal?: AbortSignal } = {},
  ): Promise<Page<ConversationRecord>> {
    const query = buildPaginationQuery({
      characterId,
      limit: options.limit,
      before: options.before,
    })
    return requestJson<Page<ConversationRecord>>(`/api/conversations${query}`, {
      method: 'GET',
      signal: options.signal,
    })
  },

  createConversation(
    input: CreateConversationInput,
    signal?: AbortSignal,
  ): Promise<{ conversation: ConversationRecord }> {
    return requestJson<{ conversation: ConversationRecord }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  getConversation(conversationId: string, signal?: AbortSignal): Promise<ConversationDetailResponse> {
    return requestJson<ConversationDetailResponse>(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'GET',
      signal,
    })
  },

  updateConversation(
    conversationId: string,
    input: UpdateConversationInput,
    signal?: AbortSignal,
  ): Promise<{ conversation: ConversationRecord }> {
    return requestJson<{ conversation: ConversationRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
        signal,
      },
    )
  },

  deleteConversation(conversationId: string, signal?: AbortSignal): Promise<{ deletedId: string }> {
    return requestJson<{ deletedId: string }>(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
      signal,
    })
  },

  listMessages(
    conversationId: string,
    options: { limit?: number; before?: string; signal?: AbortSignal } = {},
  ): Promise<Page<MessageRecord>> {
    const query = buildPaginationQuery({
      limit: options.limit,
      before: options.before,
    })
    return requestJson<Page<MessageRecord>>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages${query}`,
      { method: 'GET', signal: options.signal },
    )
  },

  sendMessage(
    conversationId: string,
    input: { clientRequestId: string; content: string },
    signal?: AbortSignal,
  ): Promise<SendMessageResponse> {
    return requestJson<SendMessageResponse>(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  getGenerationAttempt(
    conversationId: string,
    attemptId: string,
    signal?: AbortSignal,
  ): Promise<GenerationStatusResponse> {
    return requestJson<GenerationStatusResponse>(
      `/api/conversations/${encodeURIComponent(conversationId)}/generations/${encodeURIComponent(attemptId)}`,
      { method: 'GET', signal },
    )
  },

  retryGenerationAttempt(
    conversationId: string,
    attemptId: string,
    signal?: AbortSignal,
  ): Promise<{ attempt: GenerationAttemptRecord }> {
    return requestJson<{ attempt: GenerationAttemptRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/generations/${encodeURIComponent(attemptId)}`,
      { method: 'POST', body: JSON.stringify({}), signal },
    )
  },

  listMemories(conversationId: string, signal?: AbortSignal): Promise<MemoriesListResponse> {
    return requestJson<MemoriesListResponse>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memories`,
      { method: 'GET', signal },
    )
  },

  createMemory(
    conversationId: string,
    draft: MemoryDraft,
    signal?: AbortSignal,
  ): Promise<{ memory: MemoryRecord }> {
    return requestJson<{ memory: MemoryRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memories`,
      {
        method: 'POST',
        body: JSON.stringify(draft),
        signal,
      },
    )
  },

  updateMemory(
    conversationId: string,
    memoryId: string,
    input: UpdateMemoryInput | PinMemoryInput,
    signal?: AbortSignal,
  ): Promise<{ memory: MemoryRecord }> {
    return requestJson<{ memory: MemoryRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memories/${encodeURIComponent(memoryId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
        signal,
      },
    )
  },

  deleteMemory(
    conversationId: string,
    memoryId: string,
    signal?: AbortSignal,
  ): Promise<{ deletedId: string }> {
    return requestJson<{ deletedId: string }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memories/${encodeURIComponent(memoryId)}`,
      { method: 'DELETE', signal },
    )
  },

  listMemorySuggestions(
    conversationId: string,
    options: { status?: MemorySuggestionStatus; signal?: AbortSignal } = {},
  ): Promise<{ conversationId: string; suggestions: MemorySuggestionRecord[] }> {
    const query = buildPaginationQuery({ status: options.status })
    return requestJson<{ conversationId: string; suggestions: MemorySuggestionRecord[] }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memory-suggestions${query}`,
      { method: 'GET', signal: options.signal },
    )
  },

  generateMemorySuggestions(
    conversationId: string,
    options: { maxSuggestions?: number; signal?: AbortSignal } = {},
  ): Promise<{ conversationId: string; suggestions: MemorySuggestionRecord[] }> {
    return requestJson<{ conversationId: string; suggestions: MemorySuggestionRecord[] }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memory-suggestions`,
      {
        method: 'POST',
        body: JSON.stringify(
          options.maxSuggestions !== undefined ? { maxSuggestions: options.maxSuggestions } : {},
        ),
        signal: options.signal,
      },
    )
  },

  approveMemorySuggestion(
    conversationId: string,
    suggestionId: string,
    signal?: AbortSignal,
  ): Promise<{ suggestion: MemorySuggestionRecord; memory: MemoryRecord }> {
    return requestJson<{ suggestion: MemorySuggestionRecord; memory: MemoryRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memory-suggestions/${encodeURIComponent(suggestionId)}/approve`,
      { method: 'POST', body: JSON.stringify({}), signal },
    )
  },

  rejectMemorySuggestion(
    conversationId: string,
    suggestionId: string,
    signal?: AbortSignal,
  ): Promise<{ suggestion: MemorySuggestionRecord }> {
    return requestJson<{ suggestion: MemorySuggestionRecord }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/memory-suggestions/${encodeURIComponent(suggestionId)}/reject`,
      { method: 'POST', body: JSON.stringify({}), signal },
    )
  },

  listPortraits(signal?: AbortSignal): Promise<{ portraits: PortraitAssetRecord[] }> {
    return requestJson<{ portraits: PortraitAssetRecord[] }>('/api/portraits', { method: 'GET', signal })
  },

  uploadPortrait(file: File, signal?: AbortSignal): Promise<{ portrait: PortraitAssetRecord }> {
    const formData = new FormData()
    formData.append('file', file)
    return requestJson<{ portrait: PortraitAssetRecord }>('/api/portraits', {
      method: 'POST',
      body: formData,
      signal,
    })
  },

  deletePortrait(assetId: string, signal?: AbortSignal): Promise<{ deletedId: string }> {
    return requestJson<{ deletedId: string }>(`/api/portraits/${encodeURIComponent(assetId)}`, {
      method: 'DELETE',
      signal,
    })
  },

  getAuthSession(signal?: AbortSignal): Promise<AuthSessionResponse | null> {
    return requestJson<AuthSessionResponse | null>('/api/auth/get-session', {
      method: 'GET',
      signal,
    })
  },

  signInEmail(
    input: { email: string; password: string; rememberMe?: boolean },
    signal?: AbortSignal,
  ): Promise<SignInEmailResponse> {
    return requestJson<SignInEmailResponse>('/api/auth/sign-in/email', {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  signOut(signal?: AbortSignal): Promise<{ success?: boolean }> {
    return requestJson<{ success?: boolean }>('/api/auth/sign-out', {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    })
  },

  listSessions(signal?: AbortSignal): Promise<AuthSessionRecord[]> {
    return requestJson<AuthSessionRecord[]>('/api/auth/list-sessions', {
      method: 'GET',
      signal,
    })
  },

  revokeSession(token: string, signal?: AbortSignal): Promise<{ status: boolean }> {
    return requestJson<{ status: boolean }>('/api/auth/revoke-session', {
      method: 'POST',
      body: JSON.stringify({ token }),
      signal,
    })
  },

  revokeOtherSessions(signal?: AbortSignal): Promise<{ status: boolean }> {
    return requestJson<{ status: boolean }>('/api/auth/revoke-other-sessions', {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    })
  },

  revokeAllSessions(signal?: AbortSignal): Promise<{ status: boolean }> {
    return requestJson<{ status: boolean }>('/api/auth/revoke-sessions', {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    })
  },

  enableTwoFactor(
    input: { password: string; issuer?: string },
    signal?: AbortSignal,
  ): Promise<EnableTwoFactorResponse> {
    return requestJson<EnableTwoFactorResponse>('/api/auth/two-factor/enable', {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  disableTwoFactor(password: string, signal?: AbortSignal): Promise<{ status: boolean }> {
    return requestJson<{ status: boolean }>('/api/auth/two-factor/disable', {
      method: 'POST',
      body: JSON.stringify({ password }),
      signal,
    })
  },

  getTotpUri(password: string, signal?: AbortSignal): Promise<{ totpURI: string }> {
    return requestJson<{ totpURI: string }>('/api/auth/two-factor/get-totp-uri', {
      method: 'POST',
      body: JSON.stringify({ password }),
      signal,
    })
  },

  verifyTotp(
    input: { code: string; trustDevice?: boolean },
    signal?: AbortSignal,
  ): Promise<{ token?: string; user?: AuthSessionUser }> {
    return requestJson<{ token?: string; user?: AuthSessionUser }>('/api/auth/two-factor/verify-totp', {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  verifyBackupCode(
    input: { code: string; trustDevice?: boolean },
    signal?: AbortSignal,
  ): Promise<{ token?: string; user?: AuthSessionUser }> {
    return requestJson<{ token?: string; user?: AuthSessionUser }>('/api/auth/two-factor/verify-backup-code', {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    })
  },

  generateBackupCodes(
    password: string,
    signal?: AbortSignal,
  ): Promise<{ status: boolean; backupCodes: string[] }> {
    return requestJson<{ status: boolean; backupCodes: string[] }>(
      '/api/auth/two-factor/generate-backup-codes',
      {
        method: 'POST',
        body: JSON.stringify({ password }),
        signal,
      },
    )
  },
}

function dispatchSseFrame(
  rawFrame: string,
  options: StreamGenerationOptions,
): boolean {
  const lines = rawFrame.split(/\r?\n/)
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue
    const colonIndex = line.indexOf(':')
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex)
    const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1)
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue

    if (field === 'event') {
      eventName = value.trim() || 'message'
    } else if (field === 'data') {
      dataLines.push(value)
    }
  }

  if (dataLines.length === 0) {
    return false
  }

  const rawData = dataLines.join('\n')
  let parsed: unknown
  try {
    parsed = JSON.parse(rawData)
  } catch {
    throw new ApiClientError({
      status: 502,
      code: 'MALFORMED_STREAM',
      message: `Received malformed JSON in SSE ${eventName} event.`,
    })
  }

  if (eventName === 'snapshot') {
    options.onSnapshot?.(parsed as StreamGenerationSnapshotEvent)
    return false
  }
  if (eventName === 'delta') {
    options.onDelta?.(parsed as StreamGenerationDeltaEvent)
    return false
  }
  if (eventName === 'completed') {
    options.onCompleted?.(parsed as StreamGenerationCompletedEvent)
    return true
  }
  if (eventName === 'failed') {
    options.onFailed?.(parsed as StreamGenerationFailedEvent)
    return true
  }

  return false
}

export async function streamGeneration(options: StreamGenerationOptions): Promise<void> {
  const url = `/api/conversations/${encodeURIComponent(options.conversationId)}/generations/${encodeURIComponent(options.attemptId)}/stream`
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'text/event-stream' },
    credentials: 'same-origin',
    cache: 'no-store',
    signal: options.signal,
  })

  if (!response.ok) {
    throw await readErrorFromResponse(response)
  }

  if (!response.body) {
    throw new ApiClientError({
      status: 502,
      code: 'MALFORMED_STREAM',
      message: 'Generation stream response contained no body.',
    })
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let sawTerminal = false

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ''

      for (const frame of frames) {
        if (dispatchSseFrame(frame, options)) {
          sawTerminal = true
        }
      }

      if (sawTerminal) {
        await reader.cancel('terminal_event').catch(() => {})
        break
      }
    }

    buffer += decoder.decode()
    if (!sawTerminal && buffer.trim().length > 0) {
      if (dispatchSseFrame(buffer, options)) {
        sawTerminal = true
      }
    }

    if (!sawTerminal) {
      throw new ApiClientError({
        status: 502,
        code: 'STREAM_TRUNCATED',
        message: 'Generation stream closed unexpectedly before completion.',
      })
    }
  } finally {
    reader.releaseLock()
  }
}
