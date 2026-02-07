import React, { useState } from 'react'
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  VStack,
  HStack,
  Button,
  Radio,
  RadioGroup,
  Stack,
  Text,
  Box,
  Switch,
  FormControl,
  FormLabel,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
  Alert,
  AlertIcon,
  AlertTitle,
  useColorMode,
} from '@chakra-ui/react'
import { Moon, Sun, RotateCcw } from 'lucide-react'
import { useChatStore } from '../store/chatStore'
import { Personality } from '../types/chat'

const PERSONALITIES: { id: Personality; label: string; description: string }[] = [
  { id: 'girlfriend', label: 'Girlfriend', description: 'Caring and affectionate' },
  { id: 'companion', label: 'Companion', description: 'Friendly and engaging' },
  { id: 'mentor', label: 'Mentor', description: 'Wise and supportive' },
  { id: 'playful', label: 'Playful', description: 'Fun and flirty' },
  { id: 'romantic', label: 'Romantic', description: 'Passionate and intimate' },
]

export const Settings: React.FC = () => {
  const {
    ageVerified,
    personality,
    contentIntensity,
    nsfw,
    darkMode,
    showSettings,
    toggleSettings,
    setAgeVerified,
    setPersonality,
    setContentIntensity,
    setNsfw,
    setDarkMode,
  } = useChatStore()

  const { colorMode, toggleColorMode } = useColorMode()
  const [saving, setSaving] = useState(false)

  const handleAgeVerification = () => {
    if (window.confirm('Are you 18 or older? This is required to use this application.')) {
      setAgeVerified(true)
    }
  }

  const handlePersonalityChange = (value: string) => {
    setPersonality(value as Personality)
  }

  const handleIntensityChange = (value: number) => {
    setContentIntensity(value)
    if (value >= 4) {
      setNsfw(true)
    }
  }

  const handleResetPersonality = () => {
    if (window.confirm('Reset to default girlfriend personality?')) {
      setPersonality('girlfriend')
    }
  }

  return (
    <Modal isOpen={showSettings} onClose={toggleSettings} size="lg">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Settings</ModalHeader>
        <ModalCloseButton />

        <ModalBody>
          <VStack spacing={6} align="stretch">
            {/* Age Verification */}
            <Box>
              <HStack mb={3}>
                <Text fontSize="sm" fontWeight="semibold">
                  🔞 Age Verification
                </Text>
              </HStack>
              {ageVerified ? (
                <Alert status="success" borderRadius="md">
                  <AlertIcon />
                  <AlertTitle>Verified (18+)</AlertTitle>
                </Alert>
              ) : (
                <Button
                  colorScheme="red"
                  size="sm"
                  onClick={handleAgeVerification}
                  w="full"
                >
                  Verify Age
                </Button>
              )}
            </Box>

            {/* Personality Selection */}
            <Box>
              <Text fontSize="sm" fontWeight="semibold" mb={3}>
                🎭 AI Personality
              </Text>
              <RadioGroup value={personality} onChange={handlePersonalityChange}>
                <Stack spacing={2}>
                  {PERSONALITIES.map((p) => (
                    <HStack key={p.id} p={2} borderRadius="md" _hover={{ bg: 'gray.100' }} _dark={{ _hover: { bg: 'gray.700' } }}>
                      <Radio value={p.id} />
                      <VStack align="start" spacing={0}>
                        <Text fontSize="sm" fontWeight="500">
                          {p.label}
                        </Text>
                        <Text fontSize="xs" color="gray.600" _dark={{ color: 'gray.400' }}>
                          {p.description}
                        </Text>
                      </VStack>
                    </HStack>
                  ))}
                </Stack>
              </RadioGroup>
            </Box>

            {/* NSFW Toggle */}
            <FormControl display="flex" alignItems="center" justifyContent="space-between">
              <FormLabel htmlFor="nsfw-toggle" mb={0}>
                🔞 NSFW Content
              </FormLabel>
              <Switch
                id="nsfw-toggle"
                isChecked={nsfw}
                onChange={(e) => setNsfw(e.target.checked)}
                colorScheme="purple"
              />
            </FormControl>

            {/* Content Intensity */}
            <Box>
              <Text fontSize="sm" fontWeight="semibold" mb={3}>
                📊 Content Intensity: Level {contentIntensity}
              </Text>
              <Slider
                value={contentIntensity}
                onChange={handleIntensityChange}
                min={1}
                max={5}
                step={1}
                colorScheme="primary"
              >
                <SliderTrack>
                  <SliderFilledTrack />
                </SliderTrack>
                <SliderThumb />
              </Slider>
              <HStack justify="space-between" mt={2} fontSize="xs" color="gray.600" _dark={{ color: 'gray.400' }}>
                <Text>Very Mild</Text>
                <Text>Extreme</Text>
              </HStack>
            </Box>

            {/* Dark Mode & Reset */}
            <HStack spacing={2}>
              <Button
                flex={1}
                leftIcon={colorMode === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
                onClick={toggleColorMode}
                variant="outline"
              >
                {colorMode === 'dark' ? 'Dark' : 'Light'}
              </Button>
              <Button
                flex={1}
                leftIcon={<RotateCcw size={16} />}
                onClick={handleResetPersonality}
                variant="outline"
              >
                Reset
              </Button>
            </HStack>
          </VStack>
        </ModalBody>

        <ModalFooter>
          <Button colorScheme="primary" mr={3} onClick={toggleSettings}>
            Close
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

export default Settings
