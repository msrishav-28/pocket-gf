'use client'

import React, { useRef, useState } from 'react'
import {
  type ArchetypeId,
  type CharacterDraft,
  type CharacterRecord,
  type CharacterTraits,
  type ConversationRecord,
  type Scene,
} from '@/lib/domain/contracts'
import { INTENSITY_TIERS, SCENARIO_PRESETS } from '@/lib/characters-data'
import { api, getPortraitAssetUrl } from '@/lib/client/api'
import { BlushSelect, type BlushSelectOption } from '@/components/ui/blush-select'
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import {
  AlertCircle,
  Camera,
  Check,
  Feather,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'

export type AtelierSaveState = 'clean' | 'dirty' | 'saving' | 'saved' | 'error'

interface ScenarioSetupAtelierProps {
  characters: readonly CharacterRecord[]
  activeCharacter: CharacterRecord
  activeConversation: ConversationRecord | null
  onSelectCharacter: (characterId: string) => void
  onUpdateCharacterDraft: (updated: CharacterRecord) => void
  onCreateNewCharacter: (draft: CharacterDraft) => Promise<void>
  onDeleteCharacter: (characterId: string) => Promise<void>
  onSaveAtelier: () => Promise<void>
  onDiscardAtelierChanges: () => void
  saveState: AtelierSaveState
  saveErrorMessage: string | null
  isDirty: boolean
  conversationTitle: string
  onChangeConversationTitle: (val: string) => void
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

const ARCHETYPE_OPTIONS: readonly { id: ArchetypeId; label: string }[] = [
  { id: 'traditional', label: 'Traditional' },
  { id: 'shy', label: 'Shy' },
  { id: 'outgoing', label: 'Outgoing' },
  { id: 'sexy', label: 'Sexy' },
  { id: 'seductive', label: 'Seductive' },
  { id: 'playful', label: 'Playful' },
  { id: 'horny', label: 'Horny' },
  { id: 'edgy', label: 'Edgy' },
]

const ARCHETYPE_SELECT_OPTIONS: readonly BlushSelectOption<ArchetypeId>[] = ARCHETYPE_OPTIONS.map((opt) => ({
  value: opt.id,
  label: opt.label,
}))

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

function getPortraitSrc(portrait: CharacterDraft['portrait']): string {
  if (portrait.kind === 'seed') {
    return `/images/char-${portrait.key}.png`
  }
  return getPortraitAssetUrl(portrait.assetId)
}

const DEFAULT_NEW_MUSE_QUOTE =
  'I left the door on the latch because I knew you would hear the cello from the courtyard. Put your glass down and come sit behind me.'

const DEFAULT_NEW_MUSE_TRAITS: CharacterTraits = {
  devotion: 85,
  boldness: 88,
  passion: 92,
  command: 74,
}

const DEFAULT_NEW_MUSE_SCENE: Scene = {
  title: SCENARIO_PRESETS[2].title,
  setting: SCENARIO_PRESETS[2].setting,
  userRole: SCENARIO_PRESETS[2].userRole,
  intensity: 3,
}

export function ScenarioSetupAtelier({
  characters,
  activeCharacter,
  activeConversation,
  onSelectCharacter,
  onUpdateCharacterDraft,
  onCreateNewCharacter,
  onDeleteCharacter,
  onSaveAtelier,
  onDiscardAtelierChanges,
  saveState,
  saveErrorMessage,
  isDirty,
  conversationTitle,
  onChangeConversationTitle,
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
  const errorScope = `${isCreatingNewMuse ? 'new' : 'edit'}:${activeCharacter.id}`
  const [traitErrorState, setTraitErrorState] = useState<{ scope: string; message: string } | null>(null)
  const [isDraggingOver, setIsDraggingOver] = useState(false)

  // Portrait upload state (CR-016: preserves previous portrait on failure)
  const [isUploadingPortrait, setIsUploadingPortrait] = useState(false)
  const [portraitErrorState, setPortraitErrorState] = useState<{ scope: string; message: string } | null>(null)

  // Separate draft state for minting a custom muse when isCreatingNewMuse is active (CR-014)
  const [draftName, setDraftName] = useState('Camille Laurent')
  const [draftAgeInput, setDraftAgeInput] = useState('26')
  const [draftArchetype, setDraftArchetype] = useState<ArchetypeId>('seductive')
  const [draftEpithet, setDraftEpithet] = useState('The Late-Night Cellist in Suite 4')
  const [draftPortrait, setDraftPortrait] = useState<CharacterDraft['portrait']>({
    kind: 'seed',
    key: 'delphine',
  })
  const [draftQuote, setDraftQuote] = useState(DEFAULT_NEW_MUSE_QUOTE)
  const [draftTraits, setDraftTraits] = useState<CharacterTraits>(DEFAULT_NEW_MUSE_TRAITS)
  const [draftTraitPills, setDraftTraitPills] = useState<string[]>([
    'Seductive',
    'Bespoke',
    'Intimate',
    'Unfiltered',
  ])
  const [draftScene, setDraftScene] = useState<Scene>(DEFAULT_NEW_MUSE_SCENE)
  const [isSubmittingNewMuse, setIsSubmittingNewMuse] = useState(false)
  const [newMuseErrorState, setNewMuseErrorState] = useState<{ scope: string; message: string } | null>(null)

  // Delete confirmation dialog state (CR-031)
  const [isDeleteMuseOpen, setIsDeleteMuseOpen] = useState(false)
  const [isDeletingMuse, setIsDeletingMuse] = useState(false)
  const [deleteMuseError, setDeleteMuseError] = useState<string | null>(null)

  const portraitError = portraitErrorState?.scope === errorScope ? portraitErrorState.message : null
  const traitError = traitErrorState?.scope === errorScope ? traitErrorState.message : null
  const newMuseError = newMuseErrorState?.scope === errorScope ? newMuseErrorState.message : null

  const parsedDraftAge = Number(draftAgeInput)
  const isDraftAgeValid =
    draftAgeInput.trim().length > 0 &&
    Number.isInteger(parsedDraftAge) &&
    parsedDraftAge >= 21 &&
    parsedDraftAge <= 32767

  const effectiveArchetype = isCreatingNewMuse ? draftArchetype : activeCharacter.archetype
  const effectiveTraits = isCreatingNewMuse ? draftTraits : activeCharacter.traits
  const effectiveTraitPills = isCreatingNewMuse ? draftTraitPills : activeCharacter.profile.traitPills
  const effectivePortrait = isCreatingNewMuse ? draftPortrait : activeCharacter.portrait
  const effectiveDisplayName = isCreatingNewMuse ? draftName.trim() || 'New Muse' : activeCharacter.name
  const effectiveFirstName = effectiveDisplayName.split(' ')[0] || effectiveDisplayName

  const effectiveIntensity = isCreatingNewMuse ? draftScene.intensity : intensity
  const effectiveScenarioTitle = isCreatingNewMuse ? draftScene.title : scenarioTitle
  const effectiveScenarioSetting = isCreatingNewMuse ? draftScene.setting : scenarioSetting
  const effectiveUserRole = isCreatingNewMuse ? draftScene.userRole : userRole

  const currentTier =
    INTENSITY_TIERS.find((t) => t.level === effectiveIntensity) || INTENSITY_TIERS[2]

  const isSubmittingNewMuseRef = useRef(false)
  const unsavedUploadedAssetIdsRef = useRef<Set<string>>(new Set())

  const discardPendingUploadedPortraits = (keepAssetId?: string) => {
    for (const assetId of Array.from(unsavedUploadedAssetIdsRef.current)) {
      if (keepAssetId && assetId === keepAssetId) continue
      unsavedUploadedAssetIdsRef.current.delete(assetId)
      void api.deletePortrait(assetId).catch(() => {})
    }
  }

  const handlePortraitFile = async (file: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setPortraitErrorState({
        scope: errorScope,
        message: 'Please select a JPEG, PNG, or WebP portrait image.',
      })
      return
    }

    setPortraitErrorState(null)
    setIsUploadingPortrait(true)

    try {
      const previousPortrait = isCreatingNewMuse ? draftPortrait : activeCharacter.portrait
      const { portrait } = await api.uploadPortrait(file)
      unsavedUploadedAssetIdsRef.current.add(portrait.id)
      if (
        previousPortrait.kind === 'private' &&
        previousPortrait.assetId !== portrait.id &&
        unsavedUploadedAssetIdsRef.current.has(previousPortrait.assetId)
      ) {
        unsavedUploadedAssetIdsRef.current.delete(previousPortrait.assetId)
        void api.deletePortrait(previousPortrait.assetId).catch(() => {})
      }
      onClickSound(1.25)
      const nextPortrait: CharacterDraft['portrait'] = {
        kind: 'private',
        assetId: portrait.id,
      }
      if (isCreatingNewMuse) {
        setDraftPortrait(nextPortrait)
      } else {
        onUpdateCharacterDraft({
          ...activeCharacter,
          portrait: nextPortrait,
        })
      }
    } catch (error: unknown) {
      // CR-016: preserve previous portrait on upload failure
      setPortraitErrorState({
        scope: errorScope,
        message:
          error instanceof Error
            ? error.message
            : 'Unable to upload portrait. Previous portrait preserved.',
      })
    } finally {
      setIsUploadingPortrait(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleArchetypeChange = (nextArchetype: ArchetypeId) => {
    onClickSound(1.04)
    if (isCreatingNewMuse) {
      setDraftArchetype(nextArchetype)
      return
    }
    onUpdateCharacterDraft({
      ...activeCharacter,
      archetype: nextArchetype,
    })
  }

  const handleTraitSlider = (key: keyof CharacterTraits, value: number) => {
    if (isCreatingNewMuse) {
      setDraftTraits((prev) => ({
        ...prev,
        [key]: value,
      }))
      return
    }
    onUpdateCharacterDraft({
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
    if (clean.length > 60) {
      setTraitErrorState({
        scope: errorScope,
        message: 'Each nuance pill must be 60 characters or fewer.',
      })
      return
    }
    if (effectiveTraitPills.length >= 16) {
      setTraitErrorState({
        scope: errorScope,
        message: 'A muse can carry up to 16 persona nuances.',
      })
      return
    }

    setTraitErrorState(null)
    onClickSound(1.1)

    if (!effectiveTraitPills.includes(clean)) {
      if (isCreatingNewMuse) {
        setDraftTraitPills((prev) => [...prev, clean])
      } else {
        onUpdateCharacterDraft({
          ...activeCharacter,
          profile: {
            ...activeCharacter.profile,
            traitPills: [...activeCharacter.profile.traitPills, clean],
          },
        })
      }
    }
    setNewTraitInput('')
  }

  const handleRemoveTraitPill = (pillToRemove: string) => {
    if (effectiveTraitPills.length <= 1) {
      setTraitErrorState({
        scope: errorScope,
        message: 'Keep at least one persona nuance pill.',
      })
      return
    }
    setTraitErrorState(null)
    onClickSound(0.88)

    if (isCreatingNewMuse) {
      setDraftTraitPills((prev) => prev.filter((p) => p !== pillToRemove))
      return
    }

    onUpdateCharacterDraft({
      ...activeCharacter,
      profile: {
        ...activeCharacter.profile,
        traitPills: activeCharacter.profile.traitPills.filter((p) => p !== pillToRemove),
      },
    })
  }

  const handleIntensitySelect = (level: number) => {
    if (isCreatingNewMuse) {
      setDraftScene((prev) => ({ ...prev, intensity: level }))
    } else {
      onChangeIntensity(level)
    }
  }

  const handleScenarioTitleChange = (val: string) => {
    if (isCreatingNewMuse) {
      setDraftScene((prev) => ({ ...prev, title: val }))
    } else {
      onChangeScenarioTitle(val)
    }
  }

  const handleUserRoleChange = (val: string) => {
    if (isCreatingNewMuse) {
      setDraftScene((prev) => ({ ...prev, userRole: val }))
    } else {
      onChangeUserRole(val)
    }
  }

  const handleScenarioSettingChange = (val: string) => {
    if (isCreatingNewMuse) {
      setDraftScene((prev) => ({ ...prev, setting: val }))
    } else {
      onChangeScenarioSetting(val)
    }
  }

  const handleCompleteNewMuse = async () => {
    const cleanName = draftName.trim()
    const cleanEpithet = draftEpithet.trim() || 'A Private Muse on Blush Paper'
    const cleanQuote = draftQuote.trim()
    const cleanSceneTitle = draftScene.title.trim() || 'The Candlelit Parlour'
    const cleanSceneSetting =
      draftScene.setting.trim() || 'Warm amber lamplight and velvet quiet across a private room.'
    const cleanUserRole = draftScene.userRole.trim() || 'Her Confidant'

    if (!cleanName) {
      setNewMuseErrorState({ scope: errorScope, message: 'Muse name is required.' })
      return
    }
    if (!isDraftAgeValid) {
      setNewMuseErrorState({
        scope: errorScope,
        message: 'Muse age must be a whole number of 21 or older.',
      })
      return
    }
    if (!cleanQuote) {
      setNewMuseErrorState({
        scope: errorScope,
        message: 'Opening letter confession cannot be empty.',
      })
      return
    }

    setNewMuseErrorState(null)
    setIsSubmittingNewMuse(true)
    onClickSound(1.3)

    const archLabel = ARCHETYPE_LABEL_MAP[draftArchetype]
    const draftPayload: CharacterDraft = {
      name: cleanName,
      age: parsedDraftAge,
      archetype: draftArchetype,
      traits: { ...draftTraits },
      profile: {
        epithet: cleanEpithet,
        location: cleanSceneTitle,
        hour: '11:30 PM · Late Hour',
        quote: cleanQuote,
        editorialBio: `${cleanName} embodies the ${archLabel.toLowerCase()} archetype—crafted in the private atelier with bespoke traits, scenario staging, and conversation-scoped memory.`,
        voiceSignature: 'Intimate, unhurried, and attuned to your every word.',
        openingMessage: `*I look up as you step into ${cleanSceneTitle}, the warm glow catching my eyes.*\n\n"${cleanQuote}"`,
        traitPills: draftTraitPills.length > 0 ? [...draftTraitPills] : [archLabel, 'Bespoke'],
        sensoryNotes: {
          scent: 'Warm amber, crushed rose & cedarwood',
          soundtrack: 'Late-night vinyl & soft rain',
          libation: 'Vintage red wine in cut crystal',
          attire: 'Silk draped loosely over warm skin',
        },
        defaultScene: {
          title: cleanSceneTitle,
          setting: cleanSceneSetting,
          userRole: cleanUserRole,
          intensity: draftScene.intensity,
        },
      },
      portrait: draftPortrait,
    }

    try {
      if (isSubmittingNewMuseRef.current) return
      isSubmittingNewMuseRef.current = true
      await onCreateNewCharacter(draftPayload)
      if (draftPayload.portrait.kind === 'private') {
        unsavedUploadedAssetIdsRef.current.delete(draftPayload.portrait.assetId)
      }
      setDraftName('Camille Laurent')
      setDraftAgeInput('26')
      setDraftArchetype('seductive')
      setDraftEpithet('The Late-Night Cellist in Suite 4')
      setDraftPortrait({ kind: 'seed', key: 'delphine' })
      setDraftQuote(DEFAULT_NEW_MUSE_QUOTE)
      setDraftTraits(DEFAULT_NEW_MUSE_TRAITS)
      setDraftTraitPills(['Seductive', 'Bespoke', 'Intimate', 'Unfiltered'])
      setDraftScene(DEFAULT_NEW_MUSE_SCENE)
    } catch (error: unknown) {
      setNewMuseErrorState({
        scope: errorScope,
        message: error instanceof Error ? error.message : 'Unable to create custom muse.',
      })
    } finally {
      isSubmittingNewMuseRef.current = false
      setIsSubmittingNewMuse(false)
    }
  }

  const handleConfirmDeleteMuse = async () => {
    setIsDeletingMuse(true)
    setDeleteMuseError(null)
    try {
      await onDeleteCharacter(activeCharacter.id)
      setIsDeleteMuseOpen(false)
    } catch (error: unknown) {
      setDeleteMuseError(error instanceof Error ? error.message : 'Unable to delete muse.')
    } finally {
      setIsDeletingMuse(false)
    }
  }

  const canDeleteActiveMuse = !isCreatingNewMuse && characters.length > 1

  return (
    <section
      id="scene-atelier"
      className="relative z-10 mx-auto max-w-[1200px] px-6 pt-[95px] md:px-10 md:pt-[144px]"
    >
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-[28px] lg:flex-row lg:items-end">
        <div className="max-w-[700px]">
          <div className="mb-[15px] inline-flex items-center gap-[11px]">
            <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[var(--accent-primary)]" />
            <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
              Chapter III · Scenario &amp; Character Atelier
            </span>
          </div>
          <h2 className="type-display text-[var(--ink-heading)]">
            Stage the hour, the portrait, and the heat.
          </h2>
        </div>

        <p className="type-body max-w-[440px] text-[var(--ink-body)]">
          Configure every nuance before the first word is spoken: upload a private portrait,
          dial the roleplay intensity from poetic restraint to unrestrained fever, and save
          her psychological temperament.
        </p>
      </div>

      {/* Muse Selector Strip */}
      <div className="mt-[48px] flex flex-wrap items-center gap-[11px]">
        {characters.map((c, idx) => {
          const active = !isCreatingNewMuse && c.id === activeCharacter.id
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onClickSound(1.0)
                if (isCreatingNewMuse) onCancelNewMuse()
                onSelectCharacter(c.id)
              }}
              className={
                active
                  ? 'pill-button-coral'
                  : 'plasmamorphic-blush-vessel inline-flex items-center gap-[11px] rounded-[300px] px-[20px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-all hover:bg-[var(--accent-primary)]/12'
              }
            >
              <span>
                {String(idx + 1).padStart(2, '0')} · {c.name.split(' ')[0]}
              </span>
              <span className="opacity-75">({ARCHETYPE_LABEL_MAP[c.archetype]})</span>
            </button>
          )
        })}
      </div>

      {/* Optional Custom Muse Creation Banner */}
      {isCreatingNewMuse && (
        <div className="plasmamorphic-blush-vessel shape-90 mt-[40px] p-[28px] md:p-[48px]">
          <div className="flex flex-wrap items-center justify-between gap-[15px]">
            <div>
              <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
                New Muse Inscription
              </span>
              <h3 className="type-heading mt-[8px] text-[var(--ink-heading)]">
                Create &amp; Upload Your Own Muse
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                if (draftPortrait.kind === 'private' && unsavedUploadedAssetIdsRef.current.has(draftPortrait.assetId)) {
                  unsavedUploadedAssetIdsRef.current.delete(draftPortrait.assetId)
                  void api.deletePortrait(draftPortrait.assetId).catch(() => {})
                }
                setDraftPortrait({ kind: 'seed', key: 'delphine' })
                onCancelNewMuse()
              }}
              className="editorial-link type-body font-bold"
            >
              Cancel &amp; Return to {activeCharacter.name}
            </button>
          </div>

          <div className="mt-[40px] grid grid-cols-1 gap-[40px] md:grid-cols-2">
            <div className="flex flex-col gap-[24px]">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">Muse Name</span>
                <input
                  type="text"
                  value={draftName}
                  maxLength={100}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] font-bold text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>

              <div className="grid grid-cols-1 gap-[15px] sm:grid-cols-2">
                <label className="flex flex-col gap-[8px]">
                  <span className="type-body font-bold text-[var(--ink-heading)]">Age (21+)</span>
                  <input
                    type="number"
                    min={21}
                    max={120}
                    value={draftAgeInput}
                    aria-invalid={!isDraftAgeValid}
                    onChange={(e) => setDraftAgeInput(e.target.value)}
                    className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] font-bold text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                  {!isDraftAgeValid && (
                    <span className="text-[16px] font-semibold text-[var(--ink-heading)]" role="alert">
                      Adult installation: age must be 21 or older.
                    </span>
                  )}
                </label>

                <BlushSelect
                  label="Archetype"
                  variant="blush"
                  value={draftArchetype}
                  options={ARCHETYPE_SELECT_OPTIONS}
                  onChange={(val) => setDraftArchetype(val)}
                />
              </div>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">Poetic Epithet</span>
                <input
                  type="text"
                  value={draftEpithet}
                  maxLength={200}
                  onChange={(e) => setDraftEpithet(e.target.value)}
                  className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>
            </div>

            <div className="flex flex-col justify-between gap-[24px]">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Opening Letter Confession
                </span>
                <textarea
                  rows={4}
                  value={draftQuote}
                  maxLength={8000}
                  onChange={(e) => setDraftQuote(e.target.value)}
                  className="no-scrollbar rounded-[40px] border border-[var(--border-accent)] bg-[var(--surface-input)] p-[24px] font-prose-clarkson italic text-[18px] text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>

              {newMuseError && (
                <div
                  role="alert"
                  className="flex items-center gap-[10px] rounded-[24px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[20px] py-[12px] text-[18px] font-semibold text-[var(--ink-heading)]"
                >
                  <AlertCircle className="h-[18px] w-[18px] shrink-0" />
                  <span>{newMuseError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-[15px]">
                <button
                  type="button"
                  disabled={isSubmittingNewMuse || isUploadingPortrait || !isDraftAgeValid || !draftName.trim()}
                  onClick={() => void handleCompleteNewMuse()}
                  className="pill-button-coral disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Sparkles className="h-[18px] w-[18px]" />
                  <span>
                    {isSubmittingNewMuse
                      ? 'Inscribing Muse…'
                      : `Add ${draftName.trim() || 'Muse'} to the Salon`}
                  </span>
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
              if (file) void handlePortraitFile(file)
            }}
            className={`shape-90 relative aspect-[4/5] w-full overflow-hidden bg-[var(--surface-raised)] transition-transform duration-500 ${
              isDraggingOver ? 'scale-[1.02] ring-4 ring-[var(--accent-primary)]' : ''
            }`}
          >
            <img
              src={getPortraitSrc(effectivePortrait)}
              alt={effectiveDisplayName}
              className="h-full w-full object-cover object-center"
            />

            {/* Upload Trigger Overlay inside 90px Vessel */}
            <div className="plasmamorphic-blush-vessel absolute inset-x-[15px] bottom-[15px] rounded-[90px] p-[24px] md:p-[28px]">
              <div className="flex flex-col gap-[11px]">
                <div className="flex items-center justify-between gap-[10px]">
                  <span className="type-heading-sm truncate text-[var(--ink-heading)]">
                    {effectiveDisplayName}
                  </span>
                  <span className="shrink-0 rounded-[300px] bg-[var(--accent-primary)] px-[15px] py-[4px] text-[18px] font-bold text-[var(--ink-on-accent)]">
                    {ARCHETYPE_LABEL_MAP[effectiveArchetype]}
                  </span>
                </div>

                <p className="type-body text-[var(--ink-body)]">
                  Drop any JPEG, PNG, or WebP here or upload a private portrait to re-cast her
                  visual presence.
                </p>

                {portraitError && (
                  <p
                    role="alert"
                    className="rounded-[20px] border border-[var(--accent-primary)] bg-[var(--surface-input)] px-[14px] py-[8px] text-[16px] font-semibold text-[var(--ink-heading)]"
                  >
                    {portraitError}
                  </p>
                )}

                <div className="mt-[6px] flex flex-wrap items-center gap-[11px]">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void handlePortraitFile(file)
                    }}
                  />
                  <button
                    type="button"
                    disabled={isUploadingPortrait}
                    onClick={() => fileInputRef.current?.click()}
                    className="pill-button-coral disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Camera className="h-[18px] w-[18px]" />
                    <span>{isUploadingPortrait ? 'Uploading Portrait…' : 'Upload Portrait'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Archetype & Psychological Trait Sliders */}
          <div className="flex flex-col gap-[28px]">
            <div>
              <h3 className="type-heading-sm text-[var(--ink-heading)]">
                Psychological &amp; Sensual Temperament
              </h3>
              <p className="type-body mt-[8px] text-[var(--ink-body)]">
                Adjust how {effectiveFirstName} balances devotion, boldness, craving, and
                dominance during future replies.
              </p>
            </div>

            {/* Archetype Switcher */}
            <div className="flex flex-wrap gap-[8px]">
              {ARCHETYPE_OPTIONS.map((arch) => {
                const isCurr = effectiveArchetype === arch.id
                return (
                  <button
                    key={arch.id}
                    type="button"
                    aria-pressed={isCurr}
                    onClick={() => handleArchetypeChange(arch.id)}
                    className={
                      isCurr
                        ? 'rounded-[300px] bg-[var(--accent-primary)] px-[20px] py-[6px] text-[18px] font-bold text-[var(--ink-on-accent)]'
                        : 'rounded-[300px] border border-[var(--border-accent)] px-[20px] py-[6px] text-[18px] font-bold text-[var(--ink-heading)] hover:bg-[var(--accent-primary)]/12'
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
                  ['devotion', 'Devotion & Tenderness', effectiveTraits.devotion],
                  ['boldness', 'Uninhibited Boldness', effectiveTraits.boldness],
                  ['passion', 'Sensual Craving & Heat', effectiveTraits.passion],
                  ['command', 'Command & Initiative', effectiveTraits.command],
                ] as const
              ).map(([key, label, val]) => (
                <div key={key} className="flex flex-col gap-[8px]">
                  <div className="flex items-center justify-between text-[18px] font-bold text-[var(--ink-heading)]">
                    <label htmlFor={`slider-${key}`}>{label}</label>
                    <span>{val}%</span>
                  </div>
                  <input
                    id={`slider-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    value={val}
                    onChange={(e) => handleTraitSlider(key, Number(e.target.value))}
                    onMouseUp={() => onClickSound(0.95 + val / 500)}
                    className="coral-range"
                  />
                </div>
              ))}
            </div>

            {/* Custom Trait Pills Manager */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body font-bold text-[var(--ink-heading)]">
                Active Persona Nuances
              </span>
              <div className="flex flex-wrap gap-[8px]">
                {effectiveTraitPills.map((pill) => (
                  <span
                    key={pill}
                    className="inline-flex items-center gap-[8px] rounded-[300px] bg-[var(--accent-primary)] px-[18px] py-[6px] text-[18px] font-bold text-[var(--ink-on-accent)]"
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

              {traitError && (
                <p role="alert" className="text-[16px] font-semibold text-[var(--ink-heading)]">
                  {traitError}
                </p>
              )}

              <div className="mt-[8px] flex gap-[11px]">
                <input
                  type="text"
                  value={newTraitInput}
                  maxLength={60}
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
                  className="w-full rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[24px] py-[8px] text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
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
          <div className="plasmamorphic-blush-vessel shape-90 p-[28px] md:p-[48px]">
            <div className="flex flex-wrap items-baseline justify-between gap-[11px]">
              <div>
                <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--ink-heading)]">
                  Roleplay Intensity Calibration
                </span>
                <h3 className="type-heading mt-[6px] text-[var(--ink-heading)]">
                  Tier {currentTier.roman} · {currentTier.title}
                </h3>
              </div>

              <span className="type-numeral-outlier text-[var(--ink-heading)]">
                {currentTier.roman}
              </span>
            </div>

            <p className="type-body mt-[14px] text-[var(--ink-body)]">
              {currentTier.subtitle}
            </p>

            {/* 5 Intensity Tier Pill Buttons */}
            <div
              role="radiogroup"
              aria-label="Roleplay Intensity Tier"
              className="mt-[28px] grid grid-cols-1 gap-[11px] sm:grid-cols-5"
            >
              {INTENSITY_TIERS.map((tier) => {
                const selected = tier.level === effectiveIntensity
                return (
                  <button
                    key={tier.level}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      onClickSound(0.85 + tier.level * 0.08)
                      handleIntensitySelect(tier.level)
                    }}
                    className={
                      selected
                        ? 'flex flex-col items-center justify-center rounded-[300px] bg-[var(--accent-primary)] px-[15px] py-[14px] text-[var(--ink-on-accent)] transition-transform duration-300 scale-[1.03]'
                        : 'flex flex-col items-center justify-center rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[15px] py-[14px] text-[var(--ink-heading)] transition-all hover:bg-[var(--accent-primary)]/14'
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
            <div className="mt-[28px] border-l-2 border-[var(--accent-primary)] pl-[24px]">
              <span className="type-body font-bold text-[var(--ink-heading)]">
                {currentTier.pacingNote}
              </span>
              <p className="type-prose-letter mt-[8px] italic text-[var(--ink-body)]">
                &ldquo;{currentTier.prosePreview}&rdquo;
              </p>
            </div>
          </div>

          {/* 2. SCENARIO & SCENE CONFIGURATION */}
          <div className="flex flex-col gap-[28px]">
            <div className="flex flex-wrap items-baseline justify-between gap-[11px]">
              <h3 className="type-heading text-[var(--ink-heading)]">
                Scenario &amp; Sensory Stage
              </h3>
              {!isCreatingNewMuse && (
                <button
                  type="button"
                  onClick={() => {
                    onClickSound(0.9)
                    onChangeScenarioTitle(activeCharacter.profile.defaultScene.title)
                    onChangeScenarioSetting(activeCharacter.profile.defaultScene.setting)
                    onChangeUserRole(activeCharacter.profile.defaultScene.userRole)
                    onChangeIntensity(activeCharacter.profile.defaultScene.intensity)
                  }}
                  className="editorial-link type-body inline-flex items-center gap-[8px] font-bold"
                >
                  <RotateCcw className="h-[16px] w-[16px]" />
                  <span>Restore {activeCharacter.name.split(' ')[0]}&apos;s Signature Scene</span>
                </button>
              )}
            </div>

            {/* Curated Scene Preset Pills */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body font-bold text-[var(--ink-heading)]">
                Choose a Curated Setting or Write Your Own Below:
              </span>
              <div className="flex flex-wrap gap-[11px]">
                {SCENARIO_PRESETS.map((preset) => {
                  const isActivePreset = effectiveScenarioTitle === preset.title
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onClickSound(1.06)
                        handleScenarioTitleChange(preset.title)
                        handleScenarioSettingChange(preset.setting)
                        handleUserRoleChange(preset.userRole)
                      }}
                      className={
                        isActivePreset
                          ? 'pill-button-coral'
                          : 'plasmamorphic-blush-vessel rounded-[300px] px-[24px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] hover:bg-[var(--accent-primary)]/12'
                      }
                    >
                      <span>{preset.title}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Active Conversation Title */}
            {!isCreatingNewMuse && activeConversation && (
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Active Conversation Title
                </span>
                <input
                  type="text"
                  value={conversationTitle}
                  maxLength={200}
                  onChange={(e) => onChangeConversationTitle(e.target.value)}
                  className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] font-bold text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>
            )}

            {/* Editable Scenario Inputs */}
            <div className="grid grid-cols-1 gap-[24px] md:grid-cols-2">
              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Scene Title &amp; Location
                </span>
                <input
                  type="text"
                  value={effectiveScenarioTitle}
                  maxLength={200}
                  onChange={(e) => handleScenarioTitleChange(e.target.value)}
                  className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] font-bold text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Your Role in Her Story
                </span>
                <input
                  type="text"
                  value={effectiveUserRole}
                  maxLength={500}
                  onChange={(e) => handleUserRoleChange(e.target.value)}
                  className="rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[28px] py-[11px] text-[18px] font-bold text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-[8px]">
              <span className="type-body font-bold text-[var(--ink-heading)]">
                Opening Sensory Stage &amp; Unspoken Tension
              </span>
              <textarea
                rows={4}
                value={effectiveScenarioSetting}
                maxLength={12000}
                onChange={(e) => handleScenarioSettingChange(e.target.value)}
                className="no-scrollbar rounded-[40px] border border-[var(--border-accent)] bg-[var(--surface-input)] p-[28px] font-prose-clarkson text-[18px] leading-[1.6] text-[var(--ink-body)] focus:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </label>

            {/* Sensory Details Grid */}
            <div className="grid grid-cols-1 gap-[15px] sm:grid-cols-2">
              <div className="plasmamorphic-blush-vessel rounded-[40px] px-[28px] py-[18px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Her Scent &amp; Attire
                </span>
                <p className="type-body mt-[4px] text-[var(--ink-body)]">
                  {activeCharacter.profile.sensoryNotes.scent} ·{' '}
                  {activeCharacter.profile.sensoryNotes.attire}
                </p>
              </div>
              <div className="plasmamorphic-blush-vessel rounded-[40px] px-[28px] py-[18px]">
                <span className="type-body font-bold text-[var(--ink-heading)]">
                  Soundtrack &amp; Libation
                </span>
                <p className="type-body mt-[4px] text-[var(--ink-body)]">
                  {activeCharacter.profile.sensoryNotes.soundtrack} ·{' '}
                  {activeCharacter.profile.sensoryNotes.libation}
                </p>
              </div>
            </div>

            {/* Explicit Save State & Actions Bar */}
            {!isCreatingNewMuse && (
              <div className="plasmamorphic-blush-vessel rounded-[40px] p-[24px]">
                <div className="flex flex-wrap items-center justify-between gap-[15px]">
                  <div className="flex items-center gap-[10px]">
                    <span
                      className={`inline-block h-[10px] w-[10px] rounded-[90px] ${
                        isDirty || saveState === 'error'
                          ? 'bg-[var(--accent-primary)]'
                          : 'bg-[var(--accent-primary)]/45'
                      }`}
                    />
                    <span className="type-body font-bold text-[var(--ink-heading)]">
                      {saveState === 'saving'
                        ? 'Saving changes…'
                        : isDirty
                          ? 'Unsaved edits on blush paper'
                          : saveState === 'saved'
                            ? 'All changes saved to ledger'
                            : 'All changes synced'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-[12px]">
                    {isDirty && (
                      <button
                        type="button"
                        disabled={saveState === 'saving'}
                        onClick={() => {
                          onClickSound(0.9)
                          discardPendingUploadedPortraits()
                          onDiscardAtelierChanges()
                        }}
                        className="editorial-link type-body font-bold disabled:opacity-50"
                      >
                        Discard Draft
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={(!isDirty && saveState !== 'error') || saveState === 'saving'}
                      onClick={() => {
                        onClickSound(1.1)
                        if (activeCharacter.portrait.kind === 'private') {
                          unsavedUploadedAssetIdsRef.current.delete(activeCharacter.portrait.assetId)
                        }
                        void onSaveAtelier()
                      }}
                      className="pill-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saveState === 'saved' && !isDirty ? (
                        <Check className="h-[18px] w-[18px]" />
                      ) : (
                        <Save className="h-[18px] w-[18px]" />
                      )}
                      <span>
                        {saveState === 'saving'
                          ? 'Saving…'
                          : activeConversation
                            ? 'Save Character & Scene'
                            : 'Save Character'}
                      </span>
                    </button>
                  </div>
                </div>

                {saveState === 'error' && saveErrorMessage && (
                  <div
                    role="alert"
                    className="mt-[14px] flex items-center gap-[10px] rounded-[24px] border border-[var(--accent-primary)] bg-[var(--surface-input)] px-[18px] py-[10px] text-[17px] font-semibold text-[var(--ink-heading)]"
                  >
                    <AlertCircle className="h-[18px] w-[18px] shrink-0" />
                    <span>{saveErrorMessage}</span>
                  </div>
                )}
              </div>
            )}

            {/* Final CTA Row for Scenario Setup */}
            {!isCreatingNewMuse && (
              <div className="mt-[8px] flex flex-wrap items-center justify-between gap-[20px]">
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

                {canDeleteActiveMuse && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteMuseError(null)
                      setIsDeleteMuseOpen(true)
                    }}
                    className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--border-accent)] px-[20px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)]"
                  >
                    <Trash2 className="h-[18px] w-[18px]" />
                    <span>Delete Muse</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDeleteDialog
        isOpen={isDeleteMuseOpen}
        title={`Remove ${activeCharacter.name} from the salon?`}
        description="This permanently removes this muse, all of her saved conversations, inscribed memories, and any unshared uploaded portrait."
        affectedItems={[
          `Muse: ${activeCharacter.name} (${ARCHETYPE_LABEL_MAP[activeCharacter.archetype]})`,
          'All conversation threads and message history for this muse',
          'All conversation-scoped memories and pending suggestions',
          ...(activeCharacter.portrait.kind === 'private'
            ? ['Uploaded private portrait file if not referenced by another muse']
            : []),
        ]}
        retentionNote="Confirmed deletion cancels any in-flight reply and removes these records permanently."
        confirmLabel="Delete Muse Permanently"
        isDeleting={isDeletingMuse}
        errorMessage={deleteMuseError}
        onCancel={() => {
          if (!isDeletingMuse) {
            setIsDeleteMuseOpen(false)
            setDeleteMuseError(null)
          }
        }}
        onConfirm={() => void handleConfirmDeleteMuse()}
      />
    </section>
  )
}
