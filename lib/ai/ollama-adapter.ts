import { parseNdjsonStream } from './stream-parser.ts'
import {
  AiProviderError,
  createAbortScope,
  isAbortLikeError,
  normalizeProviderBaseUrl,
  readBoundedErrorJson,
  type OllamaChatRequest,
  type StreamChunk,
  type StreamUsage,
} from './types.ts'

const DEFAULT_OLLAMA_TIMEOUT_MS = 120_000

function classifyOllamaErrorMessage(message: string, statusCode?: number): AiProviderError {
  const normalized = message.toLowerCase()
  if (statusCode === 404 || normalized.includes('not found')) {
    return new AiProviderError('MODEL_NOT_FOUND', 'ollama', 'Requested Ollama model was not found.', { statusCode })
  }
  if (statusCode === 429 || normalized.includes('rate limit')) {
    return new AiProviderError('RATE_LIMITED', 'ollama', 'Ollama rate limit exceeded.', { statusCode })
  }
  if (
    normalized.includes('refus') ||
    normalized.includes('content_filter') ||
    normalized.includes('policy') ||
    normalized.includes('safety')
  ) {
    return new AiProviderError('REFUSAL', 'ollama', 'Ollama model refused the request.', { statusCode })
  }
  return new AiProviderError('PROVIDER_UNAVAILABLE', 'ollama', 'Ollama request failed.', { statusCode })
}

function extractOllamaUsage(frame: Record<string, unknown>): StreamUsage | undefined {
  const promptTokens = typeof frame.prompt_eval_count === 'number' ? frame.prompt_eval_count : undefined
  const completionTokens = typeof frame.eval_count === 'number' ? frame.eval_count : undefined
  if (promptTokens === undefined && completionTokens === undefined) {
    return undefined
  }
  const totalTokens =
    promptTokens !== undefined && completionTokens !== undefined ? promptTokens + completionTokens : undefined
  return { promptTokens, completionTokens, totalTokens }
}

export async function* streamOllamaChat(
  request: OllamaChatRequest,
): AsyncGenerator<StreamChunk, void, undefined> {
  const model = request.model.trim()
  if (!model) {
    throw new AiProviderError('MODEL_NOT_FOUND', 'ollama', 'Ollama model name must be explicitly selected.')
  }

  const baseUrl = normalizeProviderBaseUrl(request.baseUrl, 'ollama')
  const timeoutMs = request.timeoutMs ?? DEFAULT_OLLAMA_TIMEOUT_MS
  const abortScope = createAbortScope(timeoutMs, request.signal)

  try {
    const options: Record<string, number> = {}
    if (request.temperature !== undefined) options.temperature = request.temperature
    if (request.maxTokens !== undefined) options.num_predict = request.maxTokens

    let response: Response
    try {
      response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: request.messages,
          stream: true,
          ...(Object.keys(options).length > 0 ? { options } : {}),
        }),
        signal: abortScope.signal,
      })
    } catch (error) {
      if (abortScope.didTimeout() || isAbortLikeError(error)) {
        throw new AiProviderError('TIMEOUT', 'ollama', 'Ollama request timed out or was aborted.', { cause: error })
      }
      throw new AiProviderError('PROVIDER_UNAVAILABLE', 'ollama', 'Unable to reach Ollama service.', { cause: error })
    }

    if (!response.ok) {
      const errorJson = await readBoundedErrorJson(response)
      const message = typeof errorJson?.error === 'string' ? errorJson.error : ''
      throw classifyOllamaErrorMessage(message, response.status)
    }

    if (!response.body) {
      throw new AiProviderError('MALFORMED_STREAM', 'ollama', 'Ollama response did not contain a readable stream.')
    }

    let sawDone = false
    try {
      for await (const frame of parseNdjsonStream(response.body, 'ollama')) {
        if (typeof frame.error === 'string') {
          throw classifyOllamaErrorMessage(frame.error)
        }

        if (frame.done_reason === 'content_filter') {
          throw new AiProviderError('REFUSAL', 'ollama', 'Ollama model refused the request.')
        }

        const messageObj =
          typeof frame.message === 'object' && frame.message !== null && !Array.isArray(frame.message)
            ? (frame.message as Record<string, unknown>)
            : null
        const delta =
          typeof messageObj?.content === 'string'
            ? messageObj.content
            : typeof frame.response === 'string'
              ? frame.response
              : ''

        if (typeof frame.done !== 'boolean') {
          throw new AiProviderError('MALFORMED_STREAM', 'ollama', 'Ollama NDJSON frame is missing boolean done flag.')
        }

        if (frame.done) {
          sawDone = true
          yield {
            delta,
            done: true,
            finishReason: typeof frame.done_reason === 'string' ? frame.done_reason : 'stop',
            usage: extractOllamaUsage(frame),
          }
          return
        }

        if (delta.length > 0) {
          yield { delta, done: false }
        }
      }
    } catch (error) {
      if (error instanceof AiProviderError) throw error
      if (abortScope.didTimeout() || isAbortLikeError(error)) {
        throw new AiProviderError('TIMEOUT', 'ollama', 'Ollama stream timed out or was aborted.', { cause: error })
      }
      throw new AiProviderError('MALFORMED_STREAM', 'ollama', 'Failed while reading Ollama response stream.', {
        cause: error,
      })
    }

    if (!sawDone) {
      throw new AiProviderError('MALFORMED_STREAM', 'ollama', 'Ollama stream ended before sending completion frame.')
    }
  } finally {
    abortScope.dispose()
  }
}
