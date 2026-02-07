import React, { useEffect } from 'react'
import { HStack, VStack, Box, useColorMode } from '@chakra-ui/react'
import { useChatStore } from './store/chatStore'
import Sidebar from './components/Sidebar'
import ChatWindow from './components/ChatWindow'
import Settings from './components/Settings'

export const App: React.FC = () => {
  const { ageVerified, darkMode, setAgeVerified } = useChatStore()
  const { colorMode, setColorMode } = useColorMode()

  // Initialize dark mode from localStorage
  useEffect(() => {
    if (darkMode) {
      setColorMode('dark')
    } else {
      setColorMode('light')
    }
  }, [darkMode, setColorMode])

  // Check age verification on mount
  useEffect(() => {
    const verified = localStorage.getItem('ageVerified') === 'true'
    if (verified) {
      setAgeVerified(true)
    }
  }, [setAgeVerified])

  const handleNewChat = () => {
    // TODO: Create new conversation
    console.log('Create new chat')
  }

  return (
    <HStack h="100vh" spacing={0} align="stretch" bg={colorMode === 'dark' ? 'gray.900' : 'white'}>
      {/* Sidebar */}
      <Sidebar onNewChat={handleNewChat} />

      {/* Main Chat Area */}
      <VStack flex={1} spacing={0} align="stretch">
        <ChatWindow />
      </VStack>

      {/* Settings Modal */}
      <Settings />
    </HStack>
  )
}

export default App
