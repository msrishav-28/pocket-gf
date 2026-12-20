export const PROVIDER_KINDS = ['ollama', 'openrouter'] as const
export type ProviderKind = (typeof PROVIDER_KINDS)[number]

export const AI_ERROR_CODES = [
  'PROVIDER_UNAVAILABLE',
  'MODEL_NOT_FOUND',
  'REFUSAL',
  'RATE_LIMITED',
  'INSUFFICIENT_FUNDS',
  'TIMEOUT',
  'MALFORMED_STREAM',
] as const
export type AiErrorCode = (typeof AI_ERROR_CODES)[number]

export type ChatRole = 'system' | 'user' | 'assistant'

export interface ChatMessage {
  readonly role: ChatRole
  readonly content: string
}

export interface SpendPolicy {
  readonly enabled: boolean
  readonly prepaidCapUsd: number
  readonly spentUsd: number
  readonly estimatedMaxRequestCostUsd?: number
  readonly allowAutoTopUp?: boolean
}

export interface StreamUsage {
  readonly promptTokens?: number
  readonly completionTokens?: number
  readonly totalTokens?: number
  readonly costUsd?: number
}

export interface StreamChunk {
  readonly delta: string
  readonly done: boolean
  readonly finishReason?: string
  readonly usage?: StreamUsage
}

export interface AiChatRequestOptions {
  readonly model: string
  readonly messages: readonly ChatMessage[]
  readonly temperature?: number
  readonly maxTokens?: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface OllamaChatRequest extends AiChatRequestOptions {
  readonly baseUrl: string
}

export interface OpenRouterChatRequest extends AiChatRequestOptions {
  readonly apiKey: string | undefined
  readonly spendPolicy: SpendPolicy
  readonly baseUrl?: string
  readonly providerName?: string | null
  readonly appUrl?: string
  readonly appTitle?: string
}

export class AiProviderError extends Error {
  readonly code: AiErrorCode
  readonly provider: ProviderKind
  readonly statusCode?: number

  constructor(
    code: AiErrorCode,
    provider: ProviderKind,
    message: string,
    options?: { readonly statusCode?: number; readonly cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'AiProviderError'
    this.code = code
    this.provider = provider
    this.statusCode = options?.statusCode
  }
}

function usdToMicrosRounded(usd: number): number {
  return Math.round(usd * 1_000_000)
}

export function assertOpenRouterSpendPolicy(policy: SpendPolicy): void {
  if (!policy.enabled) {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', 'openrouter', 'Paid OpenRouter generation is disabled.')
  }
  if (policy.allowAutoTopUp === true) {
    throw new AiProviderError('INSUFFICIENT_FUNDS', 'openrouter', 'Automatic OpenRouter top-ups are not allowed.')
  }
  if (!Number.isFinite(policy.prepaidCapUsd) || usdToMicrosRounded(policy.prepaidCapUsd) <= 0) {
    throw new AiProviderError(
      'INSUFFICIENT_FUNDS',
      'openrouter',
      'OpenRouter prepaid spend cap must be configured above zero.',
    )
  }
  const capMicros = usdToMicrosRounded(policy.prepaidCapUsd)
  const spentMicros = Number.isFinite(policy.spentUsd) ? usdToMicrosRounded(policy.spentUsd) : -1
  if (!Number.isFinite(policy.spentUsd) || policy.spentUsd < 0 || spentMicros >= capMicros) {
    throw new AiProviderError(
      'INSUFFICIENT_FUNDS',
      'openrouter',
      'OpenRouter prepaid spend cap has been reached.',
    )
  }
  if (policy.estimatedMaxRequestCostUsd !== undefined) {
    const estMicros = Number.isFinite(policy.estimatedMaxRequestCostUsd)
      ? usdToMicrosRounded(policy.estimatedMaxRequestCostUsd)
      : -1
    if (
      !Number.isFinite(policy.estimatedMaxRequestCostUsd) ||
      policy.estimatedMaxRequestCostUsd < 0 ||
      spentMicros + estMicros > capMicros
    ) {
      throw new AiProviderError(
        'INSUFFICIENT_FUNDS',
        'openrouter',
        'Estimated request cost exceeds the remaining OpenRouter prepaid spend cap.',
      )
    }
  }
}

export function normalizeProviderBaseUrl(rawUrl: string, provider: ProviderKind): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', provider, `Provider base URL is not configured for ${provider}.`)
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', provider, `Provider base URL is invalid for ${provider}.`)
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', provider, `Provider base URL is not allowed for ${provider}.`)
  }
  if (parsed.search || parsed.hash) {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', provider, `Provider base URL must not include query or fragment for ${provider}.`)
  }
  return parsed.toString().replace(/\/+$/, '')
}

export interface AbortScope {
  readonly signal: AbortSignal
  readonly didTimeout: () => boolean
  readonly dispose: () => void
}

export function createAbortScope(timeoutMs: number, externalSignal?: AbortSignal): AbortScope {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('timeoutMs must be a positive finite number.')
  }
  const controller = new AbortController()
  let timedOut = false

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason)
  }

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason)
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException('Request timed out', 'TimeoutError'))
  }, timeoutMs)

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      clearTimeout(timer)
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort)
      }
    },
  }
}

export async function readBoundedErrorJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const text = await response.text()
    if (!text.trim() || text.length > 32768) {
      return null
    }
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return null
  } catch {
    return null
  }
}

export function isAbortLikeError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
}
