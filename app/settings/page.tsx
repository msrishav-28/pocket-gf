'use client'

import React, { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Archive,
  Check,
  Cpu,
  Download,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { ConflictResolutionDialog } from '@/components/conflict-resolution-dialog'
import { ThemeToggle } from '@/components/theme-toggle'
import { BlushSelect, type BlushSelectOption } from '@/components/ui/blush-select'
import {
  api,
  ApiClientError,
  getBackupDownloadUrl,
  type AuthSessionRecord,
  type BackupSettingsSummary,
  type BackupSnapshotSummary,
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

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function SettingsPage() {
  const router = useRouter()
  const ollamaUrlId = useId()
  const ollamaModelId = useId()
  const openrouterModelId = useId()
  const openrouterProviderId = useId()
  const openrouterCapId = useId()
  const openrouterEnabledId = useId()
  const backupEnabledId = useId()
  const backupRetentionId = useId()

  const [loading, setLoading] = useState(true)
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null)
  const [serverSettings, setServerSettings] = useState<ProviderSettingsRecord | null>(null)
  const [providerStatus, setProviderStatus] = useState<ProviderStatusSummary | null>(null)
  const [draft, setDraft] = useState<SettingsDraft | null>(null)

  const [sessions, setSessions] = useState<AuthSessionRecord[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)

  const [backupServerSettings, setBackupServerSettings] = useState<BackupSettingsSummary | null>(null)
  const [backupEnabledDraft, setBackupEnabledDraft] = useState(false)
  const [backupRetentionDraft, setBackupRetentionDraft] = useState('7')
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshotSummary[]>([])
  const [backupKeyConfigured, setBackupKeyConfigured] = useState(false)
  const [backupStorageDriver, setBackupStorageDriver] = useState<'local' | 'vercel'>('local')
  const [backupBusy, setBackupBusy] = useState<'policy' | 'create' | 'delete' | null>(null)
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [pendingBackupDelete, setPendingBackupDelete] = useState<BackupSnapshotSummary | null>(null)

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

        const [settingsRes, sessionsList, authSession, healthRes, backupsRes] = await Promise.all([
          api.getSettings(controller.signal),
          api.listSessions(controller.signal),
          api.getAuthSession(controller.signal),
          api.getHealth(controller.signal),
          api.getBackups(controller.signal),
        ])

        setServerSettings(settingsRes.settings)
        setProviderStatus(settingsRes.providerStatus)
        setDraft(toDraft(settingsRes.settings))
        setSessions(sessionsList)
        setCurrentSessionId(authSession?.session?.id ?? null)
        setHealth(healthRes)
        setBackupServerSettings(backupsRes.settings)
        setBackupEnabledDraft(backupsRes.settings.enabled)
        setBackupRetentionDraft(String(backupsRes.settings.retentionCount))
        setBackupSnapshots(backupsRes.snapshots)
        setBackupKeyConfigured(backupsRes.encryptionKeyConfigured)
        setBackupStorageDriver(backupsRes.storageDriver)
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

  const isProviderDirty = Boolean(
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

  const parsedBackupRetention = Number.parseInt(backupRetentionDraft.trim(), 10)
  const isBackupRetentionValid =
    Number.isInteger(parsedBackupRetention) && parsedBackupRetention >= 1 && parsedBackupRetention <= 365
  const isBackupDirty = Boolean(
    backupServerSettings &&
      (backupEnabledDraft !== backupServerSettings.enabled ||
        !isBackupRetentionValid ||
        parsedBackupRetention !== backupServerSettings.retentionCount),
  )
  const isDirty = isProviderDirty || isBackupDirty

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

  const handleSaveBackupPolicy = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (backupBusy) return
    if (!isBackupRetentionValid) {
      setBackupError('Keep snapshots count must be a whole number between 1 and 365.')
      return
    }

    setBackupBusy('policy')
    setBackupError(null)
    setBackupFeedback(null)
    try {
      const updated = await api.updateBackupSettings({
        enabled: backupEnabledDraft,
        retentionCount: parsedBackupRetention,
      })
      setBackupServerSettings(updated.settings)
      setBackupEnabledDraft(updated.settings.enabled)
      setBackupRetentionDraft(String(updated.settings.retentionCount))
      setBackupKeyConfigured(updated.encryptionKeyConfigured)
      setBackupStorageDriver(updated.storageDriver)
      setBackupFeedback(
        updated.settings.enabled
          ? `Encrypted backups enabled (retaining up to ${updated.settings.retentionCount} snapshots).`
          : 'Encrypted backups disabled.',
      )
    } catch (error: unknown) {
      setBackupError(error instanceof ApiClientError ? error.message : 'Unable to save backup policy.')
    } finally {
      setBackupBusy(null)
    }
  }

  const handleCreateBackupSnapshot = async () => {
    if (backupBusy) return
    setBackupBusy('create')
    setBackupError(null)
    setBackupFeedback(null)
    try {
      const created = await api.createBackupSnapshot()
      setBackupSnapshots(created.snapshots)
      setBackupFeedback(
        created.prunedCount > 0
          ? `Encrypted snapshot created (${formatBytes(created.snapshot.byteLength)}) and pruned ${created.prunedCount} older snapshot(s).`
          : `Encrypted snapshot created (${formatBytes(created.snapshot.byteLength)}).`,
      )
    } catch (error: unknown) {
      setBackupError(error instanceof ApiClientError ? error.message : 'Unable to create encrypted snapshot.')
    } finally {
      setBackupBusy(null)
    }
  }

  const handleConfirmDeleteSnapshot = async () => {
    if (!pendingBackupDelete || backupBusy) return
    const targetId = pendingBackupDelete.id
    setBackupBusy('delete')
    setBackupError(null)
    setBackupFeedback(null)
    try {
      await api.deleteBackupSnapshot(targetId)
      setBackupSnapshots((prev) => prev.filter((item) => item.id !== targetId))
      setPendingBackupDelete(null)
      setBackupFeedback('Encrypted snapshot removed.')
    } catch (error: unknown) {
      setBackupError(error instanceof ApiClientError ? error.message : 'Unable to delete encrypted snapshot.')
    } finally {
      setBackupBusy(null)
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
    <main className="min-h-screen bg-[var(--surface-canvas)] px-[20px] py-[40px] text-[var(--ink-body)] transition-colors duration-300 md:px-[40px] md:py-[58px]">
      <div className="mx-auto max-w-[1100px]">
        <header className="flex flex-wrap items-center justify-between gap-[15px] border-b border-[var(--border-subtle)] pb-[24px]">
          <div className="flex items-center gap-[15px]">
            <Link
              href="/"
              aria-label="Maison du Désir — Return to Salon"
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)] transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <span className="font-display-sansita text-[22px] leading-none">MD</span>
            </Link>
            <div>
              <p className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[var(--ink-heading)]">
                Maison du Désir
              </p>
              <p className="font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
                provider ledger, sessions &amp; diagnostics
              </p>
            </div>
          </div>

          <nav aria-label="Settings navigation" className="flex flex-wrap items-center gap-[16px]">
            <ThemeToggle compact />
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
              className="pill-button-outline px-[20px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <LogOut aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>{sessionBusy === 'signout' ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </nav>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-[24px] rounded-[24px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {saveFeedback ? (
          <div
            role="status"
            className="mt-[24px] rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
          >
            {saveFeedback}
          </div>
        ) : null}

        {loading || !draft || !serverSettings ? (
          <section className="mt-[48px] plasmamorphic-blush-vessel rounded-[48px] p-[40px]">
            <p className="type-prose-letter italic text-[var(--ink-muted)]">
              Loading private salon configuration…
            </p>
          </section>
        ) : (
          <div className="mt-[40px] space-y-[36px]">
            {/* 1. Explicit AI Provider Choice */}
            <section className="plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
              <div className="flex flex-wrap items-start justify-between gap-[16px]">
                <div>
                  <div className="inline-flex items-center gap-[8px] font-body-nunito text-[18px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    <Cpu aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>Explicit AI Provider</span>
                  </div>
                  <h1 className="type-heading mt-[6px] text-[var(--ink-heading)]">
                    Provider &amp; Spend Controls
                  </h1>
                  <p className="type-body mt-[8px] max-w-[700px] text-[var(--ink-body)]">
                    Only the selected active provider is used. There is zero silent fallback between local Ollama and prepaid OpenRouter.
                  </p>
                </div>

                {isDirty ? (
                  <span className="rounded-[300px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[16px] py-[6px] font-body-nunito text-[16px] font-bold text-[var(--ink-heading)]">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-[6px] rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[16px] py-[6px] font-body-nunito text-[16px] font-semibold text-[var(--ink-heading)]">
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
                    className={`min-w-0 rounded-[36px] border p-[24px] transition-colors ${
                      draft.activeProvider === 'ollama'
                        ? 'border-[var(--accent-primary)] bg-[var(--surface-input)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-input-soft)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-[10px]">
                      <h2 className="type-heading-sm text-[var(--ink-heading)]">Ollama</h2>
                      <span className="rounded-[300px] border border-[var(--border-accent)] px-[12px] py-[3px] font-body-nunito text-[15px] font-bold text-[var(--ink-heading)]">
                        {providerStatus?.ollamaConfigured ? 'Model ready' : 'Model required'}
                      </span>
                    </div>
                    <p className="mt-[8px] font-body-nunito text-[15px] text-[var(--ink-muted)]">
                      Local or tunneled Ollama runs with no paid account or cloud fallback. Save a pulled model tag to send chat messages immediately.
                    </p>

                    <div className="mt-[18px] space-y-[16px]">
                      <div>
                        <label
                          htmlFor={ollamaUrlId}
                          className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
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
                          className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={ollamaModelId}
                          className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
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
                          className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* OpenRouter Panel */}
                  <div
                    className={`min-w-0 rounded-[36px] border p-[24px] transition-colors ${
                      draft.activeProvider === 'openrouter'
                        ? 'border-[var(--accent-primary)] bg-[var(--surface-input)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-input-soft)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-[10px]">
                      <h2 className="type-heading-sm text-[var(--ink-heading)]">OpenRouter</h2>
                      <span className="rounded-[300px] border border-[var(--border-accent)] px-[12px] py-[3px] font-body-nunito text-[15px] font-bold text-[var(--ink-heading)]">
                        {providerStatus?.openrouterKeyConfigured
                          ? providerStatus.openrouterReady
                            ? 'Ready'
                            : 'Model, cap, or toggle needed'
                          : 'Server key missing'}
                      </span>
                    </div>
                    <p className="mt-[8px] font-body-nunito text-[15px] text-[var(--ink-muted)]">
                      Add <code className="font-mono">OPENROUTER_API_KEY</code> on the server, set a model and positive prepaid USD cap, and tick enable below.
                    </p>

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
                          className="blush-checkbox shrink-0"
                        />
                        <span className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                          Enable OpenRouter requests
                        </span>
                      </label>

                      <div>
                        <label
                          htmlFor={openrouterModelId}
                          className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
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
                          className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={openrouterProviderId}
                          className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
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
                          className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        />
                      </div>

                      <div className="grid gap-[14px] sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={openrouterCapId}
                            className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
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
                            className="mt-[6px] w-full rounded-[20px] border border-[var(--border-accent)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-mono text-[18px] text-[var(--ink-body)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                          />
                        </div>

                        <div>
                          <p className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                            Recorded Spend
                          </p>
                          <p className="mt-[6px] rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-input-soft)] px-[18px] py-[10px] font-mono text-[18px] text-[var(--ink-body)]">
                            ${serverSettings.openrouterSpent}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-[12px]">
                  {isProviderDirty ? (
                    <button
                      type="button"
                      onClick={() => setDraft(toDraft(serverSettings))}
                      className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                    >
                      Discard edits
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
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
                  <div className="inline-flex items-center gap-[8px] font-body-nunito text-[18px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    <Monitor aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>Active Owner Sessions</span>
                  </div>
                  <h2 className="type-heading mt-[6px] text-[var(--ink-heading)]">
                    Sessions &amp; Device Revocation
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRevokeOtherSessions()}
                  disabled={sessionBusy !== null || sessions.length <= 1}
                  className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50"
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
                      className="flex flex-wrap items-center justify-between gap-[14px] rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-input)] p-[20px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-[10px]">
                          <span className="break-words [overflow-wrap:anywhere] font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                            {sessionItem.userAgent?.slice(0, 72) || 'Authenticated Browser Session'}
                          </span>
                          {isCurrent ? (
                            <span className="rounded-[300px] bg-[var(--accent-primary)] px-[12px] py-[2px] font-body-nunito text-[15px] font-bold text-[var(--ink-on-accent)]">
                              Current session
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-[4px] font-body-nunito text-[16px] text-[var(--ink-muted)]">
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
                          className="inline-flex items-center gap-[6px] rounded-[300px] border border-[var(--border-accent)] px-[16px] py-[8px] font-body-nunito text-[16px] font-bold text-[var(--ink-heading)] transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--ink-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50"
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
              <section className="plasmamorphic-blush-vessel min-w-0 rounded-[40px] p-[28px] md:p-[36px]">
                <div className="flex flex-wrap items-center justify-between gap-[12px]">
                  <div className="flex items-center gap-[10px]">
                    <Activity aria-hidden="true" className="h-[22px] w-[22px] text-[var(--ink-heading)]" />
                    <h2 className="type-heading-sm text-[var(--ink-heading)]">Health Diagnostics</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRefreshHealth()}
                    disabled={healthRefreshing}
                    className="pill-button-outline px-[18px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    <RefreshCw aria-hidden="true" className={`h-[16px] w-[16px] ${healthRefreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {health ? (
                  <dl className="mt-[20px] space-y-[10px] font-body-nunito text-[18px]">
                    <div className="flex justify-between border-b border-[var(--border-subtle)] pb-[8px]">
                      <dt className="font-bold text-[var(--ink-heading)]">Overall status</dt>
                      <dd>{health.status}</dd>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border-subtle)] pb-[8px]">
                      <dt className="font-bold text-[var(--ink-heading)]">Configuration</dt>
                      <dd>{health.checks.config}</dd>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border-subtle)] pb-[8px]">
                      <dt className="font-bold text-[var(--ink-heading)]">PostgreSQL</dt>
                      <dd>
                        {health.checks.db}
                        {health.checks.migrationsApplied !== undefined
                          ? ` (${health.checks.migrationsApplied} migrations)`
                          : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border-subtle)] pb-[8px]">
                      <dt className="font-bold text-[var(--ink-heading)]">Portrait storage</dt>
                      <dd>{health.checks.storage}</dd>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border-subtle)] pb-[8px]">
                      <dt className="font-bold text-[var(--ink-heading)]">Active AI provider</dt>
                      <dd>{health.checks.provider}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="font-bold text-[var(--ink-heading)]">Optional Redis wakeup</dt>
                      <dd>{health.checks.redis}</dd>
                    </div>
                  </dl>
                ) : null}
              </section>

              <section className="min-w-0 rounded-[40px] border border-[var(--plate-border)] bg-[var(--plate-bg)] p-[28px] text-[var(--plate-text)] md:p-[36px]">
                <div className="flex flex-wrap items-center justify-between gap-[10px]">
                  <div className="flex items-center gap-[10px]">
                    <Archive aria-hidden="true" className="h-[22px] w-[22px] text-[var(--plate-accent)]" />
                    <h2 className="type-heading-sm text-[var(--plate-text)]">Encrypted Backups</h2>
                  </div>
                  <span className="inline-flex rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/10 px-[14px] py-[4px] font-body-nunito text-[15px] font-bold text-[var(--plate-text)]">
                    {backupServerSettings?.enabled ? 'Opt-in enabled' : 'Disabled by default'}
                  </span>
                </div>

                <div className="mt-[12px] flex flex-wrap gap-[8px] font-body-nunito text-[14px]">
                  <span className="rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/8 px-[12px] py-[3px] text-[var(--plate-text)]">
                    {backupKeyConfigured
                      ? 'Encryption key: Configured'
                      : 'Encryption key: Missing (set BACKUP_ENCRYPTION_KEY)'}
                  </span>
                  <span className="rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/8 px-[12px] py-[3px] text-[var(--plate-text)]">
                    Storage: {backupStorageDriver === 'vercel' ? 'Vercel Blob (private)' : 'Local server disk'}
                  </span>
                </div>

                <p className="mt-[14px] font-prose-clarkson italic text-[17px] text-[var(--plate-muted)]">
                  Snapshots bundle your characters, conversations, messages, memories, portraits, and settings using authenticated AES-256-GCM encryption (<code className="font-mono">.lhcbak</code>). Off until opted in.
                  {backupStorageDriver === 'vercel'
                    ? ' On hosted serverless deployments, download exported snapshots immediately or run scripts/backup.ts from an operator host.'
                    : ''}
                </p>

                {backupError ? (
                  <div
                    role="alert"
                    className="mt-[14px] rounded-[20px] border border-[var(--plate-accent)] bg-[var(--plate-accent)]/20 px-[16px] py-[10px] font-body-nunito text-[16px] text-[var(--plate-text)]"
                  >
                    {backupError}
                  </div>
                ) : null}

                {backupFeedback ? (
                  <div
                    role="status"
                    className="mt-[14px] rounded-[20px] border border-[var(--plate-border)] bg-[var(--plate-text)]/10 px-[16px] py-[10px] font-body-nunito text-[16px] text-[var(--plate-text)]"
                  >
                    {backupFeedback}
                  </div>
                ) : null}

                <form onSubmit={handleSaveBackupPolicy} className="mt-[18px] space-y-[16px]">
                  <label htmlFor={backupEnabledId} className="flex cursor-pointer items-center gap-[10px]">
                    <input
                      id={backupEnabledId}
                      type="checkbox"
                      checked={backupEnabledDraft}
                      onChange={(event) => setBackupEnabledDraft(event.target.checked)}
                      className="blush-checkbox-midnight shrink-0"
                    />
                    <span className="font-body-nunito text-[17px] font-bold text-[var(--plate-text)]">
                      Enable encrypted snapshots (opt-in)
                    </span>
                  </label>

                  <div className="flex flex-wrap items-end gap-[12px]">
                    <div className="w-full max-w-[170px]">
                      <label
                        htmlFor={backupRetentionId}
                        className="block font-body-nunito text-[16px] font-bold text-[var(--plate-text)]"
                      >
                        Keep snapshots
                      </label>
                      <input
                        id={backupRetentionId}
                        type="number"
                        min={1}
                        max={365}
                        required
                        value={backupRetentionDraft}
                        onChange={(event) => setBackupRetentionDraft(event.target.value)}
                        className="mt-[6px] w-full rounded-[20px] border border-[var(--plate-border)] bg-[var(--plate-bg-elevated)] px-[16px] py-[9px] font-mono text-[17px] text-[var(--plate-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={backupBusy !== null}
                      className="rounded-[300px] border border-[var(--plate-border)] bg-[var(--plate-text)]/15 px-[20px] py-[10px] font-body-nunito text-[16px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--plate-text)]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {backupBusy === 'policy' ? 'Saving policy…' : 'Save backup policy'}
                    </button>

                    <button
                      type="button"
                      onClick={handleCreateBackupSnapshot}
                      disabled={
                        backupBusy !== null || !backupServerSettings?.enabled || !backupKeyConfigured
                      }
                      className="inline-flex items-center gap-[8px] rounded-[300px] bg-[var(--accent-primary)] px-[22px] py-[10px] font-body-nunito text-[16px] font-bold text-[var(--ink-on-accent)] transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus aria-hidden="true" className="h-[17px] w-[17px]" />
                      <span>{backupBusy === 'create' ? 'Exporting…' : 'Create snapshot now'}</span>
                    </button>
                  </div>
                </form>

                <div className="mt-[22px] border-t border-[var(--plate-border)] pt-[18px]">
                  <div className="flex items-center justify-between gap-[10px]">
                    <h3 className="font-body-nunito text-[17px] font-bold text-[var(--plate-text)]">
                      Saved Encrypted Snapshots ({backupSnapshots.length})
                    </h3>
                  </div>

                  {backupSnapshots.length === 0 ? (
                    <p className="mt-[10px] font-body-nunito text-[16px] text-[var(--plate-muted)]">
                      No encrypted backup archives exported yet.
                    </p>
                  ) : (
                    <ul className="mt-[12px] space-y-[10px]">
                      {backupSnapshots.map((snap) => (
                        <li
                          key={snap.id}
                          className="flex flex-wrap items-center justify-between gap-[10px] rounded-[22px] border border-[var(--plate-border)] bg-[var(--plate-text)]/8 px-[16px] py-[12px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-body-nunito text-[16px] font-bold text-[var(--plate-text)]">
                              {formatDateTime(snap.createdAt)} · {formatBytes(snap.byteLength)}
                            </p>
                            <p className="truncate font-mono text-[13px] text-[var(--plate-muted)]">
                              SHA-256 {snap.sha256.slice(0, 12)}… · {snap.recordCounts.characters ?? 0} personas · {snap.recordCounts.messages ?? 0} msgs
                            </p>
                          </div>
                          <div className="flex items-center gap-[8px]">
                            <a
                              href={getBackupDownloadUrl(snap.id)}
                              download
                              className="inline-flex items-center gap-[6px] rounded-[300px] border border-[var(--plate-border)] px-[14px] py-[6px] font-body-nunito text-[15px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--plate-text)]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                            >
                              <Download aria-hidden="true" className="h-[15px] w-[15px]" />
                              <span>Download</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setPendingBackupDelete(snap)}
                              disabled={backupBusy !== null}
                              aria-label={`Delete encrypted snapshot from ${formatDateTime(snap.createdAt)}`}
                              className="inline-flex items-center gap-[6px] rounded-[300px] border border-[var(--plate-accent)]/60 px-[12px] py-[6px] font-body-nunito text-[15px] font-bold text-[var(--plate-text)] transition-colors hover:bg-[var(--plate-accent)]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)] disabled:opacity-50"
                            >
                              <Trash2 aria-hidden="true" className="h-[15px] w-[15px]" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="mt-[16px] font-prose-clarkson italic text-[17px] text-[var(--plate-muted)]">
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

      <ConfirmDeleteDialog
        isOpen={pendingBackupDelete !== null}
        title="Delete encrypted backup snapshot?"
        description="This permanently removes the encrypted snapshot archive from storage. Active conversations and personas remain untouched."
        affectedItems={
          pendingBackupDelete
            ? [
                `${formatDateTime(pendingBackupDelete.createdAt)} (${formatBytes(pendingBackupDelete.byteLength)})`,
                `SHA-256 ${pendingBackupDelete.sha256.slice(0, 16)}…`,
              ]
            : []
        }
        confirmLabel="Delete snapshot"
        pendingLabel="Deleting…"
        isDeleting={backupBusy === 'delete'}
        onCancel={() => setPendingBackupDelete(null)}
        onConfirm={() => void handleConfirmDeleteSnapshot()}
      />
    </main>
  )
}
