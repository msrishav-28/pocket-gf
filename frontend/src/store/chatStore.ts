import { create } from 'zustand'
import { Message, Conversation, Personality, UserPreferences } from '../types/chat'

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

interface ChatStore {
  // User state
  userId: string
  ageVerified: boolean

  // Conversation state
  conversations: Conversation[]
  currentConversationId: string | null
  messages: Message[]

  // UI state
  sidebarOpen: boolean
  showSettings: boolean

  // Preferences
  personality: Personality
  contentIntensity: number
  nsfw: boolean
  darkMode: boolean

  // Loading/Error state
  isLoading: boolean
  error: string | null

  // Actions
  setUserId: (userId: string) => void
  setAgeVerified: (verified: boolean) => void
  setConversations: (conversations: Conversation[]) => void
  setCurrentConversation: (id: string | null) => void
  setMessages: (messages: Message[]) => void
  addMessage: (role: 'user' | 'assistant', content: string) => void
  setPersonality: (personality: Personality) => void
  setContentIntensity: (intensity: number) => void
  setNsfw: (nsfw: boolean) => void
  setDarkMode: (darkMode: boolean) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void
  toggleSidebar: () => void
  toggleSettings: () => void
}

export const useChatStore = create<ChatStore>((set, get) => ({
  // Initial state
  userId: localStorage.getItem('userId') || generateUUID(),
  ageVerified: localStorage.getItem('ageVerified') === 'true',
  conversations: [],
  currentConversationId: null,
  messages: [],
  sidebarOpen: true,
  showSettings: false,
  personality: (localStorage.getItem('personality') as Personality) || 'girlfriend',
  contentIntensity: parseInt(localStorage.getItem('contentIntensity') || '3'),
  nsfw: localStorage.getItem('nsfw') === 'true',
  darkMode: localStorage.getItem('darkMode') === 'true',
  isLoading: false,
  error: null,

  // Actions
  setUserId: (userId) => {
    localStorage.setItem('userId', userId)
    set({ userId })
  },

  setAgeVerified: (verified) => {
    localStorage.setItem('ageVerified', verified.toString())
    set({ ageVerified: verified })
  },

  setConversations: (conversations) => set({ conversations }),

  setCurrentConversation: (id) => set({ currentConversationId: id }),

  setMessages: (messages) => set({ messages }),

  addMessage: (role, content) =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: generateUUID(),
          role,
          content,
          timestamp: new Date(),
        },
      ],
    })),

  setPersonality: (personality) => {
    localStorage.setItem('personality', personality)
    set({ personality })
  },

  setContentIntensity: (intensity) => {
    localStorage.setItem('contentIntensity', intensity.toString())
    set({ contentIntensity: intensity, nsfw: intensity >= 4 })
  },

  setNsfw: (nsfw) => {
    localStorage.setItem('nsfw', nsfw.toString())
    set({ nsfw })
  },

  setDarkMode: (darkMode) => {
    localStorage.setItem('darkMode', darkMode.toString())
    set({ darkMode })
    if (darkMode) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  },

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (error) => set({ error }),

  clearError: () => set({ error: null }),

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  toggleSettings: () => set((state) => ({ showSettings: !state.showSettings })),
}))
