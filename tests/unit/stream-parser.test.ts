import { describe, expect, it } from 'vitest'
import { parseNdjsonStream, parseSseStream } from '../../lib/ai/stream-parser.ts'
import { AiProviderError } from '../../lib/ai/types.ts'

function chunksFromStrings(parts: string[]): AsyncIterable<Uint8Array> {
  const encoder = new TextEncoder()
  return {
    async *[Symbol.asyncIterator]() {
      for (const part of parts) {
        yield encoder.encode(part)
      }
    },
  }
}

function chunksFromBytes(slices: Uint8Array[]): AsyncIterable<Uint8Array> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const slice of slices) {
        yield slice
      }
    },
  }
}

describe('stream-parser', () => {
  describe('parseNdjsonStream (Ollama)', () => {
    it('reconstructs split lines, combined lines, and split multi-byte UTF-8 characters', async () => {
      const encoder = new TextEncoder()
      const fullPayload = [
        '{"message":{"role":"assistant","content":"Café 🌹"},"done":false}',
        '{"message":{"role":"assistant","content":" nuit"},"done":false}',
        '{"message":{"role":"assistant","content":""},"done":true,"eval_count":7}',
        '',
      ].join('\n')

      const bytes = encoder.encode(fullPayload)
      // Split deliberately inside multi-byte UTF-8 chars (é and 🌹) and across frame boundaries
      const slices: Uint8Array[] = []
      for (let i = 0; i < bytes.length; i += 3) {
        slices.push(bytes.subarray(i, Math.min(i + 3, bytes.length)))
      }

      const frames: Record<string, unknown>[] = []
      for await (const frame of parseNdjsonStream(chunksFromBytes(slices), 'ollama')) {
        frames.push(frame)
      }

      expect(frames).toHaveLength(3)
      expect((frames[0].message as { content: string }).content).toBe('Café 🌹')
      expect((frames[1].message as { content: string }).content).toBe(' nuit')
      expect(frames[2].done).toBe(true)
      expect(frames[2].eval_count).toBe(7)
    })

    it('handles multiple NDJSON frames combined in a single CRLF chunk with blank lines', async () => {
      const frames: Record<string, unknown>[] = []
      const stream = chunksFromStrings([
        '{"message":{"content":"One"},"done":false}\r\n\r\n{"message":{"content":"Two"},"done":true}\r\n',
      ])

      for await (const frame of parseNdjsonStream(stream, 'ollama')) {
        frames.push(frame)
      }

      expect(frames).toHaveLength(2)
      expect((frames[0].message as { content: string }).content).toBe('One')
      expect((frames[1].message as { content: string }).content).toBe('Two')
    })

    it('rejects malformed JSON frames with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['{"message":{"content":"ok"},"done":false}\n{not-json}\n'])

      await expect(async () => {
        for await (const _frame of parseNdjsonStream(stream, 'ollama')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM' && error.provider === 'ollama'
      })
    })

    it('rejects truncated incomplete NDJSON at EOF with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['{"message":{"content":"half'])

      await expect(async () => {
        for await (const _frame of parseNdjsonStream(stream, 'ollama')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })

    it('rejects truncated trailing UTF-8 bytes at EOF with MALFORMED_STREAM', async () => {
      // First 2 bytes of 4-byte emoji 🌹 (F0 9F 8C B9)
      const truncatedUtf8 = new Uint8Array([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xf0, 0x9f])

      await expect(async () => {
        for await (const _frame of parseNdjsonStream(chunksFromBytes([truncatedUtf8]), 'ollama')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })

    it('rejects non-object JSON values in NDJSON stream with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['"just-a-string"\n'])

      await expect(async () => {
        for await (const _frame of parseNdjsonStream(stream, 'ollama')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })
  })

  describe('parseSseStream (OpenRouter)', () => {
    it('parses split and combined SSE data lines, comments, split UTF-8, and [DONE]', async () => {
      const encoder = new TextEncoder()
      const sseText = [
        ': OPENROUTER PROCESSING',
        '',
        'event: message',
        'data: {"choices":[{"delta":{"content":"L’Heure 🌸"}}]}',
        '',
        'data: {"choices":[{"delta":{"content":" Corail"}}]}',
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
        '',
        'data: [DONE]',
        '',
      ].join('\n')

      const bytes = encoder.encode(sseText)
      const slices: Uint8Array[] = []
      for (let i = 0; i < bytes.length; i += 5) {
        slices.push(bytes.subarray(i, Math.min(i + 5, bytes.length)))
      }

      const frames = []
      for await (const frame of parseSseStream(chunksFromBytes(slices), 'openrouter')) {
        frames.push(frame)
      }

      expect(frames).toHaveLength(4)
      expect(frames[0]).toEqual({
        kind: 'data',
        data: { choices: [{ delta: { content: 'L’Heure 🌸' } }] },
      })
      expect(frames[1]).toEqual({
        kind: 'data',
        data: { choices: [{ delta: { content: ' Corail' } }] },
      })
      expect(frames[2]).toEqual({
        kind: 'data',
        data: { choices: [{ delta: {}, finish_reason: 'stop' }] },
      })
      expect(frames[3]).toEqual({ kind: 'done' })
    })

    it('handles data:[DONE] without space after colon and CRLF line endings', async () => {
      const stream = chunksFromStrings([
        'data:{"choices":[{"delta":{"content":"Hi"}}]}\r\n\r\ndata:[DONE]\r\n\r\n',
      ])

      const frames = []
      for await (const frame of parseSseStream(stream, 'openrouter')) {
        frames.push(frame)
      }

      expect(frames).toEqual([
        { kind: 'data', data: { choices: [{ delta: { content: 'Hi' } }] } },
        { kind: 'done' },
      ])
    })

    it('rejects invalid JSON in SSE data line with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['data: {broken-json\n\n'])

      await expect(async () => {
        for await (const _frame of parseSseStream(stream, 'openrouter')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM' && error.provider === 'openrouter'
      })
    })

    it('rejects non-SSE raw lines with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['<html>502 Bad Gateway</html>\n\n'])

      await expect(async () => {
        for await (const _frame of parseSseStream(stream, 'openrouter')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })

    it('rejects truncated SSE frame at EOF with MALFORMED_STREAM', async () => {
      const stream = chunksFromStrings(['data: {"choices":[{"delta":'])

      await expect(async () => {
        for await (const _frame of parseSseStream(stream, 'openrouter')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })

    it('rejects oversized single-line frames exceeding 256 KiB with MALFORMED_STREAM', async () => {
      const oversizedLine = 'data: {"choices":[{"delta":{"content":"' + 'a'.repeat(270_000) + '"}}]}'
      const stream = chunksFromStrings([oversizedLine])

      await expect(async () => {
        for await (const _frame of parseSseStream(stream, 'openrouter')) {
          // consume
        }
      }).rejects.toSatisfy((error: unknown) => {
        return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM'
      })
    })
  })
})
