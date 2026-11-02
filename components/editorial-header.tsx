'use client'

import React from 'react'
import { Volume2, VolumeX, Sparkles, Feather, BookHeart } from 'lucide-react'
import { CharacterMuse } from '@/lib/characters-data'

interface EditorialHeaderProps {
  activeCharacter: CharacterMuse
  soundEnabled: boolean
  onToggleSound: () => void
  fluidityMode: 'silk' | 'subtle' | 'still'
  onCycleFluidity: () => void
  onOpenCorrespondence: (character: CharacterMuse) => void
  totalMemoriesCount: number
}

export function EditorialHeader({
  activeCharacter,
  soundEnabled,
  onToggleSound,
  fluidityMode,
  onCycleFluidity,
  onOpenCorrespondence,
  totalMemoriesCount,
}: EditorialHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full transition-colors duration-300">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-[15px] px-6 pt-[40px] pb-[15px] md:px-10">
        {/* Top-Left 90px-Rounded Logo Mark (Strict DESIGN.md Signature Element) */}
        <div className="flex items-center gap-[15px]">
          <a
            href="#top"
            aria-label="L'Heure Corail — Return to Top"
            className="group relative flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff] transition-transform duration-500 hover:scale-105"
          >
            <span className="font-display-sansita text-[22px] leading-none tracking-tight">
              LC
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[90px] border border-[#db404f]/40 transition-transform duration-700 group-hover:scale-125 group-hover:opacity-0"
            />
          </a>

          <div className="flex flex-col">
            <span className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[#db404f]">
              L&apos;Heure Corail
            </span>
            <span className="font-prose-clarkson italic text-[18px] leading-[1.3] text-[#db404f]/85">
              a love letter on blush paper
            </span>
          </div>
        </div>

        {/* Typographic Wayfinding (Underlined Nunito Sans 18px links in Coral Crimson) */}
        <nav
          aria-label="Salon Chapters"
          className="hidden items-center gap-[40px] lg:flex"
        >
          <a href="#muses-salon" className="editorial-link type-body font-bold">
            01 · The Eight Muses
          </a>
          <a href="#the-letter" className="editorial-link type-body">
            02 · The Folded Letter
          </a>
          <a href="#scene-atelier" className="editorial-link type-body">
            03 · Scene &amp; Intensity
          </a>
          <a href="#memory-vault" className="editorial-link type-body">
            04 · Memory Vault ({totalMemoriesCount})
          </a>
        </nav>

        {/* Tactile Atmosphere Controls & Active Muse Pill */}
        <div className="flex items-center gap-[11px]">
          {/* WebGL Shader Fluidity Toggle */}
          <button
            type="button"
            onClick={onCycleFluidity}
            title="Cycle WebGL Blush Paper Shader Fluidity"
            className="plasmamorphic-blush-vessel hidden items-center gap-[8px] rounded-[300px] px-[15px] py-[8px] text-[18px] font-bold text-[#db404f] transition-transform duration-300 hover:scale-[1.02] sm:inline-flex"
          >
            <Sparkles className="h-[18px] w-[18px] text-[#db404f]" />
            <span>
              Paper:{' '}
              {fluidityMode === 'silk'
                ? 'Liquid Silk'
                : fluidityMode === 'subtle'
                  ? 'Soft Breath'
                  : 'Still Cotton'}
            </span>
          </button>

          {/* Hushed Web Audio Soundscape Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className="plasmamorphic-blush-vessel inline-flex items-center gap-[8px] rounded-[300px] px-[15px] py-[8px] text-[18px] font-bold text-[#db404f] transition-transform duration-300 hover:scale-[1.02]"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-[18px] w-[18px] animate-pulse text-[#db404f]" />
                <span className="hidden md:inline">Sound: Hushed</span>
              </>
            ) : (
              <>
                <VolumeX className="h-[18px] w-[18px] text-[#db404f]/75" />
                <span className="hidden md:inline">Sound: Muted</span>
              </>
            )}
          </button>

          {/* Sole Primary Action Pill Button (300px radius, #db404f fill, #ffffff text) */}
          <button
            type="button"
            onClick={() => onOpenCorrespondence(activeCharacter)}
            className="pill-button-coral"
          >
            <Feather className="h-[18px] w-[18px]" />
            <span>Write to {activeCharacter.name.split(' ')[0]}</span>
          </button>
        </div>
      </div>
    </header>
  )
}
