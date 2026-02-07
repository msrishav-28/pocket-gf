import React, { useEffect, useRef } from 'react'
import {
  VStack,
  Box,
  Center,
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
  useColorMode,
} from '@chakra-ui/react'
import { MessageCircle } from 'lucide-react'
import { useChatStore } from '../store/chatStore'
import { useChat } from '../hooks/useChat'
import ChatMessage from './ChatMessage'
import ChatInput from './ChatInput'

export const ChatWindow: React.FC = () => {
  const {
    currentConversationId,
    messages,
    isLoading,
    error,
    personality,
    ageVerified,
    setMessages,
    setLoading,
    setError,
    clearError,
  } = useChatStore()

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const { colorMode } = useColorMode()

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSendMessage = async (message: string) => {
    if (!ageVerified) {
      setError('Please verify your age in settings to continue')
      return
    }

    if (!currentConversationId) {
      setError('Please select or create a conversation')
      return
    }

    try {
      setLoading(true)
      clearError()

      // Add user message
      useChatStore.setState((state) => ({
        messages: [
          ...state.messages,
          {
            id: Math.random().toString(36).substr(2, 9),
            role: 'user' as const,
            content: message,
            timestamp: new Date(),
          },
        ],
      }))

      // TODO: Call API to send message and stream response
      // For now, just simulate a response
      setTimeout(() => {
        useChatStore.setState((state) => ({
          messages: [
            ...state.messages,
            {
              id: Math.random().toString(36).substr(2, 9),
              role: 'assistant' as const,
              content: 'This is a simulated response. Connect to Mistral API to get real responses.',
              timestamp: new Date(),
            },
          ],
        }))
        setLoading(false)
      }, 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message')
      setLoading(false)
    }
  }

  if (!currentConversationId) {
    return (
      <Center
        flex={1}
        bgGradient={`linear(to-br, primary.50, primary.100)`}
        _dark={{
          bgGradient: 'linear(to-br, gray.800, gray.900)',
        }}
      >
        <VStack spacing={4} textAlign="center">
          <Box as={MessageCircle} size={48} color="primary.600" />
          <Box fontSize="2xl" fontWeight="bold">
            Welcome
          </Box>
          <Box color="gray.600" _dark={{ color: 'gray.400' }}>
            Start a new conversation to begin chatting
          </Box>
        </VStack>
      </Center>
    )
  }

  return (
    <VStack
      flex={1}
      bg={colorMode === 'dark' ? 'gray.900' : 'white'}
      spacing={0}
      h="full"
    >
      {/* Messages Area */}
      <VStack
        flex={1}
        w="full"
        overflowY="auto"
        p={4}
        spacing={4}
        align="stretch"
      >
        {messages.length === 0 ? (
          <Center flex={1}>
            <Box color="gray.500" _dark={{ color: 'gray.400' }}>
              Start the conversation!
            </Box>
          </Center>
        ) : (
          <>
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </VStack>

      {/* Error Message */}
      {error && (
        <Alert status="error" m={4} borderRadius="md">
          <AlertIcon />
          <VStack align="start" spacing={0}>
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </VStack>
        </Alert>
      )}

      {/* Input Area */}
      <Box
        w="full"
        p={4}
        borderTop="1px"
        borderColor={colorMode === 'dark' ? 'gray.700' : 'gray.200'}
        bg={colorMode === 'dark' ? 'gray.800' : 'gray.50'}
      >
        <ChatInput
          onSend={handleSendMessage}
          isLoading={isLoading}
          disabled={!ageVerified}
        />
        {!ageVerified && (
          <Box fontSize="xs" color="red.600" mt={2}>
            Please verify your age in settings to send messages
          </Box>
        )}
      </Box>
    </VStack>
  )
}

export default ChatWindow
