import React from 'react'
import {
  VStack,
  HStack,
  Button,
  Box,
  Text,
  Divider,
  IconButton,
  useColorMode,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerOverlay,
  DrawerContent,
  useDisclosure,
} from '@chakra-ui/react'
import { Plus, Trash2, Menu, X } from 'lucide-react'
import { useChatStore } from '../store/chatStore'

interface SidebarProps {
  onNewChat?: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({ onNewChat }) => {
  const {
    conversations,
    currentConversationId,
    setCurrentConversation,
    toggleSettings,
  } = useChatStore()

  const { colorMode } = useColorMode()
  const { isOpen, onOpen, onClose } = useDisclosure()

  const SidebarContent = () => (
    <VStack spacing={0} h="full" align="stretch">
      {/* Header */}
      <VStack p={4} spacing={3} align="stretch">
        <HStack justify="space-between">
          <Text fontSize="lg" fontWeight="bold">
            💬 Chats
          </Text>
          {isOpen && (
            <IconButton
              aria-label="Close sidebar"
              icon={<X size={20} />}
              variant="ghost"
              onClick={onClose}
              display={{ base: 'flex', md: 'none' }}
            />
          )}
        </HStack>

        <Button
          leftIcon={<Plus size={18} />}
          colorScheme="primary"
          w="full"
          onClick={() => {
            onNewChat?.()
            onClose()
          }}
        >
          New Chat
        </Button>
      </VStack>

      <Divider />

      {/* Conversations List */}
      <VStack
        flex={1}
        overflowY="auto"
        align="stretch"
        spacing={1}
        p={2}
      >
        {conversations.length === 0 ? (
          <Box p={4} textAlign="center" color="gray.500" _dark={{ color: 'gray.400' }}>
            No conversations yet
          </Box>
        ) : (
          conversations.map((conv) => (
            <HStack
              key={conv.id}
              p={2}
              borderRadius="md"
              cursor="pointer"
              bg={currentConversationId === conv.id ? 'primary.100' : 'transparent'}
              _dark={{
                bg: currentConversationId === conv.id ? 'primary.900' : 'transparent',
              }}
              _hover={{
                bg: currentConversationId === conv.id ? 'primary.100' : 'gray.100',
                _dark: {
                  bg: currentConversationId === conv.id ? 'primary.900' : 'gray.800',
                },
              }}
              onClick={() => {
                setCurrentConversation(conv.id)
                onClose()
              }}
              justify="space-between"
              group
            >
              <VStack align="start" spacing={0} flex={1} minW={0}>
                <Text
                  fontSize="sm"
                  fontWeight="500"
                  noOfLines={1}
                  flex={1}
                >
                  {conv.title || 'Untitled'}
                </Text>
                <Text fontSize="xs" color="gray.500" _dark={{ color: 'gray.400' }}>
                  {conv.personality}
                </Text>
              </VStack>

              <IconButton
                aria-label="Delete conversation"
                icon={<Trash2 size={16} />}
                size="sm"
                variant="ghost"
                colorScheme="red"
                opacity={0}
                _groupHover={{ opacity: 1 }}
                onClick={(e) => {
                  e.stopPropagation()
                  // TODO: Delete conversation
                }}
              />
            </HStack>
          ))
        )}
      </VStack>

      <Divider />

      {/* Footer */}
      <VStack p={4} spacing={2} align="stretch">
        <Button
          variant="outline"
          w="full"
          onClick={() => {
            toggleSettings()
            onClose()
          }}
        >
          ⚙️ Settings
        </Button>
      </VStack>
    </VStack>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <VStack
        display={{ base: 'none', md: 'flex' }}
        w="280px"
        h="full"
        bg={colorMode === 'dark' ? 'gray.800' : 'gray.50'}
        borderRight="1px"
        borderColor={colorMode === 'dark' ? 'gray.700' : 'gray.200'}
        spacing={0}
      >
        <SidebarContent />
      </VStack>

      {/* Mobile Drawer */}
      <IconButton
        aria-label="Open sidebar"
        icon={<Menu size={20} />}
        variant="ghost"
        display={{ base: 'flex', md: 'none' }}
        onClick={onOpen}
        position="absolute"
        top={4}
        left={4}
        zIndex={10}
      />

      <Drawer isOpen={isOpen} placement="left" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent>
          <DrawerBody p={0}>
            <SidebarContent />
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </>
  )
}

export default Sidebar
