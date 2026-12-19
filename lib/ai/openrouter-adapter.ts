import { parseSseStream } from './stream-parser.ts'
import {
  AiProviderError,
  assertOpenRouterSpendPolicy,
  createAbortScope,
  isAbortLikeError,
  normalizeProviderBaseUrl,
  readBoundedErrorJson,
  type OpenRouterChatRequest,
  type StreamChunk,
  type StreamUsage,
} from './types.ts'

const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_OPENROUTER_TIMEOUT_MS = 120_000

function classifyOpenRouterError(
  statusCode: number | undefined,
  errorPayload: Record<string, unknown> | null,
): AiProviderError {
  const nestedError =
    typeof errorPayload?.error === 'object' && errorPayload.error !== null && !Array.isArray(errorPayload.error)
      ? (errorPayload.error as Record<string, unknown>)
      : errorPayload
  const code = nestedError?.code
  const message = typeof nestedError?.message === 'string' ? nestedError.message : ''
  const normalized = message.toLowerCase()

  if (statusCode === 402 || code === 402 || normalized.includes('insufficient') || normalized.includes('credit')) {
    return new AiProviderError('INSUFFICIENT_FUNDS', 'openrouter', 'OpenRouter account has insufficient funds.', {
      statusCode,
    })
  }
  if (statusCode === 429 || code === 429 || normalized.includes('rate limit')) {
    return new AiProviderError('RATE_LIMITED', 'openrouter', 'OpenRouter rate limit exceeded.', { statusCode })
  }
  if (statusCode === 404 || code === 404 || (normalized.includes('model') && normalized.includes('not found'))) {
    return new AiProviderError('MODEL_NOT_FOUND', 'openrouter', 'Requested OpenRouter model was not found.', {
      statusCode,
    })
  }
  if (statusCode === 401 || statusCode === 403 || code === 401 || code === 403) {
    return new AiProviderError('PROVIDER_UNAVAILABLE', 'openrouter', 'OpenRouter authentication failed.', {
      statusCode,
    })
  }
  if (
    code === 'content_filter' ||
    code === 'content_policy' ||
    statusCode === 400 ||
    statusCode === 422 ||
    normalized.includes('refus') ||
    normalized.includes('moderation') ||
    normalized.includes('safety') ||
    normalized.includes('policy')
  ) {
    return new AiProviderError('REFUSAL', 'openrouter', 'OpenRouter model refused the request.', { statusCode })
  }
  return new AiProviderError('PROVIDER_UNAVAILABLE', 'openrouter', 'OpenRouter request failed.', { statusCode })
}

function extractOpenRouterUsage(frame: Record<string, unknown>): StreamUsage | undefined {
  if (typeof frame.usage !== 'object' || frame.usage === null || Array.isArray(frame.usage)) {
    return undefined
  }
  const usage = frame.usage as Record<string, unknown>
  const promptTokens = typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : undefined
  const completionTokens = typeof usage.completion_tokens === 'number' ? usage.completion_tokens : undefined
  const totalTokens = typeof usage.total_tokens === 'number' ? usage.total_tokens : undefined
  const costUsd = typeof usage.cost === 'number' ? usage.cost : undefined

  if (
    promptTokens === undefined &&
    completionTokens === undefined &&
    totalTokens === undefined &&
    costUsd === undefined
  ) {
    return undefined
  }
  return { promptTokens, completionTokens, totalTokens, costUsd }
}

export async function* streamOpenRouterChat(
  request: OpenRouterChatRequest,
): AsyncGenerator<StreamChunk, void, undefined> {
  const apiKey = request.apiKey?.trim()
  if (!apiKey) {
    throw new AiProviderError('PROVIDER_UNAVAILABLE', 'openrouter', 'OpenRouter API key is not configured.')
  }

  assertOpenRouterSpendPolicy(request.spendPolicy)

  const model = request.model.trim()
  if (!model) {
    throw new AiProviderError('MODEL_NOT_FOUND', 'openrouter', 'OpenRouter model name must be explicitly selected.')
  }

  const baseUrl = normalizeProviderBaseUrl(request.baseUrl ?? DEFAULT_OPENROUTER_BASE_URL, 'openrouter')
  const timeoutMs = request.timeoutMs ?? DEFAULT_OPENROUTER_TIMEOUT_MS
  const abortScope = createAbortScope(timeoutMs, request.signal)

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    }
    if (request.appUrl) headers['HTTP-Referer'] = request.appUrl
    if (request.appTitle) headers['X-Title'] = request.appTitle

    const providerName = request.providerName?.trim()
    const body: Record<string, unknown> = {
      model,
      messages: request.messages,
      stream: true,
      max_tokens: request.maxTokens ?? 1024,
      usage: { include: true },
      provider: providerName
        ? { order: [providerName], allow_fallbacks: false }
        : { allow_fallbacks: false },
    }
    if (request.temperature !== undefined) body.temperature = request.temperature

    let response: Response
    try {
      // Single explicit fetch call: never auto-retry potentially charged requests and never fall back to Ollama.
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: abortScope.signal,
      })
    } catch (error) {
      if (abortScope.didTimeout() || isAbortLikeError(error)) {
        throw new AiProviderError('TIMEOUT', 'openrouter', 'OpenRouter request timed out or was aborted.', {
          cause: error,
        })
      }
      throw new AiProviderError('PROVIDER_UNAVAILABLE', 'openrouter', 'Unable to reach OpenRouter service.', {
        cause: error,
      })
    }

    if (!response.ok) {
      const errorJson = await readBoundedErrorJson(response)
      throw classifyOpenRouterError(response.status, errorJson)
    }

    if (!response.body) {
      throw new AiProviderError('MALFORMED_STREAM', 'openrouter', 'OpenRouter response did not contain a readable stream.')
    }

    let sawDoneSentinel = false
    let emittedDoneChunk = false

    try {
      for await (const frame of parseSseStream(response.body, 'openrouter')) {
        if (frame.kind === 'done') {
          sawDoneSentinel = true
          break
        }

        const data = frame.data
        if (data.error !== undefined) {
          throw classifyOpenRouterError(undefined, data)
        }

        const usage = extractOpenRouterUsage(data)
        const choices = Array.isArray(data.choices) ? data.choices : null
        if (!choices && !usage) {
          throw new AiProviderError('MALFORMED_STREAM', 'openrouter', 'OpenRouter SSE payload is missing choices.')
        }

        const firstChoice =
          choices && choices.length > 0 && typeof choices[0] === 'object' && choices[0] !== null
            ? (choices[0] as Record<string, unknown>)
            : null
        const deltaObj =
          firstChoice && typeof firstChoice.delta === 'object' && firstChoice.delta !== null
            ? (firstChoice.delta as Record<string, unknown>)
            : null

        if (typeof deltaObj?.refusal === 'string' && deltaObj.refusal.trim().length > 0) {
          throw new AiProviderError('REFUSAL', 'openrouter', 'OpenRouter model refused the request.')
        }

        const finishReason = typeof firstChoice?.finish_reason === 'string' ? firstChoice.finish_reason : undefined
        if (finishReason === 'content_filter') {
          throw new AiProviderError('REFUSAL', 'openrouter', 'OpenRouter model refused the request.')
        }

        const delta = typeof deltaObj?.content === 'string' ? deltaObj.content : ''
        const isDone = finishReason !== undefined
        if (isDone) emittedDoneChunk = true

        if (delta.length > 0 || isDone || usage !== undefined) {
          yield {
            delta,
            done: isDone,
            finishReason,
            usage,
          }
        }
      }
    } catch (error) {
      if (error instanceof AiProviderError) throw error
      if (abortScope.didTimeout() || isAbortLikeError(error)) {
        throw new AiProviderError('TIMEOUT', 'openrouter', 'OpenRouter stream timed out or was aborted.', {
          cause: error,
        })
      }
      throw new AiProviderError('MALFORMED_STREAM', 'openrouter', 'Failed while reading OpenRouter response stream.', {
        cause: error,
      })
    }

    if (!sawDoneSentinel && !emittedDoneChunk) {
      throw new AiProviderError('MALFORMED_STREAM', 'openrouter', 'OpenRouter stream ended unexpectedly before completion.')
    }

    if (!emittedDoneChunk) {
      yield { delta: '', done: true, finishReason: 'stop' }
    }
  } finally {
    abortScope.dispose()
  }
}
