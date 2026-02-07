import React from 'react'
import { Box, HStack, Avatar, Text, VStack } from '@chakra-ui/react'
import { Message } from '../types/chat'

interface ChatMessageProps {
  message: Message
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message }) => {
  const isUser = message.role === 'user'
  const timestamp = new Date(message.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <HStack
      justify={isUser ? 'flex-end' : 'flex-start'}
      mb={4}
      align="flex-end"
      spacing={3}
    >
      {!isUser && (
        <Avatar
          size="sm"
          name="Emma"
          bg="primary.600"
          color="white"
        />
      )}

      <VStack align={isUser ? 'flex-end' : 'flex-start'} spacing={1}>
        <Box
          maxW="70%"
          bg={isUser ? 'primary.600' : 'gray.100'}
          color={isUser ? 'white' : 'gray.900'}
          px={4}
          py={2}
          borderRadius="lg"
          boxShadow="sm"
          _dark={{
            bg: isUser ? 'primary.700' : 'gray.700',
            color: isUser ? 'white' : 'gray.100',
          }}
        >
          <Text fontSize="sm" whiteSpace="pre-wrap">
            {message.content}
          </Text>
        </Box>
        <Text fontSize="xs" opacity={0.6}>
          {timestamp}
        </Text>
      </VStack>

      {isUser && (
        <Avatar
          size="sm"
          name="You"
          bg="blue.500"
          color="white"
        />
      )}
    </HStack>
  )
}

export default ChatMessage
