'use client'

import React from 'react'
import { Check, Sparkles, X } from 'lucide-react'
import type { MemorySuggestionRecord } from '@/lib/domain/contracts'

export interface MemorySuggestionsPanelProps {
  conversationTitle: string
  suggestions: readonly MemorySuggestionRecord[]
  isGenerating: boolean
  errorMessage?: string | null
  onRequestSuggestions: () => void
  onApprove: (suggestionId: string) => void
  onReject: (suggestionId: string) => void
  busySuggestionId?: string | null
}

export function MemorySuggestionsPanel({
  conversationTitle,
  suggestions,
  isGenerating,
  errorMessage,
  onRequestSuggestions,
  onApprove,
  onReject,
  busySuggestionId = null,
}: MemorySuggestionsPanelProps) {
  const pendingSuggestions = suggestions.filter((item) => item.status === 'pending')
  const reviewedCount = suggestions.length - pendingSuggestions.length

  return (
    <div className="plasmamorphic-midnight-vessel min-w-0 rounded-[48px] p-[28px] text-[var(--plate-text)] md:p-[40px]">
      <div className="flex flex-col justify-between gap-[18px] md:flex-row md:items-center">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/10 px-[14px] py-[4px] font-body-nunito text-[15px] font-bold text-[var(--plate-text)]">
            <Sparkles aria-hidden="true" className="h-[15px] w-[15px] text-[var(--plate-accent)]" />
            <span>On-Demand Suggestion Queue · Not active until approved</span>
          </div>
          <h3 className="type-heading-sm mt-[12px] text-[var(--plate-text)]">
            Suggested memories for {conversationTitle}
          </h3>
          <p className="type-body mt-[6px] text-[var(--plate-muted)]">
            Proposals stay isolated in review and never enter the prompt unless you explicitly approve them.
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestSuggestions}
          disabled={isGenerating}
          className="pill-button-coral shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Sparkles aria-hidden="true" className="h-[18px] w-[18px]" />
          <span>{isGenerating ? 'Drafting suggestions…' : 'Suggest memories'}</span>
        </button>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-[18px] rounded-[24px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[18px] py-[12px] font-body-nunito text-[18px] font-semibold text-[var(--plate-text)]"
        >
          {errorMessage}
        </div>
      ) : null}

      {pendingSuggestions.length === 0 ? (
        <p className="mt-[22px] rounded-[28px] border border-dashed border-[var(--plate-border)] px-[20px] py-[18px] font-prose-clarkson italic text-[18px] text-[var(--plate-muted)]">
          No pending memory suggestions for this conversation.
          {reviewedCount > 0 ? ` (${reviewedCount} previously reviewed.)` : ''}
        </p>
      ) : (
        <ul className="mt-[22px] space-y-[14px]">
          {pendingSuggestions.map((suggestion) => {
            const isBusy = busySuggestionId === suggestion.id
            return (
              <li
                key={suggestion.id}
                className="rounded-[28px] border border-[var(--plate-border)] bg-[var(--plate-bg-elevated)]/70 p-[20px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-[10px]">
                  <div className="flex flex-wrap items-center gap-[8px]">
                    <span className="rounded-[300px] bg-[var(--accent-primary)] px-[12px] py-[3px] font-body-nunito text-[15px] font-bold text-[var(--ink-on-accent)]">
                      {suggestion.category}
                    </span>
                    <span className="rounded-[300px] border border-[var(--plate-border)] px-[12px] py-[3px] font-body-nunito text-[15px] font-semibold text-[var(--plate-text)]">
                      Pending — not active yet
                    </span>
                  </div>
                  <span className="font-body-nunito text-[16px] font-semibold text-[var(--plate-muted)]">
                    Resonance {suggestion.emotionalWeight}/100
                  </span>
                </div>

                <p className="mt-[12px] break-words [overflow-wrap:anywhere] font-prose-clarkson text-[18px] leading-[1.6] text-[var(--plate-text)]">
                  {suggestion.content}
                </p>

                <div className="mt-[16px] flex flex-wrap items-center justify-end gap-[10px]">
                  <button
                    type="button"
                    onClick={() => onReject(suggestion.id)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-border)] px-[20px] py-[8px] font-body-nunito text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--plate-text)] hover:text-[var(--plate-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X aria-hidden="true" className="h-[17px] w-[17px]" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApprove(suggestion.id)}
                    disabled={isBusy}
                    className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check aria-hidden="true" className="h-[17px] w-[17px]" />
                    <span>{isBusy ? 'Saving…' : 'Approve into Vault'}</span>
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
