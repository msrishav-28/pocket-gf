import { describe, expect, it } from 'vitest'
import { buildConversationPrompt, type PromptCharacterInput, type PromptMemoryInput } from '../../lib/ai/prompt-builder.ts'
import { DomainError, type Scene } from '../../lib/domain/contracts.ts'

const character: PromptCharacterInput = {
  id: '1',
  name: 'Clara Vance',
  age: 29,
  archetype: 'traditional',
  traits: {
    devotion: 96,
    boldness: 52,
    passion: 78,
    command: 28,
  },
  profile: {
    epithet: 'The Devoted Wife at Villa Bellagio',
    location: 'The Arched Conservatory',
    hour: '6:40 PM · Late Dusk',
    quote: 'I pressed your linen shirt before the rain began at four.',
    editorialBio: 'Poised, grace-bound, and quietly yearning.',
    voiceSignature: 'Warm contralto, measured and deferential.',
    openingMessage: 'You are finally home. Sit with me by the warmth.',
    traitPills: ['Devoted', 'Poised', 'Nurturing'],
    sensoryNotes: {
      scent: 'White iris and warm linen',
      soundtrack: 'Solo cello and rain',
      libation: 'Earl Grey with Armagnac',
      attire: 'Ivory silk blouse',
    },
    defaultScene: {
      title: 'Villa Conservatory at Dusk',
      setting: 'Rain taps against tall arched glass.',
      userRole: 'The Devoted Partner Returning Home',
      intensity: 2,
    },
  },
}

const activeScene: Scene = {
  title: 'Suite 19 After the Gala',
  setting: 'Candlelight flickers against the Milanese shutters after midnight.',
  userRole: 'The Only Guest Invited Upstairs',
  intensity: 4,
}

describe('prompt-builder', () => {
  it('includes character traits, profile, conversation scene, and matching intensity tier', () => {
    const built = buildConversationPrompt({
      conversationId: '101',
      character,
      scene: activeScene,
      memories: [],
      history: [
        { id: 'm1', conversationId: '101', sequence: '1', role: 'user', content: 'Good evening, Clara.' },
      ],
    })

    expect(built.messages[0]?.role).toBe('system')
    const systemPrompt = built.messages[0]?.content ?? ''
    expect(systemPrompt).toContain('Clara Vance')
    expect(systemPrompt).toContain('29')
    expect(systemPrompt).toContain('Devotion 96/100')
    expect(systemPrompt).toContain('Suite 19 After the Gala')
    expect(systemPrompt).toContain('Candlelight flickers against the Milanese shutters')
    expect(systemPrompt).toContain('The Only Guest Invited Upstairs')
    expect(systemPrompt).toContain('Heated & Seductive')
    expect(built.messages[1]).toEqual({ role: 'user', content: 'Good evening, Clara.' })
    expect(built.includedMemoryIds).toEqual([])
  })

  it('strictly isolates approved memories to the target conversationId and excludes pending/rejected suggestions', () => {
    const memories: PromptMemoryInput[] = [
      {
        id: 'mem-approved-target',
        conversationId: '101',
        category: 'Shared Secret',
        content: 'TARGET_APPROVED_CANARY: She hid the brass key inside the piano bench.',
        pinned: true,
        emotionalWeight: 95,
        status: 'approved',
      },
      {
        id: 'mem-other-conv',
        conversationId: '202',
        category: 'Core Bond',
        content: 'OTHER_CONVERSATION_CANARY: Never leak across conversations.',
        pinned: true,
        emotionalWeight: 100,
        status: 'approved',
      },
      {
        id: 'mem-pending',
        conversationId: '101',
        category: 'Recent Episode',
        content: 'PENDING_SUGGESTION_CANARY: Unreviewed suggestion must stay out.',
        pinned: true,
        emotionalWeight: 99,
        status: 'pending',
      },
      {
        id: 'mem-rejected',
        conversationId: '101',
        category: 'Boundary & Desire',
        content: 'REJECTED_SUGGESTION_CANARY: Rejected suggestion must stay out.',
        pinned: true,
        emotionalWeight: 99,
        status: 'rejected',
      },
    ]

    const built = buildConversationPrompt({
      conversationId: '101',
      character,
      scene: activeScene,
      memories,
      suggestions: [
        {
          id: 'sug-1',
          conversationId: '101',
          category: 'Recent Episode',
          content: 'SUGGESTION_ARRAY_CANARY: Never inject raw suggestion records.',
          status: 'pending',
        },
      ],
      history: [
        { id: 'h1', conversationId: '101', sequence: '1', role: 'user', content: 'Tell me what you remember.' },
        { id: 'h-other', conversationId: '202', sequence: '1', role: 'user', content: 'OTHER_HISTORY_CANARY' },
      ],
    })

    const combined = built.messages.map((m) => m.content).join('\n')
    expect(combined).toContain('TARGET_APPROVED_CANARY')
    expect(combined).not.toContain('OTHER_CONVERSATION_CANARY')
    expect(combined).not.toContain('PENDING_SUGGESTION_CANARY')
    expect(combined).not.toContain('REJECTED_SUGGESTION_CANARY')
    expect(combined).not.toContain('SUGGESTION_ARRAY_CANARY')
    expect(combined).not.toContain('OTHER_HISTORY_CANARY')
    expect(built.includedMemoryIds).toEqual(['mem-approved-target'])
    expect(built.includedMessageIds).toEqual(['h1'])
  })

  it('enforces token and char budgets by prioritizing pinned memories and keeping most recent history in order', () => {
    const memories: PromptMemoryInput[] = [
      {
        id: 'low-weight',
        conversationId: '101',
        category: 'Recent Episode',
        content: 'LOW_WEIGHT_MEMORY ' + 'x'.repeat(250),
        pinned: false,
        emotionalWeight: 20,
        status: 'approved',
      },
      {
        id: 'pinned-high',
        conversationId: '101',
        category: 'Core Bond',
        content: 'PINNED_HIGH_MEMORY',
        pinned: true,
        emotionalWeight: 90,
        status: 'approved',
      },
    ]

    const history = Array.from({ length: 12 }, (_, idx) => ({
      id: `msg-${idx + 1}`,
      conversationId: '101',
      sequence: String(idx + 1),
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx + 1}: ` + 'lorem ipsum dolor sit amet '.repeat(8),
    }))

    const built = buildConversationPrompt({
      conversationId: '101',
      character,
      scene: activeScene,
      memories,
      history,
      budget: {
        maxPromptChars: 2400,
        maxPromptTokens: 600,
      },
    })

    expect(built.totalChars).toBeLessThanOrEqual(2400)
    expect(built.estimatedTokens).toBeLessThanOrEqual(600)
    expect(built.droppedMessageCount).toBeGreaterThan(0)
    // Latest turn must survive truncation
    expect(built.includedMessageIds[built.includedMessageIds.length - 1]).toBe('msg-12')
    // Chronological order preserved
    const keptNumbers = built.includedMessageIds.map((id) => Number(id.replace('msg-', '')))
    expect(keptNumbers).toEqual([...keptNumbers].sort((a, b) => a - b))
    // Pinned memory prioritized over low-weight memory
    expect(built.includedMemoryIds).toContain('pinned-high')
  })

  it('rejects characters under 21 and invalid non-positive budgets', () => {
    try {
      buildConversationPrompt({
        conversationId: '101',
        character: { ...character, age: 20 },
        scene: activeScene,
        memories: [],
        history: [],
      })
      throw new Error('Expected under-21 character to throw DomainError')
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError)
      expect((error as DomainError).code).toBe('INVALID_INPUT')
    }

    try {
      buildConversationPrompt({
        conversationId: '101',
        character,
        scene: activeScene,
        memories: [],
        history: [],
        budget: { maxPromptChars: 0, maxPromptTokens: 100 },
      })
      throw new Error('Expected non-positive budget to throw DomainError')
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError)
      expect((error as DomainError).code).toBe('INVALID_INPUT')
    }
  })

  it('caps oversized system and latest user turn cleanly when budget is very tight', () => {
    const built = buildConversationPrompt({
      conversationId: '101',
      character,
      scene: activeScene,
      memories: [],
      history: [
        {
          id: 'huge-turn',
          conversationId: '101',
          sequence: '1',
          role: 'user',
          content: 'Long user turn: ' + 'word '.repeat(200),
        },
      ],
      budget: {
        maxPromptChars: 400,
        maxPromptTokens: 120,
      },
    })

    expect(built.totalChars).toBeLessThanOrEqual(400)
    expect(built.estimatedTokens).toBeLessThanOrEqual(120)
    expect(built.messages[0]?.role).toBe('system')
  })
})
