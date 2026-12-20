'use client'

import React, { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Volume2, VolumeX, Sparkles, Feather, Settings, ShieldCheck, LogOut } from 'lucide-react'
import { CharacterMuse } from '@/lib/characters-data'
import { soundEngine } from '@/lib/sound-engine'
import { ThemeToggle } from '@/components/theme-toggle'

interface EditorialHeaderProps {
  activeCharacter: CharacterMuse
  soundEnabled: boolean
  onToggleSound: () => void
  fluidityMode: 'silk' | 'subtle' | 'still'
  onCycleFluidity: () => void
  onOpenCorrespondence: (character: CharacterMuse) => void
  totalMemoriesCount: number
  hasUnsavedChanges?: boolean
  onRequestNavigate?: (href: '/settings' | '/2fa') => void
  onSignOut?: () => void
  ownerEmail?: string
  isSigningOut?: boolean
}

const subscribeToSoundEngine = (listener: () => void) => soundEngine.subscribe(listener)
const getSoundErrorSnapshot = () => soundEngine.getLastError()
const getServerSoundErrorSnapshot = () => null

export function EditorialHeader({
  activeCharacter,
  soundEnabled,
  onToggleSound,
  fluidityMode,
  onCycleFluidity,
  onOpenCorrespondence,
  totalMemoriesCount,
  hasUnsavedChanges = false,
  onRequestNavigate,
  onSignOut,
  ownerEmail,
  isSigningOut = false,
}: EditorialHeaderProps) {
  const router = useRouter()
  const soundError = useSyncExternalStore(
    subscribeToSoundEngine,
    getSoundErrorSnapshot,
    getServerSoundErrorSnapshot,
  )
  const [localSigningOut, setLocalSigningOut] = useState(false)

  const fluidityLabel =
    fluidityMode === 'silk'
      ? 'Liquid Silk'
      : fluidityMode === 'subtle'
        ? 'Soft Breath'
        : 'Still Cotton'

  const firstName = activeCharacter.name.trim().split(/\s+/)[0] || 'Muse'
  const signOutBusy = isSigningOut || localSigningOut

  const handleSignOutClick = async () => {
    if (signOutBusy) return
    if (onSignOut) {
      onSignOut()
      return
    }
    setLocalSigningOut(true)
    try {
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'same-origin',
      })
    } finally {
      router.push('/login')
      router.refresh()
    }
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--border-subtle)] bg-[var(--surface-header)] backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[10px] px-6 py-[14px] md:px-10 md:py-[16px]">
        {/* Primary Editorial Bar: Brand + Tactile Atmosphere + Active Muse CTA */}
        <div className="flex flex-wrap items-center justify-between gap-[14px]">
          {/* Top-Left 90px-Rounded Logo Mark */}
          <div className="flex items-center gap-[15px]">
            <a
              href="#top"
              aria-label="Maison du Désir — Return to Top"
              className="group relative flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)] transition-transform duration-500 hover:scale-105"
            >
              <span className="font-display-sansita text-[22px] leading-none tracking-tight">
                MD
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[90px] border border-[var(--accent-primary)]/40 transition-transform duration-700 group-hover:scale-125 group-hover:opacity-0"
              />
            </a>

            <div className="flex flex-col">
              <span className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[var(--ink-heading)]">
                Maison du Désir
              </span>
              <span className="font-prose-clarkson italic text-[18px] leading-[1.3] text-[var(--ink-muted)]">
                a love letter on blush paper
              </span>
            </div>
          </div>

          {/* Tactile Atmosphere Controls, Unsaved Indicator & Active Muse Pill */}
          <div className="flex flex-wrap items-center gap-[10px]">
            {hasUnsavedChanges ? (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-[8px] rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[14px] py-[4px] text-[18px] font-bold text-[var(--ink-heading)]"
              >
                <span aria-hidden="true" className="h-[8px] w-[8px] rounded-full bg-[var(--accent-primary)]" />
                <span>Unsaved changes</span>
              </span>
            ) : null}

            {/* Light / Dark Paper Appearance Toggle */}
            <ThemeToggle compact />

            {/* WebGL Shader Fluidity Toggle */}
            <button
              type="button"
              onClick={onCycleFluidity}
              title="Cycle WebGL Paper Shader Fluidity"
              aria-label={`Paper animation mode: ${fluidityLabel}. Activate to switch.`}
              className="plasmamorphic-blush-vessel inline-flex items-center gap-[8px] rounded-[300px] px-[15px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-transform duration-300 hover:scale-[1.02]"
            >
              <Sparkles aria-hidden="true" className="h-[18px] w-[18px] text-[var(--ink-heading)]" />
              <span className="hidden sm:inline">Paper: {fluidityLabel}</span>
            </button>

            {/* Hushed Web Audio Soundscape Toggle */}
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={
                soundError
                  ? `Soundscape error: ${soundError}. Activate to retry.`
                  : soundEnabled
                    ? 'Mute hushed salon soundscape'
                    : 'Enable hushed salon soundscape'
              }
              title={soundError ?? (soundEnabled ? 'Mute soundscape' : 'Enable hushed soundscape')}
              className="plasmamorphic-blush-vessel inline-flex items-center gap-[8px] rounded-[300px] px-[15px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-transform duration-300 hover:scale-[1.02]"
            >
              {soundEnabled ? (
                <>
                  <Volume2 aria-hidden="true" className="h-[18px] w-[18px] animate-pulse text-[var(--ink-heading)]" />
                  <span className="hidden md:inline">Sound: Hushed</span>
                </>
              ) : (
                <>
                  <VolumeX aria-hidden="true" className="h-[18px] w-[18px] text-[var(--ink-muted)]" />
                  <span className="hidden md:inline">
                    {soundError ? 'Sound: Unavailable' : 'Sound: Muted'}
                  </span>
                </>
              )}
            </button>

            {/* Sole Primary Action Pill Button */}
            <button
              type="button"
              onClick={() => onOpenCorrespondence(activeCharacter)}
              className="pill-button-coral"
            >
              <Feather aria-hidden="true" className="h-[18px] w-[18px]" />
              <span>Write to {firstName}</span>
            </button>
          </div>
        </div>

        {/* Secondary Wayfinding & Owner Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-[24px] gap-y-[8px] border-t border-[var(--border-subtle)] pt-[10px]">
          <nav
            aria-label="Salon Chapters"
            className="hidden items-center gap-[24px] lg:flex"
          >
            <a href="#muses-salon" className="editorial-link type-body font-bold">
              01 · The Eight Muses
            </a>
            <a href="#the-letter" className="editorial-link type-body">
              02 · The Folded Letter
            </a>
            <a href="#scene-atelier" className="editorial-link type-body">
              03 · Scene &amp; Intensity
            </a>
            <a href="#memory-vault" className="editorial-link type-body">
              04 · Memory Vault ({totalMemoriesCount})
            </a>
          </nav>

          <nav
            aria-label="Owner Controls"
            className="flex flex-wrap items-center gap-x-[20px] gap-y-[8px]"
          >
            <Link
              href="/settings"
              onClick={(event) => {
                if (hasUnsavedChanges && onRequestNavigate) {
                  event.preventDefault()
                  onRequestNavigate('/settings')
                }
              }}
              className="editorial-link inline-flex items-center gap-[6px] text-[18px] font-bold"
            >
              <Settings aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>Settings</span>
            </Link>
            <Link
              href="/2fa"
              onClick={(event) => {
                if (hasUnsavedChanges && onRequestNavigate) {
                  event.preventDefault()
                  onRequestNavigate('/2fa')
                }
              }}
              className="editorial-link inline-flex items-center gap-[6px] text-[18px] font-bold"
            >
              <ShieldCheck aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>2FA</span>
            </Link>
            {ownerEmail ? (
              <span
                title={ownerEmail}
                className="hidden max-w-[220px] truncate text-[18px] text-[var(--ink-muted)] sm:inline"
              >
                {ownerEmail}
              </span>
            ) : null}
            <button
              type="button"
              onClick={handleSignOutClick}
              disabled={signOutBusy}
              aria-busy={signOutBusy}
              className="editorial-link inline-flex items-center gap-[6px] text-[18px] font-bold disabled:opacity-50"
            >
              <LogOut aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>{signOutBusy ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  )
}
