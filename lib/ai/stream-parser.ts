import { AiProviderError, type ProviderKind } from './types.ts'

export type ByteStreamInput = AsyncIterable<Uint8Array> | ReadableStream<Uint8Array>

const MAX_STREAM_LINE_CHARS = 262_144

export type NdjsonFrame = Record<string, unknown>

export type SseFrame =
  | { readonly kind: 'data'; readonly data: Record<string, unknown> }
  | { readonly kind: 'done' }

function isAsyncIterable(value: ByteStreamInput): value is AsyncIterable<Uint8Array> {
  return typeof (value as Partial<AsyncIterable<Uint8Array>>)[Symbol.asyncIterator] === 'function'
}

async function* iterateByteChunks(input: ByteStreamInput): AsyncGenerator<Uint8Array, void, undefined> {
  if (isAsyncIterable(input)) {
    for await (const chunk of input) {
      yield chunk
    }
    return
  }

  const reader = (input as ReadableStream<Uint8Array>).getReader()
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (value) yield value
    }
  } finally {
    reader.releaseLock()
  }
}

async function* decodeUtf8Lines(
  input: ByteStreamInput,
  provider: ProviderKind,
): AsyncGenerator<{ readonly line: string; readonly isEofTail: boolean }, void, undefined> {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false })
  let buffer = ''
  let strippedLeadingBom = false

  const decodeChunk = (chunk?: Uint8Array): string => {
    try {
      return chunk !== undefined ? decoder.decode(chunk, { stream: true }) : decoder.decode()
    } catch (error) {
      throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream contained invalid or truncated UTF-8 bytes.', {
        cause: error,
      })
    }
  }

  for await (const chunk of iterateByteChunks(input)) {
    buffer += decodeChunk(chunk)
    let newlineIdx = buffer.indexOf('\n')
    while (newlineIdx !== -1) {
      let rawLine = buffer.slice(0, newlineIdx)
      buffer = buffer.slice(newlineIdx + 1)
      if (rawLine.length > MAX_STREAM_LINE_CHARS) {
        throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream frame exceeded maximum bounded line size.')
      }
      if (!strippedLeadingBom) {
        strippedLeadingBom = true
        if (rawLine.startsWith('\uFEFF')) rawLine = rawLine.slice(1)
      }
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
      yield { line, isEofTail: false }
      newlineIdx = buffer.indexOf('\n')
    }
    if (buffer.length > MAX_STREAM_LINE_CHARS) {
      throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream frame exceeded maximum bounded line size.')
    }
  }

  buffer += decodeChunk()
  if (buffer.length > 0) {
    if (!strippedLeadingBom && buffer.startsWith('\uFEFF')) {
      buffer = buffer.slice(1)
    }
    const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer
    yield { line, isEofTail: true }
  }
}

function parseJsonObject(raw: string, provider: ProviderKind): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream frame was not valid JSON.', {
      cause: error,
    })
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream frame JSON must be an object.')
  }
  return parsed as Record<string, unknown>
}

export async function* parseNdjsonStream(
  input: ByteStreamInput,
  provider: ProviderKind = 'ollama',
): AsyncGenerator<NdjsonFrame, void, undefined> {
  for await (const { line } of decodeUtf8Lines(input, provider)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    yield parseJsonObject(trimmed, provider)
  }
}

function tryParseCompleteSsePayload(raw: string): SseFrame | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed === '[DONE]') return { kind: 'done' }
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return { kind: 'data', data: parsed as Record<string, unknown> }
    }
  } catch {
    return null
  }
  return null
}

function flushSseDataBuffer(dataLines: string[], provider: ProviderKind): SseFrame | null {
  if (dataLines.length === 0) return null
  const payload = dataLines.join('\n').trim()
  dataLines.length = 0
  if (!payload) return null
  if (payload === '[DONE]') return { kind: 'done' }
  return { kind: 'data', data: parseJsonObject(payload, provider) }
}

function isIgnoredSseControlLine(line: string): boolean {
  return (
    line.startsWith(':') ||
    line.startsWith('event:') ||
    line.startsWith('id:') ||
    line.startsWith('retry:')
  )
}

export async function* parseSseStream(
  input: ByteStreamInput,
  provider: ProviderKind = 'openrouter',
): AsyncGenerator<SseFrame, void, undefined> {
  const dataLines: string[] = []
  let bufferedDataChars = 0

  for await (const { line } of decodeUtf8Lines(input, provider)) {
    if (line === '') {
      bufferedDataChars = 0
      const event = flushSseDataBuffer(dataLines, provider)
      if (event) yield event
      continue
    }

    if (isIgnoredSseControlLine(line)) {
      continue
    }

    if (line.startsWith('data:')) {
      const rawValue = line.slice(5)
      const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue

      // If previous buffered data: lines already form a valid complete frame (or [DONE]),
      // emit them before starting the next data: line when producers omit blank lines.
      if (dataLines.length > 0) {
        const complete = tryParseCompleteSsePayload(dataLines.join('\n'))
        if (complete) {
          dataLines.length = 0
          bufferedDataChars = 0
          yield complete
        }
      }

      const nextChars = bufferedDataChars + value.length + (dataLines.length > 0 ? 1 : 0)
      if (nextChars > MAX_STREAM_LINE_CHARS) {
        throw new AiProviderError('MALFORMED_STREAM', provider, 'Stream event payload exceeded maximum bounded frame size.')
      }
      bufferedDataChars = nextChars
      dataLines.push(value)
      continue
    }

    throw new AiProviderError('MALFORMED_STREAM', provider, 'Unexpected non-SSE line encountered in stream.')
  }

  bufferedDataChars = 0
  const trailingEvent = flushSseDataBuffer(dataLines, provider)
  if (trailingEvent) {
    yield trailingEvent
  }
}
