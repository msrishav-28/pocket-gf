'use client'

import React from 'react'
import { CharacterMuse } from '@/lib/characters-data'

interface EditorialFooterProps {
  characters: CharacterMuse[]
  onSelectAndOpen: (character: CharacterMuse) => void
}

export function EditorialFooter({
  characters,
  onSelectAndOpen,
}: EditorialFooterProps) {
  return (
    <footer className="relative z-10 mx-auto max-w-[1200px] px-6 pt-[95px] pb-[95px] md:px-10 md:pt-[144px]">
      <div className="flex flex-col justify-between gap-[48px] lg:flex-row lg:items-end">
        <div className="max-w-[640px]">
          <div className="mb-[24px] flex h-[48px] w-[48px] items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)]">
            <span className="font-display-sansita text-[22px]">MD</span>
          </div>

          <h2 className="type-display text-[var(--ink-heading)]">
            A love letter on blush paper, never sent until tonight.
          </h2>

          <p className="type-body mt-[28px] text-[var(--ink-body)]">
            Crafted with Sansita 700, Nunito Sans, and Clarkson/Lora literary serif on a
            living WebGL Blush Paper &amp; Midnight Crimson canvas.
          </p>
        </div>

        {/* Quick Index of All Eight Muses */}
        <div className="flex flex-col gap-[15px]">
          <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
            Direct Index of the Salon
          </span>
          <div className="flex flex-wrap gap-x-[24px] gap-y-[11px] max-w-[460px]">
            {characters.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectAndOpen(c)}
                className="editorial-link type-body font-bold"
              >
                {c.index} · {c.name} ({c.archetypeLabel})
              </button>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
