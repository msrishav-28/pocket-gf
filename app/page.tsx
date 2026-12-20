'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import {
  INITIAL_CHARACTERS,
  type CharacterMemory,
  type CharacterMuse,
} from '@/lib/characters-data'
import type {
  ArchetypeId,
  CharacterDraft,
  CharacterRecord,
  ConversationRecord,
  MemoryCategory,
  MemoryDraft,
  MemoryRecord,
  MemorySuggestionRecord,
  Scene,
} from '@/lib/domain/contracts'
import {
  ApiClientError,
  api,
  getPortraitAssetUrl,
  type PinMemoryInput,
  type StarterStoryPreview,
  type UpdateMemoryInput,
} from '@/lib/client/api'
import { soundEngine } from '@/lib/sound-engine'
import { BlushShaderCanvas } from '@/components/blush-shader-canvas'
import { EditorialHeader } from '@/components/editorial-header'
import { CharacterSalonGallery } from '@/components/character-salon-gallery'
import { AngledLetterInterlude } from '@/components/angled-letter-interlude'
import {
  ScenarioSetupAtelier,
  type AtelierSaveState,
} from '@/components/scenario-setup-atelier'
import { MemoryVaultSection } from '@/components/memory-vault-section'
import { CorrespondenceChamberModal } from '@/components/correspondence-chamber-modal'
import { EditorialFooter } from '@/components/editorial-footer'
import { ConflictResolutionDialog } from '@/components/conflict-resolution-dialog'
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import {
  ConversationHistoryDrawer,
  type CreateConversationOptions,
} from '@/components/conversation-history-drawer'

type AuthPhase = 'checking' | 'redirecting' | 'ready' | 'error'

interface ConflictDialogState {
  entityLabel: string
  serverSummary: string
  kind: 'character' | 'conversation' | 'memory'
  latestCharacter?: CharacterRecord
  latestConversation?: ConversationRecord
  latestMemories?: MemoryRecord[]
}

const ARCHETYPE_LABELS: Record<ArchetypeId, string> = {
  traditional: 'Traditional',
  shy: 'Shy',
  outgoing: 'Outgoing',
  sexy: 'Sexy',
  seductive: 'Seductive',
  playful: 'Playful',
  horny: 'Horny',
  edgy: 'Edgy',
}

function resolvePortraitUrl(portrait: CharacterRecord['portrait']): string {
  if (portrait.kind === 'seed') {
    return `/images/char-${portrait.key}.png`
  }
  return getPortraitAssetUrl(portrait.assetId)
}

function formatMemoryTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Inscribed'
  return `Inscribed · ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

function memoryRecordToCharacterMemory(mem: MemoryRecord): CharacterMemory {
  return {
    id: mem.id,
    category: mem.category,
    content: mem.content,
    timestamp: formatMemoryTimestamp(mem.updatedAt || mem.createdAt),
    pinned: mem.pinned,
    emotionalWeight: mem.emotionalWeight,
  }
}

function characterRecordToMuse(
  record: CharacterRecord,
  indexNum: number,
  memories: readonly MemoryRecord[],
): CharacterMuse {
  return {
    id: record.id,
    index: String(indexNum + 1).padStart(2, '0'),
    name: record.name,
    age: record.age,
    archetype: record.archetype,
    archetypeLabel: ARCHETYPE_LABELS[record.archetype],
    epithet: record.profile.epithet,
    location: record.profile.location,
    hour: record.profile.hour,
    portrait: resolvePortraitUrl(record.portrait),
    quote: record.profile.quote,
    editorialBio: record.profile.editorialBio,
    voiceSignature: record.profile.voiceSignature,
    defaultIntensity: record.profile.defaultScene.intensity,
    defaultScenarioTitle: record.profile.defaultScene.title,
    defaultScenarioSetting: record.profile.defaultScene.setting,
    defaultUserRole: record.profile.defaultScene.userRole,
    openingMessage: record.profile.openingMessage,
    traits: record.traits,
    traitPills: record.profile.traitPills,
    sensoryNotes: record.profile.sensoryNotes,
    memories: memories.map(memoryRecordToCharacterMemory),
  }
}

function buildLocalStarterPreview(character: CharacterRecord | null): StarterStoryPreview | null {
  if (!character?.seedKey) return null
  const seed = INITIAL_CHARACTERS.find((item) => item.id === character.seedKey)
  if (!seed) return null
  return {
    label: 'Fictional starter context',
    characterName: character.name,
    seedKey: character.seedKey,
    memories: seed.memories.map((m) => ({
      category: m.category,
      content: m.content,
      pinned: m.pinned,
      emotionalWeight: m.emotionalWeight,
    })),
  }
}

function cloneCharacterRecord(record: CharacterRecord): CharacterRecord {
  return {
    ...record,
    traits: { ...record.traits },
    portrait: { ...record.portrait },
    profile: {
      ...record.profile,
      traitPills: [...record.profile.traitPills],
      sensoryNotes: { ...record.profile.sensoryNotes },
      defaultScene: { ...record.profile.defaultScene },
    },
  }
}

function areCharactersEqual(a: CharacterRecord, b: CharacterRecord): boolean {
  return (
    a.name === b.name &&
    a.age === b.age &&
    a.archetype === b.archetype &&
    a.traits.devotion === b.traits.devotion &&
    a.traits.boldness === b.traits.boldness &&
    a.traits.passion === b.traits.passion &&
    a.traits.command === b.traits.command &&
    JSON.stringify(a.portrait) === JSON.stringify(b.portrait) &&
    JSON.stringify(a.profile) === JSON.stringify(b.profile)
  )
}

function areScenesEqual(a: Scene, b: Scene): boolean {
  return (
    a.title === b.title &&
    a.setting === b.setting &&
    a.userRole === b.userRole &&
    a.intensity === b.intensity
  )
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

const subscribeSoundSnapshot = (listener: () => void) => soundEngine.subscribe(listener)
const getSoundEnabledSnapshot = () => soundEngine.isEnabled()
const getServerSoundEnabledSnapshot = () => false

export default function MaisonDuDesirPage() {
  const router = useRouter()

  const soundEnabled = useSyncExternalStore(
    subscribeSoundSnapshot,
    getSoundEnabledSnapshot,
    getServerSoundEnabledSnapshot,
  )

  // Auth & initialization gate (never flashes private data before auth check resolves)
  const [authPhase, setAuthPhase] = useState<AuthPhase>('checking')
  const [authError, setAuthError] = useState<string | null>(null)
  const [ownerEmail, setOwnerEmail] = useState<string | undefined>(undefined)
  const [isSigningOut, setIsSigningOut] = useState(false)

  // Authoritative character list + editable draft for active character
  const [characterRecords, setCharacterRecords] = useState<CharacterRecord[]>([])
  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(null)
  const [characterDraft, setCharacterDraft] = useState<CharacterRecord | null>(null)

  // Conversations per active character
  const [conversations, setConversations] = useState<ConversationRecord[]>([])
  const [conversationsNextCursor, setConversationsNextCursor] = useState<string | null>(null)
  const [isLoadingMoreConversations, setIsLoadingMoreConversations] = useState(false)
  const [activeConversation, setActiveConversation] = useState<ConversationRecord | null>(null)

  // Scene & conversation title draft
  const [conversationTitleDraft, setConversationTitleDraft] = useState('')
  const [sceneDraft, setSceneDraft] = useState<Scene>({
    title: '',
    setting: '',
    userRole: '',
    intensity: 2,
  })

  // Atelier Save State
  const [atelierSaveState, setAtelierSaveState] = useState<AtelierSaveState>('clean')
  const [atelierSaveError, setAtelierSaveError] = useState<string | null>(null)

  // Conversation-scoped Memories & AI Suggestions
  const [memories, setMemories] = useState<MemoryRecord[]>([])
  const [starterStoryPreview, setStarterStoryPreview] = useState<StarterStoryPreview | null>(null)
  const [suggestions, setSuggestions] = useState<MemorySuggestionRecord[]>([])
  const [isLoadingMemories, setIsLoadingMemories] = useState(false)
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false)
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null)
  const [busySuggestionId, setBusySuggestionId] = useState<string | null>(null)
  const [memoryError, setMemoryError] = useState<string | null>(null)
  const [isMemoryDirty, setIsMemoryDirty] = useState(false)

  // Atmosphere & UI Modals / Drawers
  const [fluidityMode, setFluidityMode] = useState<'silk' | 'subtle' | 'still'>('silk')
  const [isChamberOpen, setIsChamberOpen] = useState(false)
  const [isCreatingNewMuse, setIsCreatingNewMuse] = useState(false)
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false)
  const [isCreatingConversation, setIsCreatingConversation] = useState(false)
  const [historyDrawerError, setHistoryDrawerError] = useState<string | null>(null)

  // Conversation delete confirmation
  const [conversationPendingDelete, setConversationPendingDelete] =
    useState<ConversationRecord | null>(null)
  const [isDeletingConversation, setIsDeletingConversation] = useState(false)
  const [deleteConversationError, setDeleteConversationError] = useState<string | null>(null)

  // Optimistic revision conflict dialog (CR-004)
  const [conflictState, setConflictState] = useState<ConflictDialogState | null>(null)
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    title: string
    description: string
    confirmLabel: string
    onConfirm: () => void | Promise<void>
  } | null>(null)
  const [isRecoveryCreatingMuse, setIsRecoveryCreatingMuse] = useState(false)

  const workspaceLoadAbortRef = useRef<AbortController | null>(null)
  const activeCharacterIdRef = useRef<string | null>(null)
  const activeConversationIdRef = useRef<string | null>(null)

  useEffect(() => {
    activeCharacterIdRef.current = activeCharacterId
    activeConversationIdRef.current = activeConversation?.id ?? null
  }, [activeCharacterId, activeConversation?.id])

  const redirectForAuthError = useCallback(
    (error: unknown): boolean => {
      if (!(error instanceof ApiClientError)) return false
      if (error.code === 'AUTH_REQUIRED' || error.status === 401) {
        setAuthPhase('redirecting')
        router.replace('/login')
        return true
      }
      if (error.code === 'TWO_FACTOR_REQUIRED') {
        setAuthPhase('redirecting')
        router.replace('/2fa')
        return true
      }
      if (error.code === 'AGE_VERIFICATION_REQUIRED') {
        setAuthPhase('redirecting')
        router.replace('/setup')
        return true
      }
      return false
    },
    [router],
  )

  const loadConversationDetails = useCallback(
    async (
      conversation: ConversationRecord | null,
      fallbackCharacter: CharacterRecord,
      signal?: AbortSignal,
    ) => {
      if (!conversation) {
        setActiveConversation(null)
        setConversationTitleDraft('')
        setSceneDraft({ ...fallbackCharacter.profile.defaultScene })
        setMemories([])
        setSuggestions([])
        setStarterStoryPreview(buildLocalStarterPreview(fallbackCharacter))
        setIsLoadingMemories(false)
        setMemoryError(null)
        setSuggestionsError(null)
        return
      }

      activeConversationIdRef.current = conversation.id
      setActiveConversation(conversation)
      setConversationTitleDraft(conversation.title)
      setSceneDraft({ ...conversation.scene })
      setIsLoadingMemories(true)
      setMemoryError(null)
      setSuggestionsError(null)

      try {
        const [memRes, sugRes] = await Promise.all([
          api.listMemories(conversation.id, signal),
          api.listMemorySuggestions(conversation.id, { signal }),
        ])
        if (
          signal?.aborted ||
          activeCharacterIdRef.current !== fallbackCharacter.id ||
          activeConversationIdRef.current !== conversation.id
        ) {
          return
        }
        setMemories(memRes.memories)
        setStarterStoryPreview(memRes.starterStoryPreview)
        setSuggestions(sugRes.suggestions)
      } catch (error: unknown) {
        if (isAbortError(error) || signal?.aborted) return
        if (redirectForAuthError(error)) return
        setMemoryError(error instanceof Error ? error.message : 'Failed to load conversation memories.')
      } finally {
        if (!signal?.aborted) {
          setIsLoadingMemories(false)
        }
      }
    },
    [redirectForAuthError],
  )

  const loadCharacterWorkspace = useCallback(
    async (character: CharacterRecord, preferredConversationId?: string) => {
      workspaceLoadAbortRef.current?.abort()
      const controller = new AbortController()
      workspaceLoadAbortRef.current = controller

      setCharacterDraft(cloneCharacterRecord(character))
      setAtelierSaveState('clean')
      setAtelierSaveError(null)
      activeConversationIdRef.current = null
      setActiveConversation(null)
      setConversationTitleDraft('')
      setSceneDraft({ ...character.profile.defaultScene })
      setMemories([])
      setSuggestions([])
      setConversations([])
      setConversationsNextCursor(null)
      setStarterStoryPreview(buildLocalStarterPreview(character))

      try {
        const convPage = await api.listConversations(character.id, {
          limit: 20,
          signal: controller.signal,
        })
        if (controller.signal.aborted || activeCharacterIdRef.current !== character.id) return

        setConversations(convPage.items)
        setConversationsNextCursor(convPage.nextCursor)

        const targetConversation =
          (preferredConversationId
            ? convPage.items.find((c) => c.id === preferredConversationId)
            : undefined) ??
          convPage.items[0] ??
          null

        await loadConversationDetails(targetConversation, character, controller.signal)
      } catch (error: unknown) {
        if (isAbortError(error) || controller.signal.aborted) return
        if (redirectForAuthError(error)) return
        setMemoryError(
          error instanceof Error ? error.message : 'Unable to load character conversations.',
        )
      }
    },
    [loadConversationDetails, redirectForAuthError],
  )

  const runBootstrap = useCallback(async () => {
    try {
      const status = await api.getSetupStatus()
      if (!status.initialized || !status.ageDeclared21Plus) {
        setAuthPhase('redirecting')
        router.replace('/setup')
        return
      }
      if (status.twoFactorPending || (status.hostedRequire2fa && !status.twoFactorEnabled)) {
        setAuthPhase('redirecting')
        router.replace('/2fa')
        return
      }
      if (!status.authenticated) {
        setAuthPhase('redirecting')
        router.replace('/login')
        return
      }

      const [sessionRes, charsRes] = await Promise.all([
        api.getAuthSession().catch(() => null),
        api.listCharacters(),
      ])

      setOwnerEmail(sessionRes?.user?.email)
      setCharacterRecords(charsRes.characters)

      if (charsRes.characters.length > 0) {
        const first = charsRes.characters[0]
        setActiveCharacterId(first.id)
        activeCharacterIdRef.current = first.id
        await loadCharacterWorkspace(first)
      }

      setAuthPhase('ready')
    } catch (error: unknown) {
      if (redirectForAuthError(error)) return
      setAuthPhase('error')
      setAuthError(
        error instanceof Error ? error.message : 'Unable to verify salon session.',
      )
    }
  }, [loadCharacterWorkspace, redirectForAuthError, router])

  const handleRetryBootstrap = useCallback(() => {
    setAuthPhase('checking')
    setAuthError(null)
    void runBootstrap()
  }, [runBootstrap])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runBootstrap()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      workspaceLoadAbortRef.current?.abort()
      soundEngine.mute()
    }
  }, [runBootstrap])

  const activeServerCharacter = useMemo(() => {
    if (!activeCharacterId) return characterRecords[0] ?? null
    return characterRecords.find((c) => c.id === activeCharacterId) ?? characterRecords[0] ?? null
  }, [activeCharacterId, characterRecords])

  const activeDraftCharacter = characterDraft ?? activeServerCharacter

  const isCharacterDirty = useMemo(() => {
    if (!activeServerCharacter || !activeDraftCharacter) return false
    return !areCharactersEqual(activeServerCharacter, activeDraftCharacter)
  }, [activeDraftCharacter, activeServerCharacter])

  const isSceneDirty = useMemo(() => {
    if (!activeServerCharacter) return false
    if (activeConversation) {
      return (
        conversationTitleDraft !== activeConversation.title ||
        !areScenesEqual(sceneDraft, activeConversation.scene)
      )
    }
    return !areScenesEqual(sceneDraft, activeServerCharacter.profile.defaultScene)
  }, [activeConversation, activeServerCharacter, conversationTitleDraft, sceneDraft])

  const isAtelierDirty = isCharacterDirty || isSceneDirty
  const hasUnsavedChanges = isAtelierDirty || isMemoryDirty || isCreatingNewMuse

  // Browser leave warning when edits remain unsaved
  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const effectiveAtelierSaveState: AtelierSaveState =
    atelierSaveState === 'saving'
      ? 'saving'
      : atelierSaveState === 'error'
        ? 'error'
        : isAtelierDirty
          ? 'dirty'
          : atelierSaveState === 'saved'
            ? 'saved'
            : 'clean'

  // Derived CharacterMuse view models for existing gallery/interlude/header/footer components
  const characterMuses = useMemo<CharacterMuse[]>(
    () =>
      characterRecords.map((record, index) => {
        const displayRecord =
          activeDraftCharacter && record.id === activeDraftCharacter.id
            ? activeDraftCharacter
            : record
        const mems = record.id === activeServerCharacter?.id ? memories : []
        return characterRecordToMuse(displayRecord, index, mems)
      }),
    [activeDraftCharacter, activeServerCharacter?.id, characterRecords, memories],
  )

  const activeMuse = useMemo<CharacterMuse | null>(() => {
    if (!activeServerCharacter) return null
    const found = characterMuses.find((m) => m.id === activeServerCharacter.id)
    return found ?? characterMuses[0] ?? null
  }, [activeServerCharacter, characterMuses])

  const applySelectCharacter = useCallback(
    (characterId: string) => {
      const target = characterRecords.find((c) => c.id === characterId)
      if (!target) return
      setActiveCharacterId(target.id)
      activeCharacterIdRef.current = target.id
      setIsCreatingNewMuse(false)
      void loadCharacterWorkspace(target)
    },
    [characterRecords, loadCharacterWorkspace],
  )

  const handleSelectCharacter = useCallback(
    (characterId: string) => {
      if (characterId === activeCharacterId && !isCreatingNewMuse) return
      if (hasUnsavedChanges) {
        setPendingConfirmAction({
          title: 'Discard unsaved edits?',
          description: 'You have unsaved changes on blush paper. Discard unsaved edits and switch muse?',
          confirmLabel: 'Discard & Switch',
          onConfirm: () => applySelectCharacter(characterId),
        })
        return
      }
      applySelectCharacter(characterId)
    },
    [activeCharacterId, applySelectCharacter, hasUnsavedChanges, isCreatingNewMuse],
  )

  const scrollToSceneAtelier = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const el = document.getElementById('scene-atelier')
    el?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' })
  }

  const handleConfigureSceneForMuse = useCallback(
    (muse: CharacterMuse) => {
      handleSelectCharacter(muse.id)
      scrollToSceneAtelier()
    },
    [handleSelectCharacter],
  )

  const handleOpenNewMuseCreator = useCallback(() => {
    setIsCreatingNewMuse(true)
    scrollToSceneAtelier()
  }, [])

  const handleStartCorrespondence = useCallback(
    (muse?: CharacterMuse) => {
      const openChamber = () => {
        if (muse && muse.id !== activeCharacterId) {
          const target = characterRecords.find((c) => c.id === muse.id)
          if (target) {
            setActiveCharacterId(target.id)
            activeCharacterIdRef.current = target.id
            setIsCreatingNewMuse(false)
            void loadCharacterWorkspace(target)
          }
        }
        soundEngine.playWaxSealChord()
        setIsChamberOpen(true)
      }

      if (muse && muse.id !== activeCharacterId && hasUnsavedChanges) {
        setPendingConfirmAction({
          title: 'Discard unsaved edits?',
          description: 'You have unsaved changes on blush paper. Discard unsaved edits and switch muse?',
          confirmLabel: 'Discard & Open Letters',
          onConfirm: openChamber,
        })
        return
      }
      openChamber()
    },
    [activeCharacterId, characterRecords, hasUnsavedChanges, loadCharacterWorkspace],
  )

  const handleUpdateCharacterDraft = useCallback((updated: CharacterRecord) => {
    setCharacterDraft(cloneCharacterRecord(updated))
    setAtelierSaveError(null)
    setAtelierSaveState((prev) => (prev === 'error' || prev === 'saved' ? 'clean' : prev))
  }, [])

  const updateSceneField = useCallback((patch: Partial<Scene>) => {
    setSceneDraft((prev) => ({ ...prev, ...patch }))
    setAtelierSaveError(null)
    setAtelierSaveState((prev) => (prev === 'error' || prev === 'saved' ? 'clean' : prev))
  }, [])

  const updateConversationTitleField = useCallback((title: string) => {
    setConversationTitleDraft(title)
    setAtelierSaveError(null)
    setAtelierSaveState((prev) => (prev === 'error' || prev === 'saved' ? 'clean' : prev))
  }, [])

  const handleDiscardAtelierChanges = useCallback(() => {
    if (!activeServerCharacter) return
    setCharacterDraft(cloneCharacterRecord(activeServerCharacter))
    if (activeConversation) {
      setConversationTitleDraft(activeConversation.title)
      setSceneDraft({ ...activeConversation.scene })
    } else {
      setConversationTitleDraft('')
      setSceneDraft({ ...activeServerCharacter.profile.defaultScene })
    }
    setAtelierSaveState('clean')
    setAtelierSaveError(null)
  }, [activeConversation, activeServerCharacter])

  const handleSaveAtelier = useCallback(async () => {
    if (!activeServerCharacter || !activeDraftCharacter) return
    if (!isAtelierDirty && atelierSaveState !== 'error') return

    setAtelierSaveState('saving')
    setAtelierSaveError(null)

    try {
      const shouldUpdateCharacter =
        isCharacterDirty || (!activeConversation && isSceneDirty)

      if (shouldUpdateCharacter) {
        const nextProfile =
          !activeConversation && isSceneDirty
            ? { ...activeDraftCharacter.profile, defaultScene: { ...sceneDraft } }
            : activeDraftCharacter.profile

        try {
          const { character: updatedChar } = await api.updateCharacter(
            activeServerCharacter.id,
            {
              name: activeDraftCharacter.name,
              age: activeDraftCharacter.age,
              archetype: activeDraftCharacter.archetype,
              traits: activeDraftCharacter.traits,
              profile: nextProfile,
              portrait: activeDraftCharacter.portrait,
              revision: activeServerCharacter.revision,
            },
          )
          // CR-005: updating character updates records & draft without touching chat history
          setCharacterRecords((prev) =>
            prev.map((c) => (c.id === updatedChar.id ? updatedChar : c)),
          )
          setCharacterDraft(cloneCharacterRecord(updatedChar))
          if (!activeConversation) {
            setSceneDraft({ ...updatedChar.profile.defaultScene })
          }
        } catch (error: unknown) {
          if (
            error instanceof ApiClientError &&
            (error.status === 409 || error.code === 'CONFLICT')
          ) {
            const { character: latest } = await api.getCharacter(activeServerCharacter.id)
            setAtelierSaveState('error')
            setAtelierSaveError(
              'Character was modified elsewhere. Review conflict before saving.',
            )
            setConflictState({
              kind: 'character',
              entityLabel: 'Muse Profile',
              serverSummary: `${latest.name} (${ARCHETYPE_LABELS[latest.archetype]}, revision ${latest.revision}) updated at ${new Date(latest.updatedAt).toLocaleString()}`,
              latestCharacter: latest,
            })
            return
          }
          throw error
        }
      }

      if (activeConversation && isSceneDirty) {
        const trimmedTitle = conversationTitleDraft.trim() || activeConversation.title
        try {
          const { conversation: updatedConv } = await api.updateConversation(
            activeConversation.id,
            {
              title: trimmedTitle,
              scene: { ...sceneDraft },
              revision: activeConversation.revision,
            },
          )
          setActiveConversation(updatedConv)
          setConversations((prev) =>
            prev.map((c) => (c.id === updatedConv.id ? updatedConv : c)),
          )
          setConversationTitleDraft(updatedConv.title)
          setSceneDraft({ ...updatedConv.scene })
        } catch (error: unknown) {
          if (
            error instanceof ApiClientError &&
            (error.status === 409 || error.code === 'CONFLICT')
          ) {
            const { conversation: latest } = await api.getConversation(activeConversation.id)
            setAtelierSaveState('error')
            setAtelierSaveError(
              'Conversation scene was modified elsewhere. Review conflict before saving.',
            )
            setConflictState({
              kind: 'conversation',
              entityLabel: 'Conversation Scene',
              serverSummary: `"${latest.title}" · Scene: ${latest.scene.title} · Intensity ${latest.scene.intensity}/5 (revision ${latest.revision})`,
              latestConversation: latest,
            })
            return
          }
          throw error
        }
      }

      setAtelierSaveState('saved')
    } catch (error: unknown) {
      if (redirectForAuthError(error)) return
      setAtelierSaveState('error')
      setAtelierSaveError(
        error instanceof Error ? error.message : 'Unable to save changes.',
      )
    }
  }, [
    activeConversation,
    activeDraftCharacter,
    activeServerCharacter,
    atelierSaveState,
    conversationTitleDraft,
    isAtelierDirty,
    isCharacterDirty,
    isSceneDirty,
    redirectForAuthError,
    sceneDraft,
  ])

  const handleGenerationSettled = useCallback((settledConvId: string) => {
    if (activeConversationIdRef.current === settledConvId) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === settledConvId ? { ...c, updatedAt: new Date().toISOString() } : c,
        ),
      )
    }
  }, [])

  const handleNibClickSound = useCallback((p?: number) => {
    soundEngine.playNibClick(p)
  }, [])

  const handleCreateNewCharacter = useCallback(
    async (draft: CharacterDraft) => {
      const { character: created } = await api.createCharacter(draft)
      setCharacterRecords((prev) => [...prev, created])
      setActiveCharacterId(created.id)
      activeCharacterIdRef.current = created.id
      setIsCreatingNewMuse(false)
      await loadCharacterWorkspace(created)
    },
    [loadCharacterWorkspace],
  )

  const handleDeleteCharacter = useCallback(
    async (characterId: string) => {
      await api.deleteCharacter(characterId)
      const remaining = characterRecords.filter((c) => c.id !== characterId)
      setCharacterRecords(remaining)
      if (remaining.length > 0) {
        const next = remaining[0]
        setActiveCharacterId(next.id)
        activeCharacterIdRef.current = next.id
        await loadCharacterWorkspace(next)
      } else {
        setActiveCharacterId(null)
        setCharacterDraft(null)
        setConversations([])
        setActiveConversation(null)
        setMemories([])
        setSuggestions([])
      }
    },
    [characterRecords, loadCharacterWorkspace],
  )

  const handleCreateConversation = useCallback(
    async (options: CreateConversationOptions): Promise<ConversationRecord | null> => {
      if (!activeServerCharacter) return null
      setIsCreatingConversation(true)
      setHistoryDrawerError(null)
      try {
        const starterMemories =
          options.includeStarterMemories && starterStoryPreview?.memories.length
            ? starterStoryPreview.memories
            : undefined

        const baseScene: Scene = activeConversation
          ? { ...sceneDraft }
          : { ...activeServerCharacter.profile.defaultScene, ...sceneDraft }

        const { conversation: created } = await api.createConversation({
          characterId: activeServerCharacter.id,
          title: options.title,
          scene: {
            title: baseScene.title.trim() || activeServerCharacter.profile.defaultScene.title,
            setting: baseScene.setting.trim() || activeServerCharacter.profile.defaultScene.setting,
            userRole: baseScene.userRole.trim() || activeServerCharacter.profile.defaultScene.userRole,
            intensity: baseScene.intensity,
          },
          ...(starterMemories ? { starterMemories } : {}),
        })

        setConversations((prev) => [created, ...prev])
        await loadConversationDetails(created, activeServerCharacter)
        return created
      } catch (error: unknown) {
        if (redirectForAuthError(error)) return null
        setHistoryDrawerError(
          error instanceof Error ? error.message : 'Unable to create conversation.',
        )
        return null
      } finally {
        setIsCreatingConversation(false)
      }
    },
    [
      activeConversation,
      activeServerCharacter,
      loadConversationDetails,
      redirectForAuthError,
      sceneDraft,
      starterStoryPreview,
    ],
  )

  const handleEnsureConversation = useCallback(async (): Promise<ConversationRecord> => {
    if (activeConversation) return activeConversation
    if (!activeServerCharacter) {
      throw new Error('No active character available.')
    }
    const firstName = activeServerCharacter.name.split(' ')[0] || activeServerCharacter.name
    const title = conversationTitleDraft.trim() || `Evening with ${firstName}`
    const { conversation: created } = await api.createConversation({
      characterId: activeServerCharacter.id,
      title,
      scene: {
        title: sceneDraft.title.trim() || activeServerCharacter.profile.defaultScene.title,
        setting: sceneDraft.setting.trim() || activeServerCharacter.profile.defaultScene.setting,
        userRole: sceneDraft.userRole.trim() || activeServerCharacter.profile.defaultScene.userRole,
        intensity: sceneDraft.intensity,
      },
    })
    setConversations((prev) => [created, ...prev])
    await loadConversationDetails(created, activeServerCharacter)
    return created
  }, [
    activeConversation,
    activeServerCharacter,
    conversationTitleDraft,
    loadConversationDetails,
    sceneDraft,
  ])

  const handleSelectConversation = useCallback(
    async (conversationId: string) => {
      if (!activeServerCharacter) return
      if (conversationId === activeConversation?.id) {
        setIsHistoryDrawerOpen(false)
        return
      }
      const switchToConversation = async () => {
        const target = conversations.find((c) => c.id === conversationId)
        if (!target) return
        setIsHistoryDrawerOpen(false)
        await loadConversationDetails(target, activeServerCharacter)
      }
      if (isSceneDirty || isMemoryDirty) {
        setPendingConfirmAction({
          title: 'Discard unsaved scene or memory edits?',
          description: 'Discard your unsaved scene or memory edits and switch conversation?',
          confirmLabel: 'Discard & Switch',
          onConfirm: switchToConversation,
        })
        return
      }
      await switchToConversation()
    },
    [
      activeConversation?.id,
      activeServerCharacter,
      conversations,
      isMemoryDirty,
      isSceneDirty,
      loadConversationDetails,
    ],
  )

  const handleLoadMoreConversations = useCallback(async () => {
    if (!activeServerCharacter || !conversationsNextCursor || isLoadingMoreConversations) return
    setIsLoadingMoreConversations(true)
    setHistoryDrawerError(null)
    try {
      const page = await api.listConversations(activeServerCharacter.id, {
        limit: 20,
        before: conversationsNextCursor,
      })
      if (activeCharacterIdRef.current !== activeServerCharacter.id) return
      setConversations((prev) => {
        const seen = new Set(prev.map((c) => c.id))
        return [...prev, ...page.items.filter((c) => !seen.has(c.id))]
      })
      setConversationsNextCursor(page.nextCursor)
    } catch (error: unknown) {
      if (redirectForAuthError(error)) return
      setHistoryDrawerError(
        error instanceof Error ? error.message : 'Unable to load earlier conversations.',
      )
    } finally {
      setIsLoadingMoreConversations(false)
    }
  }, [activeServerCharacter, conversationsNextCursor, isLoadingMoreConversations, redirectForAuthError])

  const handleRequestDeleteConversation = useCallback(
    (conversationId: string) => {
      const target = conversations.find((c) => c.id === conversationId)
      if (!target) return
      setDeleteConversationError(null)
      setConversationPendingDelete(target)
    },
    [conversations],
  )

  const handleConfirmDeleteConversation = useCallback(async () => {
    if (!conversationPendingDelete || !activeServerCharacter || isDeletingConversation) return
    const deletingId = conversationPendingDelete.id
    setIsDeletingConversation(true)
    setDeleteConversationError(null)
    try {
      await api.deleteConversation(deletingId)
      const remaining = conversations.filter((c) => c.id !== deletingId)
      setConversations(remaining)
      setConversationPendingDelete(null)
      if (activeConversation?.id === deletingId) {
        const nextConv = remaining[0] ?? null
        await loadConversationDetails(nextConv, activeServerCharacter)
      }
    } catch (error: unknown) {
      if (redirectForAuthError(error)) return
      setDeleteConversationError(
        error instanceof Error ? error.message : 'Unable to delete conversation.',
      )
    } finally {
      setIsDeletingConversation(false)
    }
  }, [
    activeConversation,
    activeServerCharacter,
    conversationPendingDelete,
    conversations,
    isDeletingConversation,
    loadConversationDetails,
    redirectForAuthError,
  ])

  // Memory Vault CRUD Handlers
  const handleCreateMemory = useCallback(
    async (draft: MemoryDraft) => {
      if (!activeConversation) {
        throw new Error('Start or select a conversation first.')
      }
      soundEngine.playMemoryChime(false)
      const { memory } = await api.createMemory(activeConversation.id, draft)
      if (activeConversationIdRef.current !== activeConversation.id) return
      setMemories((prev) => [memory, ...prev])
    },
    [activeConversation],
  )

  const handleUpdateMemory = useCallback(
    async (memoryId: string, input: UpdateMemoryInput) => {
      if (!activeConversation) return
      try {
        soundEngine.playMemoryChime(false)
        const { memory } = await api.updateMemory(activeConversation.id, memoryId, input)
        if (activeConversationIdRef.current !== activeConversation.id) return
        setMemories((prev) => prev.map((m) => (m.id === memory.id ? memory : m)))
      } catch (error: unknown) {
        if (
          error instanceof ApiClientError &&
          (error.status === 409 || error.code === 'CONFLICT')
        ) {
          const refreshed = await api.listMemories(activeConversation.id)
          const latest = refreshed.memories.find((m) => m.id === memoryId)
          setConflictState({
            kind: 'memory',
            entityLabel: 'Memory Ledger Entry',
            serverSummary: latest
              ? `${latest.category} (revision ${latest.revision}): "${latest.content.slice(0, 140)}"`
              : 'This memory was modified or deleted in another session.',
            latestMemories: refreshed.memories,
          })
        }
        throw error
      }
    },
    [activeConversation],
  )

  const handleTogglePinMemory = useCallback(
    async (memoryId: string, input: PinMemoryInput) => {
      if (!activeConversation) return
      try {
        soundEngine.playNibClick(1.1)
        const { memory } = await api.updateMemory(activeConversation.id, memoryId, input)
        if (activeConversationIdRef.current !== activeConversation.id) return
        setMemories((prev) => prev.map((m) => (m.id === memory.id ? memory : m)))
      } catch (error: unknown) {
        if (
          error instanceof ApiClientError &&
          (error.status === 409 || error.code === 'CONFLICT')
        ) {
          const refreshed = await api.listMemories(activeConversation.id)
          const latest = refreshed.memories.find((m) => m.id === memoryId)
          setConflictState({
            kind: 'memory',
            entityLabel: 'Memory Ledger Entry',
            serverSummary: latest
              ? `${latest.category} (revision ${latest.revision}): "${latest.content.slice(0, 140)}"`
              : 'This memory was modified or deleted in another session.',
            latestMemories: refreshed.memories,
          })
          return
        }
        setMemoryError(error instanceof Error ? error.message : 'Unable to toggle pin.')
      }
    },
    [activeConversation],
  )

  const handleDeleteMemory = useCallback(
    async (memoryId: string) => {
      if (!activeConversation) return
      soundEngine.playMemoryChime(true)
      await api.deleteMemory(activeConversation.id, memoryId)
      if (activeConversationIdRef.current !== activeConversation.id) return
      setMemories((prev) => prev.filter((m) => m.id !== memoryId))
    },
    [activeConversation],
  )

  const handleCopyStarterMemories = useCallback(
    async (starterMems: readonly MemoryDraft[]) => {
      if (!activeConversation) return
      const createdList: MemoryRecord[] = []
      for (const draft of starterMems) {
        const { memory } = await api.createMemory(activeConversation.id, draft)
        createdList.push(memory)
      }
      if (activeConversationIdRef.current !== activeConversation.id) return
      setMemories((prev) => [...createdList.reverse(), ...prev])
    },
    [activeConversation],
  )

  const handleStartConversationFromVault = useCallback(
    async (options: { includeStarterMemories: boolean }) => {
      if (!activeServerCharacter) return
      const firstName = activeServerCharacter.name.split(' ')[0] || activeServerCharacter.name
      await handleCreateConversation({
        title: `Evening with ${firstName}`,
        includeStarterMemories: options.includeStarterMemories,
      })
    },
    [activeServerCharacter, handleCreateConversation],
  )

  const handleRequestSuggestions = useCallback(async () => {
    if (!activeConversation || isGeneratingSuggestions) return
    setIsGeneratingSuggestions(true)
    setSuggestionsError(null)
    const targetConvId = activeConversation.id
    try {
      const res = await api.generateMemorySuggestions(targetConvId, { maxSuggestions: 3 })
      if (activeConversationIdRef.current !== targetConvId) return
      setSuggestions((prev) => [...res.suggestions, ...prev])
    } catch (error: unknown) {
      if (redirectForAuthError(error)) return
      setSuggestionsError(
        error instanceof Error ? error.message : 'Unable to generate memory suggestions.',
      )
    } finally {
      setIsGeneratingSuggestions(false)
    }
  }, [activeConversation, isGeneratingSuggestions, redirectForAuthError])

  const handleApproveSuggestion = useCallback(
    async (suggestionId: string) => {
      if (!activeConversation || busySuggestionId) return
      setBusySuggestionId(suggestionId)
      setSuggestionsError(null)
      const targetConvId = activeConversation.id
      try {
        const res = await api.approveMemorySuggestion(targetConvId, suggestionId)
        if (activeConversationIdRef.current !== targetConvId) return
        setSuggestions((prev) =>
          prev.map((s) => (s.id === res.suggestion.id ? res.suggestion : s)),
        )
        setMemories((prev) => {
          if (prev.some((m) => m.id === res.memory.id)) return prev
          return [res.memory, ...prev]
        })
      } catch (error: unknown) {
        if (redirectForAuthError(error)) return
        setSuggestionsError(
          error instanceof Error ? error.message : 'Unable to approve memory suggestion.',
        )
      } finally {
        setBusySuggestionId(null)
      }
    },
    [activeConversation, busySuggestionId, redirectForAuthError],
  )

  const handleRejectSuggestion = useCallback(
    async (suggestionId: string) => {
      if (!activeConversation || busySuggestionId) return
      setBusySuggestionId(suggestionId)
      setSuggestionsError(null)
      const targetConvId = activeConversation.id
      try {
        const res = await api.rejectMemorySuggestion(targetConvId, suggestionId)
        if (activeConversationIdRef.current !== targetConvId) return
        setSuggestions((prev) =>
          prev.map((s) => (s.id === res.suggestion.id ? res.suggestion : s)),
        )
      } catch (error: unknown) {
        if (redirectForAuthError(error)) return
        setSuggestionsError(
          error instanceof Error ? error.message : 'Unable to reject memory suggestion.',
        )
      } finally {
        setBusySuggestionId(null)
      }
    },
    [activeConversation, busySuggestionId, redirectForAuthError],
  )

  const handleAddMemoryFromChat = useCallback(
    async (content: string, category: MemoryCategory = 'Recent Episode') => {
      const targetConv = activeConversation ?? (await handleEnsureConversation())
      soundEngine.playMemoryChime(false)
      const { memory } = await api.createMemory(targetConv.id, {
        category,
        content,
        pinned: true,
        emotionalWeight: 92,
      })
      if (activeConversationIdRef.current === targetConv.id) {
        setMemories((prev) => [memory, ...prev])
      }
    },
    [activeConversation, handleEnsureConversation],
  )

  const handleKeepDraftAndReloadConflict = useCallback(() => {
    if (!conflictState) return
    if (conflictState.kind === 'character' && conflictState.latestCharacter) {
      const latest = conflictState.latestCharacter
      setCharacterRecords((prev) => prev.map((c) => (c.id === latest.id ? latest : c)))
      setCharacterDraft((prev) =>
        prev && prev.id === latest.id
          ? { ...prev, revision: latest.revision, updatedAt: latest.updatedAt }
          : cloneCharacterRecord(latest),
      )
      setAtelierSaveState('dirty')
      setAtelierSaveError(null)
    } else if (conflictState.kind === 'conversation' && conflictState.latestConversation) {
      const latest = conflictState.latestConversation
      setActiveConversation(latest)
      setConversations((prev) => prev.map((c) => (c.id === latest.id ? latest : c)))
      setAtelierSaveState('dirty')
      setAtelierSaveError(null)
    } else if (conflictState.kind === 'memory' && conflictState.latestMemories) {
      setMemories(conflictState.latestMemories)
    }
    setConflictState(null)
  }, [conflictState])

  const handleToggleSound = () => {
    soundEngine.toggleSound()
  }

  const handleCycleFluidity = () => {
    soundEngine.playNibClick(1.05)
    setFluidityMode((prev) =>
      prev === 'silk' ? 'subtle' : prev === 'subtle' ? 'still' : 'silk',
    )
  }

  const performSignOut = async () => {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      await api.signOut()
    } finally {
      router.replace('/login')
      router.refresh()
    }
  }

  const handleSignOut = () => {
    if (isSigningOut) return
    if (hasUnsavedChanges) {
      setPendingConfirmAction({
        title: 'Discard unsaved edits?',
        description: 'You have unsaved changes on blush paper. Sign out anyway?',
        confirmLabel: 'Discard & Sign Out',
        onConfirm: performSignOut,
      })
      return
    }
    void performSignOut()
  }

  const handleCreateRecoveryMuse = async () => {
    if (isRecoveryCreatingMuse) return
    setIsRecoveryCreatingMuse(true)
    setAuthError(null)
    try {
      await api.createCharacter({
        name: 'Camille Laurent',
        age: 26,
        archetype: 'seductive',
        traits: { devotion: 85, boldness: 88, passion: 92, command: 74 },
        profile: {
          epithet: 'The Late-Night Cellist in Suite 4',
          location: 'Saint-Germain Atelier',
          hour: 'Midnight',
          quote: 'I left the door on the latch because I knew you would hear the cello from the courtyard.',
          editorialBio: 'Restored into the private salon with bespoke traits, scenario staging, and conversation-scoped memory.',
          voiceSignature: 'Intimate, unhurried, and attuned to your every word.',
          openingMessage: '*I look up from the warm lamp as the door clicks shut.*\n\n"You came back to the salon."',
          traitPills: ['Seductive', 'Bespoke', 'Intimate'],
          sensoryNotes: {
            scent: 'Warm amber & cedarwood',
            soundtrack: 'Late-night vinyl & soft rain',
            libation: 'Vintage red wine in cut crystal',
            attire: 'Silk draped loosely over warm skin',
          },
          defaultScene: {
            title: 'Candlelit Balcony',
            setting: 'High above rain-slick slate rooftops after midnight.',
            userRole: 'Confidant',
            intensity: 3,
          },
        },
        portrait: { kind: 'seed', key: 'delphine' },
      })
      await runBootstrap()
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : 'Unable to create starter muse.')
    } finally {
      setIsRecoveryCreatingMuse(false)
    }
  }

  // Gate private workspace rendering until auth & data load succeed
  if (authPhase === 'checking' || authPhase === 'redirecting') {
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center bg-[var(--surface-canvas)] px-6 text-[var(--ink-body)]">
        <BlushShaderCanvas fluidityMode="subtle" />
        <div className="plasmamorphic-blush-vessel relative z-10 max-w-[460px] rounded-[48px] p-[40px] text-center">
          <div className="mx-auto mb-[20px] flex h-[48px] w-[48px] items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)]">
            <span className="font-display-sansita text-[22px]">MD</span>
          </div>
          <h1 className="type-heading-sm text-[var(--ink-heading)]">Maison du Désir</h1>
          <p className="type-prose-letter mt-[10px] italic text-[var(--ink-body)]">
            {authPhase === 'redirecting'
              ? 'Escorting you to the private gate…'
              : 'Unsealing your private salon…'}
          </p>
        </div>
      </div>
    )
  }

  if (authPhase === 'error' || !activeServerCharacter || !activeDraftCharacter || !activeMuse) {
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center bg-[var(--surface-canvas)] px-6 text-[var(--ink-body)]">
        <BlushShaderCanvas fluidityMode="still" />
        <div className="plasmamorphic-blush-vessel relative z-10 max-w-[540px] rounded-[48px] p-[40px] text-center">
          <h1 className="type-heading-sm text-[var(--ink-heading)]">Unable to open the salon</h1>
          <p className="type-body mt-[14px] text-[var(--ink-body)]">
            {authError ?? 'No muses were found in this installation yet.'}
          </p>
          <div className="mt-[28px] flex flex-wrap justify-center gap-[12px]">
            {characterRecords.length === 0 && authPhase === 'ready' ? (
              <button
                type="button"
                disabled={isRecoveryCreatingMuse}
                onClick={() => void handleCreateRecoveryMuse()}
                className="pill-button-coral disabled:opacity-60"
              >
                {isRecoveryCreatingMuse ? 'Inscribing Muse…' : 'Create Starter Muse'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleRetryBootstrap}
              className="pill-button-coral"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => router.push('/settings')}
              className="pill-button-outline"
            >
              Settings
            </button>
          </div>
        </div>
      </div>
    )
  }

  const isAnyOverlayOpen =
    isChamberOpen ||
    isHistoryDrawerOpen ||
    conflictState !== null ||
    conversationPendingDelete !== null ||
    pendingConfirmAction !== null

  const isChamberSubModalOpen =
    isHistoryDrawerOpen ||
    conflictState !== null ||
    conversationPendingDelete !== null ||
    pendingConfirmAction !== null

  return (
    <div className="relative min-h-screen w-full selection:bg-[var(--accent-primary)] selection:text-[var(--ink-on-accent)]">
      {/* Living WebGL Blush Paper & Coral Ink Shader Field */}
      <BlushShaderCanvas fluidityMode={fluidityMode} />

      <div inert={isAnyOverlayOpen ? true : undefined}>
        {/* Top Editorial Navigation & Atmosphere Bar */}
        <EditorialHeader
          activeCharacter={activeMuse}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          fluidityMode={fluidityMode}
          onCycleFluidity={handleCycleFluidity}
          onOpenCorrespondence={handleStartCorrespondence}
          totalMemoriesCount={memories.length}
          hasUnsavedChanges={hasUnsavedChanges}
          onRequestNavigate={(href) => {
            setPendingConfirmAction({
              title: 'Discard unsaved edits?',
              description: `You have unsaved changes on blush paper. Discard them and open ${href === '/settings' ? 'Settings' : '2FA Security'}?`,
              confirmLabel: 'Discard & Leave',
              onConfirm: () => router.push(href),
            })
          }}
          onSignOut={() => void handleSignOut()}
          ownerEmail={ownerEmail}
          isSigningOut={isSigningOut}
        />

        <main className="relative z-10">
          {/* Pillar 1: Hero Statement & Decorative Display of All Muses */}
          <CharacterSalonGallery
            characters={characterMuses}
            selectedCharacter={activeMuse}
            onSelectCharacter={(muse) => handleSelectCharacter(muse.id)}
            onConfigureScene={handleConfigureSceneForMuse}
            onStartCorrespondence={handleStartCorrespondence}
            onOpenNewMuseCreator={handleOpenNewMuseCreator}
            onHoverSound={() => soundEngine.playPaperWhisper()}
            onClickSound={(p) => soundEngine.playNibClick(p)}
          />

          {/* Interlude: Full-Bleed Angled Photograph, Letter Section & Side-by-Side Image Pair */}
          <AngledLetterInterlude
            selectedCharacter={activeMuse}
            onOpenCorrespondence={handleStartCorrespondence}
            onJumpToAtelier={() => handleConfigureSceneForMuse(activeMuse)}
          />

          {/* Pillar 2: Scenario, Portrait Upload, Trait Matrix & Roleplay Intensity Atelier */}
          <ScenarioSetupAtelier
            characters={characterRecords}
            activeCharacter={activeDraftCharacter}
            activeConversation={activeConversation}
            onSelectCharacter={handleSelectCharacter}
            onUpdateCharacterDraft={handleUpdateCharacterDraft}
            onCreateNewCharacter={handleCreateNewCharacter}
            onDeleteCharacter={handleDeleteCharacter}
            onSaveAtelier={handleSaveAtelier}
            onDiscardAtelierChanges={handleDiscardAtelierChanges}
            saveState={effectiveAtelierSaveState}
            saveErrorMessage={atelierSaveError}
            isDirty={isAtelierDirty}
            conversationTitle={conversationTitleDraft}
            onChangeConversationTitle={updateConversationTitleField}
            intensity={sceneDraft.intensity}
            onChangeIntensity={(level) => updateSceneField({ intensity: level })}
            scenarioTitle={sceneDraft.title}
            onChangeScenarioTitle={(title) => updateSceneField({ title })}
            scenarioSetting={sceneDraft.setting}
            onChangeScenarioSetting={(setting) => updateSceneField({ setting })}
            userRole={sceneDraft.userRole}
            onChangeUserRole={(userRole) => updateSceneField({ userRole })}
            onStartCorrespondence={() => handleStartCorrespondence(activeMuse)}
            onClickSound={(p) => soundEngine.playNibClick(p)}
            isCreatingNewMuse={isCreatingNewMuse}
            onCancelNewMuse={() => setIsCreatingNewMuse(false)}
          />

          {/* Pillar 3: Conversation-Scoped Long-Term Memory Management on Midnight Plate (#0e1736) */}
          <MemoryVaultSection
            activeCharacter={activeServerCharacter}
            activeConversation={activeConversation}
            memories={memories}
            starterStoryPreview={starterStoryPreview}
            suggestions={suggestions}
            isLoadingMemories={isLoadingMemories}
            isGeneratingSuggestions={isGeneratingSuggestions}
            suggestionsError={suggestionsError}
            busySuggestionId={busySuggestionId}
            memoryError={memoryError}
            onCreateMemory={handleCreateMemory}
            onUpdateMemory={handleUpdateMemory}
            onTogglePinMemory={handleTogglePinMemory}
            onDeleteMemory={handleDeleteMemory}
            onRequestSuggestions={handleRequestSuggestions}
            onApproveSuggestion={handleApproveSuggestion}
            onRejectSuggestion={handleRejectSuggestion}
            onCopyStarterMemories={handleCopyStarterMemories}
            onStartConversationWithOptions={handleStartConversationFromVault}
            onOpenCorrespondence={() => handleStartCorrespondence(activeMuse)}
            onOpenHistoryDrawer={() => {
              setHistoryDrawerError(null)
              setIsHistoryDrawerOpen(true)
            }}
            onDirtyChange={setIsMemoryDirty}
          />
        </main>

        {/* Editorial Closing Tribute Footer */}
        <EditorialFooter
          characters={characterMuses}
          onSelectAndOpen={(c) => handleStartCorrespondence(c)}
        />
      </div>

      {/* Interactive Intimate Correspondence Chamber Modal */}
      <CorrespondenceChamberModal
        isOpen={isChamberOpen}
        isSubModalOpen={isChamberSubModalOpen}
        onClose={() => setIsChamberOpen(false)}
        character={activeServerCharacter}
        activeConversation={activeConversation}
        conversationsCount={conversations.length}
        memories={memories}
        intensity={sceneDraft.intensity}
        onChangeIntensity={(level) =>
          setSceneDraft((prev) => ({ ...prev, intensity: level }))
        }
        scenarioTitle={sceneDraft.title}
        scenarioSetting={sceneDraft.setting}
        userRole={sceneDraft.userRole}
        onEnsureConversation={handleEnsureConversation}
        onOpenHistoryDrawer={() => {
          setHistoryDrawerError(null)
          setIsHistoryDrawerOpen(true)
        }}
        onAddMemoryFromChat={handleAddMemoryFromChat}
        onGenerationSettled={handleGenerationSettled}
        onClickSound={handleNibClickSound}
      />

      {/* Multiple Named Conversations Drawer with Cursor Pagination */}
      <ConversationHistoryDrawer
        isOpen={isHistoryDrawerOpen}
        characterName={activeServerCharacter.name}
        conversations={conversations}
        activeConversationId={activeConversation?.id ?? null}
        hasMore={conversationsNextCursor !== null}
        isLoadingMore={isLoadingMoreConversations}
        onLoadMore={() => void handleLoadMoreConversations()}
        onSelectConversation={(convId) => void handleSelectConversation(convId)}
        onCreateConversation={async (opts) => {
          const created = await handleCreateConversation(opts)
          if (created) {
            setIsHistoryDrawerOpen(false)
          }
          return created
        }}
        onDeleteConversation={handleRequestDeleteConversation}
        onClose={() => setIsHistoryDrawerOpen(false)}
        starterMemoriesPreview={starterStoryPreview?.memories ?? []}
        isCreating={isCreatingConversation}
        errorMessage={historyDrawerError}
      />

      {/* Confirmed Conversation Deletion Dialog (CR-031) */}
      <ConfirmDeleteDialog
        isOpen={conversationPendingDelete !== null}
        title="Delete conversation thread?"
        description={`Are you sure you want to permanently delete "${conversationPendingDelete?.title ?? ''}" with ${activeServerCharacter.name}?`}
        affectedItems={[
          `Thread: ${conversationPendingDelete?.title ?? ''}`,
          'All messages and generation records inside this thread',
          'All conversation-scoped memories and pending suggestions in this thread',
        ]}
        retentionNote="Any active reply in this conversation is cancelled immediately and cannot be resurrected."
        confirmLabel="Delete Conversation"
        isDeleting={isDeletingConversation}
        errorMessage={deleteConversationError}
        onCancel={() => {
          if (!isDeletingConversation) {
            setConversationPendingDelete(null)
            setDeleteConversationError(null)
          }
        }}
        onConfirm={() => void handleConfirmDeleteConversation()}
      />

      {/* Optimistic Revision Conflict Resolution Dialog (CR-004) */}
      <ConflictResolutionDialog
        isOpen={conflictState !== null}
        entityLabel={conflictState?.entityLabel ?? 'Record'}
        serverSummary={conflictState?.serverSummary ?? ''}
        onKeepDraftAndReload={handleKeepDraftAndReloadConflict}
        onClose={() => setConflictState(null)}
      />

      {/* Styled Unsaved-Edits Leave / Switch Confirmation */}
      <ConfirmDeleteDialog
        isOpen={pendingConfirmAction !== null}
        title={pendingConfirmAction?.title ?? 'Discard unsaved edits?'}
        description={pendingConfirmAction?.description ?? ''}
        affectedItems={[]}
        confirmLabel={pendingConfirmAction?.confirmLabel ?? 'Continue'}
        pendingLabel="Processing…"
        isDeleting={isSigningOut}
        onCancel={() => setPendingConfirmAction(null)}
        onConfirm={() => {
          const action = pendingConfirmAction?.onConfirm
          setPendingConfirmAction(null)
          if (action) void action()
        }}
      />
    </div>
  )
}
