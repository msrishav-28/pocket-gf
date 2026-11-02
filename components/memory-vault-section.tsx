'use client'

import React, { useState } from 'react'
import {
  CharacterMemory,
  CharacterMuse,
  MemoryCategory,
} from '@/lib/characters-data'
import {
  Pin,
  Trash2,
  Edit3,
  Plus,
  Check,
  X,
  Sparkles,
  BookMarked,
  Feather,
} from 'lucide-react'

interface MemoryVaultSectionProps {
  activeCharacter: CharacterMuse
  onAddMemory: (memory: Omit<CharacterMemory, 'id' | 'timestamp'>) => void
  onUpdateMemory: (memory: CharacterMemory) => void
  onDeleteMemory: (memoryId: string) => void
  onTogglePinMemory: (memoryId: string) => void
  onOpenCorrespondence: () => void
}

const MEMORY_CATEGORIES: MemoryCategory[] = [
  'Core Bond',
  'Shared Secret',
  'Sensory Preference',
  'Boundary & Desire',
  'Recent Episode',
]

export function MemoryVaultSection({
  activeCharacter,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onTogglePinMemory,
  onOpenCorrespondence,
}: MemoryVaultSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MemoryCategory>('All')
  const [newContent, setNewContent] = useState('')
  const [newCategory, setNewCategory] = useState<MemoryCategory>('Shared Secret')
  const [newWeight, setNewWeight] = useState(92)
  const [newPinned, setNewPinned] = useState(true)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState('')
  const [editingCategory, setEditingCategory] = useState<MemoryCategory>('Core Bond')
  const [editingWeight, setEditingWeight] = useState(90)

  const filteredMemories =
    selectedCategory === 'All'
      ? activeCharacter.memories
      : activeCharacter.memories.filter((m) => m.category === selectedCategory)

  const pinnedCount = activeCharacter.memories.filter((m) => m.pinned).length
  const averageResonance =
    activeCharacter.memories.length > 0
      ? Math.round(
          activeCharacter.memories.reduce((acc, m) => acc + m.emotionalWeight, 0) /
            activeCharacter.memories.length
        )
      : 0

  const handleCreateMemory = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newContent.trim()) return
    onAddMemory({
      category: newCategory,
      content: newContent.trim(),
      pinned: newPinned,
      emotionalWeight: newWeight,
    })
    setNewContent('')
  }

  const startEditing = (mem: CharacterMemory) => {
    setEditingId(mem.id)
    setEditingContent(mem.content)
    setEditingCategory(mem.category)
    setEditingWeight(mem.emotionalWeight)
  }

  const saveEdit = (mem: CharacterMemory) => {
    if (!editingContent.trim()) return
    onUpdateMemory({
      ...mem,
      content: editingContent.trim(),
      category: editingCategory,
      emotionalWeight: editingWeight,
    })
    setEditingId(null)
  }

  return (
    <section
      id="memory-vault"
      className="angled-section-top relative z-10 mt-[95px] w-full bg-[#0e1736] pt-[144px] pb-[144px] text-[#fce1e3] md:mt-[144px] md:pt-[173px]"
    >
      <div className="mx-auto max-w-[1200px] px-6 md:px-10">
        {/* Top Row: Midnight Plate Header (DESIGN.md Surface Level 2: #0e1736) */}
        <div className="flex flex-col justify-between gap-[40px] lg:flex-row lg:items-end">
          <div className="max-w-[680px]">
            <div className="mb-[15px] inline-flex items-center gap-[11px]">
              <span className="inline-block h-[11px] w-[11px] rounded-[90px] bg-[#db404f]" />
              <span className="type-body font-bold uppercase tracking-[0.08em] text-[#db404f]">
                Chapter IV · The Midnight Plate Memory Ledger
              </span>
            </div>

            <h2 className="type-display text-[#fce1e3]">
              What {activeCharacter.name.split(' ')[0]} never forgets.
            </h2>

            <p className="type-body mt-[24px] text-[#fce1e3]/90">
              Every whispered promise, boundary, and late-night confession is preserved in{' '}
              {activeCharacter.name}&apos;s long-term context. Inspect, rewrite, pin, or burn
              any memory below—she will immediately carry these truths into your next letter.
            </p>
          </div>

          {/* Memory Telemetry Callout */}
          <div className="flex flex-wrap items-baseline gap-[40px]">
            <div>
              <span className="type-numeral-outlier text-[#db404f]">
                {String(activeCharacter.memories.length).padStart(2, '0')}
              </span>
              <p className="type-body font-bold text-[#fce1e3]">
                Inscribed Memories ({pinnedCount} Indelible)
              </p>
            </div>

            <div>
              <span className="type-numeral-outlier text-[#fce1e3]">
                {averageResonance}%
              </span>
              <p className="type-body font-bold text-[#db404f]">
                Emotional Resonance
              </p>
            </div>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-[58px] flex flex-wrap items-center gap-[11px]">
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
                    : 'rounded-[300px] border border-[#fce1e3]/30 px-[24px] py-[8px] text-[18px] font-bold text-[#fce1e3] transition-colors hover:border-[#db404f] hover:text-[#db404f]'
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
            onSubmit={handleCreateMemory}
            className="plasmamorphic-midnight-vessel shape-90 flex flex-col justify-between gap-[28px] p-[40px] md:p-[48px] lg:col-span-5"
          >
            <div className="flex flex-col gap-[20px]">
              <div className="flex items-center justify-between">
                <span className="type-heading-sm text-[#fce1e3]">
                  Inscribe a New Memory
                </span>
                <BookMarked className="h-[24px] w-[24px] text-[#db404f]" />
              </div>

              <p className="type-body text-[#fce1e3]/85">
                Plant a shared history, a secret nickname, or a private desire directly into{' '}
                {activeCharacter.name.split(' ')[0]}&apos;s permanent recollection.
              </p>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">
                  Memory Category
                </span>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                  className="rounded-[300px] border border-[#fce1e3]/30 bg-[#0e1736] px-[24px] py-[11px] text-[18px] font-bold text-[#fce1e3] outline-none focus:border-[#db404f]"
                >
                  {MEMORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-[8px]">
                <span className="type-body font-bold text-[#db404f]">
                  What should she remember about you?
                </span>
                <textarea
                  rows={4}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder={`e.g. She knows that whenever you call her "${activeCharacter.name.split(' ')[0]}, mon coeur," she loses all composure...`}
                  className="rounded-[40px] border border-[#fce1e3]/30 bg-[#0e1736]/80 p-[24px] font-prose-clarkson text-[18px] text-[#fce1e3] placeholder:text-[#fce1e3]/45 outline-none focus:border-[#db404f]"
                />
              </label>

              <div className="flex flex-col gap-[8px]">
                <div className="flex items-center justify-between text-[18px] font-bold text-[#fce1e3]">
                  <label htmlFor="memory-weight-slider">Emotional Weight</label>
                  <span className="text-[#db404f]">{newWeight}%</span>
                </div>
                <input
                  id="memory-weight-slider"
                  type="range"
                  min={20}
                  max={100}
                  value={newWeight}
                  onChange={(e) => setNewWeight(Number(e.target.value))}
                  className="coral-range"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-[11px] text-[18px] font-bold text-[#fce1e3]">
                <input
                  type="checkbox"
                  checked={newPinned}
                  onChange={(e) => setNewPinned(e.target.checked)}
                  className="h-[20px] w-[20px] accent-[#db404f]"
                />
                <span>Pin as Indelible Core Context (Never Evicted)</span>
              </label>
            </div>

            <button type="submit" className="pill-button-coral w-full">
              <Plus className="h-[18px] w-[18px]" />
              <span>Seal Memory into Her Ledger</span>
            </button>
          </form>

          {/* Right 7 Cols: Interactive List of Stored Memories */}
          <div className="flex flex-col gap-[28px] lg:col-span-7">
            {filteredMemories.length === 0 ? (
              <div className="plasmamorphic-midnight-vessel shape-90 flex flex-col items-center justify-center p-[58px] text-center">
                <p className="type-heading-sm text-[#fce1e3]">
                  No memories in this category yet.
                </p>
                <p className="type-body mt-[11px] max-w-[460px] text-[#fce1e3]/80">
                  Inscribe a new memory on the left or unseal a conversation with{' '}
                  {activeCharacter.name} to form new shared moments.
                </p>
              </div>
            ) : (
              filteredMemories.map((mem, index) => {
                const isEditing = editingId === mem.id
                return (
                  <article
                    key={mem.id}
                    className="plasmamorphic-midnight-vessel rounded-[48px] p-[36px] md:p-[40px] transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-[11px]">
                      <div className="flex flex-wrap items-center gap-[11px]">
                        <span className="font-display-sansita text-[28px] text-[#db404f]">
                          #{String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded-[300px] bg-[#db404f] px-[18px] py-[4px] text-[18px] font-bold text-[#ffffff]">
                          {mem.category}
                        </span>
                        <span className="type-body text-[#fce1e3]/75">
                          {mem.timestamp}
                        </span>
                      </div>

                      {/* Memory Controls: Pin, Edit, Delete */}
                      <div className="flex items-center gap-[11px]">
                        <button
                          type="button"
                          onClick={() => onTogglePinMemory(mem.id)}
                          title={
                            mem.pinned
                              ? 'Pinned as Indelible Core Context'
                              : 'Pin Memory'
                          }
                          className={`inline-flex items-center gap-[6px] rounded-[300px] px-[15px] py-[6px] text-[18px] font-bold transition-colors ${
                            mem.pinned
                              ? 'bg-[#fce1e3] text-[#0e1736]'
                              : 'border border-[#fce1e3]/30 text-[#fce1e3] hover:border-[#db404f]'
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
                            className="rounded-[300px] border border-[#fce1e3]/30 px-[15px] py-[6px] text-[18px] font-bold text-[#fce1e3] hover:border-[#db404f] hover:text-[#db404f]"
                          >
                            <Edit3 className="h-[18px] w-[18px]" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          aria-label="Delete memory"
                          className="rounded-[300px] border border-[#db404f]/50 px-[15px] py-[6px] text-[18px] font-bold text-[#db404f] hover:bg-[#db404f] hover:text-[#ffffff]"
                        >
                          <Trash2 className="h-[18px] w-[18px]" />
                        </button>
                      </div>
                    </div>

                    {/* Memory Body or Inline Editor */}
                    {isEditing ? (
                      <div className="mt-[24px] flex flex-col gap-[15px]">
                        <div className="flex flex-wrap gap-[15px]">
                          <select
                            value={editingCategory}
                            onChange={(e) =>
                              setEditingCategory(e.target.value as MemoryCategory)
                            }
                            className="rounded-[300px] border border-[#fce1e3]/40 bg-[#0e1736] px-[20px] py-[8px] text-[18px] font-bold text-[#fce1e3]"
                          >
                            {MEMORY_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-[11px] text-[18px] font-bold text-[#fce1e3]">
                            <span>Weight: {editingWeight}%</span>
                            <input
                              type="range"
                              min={20}
                              max={100}
                              value={editingWeight}
                              onChange={(e) => setEditingWeight(Number(e.target.value))}
                              className="coral-range w-[140px]"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="rounded-[32px] border border-[#db404f] bg-[#0e1736] p-[20px] font-prose-clarkson text-[18px] text-[#fce1e3] outline-none"
                        />

                        <div className="flex items-center gap-[11px]">
                          <button
                            type="button"
                            onClick={() => saveEdit(mem)}
                            className="pill-button-coral"
                          >
                            <Check className="h-[18px] w-[18px]" />
                            <span>Save Inscription</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-[300px] border border-[#fce1e3]/40 px-[24px] py-[8px] text-[18px] font-bold text-[#fce1e3]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="type-prose-letter mt-[20px] italic text-[#fce1e3]">
                        &ldquo;{mem.content}&rdquo;
                      </p>
                    )}

                    {/* Emotional Weight Bar */}
                    <div className="mt-[20px] flex items-center gap-[15px]">
                      <span className="text-[18px] font-bold text-[#db404f]">
                        Resonance {mem.emotionalWeight}%
                      </span>
                      <div className="h-[3px] flex-1 overflow-hidden rounded-[300px] bg-[#fce1e3]/15">
                        <div
                          className="h-full bg-[#db404f]"
                          style={{ width: `${mem.emotionalWeight}%` }}
                        />
                      </div>
                    </div>
                  </article>
                )
              })
            )}

            {/* CTA to Test Memories Live in Correspondence */}
            <div className="mt-[15px] flex flex-wrap items-center justify-between gap-[15px] pt-[15px]">
              <p className="type-body text-[#fce1e3]/85">
                All {activeCharacter.memories.length} memories are actively bound to{' '}
                {activeCharacter.name}&apos;s voice.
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
    </section>
  )
}
