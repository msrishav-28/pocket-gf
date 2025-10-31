import React, { useState, useRef } from 'react'
import {
  VStack,
  HStack,
  Button,
  SimpleGrid,
  Icon,
  useColorMode,
} from '@chakra-ui/react'
import { Send, Heart, Laugh, Lightbulb, Zap, Sparkles } from 'lucide-react'
import TextareaAutosize from 'react-textarea-autosize'

const QUICK_PROMPTS = [
  { label: 'Flirt', text: 'Say something flirty to me', icon: Heart },
  { label: 'Cheer', text: 'Cheer me up', icon: Laugh },
  { label: 'Secret', text: 'Tell me a secret', icon: Lightbulb },
  { label: 'Spicy', text: 'Be playful and flirty', icon: Zap },
]

interface ChatInputProps {
  onSend: (message: string) => void
  isLoading?: boolean
  disabled?: boolean
}

export const ChatInput: React.FC<ChatInputProps> = ({
  onSend,
  isLoading = false,
  disabled = false,
}) => {
  const [message, setMessage] = useState('')
  const [showQuickPrompts, setShowQuickPrompts] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { colorMode } = useColorMode()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (message.trim() && !isLoading && !disabled) {
      onSend(message)
      setMessage('')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e as any)
    }
  }

  const handleQuickPrompt = (promptText: string) => {
    setMessage(promptText)
    setShowQuickPrompts(false)
    setTimeout(() => {
      textareaRef.current?.focus()
    }, 0)
  }

  return (
    <VStack spacing={3} w="full">
      {/* Quick Prompts */}
      {showQuickPrompts && (
        <SimpleGrid columns={[2, 4]} spacing={2} w="full">
          {QUICK_PROMPTS.map((prompt) => {
            const IconComponent = prompt.icon
            return (
              <Button
                key={prompt.label}
                onClick={() => handleQuickPrompt(prompt.text)}
                disabled={isLoading || disabled}
                size="sm"
                leftIcon={<Icon as={IconComponent} />}
                colorScheme="primary"
                variant="outline"
              >
                {prompt.label}
              </Button>
            )
          })}
        </SimpleGrid>
      )}

      {/* Input Area */}
      <HStack as="form" onSubmit={handleSubmit} w="full" spacing={2}>
        <TextareaAutosize
          ref={textareaRef}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your message... (Shift+Enter for new line)"
          disabled={isLoading || disabled}
          minRows={1}
          maxRows={5}
          style={{
            width: '100%',
            padding: '8px 12px',
            borderRadius: '8px',
            borderWidth: '1px',
            borderColor: colorMode === 'dark' ? '#4a5568' : '#cbd5e0',
            backgroundColor: colorMode === 'dark' ? '#2d3748' : '#ffffff',
            color: colorMode === 'dark' ? '#e2e8f0' : '#1a202c',
            fontFamily: 'inherit',
            fontSize: '14px',
            resize: 'none',
          }}
        />

        <Button
          type="submit"
          disabled={isLoading || disabled || !message.trim()}
          colorScheme="primary"
          isLoading={isLoading}
          loadingText="Sending..."
          leftIcon={<Icon as={Send} />}
          h="auto"
          minH="40px"
        >
          Send
        </Button>

        <Button
          type="button"
          onClick={() => setShowQuickPrompts(!showQuickPrompts)}
          disabled={isLoading || disabled}
          variant="ghost"
          title="Quick prompts"
          h="auto"
          minH="40px"
          leftIcon={<Icon as={Sparkles} />}
        >
          Prompts
        </Button>
      </HStack>
    </VStack>
  )
}

export default ChatInput
