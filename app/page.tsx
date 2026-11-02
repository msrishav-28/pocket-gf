'use client'

import React, { useState } from 'react'
import {
  CharacterMemory,
  CharacterMuse,
  INITIAL_CHARACTERS,
  MemoryCategory,
} from '@/lib/characters-data'
import { soundEngine } from '@/lib/sound-engine'
import { BlushShaderCanvas } from '@/components/blush-shader-canvas'
import { EditorialHeader } from '@/components/editorial-header'
import { CharacterSalonGallery } from '@/components/character-salon-gallery'
import { AngledLetterInterlude } from '@/components/angled-letter-interlude'
import { ScenarioSetupAtelier } from '@/components/scenario-setup-atelier'
import { MemoryVaultSection } from '@/components/memory-vault-section'
import { CorrespondenceChamberModal } from '@/components/correspondence-chamber-modal'
import { EditorialFooter } from '@/components/editorial-footer'

export default function LHeureCorailPage() {
  const [characters, setCharacters] = useState<CharacterMuse[]>(INITIAL_CHARACTERS)
  const [activeCharacterId, setActiveCharacterId] = useState<string>(
    INITIAL_CHARACTERS[0].id
  )

  const activeCharacter =
    characters.find((c) => c.id === activeCharacterId) || characters[0]

  // Active Scenario & Intensity State synced with Selected Character
  const [intensity, setIntensity] = useState<number>(
    INITIAL_CHARACTERS[0].defaultIntensity
  )
  const [scenarioTitle, setScenarioTitle] = useState<string>(
    INITIAL_CHARACTERS[0].defaultScenarioTitle
  )
  const [scenarioSetting, setScenarioSetting] = useState<string>(
    INITIAL_CHARACTERS[0].defaultScenarioSetting
  )
  const [userRole, setUserRole] = useState<string>(
    INITIAL_CHARACTERS[0].defaultUserRole
  )

  // Atmosphere Controls: Soundscape & WebGL Fluidity
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false)
  const [fluidityMode, setFluidityMode] = useState<'silk' | 'subtle' | 'still'>('silk')

  // Modals & Creation States
  const [isChamberOpen, setIsChamberOpen] = useState<boolean>(false)
  const [isCreatingNewMuse, setIsCreatingNewMuse] = useState<boolean>(false)

  const handleSelectCharacter = (muse: CharacterMuse) => {
    setActiveCharacterId(muse.id)
    setIntensity(muse.defaultIntensity)
    setScenarioTitle(muse.defaultScenarioTitle)
    setScenarioSetting(muse.defaultScenarioSetting)
    setUserRole(muse.defaultUserRole)
  }

  const handleConfigureSceneForMuse = (muse: CharacterMuse) => {
    handleSelectCharacter(muse)
    setIsCreatingNewMuse(false)
    const el = document.getElementById('scene-atelier')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const handleOpenNewMuseCreator = () => {
    setIsCreatingNewMuse(true)
    const el = document.getElementById('scene-atelier')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const handleStartCorrespondence = (muse?: CharacterMuse) => {
    if (muse && muse.id !== activeCharacterId) {
      handleSelectCharacter(muse)
    }
    soundEngine.playWaxSealChord()
    setIsChamberOpen(true)
  }

  const handleUpdateCharacter = (updated: CharacterMuse) => {
    setCharacters((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    )
  }

  const handleCreateNewCharacter = (newChar: CharacterMuse) => {
    setCharacters((prev) => [...prev, newChar])
    setActiveCharacterId(newChar.id)
    setIntensity(newChar.defaultIntensity)
    setScenarioTitle(newChar.defaultScenarioTitle)
    setScenarioSetting(newChar.defaultScenarioSetting)
    setUserRole(newChar.defaultUserRole)
    setIsCreatingNewMuse(false)
  }

  // Long-Term Memory Management Handlers
  const handleAddMemory = (
    memoryData: Omit<CharacterMemory, 'id' | 'timestamp'>
  ) => {
    soundEngine.playMemoryChime(false)
    const newMem: CharacterMemory = {
      ...memoryData,
      id: `mem-${Date.now()}`,
      timestamp: 'Inscribed · Just now',
    }
    handleUpdateCharacter({
      ...activeCharacter,
      memories: [newMem, ...activeCharacter.memories],
    })
  }

  const handleUpdateMemory = (updatedMem: CharacterMemory) => {
    soundEngine.playMemoryChime(false)
    handleUpdateCharacter({
      ...activeCharacter,
      memories: activeCharacter.memories.map((m) =>
        m.id === updatedMem.id ? updatedMem : m
      ),
    })
  }

  const handleDeleteMemory = (memoryId: string) => {
    soundEngine.playMemoryChime(true)
    handleUpdateCharacter({
      ...activeCharacter,
      memories: activeCharacter.memories.filter((m) => m.id !== memoryId),
    })
  }

  const handleTogglePinMemory = (memoryId: string) => {
    soundEngine.playNibClick(1.1)
    handleUpdateCharacter({
      ...activeCharacter,
      memories: activeCharacter.memories.map((m) =>
        m.id === memoryId ? { ...m, pinned: !m.pinned } : m
      ),
    })
  }

  const handleToggleSound = () => {
    const nextState = soundEngine.toggleSound()
    setSoundEnabled(nextState)
  }

  const handleCycleFluidity = () => {
    soundEngine.playNibClick(1.05)
    setFluidityMode((prev) =>
      prev === 'silk' ? 'subtle' : prev === 'subtle' ? 'still' : 'silk'
    )
  }

  return (
    <div className="relative min-h-screen w-full selection:bg-[#db404f] selection:text-[#ffffff]">
      {/* Living WebGL Blush Paper & Coral Ink Shader Field */}
      <BlushShaderCanvas fluidityMode={fluidityMode} />

      {/* Top Editorial Navigation & Atmosphere Bar */}
      <EditorialHeader
        activeCharacter={activeCharacter}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        fluidityMode={fluidityMode}
        onCycleFluidity={handleCycleFluidity}
        onOpenCorrespondence={handleStartCorrespondence}
        totalMemoriesCount={activeCharacter.memories.length}
      />

      <main className="relative z-10">
        {/* Pillar 1: Hero Statement & Decorative Display of All Eight Archetypes */}
        <CharacterSalonGallery
          characters={characters}
          selectedCharacter={activeCharacter}
          onSelectCharacter={handleSelectCharacter}
          onConfigureScene={handleConfigureSceneForMuse}
          onStartCorrespondence={handleStartCorrespondence}
          onOpenNewMuseCreator={handleOpenNewMuseCreator}
          onHoverSound={() => soundEngine.playPaperWhisper()}
          onClickSound={(p) => soundEngine.playNibClick(p)}
        />

        {/* Interlude: Full-Bleed Angled Photograph (8-12°), Letter Section & Side-by-Side Image Pair */}
        <AngledLetterInterlude
          selectedCharacter={activeCharacter}
          onOpenCorrespondence={handleStartCorrespondence}
          onJumpToAtelier={() => handleConfigureSceneForMuse(activeCharacter)}
        />

        {/* Pillar 2: Scenario, Portrait Upload, Trait Matrix & Roleplay Intensity Atelier */}
        <ScenarioSetupAtelier
          characters={characters}
          activeCharacter={activeCharacter}
          onSelectCharacter={handleSelectCharacter}
          onUpdateCharacter={handleUpdateCharacter}
          onCreateNewCharacter={handleCreateNewCharacter}
          intensity={intensity}
          onChangeIntensity={setIntensity}
          scenarioTitle={scenarioTitle}
          onChangeScenarioTitle={setScenarioTitle}
          scenarioSetting={scenarioSetting}
          onChangeScenarioSetting={setScenarioSetting}
          userRole={userRole}
          onChangeUserRole={setUserRole}
          onStartCorrespondence={() => handleStartCorrespondence(activeCharacter)}
          onClickSound={(p) => soundEngine.playNibClick(p)}
          isCreatingNewMuse={isCreatingNewMuse}
          onCancelNewMuse={() => setIsCreatingNewMuse(false)}
        />

        {/* Pillar 3: Long-Term Memory Management on Midnight Plate (#0e1736) */}
        <MemoryVaultSection
          activeCharacter={activeCharacter}
          onAddMemory={handleAddMemory}
          onUpdateMemory={handleUpdateMemory}
          onDeleteMemory={handleDeleteMemory}
          onTogglePinMemory={handleTogglePinMemory}
          onOpenCorrespondence={() => handleStartCorrespondence(activeCharacter)}
        />
      </main>

      {/* Editorial Closing Tribute Footer */}
      <EditorialFooter
        characters={characters}
        onSelectAndOpen={(c) => handleStartCorrespondence(c)}
      />

      {/* Interactive Intimate Correspondence Chamber Modal */}
      <CorrespondenceChamberModal
        isOpen={isChamberOpen}
        onClose={() => setIsChamberOpen(false)}
        character={activeCharacter}
        intensity={intensity}
        onChangeIntensity={setIntensity}
        scenarioTitle={scenarioTitle}
        scenarioSetting={scenarioSetting}
        userRole={userRole}
        onAddMemoryFromChat={(content, category = 'Recent Episode') =>
          handleAddMemory({
            category,
            content,
            pinned: true,
            emotionalWeight: 92,
          })
        }
        onClickSound={(p) => soundEngine.playNibClick(p)}
      />
    </div>
  )
}
