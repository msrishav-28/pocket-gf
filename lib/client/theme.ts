'use client'

import { useSyncExternalStore } from 'react'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'maison-du-desir:theme'

const THEME_CHANGE_EVENT = 'maison-du-desir-theme-change'

function isValidThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function getStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isValidThemePreference(raw) ? raw : 'system'
  } catch {
    return 'system'
  }
}

export function resolveThemePreference(preference: ThemePreference): ResolvedTheme {
  if (preference === 'dark') return 'dark'
  if (preference === 'light') return 'light'
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function getResolvedTheme(): ResolvedTheme {
  if (typeof document !== 'undefined') {
    if (document.documentElement.classList.contains('dark')) return 'dark'
    if (document.documentElement.classList.contains('light')) return 'light'
  }
  return resolveThemePreference(getStoredThemePreference())
}

export function applyThemeToDocument(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveThemePreference(preference)
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark')
    root.classList.toggle('light', resolved === 'light')
    root.dataset.themePreference = preference
    root.dataset.resolvedTheme = resolved
    root.style.colorScheme = resolved

    const themeColorMetas = document.querySelectorAll?.('meta[name="theme-color"]') ?? []
    const color = resolved === 'dark' ? '#0e1736' : '#fce1e3'
    for (const meta of themeColorMetas) {
      meta.setAttribute('content', color)
      meta.removeAttribute?.('media')
    }
  }
  return resolved
}

export function setThemePreference(preference: ThemePreference): ResolvedTheme {
  if (typeof window !== 'undefined') {
    try {
      if (preference === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY)
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, preference)
      }
    } catch {
      // Ignore storage failures when private mode or strict quotas block writes.
    }
    const resolved = applyThemeToDocument(preference)
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT))
    return resolved
  }
  return resolveThemePreference(preference)
}

export function toggleResolvedTheme(): ResolvedTheme {
  const current = getResolvedTheme()
  return setThemePreference(current === 'dark' ? 'light' : 'dark')
}

export function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      applyThemeToDocument(getStoredThemePreference())
      onStoreChange()
    }
  }

  const handleMediaChange = () => {
    if (getStoredThemePreference() === 'system') {
      applyThemeToDocument('system')
      onStoreChange()
    }
  }

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null

  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange)
  window.addEventListener('storage', handleStorage)
  mediaQuery?.addEventListener('change', handleMediaChange)

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange)
    window.removeEventListener('storage', handleStorage)
    mediaQuery?.removeEventListener('change', handleMediaChange)
  }
}

export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeTheme, getResolvedTheme, (): ResolvedTheme => 'light')
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    subscribeTheme,
    getStoredThemePreference,
    (): ThemePreference => 'system',
  )
}

const emptySubscribe = () => () => {}

export function useThemeMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}
