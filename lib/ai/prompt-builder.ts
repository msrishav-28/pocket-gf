import { INTENSITY_TIERS } from '../characters-data.ts'
import {
  DomainError,
  type ArchetypeId,
  type CharacterTraits,
  type MemoryCategory,
  type Scene,
} from '../domain/contracts.ts'
import type { ChatMessage } from './types.ts'

export const DEFAULT_MAX_PROMPT_TOKENS = 4096
export const DEFAULT_MAX_PROMPT_CHARS = 16384
const TOKENS_PER_MESSAGE_OVERHEAD = 4

export interface PromptCharacterProfileInput {
  readonly epithet: string
  readonly location: string
  readonly hour: string
  readonly quote: string
  readonly editorialBio: string
  readonly voiceSignature: string
  readonly openingMessage: string
  readonly traitPills: readonly string[]
  readonly sensoryNotes: {
    readonly scent: string
    readonly soundtrack: string
    readonly libation: string
    readonly attire: string
  }
  readonly defaultScene?: Scene
}

export interface PromptCharacterInput {
  readonly id: string
  readonly name: string
  readonly age: number
  readonly archetype: ArchetypeId
  readonly traits: CharacterTraits
  readonly profile: PromptCharacterProfileInput
}

export interface PromptMemoryInput {
  readonly id: string
  readonly conversationId: string
  readonly category: MemoryCategory
  readonly content: string
  readonly pinned: boolean
  readonly emotionalWeight: number
  readonly status?: 'approved' | 'pending' | 'rejected'
}

export interface PromptSuggestionInput {
  readonly id: string
  readonly conversationId: string
  readonly category: MemoryCategory
  readonly content: string
  readonly status: 'pending' | 'approved' | 'rejected'
}

export interface PromptHistoryMessage {
  readonly id: string
  readonly conversationId?: string
  readonly sequence?: string | number
  readonly role: 'user' | 'assistant'
  readonly content: string
}

export interface PromptBudget {
  readonly maxPromptTokens?: number
  readonly maxPromptChars?: number
}

export interface BuildConversationPromptInput {
  readonly conversationId: string
  readonly character: PromptCharacterInput
  readonly scene: Scene
  readonly memories: readonly PromptMemoryInput[]
  readonly suggestions?: readonly PromptSuggestionInput[]
  readonly history: readonly PromptHistoryMessage[]
  readonly budget?: PromptBudget
}

export interface BuiltPrompt {
  readonly messages: readonly ChatMessage[]
  readonly estimatedTokens: number
  readonly totalChars: number
  readonly includedMemoryIds: readonly string[]
  readonly includedMessageIds: readonly string[]
  readonly droppedMemoryCount: number
  readonly droppedMessageCount: number
}

export function estimateTextTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

function estimateMessagesTokens(messages: readonly ChatMessage[]): number {
  let tokens = 0
  for (const message of messages) {
    tokens += TOKENS_PER_MESSAGE_OVERHEAD + estimateTextTokens(message.content)
  }
  return tokens
}

function countMessagesChars(messages: readonly ChatMessage[]): number {
  let chars = 0
  for (const message of messages) {
    chars += message.content.length
  }
  return chars
}

function truncateToMaxChars(value: string, maxChars: number): string {
  if (maxChars <= 0) return ''
  if (value.length <= maxChars) return value
  if (maxChars <= 3) return value.slice(0, maxChars)
  return `${value.slice(0, maxChars - 3).trimEnd()}...`
}

function getIntensityTier(level: number) {
  return INTENSITY_TIERS.find((tier) => tier.level === level) ?? INTENSITY_TIERS[1]
}

function buildCoreSystemPrompt(character: PromptCharacterInput, scene: Scene): string {
  const tier = getIntensityTier(scene.intensity)
  const { profile, traits } = character

  return [
    `You are ${character.name} (age ${character.age}, archetype: ${character.archetype}).`,
    `Epithet: ${profile.epithet}`,
    `Voice Signature: ${profile.voiceSignature}`,
    `Character Bio: ${profile.editorialBio}`,
    `Traits: Devotion ${traits.devotion}/100, Boldness ${traits.boldness}/100, Passion ${traits.passion}/100, Command ${traits.command}/100.`,
    `Qualities: ${profile.traitPills.join(', ')}.`,
    `Sensory Atmosphere: Scent (${profile.sensoryNotes.scent}); Soundtrack (${profile.sensoryNotes.soundtrack}); Libation (${profile.sensoryNotes.libation}); Attire (${profile.sensoryNotes.attire}).`,
    `Active Scene: ${scene.title} (${profile.location} · ${profile.hour})`,
    `Setting: ${scene.setting}`,
    `User Role: ${scene.userRole}`,
    `Intensity Tier ${tier.roman} (${tier.title}): ${tier.subtitle} [${tier.pacingNote}]`,
    'Stay strictly in character as a consenting adult (21+) companion. Ground replies in the active scene and approved memories of this conversation only.',
  ].join('\n')
}

function formatMemoryLine(memory: PromptMemoryInput): string {
  const prefix = memory.pinned ? '[Pinned] ' : ''
  return `- ${prefix}[${memory.category}] ${memory.content.trim()}`
}

function selectApprovedMemories(
  conversationId: string,
  memories: readonly PromptMemoryInput[],
): PromptMemoryInput[] {
  return memories
    .filter(
      (memory) =>
        memory.conversationId === conversationId &&
        (memory.status === undefined || memory.status === 'approved') &&
        memory.content.trim().length > 0,
    )
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.emotionalWeight - a.emotionalWeight
    })
}

function selectScopedHistory(
  conversationId: string,
  history: readonly PromptHistoryMessage[],
): PromptHistoryMessage[] {
  return history.filter(
    (entry) =>
      (entry.conversationId === undefined || entry.conversationId === conversationId) &&
      entry.content.trim().length > 0,
  )
}

function fitsBudget(
  systemContent: string,
  historyMessages: readonly ChatMessage[],
  maxChars: number,
  maxTokens: number,
): boolean {
  const messages: ChatMessage[] = [{ role: 'system', content: systemContent }, ...historyMessages]
  return countMessagesChars(messages) <= maxChars && estimateMessagesTokens(messages) <= maxTokens
}

export function buildConversationPrompt(input: BuildConversationPromptInput): BuiltPrompt {
  if (!input.conversationId.trim()) {
    throw new DomainError('INVALID_INPUT', 'conversationId is required.', ['conversationId'])
  }
  if (!Number.isInteger(input.character.age) || input.character.age < 21) {
    throw new DomainError('INVALID_INPUT', 'Character age must be 21 or older.', ['character.age'])
  }
  if (!Number.isInteger(input.scene.intensity) || input.scene.intensity < 1 || input.scene.intensity > 5) {
    throw new DomainError('INVALID_INPUT', 'Scene intensity must be between 1 and 5.', ['scene.intensity'])
  }

  const maxPromptTokens = input.budget?.maxPromptTokens ?? DEFAULT_MAX_PROMPT_TOKENS
  const maxPromptChars = input.budget?.maxPromptChars ?? DEFAULT_MAX_PROMPT_CHARS
  if (!Number.isFinite(maxPromptTokens) || maxPromptTokens <= 0) {
    throw new DomainError('INVALID_INPUT', 'maxPromptTokens must be positive.', ['budget.maxPromptTokens'])
  }
  if (!Number.isFinite(maxPromptChars) || maxPromptChars <= 0) {
    throw new DomainError('INVALID_INPUT', 'maxPromptChars must be positive.', ['budget.maxPromptChars'])
  }

  // Note: input.suggestions is deliberately never injected into prompts; only approved
  // memories belonging to input.conversationId are eligible.
  const approvedMemories = selectApprovedMemories(input.conversationId, input.memories)
  const scopedHistory = selectScopedHistory(input.conversationId, input.history)

  const maxSafeCharsFromTokens = Math.max(0, (maxPromptTokens - TOKENS_PER_MESSAGE_OVERHEAD) * 4)
  const effectiveMaxChars = Math.min(maxPromptChars, maxSafeCharsFromTokens)

  let coreSystem = buildCoreSystemPrompt(input.character, input.scene)
  const latestTurn = scopedHistory[scopedHistory.length - 1]
  const reserveForLatestTurn = latestTurn ? Math.min(Math.floor(effectiveMaxChars * 0.4), latestTurn.content.length) : 0
  const maxSystemAllowance = Math.max(80, effectiveMaxChars - reserveForLatestTurn)

  if (coreSystem.length > maxSystemAllowance) {
    coreSystem = truncateToMaxChars(coreSystem, Math.min(effectiveMaxChars, maxSystemAllowance))
  }

  // Fit at least the latest history turn first if possible, reserving room so memories
  // never crowd out the user's current turn.
  const keptHistoryReversed: PromptHistoryMessage[] = []
  const keptHistoryMessagesReversed: ChatMessage[] = []

  if (latestTurn) {
    const candidateTurn: ChatMessage = { role: latestTurn.role, content: latestTurn.content }
    if (fitsBudget(coreSystem, [candidateTurn], maxPromptChars, maxPromptTokens)) {
      keptHistoryReversed.push(latestTurn)
      keptHistoryMessagesReversed.push(candidateTurn)
    } else {
      const remainingCharsForLatest = Math.min(
        maxPromptChars - coreSystem.length,
        Math.max(0, (maxPromptTokens - TOKENS_PER_MESSAGE_OVERHEAD * 2 - estimateTextTokens(coreSystem)) * 4),
      )
      if (remainingCharsForLatest > 0) {
        const clippedLatest = truncateToMaxChars(latestTurn.content, remainingCharsForLatest)
        if (clippedLatest.length > 0) {
          const clippedTurn: ChatMessage = { role: latestTurn.role, content: clippedLatest }
          if (fitsBudget(coreSystem, [clippedTurn], maxPromptChars, maxPromptTokens)) {
            keptHistoryReversed.push(latestTurn)
            keptHistoryMessagesReversed.push(clippedTurn)
          }
        }
      }
    }
  }

  // Allocate approved memories within budget while preserving the already-reserved latest turn.
  const includedMemoryIds: string[] = []
  const memoryLines: string[] = []
  const memorySectionHeader = '\n\nApproved Conversation Memories:\n'
  let systemWithMemories = coreSystem

  for (const memory of approvedMemories) {
    const line = formatMemoryLine(memory)
    const candidateLines = [...memoryLines, line]
    const candidateSystem = `${coreSystem}${memorySectionHeader}${candidateLines.join('\n')}`
    const currentHistoryForward = [...keptHistoryMessagesReversed].reverse()
    if (fitsBudget(candidateSystem, currentHistoryForward, maxPromptChars, maxPromptTokens)) {
      memoryLines.push(line)
      includedMemoryIds.push(memory.id)
      systemWithMemories = candidateSystem
    }
  }

  // Fill remaining budget with preceding history turns from newest to oldest.
  for (let i = scopedHistory.length - 2; i >= 0; i -= 1) {
    const entry = scopedHistory[i]
    const candidateMessage: ChatMessage = { role: entry.role, content: entry.content }
    const nextHistoryForward = [candidateMessage, ...[...keptHistoryMessagesReversed].reverse()]
    if (!fitsBudget(systemWithMemories, nextHistoryForward, maxPromptChars, maxPromptTokens)) {
      break
    }
    keptHistoryReversed.push(entry)
    keptHistoryMessagesReversed.push(candidateMessage)
  }

  const keptHistory = [...keptHistoryReversed].reverse()
  const finalMessages: ChatMessage[] = [
    { role: 'system', content: systemWithMemories },
    ...[...keptHistoryMessagesReversed].reverse(),
  ]

  return {
    messages: finalMessages,
    estimatedTokens: estimateMessagesTokens(finalMessages),
    totalChars: countMessagesChars(finalMessages),
    includedMemoryIds,
    includedMessageIds: keptHistory.map((m) => m.id),
    droppedMemoryCount: approvedMemories.length - includedMemoryIds.length,
    droppedMessageCount: scopedHistory.length - keptHistory.length,
  }
}
