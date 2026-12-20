'use client'

import React from 'react'
import { CharacterMuse } from '@/lib/characters-data'

interface AngledLetterInterludeProps {
  selectedCharacter: CharacterMuse
  onOpenCorrespondence: (character: CharacterMuse) => void
  onJumpToAtelier: () => void
}

export function AngledLetterInterlude({
  selectedCharacter,
  onOpenCorrespondence,
  onJumpToAtelier,
}: AngledLetterInterludeProps) {
  return (
    <div id="the-letter" className="relative z-10 w-full pt-[95px] md:pt-[144px]">
      {/* 1. ANGLED IMAGE BLEED (Strict DESIGN.md Component #2: 8-12 degree diagonal cut edge-to-edge) */}
      <div className="angled-bleed-both relative h-[520px] w-full overflow-hidden bg-[var(--surface-raised)] md:h-[680px]">
        <img
          src="/images/salon-bleed-1.png"
          alt="Warm golden-hour blush and coral marble bar at Maison du Désir with crystal glass"
          className="h-full w-full object-cover object-center transition-transform duration-1000 hover:scale-[1.03]"
        />
        {/* Subtle warm tungsten / midnight film wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[var(--accent-primary)]/20 via-transparent to-[var(--surface-canvas)]/15"
        />
      </div>

      {/* 2. LETTER SECTION (Strict DESIGN.md Component #3: Centered single column, max-width 640px, 144px top padding, 48px paragraph gaps) */}
      <section className="mx-auto max-w-[640px] px-6 pt-[95px] md:px-0 md:pt-[144px]">
        <div className="mb-[15px] inline-flex items-center gap-[11px]">
          <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[var(--accent-primary)]" />
          <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
            Chapter II · A Manifesto on Intimacy
          </span>
        </div>

        <h2 className="type-heading-sm text-[var(--ink-heading)]">
          Why we write on warm blush paper before the door is ever locked.
        </h2>

        {/* Unbroken column of Nunito Sans 18px/400 paragraphs with 48px vertical spacing */}
        <div className="mt-[48px] flex flex-col gap-[48px]">
          <p className="type-body text-[var(--ink-body)]">
            Intimacy is ruined by haste. When everything begins inside a sterile input box, desire
            has nowhere to gather weight—no scent of rain on terracotta, no catch in the zipper of
            a crimson silk dress, no trembling hesitation before a confession is finally spoken
            aloud.
          </p>

          <p className="type-body text-[var(--ink-body)]">
            Right now,{' '}
            <button
              type="button"
              onClick={() => onOpenCorrespondence(selectedCharacter)}
              className="editorial-link font-bold"
            >
              {selectedCharacter.name} ({selectedCharacter.epithet})
            </button>{' '}
            is waiting in {selectedCharacter.location.toLowerCase()} at {selectedCharacter.hour}.
            Her pulse, her vocabulary, and the way she reaches for you are shaped by the{' '}
            <button
              type="button"
              onClick={onJumpToAtelier}
              className="editorial-link font-bold"
            >
              scenario and intensity tier you stage below
            </button>
            , alongside every shared secret preserved in her long-term memory.
          </p>

          <p className="type-prose-letter italic text-[var(--ink-heading)]">
            &ldquo;{selectedCharacter.quote}&rdquo;
          </p>

          <div className="pt-[8px]">
            <button
              type="button"
              onClick={() => onOpenCorrespondence(selectedCharacter)}
              className="pill-button-coral"
            >
              <span>Answer {selectedCharacter.name.split(' ')[0]}&apos;s Letter</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. SIDE-BY-SIDE IMAGE PAIR (Strict DESIGN.md Component #6: 1:1 50/50 split, 11px column gap, warm lighting, no borders/captions) */}
      <div className="mx-auto mt-[95px] max-w-[1200px] px-6 md:mt-[144px] md:px-10">
        <div className="grid grid-cols-1 gap-[11px] md:grid-cols-2">
          <div className="aspect-[16/11] w-full overflow-hidden bg-[var(--surface-raised)]">
            <img
              src="/images/salon-bleed-2.png"
              alt="Sunlit rumpled blush-pink linen bedsheets with a wax-sealed love letter and espresso cup"
              className="h-full w-full object-cover object-center transition-transform duration-1000 hover:scale-105"
            />
          </div>
          <div className="aspect-[16/11] w-full overflow-hidden bg-[var(--surface-raised)]">
            <img
              src={selectedCharacter.portrait}
              alt={`${selectedCharacter.name} in warm golden-hour lighting`}
              className="h-full w-full object-cover object-center transition-transform duration-1000 hover:scale-105"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
