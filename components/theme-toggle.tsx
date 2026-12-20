'use client'

import React from 'react'
import { Moon, Sun } from 'lucide-react'
import {
  toggleResolvedTheme,
  useResolvedTheme,
  useThemeMounted,
  useThemePreference,
} from '@/lib/client/theme'
import { cn } from '@/lib/utils'

interface ThemeToggleProps {
  className?: string
  compact?: boolean
  onToggle?: (nextTheme: 'light' | 'dark') => void
}

export function ThemeToggle({ className, compact = false, onToggle }: ThemeToggleProps) {
  const mounted = useThemeMounted()
  const resolvedTheme = useResolvedTheme()
  const preference = useThemePreference()
  const isDark = mounted ? resolvedTheme === 'dark' : false

  const handleClick = () => {
    const next = toggleResolvedTheme()
    onToggle?.(next)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={mounted ? isDark : undefined}
      data-theme-toggle="true"
      data-theme-preference={mounted ? preference : 'pending'}
      data-resolved-theme={mounted ? resolvedTheme : 'pending'}
      title={
        !mounted
          ? 'Toggle color theme'
          : isDark
            ? 'Switch to Blush Light paper'
            : 'Switch to Midnight Dark paper'
      }
      aria-label={
        !mounted
          ? 'Toggle color theme between Blush Light and Midnight Dark.'
          : isDark
            ? 'Appearance: Midnight Dark. Activate to switch to Blush Light.'
            : 'Appearance: Blush Light. Activate to switch to Midnight Dark.'
      }
      className={cn(
        'plasmamorphic-blush-vessel inline-flex items-center gap-[8px] rounded-[300px] px-[15px] py-[8px] text-[18px] font-bold text-[var(--ink-heading)] transition-transform duration-300 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
        className,
      )}
    >
      {!mounted ? (
        <>
          <Sun aria-hidden="true" className="h-[17px] w-[17px] shrink-0 opacity-75" />
          <span className={compact ? 'hidden sm:inline' : ''}>Theme</span>
        </>
      ) : isDark ? (
        <>
          <Moon aria-hidden="true" className="h-[17px] w-[17px] shrink-0" />
          {compact ? (
            <span className="hidden sm:inline">Midnight</span>
          ) : (
            <span>Midnight Dark</span>
          )}
        </>
      ) : (
        <>
          <Sun aria-hidden="true" className="h-[17px] w-[17px] shrink-0" />
          {compact ? (
            <span className="hidden sm:inline">Blush</span>
          ) : (
            <span>Blush Light</span>
          )}
        </>
      )}
    </button>
  )
}
