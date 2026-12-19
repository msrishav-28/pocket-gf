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
    <div className="plasmamorphic-midnight-vessel rounded-[48px] p-[28px] text-[#fce1e3] md:p-[40px]">
      <div className="flex flex-col justify-between gap-[18px] md:flex-row md:items-center">
        <div>
          <div className="inline-flex items-center gap-[8px] rounded-[300px] border border-[#fce1e3]/25 bg-[#fce1e3]/10 px-[14px] py-[4px] font-body-nunito text-[15px] font-bold text-[#fce1e3]">
            <Sparkles aria-hidden="true" className="h-[15px] w-[15px] text-[#db404f]" />
            <span>On-Demand Suggestion Queue · Not active until approved</span>
          </div>
          <h3 className="type-heading-sm mt-[12px] text-[#fce1e3]">
            Suggested memories for {conversationTitle}
          </h3>
          <p className="type-body mt-[6px] text-[#fce1e3]/80">
            Proposals stay isolated in review and never enter the prompt unless you explicitly approve them.
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestSuggestions}
          disabled={isGenerating}
          className="pill-button-coral shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fce1e3] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Sparkles aria-hidden="true" className="h-[18px] w-[18px]" />
          <span>{isGenerating ? 'Drafting suggestions…' : 'Suggest memories'}</span>
        </button>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-[18px] rounded-[24px] border border-[#db404f] bg-[#db404f]/20 px-[18px] py-[12px] font-body-nunito text-[18px] font-semibold text-[#fce1e3]"
        >
          {errorMessage}
        </div>
      ) : null}

      {pendingSuggestions.length === 0 ? (
        <p className="mt-[22px] rounded-[28px] border border-dashed border-[#fce1e3]/25 px-[20px] py-[18px] font-prose-clarkson italic text-[18px] text-[#fce1e3]/75">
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
                className="rounded-[28px] border border-[#fce1e3]/20 bg-[#fce1e3]/8 p-[20px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-[10px]">
                  <div className="flex flex-wrap items-center gap-[8px]">
                    <span className="rounded-[300px] bg-[#db404f] px-[12px] py-[3px] font-body-nunito text-[15px] font-bold text-[#ffffff]">
                      {suggestion.category}
                    </span>
                    <span className="rounded-[300px] border border-[#fce1e3]/30 px-[12px] py-[3px] font-body-nunito text-[15px] font-semibold text-[#fce1e3]">
                      Pending — not active yet
                    </span>
                  </div>
                  <span className="font-body-nunito text-[16px] font-semibold text-[#fce1e3]/80">
                    Resonance {suggestion.emotionalWeight}/100
                  </span>
                </div>

                <p className="mt-[12px] font-prose-clarkson text-[18px] leading-[1.6] text-[#fce1e3]">
                  {suggestion.content}
                </p>

                <div className="mt-[16px] flex flex-wrap items-center justify-end gap-[10px]">
                  <button
                    type="button"
                    onClick={() => onReject(suggestion.id)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-[8px] rounded-[300px] border border-[#fce1e3]/35 px-[20px] py-[8px] font-body-nunito text-[18px] font-bold text-[#fce1e3] transition-colors hover:bg-[#fce1e3] hover:text-[#0e1736] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fce1e3] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X aria-hidden="true" className="h-[17px] w-[17px]" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApprove(suggestion.id)}
                    disabled={isBusy}
                    className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fce1e3] disabled:cursor-not-allowed disabled:opacity-50"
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
