'use client'

import React, { useEffect, useState } from 'react'
import {
  MEMORY_CATEGORIES,
  type CharacterRecord,
  type ConversationRecord,
  type MemoryCategory,
  type MemoryDraft,
  type MemoryRecord,
  type MemorySuggestionRecord,
} from '@/lib/domain/contracts'
import type {
  PinMemoryInput,
  StarterStoryPreview,
  UpdateMemoryInput,
} from '@/lib/client/api'
import { BlushSelect, type BlushSelectOption } from '@/components/ui/blush-select'
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { MemorySuggestionsPanel } from '@/components/memory-suggestions-panel'
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Edit3,
  Feather,
  History,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react'

interface MemoryVaultSectionProps {
  activeCharacter: CharacterRecord
  activeConversation: ConversationRecord | null
  memories: readonly MemoryRecord[]
  starterStoryPreview: StarterStoryPreview | null
  suggestions: readonly MemorySuggestionRecord[]
  isLoadingMemories: boolean
  isGeneratingSuggestions: boolean
  suggestionsError: string | null
  busySuggestionId: string | null
  memoryError: string | null
  onCreateMemory: (draft: MemoryDraft) => Promise<void>
  onUpdateMemory: (memoryId: string, input: UpdateMemoryInput) => Promise<void>
  onTogglePinMemory: (memoryId: string, input: PinMemoryInput) => Promise<void>
  onDeleteMemory: (memoryId: string) => Promise<void>
  onRequestSuggestions: () => Promise<void>
  onApproveSuggestion: (suggestionId: string) => Promise<void>
  onRejectSuggestion: (suggestionId: string) => Promise<void>
  onCopyStarterMemories: (memories: readonly MemoryDraft[]) => Promise<void>
  onStartConversationWithOptions: (options: { includeStarterMemories: boolean }) => Promise<void>
  onOpenCorrespondence: () => void
  onOpenHistoryDrawer: () => void
  onDirtyChange?: (isDirty: boolean) => void
}

const MEMORY_CATEGORY_OPTIONS: readonly BlushSelectOption<MemoryCategory>[] = MEMORY_CATEGORIES.map((cat) => ({
  value: cat,
  label: cat,
}))

function formatMemoryDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function MemoryVaultSection({
  activeCharacter,
  activeConversation,
  memories,
  starterStoryPreview,
  suggestions,
  isLoadingMemories,
  isGeneratingSuggestions,
  suggestionsError,
  busySuggestionId,
  memoryError,
  onCreateMemory,
  onUpdateMemory,
  onTogglePinMemory,
  onDeleteMemory,
  onRequestSuggestions,
  onApproveSuggestion,
  onRejectSuggestion,
  onCopyStarterMemories,
  onStartConversationWithOptions,
  onOpenCorrespondence,
  onOpenHistoryDrawer,
  onDirtyChange,
}: MemoryVaultSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MemoryCategory>('All')

  const scopeKey = activeConversation?.id ?? 'none'

  // Create form state
  const [newContent, setNewContent] = useState('')
  const [newCategory, setNewCategory] = useState<MemoryCategory>('Shared Secret')
  const [newWeight, setNewWeight] = useState(92)
  const [newPinned, setNewPinned] = useState(true)
  const [isCreatingMemory, setIsCreatingMemory] = useState(false)
  const [createErrorState, setCreateErrorState] = useState<{ scope: string; message: string } | null>(null)

  // Inline edit state (scoped to conversation, preserved on save/conflict failure)
  const [editingScope, setEditingScope] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState('')
  const [editingCategory, setEditingCategory] = useState<MemoryCategory>('Core Bond')
  const [editingWeight, setEditingWeight] = useState(90)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editErrorState, setEditErrorState] = useState<{ scope: string; message: string } | null>(null)

  // Pin busy state
  const [pinBusyId, setPinBusyId] = useState<string | null>(null)

  // Delete confirmation dialog state (CR-031)
  const [memoryPendingDelete, setMemoryPendingDelete] = useState<MemoryRecord | null>(null)
  const [isDeletingMemory, setIsDeletingMemory] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Starter-story preview/copy state
  const [showStarterPreview, setShowStarterPreview] = useState(false)
  const [isCopyingStarter, setIsCopyingStarter] = useState(false)
  const [starterActionErrorState, setStarterActionErrorState] = useState<{ scope: string; message: string } | null>(null)
  const [isStartingConversation, setIsStartingConversation] = useState(false)

  const activeEditingId = editingScope === scopeKey ? editingId : null
  const createError = createErrorState?.scope === scopeKey ? createErrorState.message : null
  const editError = editErrorState?.scope === scopeKey ? editErrorState.message : null
  const starterActionError =
    starterActionErrorState?.scope === scopeKey ? starterActionErrorState.message : null

  // Notify parent of unsaved memory form / inline edit drafts
  useEffect(() => {
    onDirtyChange?.(newContent.trim().length > 0 || activeEditingId !== null)
  }, [newContent, activeEditingId, onDirtyChange])

  const firstName = activeCharacter.name.split(' ')[0] || activeCharacter.name

  const filteredMemories =
    selectedCategory === 'All'
      ? memories
      : memories.filter((m) => m.category === selectedCategory)

  const pinnedCount = memories.filter((m) => m.pinned).length
  const averageResonance =
    memories.length > 0
      ? Math.round(memories.reduce((acc, m) => acc + m.emotionalWeight, 0) / memories.length)
      : 0

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newContent.trim()
    if (!clean || !activeConversation || isCreatingMemory) return

    setIsCreatingMemory(true)
    setCreateErrorState(null)
    try {
      await onCreateMemory({
        category: newCategory,
        content: clean,
        pinned: newPinned,
        emotionalWeight: newWeight,
      })
      setNewContent('')
    } catch (error: unknown) {
      setCreateErrorState({
        scope: scopeKey,
        message: error instanceof Error ? error.message : 'Unable to save memory.',
      })
    } finally {
      setIsCreatingMemory(false)
    }
  }

  const startEditing = (mem: MemoryRecord) => {
    setEditingScope(scopeKey)
    setEditingId(mem.id)
    setEditingContent(mem.content)
    setEditingCategory(mem.category)
    setEditingWeight(mem.emotionalWeight)
    setEditErrorState(null)
  }

  const saveEdit = async (mem: MemoryRecord) => {
    const clean = editingContent.trim()
    if (!clean || isSavingEdit) return

    setIsSavingEdit(true)
    setEditErrorState(null)
    try {
      await onUpdateMemory(mem.id, {
        category: editingCategory,
        content: clean,
        pinned: mem.pinned,
        emotionalWeight: editingWeight,
        revision: mem.revision,
      })
      setEditingId(null)
      setEditingScope(null)
    } catch (error: unknown) {
      // Preserve draft on failure or 409 conflict
      setEditErrorState({
        scope: scopeKey,
        message: error instanceof Error ? error.message : 'Unable to update memory.',
      })
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleTogglePin = async (mem: MemoryRecord) => {
    if (pinBusyId) return
    setPinBusyId(mem.id)
    try {
      await onTogglePinMemory(mem.id, {
        pinned: !mem.pinned,
        revision: mem.revision,
      })
    } finally {
      setPinBusyId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!memoryPendingDelete || isDeletingMemory) return
    setIsDeletingMemory(true)
    setDeleteError(null)
    try {
      await onDeleteMemory(memoryPendingDelete.id)
      if (editingId === memoryPendingDelete.id) {
        setEditingId(null)
      }
      setMemoryPendingDelete(null)
    } catch (error: unknown) {
      setDeleteError(error instanceof Error ? error.message : 'Unable to delete memory.')
    } finally {
      setIsDeletingMemory(false)
    }
  }

  const handleCopyStarter = async () => {
    if (!starterStoryPreview || starterStoryPreview.memories.length === 0 || isCopyingStarter) return
    setIsCopyingStarter(true)
    setStarterActionErrorState(null)
    try {
      await onCopyStarterMemories(starterStoryPreview.memories)
    } catch (error: unknown) {
      setStarterActionErrorState({
        scope: scopeKey,
        message: error instanceof Error ? error.message : 'Unable to copy starter memories.',
      })
    } finally {
      setIsCopyingStarter(false)
    }
  }

  const handleStartNewThread = async (includeStarterMemories: boolean) => {
    if (isStartingConversation) return
    setIsStartingConversation(true)
    setStarterActionErrorState(null)
    try {
      await onStartConversationWithOptions({ includeStarterMemories })
    } catch (error: unknown) {
      setStarterActionErrorState({
        scope: scopeKey,
        message: error instanceof Error ? error.message : 'Unable to start conversation.',
      })
    } finally {
      setIsStartingConversation(false)
    }
  }

  const starterMemories = starterStoryPreview?.memories ?? []

  return (
    <section
      id="memory-vault"
      className="angled-section-top relative z-10 mt-[95px] w-full bg-[var(--plate-bg)] pt-[144px] pb-[144px] text-[var(--plate-text)] transition-colors duration-300 md:mt-[144px] md:pt-[173px]"
    >
      <div className="mx-auto max-w-[1200px] px-6 md:px-10">
        {/* Top Row: Midnight Plate Header (Surface Level 2) */}
        <div className="flex flex-col justify-between gap-[40px] lg:flex-row lg:items-end">
          <div className="max-w-[680px]">
            <div className="mb-[15px] inline-flex items-center gap-[11px]">
              <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[var(--plate-accent)]" />
              <span className="type-body font-bold uppercase tracking-[0.08em] text-[var(--plate-accent)]">
                Chapter IV · The Midnight Plate Memory Ledger
              </span>
            </div>

            <h2 className="type-display text-[var(--plate-text)]">
              What {firstName} never forgets.
            </h2>

            {/* Active Conversation Title Callout (CR-015) */}
            <div className="mt-[20px] flex flex-wrap items-center gap-[12px]">
              {activeConversation ? (
                <span className="rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/12 px-[20px] py-[6px] text-[18px] font-bold text-[var(--plate-text)]">
                  Active Conversation: {activeConversation.title}
                </span>
              ) : (
                <span className="rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/8 px-[20px] py-[6px] text-[18px] font-bold text-[var(--plate-muted)]">
                  No active conversation yet for {firstName}
                </span>
              )}

              <button
                type="button"
                onClick={onOpenHistoryDrawer}
                className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-accent)]/65 px-[18px] py-[6px] text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
              >
                <History className="h-[17px] w-[17px]" />
                <span>Manage Conversations</span>
              </button>
            </div>

            <p className="type-body mt-[20px] text-[var(--plate-muted)]">
              Memories belong strictly to this conversation. Inspect, edit, pin, or burn any
              truth below—{firstName} carries only this conversation&apos;s approved memories into
              her next reply.
            </p>
          </div>

          {/* Memory Telemetry Callout */}
          <div className="flex flex-wrap items-baseline gap-[40px]">
            <div>
              <span className="type-numeral-outlier text-[var(--plate-accent)]">
                {String(memories.length).padStart(2, '0')}
              </span>
              <p className="type-body font-bold text-[var(--plate-text)]">
                Inscribed Memories ({pinnedCount} Indelible)
              </p>
            </div>

            <div>
              <span className="type-numeral-outlier text-[var(--plate-text)]">
                {averageResonance}%
              </span>
              <p className="type-body font-bold text-[var(--plate-accent)]">
                Emotional Resonance
              </p>
            </div>
          </div>
        </div>

        {memoryError && (
          <div
            role="alert"
            className="mt-[28px] flex items-center gap-[10px] rounded-[28px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[24px] py-[14px] text-[18px] font-semibold text-[var(--plate-text)]"
          >
            <AlertCircle className="h-[20px] w-[20px] shrink-0" />
            <span>{memoryError}</span>
          </div>
        )}

        {/* Fictional Starter Context Preview & Copy Bar (for new or seed conversations) */}
        {starterMemories.length > 0 && (
          <div className="plasmamorphic-midnight-vessel mt-[40px] rounded-[36px] p-[24px] md:p-[32px]">
            <div className="flex flex-wrap items-center justify-between gap-[16px]">
              <div>
                <span className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/10 px-[14px] py-[4px] text-[15px] font-bold text-[var(--plate-text)]">
                  <BookOpen className="h-[15px] w-[15px] text-[var(--plate-accent)]" />
                  <span>{starterStoryPreview?.label || 'Fictional starter context'}</span>
                </span>
                <p className="type-body mt-[10px] text-[var(--plate-muted)]">
                  New conversations start as a clean slate by default. You can preview{' '}
                  {firstName}&apos;s {starterMemories.length} fictional starter memories or copy
                  them explicitly.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-[12px]">
                <button
                  type="button"
                  aria-expanded={showStarterPreview}
                  onClick={() => setShowStarterPreview((prev) => !prev)}
                  className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-border)] px-[20px] py-[8px] text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:border-[var(--plate-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                >
                  <span>{showStarterPreview ? 'Hide Preview' : 'Preview Starter Context'}</span>
                  {showStarterPreview ? (
                    <ChevronUp className="h-[18px] w-[18px]" />
                  ) : (
                    <ChevronDown className="h-[18px] w-[18px]" />
                  )}
                </button>

                {activeConversation ? (
                  <button
                    type="button"
                    disabled={isCopyingStarter}
                    onClick={() => void handleCopyStarter()}
                    className="pill-button-coral disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <CopyPlus className="h-[18px] w-[18px]" />
                    <span>
                      {isCopyingStarter
                        ? 'Copying…'
                        : 'Copy Starter Memories to This Thread'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isStartingConversation}
                      onClick={() => void handleStartNewThread(false)}
                      className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--plate-border)] px-[20px] py-[8px] text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--plate-text)] hover:text-[var(--plate-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:opacity-60"
                    >
                      <span>Start Fresh Thread</span>
                    </button>
                    <button
                      type="button"
                      disabled={isStartingConversation}
                      onClick={() => void handleStartNewThread(true)}
                      className="pill-button-coral disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <CopyPlus className="h-[18px] w-[18px]" />
                      <span>
                        {isStartingConversation
                          ? 'Starting…'
                          : 'Start Thread with Starter Context'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {starterActionError && (
              <div
                role="alert"
                className="mt-[14px] rounded-[20px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[18px] py-[10px] text-[17px] font-semibold text-[var(--plate-text)]"
              >
                {starterActionError}
              </div>
            )}

            {showStarterPreview && (
              <ul className="mt-[20px] grid grid-cols-1 gap-[14px] md:grid-cols-2">
                {starterMemories.map((item, idx) => (
                  <li
                    key={`${item.category}-${idx}`}
                    className="rounded-[24px] border border-[var(--plate-border)] bg-[var(--plate-text)]/8 p-[18px]"
                  >
                    <div className="flex items-center justify-between gap-[10px]">
                      <span className="rounded-[300px] bg-[var(--accent-primary)] px-[12px] py-[2px] text-[15px] font-bold text-[var(--ink-on-accent)]">
                        {item.category}
                      </span>
                      <span className="text-[15px] font-semibold text-[var(--plate-muted)]">
                        {item.pinned ? 'Pinned · ' : ''}Resonance {item.emotionalWeight}%
                      </span>
                    </div>
                    <p className="mt-[10px] font-prose-clarkson italic text-[17px] leading-[1.55] text-[var(--plate-text)]">
                      &ldquo;{item.content}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Category Filter Pills */}
        <div className="mt-[48px] flex flex-wrap items-center gap-[11px]">
          {(['All', ...MEMORY_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={
                  active
                    ? 'pill-button-coral'
                    : 'rounded-[300px] border border-[var(--plate-border)] px-[24px] py-[8px] text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:border-[var(--plate-accent)] hover:text-[var(--plate-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]'
                }
              >
                <span>{cat}</span>
              </button>
            )
          })}
        </div>

        {/* Main Grid: Inscribe New Memory Form (Left) + Living Memory Ledger (Right) */}
        <div className="mt-[48px] grid grid-cols-1 gap-[48px] lg:grid-cols-12">
          {/* Left 5 Cols: Inscribe a New Long-Term Memory */}
          <form
            onSubmit={(e) => void handleCreateMemory(e)}
            className="plasmamorphic-midnight-vessel shape-90 flex min-w-0 flex-col justify-between gap-[28px] p-[28px] md:p-[48px] lg:col-span-5"
          >
            <div className="flex flex-col gap-[20px]">
              <div className="flex items-center justify-between">
                <span className="type-heading-sm text-[var(--plate-text)]">
                  Inscribe a New Memory
                </span>
                <BookMarked className="h-[24px] w-[24px] text-[var(--plate-accent)]" />
              </div>

              <p className="type-body text-[var(--plate-muted)]">
                {activeConversation
                  ? `Plant a shared history, secret nickname, or private desire into "${activeConversation.title}".`
                  : `Start or select a conversation with ${firstName} to inscribe memories.`}
              </p>

              <BlushSelect
                label="Memory Category"
                variant="midnight"
                value={newCategory}
                options={MEMORY_CATEGORY_OPTIONS}
                onChange={(val) => setNewCategory(val)}
                disabled={!activeConversation || isCreatingMemory}
              />

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[var(--plate-accent)]">
                  What should she remember about you?
                </span>
                <textarea
                  rows={4}
                  value={newContent}
                  maxLength={6000}
                  disabled={!activeConversation || isCreatingMemory}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder={`e.g. She knows that whenever you call her "${firstName}, mon coeur," she loses all composure...`}
                  className="no-scrollbar rounded-[40px] border border-[var(--plate-border)] bg-[var(--plate-bg)]/85 p-[24px] font-prose-clarkson text-[18px] text-[var(--plate-text)] placeholder:text-[var(--plate-muted)] focus:border-[var(--plate-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:opacity-55"
                />
              </label>

              <div className="flex flex-col gap-[8px]">
                <div className="flex items-center justify-between text-[18px] font-bold text-[var(--plate-text)]">
                  <label htmlFor="memory-weight-slider">Emotional Weight</label>
                  <span className="text-[var(--plate-accent)]">{newWeight}%</span>
                </div>
                <input
                  id="memory-weight-slider"
                  type="range"
                  min={1}
                  max={100}
                  disabled={!activeConversation || isCreatingMemory}
                  value={newWeight}
                  onChange={(e) => setNewWeight(Number(e.target.value))}
                  className="coral-range coral-range-midnight"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-[11px] text-[18px] font-bold text-[var(--plate-text)]">
                <input
                  type="checkbox"
                  checked={newPinned}
                  disabled={!activeConversation || isCreatingMemory}
                  onChange={(e) => setNewPinned(e.target.checked)}
                  className="blush-checkbox-midnight"
                />
                <span>Pin as Indelible Core Context (Never Evicted)</span>
              </label>

              {createError && (
                <div
                  role="alert"
                  className="rounded-[20px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[16px] py-[10px] text-[17px] font-semibold text-[var(--plate-text)]"
                >
                  {createError}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!activeConversation || isCreatingMemory || !newContent.trim()}
              className="pill-button-coral w-full disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Plus className="h-[18px] w-[18px]" />
              <span>{isCreatingMemory ? 'Sealing Memory…' : 'Seal Memory into Ledger'}</span>
            </button>
          </form>

          {/* Right 7 Cols: Interactive List of Stored Memories */}
          <div className="flex min-w-0 flex-col gap-[28px] lg:col-span-7">
            {!activeConversation ? (
              <div className="plasmamorphic-midnight-vessel shape-90 flex flex-col items-center justify-center p-[40px] text-center md:p-[58px]">
                <p className="type-heading-sm text-[var(--plate-text)]">
                  Begin a conversation to unlock this ledger.
                </p>
                <p className="type-body mt-[11px] max-w-[460px] text-[var(--plate-muted)]">
                  Each thread with {activeCharacter.name} keeps its own private memory vault so
                  stories never bleed into one another.
                </p>
                <div className="mt-[24px] flex flex-wrap justify-center gap-[12px]">
                  <button
                    type="button"
                    disabled={isStartingConversation}
                    onClick={() => void handleStartNewThread(false)}
                    className="pill-button-coral disabled:opacity-60"
                  >
                    <Feather className="h-[18px] w-[18px]" />
                    <span>
                      {isStartingConversation ? 'Opening…' : `Start Fresh Conversation`}
                    </span>
                  </button>
                </div>
              </div>
            ) : isLoadingMemories ? (
              <div className="plasmamorphic-midnight-vessel shape-90 flex flex-col items-center justify-center p-[48px] text-center">
                <p className="type-body text-[var(--plate-muted)]">
                  Loading memories for {activeConversation.title}…
                </p>
              </div>
            ) : filteredMemories.length === 0 ? (
              <div className="plasmamorphic-midnight-vessel shape-90 flex flex-col items-center justify-center p-[40px] text-center md:p-[58px]">
                <p className="type-heading-sm text-[var(--plate-text)]">
                  No memories in this category yet.
                </p>
                <p className="type-body mt-[11px] max-w-[460px] text-[var(--plate-muted)]">
                  Inscribe a new memory on the left, request on-demand suggestions below, or open{' '}
                  {activeCharacter.name}&apos;s correspondence chamber.
                </p>
              </div>
            ) : (
              filteredMemories.map((mem, index) => {
                const isEditing = activeEditingId === mem.id
                const isPinBusy = pinBusyId === mem.id
                return (
                  <article
                    key={mem.id}
                    className="plasmamorphic-midnight-vessel min-w-0 rounded-[48px] p-[28px] transition-all md:p-[40px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-[11px]">
                      <div className="flex flex-wrap items-center gap-[11px]">
                        <span className="font-display-sansita text-[28px] text-[var(--plate-accent)]">
                          #{String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded-[300px] bg-[var(--accent-primary)] px-[18px] py-[4px] text-[18px] font-bold text-[var(--ink-on-accent)]">
                          {mem.category}
                        </span>
                        <span className="rounded-[300px] border border-[var(--plate-border)] px-[12px] py-[2px] text-[15px] font-semibold text-[var(--plate-muted)]">
                          {mem.source === 'story' ? 'Starter' : 'Manual'}
                        </span>
                        <span className="type-body text-[var(--plate-muted)]">
                          {formatMemoryDate(mem.updatedAt || mem.createdAt)}
                        </span>
                      </div>

                      {/* Memory Controls: Pin, Edit, Delete */}
                      <div className="flex flex-wrap items-center gap-[11px]">
                        <button
                          type="button"
                          disabled={isPinBusy}
                          onClick={() => void handleTogglePin(mem)}
                          title={
                            mem.pinned
                              ? 'Pinned as Indelible Core Context'
                              : 'Pin Memory'
                          }
                          className={`inline-flex items-center gap-[6px] rounded-[300px] px-[15px] py-[6px] text-[18px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:opacity-55 ${
                            mem.pinned
                              ? 'bg-[var(--plate-text)] text-[var(--plate-bg)]'
                              : 'border border-[var(--plate-border)] text-[var(--plate-text)] hover:border-[var(--plate-accent)]'
                          }`}
                        >
                          <Pin className="h-[16px] w-[16px]" />
                          <span>{mem.pinned ? 'Indelible' : 'Pin'}</span>
                        </button>

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditing(mem)}
                            aria-label="Edit memory"
                            className="rounded-[300px] border border-[var(--plate-border)] px-[15px] py-[6px] text-[18px] font-bold text-[var(--plate-text)] transition-colors hover:border-[var(--plate-accent)] hover:text-[var(--plate-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                          >
                            <Edit3 className="h-[18px] w-[18px]" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null)
                            setMemoryPendingDelete(mem)
                          }}
                          aria-label="Delete memory"
                          className="rounded-[300px] border border-[var(--plate-accent)]/60 px-[15px] py-[6px] text-[18px] font-bold text-[var(--plate-accent)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                        >
                          <Trash2 className="h-[18px] w-[18px]" />
                        </button>
                      </div>
                    </div>

                    {/* Memory Body or Inline Editor */}
                    {isEditing ? (
                      <div className="mt-[24px] flex flex-col gap-[15px]">
                        <div className="grid grid-cols-1 gap-[15px] sm:grid-cols-2">
                          <BlushSelect
                            ariaLabel="Edit memory category"
                            variant="midnight"
                            value={editingCategory}
                            options={MEMORY_CATEGORY_OPTIONS}
                            onChange={(val) => setEditingCategory(val)}
                            disabled={isSavingEdit}
                          />

                          <div className="flex items-center gap-[11px] text-[18px] font-bold text-[var(--plate-text)]">
                            <span>Weight: {editingWeight}%</span>
                            <input
                              type="range"
                              min={1}
                              max={100}
                              disabled={isSavingEdit}
                              value={editingWeight}
                              onChange={(e) => setEditingWeight(Number(e.target.value))}
                              className="coral-range coral-range-midnight w-[140px]"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          value={editingContent}
                          maxLength={6000}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="no-scrollbar rounded-[32px] border border-[var(--plate-accent)] bg-[var(--plate-bg)] p-[20px] font-prose-clarkson text-[18px] text-[var(--plate-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                        />

                        {editError && (
                          <div
                            role="alert"
                            className="rounded-[20px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[16px] py-[10px] text-[17px] font-semibold text-[var(--plate-text)]"
                          >
                            {editError}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-[11px]">
                          <button
                            type="button"
                            disabled={isSavingEdit || !editingContent.trim()}
                            onClick={() => void saveEdit(mem)}
                            className="pill-button-coral disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <Check className="h-[18px] w-[18px]" />
                            <span>{isSavingEdit ? 'Saving…' : 'Save Inscription'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSavingEdit}
                            onClick={() => {
                              setEditingId(null)
                              setEditingScope(null)
                              setEditErrorState(null)
                            }}
                            className="rounded-[300px] border border-[var(--plate-border)] px-[24px] py-[8px] text-[18px] font-bold text-[var(--plate-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:opacity-55"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="type-prose-letter mt-[20px] break-words [overflow-wrap:anywhere] italic text-[var(--plate-text)]">
                        &ldquo;{mem.content}&rdquo;
                      </p>
                    )}

                    {/* Emotional Weight Bar */}
                    <div className="mt-[20px] flex items-center gap-[15px]">
                      <span className="text-[18px] font-bold text-[var(--plate-accent)]">
                        Resonance {mem.emotionalWeight}%
                      </span>
                      <div className="h-[3px] flex-1 overflow-hidden rounded-[300px] bg-[var(--plate-text)]/15">
                        <div
                          className="h-full bg-[var(--plate-accent)]"
                          style={{ width: `${mem.emotionalWeight}%` }}
                        />
                      </div>
                    </div>
                  </article>
                )
              })
            )}

            {/* On-Demand AI Memory Suggestions Panel */}
            {activeConversation && (
              <MemorySuggestionsPanel
                conversationTitle={activeConversation.title}
                suggestions={suggestions}
                isGenerating={isGeneratingSuggestions}
                errorMessage={suggestionsError}
                onRequestSuggestions={() => void onRequestSuggestions()}
                onApprove={(suggestionId) => void onApproveSuggestion(suggestionId)}
                onReject={(suggestionId) => void onRejectSuggestion(suggestionId)}
                busySuggestionId={busySuggestionId}
              />
            )}

            {/* CTA to Test Memories Live in Correspondence */}
            <div className="mt-[15px] flex flex-wrap items-center justify-between gap-[15px] pt-[15px]">
              <p className="type-body text-[var(--plate-muted)]">
                {activeConversation
                  ? `${memories.length} approved ${memories.length === 1 ? 'memory is' : 'memories are'} bound to "${activeConversation.title}".`
                  : `Open the chamber to begin a new conversation with ${activeCharacter.name}.`}
              </p>
              <button
                type="button"
                onClick={onOpenCorrespondence}
                className="pill-button-coral"
              >
                <Feather className="h-[18px] w-[18px]" />
                <span>Enter Chamber with Active Memories</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmed Memory Deletion Dialog (CR-031) */}
      <ConfirmDeleteDialog
        isOpen={memoryPendingDelete !== null}
        title="Burn inscribed memory?"
        description={`Are you sure you want to permanently remove this memory from "${activeConversation?.title ?? 'this conversation'}"?`}
        affectedItems={
          memoryPendingDelete
            ? [
                `Category: ${memoryPendingDelete.category} (Resonance ${memoryPendingDelete.emotionalWeight}%)`,
                `Excerpt: "${memoryPendingDelete.content.slice(0, 140)}${memoryPendingDelete.content.length > 140 ? '…' : ''}"`,
              ]
            : []
        }
        retentionNote="Removed memories are immediately excluded from future AI replies and cannot be restored."
        confirmLabel="Burn Memory"
        isDeleting={isDeletingMemory}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeletingMemory) {
            setMemoryPendingDelete(null)
            setDeleteError(null)
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  )
}
