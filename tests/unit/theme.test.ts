import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getResolvedTheme,
  getStoredThemePreference,
  resolveThemePreference,
  setThemePreference,
  subscribeTheme,
  toggleResolvedTheme,
} from '../../lib/client/theme.ts'

function installMockBrowser(options?: {
  darkMedia?: boolean
  initialStored?: string | null
  throwStorage?: boolean
}) {
  const store = new Map<string, string>()
  if (options?.initialStored !== undefined && options?.initialStored !== null) {
    store.set(THEME_STORAGE_KEY, options.initialStored)
  }

  let darkMedia = Boolean(options?.darkMedia)
  const classSet = new Set<string>()
  const metas = [
    { content: '#fce1e3', media: '(prefers-color-scheme: light)' as string | undefined },
    { content: '#0e1736', media: '(prefers-color-scheme: dark)' as string | undefined },
  ].map((entry) => ({
    attrs: { ...entry } as Record<string, string | undefined>,
    setAttribute(key: string, val: string) {
      this.attrs[key] = val
    },
    removeAttribute(key: string) {
      delete this.attrs[key]
    },
  }))

  const listeners = new Map<string, Set<(event: unknown) => void>>()
  const mediaListeners = new Set<() => void>()

  const root = {
    classList: {
      toggle: (name: string, force?: boolean) => {
        if (force === undefined) {
          if (classSet.has(name)) classSet.delete(name)
          else classSet.add(name)
        } else if (force) {
          classSet.add(name)
        } else {
          classSet.delete(name)
        }
      },
      contains: (name: string) => classSet.has(name),
    },
    dataset: {} as Record<string, string>,
    style: { colorScheme: '' },
  }

  const storage = {
    getItem: (key: string) => {
      if (options?.throwStorage) throw new Error('storage blocked')
      return store.get(key) ?? null
    },
    setItem: (key: string, val: string) => {
      if (options?.throwStorage) throw new Error('storage blocked')
      store.set(key, val)
    },
    removeItem: (key: string) => {
      if (options?.throwStorage) throw new Error('storage blocked')
      store.delete(key)
    },
  }

  const windowObj = {
    localStorage: storage,
    matchMedia: (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? darkMedia : false,
      addEventListener: (_type: string, fn: () => void) => {
        mediaListeners.add(fn)
      },
      removeEventListener: (_type: string, fn: () => void) => {
        mediaListeners.delete(fn)
      },
    }),
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)?.add(fn)
    },
    removeEventListener: (type: string, fn: (ev: unknown) => void) => {
      listeners.get(type)?.delete(fn)
    },
    dispatchEvent: (ev: { type?: string }) => {
      if (ev?.type) {
        for (const fn of listeners.get(ev.type) ?? []) fn(ev)
      }
      return true
    },
  }

  vi.stubGlobal('window', windowObj)
  vi.stubGlobal('document', {
    documentElement: root,
    querySelector: (selector: string) => (selector === 'meta[name="theme-color"]' ? metas[0] : null),
    querySelectorAll: (selector: string) => (selector === 'meta[name="theme-color"]' ? metas : []),
  })
  vi.stubGlobal(
    'Event',
    class MockEvent {
      type: string
      constructor(type: string) {
        this.type = type
      }
    },
  )

  return {
    store,
    classSet,
    root,
    metas,
    setDarkMedia: (next: boolean) => {
      darkMedia = next
      for (const fn of mediaListeners) fn()
    },
    emitStorageChange: (key: string | null, nextVal: string | null) => {
      if (key && nextVal !== null) store.set(key, nextVal)
      else if (key) store.delete(key)
      for (const fn of listeners.get('storage') ?? []) fn({ key })
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('theme preference store and document application', () => {
  it('defaults invalid or absent storage to system preference safely', () => {
    installMockBrowser({ darkMedia: false, initialStored: 'sepia-invalid' })
    expect(getStoredThemePreference()).toBe('system')
    expect(resolveThemePreference('system')).toBe('light')

    installMockBrowser({ darkMedia: true })
    expect(getStoredThemePreference()).toBe('system')
    expect(resolveThemePreference('system')).toBe('dark')
  })

  it('honors OS dark preference at startup even when localStorage throws', () => {
    const mock = installMockBrowser({ darkMedia: true, throwStorage: true })
    expect(getStoredThemePreference()).toBe('system')
    expect(applyThemeToDocument(getStoredThemePreference())).toBe('dark')
    expect(mock.classSet.has('dark')).toBe(true)
    expect(getResolvedTheme()).toBe('dark')

    expect(setThemePreference('light')).toBe('light')
    expect(getResolvedTheme()).toBe('light')
  })

  it('updates all theme-color meta elements and removes stale media overrides', () => {
    const mock = installMockBrowser({ darkMedia: false })

    expect(applyThemeToDocument('dark')).toBe('dark')
    expect(mock.classSet.has('dark')).toBe(true)
    expect(mock.classSet.has('light')).toBe(false)
    expect(mock.root.dataset.resolvedTheme).toBe('dark')
    expect(mock.root.style.colorScheme).toBe('dark')
    for (const meta of mock.metas) {
      expect(meta.attrs.content).toBe('#0e1736')
      expect(meta.attrs.media).toBeUndefined()
    }

    expect(toggleResolvedTheme()).toBe('light')
    expect(mock.store.get(THEME_STORAGE_KEY)).toBe('light')
    expect(mock.classSet.has('light')).toBe(true)
    expect(mock.classSet.has('dark')).toBe(false)
    for (const meta of mock.metas) {
      expect(meta.attrs.content).toBe('#fce1e3')
    }

    expect(setThemePreference('system')).toBe('light')
    expect(mock.store.has(THEME_STORAGE_KEY)).toBe(false)
  })

  it('syncs across tabs on storage events and tracks system media changes when unpinned', () => {
    const mock = installMockBrowser({ darkMedia: false })
    let calls = 0
    const unsubscribe = subscribeTheme(() => {
      calls += 1
    })

    // Ignore unrelated localStorage keys
    mock.emitStorageChange('unrelated-key', 'value')
    expect(calls).toBe(0)

    // Cross-tab dark preference triggers listener and updates document
    mock.emitStorageChange(THEME_STORAGE_KEY, 'dark')
    expect(calls).toBe(1)
    expect(getResolvedTheme()).toBe('dark')

    // OS media change does NOT override explicit 'dark' pin
    mock.setDarkMedia(false)
    expect(getResolvedTheme()).toBe('dark')

    // Switch back to 'system' preference -> OS media change now flips theme live
    mock.emitStorageChange(THEME_STORAGE_KEY, null)
    expect(getResolvedTheme()).toBe('light')
    mock.setDarkMedia(true)
    expect(getResolvedTheme()).toBe('dark')

    const callsBeforeUnsub = calls
    unsubscribe()
    mock.setDarkMedia(false)
    expect(calls).toBe(callsBeforeUnsub)
  })
})
