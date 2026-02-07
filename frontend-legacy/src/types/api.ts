export interface ApiResponse<T> {
  data?: T
  message?: string
  status?: number
  error?: string
}

export interface ChatRequest {
  conversationId: string
  userId: string
  message: string
  personality: string
}

export interface ChatResponse {
  message: string
  timestamp: string
  conversationId?: string
}

export interface ConversationData {
  id: string
  userId: string
  title: string
  personality: string
  messages: Message[]
  createdAt: string
  updatedAt: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface PreferencesData {
  user_id: string
  personality_type: string
  custom_personality?: string
  content_intensity: number
  age_verified: number
  created_at: string
  updated_at: string
}
