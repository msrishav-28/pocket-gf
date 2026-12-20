'use client'

import React, { useState } from 'react'
import {
  ArchetypeId,
  CharacterMuse,
  INTENSITY_TIERS,
} from '@/lib/characters-data'
import {
  Feather,
  Sliders,
  Flame,
  Clock,
  Plus,
} from 'lucide-react'

interface CharacterSalonGalleryProps {
  characters: CharacterMuse[]
  selectedCharacter: CharacterMuse
  onSelectCharacter: (character: CharacterMuse) => void
  onConfigureScene: (character: CharacterMuse) => void
  onStartCorrespondence: (character: CharacterMuse) => void
  onOpenNewMuseCreator: () => void
  onHoverSound: () => void
  onClickSound: (pitch?: number) => void
}

const ARCHETYPE_FILTERS: { id: 'all' | ArchetypeId; label: string; descriptor: string }[] = [
  { id: 'all', label: 'All Eight Letters', descriptor: 'The Complete Salon' },
  { id: 'traditional', label: 'Traditional', descriptor: 'Devoted & Poised' },
  { id: 'shy', label: 'Shy', descriptor: 'Bashful & Trembling' },
  { id: 'outgoing', label: 'Outgoing', descriptor: 'Radiant & Magnetic' },
  { id: 'sexy', label: 'Sexy', descriptor: 'Assured & Sensual' },
  { id: 'seductive', label: 'Seductive', descriptor: 'Hypnotic & Unhurried' },
  { id: 'playful', label: 'Playful', descriptor: 'Mischievous & Teasing' },
  { id: 'horny', label: 'Horny', descriptor: 'Breathless & Insatiable' },
  { id: 'edgy', label: 'Edgy', descriptor: 'Nocturnal & Defiant' },
]

export function CharacterSalonGallery({
  characters,
  selectedCharacter,
  onSelectCharacter,
  onConfigureScene,
  onStartCorrespondence,
  onOpenNewMuseCreator,
  onHoverSound,
  onClickSound,
}: CharacterSalonGalleryProps) {
  const [activeFilter, setActiveFilter] = useState<'all' | ArchetypeId>('all')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [failedPortraits, setFailedPortraits] = useState<Record<string, boolean>>({})

  const filteredCharacters =
    activeFilter === 'all'
      ? characters
      : characters.filter((c) => c.archetype === activeFilter)

  const handleFilterTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    const total = ARCHETYPE_FILTERS.length
    let nextIndex = -1
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % total
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + total) % total
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = total - 1
    }
    if (nextIndex < 0) return
    event.preventDefault()
    const nextItem = ARCHETYPE_FILTERS[nextIndex]
    onClickSound(0.9 + nextIndex * 0.04)
    setActiveFilter(nextItem.id)
    const targetTab = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]
    targetTab?.focus()
  }

  return (
    <section
      id="top"
      className="relative z-10 mx-auto max-w-[1200px] px-6 pt-[95px] md:px-10 md:pt-[144px]"
    >
      {/* 1. HERO STATEMENT (Strict DESIGN.md Two-Column Asymmetric Layout) */}
      <div className="flex flex-col justify-between gap-[48px] lg:flex-row lg:items-end lg:gap-[86px]">
        {/* Left Column: Sansita 70px/700 in #db404f, letter-spacing -1.4px, line-height 1.06 */}
        <div className="max-w-[680px] animate-ink-unfold">
          <div className="mb-[15px] inline-flex items-center gap-[11px]">
            <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[var(--accent-primary)]" />
            <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
              Private Epistolary Salon · Edition No. 08
            </span>
          </div>

          <h1 className="type-display text-[var(--ink-heading)]">
            Eight intimate lives, waiting in the fold of a blush letter.
          </h1>
        </div>

        <div className="flex max-w-[480px] flex-col gap-[40px] animate-ink-unfold">
          <div className="flex items-baseline gap-[15px]">
            <span className="type-numeral-outlier text-[var(--ink-heading)]">08</span>
            <span className="type-body font-bold text-[var(--ink-heading)]">
              living archetypes — from hushed devotion to midnight fever.
            </span>
          </div>

          <p className="type-body text-[var(--ink-body)]">
            Do not rush into a cold chat window. Maison du Désir is a private salon on warm
            blush paper where every woman carries her own scent, hour, temperament, and
            indelible memory of you. Choose who waits for you tonight, stage the scene and
            intensity, and break the wax seal when you are ready.
          </p>

          <div className="flex flex-wrap items-center gap-[15px]">
            <a
              href="#muses-salon"
              onClick={() => onClickSound(1.05)}
              className="pill-button-coral"
            >
              <span>Explore the Salon</span>
            </a>
            <a
              href="#scene-atelier"
              onClick={() => onClickSound(0.95)}
              className="editorial-link type-body font-bold px-[14px] py-[8px]"
            >
              Or stage a custom scenario first
            </a>
          </div>
        </div>
      </div>

      {/* 2. DECORATIVE ARCHETYPE INDEX & FILTER RIBBON */}
      <div
        id="muses-salon"
        className="pt-[95px] md:pt-[144px]"
      >
        <div className="flex flex-col justify-between gap-[15px] md:flex-row md:items-end">
          <div>
            <h2 className="type-heading-lg text-[var(--ink-heading)]">
              The Decorative Folio of Muses
            </h2>
            <p className="type-body mt-[11px] max-w-[640px] text-[var(--ink-body)]">
              Select an archetype below to filter the folio, or linger over any portrait to
              hear her opening confession and inspect her psychological traits.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onClickSound(1.2)
              onOpenNewMuseCreator()
            }}
            className="pill-button-outline self-start md:self-auto"
          >
            <Plus className="h-[18px] w-[18px]" />
            <span>Inscribe Custom Muse &amp; Portrait</span>
          </button>
        </div>

        {/* Archetype Pills */}
        <div
          role="tablist"
          aria-label="Filter characters by archetype"
          className="mt-[40px] flex flex-wrap items-center gap-[11px]"
        >
          {ARCHETYPE_FILTERS.map((item, idx) => {
            const isActive = activeFilter === item.id
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onKeyDown={(e) => handleFilterTabKeyDown(e, idx)}
                onClick={() => {
                  onClickSound(0.9 + idx * 0.04)
                  setActiveFilter(item.id)
                }}
                className={
                  isActive
                    ? 'pill-button-coral'
                    : 'plasmamorphic-blush-vessel rounded-[300px] px-[24px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-all duration-300 hover:bg-[var(--accent-primary)]/12'
                }
              >
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>

        {/* 3. NEAT, DECORATIVE EDITORIAL DISPLAY OF ALL CHARACTERS */}
        <div className="mt-[58px] grid grid-cols-1 gap-x-[48px] gap-y-[86px] md:grid-cols-2">
          {filteredCharacters.map((muse, idx) => {
            const isSelected = selectedCharacter.id === muse.id
            const isHovered = hoveredId === muse.id
            const intensityObj =
              INTENSITY_TIERS.find((t) => t.level === muse.defaultIntensity) ||
              INTENSITY_TIERS[2]

            // Staggered editorial offset on even columns for magazine rhythm
            const staggerClass = idx % 2 === 1 ? 'md:mt-[58px]' : ''
            const portraitSrc = muse.portrait.trim()
            const portraitKey = `${muse.id}:${portraitSrc}`
            const showPortraitFallback = !portraitSrc || Boolean(failedPortraits[portraitKey])
            const isLcpCandidate = idx === 0

            return (
              <article
                key={muse.id}
                onMouseEnter={() => {
                  setHoveredId(muse.id)
                  onHoverSound()
                }}
                onMouseLeave={() => setHoveredId(null)}
                className={`group relative flex flex-col ${staggerClass}`}
              >
                {/* Top Index Row: Oversized 72px Numeral + Archetype Stamp + Hour */}
                <div className="mb-[15px] flex items-baseline justify-between gap-[11px]">
                  <div className="flex items-baseline gap-[14px]">
                    <span className="type-numeral-outlier text-[var(--ink-heading)]">
                      {muse.index}
                    </span>
                    <div className="flex flex-col">
                      <span className="type-body font-bold uppercase tracking-[0.06em] text-[var(--ink-heading)]">
                        {muse.archetypeLabel} Archetype · Age {muse.age}
                      </span>
                      <span className="type-body flex items-center gap-[8px] text-[var(--ink-muted)]">
                        <Clock className="h-[16px] w-[16px] shrink-0" />
                        {muse.hour} · {muse.location}
                      </span>
                    </div>
                  </div>

                  {/* Active Selection Wax Seal Indicator */}
                  {isSelected && (
                    <span className="rounded-[300px] bg-[var(--accent-primary)] px-[15px] py-[4px] text-[18px] font-bold text-[var(--ink-on-accent)]">
                      Selected Muse
                    </span>
                  )}
                </div>

                {/* Sculpted 90px Rounded Decorative Portrait Vessel */}
                <div
                  onClick={() => {
                    onClickSound(1.08)
                    onSelectCharacter(muse)
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${muse.name}, ${muse.archetypeLabel} archetype`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectCharacter(muse)
                    }
                  }}
                  className="shape-90 relative aspect-[4/5] w-full cursor-pointer overflow-hidden bg-[var(--surface-raised)]"
                >
                  {/* Plasmamorphic Liquid Shimmer Overlay on Hover */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-700 ${
                      isHovered || isSelected ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{
                      background:
                        'radial-gradient(circle at 75% 20%, color-mix(in srgb, var(--accent-primary) 26%, transparent) 0%, color-mix(in srgb, var(--surface-canvas) 10%, transparent) 55%, transparent 80%)',
                    }}
                  />

                  {showPortraitFallback ? (
                    <div
                      role="img"
                      aria-label={`${muse.name} — ${muse.epithet} (portrait unavailable)`}
                      className="paper-fallback-canvas flex h-full w-full flex-col items-center justify-center px-[32px] text-center"
                    >
                      <span className="type-numeral-outlier text-[var(--ink-heading)]/40">
                        {muse.index}
                      </span>
                      <span className="font-display-sansita mt-[8px] text-[28px] text-[var(--ink-heading)]">
                        {muse.name}
                      </span>
                      <span className="type-prose-letter mt-[6px] italic text-[var(--ink-muted)]">
                        Portrait awaiting upload
                      </span>
                    </div>
                  ) : (
                    <img
                      src={portraitSrc}
                      alt={`${muse.name} — ${muse.epithet}`}
                      width={1408}
                      height={768}
                      loading={isLcpCandidate ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={isLcpCandidate ? 'high' : 'auto'}
                      onError={() =>
                        setFailedPortraits((prev) => ({
                          ...prev,
                          [portraitKey]: true,
                        }))
                      }
                      className="h-full w-full object-cover object-center transition-transform duration-1000 ease-out group-hover:scale-[1.045]"
                    />
                  )}

                  {/* Top-Right Floating Pill inside Portrait: Default Intensity Tier */}
                  <div className="plasmamorphic-blush-vessel absolute top-[28px] right-[28px] z-20 flex items-center gap-[8px] rounded-[300px] px-[20px] py-[6px] text-[18px] font-bold text-[var(--ink-heading)]">
                    <Flame className="h-[18px] w-[18px] fill-current text-[var(--ink-heading)]" />
                    <span>
                      Tier {intensityObj.roman} · {intensityObj.title}
                    </span>
                  </div>

                  {/* Bottom Plasmamorphic Whisper Strip inside 90px Vessel */}
                  <div className="plasmamorphic-blush-vessel absolute inset-x-[15px] bottom-[15px] z-20 rounded-[90px] px-[32px] py-[20px] transition-transform duration-500">
                    <div className="flex flex-wrap items-center justify-between gap-[8px]">
                      <span className="type-body font-bold text-[var(--ink-heading)]">
                        Scent: {muse.sensoryNotes.scent}
                      </span>
                      <span className="type-body font-bold underline decoration-[1.5px] underline-offset-4 text-[var(--ink-heading)]">
                        {muse.memories.length} Saved Memories
                      </span>
                    </div>
                  </div>
                </div>

                {/* Editorial Name, Epithet & Whispered Letter Excerpt */}
                <div className="mt-[40px] flex flex-col">
                  <div className="flex flex-wrap items-baseline justify-between gap-[11px]">
                    <h3 className="type-heading text-[var(--ink-heading)]">{muse.name}</h3>
                    <span className="type-heading-sm italic text-[var(--ink-heading)]">
                      &ldquo;{muse.epithet}&rdquo;
                    </span>
                  </div>

                  {/* Trait Pills */}
                  <div className="mt-[15px] flex flex-wrap gap-[8px]">
                    {muse.traitPills.map((pill) => (
                      <span
                        key={pill}
                        className="rounded-[300px] border border-[var(--border-accent)] px-[15px] py-[4px] text-[18px] font-bold text-[var(--ink-heading)]"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>

                  {/* Whispered Letter Passage in Clarkson / Lora 18px Prose */}
                  <blockquote className="type-prose-letter mt-[28px] border-l-2 border-[var(--accent-primary)] pl-[24px] italic text-[var(--ink-body)]">
                    &ldquo;{muse.quote}&rdquo;
                  </blockquote>

                  {/* Editorial Bio Paragraph */}
                  <p className="type-body mt-[20px] text-[var(--ink-body)]">
                    {muse.editorialBio}
                  </p>

                  {/* Psychological & Sensual Trait Resonance Bars */}
                  <div className="mt-[28px] grid grid-cols-2 gap-x-[28px] gap-y-[11px] sm:grid-cols-4">
                    {(
                      [
                        ['Devotion', muse.traits.devotion],
                        ['Boldness', muse.traits.boldness],
                        ['Passion', muse.traits.passion],
                        ['Command', muse.traits.command],
                      ] as const
                    ).map(([label, val]) => (
                      <div key={label} className="flex flex-col gap-[6px]">
                        <div className="flex items-center justify-between text-[18px] font-bold text-[var(--ink-heading)]">
                          <span>{label}</span>
                          <span>{val}%</span>
                        </div>
                        <div className="h-[4px] w-full overflow-hidden rounded-[300px] bg-[var(--accent-primary)]/25">
                          <div
                            className="h-full rounded-[300px] bg-[var(--accent-primary)] transition-all duration-700"
                            style={{ width: `${val}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Action Row: Pill Button (300px) + Editorial Scene Configuration Link */}
                  <div className="mt-[40px] flex flex-wrap items-center gap-[15px]">
                    <button
                      type="button"
                      onClick={() => {
                        onClickSound(1.15)
                        onStartCorrespondence(muse)
                      }}
                      className="pill-button-coral"
                    >
                      <Feather className="h-[18px] w-[18px]" />
                      <span>Unseal Letter &amp; Chat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClickSound(0.95)
                        onConfigureScene(muse)
                      }}
                      className="editorial-link type-body inline-flex items-center gap-[8px] px-[11px] py-[8px] font-bold"
                    >
                      <Sliders className="h-[18px] w-[18px]" />
                      <span>Stage Scene &amp; Intensity</span>
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
