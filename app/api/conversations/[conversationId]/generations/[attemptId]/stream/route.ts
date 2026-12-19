import { requireOwnerSession } from '../../../../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../../../../lib/data/pool.ts'
import { GenerationRepo } from '../../../../../../../lib/data/repositories/generation-repo.ts'
import { MessageRepo } from '../../../../../../../lib/data/repositories/message-repo.ts'
import { DomainError, IdSchema, parseInput, type GenerationAttemptRecord } from '../../../../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../../../../lib/http/errors.ts'

export const maxDuration = 240
export const dynamic = 'force-dynamic'

const POLL_INTERVAL_MS = 200
const KEEPALIVE_INTERVAL_MS = 10_000

interface RouteContext {
  params: Promise<{ conversationId: string; attemptId: string }>
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function isTerminalStatus(status: GenerationAttemptRecord['status']): boolean {
  return status === 'completed' || status === 'failed' || status === 'interrupted' || status === 'cancelled'
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const session = await requireOwnerSession(request)
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const { conversationId: rawConversationId, attemptId: rawAttemptId } = await context.params
    const conversationId = parseInput(IdSchema, rawConversationId)
    const attemptId = parseInput(IdSchema, rawAttemptId)

    await GenerationRepo.expireStaleLeases(pool, session.ownerId, conversationId)
    const initial = await GenerationRepo.getById(pool, session.ownerId, conversationId, attemptId)
    if (!initial) {
      throw new DomainError('NOT_FOUND', 'Generation attempt not found.')
    }

    let closed = false
    let pollTimer: ReturnType<typeof setTimeout> | null = null
    const encoder = new TextEncoder()

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const cleanup = () => {
          closed = true
          if (pollTimer !== null) {
            clearTimeout(pollTimer)
            pollTimer = null
          }
          request.signal.removeEventListener('abort', onAbort)
        }

        const closeSafely = () => {
          if (closed) return
          cleanup()
          try {
            controller.close()
          } catch {
            // Stream controller already closed.
          }
        }

        const onAbort = () => {
          closeSafely()
        }

        request.signal.addEventListener('abort', onAbort, { once: true })
        if (request.signal.aborted) {
          closeSafely()
          return
        }

        const emitTerminal = async (attempt: GenerationAttemptRecord) => {
          if (closed) return
          if (attempt.status === 'completed') {
            const assistantMessage = attempt.assistantMessageId
              ? await MessageRepo.getById(pool, session.ownerId, attempt.assistantMessageId)
              : null
            controller.enqueue(encodeSseEvent('completed', { attempt, assistantMessage }))
          } else {
            controller.enqueue(encodeSseEvent('failed', { attempt }))
          }
          closeSafely()
        }

        try {
          let sentOffset = initial.partialContent.length
          controller.enqueue(encodeSseEvent('snapshot', { attempt: initial, offset: sentOffset }))

          if (isTerminalStatus(initial.status)) {
            await emitTerminal(initial)
            return
          }

          let lastActivityMs = Date.now()

          const poll = async () => {
            if (closed || request.signal.aborted) {
              closeSafely()
              return
            }

            try {
              await GenerationRepo.expireStaleLeases(pool, session.ownerId, conversationId)
              const current = await GenerationRepo.getById(pool, session.ownerId, conversationId, attemptId)
              if (closed) return

              if (!current) {
                controller.enqueue(
                  encodeSseEvent('failed', {
                    errorCode: 'DELETED',
                    errorMessage: 'Conversation or generation attempt was deleted.',
                  }),
                )
                closeSafely()
                return
              }

              if (current.partialContent.length > sentOffset) {
                const delta = current.partialContent.slice(sentOffset)
                sentOffset = current.partialContent.length
                controller.enqueue(
                  encodeSseEvent('delta', {
                    attemptId: current.id,
                    delta,
                    offset: sentOffset,
                    status: current.status,
                  }),
                )
                lastActivityMs = Date.now()
              }

              if (isTerminalStatus(current.status)) {
                await emitTerminal(current)
                return
              }

              const nowMs = Date.now()
              if (nowMs - lastActivityMs >= KEEPALIVE_INTERVAL_MS) {
                controller.enqueue(encoder.encode(': keepalive\n\n'))
                lastActivityMs = nowMs
              }

              pollTimer = setTimeout(() => {
                void poll()
              }, POLL_INTERVAL_MS)
            } catch {
              if (!closed) {
                controller.enqueue(
                  encodeSseEvent('failed', {
                    errorCode: 'PROVIDER_UNAVAILABLE',
                    errorMessage: 'Failed while streaming generation progress.',
                  }),
                )
                closeSafely()
              }
            }
          }

          pollTimer = setTimeout(() => {
            void poll()
          }, POLL_INTERVAL_MS)
        } catch {
          closeSafely()
        }
      },
      cancel() {
        closed = true
        if (pollTimer !== null) {
          clearTimeout(pollTimer)
          pollTimer = null
        }
      },
    })

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'private, no-store, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return toErrorResponse(error)
  }
}
