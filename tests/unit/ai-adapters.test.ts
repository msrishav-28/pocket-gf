import * as http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { streamOllamaChat } from '../../lib/ai/ollama-adapter.ts'
import { streamOpenRouterChat } from '../../lib/ai/openrouter-adapter.ts'
import { AiProviderError, type SpendPolicy } from '../../lib/ai/types.ts'

interface FixtureServer {
  url: string
  requestCount: () => number
  lastAuthHeader: () => string | undefined
  lastBody: () => Record<string, unknown> | undefined
  close: () => Promise<void>
}

async function startFixtureServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse, bodyText: string) => void | Promise<void>,
): Promise<FixtureServer> {
  let requests = 0
  let authHeader: string | undefined
  let parsedBody: Record<string, unknown> | undefined

  const server = http.createServer((req, res) => {
    requests += 1
    authHeader = req.headers.authorization
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      try {
        parsedBody = raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined
      } catch {
        parsedBody = undefined
      }
      void handler(req, res, raw)
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    requestCount: () => requests,
    lastAuthHeader: () => authHeader,
    lastBody: () => parsedBody,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

const activeServers: FixtureServer[] = []

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop()
    if (server) await server.close()
  }
})

const validSpendPolicy: SpendPolicy = {
  enabled: true,
  prepaidCapUsd: 10,
  spentUsd: 1.5,
  estimatedMaxRequestCostUsd: 0.25,
  allowAutoTopUp: false,
}

describe('OllamaAdapter', () => {
  it('streams NDJSON deltas with split UTF-8 and returns usage on done', async () => {
    const server = await startFixtureServer((req, res) => {
      expect(req.url).toBe('/api/chat')
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      const first = Buffer.from('{"message":{"role":"assistant","content":"Bonsoir 🌹"},"done":false}\n', 'utf8')
      // Split across UTF-8 sequence
      res.write(first.subarray(0, 42))
      setTimeout(() => {
        res.write(first.subarray(42))
        res.write('{"message":{"role":"assistant","content":" mon cœur"},"done":false}\n')
        res.write('{"message":{"role":"assistant","content":""},"done":true,"done_reason":"stop","prompt_eval_count":15,"eval_count":9}\n')
        res.end()
      }, 10)
    })
    activeServers.push(server)

    const chunks = []
    for await (const chunk of streamOllamaChat({
      baseUrl: server.url,
      model: 'qwen2.5:7b',
      messages: [{ role: 'user', content: 'Bonsoir' }],
    })) {
      chunks.push(chunk)
    }

    expect(chunks.map((c) => c.delta).join('')).toBe('Bonsoir 🌹 mon cœur')
    const last = chunks[chunks.length - 1]
    expect(last?.done).toBe(true)
    expect(last?.usage?.promptTokens).toBe(15)
    expect(last?.usage?.completionTokens).toBe(9)
    expect(server.lastBody()?.stream).toBe(true)
    expect(server.lastBody()?.model).toBe('qwen2.5:7b')
  })

  it('maps HTTP 404 to MODEL_NOT_FOUND without fallback or retry', async () => {
    const server = await startFixtureServer((_req, res) => {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: "model 'nonexistent' not found" }))
    })
    activeServers.push(server)

    await expect(async () => {
      for await (const _chunk of streamOllamaChat({
        baseUrl: server.url,
        model: 'nonexistent',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((error: unknown) => {
      return error instanceof AiProviderError && error.code === 'MODEL_NOT_FOUND' && error.provider === 'ollama'
    })
    expect(server.requestCount()).toBe(1)
  })

  it('maps connection failure to PROVIDER_UNAVAILABLE and never falls back', async () => {
    const server = await startFixtureServer((_req, res) => {
      res.end()
    })
    const closedUrl = server.url
    await server.close()

    await expect(async () => {
      for await (const _chunk of streamOllamaChat({
        baseUrl: closedUrl,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((error: unknown) => {
      return error instanceof AiProviderError && error.code === 'PROVIDER_UNAVAILABLE' && error.provider === 'ollama'
    })
  })

  it('enforces timeoutMs with TIMEOUT error', async () => {
    const server = await startFixtureServer((_req, _res) => {
      // Intentionally hang past timeout
    })
    activeServers.push(server)

    await expect(async () => {
      for await (const _chunk of streamOllamaChat({
        baseUrl: server.url,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
        timeoutMs: 40,
      })) {
        // consume
      }
    }).rejects.toSatisfy((error: unknown) => {
      return error instanceof AiProviderError && error.code === 'TIMEOUT' && error.provider === 'ollama'
    })
    expect(server.requestCount()).toBe(1)
  })

  it('rejects stream that ends before done:true with MALFORMED_STREAM', async () => {
    const server = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.end('{"message":{"role":"assistant","content":"cut off"},"done":false}\n')
    })
    activeServers.push(server)

    await expect(async () => {
      for await (const _chunk of streamOllamaChat({
        baseUrl: server.url,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((error: unknown) => {
      return error instanceof AiProviderError && error.code === 'MALFORMED_STREAM' && error.provider === 'ollama'
    })
  })

  it('maps HTTP 429 to RATE_LIMITED, NDJSON error not found to MODEL_NOT_FOUND, and NDJSON content_filter to REFUSAL', async () => {
    const s429 = await startFixtureServer((_req, res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'rate limit exceeded' }))
    })
    activeServers.push(s429)

    await expect(async () => {
      for await (const _c of streamOllamaChat({
        baseUrl: s429.url,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'RATE_LIMITED')
    expect(s429.requestCount()).toBe(1)

    const sStreamMissing = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.end('{"error":"model \\"ghost\\" not found"}\n')
    })
    activeServers.push(sStreamMissing)

    await expect(async () => {
      for await (const _c of streamOllamaChat({
        baseUrl: sStreamMissing.url,
        model: 'ghost',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'MODEL_NOT_FOUND')

    const sRefusal = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.end('{"message":{"role":"assistant","content":""},"done":true,"done_reason":"content_filter"}\n')
    })
    activeServers.push(sRefusal)

    await expect(async () => {
      for await (const _c of streamOllamaChat({
        baseUrl: sRefusal.url,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'REFUSAL')
  })

  it('honors external AbortSignal cancellation with TIMEOUT', async () => {
    const server = await startFixtureServer((_req, _res) => {
      // Hang
    })
    activeServers.push(server)
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 25)

    await expect(async () => {
      for await (const _c of streamOllamaChat({
        baseUrl: server.url,
        model: 'llama3',
        messages: [{ role: 'user', content: 'Hi' }],
        signal: controller.signal,
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'TIMEOUT')
  })
})

describe('OpenRouterAdapter', () => {
  it('blocks request before any HTTP call when API key is missing, disabled, or spend cap is zero/exhausted', async () => {
    const server = await startFixtureServer((_req, res) => {
      res.writeHead(200)
      res.end('data: [DONE]\n\n')
    })
    activeServers.push(server)

    // Missing API key
    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: server.url,
        apiKey: '   ',
        model: 'anthropic/claude-3.5-sonnet',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'PROVIDER_UNAVAILABLE')

    // Disabled flag
    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: server.url,
        apiKey: 'sk-or-test-secret-key',
        model: 'anthropic/claude-3.5-sonnet',
        spendPolicy: { ...validSpendPolicy, enabled: false },
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'PROVIDER_UNAVAILABLE')

    // Zero spend cap
    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: server.url,
        apiKey: 'sk-or-test-secret-key',
        model: 'anthropic/claude-3.5-sonnet',
        spendPolicy: { enabled: true, prepaidCapUsd: 0, spentUsd: 0, allowAutoTopUp: false },
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'INSUFFICIENT_FUNDS')

    // Cap reached / overrun by estimatedMaxRequestCostUsd
    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: server.url,
        apiKey: 'sk-or-test-secret-key',
        model: 'anthropic/claude-3.5-sonnet',
        spendPolicy: { enabled: true, prepaidCapUsd: 5, spentUsd: 4.9, estimatedMaxRequestCostUsd: 0.25, allowAutoTopUp: false },
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'INSUFFICIENT_FUNDS')

    // Auto top-up disallowed
    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: server.url,
        apiKey: 'sk-or-test-secret-key',
        model: 'anthropic/claude-3.5-sonnet',
        spendPolicy: { ...validSpendPolicy, allowAutoTopUp: true },
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'INSUFFICIENT_FUNDS')

    expect(server.requestCount()).toBe(0)
  })

  it('streams SSE deltas with auth header, disabled provider fallbacks, and usage', async () => {
    const server = await startFixtureServer((req, res) => {
      expect(req.url).toBe('/chat/completions')
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write(': OPENROUTER PROCESSING\n\n')
      res.write('data: {"choices":[{"delta":{"content":"Velvet "},"finish_reason":null}]}\n\n')
      setTimeout(() => {
        res.write('data: {"choices":[{"delta":{"content":"dusk 🩷"},"finish_reason":null}]}\n\n')
        res.write('data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":12,"total_tokens":32,"cost":0.0012}}\n\n')
        res.write('data: [DONE]\n\n')
        res.end()
      }, 10)
    })
    activeServers.push(server)

    const chunks = []
    for await (const chunk of streamOpenRouterChat({
      baseUrl: server.url,
      apiKey: 'sk-or-synthetic-key-123',
      model: 'anthropic/claude-3.5-sonnet',
      spendPolicy: validSpendPolicy,
      messages: [{ role: 'user', content: 'Evening' }],
    })) {
      chunks.push(chunk)
    }

    expect(server.lastAuthHeader()).toBe('Bearer sk-or-synthetic-key-123')
    expect(server.lastBody()?.provider).toEqual({ allow_fallbacks: false })
    expect(chunks.map((c) => c.delta).join('')).toBe('Velvet dusk 🩷')
    const last = chunks[chunks.length - 1]
    expect(last?.done).toBe(true)
    expect(last?.usage?.costUsd).toBe(0.0012)
    expect(server.requestCount()).toBe(1)
  })

  it('maps 402 to INSUFFICIENT_FUNDS, 429 to RATE_LIMITED (never auto-retrying), and content_filter to REFUSAL', async () => {
    // 402 Insufficient funds
    const s402 = await startFixtureServer((_req, res) => {
      res.writeHead(402, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 402, message: 'Insufficient credits' } }))
    })
    activeServers.push(s402)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: s402.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => {
      return e instanceof AiProviderError && e.code === 'INSUFFICIENT_FUNDS' && !String(e).includes('sk-or-synthetic-secret')
    })

    // 429 Rate limited - must NOT retry!
    const s429 = await startFixtureServer((_req, res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 429, message: 'Rate limit exceeded' } }))
    })
    activeServers.push(s429)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: s429.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'RATE_LIMITED')
    expect(s429.requestCount()).toBe(1)

    // Refusal via SSE finish_reason: content_filter
    const sRefusal = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write('data: {"choices":[{"delta":{},"finish_reason":"content_filter"}]}\n\n')
      res.write('data: [DONE]\n\n')
      res.end()
    })
    activeServers.push(sRefusal)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: sRefusal.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'REFUSAL')
  })

  it('maps HTTP 400 refusal to REFUSAL and unexpected EOF without [DONE] to MALFORMED_STREAM', async () => {
    const s400 = await startFixtureServer((_req, res) => {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 'content_policy', message: 'Request refused by safety policy' } }))
    })
    activeServers.push(s400)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: s400.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'REFUSAL')

    const sTruncated = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.end('data: {"choices":[{"delta":{"content":"partial"},"finish_reason":null}]}\n\n')
    })
    activeServers.push(sTruncated)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: sTruncated.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'MALFORMED_STREAM')
  })

  it('maps 404 to MODEL_NOT_FOUND, 503 to PROVIDER_UNAVAILABLE, delta.refusal to REFUSAL, and timeoutMs to TIMEOUT', async () => {
    const s404 = await startFixtureServer((_req, res) => {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 404, message: 'No endpoints found for model' } }))
    })
    activeServers.push(s404)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: s404.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'missing/model',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'MODEL_NOT_FOUND')

    const s503 = await startFixtureServer((_req, res) => {
      res.writeHead(503, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { message: 'Upstream unavailable' } }))
    })
    activeServers.push(s503)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: s503.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'PROVIDER_UNAVAILABLE')
    expect(s503.requestCount()).toBe(1)

    const sDeltaRefusal = await startFixtureServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write('data: {"choices":[{"delta":{"refusal":"Cannot fulfill"},"finish_reason":null}]}\n\n')
      res.write('data: [DONE]\n\n')
      res.end()
    })
    activeServers.push(sDeltaRefusal)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: sDeltaRefusal.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'REFUSAL')

    const sTimeout = await startFixtureServer((_req, _res) => {
      // Hang
    })
    activeServers.push(sTimeout)

    await expect(async () => {
      for await (const _c of streamOpenRouterChat({
        baseUrl: sTimeout.url,
        apiKey: 'sk-or-synthetic-secret',
        model: 'openai/gpt-4o',
        spendPolicy: validSpendPolicy,
        messages: [{ role: 'user', content: 'Hi' }],
        timeoutMs: 40,
      })) {
        // consume
      }
    }).rejects.toSatisfy((e: unknown) => e instanceof AiProviderError && e.code === 'TIMEOUT')
  })
})
