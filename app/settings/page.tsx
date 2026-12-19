'use client'

import React, { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Archive,
  Check,
  Cpu,
  LogOut,
  Monitor,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { ConflictResolutionDialog } from '@/components/conflict-resolution-dialog'
import { BlushSelect, type BlushSelectOption } from '@/components/ui/blush-select'
import {
  api,
  ApiClientError,
  type AuthSessionRecord,
  type HealthResponse,
  type ProviderStatusSummary,
  type SetupStatusResponse,
} from '@/lib/client/api'
import type { ProviderKind, ProviderSettingsRecord } from '@/lib/domain/contracts'

const PROVIDER_OPTIONS: readonly BlushSelectOption<ProviderKind>[] = [
  {
    value: 'ollama',
    label: 'Ollama (Local / Self-Hosted)',
    description: 'Calls your configured Ollama base URL & model directly. No cloud fallback.',
  },
  {
    value: 'openrouter',
    label: 'OpenRouter (Prepaid Cloud)',
    description: 'Requires OpenRouter enabled, positive prepaid cap, and server OPENROUTER_API_KEY.',
  },
]

interface SettingsDraft {
  activeProvider: ProviderKind
  ollamaBaseUrl: string
  ollamaModel: string
  openrouterModel: string
  openrouterProvider: string
  openrouterEnabled: boolean
  openrouterPrepaidCap: string
}

function toDraft(settings: ProviderSettingsRecord): SettingsDraft {
  return {
    activeProvider: settings.activeProvider,
    ollamaBaseUrl: settings.ollamaBaseUrl,
    ollamaModel: settings.ollamaModel ?? '',
    openrouterModel: settings.openrouterModel ?? '',
    openrouterProvider: settings.openrouterProvider ?? '',
    openrouterEnabled: settings.openrouterEnabled,
    openrouterPrepaidCap: settings.openrouterPrepaidCap,
  }
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function SettingsPage() {
  const router = useRouter()
  const ollamaUrlId = useId()
  const ollamaModelId = useId()
  const openrouterModelId = useId()
  const openrouterProviderId = useId()
  const openrouterCapId = useId()
  const openrouterEnabledId = useId()

  const [loading, setLoading] = useState(true)
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null)
  const [serverSettings, setServerSettings] = useState<ProviderSettingsRecord | null>(null)
  const [providerStatus, setProviderStatus] = useState<ProviderStatusSummary | null>(null)
  const [draft, setDraft] = useState<SettingsDraft | null>(null)

  const [sessions, setSessions] = useState<AuthSessionRecord[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)

  const [isSaving, setIsSaving] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [conflictOpen, setConflictOpen] = useState(false)
  const [conflictSummary, setConflictSummary] = useState('')
  const [sessionBusy, setSessionBusy] = useState<string | null>(null)
  const [healthRefreshing, setHealthRefreshing] = useState(false)
  const [pendingLeaveAction, setPendingLeaveAction] = useState<{
    title: string
    description: string
    confirmLabel: string
    onConfirm: () => void | Promise<void>
  } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitialSettings() {
      try {
        const status = await api.getSetupStatus(controller.signal)
        setSetupStatus(status)

        if (!status.initialized) {
          router.replace('/setup')
          return
        }
        if (!status.authenticated) {
          router.replace('/login')
          return
        }
        if (status.hostedRequire2fa && !status.twoFactorEnabled) {
          router.replace('/2fa')
          return
        }

        const [settingsRes, sessionsList, authSession, healthRes] = await Promise.all([
          api.getSettings(controller.signal),
          api.listSessions(controller.signal),
          api.getAuthSession(controller.signal),
          api.getHealth(controller.signal),
        ])

        setServerSettings(settingsRes.settings)
        setProviderStatus(settingsRes.providerStatus)
        setDraft(toDraft(settingsRes.settings))
        setSessions(sessionsList)
        setCurrentSessionId(authSession?.session?.id ?? null)
        setHealth(healthRes)
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        if (error instanceof ApiClientError) {
          if (error.code === 'AUTH_REQUIRED') {
            router.replace('/login')
            return
          }
          if (error.code === 'TWO_FACTOR_REQUIRED') {
            router.replace('/2fa')
            return
          }
          setErrorMessage(error.message)
        } else {
          setErrorMessage('Unable to load salon settings.')
        }
      } finally {
        setLoading(false)
      }
    }
    void loadInitialSettings()
    return () => controller.abort()
  }, [router])

  const isDirty = Boolean(
    serverSettings &&
      draft &&
      (draft.activeProvider !== serverSettings.activeProvider ||
        draft.ollamaBaseUrl.trim() !== serverSettings.ollamaBaseUrl ||
        (draft.ollamaModel.trim() || null) !== serverSettings.ollamaModel ||
        (draft.openrouterModel.trim() || null) !== serverSettings.openrouterModel ||
        (draft.openrouterProvider.trim() || null) !== (serverSettings.openrouterProvider ?? null) ||
        draft.openrouterEnabled !== serverSettings.openrouterEnabled ||
        draft.openrouterPrepaidCap.trim() !== serverSettings.openrouterPrepaidCap),
  )

  useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const handleSaveSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || !serverSettings || isSaving) return

    setIsSaving(true)
    setSaveFeedback(null)
    setErrorMessage(null)

    try {
      const updated = await api.updateSettings({
        activeProvider: draft.activeProvider,
        ollamaBaseUrl: draft.ollamaBaseUrl.trim(),
        ollamaModel: draft.ollamaModel.trim() || null,
        openrouterModel: draft.openrouterModel.trim() || null,
        openrouterProvider: draft.openrouterProvider.trim() || null,
        openrouterEnabled: draft.openrouterEnabled,
        openrouterPrepaidCap: draft.openrouterPrepaidCap.trim(),
        revision: serverSettings.revision,
      })

      setServerSettings(updated.settings)
      setProviderStatus(updated.providerStatus)
      setDraft(toDraft(updated.settings))
      setSaveFeedback('Provider settings saved explicitly.')
      const refreshedHealth = await api.getHealth()
      setHealth(refreshedHealth)
    } catch (error: unknown) {
      if (error instanceof ApiClientError && error.code === 'CONFLICT') {
        try {
          const latest = await api.getSettings()
          setConflictSummary(
            `Active provider: ${latest.settings.activeProvider} · Ollama model: ${latest.settings.ollamaModel ?? 'unset'} · OpenRouter enabled: ${latest.settings.openrouterEnabled ? 'yes' : 'no'} · Revision ${latest.settings.revision}`,
          )
        } catch {
          setConflictSummary('A newer settings revision was saved on the server.')
        }
        setConflictOpen(true)
      } else {
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Unable to save provider settings.',
        )
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleKeepDraftAndReloadRevision = async () => {
    setConflictOpen(false)
    try {
      const latest = await api.getSettings()
      setServerSettings(latest.settings)
      setProviderStatus(latest.providerStatus)
      setSaveFeedback('Reloaded latest server revision while preserving your unsaved form edits.')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to reload server settings.')
    }
  }

  const handleRefreshHealth = async () => {
    setHealthRefreshing(true)
    setErrorMessage(null)
    try {
      const nextHealth = await api.getHealth()
      setHealth(nextHealth)
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to refresh health diagnostics.')
    } finally {
      setHealthRefreshing(false)
    }
  }

  const handleRevokeOtherSessions = async () => {
    if (sessionBusy) return
    setSessionBusy('others')
    setErrorMessage(null)
    try {
      await api.revokeOtherSessions()
      const updated = await api.listSessions()
      setSessions(updated)
      setSaveFeedback('All other active sessions were revoked.')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to revoke other sessions.')
    } finally {
      setSessionBusy(null)
    }
  }

  const handleRevokeSingleSession = async (token: string) => {
    if (sessionBusy) return
    setSessionBusy(token)
    setErrorMessage(null)
    try {
      await api.revokeSession(token)
      const updated = await api.listSessions()
      setSessions(updated)
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to revoke session.')
    } finally {
      setSessionBusy(null)
    }
  }

  const performSignOut = async () => {
    setSessionBusy('signout')
    try {
      await api.signOut()
      router.push('/login')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Sign-out failed.')
      setSessionBusy(null)
    }
  }

  const handleSignOut = () => {
    if (isDirty) {
      setPendingLeaveAction({
        title: 'Discard unsaved settings?',
        description: 'You have unsaved provider configuration changes. Sign out and discard them?',
        confirmLabel: 'Discard & Sign Out',
        onConfirm: performSignOut,
      })
      return
    }
    void performSignOut()
  }

  const handleGuardedNavigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!isDirty) return
    event.preventDefault()
    setPendingLeaveAction({
      title: 'Discard unsaved settings?',
      description: 'You have unsaved provider configuration changes on this page. Discard edits and leave?',
      confirmLabel: 'Discard & Leave',
      onConfirm: () => {
        setPendingLeaveAction(null)
        router.push(href)
      },
    })
  }

  return (
    <main className="min-h-screen bg-[#fce1e3] px-[20px] py-[40px] text-[#db404f] md:px-[40px] md:py-[58px]">
      <div className="mx-auto max-w-[1100px]">
        <header className="flex flex-wrap items-center justify-between gap-[15px] border-b border-[#db404f]/20 pb-[24px]">
          <div className="flex items-center gap-[15px]">
            <Link
              href="/"
              aria-label="L'Heure Corail — Return to Salon"
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff] transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
            >
              <span className="font-display-sansita text-[22px] leading-none">LC</span>
            </Link>
            <div>
              <p className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[#db404f]">
                L&apos;Heure Corail
              </p>
              <p className="font-prose-clarkson italic text-[18px] text-[#db404f]/85">
                provider ledger, sessions &amp; diagnostics
              </p>
            </div>
          </div>

          <nav aria-label="Settings navigation" className="flex flex-wrap items-center gap-[20px]">
            <Link href="/" onClick={(event) => handleGuardedNavigate(event, '/')} className="editorial-link type-body font-bold">
              Salon Workspace
            </Link>
            <Link href="/2fa" onClick={(event) => handleGuardedNavigate(event, '/2fa')} className="editorial-link type-body">
              2FA Security
            </Link>
            <Link href="/setup" onClick={(event) => handleGuardedNavigate(event, '/setup')} className="editorial-link type-body">
              Setup Status
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={sessionBusy === 'signout'}
              className="pill-button-outline px-[20px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
            >
              <LogOut aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>{sessionBusy === 'signout' ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </nav>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-[24px] rounded-[24px] border border-[#db404f] bg-[#db404f]/10 px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[#db404f]"
          >
            {errorMessage}
          </div>
        ) : null}

        {saveFeedback ? (
          <div
            role="status"
            className="mt-[24px] rounded-[24px] border border-[#db404f]/35 bg-[#ffffff]/75 px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[#db404f]"
          >
            {saveFeedback}
          </div>
        ) : null}

        {loading || !draft || !serverSettings ? (
          <section className="mt-[48px] plasmamorphic-blush-vessel rounded-[48px] p-[40px]">
            <p className="type-prose-letter italic text-[#db404f]/85">
              Loading private salon configuration…
            </p>
          </section>
        ) : (
          <div className="mt-[40px] space-y-[36px]">
            {/* 1. Explicit AI Provider Choice */}
            <section className="plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
              <div className="flex flex-wrap items-start justify-between gap-[16px]">
                <div>
                  <div className="inline-flex items-center gap-[8px] font-body-nunito text-[18px] font-bold uppercase tracking-[0.06em] text-[#db404f]/80">
                    <Cpu aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>Explicit AI Provider</span>
                  </div>
                  <h1 className="type-heading mt-[6px] text-[#db404f]">
                    Provider &amp; Spend Controls
                  </h1>
                  <p className="type-body mt-[8px] max-w-[700px] text-[#db404f]/90">
                    Only the selected active provider is used. There is zero silent fallback between local Ollama and prepaid OpenRouter.
                  </p>
                </div>

                {isDirty ? (
                  <span className="rounded-[300px] border border-[#db404f] bg-[#db404f]/10 px-[16px] py-[6px] font-body-nunito text-[16px] font-bold text-[#db404f]">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-[6px] rounded-[300px] border border-[#db404f]/25 bg-[#ffffff]/60 px-[16px] py-[6px] font-body-nunito text-[16px] font-semibold text-[#db404f]">
                    <Check aria-hidden="true" className="h-[16px] w-[16px]" />
                    <span>Revision {serverSettings.revision} synced</span>
                  </span>
                )}
              </div>

              <form onSubmit={handleSaveSettings} className="mt-[28px] space-y-[26px]">
                <div className="max-w-[560px]">
                  <BlushSelect
                    label="Active provider (zero silent fallback)"
                    value={draft.activeProvider}
                    options={PROVIDER_OPTIONS}
                    onChange={(value) =>
                      setDraft((prev) => (prev ? { ...prev, activeProvider: value } : prev))
                    }
                  />
                </div>

                <div className="grid gap-[24px] lg:grid-cols-2">
                  {/* Ollama Panel */}
                  <div
                    className={`rounded-[36px] border p-[24px] ${
                      draft.activeProvider === 'ollama'
                        ? 'border-[#db404f] bg-[#ffffff]/70'
                        : 'border-[#db404f]/25 bg-[#ffffff]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-[10px]">
                      <h2 className="type-heading-sm text-[#db404f]">Ollama</h2>
                      <span className="rounded-[300px] border border-[#db404f]/30 px-[12px] py-[3px] font-body-nunito text-[15px] font-bold">
                        {providerStatus?.ollamaConfigured ? 'Model set' : 'Model required'}
                      </span>
                    </div>

                    <div className="mt-[18px] space-y-[16px]">
                      <div>
                        <label
                          htmlFor={ollamaUrlId}
                          className="block font-body-nunito text-[18px] font-bold text-[#db404f]"
                        >
                          Ollama Base URL
                        </label>
                        <input
                          id={ollamaUrlId}
                          type="url"
                          required
                          value={draft.ollamaBaseUrl}
                          onChange={(event) =>
                            setDraft((prev) => (prev ? { ...prev, ollamaBaseUrl: event.target.value } : prev))
                          }
                          placeholder="http://127.0.0.1:11434"
                          className="mt-[6px] w-full rounded-[20px] border border-[#db404f]/35 bg-[#fce1e3]/75 px-[18px] py-[10px] font-body-nunito text-[18px] text-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={ollamaModelId}
                          className="block font-body-nunito text-[18px] font-bold text-[#db404f]"
                        >
                          Ollama Model
                        </label>
                        <input
                          id={ollamaModelId}
                          type="text"
                          value={draft.ollamaModel}
                          onChange={(event) =>
                            setDraft((prev) => (prev ? { ...prev, ollamaModel: event.target.value } : prev))
                          }
                          placeholder="e.g. llama3.2:latest"
                          className="mt-[6px] w-full rounded-[20px] border border-[#db404f]/35 bg-[#fce1e3]/75 px-[18px] py-[10px] font-body-nunito text-[18px] text-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* OpenRouter Panel */}
                  <div
                    className={`rounded-[36px] border p-[24px] ${
                      draft.activeProvider === 'openrouter'
                        ? 'border-[#db404f] bg-[#ffffff]/70'
                        : 'border-[#db404f]/25 bg-[#ffffff]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-[10px]">
                      <h2 className="type-heading-sm text-[#db404f]">OpenRouter</h2>
                      <span className="rounded-[300px] border border-[#db404f]/30 px-[12px] py-[3px] font-body-nunito text-[15px] font-bold">
                        {providerStatus?.openrouterKeyConfigured
                          ? providerStatus.openrouterReady
                            ? 'Ready'
                            : 'Cap or toggle needed'
                          : 'Server key missing'}
                      </span>
                    </div>

                    <div className="mt-[18px] space-y-[16px]">
                      <label htmlFor={openrouterEnabledId} className="flex cursor-pointer items-center gap-[10px]">
                        <input
                          id={openrouterEnabledId}
                          type="checkbox"
                          checked={draft.openrouterEnabled}
                          onChange={(event) =>
                            setDraft((prev) =>
                              prev ? { ...prev, openrouterEnabled: event.target.checked } : prev,
                            )
                          }
                          className="h-[18px] w-[18px] accent-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                        />
                        <span className="font-body-nunito text-[18px] font-bold text-[#db404f]">
                          Enable OpenRouter requests
                        </span>
                      </label>

                      <div>
                        <label
                          htmlFor={openrouterModelId}
                          className="block font-body-nunito text-[18px] font-bold text-[#db404f]"
                        >
                          OpenRouter Model
                        </label>
                        <input
                          id={openrouterModelId}
                          type="text"
                          value={draft.openrouterModel}
                          onChange={(event) =>
                            setDraft((prev) => (prev ? { ...prev, openrouterModel: event.target.value } : prev))
                          }
                          placeholder="e.g. anthropic/claude-3.5-sonnet"
                          className="mt-[6px] w-full rounded-[20px] border border-[#db404f]/35 bg-[#fce1e3]/75 px-[18px] py-[10px] font-body-nunito text-[18px] text-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={openrouterProviderId}
                          className="block font-body-nunito text-[18px] font-bold text-[#db404f]"
                        >
                          Pinned Upstream Provider (optional)
                        </label>
                        <input
                          id={openrouterProviderId}
                          type="text"
                          value={draft.openrouterProvider}
                          onChange={(event) =>
                            setDraft((prev) => (prev ? { ...prev, openrouterProvider: event.target.value } : prev))
                          }
                          placeholder="e.g. Anthropic (fallbacks disabled)"
                          className="mt-[6px] w-full rounded-[20px] border border-[#db404f]/35 bg-[#fce1e3]/75 px-[18px] py-[10px] font-body-nunito text-[18px] text-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                        />
                      </div>

                      <div className="grid gap-[14px] sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={openrouterCapId}
                            className="block font-body-nunito text-[18px] font-bold text-[#db404f]"
                          >
                            Prepaid Spend Cap (USD)
                          </label>
                          <input
                            id={openrouterCapId}
                            type="text"
                            inputMode="decimal"
                            required
                            value={draft.openrouterPrepaidCap}
                            onChange={(event) =>
                              setDraft((prev) =>
                                prev ? { ...prev, openrouterPrepaidCap: event.target.value } : prev,
                              )
                            }
                            placeholder="10.000000"
                            className="mt-[6px] w-full rounded-[20px] border border-[#db404f]/35 bg-[#fce1e3]/75 px-[18px] py-[10px] font-mono text-[18px] text-[#db404f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                          />
                        </div>

                        <div>
                          <p className="font-body-nunito text-[18px] font-bold text-[#db404f]">
                            Recorded Spend
                          </p>
                          <p className="mt-[6px] rounded-[20px] border border-[#db404f]/20 bg-[#fce1e3]/45 px-[18px] py-[10px] font-mono text-[18px] text-[#db404f]/85">
                            ${serverSettings.openrouterSpent}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-[12px]">
                  {isDirty ? (
                    <button
                      type="button"
                      onClick={() => setDraft(toDraft(serverSettings))}
                      className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                    >
                      Discard edits
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e1736] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Save aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>{isSaving ? 'Saving…' : 'Save provider settings'}</span>
                  </button>
                </div>
              </form>
            </section>

            {/* 2. Active Sessions */}
            <section className="plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
              <div className="flex flex-wrap items-center justify-between gap-[16px]">
                <div>
                  <div className="inline-flex items-center gap-[8px] font-body-nunito text-[18px] font-bold uppercase tracking-[0.06em] text-[#db404f]/80">
                    <Monitor aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>Active Owner Sessions</span>
                  </div>
                  <h2 className="type-heading mt-[6px] text-[#db404f]">
                    Sessions &amp; Device Revocation
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRevokeOtherSessions()}
                  disabled={sessionBusy !== null || sessions.length <= 1}
                  className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShieldCheck aria-hidden="true" className="h-[18px] w-[18px]" />
                  <span>{sessionBusy === 'others' ? 'Revoking…' : 'Revoke other sessions'}</span>
                </button>
              </div>

              <ul className="mt-[24px] space-y-[12px]">
                {sessions.map((sessionItem) => {
                  const isCurrent = sessionItem.id === currentSessionId
                  return (
                    <li
                      key={sessionItem.id}
                      className="flex flex-wrap items-center justify-between gap-[14px] rounded-[28px] border border-[#db404f]/25 bg-[#ffffff]/60 p-[20px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-[10px]">
                          <span className="font-body-nunito text-[18px] font-bold text-[#db404f]">
                            {sessionItem.userAgent?.slice(0, 72) || 'Authenticated Browser Session'}
                          </span>
                          {isCurrent ? (
                            <span className="rounded-[300px] bg-[#db404f] px-[12px] py-[2px] font-body-nunito text-[15px] font-bold text-[#ffffff]">
                              Current session
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-[4px] font-body-nunito text-[16px] text-[#db404f]/80">
                          Created {formatDateTime(sessionItem.createdAt)} · Expires {formatDateTime(sessionItem.expiresAt)}
                          {sessionItem.ipAddress ? ` · IP ${sessionItem.ipAddress}` : ''}
                        </p>
                      </div>

                      {!isCurrent ? (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSingleSession(sessionItem.token)}
                          disabled={sessionBusy !== null}
                          aria-label={`Revoke session ${sessionItem.id}`}
                          className="inline-flex items-center gap-[6px] rounded-[300px] border border-[#db404f]/35 px-[16px] py-[8px] font-body-nunito text-[16px] font-bold text-[#db404f] transition-colors hover:bg-[#db404f] hover:text-[#ffffff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 aria-hidden="true" className="h-[16px] w-[16px]" />
                          <span>Revoke</span>
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </section>

            {/* 3. Redacted Health Diagnostics & 4. Disabled-by-default Backups */}
            <div className="grid gap-[24px] lg:grid-cols-2">
              <section className="plasmamorphic-blush-vessel rounded-[40px] p-[28px] md:p-[36px]">
                <div className="flex items-center justify-between gap-[12px]">
                  <div className="flex items-center gap-[10px]">
                    <Activity aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                    <h2 className="type-heading-sm text-[#db404f]">Health Diagnostics</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRefreshHealth()}
                    disabled={healthRefreshing}
                    className="pill-button-outline px-[18px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                  >
                    <RefreshCw aria-hidden="true" className={`h-[16px] w-[16px] ${healthRefreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {health ? (
                  <dl className="mt-[20px] space-y-[10px] font-body-nunito text-[18px]">
                    <div className="flex justify-between border-b border-[#db404f]/15 pb-[8px]">
                      <dt className="font-bold">Overall status</dt>
                      <dd>{health.status}</dd>
                    </div>
                    <div className="flex justify-between border-b border-[#db404f]/15 pb-[8px]">
                      <dt className="font-bold">Configuration</dt>
                      <dd>{health.checks.config}</dd>
                    </div>
                    <div className="flex justify-between border-b border-[#db404f]/15 pb-[8px]">
                      <dt className="font-bold">PostgreSQL</dt>
                      <dd>
                        {health.checks.db}
                        {health.checks.migrationsApplied !== undefined
                          ? ` (${health.checks.migrationsApplied} migrations)`
                          : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-[#db404f]/15 pb-[8px]">
                      <dt className="font-bold">Portrait storage</dt>
                      <dd>{health.checks.storage}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="font-bold">Active AI provider</dt>
                      <dd>{health.checks.provider}</dd>
                    </div>
                  </dl>
                ) : null}
              </section>

              <section className="rounded-[40px] bg-[#0e1736] p-[28px] text-[#fce1e3] md:p-[36px]">
                <div className="flex items-center gap-[10px]">
                  <Archive aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                  <h2 className="type-heading-sm text-[#fce1e3]">Encrypted Backup Status</h2>
                </div>
                <p className="mt-[16px] inline-flex rounded-[300px] border border-[#fce1e3]/30 bg-[#fce1e3]/10 px-[14px] py-[4px] font-body-nunito text-[16px] font-bold text-[#fce1e3]">
                  Disabled by default
                </p>
                <p className="type-body mt-[14px] text-[#fce1e3]/85">
                  Automated snapshots remain disabled by default so private conversations, portraits, and memories are never exported without an explicit server-side <code className="font-mono">BACKUP_ENCRYPTION_KEY</code> and opt-in backup schedule.
                </p>
                <p className="mt-[14px] font-prose-clarkson italic text-[18px] text-[#fce1e3]/75">
                  2FA enforcement: {setupStatus?.hostedRequire2fa ? 'Hosted strict mode' : 'Local mode'} ({setupStatus?.twoFactorEnabled ? '2FA enabled' : '2FA disabled'}).
                </p>
              </section>
            </div>
          </div>
        )}
      </div>

      <ConflictResolutionDialog
        isOpen={conflictOpen}
        entityLabel="Provider Settings"
        serverSummary={conflictSummary}
        onKeepDraftAndReload={() => void handleKeepDraftAndReloadRevision()}
        onClose={() => setConflictOpen(false)}
      />

      <ConfirmDeleteDialog
        isOpen={pendingLeaveAction !== null}
        title={pendingLeaveAction?.title ?? 'Discard unsaved edits?'}
        description={pendingLeaveAction?.description ?? ''}
        affectedItems={[]}
        confirmLabel={pendingLeaveAction?.confirmLabel ?? 'Continue'}
        pendingLabel="Processing…"
        isDeleting={sessionBusy === 'signout'}
        onCancel={() => setPendingLeaveAction(null)}
        onConfirm={() => {
          const action = pendingLeaveAction?.onConfirm
          setPendingLeaveAction(null)
          if (action) void action()
        }}
      />
    </main>
  )
}
