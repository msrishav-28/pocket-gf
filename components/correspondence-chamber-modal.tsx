'use client'

import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  type ArchetypeId,
  type CharacterRecord,
  type ConversationRecord,
  type GenerationAttemptRecord,
  type MemoryCategory,
  type MemoryRecord,
  type MessageRecord,
} from '@/lib/domain/contracts'
import { INTENSITY_TIERS } from '@/lib/characters-data'
import { ApiClientError, api, getPortraitAssetUrl, streamGeneration } from '@/lib/client/api'
import {
  AlertCircle,
  BookMarked,
  ChevronUp,
  Feather,
  History,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'

interface CorrespondenceChamberModalProps {
  isOpen: boolean
  isSubModalOpen?: boolean
  onClose: () => void
  character: CharacterRecord
  activeConversation: ConversationRecord | null
  conversationsCount: number
  memories: readonly MemoryRecord[]
  intensity: number
  onChangeIntensity: (level: number) => void
  scenarioTitle: string
  scenarioSetting: string
  userRole: string
  onEnsureConversation: () => Promise<ConversationRecord>
  onOpenHistoryDrawer: () => void
  onAddMemoryFromChat: (content: string, category?: MemoryCategory) => Promise<void>
  onGenerationSettled?: (conversationId: string) => void
  onClickSound: (pitch?: number) => void
}

const ARCHETYPE_LABEL_MAP: Record<ArchetypeId, string> = {
  traditional: 'Traditional',
  shy: 'Shy',
  outgoing: 'Outgoing',
  sexy: 'Sexy',
  seductive: 'Seductive',
  playful: 'Playful',
  horny: 'Horny',
  edgy: 'Edgy',
}

const QUICK_DIRECTIONS = [
  '*Step closer until our fingers brush and hold her gaze in the warm light.*',
  '*Pour two glasses, sit beside her, and ask what she was afraid to write down.*',
  '*Reach gently for her waist and whisper that the wait is finally over.*',
] as const

function getPortraitSrc(portrait: CharacterRecord['portrait']): string {
  if (portrait.kind === 'seed') {
    return `/images/char-${portrait.key}.png`
  }
  return getPortraitAssetUrl(portrait.assetId)
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',')
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  )
}

function mergeMessagesChronologically(
  existing: readonly MessageRecord[],
  incoming: readonly MessageRecord[],
): MessageRecord[] {
  const byId = new Map<string, MessageRecord>()
  for (const msg of existing) {
    byId.set(msg.id, msg)
  }
  for (const msg of incoming) {
    byId.set(msg.id, msg)
  }
  return Array.from(byId.values()).sort((a, b) => {
    const seqDiff = BigInt(a.sequence) - BigInt(b.sequence)
    if (seqDiff < 0n) return -1
    if (seqDiff > 0n) return 1
    return 0
  })
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Just now'
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function CorrespondenceChamberModal({
  isOpen,
  isSubModalOpen = false,
  onClose,
  character,
  activeConversation,
  conversationsCount,
  memories,
  intensity,
  onChangeIntensity,
  scenarioTitle,
  scenarioSetting,
  userRole,
  onEnsureConversation,
  onOpenHistoryDrawer,
  onAddMemoryFromChat,
  onGenerationSettled,
  onClickSound,
}: CorrespondenceChamberModalProps) {
  const headingId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const scrollEndRef = useRef<HTMLDivElement | null>(null)

  const [loadedConversationId, setLoadedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<MessageRecord[]>([])
  const [messagesNextCursor, setMessagesNextCursor] = useState<string | null>(null)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [threadError, setThreadError] = useState<string | null>(null)

  const [activeAttempt, setActiveAttempt] = useState<GenerationAttemptRecord | null>(null)
  const [streamingText, setStreamingText] = useState('')
  const [streamError, setStreamError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const [inputValue, setInputValue] = useState('')
  const [memorizedIds, setMemorizedIds] = useState<Record<string, true>>({})
  const [memorizingId, setMemorizingId] = useState<string | null>(null)
  const [memorizeError, setMemorizeError] = useState<string | null>(null)

  // Strict (conversationId, attemptId) binding refs (CR-006)
  const isMountedRef = useRef(true)
  const isOpenRef = useRef(isOpen)
  const activeConversationIdRef = useRef<string | null>(activeConversation?.id ?? null)
  const activeAttemptIdRef = useRef<string | null>(null)
  const streamAbortRef = useRef<AbortController | null>(null)
  const loadAbortRef = useRef<AbortController | null>(null)
  const onClickSoundRef = useRef(onClickSound)
  const onGenerationSettledRef = useRef(onGenerationSettled)

  useEffect(() => {
    onClickSoundRef.current = onClickSound
    onGenerationSettledRef.current = onGenerationSettled
  }, [onClickSound, onGenerationSettled])

  // Idempotency key preserved across network errors prior to 202 Accepted
  const pendingRequestRef = useRef<{
    conversationId: string
    content: string
    clientRequestId: string
  } | null>(null)

  const conversationId = activeConversation?.id ?? null

  useEffect(() => {
    isOpenRef.current = isOpen
    activeConversationIdRef.current = conversationId
    activeAttemptIdRef.current = activeAttempt?.id ?? null
  }, [isOpen, conversationId, activeAttempt?.id])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      streamAbortRef.current?.abort()
      loadAbortRef.current?.abort()
    }
  }, [])

  const abortActiveStream = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort()
      streamAbortRef.current = null
    }
  }, [])

  const attachStream = useCallback(
    async (conversationId: string, attemptId: string) => {
      abortActiveStream()
      const controller = new AbortController()
      streamAbortRef.current = controller
      activeAttemptIdRef.current = attemptId

      const isBound = (): boolean =>
        isMountedRef.current &&
        isOpenRef.current &&
        activeConversationIdRef.current === conversationId &&
        activeAttemptIdRef.current === attemptId &&
        !controller.signal.aborted

      try {
        await streamGeneration({
          conversationId,
          attemptId,
          signal: controller.signal,
          onSnapshot: ({ attempt }) => {
            if (!isBound()) return
            setActiveAttempt(attempt)
            setStreamingText(attempt.partialContent)
          },
          onDelta: ({ attemptId: deltaAttemptId, delta, status }) => {
            if (!isBound() || deltaAttemptId !== attemptId) return
            setStreamingText((prev) => prev + delta)
            setActiveAttempt((prev) =>
              prev && prev.id === attemptId ? { ...prev, status } : prev,
            )
          },
          onCompleted: ({ assistantMessage }) => {
            if (!isBound()) return
            onClickSoundRef.current(0.95)
            if (assistantMessage) {
              setMessages((prev) => mergeMessagesChronologically(prev, [assistantMessage]))
            }
            setActiveAttempt(null)
            activeAttemptIdRef.current = null
            setStreamingText('')
            setStreamError(null)
            onGenerationSettledRef.current?.(conversationId)
          },
          onFailed: ({ attempt, errorMessage }) => {
            if (!isBound()) return
            if (attempt) {
              setActiveAttempt(attempt)
              setStreamingText(attempt.partialContent)
              setStreamError(attempt.errorMessage ?? errorMessage ?? 'Generation failed.')
            } else {
              setActiveAttempt((prev) =>
                prev && prev.id === attemptId
                  ? { ...prev, status: 'failed', errorMessage: errorMessage ?? 'Generation failed.' }
                  : prev,
              )
              setStreamError(errorMessage ?? 'Generation failed.')
            }
          },
        })
      } catch (error: unknown) {
        if (isAbortError(error) || !isBound()) return

        // Reconcile authoritative state from server if the SSE connection dropped unexpectedly
        try {
          const statusRes = await api.getGenerationAttempt(
            conversationId,
            attemptId,
            controller.signal,
          )
          if (!isBound()) return
          const serverAttempt = statusRes.attempt
          if (serverAttempt.status === 'completed') {
            if (statusRes.assistantMessage) {
              const completedMessage = statusRes.assistantMessage
              setMessages((prev) => mergeMessagesChronologically(prev, [completedMessage]))
            }
            setActiveAttempt(null)
            activeAttemptIdRef.current = null
            setStreamingText('')
            setStreamError(null)
            onGenerationSettledRef.current?.(conversationId)
          } else if (
            serverAttempt.status === 'failed' ||
            serverAttempt.status === 'interrupted' ||
            serverAttempt.status === 'cancelled'
          ) {
            setActiveAttempt(serverAttempt)
            setStreamingText(serverAttempt.partialContent)
            setStreamError(
              serverAttempt.errorMessage ??
                (serverAttempt.status === 'interrupted'
                  ? 'Reply was interrupted before completion.'
                  : 'Reply failed.'),
            )
          } else {
            setActiveAttempt(serverAttempt)
            setStreamingText(serverAttempt.partialContent)
            setStreamError(
              error instanceof Error
                ? `${error.message} Reopen or reconnect to continue streaming.`
                : 'Stream connection interrupted.',
            )
          }
        } catch (pollError: unknown) {
          if (isAbortError(pollError) || !isBound()) return
          setStreamError(
            error instanceof Error ? error.message : 'Lost connection to generation stream.',
          )
        }
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null
        }
      }
    },
    [abortActiveStream],
  )

  // Load persisted messages and recover active/failed generation state on open or conversation switch
  useEffect(() => {
    abortActiveStream()
    loadAbortRef.current?.abort()

    if (!isOpen || !conversationId) {
      return
    }

    const controller = new AbortController()
    loadAbortRef.current = controller

    void (async () => {
      try {
        const [detailRes, messagesRes] = await Promise.all([
          api.getConversation(conversationId, controller.signal),
          api.listMessages(conversationId, { limit: 30, signal: controller.signal }),
        ])

        if (
          !isMountedRef.current ||
          !isOpenRef.current ||
          activeConversationIdRef.current !== conversationId ||
          controller.signal.aborted
        ) {
          return
        }

        setLoadedConversationId(conversationId)
        setMessages(messagesRes.items)
        setMessagesNextCursor(messagesRes.nextCursor)
        setThreadError(null)
        setSendError(null)
        setMemorizeError(null)
        setActiveAttempt(null)
        activeAttemptIdRef.current = null
        setStreamingText('')
        setStreamError(null)

        const latest = detailRes.latestAttempt
        if (!latest) return

        if (latest.status === 'queued' || latest.status === 'streaming') {
          setActiveAttempt(latest)
          activeAttemptIdRef.current = latest.id
          setStreamingText(latest.partialContent)
          void attachStream(conversationId, latest.id)
        } else if (latest.status === 'failed' || latest.status === 'interrupted') {
          setActiveAttempt(latest)
          activeAttemptIdRef.current = latest.id
          setStreamingText(latest.partialContent)
          setStreamError(
            latest.errorMessage ??
              (latest.status === 'interrupted'
                ? 'This reply was interrupted before finishing.'
                : 'This reply could not be completed.'),
          )
        } else if (latest.status === 'completed' && latest.assistantMessageId) {
          const alreadyPresent = messagesRes.items.some((m) => m.id === latest.assistantMessageId)
          if (!alreadyPresent) {
            const attemptRes = await api.getGenerationAttempt(
              conversationId,
              latest.id,
              controller.signal,
            )
            if (
              !isMountedRef.current ||
              activeConversationIdRef.current !== conversationId ||
              controller.signal.aborted
            ) {
              return
            }
            if (attemptRes.assistantMessage) {
              const recovered = attemptRes.assistantMessage
              setMessages((prev) => mergeMessagesChronologically(prev, [recovered]))
            }
          }
        }
      } catch (error: unknown) {
        if (isAbortError(error) || controller.signal.aborted) return
        if (!isMountedRef.current || activeConversationIdRef.current !== conversationId) return
        setLoadedConversationId(conversationId)
        setMessages([])
        setMessagesNextCursor(null)
        setThreadError(
          error instanceof Error ? error.message : 'Unable to load conversation messages.',
        )
      }
    })()

    return () => {
      controller.abort()
      abortActiveStream()
    }
  }, [isOpen, conversationId, abortActiveStream, attachStream])

  // Accessibility: Escape close, focus trap, focus restoration, and body scroll lock (CR-026)
  useEffect(() => {
    if (!isOpen) return

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus()
    })

    return () => {
      window.cancelAnimationFrame(focusTimer)
      document.body.style.overflow = prevOverflow
      previousFocusRef.current?.focus()
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || isSubModalOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = getFocusableElements(dialogRef.current)
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const activeEl = document.activeElement
        if (!activeEl || !dialogRef.current.contains(activeEl)) {
          event.preventDefault()
          ;(event.shiftKey ? last : first).focus()
          return
        }
        if (event.shiftKey && activeEl === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && activeEl === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isSubModalOpen, onClose])

  const isThreadSynced = Boolean(conversationId && loadedConversationId === conversationId)
  const visibleMessages = isThreadSynced ? messages : []
  const visibleMessagesNextCursor = isThreadSynced ? messagesNextCursor : null
  const visibleActiveAttempt = isThreadSynced ? activeAttempt : null
  const visibleStreamingText = isThreadSynced ? streamingText : ''
  const visibleStreamError = isThreadSynced ? streamError : null
  const visibleThreadError = isThreadSynced ? threadError : null
  const isLoadingThread = Boolean(isOpen && conversationId && !isThreadSynced)

  useEffect(() => {
    if (!isOpen) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scrollEndRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' })
  }, [isOpen, visibleMessages.length, visibleStreamingText, visibleActiveAttempt?.status])

  const isGenerationInFlight =
    visibleActiveAttempt?.status === 'queued' || visibleActiveAttempt?.status === 'streaming'

  const handleLoadOlderMessages = async () => {
    if (!conversationId || !visibleMessagesNextCursor || isLoadingOlder) return
    setIsLoadingOlder(true)
    setThreadError(null)
    try {
      const page = await api.listMessages(conversationId, {
        limit: 30,
        before: visibleMessagesNextCursor,
      })
      if (!isMountedRef.current || activeConversationIdRef.current !== conversationId) return
      setMessages((prev) => mergeMessagesChronologically(page.items, prev))
      setMessagesNextCursor(page.nextCursor)
    } catch (error: unknown) {
      if (!isMountedRef.current || activeConversationIdRef.current !== conversationId) return
      setThreadError(error instanceof Error ? error.message : 'Unable to load earlier messages.')
    } finally {
      if (isMountedRef.current) {
        setIsLoadingOlder(false)
      }
    }
  }

  const handleSendMessage = async (customText?: string) => {
    const content = (customText ?? inputValue).trim()
    if (!content || isSending || isGenerationInFlight || isRetrying) return

    setSendError(null)
    setStreamError(null)
    setIsSending(true)
    onClickSound(1.12)

    try {
      const targetConversation = activeConversation ?? (await onEnsureConversation())
      const targetId = targetConversation.id

      const reusedKey =
        pendingRequestRef.current &&
        pendingRequestRef.current.conversationId === targetId &&
        pendingRequestRef.current.content === content
          ? pendingRequestRef.current.clientRequestId
          : crypto.randomUUID()

      pendingRequestRef.current = {
        conversationId: targetId,
        content,
        clientRequestId: reusedKey,
      }

      const response = await api.sendMessage(targetId, {
        clientRequestId: reusedKey,
        content,
      })

      pendingRequestRef.current = null
      if (!customText) {
        setInputValue('')
      }

      if (!isMountedRef.current || !isOpenRef.current) return
      if (activeConversationIdRef.current && activeConversationIdRef.current !== targetId) {
        return
      }
      activeConversationIdRef.current = targetId

      setLoadedConversationId(targetId)
      setMessages((prev) =>
        mergeMessagesChronologically(loadedConversationId === targetId ? prev : [], [
          response.userMessage,
        ]),
      )
      setActiveAttempt(response.attempt)
      activeAttemptIdRef.current = response.attempt.id
      setStreamingText(response.attempt.partialContent)

      if (
        response.attempt.status === 'queued' ||
        response.attempt.status === 'streaming'
      ) {
        void attachStream(targetId, response.attempt.id)
      } else if (response.attempt.status === 'completed') {
        const statusRes = await api.getGenerationAttempt(targetId, response.attempt.id)
        if (statusRes.assistantMessage) {
          const msg = statusRes.assistantMessage
          setMessages((prev) => mergeMessagesChronologically(prev, [msg]))
        }
        setActiveAttempt(null)
        activeAttemptIdRef.current = null
        setStreamingText('')
      } else if (
        response.attempt.status === 'failed' ||
        response.attempt.status === 'interrupted'
      ) {
        setStreamError(response.attempt.errorMessage ?? 'Reply could not be completed.')
      }
    } catch (error: unknown) {
      if (!isMountedRef.current) return
      const message =
        error instanceof ApiClientError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Failed to send message.'
      setSendError(message)
    } finally {
      if (isMountedRef.current) {
        setIsSending(false)
      }
    }
  }

  const handleRetryAttempt = async () => {
    if (
      !conversationId ||
      !activeAttempt ||
      isRetrying ||
      isSending ||
      isGenerationInFlight
    ) {
      return
    }
    if (activeAttempt.status !== 'failed' && activeAttempt.status !== 'interrupted') {
      return
    }

    setIsRetrying(true)
    setStreamError(null)
    setSendError(null)
    onClickSound(1.05)

    try {
      const { attempt } = await api.retryGenerationAttempt(conversationId, activeAttempt.id)
      if (
        !isMountedRef.current ||
        !isOpenRef.current ||
        activeConversationIdRef.current !== conversationId
      ) {
        return
      }
      setActiveAttempt(attempt)
      activeAttemptIdRef.current = attempt.id
      setStreamingText(attempt.partialContent)
      void attachStream(conversationId, attempt.id)
    } catch (error: unknown) {
      if (!isMountedRef.current || activeConversationIdRef.current !== conversationId) return
      setStreamError(
        error instanceof Error ? error.message : 'Unable to retry generation.',
      )
    } finally {
      if (isMountedRef.current) {
        setIsRetrying(false)
      }
    }
  }

  const handleReconnectStream = () => {
    if (!conversationId || !activeAttempt) return
    setStreamError(null)
    void attachStream(conversationId, activeAttempt.id)
  }

  const handleCommitToMemory = async (msgId: string, text: string) => {
    if (memorizedIds[msgId] || memorizingId) return
    setMemorizingId(msgId)
    setMemorizeError(null)
    onClickSound(1.25)

    const cleanExcerpt =
      text.replace(/\*/g, '').slice(0, 155) + (text.length > 155 ? '...' : '')

    try {
      await onAddMemoryFromChat(cleanExcerpt, 'Recent Episode')
      if (!isMountedRef.current) return
      setMemorizedIds((prev) => ({ ...prev, [msgId]: true }))
    } catch (error: unknown) {
      if (!isMountedRef.current) return
      setMemorizeError(
        error instanceof Error ? error.message : 'Unable to save moment into memory.',
      )
    } finally {
      if (isMountedRef.current) {
        setMemorizingId(null)
      }
    }
  }

  if (!isOpen) return null

  const activeTier =
    INTENSITY_TIERS.find((t) => t.level === intensity) || INTENSITY_TIERS[2]
  const firstName = character.name.split(' ')[0] || character.name
  const canRetryAttempt =
    visibleActiveAttempt &&
    (visibleActiveAttempt.status === 'failed' || visibleActiveAttempt.status === 'interrupted')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--surface-overlay)] p-0 backdrop-blur-md sm:p-4 md:p-8"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubModalOpen) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        inert={isSubModalOpen ? true : undefined}
        className="relative flex h-[100dvh] w-full max-w-[1200px] flex-col overflow-hidden rounded-none border border-[var(--border-accent)] bg-[var(--surface-canvas)] text-[var(--ink-body)] transition-colors duration-300 sm:h-[92vh] sm:rounded-[48px] lg:flex-row lg:rounded-[90px]"
      >
        {/* LEFT SIDEBAR: Portrait, Active Stage, Intensity & Pinned Memories */}
        <aside className="no-scrollbar hidden w-[380px] shrink-0 flex-col justify-between overflow-y-auto border-r border-[var(--border-subtle)] p-[40px] lg:flex">
          <div className="flex flex-col gap-[24px]">
            {/* Portrait in 90px Vessel */}
            <div className="shape-90 paper-fallback-canvas relative aspect-[4/4.6] w-full overflow-hidden">
              <img
                src={getPortraitSrc(character.portrait)}
                alt={character.name}
                className="h-full w-full object-cover object-center"
              />
              <div className="plasmamorphic-blush-vessel absolute inset-x-[14px] bottom-[14px] rounded-[90px] px-[24px] py-[14px]">
                <span className="type-heading-sm block text-[var(--ink-heading)]">
                  {character.name}
                </span>
                <span className="type-body block text-[var(--ink-body)]">
                  {ARCHETYPE_LABEL_MAP[character.archetype]} · Age {character.age}
                </span>
              </div>
            </div>

            {/* Active Conversation Switcher */}
            <div className="flex flex-col gap-[10px]">
              <span className="type-body font-bold uppercase tracking-[0.06em] text-[var(--ink-heading)]">
                Active Thread
              </span>
              <p className="type-heading-sm text-[var(--ink-heading)]">
                {activeConversation ? activeConversation.title : `New Chapter with ${firstName}`}
              </p>
              <button
                type="button"
                onClick={onOpenHistoryDrawer}
                className="pill-button-outline w-full justify-center"
              >
                <History className="h-[18px] w-[18px]" />
                <span>Chapters ({conversationsCount})</span>
              </button>
            </div>

            {/* Active Scenario Stage */}
            <div className="flex flex-col gap-[8px]">
              <span className="type-body font-bold uppercase tracking-[0.06em] text-[var(--ink-heading)]">
                Staged Scenario
              </span>
              <h3 className="type-heading-sm text-[var(--ink-heading)]">{scenarioTitle}</h3>
              <p className="type-prose-letter italic text-[var(--ink-body)]">
                {scenarioSetting}
              </p>
              <p className="type-body mt-[6px] font-bold text-[var(--ink-heading)]">
                Your Role: {userRole}
              </p>
            </div>

            {/* Live Intensity Calibration inside Chamber */}
            <div className="flex flex-col gap-[11px]">
              <div className="flex items-center justify-between">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Intensity: Tier {activeTier.roman}
                </span>
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  {activeTier.title}
                </span>
              </div>
              <div className="flex gap-[8px]">
                {INTENSITY_TIERS.map((t) => (
                  <button
                    key={t.level}
                    type="button"
                    aria-pressed={t.level === intensity}
                    onClick={() => {
                      onClickSound(0.9 + t.level * 0.06)
                      onChangeIntensity(t.level)
                    }}
                    className={
                      t.level === intensity
                        ? 'flex-1 rounded-[300px] bg-[var(--accent-primary)] py-[6px] text-[18px] font-bold text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]'
                        : 'flex-1 rounded-[300px] border border-[var(--border-accent)] py-[6px] text-[18px] font-bold text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]'
                    }
                  >
                    {t.roman}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Long-Term Memories Bound to Context */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body flex items-center gap-[8px] font-bold text-[var(--ink-heading)]">
                <BookMarked className="h-[18px] w-[18px]" />
                <span>Active Memories ({memories.length})</span>
              </span>
              <div className="flex flex-col gap-[11px]">
                {memories.length === 0 ? (
                  <p className="type-prose-letter italic text-[var(--ink-muted)]">
                    This thread carries no memories yet.
                  </p>
                ) : (
                  memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      className="plasmamorphic-blush-vessel rounded-[28px] px-[20px] py-[14px]"
                    >
                      <span className="block text-[18px] font-bold text-[var(--ink-heading)]">
                        {m.category} {m.pinned ? '· Pinned' : ''}
                      </span>
                      <p className="type-prose-letter mt-[4px] italic text-[var(--ink-body)]">
                        &ldquo;{m.content}&rdquo;
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="editorial-link type-body mt-[24px] self-start font-bold"
          >
            ← Fold Letter &amp; Return to Salon
          </button>
        </aside>

        {/* RIGHT MAIN COLUMN: Unfolding Epistolary Correspondence */}
        <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
          {/* Chamber Top Bar (compact on mobile so transcript keeps >= 320px height) */}
          <div className="flex shrink-0 items-center justify-between gap-[12px] border-b border-[var(--border-subtle)] px-[18px] py-[12px] md:px-[48px] md:py-[20px]">
            <div className="flex min-w-0 items-center gap-[12px]">
              <img
                src={getPortraitSrc(character.portrait)}
                alt={character.name}
                className="h-[42px] w-[42px] shrink-0 rounded-[90px] object-cover lg:hidden"
              />
              <div className="min-w-0">
                <h2 id={headingId} className="type-heading-sm truncate text-[var(--ink-heading)]">
                  {character.name} — {activeConversation ? activeConversation.title : scenarioTitle}
                </h2>
                <p className="truncate text-[16px] font-semibold text-[var(--ink-muted)] md:text-[18px]">
                  Tier {activeTier.roman} ({activeTier.title}) · {scenarioTitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-[10px]">
              <button
                type="button"
                onClick={onOpenHistoryDrawer}
                aria-label="Open conversation chapters"
                className="inline-flex h-[42px] items-center gap-[8px] rounded-[300px] border border-[var(--border-accent)] px-[14px] text-[16px] font-bold text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:hidden"
              >
                <History className="h-[18px] w-[18px]" />
                <span>({conversationsCount})</span>
              </button>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close correspondence chamber"
                className="flex h-[42px] w-[42px] items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] md:h-[48px] md:w-[48px]"
              >
                <X className="h-[22px] w-[22px]" />
              </button>
            </div>
          </div>

          {/* Epistolary Message Stream (>= 320px guaranteed even on 390x844 mobile) */}
          <div className="no-scrollbar min-h-[320px] flex-1 space-y-[28px] overflow-y-auto px-[18px] py-[20px] md:space-y-[40px] md:px-[48px] md:py-[36px]">
            {visibleMessagesNextCursor && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={isLoadingOlder}
                  onClick={() => void handleLoadOlderMessages()}
                  className="pill-button-outline disabled:opacity-55"
                >
                  <ChevronUp className="h-[18px] w-[18px]" />
                  <span>
                    {isLoadingOlder ? 'Unsealing earlier letters…' : 'Load earlier letters'}
                  </span>
                </button>
              </div>
            )}

            {visibleThreadError && (
              <div
                role="alert"
                className="flex items-center gap-[10px] rounded-[28px] border border-[var(--border-accent)] bg-[var(--surface-raised)] px-[20px] py-[12px] text-[18px] font-semibold text-[var(--ink-body)]"
              >
                <AlertCircle className="h-[18px] w-[18px] shrink-0 text-[var(--ink-heading)]" />
                <span>{visibleThreadError}</span>
              </div>
            )}

            {memorizeError && (
              <div
                role="alert"
                className="flex items-center gap-[10px] rounded-[28px] border border-[var(--border-accent)] bg-[var(--surface-raised)] px-[20px] py-[12px] text-[17px] font-semibold text-[var(--ink-body)]"
              >
                <AlertCircle className="h-[18px] w-[18px] shrink-0 text-[var(--ink-heading)]" />
                <span>{memorizeError}</span>
              </div>
            )}

            {/* Opening invitation letter when thread has no messages yet */}
            {!isLoadingThread && visibleMessages.length === 0 && (
              <div className="flex flex-col items-start">
                <div className="mb-[8px] flex items-center gap-[11px]">
                  <span className="type-body font-bold text-[var(--ink-heading)]">
                    {character.name}
                  </span>
                  <span className="type-body text-[var(--ink-muted)]">
                    · Opening Letter · {character.profile.hour}
                  </span>
                </div>
                <div className="plasmamorphic-blush-vessel max-w-[680px] rounded-[36px] p-[24px] text-[var(--ink-body)] md:rounded-[48px] md:p-[40px]">
                  <div className="space-y-[15px] whitespace-pre-line">
                    {character.profile.openingMessage.split('\n\n').map((para, i) => {
                      const isAction =
                        para.trim().startsWith('*') && para.trim().endsWith('*')
                      return (
                        <p
                          key={i}
                          className={
                            isAction
                              ? 'type-prose-letter italic text-[var(--ink-body)]'
                              : 'type-body text-[var(--ink-body)]'
                          }
                        >
                          {para.replace(/\*/g, '')}
                        </p>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {isLoadingThread && visibleMessages.length === 0 && (
              <div className="plasmamorphic-blush-vessel inline-flex items-center gap-[11px] rounded-[300px] px-[24px] py-[12px]">
                <Feather className="h-[18px] w-[18px] text-[var(--ink-heading)]" />
                <span className="type-prose-letter italic text-[var(--ink-body)]">
                  Unsealing correspondence ledger…
                </span>
              </div>
            )}

            {visibleMessages.map((msg) => {
              const isMuse = msg.role === 'assistant'
              const isMemorized = Boolean(memorizedIds[msg.id])
              const isMemorizingThis = memorizingId === msg.id
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMuse ? 'items-start' : 'items-end'}`}
                >
                  <div className="mb-[8px] flex items-center gap-[11px]">
                    <span className="type-body font-bold text-[var(--ink-heading)]">
                      {isMuse ? character.name : `You (${userRole})`}
                    </span>
                    <span className="type-body text-[var(--ink-muted)]">
                      · {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>

                  <div
                    className={`max-w-[680px] rounded-[36px] p-[24px] md:rounded-[48px] md:p-[40px] ${
                      isMuse
                        ? 'plasmamorphic-blush-vessel text-[var(--ink-body)]'
                        : 'bg-[var(--accent-primary)] text-[var(--ink-on-accent)]'
                    }`}
                  >
                    <div className="space-y-[15px] whitespace-pre-line">
                      {msg.content.split('\n\n').map((para, i) => {
                        const isAction =
                          para.trim().startsWith('*') && para.trim().endsWith('*')
                        return (
                          <p
                            key={i}
                            className={
                              isAction
                                ? `type-prose-letter italic ${
                                    isMuse ? 'text-[var(--ink-body)]' : 'text-[var(--ink-on-accent)]/90'
                                  }`
                                : `type-body ${
                                    isMuse ? 'text-[var(--ink-body)]' : 'text-[var(--ink-on-accent)]'
                                  }`
                            }
                          >
                            {para.replace(/\*/g, '')}
                          </p>
                        )
                      })}
                    </div>

                    {/* Commit Moment to Long-Term Memory Action */}
                    {activeConversation && (
                      <div className="mt-[20px] flex items-center justify-end">
                        <button
                          type="button"
                          disabled={isMemorized || isMemorizingThis}
                          onClick={() => void handleCommitToMemory(msg.id, msg.content)}
                          className={`inline-flex items-center gap-[8px] text-[18px] font-bold underline decoration-[1.5px] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-75 ${
                            isMuse
                              ? 'text-[var(--ink-heading)] focus-visible:outline-[var(--focus-ring)]'
                              : 'text-[var(--ink-on-accent)] focus-visible:outline-[var(--ink-on-accent)]'
                          }`}
                        >
                          <BookMarked className="h-[16px] w-[16px]" />
                          <span>
                            {isMemorized
                              ? 'Sealed in Long-Term Memory'
                              : isMemorizingThis
                                ? 'Inscribing…'
                                : 'Inscribe Moment into Memory'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Live Streaming / Recovery Bubble bound strictly to (conversationId, attemptId) */}
            {visibleActiveAttempt && (
              <div className="flex flex-col items-start">
                <div className="mb-[8px] flex items-center gap-[11px]">
                  <span className="type-body font-bold text-[var(--ink-heading)]">
                    {character.name}
                  </span>
                  <span className="type-body text-[var(--ink-muted)]">
                    ·{' '}
                    {visibleActiveAttempt.status === 'queued'
                      ? 'Preparing pen…'
                      : visibleActiveAttempt.status === 'streaming'
                        ? 'Writing live…'
                        : visibleActiveAttempt.status === 'interrupted'
                          ? 'Interrupted'
                          : 'Could not complete'}
                  </span>
                </div>

                {visibleStreamingText ? (
                  <div className="plasmamorphic-blush-vessel max-w-[680px] rounded-[36px] p-[24px] text-[var(--ink-body)] md:rounded-[48px] md:p-[40px]">
                    <p className="type-body whitespace-pre-line text-[var(--ink-body)]">
                      {visibleStreamingText}
                    </p>
                  </div>
                ) : isGenerationInFlight ? (
                  <div className="plasmamorphic-blush-vessel inline-flex items-center gap-[11px] rounded-[300px] px-[24px] py-[12px]">
                    <Feather className="h-[18px] w-[18px] animate-bounce text-[var(--ink-heading)]" />
                    <span className="type-prose-letter italic text-[var(--ink-body)]">
                      {firstName} is dipping her pen in coral ink…
                    </span>
                  </div>
                ) : null}

                {(visibleStreamError || canRetryAttempt) && (
                  <div
                    role="alert"
                    className="mt-[12px] flex flex-wrap items-center justify-between gap-[12px] rounded-[28px] border border-[var(--border-accent)] bg-[var(--surface-raised)] px-[20px] py-[12px] text-[var(--ink-body)]"
                  >
                    <div className="flex items-center gap-[10px]">
                      <AlertCircle className="h-[18px] w-[18px] shrink-0 text-[var(--ink-heading)]" />
                      <span className="text-[17px] font-semibold">
                        {visibleStreamError ||
                          visibleActiveAttempt.errorMessage ||
                          'Reply was interrupted before finishing.'}
                      </span>
                    </div>

                    {canRetryAttempt ? (
                      <button
                        type="button"
                        disabled={isRetrying}
                        onClick={() => void handleRetryAttempt()}
                        className="pill-button-coral disabled:opacity-60"
                      >
                        <RotateCcw className="h-[17px] w-[17px]" />
                        <span>{isRetrying ? 'Retrying…' : 'Retry Reply'}</span>
                      </button>
                    ) : isGenerationInFlight ? (
                      <button
                        type="button"
                        onClick={handleReconnectStream}
                        className="pill-button-outline"
                      >
                        <span>Reconnect Stream</span>
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Bottom Composer Bar (compact mobile spacing) */}
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-header)] px-[16px] py-[12px] backdrop-blur-md md:px-[48px] md:py-[20px]">
            {sendError && (
              <div
                role="alert"
                className="mb-[10px] flex items-center gap-[8px] rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-raised)] px-[16px] py-[8px] text-[16px] font-semibold text-[var(--ink-body)]"
              >
                <AlertCircle className="h-[17px] w-[17px] shrink-0 text-[var(--ink-heading)]" />
                <span>{sendError}</span>
              </div>
            )}

            {/* Quick Atmospheric Prompts — single scrollable line on mobile */}
            <div className="no-scrollbar mb-[10px] flex flex-nowrap gap-[8px] overflow-x-auto pb-[2px] md:mb-[12px] md:flex-wrap">
              {QUICK_DIRECTIONS.map((dir, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={isSending || isGenerationInFlight || isRetrying}
                  onClick={() => void handleSendMessage(dir)}
                  className="plasmamorphic-blush-vessel shrink-0 whitespace-nowrap rounded-[300px] px-[16px] py-[5px] font-prose-clarkson italic text-[16px] text-[var(--ink-body)] transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50 md:whitespace-normal md:text-[18px]"
                >
                  {dir.replace(/\*/g, '')}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleSendMessage()
              }}
              className="flex items-end gap-[10px]"
            >
              <textarea
                rows={2}
                value={inputValue}
                disabled={isSending || isGenerationInFlight || isRetrying}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault()
                    void handleSendMessage()
                  }
                }}
                placeholder={`Write to ${firstName} (use *asterisks* for physical actions)...`}
                className="no-scrollbar min-h-[54px] max-h-[120px] flex-1 resize-none rounded-[28px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] text-[18px] leading-[1.4] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isSending || isGenerationInFlight || isRetrying || !inputValue.trim()}
                className="pill-button-coral shrink-0 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Send className="h-[18px] w-[18px]" />
                <span className="hidden sm:inline">
                  {isSending ? 'Sealing…' : isGenerationInFlight ? 'Replying…' : 'Send Letter'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
