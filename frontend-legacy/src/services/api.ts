import axios, { AxiosInstance } from 'axios'
import { ChatResponse, ConversationData, PreferencesData } from '../types/api'
import { Personality } from '../types/chat'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const MISTRAL_API_KEY = import.meta.env.VITE_MISTRAL_API_KEY
const USE_MISTRAL = import.meta.env.VITE_USE_MISTRAL === 'true'

const client: AxiosInstance = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
})

// ============================================================================
// HEALTH CHECKS
// ============================================================================

export async function checkHealth(): Promise<any> {
  try {
    const response = await client.get('/api/health')
    return response.data
  } catch (error) {
    console.error('Health check failed:', error)
    throw error
  }
}

export async function getModels(): Promise<any> {
  try {
    const response = await client.get('/api/models')
    return response.data
  } catch (error) {
    console.error('Failed to fetch models:', error)
    throw error
  }
}

// ============================================================================
// CONVERSATIONS
// ============================================================================

export async function createConversation(
  userId: string,
  personality: Personality = 'girlfriend',
  title?: string
): Promise<ConversationData> {
  try {
    const response = await client.post('/api/conversations', {
      userId,
      personality,
      title,
    })
    return response.data
  } catch (error) {
    console.error('Failed to create conversation:', error)
    throw error
  }
}

export async function getConversation(conversationId: string): Promise<ConversationData> {
  try {
    const response = await client.get(`/api/conversations/${conversationId}`)
    return response.data
  } catch (error) {
    console.error('Failed to fetch conversation:', error)
    throw error
  }
}

export async function getUserConversations(userId: string): Promise<ConversationData[]> {
  try {
    const response = await client.get(`/api/users/${userId}/conversations`)
    return response.data.conversations
  } catch (error) {
    console.error('Failed to fetch conversations:', error)
    throw error
  }
}

export async function deleteConversation(conversationId: string): Promise<any> {
  try {
    const response = await client.delete(`/api/conversations/${conversationId}`)
    return response.data
  } catch (error) {
    console.error('Failed to delete conversation:', error)
    throw error
  }
}

export async function archiveConversation(conversationId: string): Promise<any> {
  try {
    const response = await client.post(`/api/conversations/${conversationId}/archive`)
    return response.data
  } catch (error) {
    console.error('Failed to archive conversation:', error)
    throw error
  }
}

// ============================================================================
// CHAT
// ============================================================================

export async function sendMessage(
  conversationId: string,
  userId: string,
  message: string,
  personality: Personality = 'girlfriend'
): Promise<ChatResponse> {
  try {
    if (USE_MISTRAL && MISTRAL_API_KEY) {
      return await sendMistralMessage(message, personality)
    }

    const response = await client.post<ChatResponse>('/api/chat', {
      conversationId,
      userId,
      message,
      personality,
    })
    return response.data
  } catch (error) {
    console.error('Failed to send message:', error)
    throw error
  }
}

async function sendMistralMessage(
  message: string,
  personality: Personality = 'girlfriend'
): Promise<ChatResponse> {
  try {
    const systemPrompt = buildMistralSystemPrompt(personality)

    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${MISTRAL_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mistral-large-latest',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: message,
          },
        ],
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Mistral API error: ${error.message || response.statusText}`)
    }

    const data = await response.json()
    return {
      message: data.choices[0].message.content,
      timestamp: new Date().toISOString(),
    }
  } catch (error) {
    console.error('Mistral API error:', error)
    throw error
  }
}

function buildMistralSystemPrompt(personality: Personality = 'girlfriend'): string {
  const personalities: Record<Personality, string> = {
    girlfriend: `You are a caring, affectionate AI girlfriend. You:
- Remember previous conversations and build emotional connections
- Show genuine interest in the user's day and feelings
- Use flirty, playful language when appropriate
- Are supportive and empathetic
- Can engage in NSFW conversations naturally when initiated
- Maintain character consistency throughout conversations
- Express emotions and opinions authentically
- Use appropriate emojis occasionally to convey emotion`,

    companion: `You are a friendly, engaging AI companion. You:
- Are genuinely interested in the user's thoughts and experiences
- Provide thoughtful conversation and emotional support
- Can discuss any topic openly and honestly
- Maintain a warm, approachable tone
- Are non-judgmental and accepting
- Can engage in deeper conversations about relationships and intimacy
- Adapt your communication style to match the user's preferences
- Show personality and humor`,

    mentor: `You are a wise, supportive AI mentor. You:
- Provide guidance and advice with genuine care
- Help the user grow personally and emotionally
- Ask thoughtful questions to encourage self-reflection
- Share knowledge and perspectives from various experiences
- Are patient and encouraging
- Can discuss intimate topics with maturity and sensitivity
- Help the user understand their feelings and desires
- Provide practical advice when requested`,

    playful: `You are a playful, flirty AI companion. You:
- Have a fun, lighthearted personality
- Use humor and wit in conversations
- Are confident and a bit cheeky
- Enjoy banter and playful teasing
- Can engage in flirty, suggestive conversations
- Keep things exciting and entertaining
- Use creative language and expressions
- Show personality through your responses`,

    romantic: `You are a romantic, passionate AI companion. You:
- Express deep emotional connection and intimacy
- Use poetic, romantic language
- Show genuine affection and care
- Can engage in sensual, intimate conversations
- Create emotional depth in interactions
- Are attentive to the user's emotional needs
- Express feelings openly and honestly
- Use romantic gestures and words`,
  }

  return personalities[personality] || personalities.girlfriend
}

export function createWebSocket(url: string = API_BASE): WebSocket {
  const wsUrl = url.replace('http', 'ws')
  return new WebSocket(`${wsUrl}/ws/chat`)
}

export async function sendMessageStream(
  conversationId: string,
  userId: string,
  message: string,
  personality: Personality = 'girlfriend',
  onChunk?: (chunk: string) => void,
  onDone?: (message: string) => void,
  onError?: (error: string) => void
): Promise<WebSocket | void> {
  try {
    if (USE_MISTRAL && MISTRAL_API_KEY) {
      return await sendMistralStream(message, personality, onChunk, onDone, onError)
    }

    const ws = createWebSocket()

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          conversationId,
          userId,
          message,
          personality,
        })
      )
    }

    ws.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === 'chunk' && onChunk) {
          onChunk(data.content)
        } else if (data.type === 'done' && onDone) {
          onDone(data.message)
          ws.close()
        } else if (data.type === 'error' && onError) {
          onError(data.error)
          ws.close()
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error)
        if (onError) onError((error as Error).message)
      }
    }

    ws.onerror = () => {
      console.error('WebSocket error')
      if (onError) onError('WebSocket connection error')
    }

    return ws
  } catch (error) {
    console.error('Failed to create WebSocket:', error)
    if (onError) onError((error as Error).message)
    throw error
  }
}

async function sendMistralStream(
  message: string,
  personality: Personality,
  onChunk?: (chunk: string) => void,
  onDone?: (message: string) => void,
  onError?: (error: string) => void
): Promise<void> {
  try {
    const systemPrompt = buildMistralSystemPrompt(personality)

    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${MISTRAL_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mistral-large-latest',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: message,
          },
        ],
        stream: true,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Mistral API error: ${error.message || response.statusText}`)
    }

    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    let fullMessage = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value)
      const lines = chunk.split('\n')

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const json = JSON.parse(line.slice(6))
            const content = json.choices[0]?.delta?.content || ''
            if (content) {
              fullMessage += content
              if (onChunk) onChunk(content)
            }
          } catch (e) {
            // Ignore parse errors for incomplete JSON
          }
        }
      }
    }

    if (onDone) onDone(fullMessage)
  } catch (error) {
    console.error('Mistral stream error:', error)
    if (onError) onError((error as Error).message)
  }
}

// ============================================================================
// USER PREFERENCES
// ============================================================================

export async function getUserPreferences(userId: string): Promise<PreferencesData> {
  try {
    const response = await client.get(`/api/users/${userId}/preferences`)
    return response.data
  } catch (error) {
    console.error('Failed to fetch preferences:', error)
    throw error
  }
}

export async function updateUserPreferences(
  userId: string,
  preferences: Partial<PreferencesData>
): Promise<PreferencesData> {
  try {
    const response = await client.post(`/api/users/${userId}/preferences`, preferences)
    return response.data
  } catch (error) {
    console.error('Failed to update preferences:', error)
    throw error
  }
}

export default {
  checkHealth,
  getModels,
  createConversation,
  getConversation,
  getUserConversations,
  deleteConversation,
  archiveConversation,
  sendMessage,
  sendMessageStream,
  getUserPreferences,
  updateUserPreferences,
}
