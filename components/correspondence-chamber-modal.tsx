'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
  CharacterMemory,
  CharacterMuse,
  INTENSITY_TIERS,
  MemoryCategory,
  generateContextualRoleplayReply,
} from '@/lib/characters-data'
import {
  X,
  Feather,
  Flame,
  BookMarked,
  Sparkles,
  Send,
  Pin,
  Plus,
} from 'lucide-react'

interface CorrespondenceMessage {
  id: string
  sender: 'muse' | 'user'
  text: string
  timestamp: string
  memorized?: boolean
}

interface CorrespondenceChamberModalProps {
  isOpen: boolean
  onClose: () => void
  character: CharacterMuse
  intensity: number
  onChangeIntensity: (level: number) => void
  scenarioTitle: string
  scenarioSetting: string
  userRole: string
  onAddMemoryFromChat: (content: string, category?: MemoryCategory) => void
  onClickSound: (pitch?: number) => void
}

const QUICK_DIRECTIONS = [
  '*Step closer until our fingers brush and hold her gaze in the warm light.*',
  '*Pour two glasses, sit beside her, and ask what she was afraid to write down.*',
  '*Reach gently for her waist and whisper that the wait is finally over.*',
]

export function CorrespondenceChamberModal({
  isOpen,
  onClose,
  character,
  intensity,
  onChangeIntensity,
  scenarioTitle,
  scenarioSetting,
  userRole,
  onAddMemoryFromChat,
  onClickSound,
}: CorrespondenceChamberModalProps) {
  const [messages, setMessages] = useState<CorrespondenceMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const scrollEndRef = useRef<HTMLDivElement | null>(null)

  // Initialize opening letter when character or modal opens
  useEffect(() => {
    if (!isOpen) return
    setMessages([
      {
        id: `init-${character.id}`,
        sender: 'muse',
        text: character.openingMessage,
        timestamp: character.hour,
      },
    ])
  }, [isOpen, character])

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  if (!isOpen) return null

  const activeTier =
    INTENSITY_TIERS.find((t) => t.level === intensity) || INTENSITY_TIERS[2]

  const handleSendMessage = (customText?: string) => {
    const content = (customText ?? inputValue).trim()
    if (!content) return
    onClickSound(1.12)

    const userMsg: CorrespondenceMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: content,
      timestamp: 'Just now',
    }

    setMessages((prev) => [...prev, userMsg])
    if (!customText) setInputValue('')
    setIsTyping(true)

    setTimeout(() => {
      const replyText = generateContextualRoleplayReply(
        character,
        content,
        intensity,
        scenarioTitle,
        userRole
      )
      onClickSound(0.95)
      setMessages((prev) => [
        ...prev,
        {
          id: `muse-${Date.now()}`,
          sender: 'muse',
          text: replyText,
          timestamp: 'Moments later',
        },
      ])
      setIsTyping(false)
    }, 650)
  }

  const handleCommitToMemory = (msgId: string, text: string) => {
    onClickSound(1.25)
    const cleanExcerpt =
      text.replace(/\*/g, '').slice(0, 155) + (text.length > 155 ? '...' : '')
    onAddMemoryFromChat(cleanExcerpt, 'Recent Episode')
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, memorized: true } : m))
    )
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Intimate Correspondence with ${character.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1736]/80 p-4 backdrop-blur-md md:p-8"
    >
      <div className="shape-90 relative flex h-[92vh] w-full max-w-[1200px] flex-col overflow-hidden bg-[#fce1e3] text-[#db404f] lg:flex-row">
        {/* LEFT SIDEBAR: Portrait, Active Stage, Intensity & Pinned Memories */}
        <aside className="hidden w-[380px] shrink-0 flex-col justify-between overflow-y-auto border-r border-[#db404f]/20 p-[40px] lg:flex">
          <div className="flex flex-col gap-[24px]">
            {/* Portrait in 90px Vessel */}
            <div className="shape-90 relative aspect-[4/4.6] w-full overflow-hidden bg-[#ffffff]">
              <img
                src={character.portrait}
                alt={character.name}
                className="h-full w-full object-cover object-center"
              />
              <div className="plasmamorphic-blush-vessel absolute inset-x-[14px] bottom-[14px] rounded-[90px] px-[24px] py-[14px]">
                <span className="type-heading-sm block text-[#db404f]">
                  {character.name}
                </span>
                <span className="type-body block text-[#db404f]">
                  {character.archetypeLabel} · Age {character.age}
                </span>
              </div>
            </div>

            {/* Active Scenario Stage */}
            <div className="flex flex-col gap-[8px]">
              <span className="type-body font-bold uppercase tracking-[0.06em] text-[#db404f]">
                Staged Scenario
              </span>
              <h3 className="type-heading-sm text-[#db404f]">{scenarioTitle}</h3>
              <p className="type-prose-letter italic text-[#db404f]">
                {scenarioSetting}
              </p>
              <p className="type-body mt-[6px] font-bold text-[#db404f]">
                Your Role: {userRole}
              </p>
            </div>

            {/* Live Intensity Calibration inside Chamber */}
            <div className="flex flex-col gap-[11px]">
              <div className="flex items-center justify-between">
                <span className="type-body font-bold text-[#db404f]">
                  Intensity: Tier {activeTier.roman}
                </span>
                <span className="type-body font-bold text-[#db404f]">
                  {activeTier.title}
                </span>
              </div>
              <div className="flex gap-[8px]">
                {INTENSITY_TIERS.map((t) => (
                  <button
                    key={t.level}
                    type="button"
                    onClick={() => {
                      onClickSound(0.9 + t.level * 0.06)
                      onChangeIntensity(t.level)
                    }}
                    className={
                      t.level === intensity
                        ? 'flex-1 rounded-[300px] bg-[#db404f] py-[6px] text-[18px] font-bold text-[#ffffff]'
                        : 'flex-1 rounded-[300px] border border-[#db404f]/35 py-[6px] text-[18px] font-bold text-[#db404f] hover:bg-[#db404f]/10'
                    }
                  >
                    {t.roman}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Long-Term Memories Bound to Context */}
            <div className="flex flex-col gap-[11px]">
              <span className="type-body flex items-center gap-[8px] font-bold text-[#db404f]">
                <BookMarked className="h-[18px] w-[18px]" />
                <span>Active Memories ({character.memories.length})</span>
              </span>
              <div className="flex flex-col gap-[11px]">
                {character.memories.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="plasmamorphic-blush-vessel rounded-[28px] px-[20px] py-[14px]"
                  >
                    <span className="block text-[18px] font-bold text-[#db404f]">
                      {m.category} {m.pinned ? '· Pinned' : ''}
                    </span>
                    <p className="type-prose-letter mt-[4px] italic text-[#db404f]">
                      &ldquo;{m.content}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="editorial-link type-body mt-[24px] self-start font-bold"
          >
            ← Fold Letter &amp; Return to Salon
          </button>
        </aside>

        {/* RIGHT MAIN COLUMN: Unfolding Epistolary Correspondence */}
        <div className="flex flex-1 flex-col justify-between overflow-hidden">
          {/* Chamber Top Bar */}
          <div className="flex items-center justify-between border-b border-[#db404f]/20 px-[28px] py-[24px] md:px-[48px]">
            <div className="flex items-center gap-[15px]">
              <img
                src={character.portrait}
                alt={character.name}
                className="h-[48px] w-[48px] rounded-[90px] object-cover lg:hidden"
              />
              <div>
                <h2 className="type-heading-sm text-[#db404f]">
                  {character.name} — {scenarioTitle}
                </h2>
                <p className="type-body text-[#db404f]">
                  Tier {activeTier.roman} ({activeTier.title}) · Scent:{' '}
                  {character.sensoryNotes.scent}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close correspondence chamber"
              className="flex h-[48px] w-[48px] items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff] transition-transform hover:scale-105"
            >
              <X className="h-[22px] w-[22px]" />
            </button>
          </div>

          {/* Epistolary Message Stream */}
          <div className="flex-1 space-y-[40px] overflow-y-auto px-[28px] py-[40px] md:px-[48px]">
            {messages.map((msg) => {
              const isMuse = msg.sender === 'muse'
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isMuse ? 'items-start' : 'items-end'
                  }`}
                >
                  <div className="mb-[8px] flex items-center gap-[11px]">
                    <span className="type-body font-bold text-[#db404f]">
                      {isMuse ? character.name : `You (${userRole})`}
                    </span>
                    <span className="type-body text-[#db404f]/70">
                      · {msg.timestamp}
                    </span>
                  </div>

                  <div
                    className={`max-w-[680px] rounded-[48px] p-[32px] md:p-[40px] ${
                      isMuse
                        ? 'plasmamorphic-blush-vessel text-[#db404f]'
                        : 'bg-[#db404f] text-[#ffffff]'
                    }`}
                  >
                    <div className="space-y-[15px] whitespace-pre-line">
                      {msg.text.split('\n\n').map((para, i) => {
                        const isAction =
                          para.trim().startsWith('*') && para.trim().endsWith('*')
                        return (
                          <p
                            key={i}
                            className={
                              isAction
                                ? `type-prose-letter italic ${
                                    isMuse ? 'text-[#db404f]' : 'text-[#ffffff]/90'
                                  }`
                                : `type-body ${
                                    isMuse ? 'text-[#db404f]' : 'text-[#ffffff]'
                                  }`
                            }
                          >
                            {para.replace(/\*/g, '')}
                          </p>
                        )
                      })}
                    </div>

                    {/* Commit Moment to Long-Term Memory Action */}
                    <div className="mt-[20px] flex items-center justify-end">
                      <button
                        type="button"
                        disabled={msg.memorized}
                        onClick={() => handleCommitToMemory(msg.id, msg.text)}
                        className={`inline-flex items-center gap-[8px] text-[18px] font-bold underline decoration-[1.5px] underline-offset-4 ${
                          isMuse ? 'text-[#db404f]' : 'text-[#ffffff]'
                        }`}
                      >
                        <BookMarked className="h-[16px] w-[16px]" />
                        <span>
                          {msg.memorized
                            ? '✓ Sealed in Long-Term Memory'
                            : 'Inscribe Moment into Memory'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}

            {isTyping && (
              <div className="plasmamorphic-blush-vessel inline-flex items-center gap-[11px] rounded-[300px] px-[28px] py-[14px]">
                <Feather className="h-[18px] w-[18px] animate-bounce text-[#db404f]" />
                <span className="type-prose-letter italic text-[#db404f]">
                  {character.name.split(' ')[0]} is dipping her pen in coral ink...
                </span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Bottom Composer Bar */}
          <div className="border-t border-[#db404f]/20 bg-[#fce1e3]/95 px-[28px] py-[24px] md:px-[48px]">
            {/* Quick Atmospheric Prompts */}
            <div className="mb-[15px] flex flex-wrap gap-[8px]">
              {QUICK_DIRECTIONS.map((dir, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSendMessage(dir)}
                  className="plasmamorphic-blush-vessel rounded-[300px] px-[18px] py-[6px] font-prose-clarkson italic text-[18px] text-[#db404f] transition-transform hover:scale-[1.01]"
                >
                  {dir.replace(/\*/g, '')}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleSendMessage()
              }}
              className="flex flex-col gap-[11px] sm:flex-row sm:items-center"
            >
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                placeholder={`Write to ${character.name.split(' ')[0]} (use *asterisks* for physical actions)...`}
                className="flex-1 rounded-[300px] border border-[#db404f]/45 bg-[#ffffff]/80 px-[28px] py-[14px] text-[18px] text-[#db404f] placeholder:text-[#db404f]/55 outline-none focus:border-[#db404f]"
              />
              <button type="submit" className="pill-button-coral shrink-0">
                <Send className="h-[18px] w-[18px]" />
                <span>Send Letter</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
