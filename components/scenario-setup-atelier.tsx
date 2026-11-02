'use client'

import React, { useRef, useState } from 'react'
import {
  ArchetypeId,
  CharacterMuse,
  CharacterTraits,
  INTENSITY_TIERS,
  SCENARIO_PRESETS,
} from '@/lib/characters-data'
import {
  Upload,
  Flame,
  Sparkles,
  Feather,
  Plus,
  X,
  Check,
  Camera,
  RotateCcw,
} from 'lucide-react'

interface ScenarioSetupAtelierProps {
  characters: CharacterMuse[]
  activeCharacter: CharacterMuse
  onSelectCharacter: (character: CharacterMuse) => void
  onUpdateCharacter: (updated: CharacterMuse) => void
  onCreateNewCharacter: (newChar: CharacterMuse) => void
  intensity: number
  onChangeIntensity: (level: number) => void
  scenarioTitle: string
  onChangeScenarioTitle: (val: string) => void
  scenarioSetting: string
  onChangeScenarioSetting: (val: string) => void
  userRole: string
  onChangeUserRole: (val: string) => void
  onStartCorrespondence: () => void
  onClickSound: (pitch?: number) => void
  isCreatingNewMuse: boolean
  onCancelNewMuse: () => void
}

const ARCHETYPE_OPTIONS: { id: ArchetypeId; label: string }[] = [
  { id: 'traditional', label: 'Traditional' },
  { id: 'shy', label: 'Shy' },
  { id: 'outgoing', label: 'Outgoing' },
  { id: 'sexy', label: 'Sexy' },
  { id: 'seductive', label: 'Seductive' },
  { id: 'playful', label: 'Playful' },
  { id: 'horny', label: 'Horny' },
  { id: 'edgy', label: 'Edgy' },
]

export function ScenarioSetupAtelier({
  characters,
  activeCharacter,
  onSelectCharacter,
  onUpdateCharacter,
  onCreateNewCharacter,
  intensity,
  onChangeIntensity,
  scenarioTitle,
  onChangeScenarioTitle,
  scenarioSetting,
  onChangeScenarioSetting,
  userRole,
  onChangeUserRole,
  onStartCorrespondence,
  onClickSound,
  isCreatingNewMuse,
  onCancelNewMuse,
}: ScenarioSetupAtelierProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [newTraitInput, setNewTraitInput] = useState('')
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  // State for minting a custom muse when isCreatingNewMuse is active
  const [draftName, setDraftName] = useState('Camille Laurent')
  const [draftAge, setDraftAge] = useState(26)
  const [draftArchetype, setDraftArchetype] = useState<ArchetypeId>('seductive')
  const [draftEpithet, setDraftEpithet] = useState('The Late-Night Cellist in Suite 4')
  const [draftPortrait, setDraftPortrait] = useState('/images/char-delphine.png')
  const [draftQuote, setDraftQuote] = useState(
    'I left the door on the latch because I knew you would hear the cello from the courtyard. Put your glass down and come sit behind me.'
  )

  const currentTier =
    INTENSITY_TIERS.find((t) => t.level === intensity) || INTENSITY_TIERS[2]

  const handlePortraitFile = (file: File) => {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string
      if (!dataUrl) return
      onClickSound(1.25)
      if (isCreatingNewMuse) {
        setDraftPortrait(dataUrl)
      } else {
        onUpdateCharacter({
          ...activeCharacter,
          portrait: dataUrl,
        })
      }
    }
    reader.readAsDataURL(file)
  }

  const handleTraitSlider = (key: keyof CharacterTraits, value: number) => {
    onUpdateCharacter({
      ...activeCharacter,
      traits: {
        ...activeCharacter.traits,
        [key]: value,
      },
    })
  }

  const handleAddTraitPill = () => {
    const clean = newTraitInput.trim()
    if (!clean) return
    onClickSound(1.1)
    if (!activeCharacter.traitPills.includes(clean)) {
      onUpdateCharacter({
        ...activeCharacter,
        traitPills: [...activeCharacter.traitPills, clean],
      })
    }
    setNewTraitInput('')
  }

  const handleRemoveTraitPill = (pillToRemove: string) => {
    onClickSound(0.88)
    onUpdateCharacter({
      ...activeCharacter,
      traitPills: activeCharacter.traitPills.filter((p) => p !== pillToRemove),
    })
  }

  const handleCompleteNewMuse = () => {
    if (!draftName.trim()) return
    onClickSound(1.3)
    const nextIndex = String(characters.length + 1).padStart(2, '0')
    const archLabel =
      ARCHETYPE_OPTIONS.find((a) => a.id === draftArchetype)?.label || 'Seductive'

    const created: CharacterMuse = {
      id: `custom-${Date.now()}`,
      index: nextIndex,
      name: draftName.trim(),
      age: Number(draftAge) || 25,
      archetype: draftArchetype,
      archetypeLabel: archLabel,
      epithet: draftEpithet.trim() || 'A Private Muse on Blush Paper',
      location: scenarioTitle || 'The Candlelit Parlour',
      hour: '11:30 PM · Late Hour',
      portrait: draftPortrait,
      quote: draftQuote.trim(),
      editorialBio: `${draftName.trim()} embodies the ${archLabel.toLowerCase()} archetype—crafted in the private atelier with bespoke traits, scenario staging, and indelible memory.`,
      voiceSignature: 'Intimate, unhurried, and attuned to your every word.',
      defaultIntensity: intensity,
      defaultScenarioTitle: scenarioTitle,
      defaultScenarioSetting: scenarioSetting,
      defaultUserRole: userRole,
      openingMessage: `*I look up as you step into ${scenarioTitle}, the warm glow catching my eyes.*\n\n"${draftQuote.trim()}"`,
      traits: {
        devotion: 85,
        boldness: 88,
        passion: 92,
        command: 74,
      },
      traitPills: [archLabel, 'Bespoke', 'Intimate', 'Unfiltered'],
      sensoryNotes: {
        scent: 'Warm amber, crushed rose & cedarwood',
        soundtrack: 'Late-night vinyl & soft rain',
        libation: 'Vintage red wine in cut crystal',
        attire: 'Silk draped loosely over warm skin',
      },
      memories: [
        {
          id: `mem-${Date.now()}`,
          category: 'Core Bond',
          content: `Inscribed in the private salon as your ${archLabel.toLowerCase()} muse in ${scenarioTitle}.`,
          timestamp: 'Inscribed · Just now',
          pinned: true,
          emotionalWeight: 95,
        },
      ],
    }

    onCreateNewCharacter(created)
  }

  return (
    <section
      id="scene-atelier"
      className="relative z-10 mx-auto max-w-[1200px] px-6 pt-[95px] md:px-10 md:pt-[144px]"
    >
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-[28px] lg:flex-row lg:items-end">
        <div className="max-w-[700px]">
          <div className="mb-[15px] inline-flex items-center gap-[11px]">
            <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[#db404f]" />
            <span className="type-body font-bold uppercase tracking-[0.08em] text-[#db404f]">
              Chapter III · Scenario &amp; Character Atelier
            </span>
          </div>
          <h2 className="type-display text-[#db404f]">
            Stage the hour, the portrait, and the heat.
          </h2>
        </div>

        <p className="type-body max-w-[440px] text-[#db404f]">
          Configure every nuance before the first word is spoken: upload a custom portrait,
          dial the roleplay intensity from poetic restraint to unrestrained fever, and sculpt
          her psychological traits.
        </p>
      </div>

      {/* Muse Selector Strip */}
      <div className="mt-[48px] flex flex-wrap items-center gap-[11px]">
        {characters.map((c) => {
          const active = !isCreatingNewMuse && c.id === activeCharacter.id
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onClickSound(1.0)
                if (isCreatingNewMuse) onCancelNewMuse()
                onSelectCharacter(c)
              }}
              className={
                active
                  ? 'pill-button-coral'
                  : 'plasmamorphic-blush-vessel inline-flex items-center gap-[11px] rounded-[300px] px-[20px] py-[8px] text-[18px] font-bold text-[#db404f] transition-all hover:bg-[#db404f]/12'
              }
            >
              <span>
                {c.index} · {c.name.split(' ')[0]}
              </span>
              <span className="opacity-75">({c.archetypeLabel})</span>
            </button>
          )
        })}
      </div>

      {/* Optional Custom Muse Creation Banner */}
      {isCreatingNewMuse && (
        <div className="plasmamorphic-blush-vessel shape-90 mt-[40px] p-[40px] md:p-[48px]">
          <div className="flex flex-wrap items-center justify-between gap-[15px]">
            <div>
              <span className="type-body font-bold uppercase tracking-[0.08em] text-[#db404f]">
                New Muse Inscription
              </span>
              <h3 className="type-heading mt-[8px] text-[#db404f]">
                Create &amp; Upload Your Own Muse
              </h3>
            </div>
            <button
              type="button"
              onClick={onCancelNewMuse}
              className="editorial-link type-body font-bold"
            >
              Cancel &amp; Return to {activeCharacter.name}
            </button>
          </div>

          <div className="mt-[40px] grid grid-cols-1 gap-[40px] md:grid-cols-2">
            <div className="flex flex-col gap-[24px]">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">Muse Name</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/70 px-[28px] py-[11px] text-[18px] font-bold text-[#db404f] outline-none focus:border-[#db404f]"
                />
              </label>

              <div className="grid grid-cols-2 gap-[15px]">
                <label className="flex flex-col gap-[8px]">
                  <span className="type-body font-bold text-[#db404f]">Age (21+)</span>
                  <input
                    type="number"
                    min={21}
                    max={65}
                    value={draftAge}
                    onChange={(e) => setDraftAge(Number(e.target.value))}
                    className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/70 px-[28px] py-[11px] text-[18px] font-bold text-[#db404f] outline-none focus:border-[#db404f]"
                  />
                </label>

                <label className="flex flex-col gap-[8px]">
                  <span className="type-body font-bold text-[#db404f]">Archetype</span>
                  <select
                    value={draftArchetype}
                    onChange={(e) => setDraftArchetype(e.target.value as ArchetypeId)}
                    className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/70 px-[24px] py-[11px] text-[18px] font-bold text-[#db404f] outline-none focus:border-[#db404f]"
                  >
                    {ARCHETYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">Poetic Epithet</span>
                <input
                  type="text"
                  value={draftEpithet}
                  onChange={(e) => setDraftEpithet(e.target.value)}
                  className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/70 px-[28px] py-[11px] text-[18px] text-[#db404f] outline-none focus:border-[#db404f]"
                />
              </label>
            </div>

            <div className="flex flex-col justify-between gap-[24px]">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">
                  Opening Letter Confession
                </span>
                <textarea
                  rows={4}
                  value={draftQuote}
                  onChange={(e) => setDraftQuote(e.target.value)}
                  className="rounded-[40px] border border-[#db404f]/40 bg-[#ffffff]/70 p-[24px] font-prose-clarkson italic text-[18px] text-[#db404f] outline-none focus:border-[#db404f]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-[15px]">
                <button
                  type="button"
                  onClick={handleCompleteNewMuse}
                  className="pill-button-coral"
                >
                  <Sparkles className="h-[18px] w-[18px]" />
                  <span>Add {draftName} to the Salon</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Atelier Layout */}
      <div className="mt-[58px] grid grid-cols-1 gap-[58px] lg:grid-cols-12">
        {/* LEFT COLUMN (5 cols): Portrait Upload Vessel & Archetype / Trait Sculpting */}
        <div className="flex flex-col gap-[40px] lg:col-span-5">
          {/* 90px Portrait Upload & Preview Vessel */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDraggingOver(true)
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDraggingOver(false)
              const file = e.dataTransfer.files?.[0]
              if (file) handlePortraitFile(file)
            }}
            className={`shape-90 relative aspect-[4/5] w-full overflow-hidden bg-[#ffffff] transition-transform duration-500 ${
              isDraggingOver ? 'scale-[1.02] ring-4 ring-[#db404f]' : ''
            }`}
          >
            <img
              src={isCreatingNewMuse ? draftPortrait : activeCharacter.portrait}
              alt={activeCharacter.name}
              className="h-full w-full object-cover object-center"
            />

            {/* Upload Trigger Overlay inside 90px Vessel */}
            <div className="plasmamorphic-blush-vessel absolute inset-x-[15px] bottom-[15px] rounded-[90px] p-[28px]">
              <div className="flex flex-col gap-[11px]">
                <div className="flex items-center justify-between">
                  <span className="type-heading-sm text-[#db404f]">
                    {isCreatingNewMuse ? draftName : activeCharacter.name}
                  </span>
                  <span className="rounded-[300px] bg-[#db404f] px-[15px] py-[4px] text-[18px] font-bold text-[#ffffff]">
                    {isCreatingNewMuse ? draftArchetype : activeCharacter.archetypeLabel}
                  </span>
                </div>

                <p className="type-body text-[#db404f]">
                  Drop any image here or upload a custom portrait to re-cast her visual
                  presence.
                </p>

                <div className="mt-[6px] flex flex-wrap items-center gap-[11px]">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handlePortraitFile(file)
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pill-button-coral"
                  >
                    <Camera className="h-[18px] w-[18px]" />
                    <span>Upload Portrait</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Archetype & Psychological Trait Sliders */}
          <div className="flex flex-col gap-[28px]">
            <div>
              <h3 className="type-heading-sm text-[#db404f]">
                Psychological &amp; Sensual Temperament
              </h3>
              <p className="type-body mt-[8px] text-[#db404f]">
                Adjust how {activeCharacter.name.split(' ')[0]} balances devotion, boldness,
                craving, and dominance during your scene.
              </p>
            </div>

            {/* Archetype Switcher for Active Muse */}
            <div className="flex flex-wrap gap-[8px]">
              {ARCHETYPE_OPTIONS.map((arch) => {
                const isCurr = activeCharacter.archetype === arch.id
                return (
                  <button
                    key={arch.id}
                    type="button"
                    onClick={() => {
                      onClickSound(1.04)
                      onUpdateCharacter({
                        ...activeCharacter,
                        archetype: arch.id,
                        archetypeLabel: arch.label,
                      })
                    }}
                    className={
                      isCurr
                        ? 'rounded-[300px] bg-[#db404f] px-[20px] py-[6px] text-[18px] font-bold text-[#ffffff]'
                        : 'rounded-[300px] border border-[#db404f]/35 px-[20px] py-[6px] text-[18px] font-bold text-[#db404f] hover:bg-[#db404f]/10'
                    }
                  >
                    {arch.label}
                  </button>
                )
              })}
            </div>

            {/* 4 Range Sliders */}
            <div className="flex flex-col gap-[24px]">
              {(
                [
                  ['devotion', 'Devotion & Tenderness', activeCharacter.traits.devotion],
                  ['boldness', 'Uninhibited Boldness', activeCharacter.traits.boldness],
                  ['passion', 'Sensual Craving & Heat', activeCharacter.traits.passion],
                  ['command', 'Command & Initiative', activeCharacter.traits.command],
                ] as const
              ).map(([key, label, val]) => (
                <div key={key} className="flex flex-col gap-[8px]">
                  <div className="flex items-center justify-between text-[18px] font-bold text-[#db404f]">
                    <label htmlFor={`slider-${key}`}>{label}</label>
                    <span>{val}%</span>
                  </div>
                  <input
                    id={`slider-${key}`}
                    type="range"
                    min={5}
                    max={100}
                    value={val}
                    onChange={(e) => {
                      handleTraitSlider(key, Number(e.target.value))
                    }}
                    onMouseUp={() => onClickSound(0.95 + val / 500)}
                    className="coral-range"
                  />
                </div>
              ))}
            </div>

            {/* Custom Trait Pills Manager */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body font-bold text-[#db404f]">
                Active Persona Nuances
              </span>
              <div className="flex flex-wrap gap-[8px]">
                {activeCharacter.traitPills.map((pill) => (
                  <span
                    key={pill}
                    className="inline-flex items-center gap-[8px] rounded-[300px] bg-[#db404f] px-[18px] py-[6px] text-[18px] font-bold text-[#ffffff]"
                  >
                    <span>{pill}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${pill} trait`}
                      onClick={() => handleRemoveTraitPill(pill)}
                      className="hover:opacity-75"
                    >
                      <X className="h-[16px] w-[16px]" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="mt-[8px] flex gap-[11px]">
                <input
                  type="text"
                  value={newTraitInput}
                  onChange={(e) => setNewTraitInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229
                    ) {
                      e.preventDefault()
                      handleAddTraitPill()
                    }
                  }}
                  placeholder="Add trait (e.g. Jealous, Velvet-Voiced, Submissive)..."
                  className="w-full rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/60 px-[24px] py-[8px] text-[18px] text-[#db404f] placeholder:text-[#db404f]/55 outline-none focus:border-[#db404f]"
                />
                <button
                  type="button"
                  onClick={handleAddTraitPill}
                  className="pill-button-coral shrink-0"
                >
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): Roleplay Intensity Dial & Scenario Stage Director */}
        <div className="flex flex-col gap-[48px] lg:col-span-7">
          {/* 1. ROLEPLAY INTENSITY DIAL (Tiers I - V) */}
          <div className="plasmamorphic-blush-vessel shape-90 p-[40px] md:p-[48px]">
            <div className="flex flex-wrap items-baseline justify-between gap-[11px]">
              <div>
                <span className="type-body font-bold uppercase tracking-[0.08em] text-[#db404f]">
                  Roleplay Intensity Calibration
                </span>
                <h3 className="type-heading mt-[6px] text-[#db404f]">
                  Tier {currentTier.roman} · {currentTier.title}
                </h3>
              </div>

              <span className="type-numeral-outlier text-[#db404f]">
                {currentTier.roman}
              </span>
            </div>

            <p className="type-body mt-[14px] text-[#db404f]">
              {currentTier.subtitle}
            </p>

            {/* 5 Intensity Tier Pill Buttons */}
            <div
              role="radiogroup"
              aria-label="Roleplay Intensity Tier"
              className="mt-[28px] grid grid-cols-1 gap-[11px] sm:grid-cols-5"
            >
              {INTENSITY_TIERS.map((tier) => {
                const selected = tier.level === intensity
                return (
                  <button
                    key={tier.level}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      onClickSound(0.85 + tier.level * 0.08)
                      onChangeIntensity(tier.level)
                    }}
                    className={
                      selected
                        ? 'flex flex-col items-center justify-center rounded-[300px] bg-[#db404f] px-[15px] py-[14px] text-[#ffffff] transition-transform duration-300 scale-[1.03]'
                        : 'flex flex-col items-center justify-center rounded-[300px] border border-[#db404f]/35 bg-[#ffffff]/45 px-[15px] py-[14px] text-[#db404f] transition-all hover:bg-[#db404f]/12'
                    }
                  >
                    <span className="font-display-sansita text-[28px] leading-none">
                      {tier.roman}
                    </span>
                    <span className="mt-[4px] text-[18px] font-bold">
                      {tier.title.split(' ')[0]}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Live Prose Preview of Selected Intensity */}
            <div className="mt-[28px] border-l-2 border-[#db404f] pl-[24px]">
              <span className="type-body font-bold text-[#db404f]">
                {currentTier.pacingNote}
              </span>
              <p className="type-prose-letter mt-[8px] italic text-[#db404f]">
                &ldquo;{currentTier.prosePreview}&rdquo;
              </p>
            </div>
          </div>

          {/* 2. SCENARIO & SCENE CONFIGURATION */}
          <div className="flex flex-col gap-[28px]">
            <div className="flex flex-wrap items-baseline justify-between gap-[11px]">
              <h3 className="type-heading text-[#db404f]">
                Scenario &amp; Sensory Stage
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClickSound(0.9)
                  onChangeScenarioTitle(activeCharacter.defaultScenarioTitle)
                  onChangeScenarioSetting(activeCharacter.defaultScenarioSetting)
                  onChangeUserRole(activeCharacter.defaultUserRole)
                  onChangeIntensity(activeCharacter.defaultIntensity)
                }}
                className="editorial-link type-body inline-flex items-center gap-[8px] font-bold"
              >
                <RotateCcw className="h-[16px] w-[16px]" />
                <span>Restore {activeCharacter.name.split(' ')[0]}&apos;s Signature Scene</span>
              </button>
            </div>

            {/* Curated Scene Preset Pills */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body font-bold text-[#db404f]">
                Choose a Curated Setting or Write Your Own Below:
              </span>
              <div className="flex flex-wrap gap-[11px]">
                {SCENARIO_PRESETS.map((preset) => {
                  const isActivePreset = scenarioTitle === preset.title
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onClickSound(1.06)
                        onChangeScenarioTitle(preset.title)
                        onChangeScenarioSetting(preset.setting)
                        onChangeUserRole(preset.userRole)
                      }}
                      className={
                        isActivePreset
                          ? 'pill-button-coral'
                          : 'plasmamorphic-blush-vessel rounded-[300px] px-[24px] py-[8px] text-[18px] font-bold text-[#db404f] hover:bg-[#db404f]/12'
                      }
                    >
                      <span>{preset.title}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Editable Scenario Inputs */}
            <div className="grid grid-cols-1 gap-[24px] md:grid-cols-2">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">
                  Scene Title &amp; Location
                </span>
                <input
                  type="text"
                  value={scenarioTitle}
                  onChange={(e) => onChangeScenarioTitle(e.target.value)}
                  className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/65 px-[28px] py-[11px] text-[18px] font-bold text-[#db404f] outline-none focus:border-[#db404f]"
                />
              </label>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">
                  Your Role in Her Story
                </span>
                <input
                  type="text"
                  value={userRole}
                  onChange={(e) => onChangeUserRole(e.target.value)}
                  className="rounded-[300px] border border-[#db404f]/40 bg-[#ffffff]/65 px-[28px] py-[11px] text-[18px] font-bold text-[#db404f] outline-none focus:border-[#db404f]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-[8px]">
              <span className="type-body font-bold text-[#db404f]">
                Opening Sensory Stage &amp; Unspoken Tension
              </span>
              <textarea
                rows={4}
                value={scenarioSetting}
                onChange={(e) => onChangeScenarioSetting(e.target.value)}
                className="rounded-[40px] border border-[#db404f]/40 bg-[#ffffff]/65 p-[28px] font-prose-clarkson text-[18px] leading-[1.6] text-[#db404f] outline-none focus:border-[#db404f]"
              />
            </label>

            {/* Sensory Details Grid */}
            <div className="grid grid-cols-1 gap-[15px] sm:grid-cols-2">
              <div className="plasmamorphic-blush-vessel rounded-[40px] px-[28px] py-[18px]">
                <span className="type-body font-bold text-[#db404f]">
                  Her Scent &amp; Attire
                </span>
                <p className="type-body mt-[4px] text-[#db404f]">
                  {activeCharacter.sensoryNotes.scent} · {activeCharacter.sensoryNotes.attire}
                </p>
              </div>
              <div className="plasmamorphic-blush-vessel rounded-[40px] px-[28px] py-[18px]">
                <span className="type-body font-bold text-[#db404f]">
                  Soundtrack &amp; Libation
                </span>
                <p className="type-body mt-[4px] text-[#db404f]">
                  {activeCharacter.sensoryNotes.soundtrack} ·{' '}
                  {activeCharacter.sensoryNotes.libation}
                </p>
              </div>
            </div>

            {/* Final CTA Row for Scenario Setup */}
            <div className="mt-[15px] flex flex-wrap items-center gap-[20px]">
              <button
                type="button"
                onClick={() => {
                  onClickSound(1.2)
                  onStartCorrespondence()
                }}
                className="pill-button-coral"
              >
                <Feather className="h-[18px] w-[18px]" />
                <span>
                  Seal Scene &amp; Begin with {activeCharacter.name.split(' ')[0]}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClickSound(1.05)
                  setSavedNotice(true)
                  setTimeout(() => setSavedNotice(false), 2600)
                }}
                className="editorial-link type-body font-bold"
              >
                {savedNotice
                  ? '✓ Scene staged on blush paper'
                  : 'Save configuration for later'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
