export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export interface Conversation {
  id: string
  userId: string
  title: string
  personality: string
  messages: Message[]
  createdAt: Date
  updatedAt: Date
  isArchived?: boolean
}

export type Personality = 'girlfriend' | 'companion' | 'mentor' | 'playful' | 'romantic'

export interface UserPreferences {
  userId: string
  personality: Personality
  customPersonality?: string
  contentIntensity: number
  ageVerified: boolean
}

export interface QuickPrompt {
  label: string
  text: string
  icon: string
}
