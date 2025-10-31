import { useQuery, useMutation } from '@tanstack/react-query'
import * as api from '../services/api'
import { Conversation, Message } from '../types/chat'

export function useChat(conversationId: string) {
  return useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => api.getConversation(conversationId),
    enabled: !!conversationId,
  })
}

export function useSendMessage() {
  return useMutation({
    mutationFn: (data: {
      conversationId: string
      userId: string
      message: string
      personality: string
    }) => api.sendMessage(data.conversationId, data.userId, data.message, data.personality),
  })
}

export function useConversations(userId: string) {
  return useQuery({
    queryKey: ['conversations', userId],
    queryFn: () => api.getUserConversations(userId),
    enabled: !!userId,
  })
}

export function useStreamMessage() {
  return useMutation({
    mutationFn: (data: {
      conversationId: string
      userId: string
      message: string
      personality: string
      onChunk: (chunk: string) => void
      onDone: (message: string) => void
      onError: (error: string) => void
    }) =>
      api.sendMessageStream(
        data.conversationId,
        data.userId,
        data.message,
        data.personality,
        data.onChunk,
        data.onDone,
        data.onError
      ),
  })
}
