'use client'

import React, { useEffect, useId, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ChevronUp, MessageSquarePlus, Trash2, X } from 'lucide-react'
import type { ConversationRecord, MemoryDraft } from '@/lib/domain/contracts'

export interface CreateConversationOptions {
  title: string
  includeStarterMemories: boolean
}

export interface ConversationHistoryDrawerProps {
  isOpen: boolean
  characterName: string
  conversations: readonly ConversationRecord[]
  activeConversationId: string | null
  hasMore: boolean
  isLoadingMore: boolean
  onLoadMore: () => void
  onSelectConversation: (conversationId: string) => void
  onCreateConversation: (options: CreateConversationOptions) => unknown | Promise<unknown>
  onDeleteConversation: (conversationId: string) => void
  onClose: () => void
  starterMemoriesPreview?: readonly MemoryDraft[]
  isCreating?: boolean
  errorMessage?: string | null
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

function formatConversationTimestamp(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ConversationHistoryDrawer({
  isOpen,
  characterName,
  conversations,
  activeConversationId,
  hasMore,
  isLoadingMore,
  onLoadMore,
  onSelectConversation,
  onCreateConversation,
  onDeleteConversation,
  onClose,
  starterMemoriesPreview = [],
  isCreating = false,
  errorMessage = null,
}: ConversationHistoryDrawerProps) {
  const headingId = useId()
  const titleInputId = useId()
  const starterCheckboxId = useId()

  const drawerRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [includeStarterMemories, setIncludeStarterMemories] = useState(false)
  const [showStarterPreview, setShowStarterPreview] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus()
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }

      if (event.key === 'Tab' && drawerRef.current) {
        const focusable = getFocusableElements(drawerRef.current)
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const activeEl = document.activeElement
        if (!activeEl || !drawerRef.current.contains(activeEl)) {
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
    return () => {
      window.cancelAnimationFrame(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
      previousFocusRef.current?.focus()
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const firstName = characterName.split(' ')[0] || characterName
  const defaultTitle = `Evening with ${firstName}`

  const handleCreateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isCreating) return
    const resolvedTitle = newTitle.trim() || defaultTitle
    const created = await onCreateConversation({
      title: resolvedTitle,
      includeStarterMemories,
    })
    if (created !== null && created !== false) {
      setNewTitle('')
      setIncludeStarterMemories(false)
      setShowStarterPreview(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--surface-overlay)] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="no-scrollbar flex h-full w-full max-w-[480px] flex-col overflow-y-auto border-l border-[var(--border-accent)] bg-[var(--surface-canvas)] p-[24px] text-[var(--ink-body)] [scrollbar-width:none] [-ms-overflow-style:none] md:p-[36px] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex items-start justify-between gap-[15px] border-b border-[var(--border-subtle)] pb-[18px]">
          <div>
            <p className="font-body-nunito text-[18px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Correspondence Ledger
            </p>
            <h2 id={headingId} className="type-heading-sm mt-[4px] text-[var(--ink-heading)]">
              Threads with {firstName}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close conversation history drawer"
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[300px] border border-[var(--border-accent)] text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* New Conversation Form — fresh empty ledger by default */}
        <form
          onSubmit={handleCreateSubmit}
          className="mt-[20px] rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-input)] p-[20px]"
        >
          <div className="flex items-center gap-[8px]">
            <MessageSquarePlus aria-hidden="true" className="h-[18px] w-[18px] text-[var(--ink-heading)]" />
            <h3 className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
              Begin a new chapter
            </h3>
          </div>

          <label
            htmlFor={titleInputId}
            className="mt-[12px] block font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
          >
            Conversation title
          </label>
          <input
            id={titleInputId}
            type="text"
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            placeholder={defaultTitle}
            maxLength={200}
            className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[16px] py-[10px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          />

          <div className="mt-[14px] rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-input-soft)]/80 p-[14px]">
            <label htmlFor={starterCheckboxId} className="flex cursor-pointer items-start gap-[10px]">
              <input
                id={starterCheckboxId}
                type="checkbox"
                checked={includeStarterMemories}
                onChange={(event) => setIncludeStarterMemories(event.target.checked)}
                className="blush-checkbox mt-[4px] shrink-0"
              />
              <span className="font-body-nunito text-[18px] leading-[1.4] text-[var(--ink-body)]">
                Seed with <strong>Fictional starter context</strong>{' '}
                <span className="block text-[16px] text-[var(--ink-muted)]">
                  Off by default — new conversations begin as a clean slate unless checked.
                </span>
              </span>
            </label>

            {starterMemoriesPreview.length > 0 ? (
              <div className="mt-[10px]">
                <button
                  type="button"
                  onClick={() => setShowStarterPreview((prev) => !prev)}
                  aria-expanded={showStarterPreview}
                  className="inline-flex items-center gap-[6px] font-body-nunito text-[16px] font-bold text-[var(--ink-heading)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <BookOpen aria-hidden="true" className="h-[16px] w-[16px]" />
                  <span>
                    {showStarterPreview ? 'Hide' : 'Preview'} Fictional starter context ({starterMemoriesPreview.length})
                  </span>
                  {showStarterPreview ? (
                    <ChevronUp aria-hidden="true" className="h-[16px] w-[16px]" />
                  ) : (
                    <ChevronDown aria-hidden="true" className="h-[16px] w-[16px]" />
                  )}
                </button>

                {showStarterPreview ? (
                  <ul className="no-scrollbar mt-[10px] max-h-[160px] space-y-[8px] overflow-y-auto pr-[4px] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                    {starterMemoriesPreview.map((item, idx) => (
                      <li
                        key={`${item.category}-${idx}`}
                        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-[12px] py-[8px] text-[16px] leading-[1.4] text-[var(--ink-body)]"
                      >
                        <span className="font-bold text-[var(--ink-heading)]">{item.category}:</span> {item.content}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="pill-button-coral mt-[14px] w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreating ? 'Creating chapter…' : 'Start conversation'}
          </button>
        </form>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-[15px] rounded-[20px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[16px] py-[10px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {/* Existing Conversations List */}
        <div className="mt-[24px] flex-1">
          <div className="mb-[12px] flex items-center justify-between">
            <h3 className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
              Saved chapters ({conversations.length})
            </h3>
          </div>

          {conversations.length === 0 ? (
            <p className="rounded-[24px] border border-dashed border-[var(--border-accent)] p-[20px] font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
              No saved threads yet for {firstName}. Begin your first chapter above.
            </p>
          ) : (
            <ul className="space-y-[12px]">
              {conversations.map((conversation) => {
                const isActive = conversation.id === activeConversationId
                return (
                  <li
                    key={conversation.id}
                    className={`rounded-[24px] border p-[16px] transition-colors ${
                      isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--surface-input)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-raised)]/45 hover:border-[var(--accent-primary)]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-[10px]">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conversation.id)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                      >
                        <div className="flex items-center gap-[8px]">
                          <span className="truncate font-display-sansita text-[22px] leading-[1.2] text-[var(--ink-heading)]">
                            {conversation.title}
                          </span>
                          {isActive ? (
                            <span className="shrink-0 rounded-[300px] bg-[var(--accent-primary)] px-[10px] py-[2px] font-body-nunito text-[14px] font-bold text-[var(--ink-on-accent)]">
                              Active
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-[4px] truncate font-prose-clarkson italic text-[17px] text-[var(--ink-body)]">
                          {conversation.scene.title}
                        </p>
                        <p className="mt-[4px] font-body-nunito text-[15px] text-[var(--ink-muted)]">
                          Updated {formatConversationTimestamp(conversation.updatedAt)} · Intensity {conversation.scene.intensity}/5
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conversation.id)}
                        aria-label={`Delete conversation ${conversation.title}`}
                        className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[300px] border border-[var(--border-accent)] text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                      >
                        <Trash2 aria-hidden="true" className="h-[16px] w-[16px]" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {hasMore ? (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="pill-button-outline mt-[16px] w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoadingMore ? 'Loading earlier chapters…' : 'Load earlier conversations'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
