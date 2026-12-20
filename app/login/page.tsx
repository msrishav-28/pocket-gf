'use client'

import React, { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { api, ApiClientError, type SetupStatusResponse } from '@/lib/client/api'

type LoginPhase = 'checking' | 'password' | 'two-factor'
type ChallengeMethod = 'totp' | 'backup'

export default function LoginPage() {
  const router = useRouter()
  const emailId = useId()
  const passwordId = useId()
  const codeId = useId()
  const trustDeviceId = useId()
  const totpTabId = useId()
  const backupTabId = useId()
  const twoFactorPanelId = useId()
  const totpTabRef = useRef<HTMLButtonElement | null>(null)
  const backupTabRef = useRef<HTMLButtonElement | null>(null)

  const [phase, setPhase] = useState<LoginPhase>('checking')
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [challengeMethod, setChallengeMethod] = useState<ChallengeMethod>('totp')
  const [secondFactorCode, setSecondFactorCode] = useState('')
  const [trustDevice, setTrustDevice] = useState(false)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function inspectState() {
      try {
        const status = await api.getSetupStatus(controller.signal)
        setSetupStatus(status)

        if (!status.initialized) {
          setPhase('password')
          return
        }

        if (status.authenticated) {
          if (status.hostedRequire2fa && !status.twoFactorEnabled) {
            router.replace('/2fa')
            return
          }
          router.replace('/')
          return
        }

        if (status.twoFactorPending) {
          setPhase('two-factor')
          return
        }

        setPhase('password')
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Unable to reach authentication service.',
        )
        setPhase('password')
      }
    }

    void inspectState()
    return () => controller.abort()
  }, [router])

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setErrorMessage('Enter both the owner email and password.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const signInResult = await api.signInEmail({
        email: trimmedEmail,
        password,
        rememberMe: true,
      })

      if (signInResult.twoFactorRedirect) {
        setPassword('')
        setSecondFactorCode('')
        setPhase('two-factor')
        return
      }

      const nextStatus = await api.getSetupStatus()
      setSetupStatus(nextStatus)

      if (nextStatus.twoFactorPending) {
        setPassword('')
        setSecondFactorCode('')
        setPhase('two-factor')
        return
      }

      if (nextStatus.hostedRequire2fa && !nextStatus.twoFactorEnabled) {
        router.push('/2fa')
        return
      }

      router.push('/')
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'Sign-in failed. Verify your owner credentials.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSecondFactorSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    const trimmedCode = secondFactorCode.trim()
    if (!trimmedCode) {
      setErrorMessage(
        challengeMethod === 'totp'
          ? 'Enter the 6-digit authenticator code.'
          : 'Enter one of your single-use recovery backup codes.',
      )
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      if (challengeMethod === 'totp') {
        await api.verifyTotp({ code: trimmedCode, trustDevice })
      } else {
        await api.verifyBackupCode({ code: trimmedCode, trustDevice })
      }
      router.push('/')
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'Verification failed. Check the code and try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[var(--surface-canvas)] px-[20px] py-[40px] text-[var(--ink-body)] transition-colors duration-300 md:px-[40px] md:py-[58px]">
      <div className="mx-auto max-w-[960px]">
        <header className="flex flex-wrap items-center justify-between gap-[15px] border-b border-[var(--border-subtle)] pb-[24px]">
          <div className="flex items-center gap-[15px]">
            <Link
              href="/"
              aria-label="Maison du Désir — Home"
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)] transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <span className="font-display-sansita text-[22px] leading-none">MD</span>
            </Link>
            <div>
              <p className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[var(--ink-heading)]">
                Maison du Désir
              </p>
              <p className="font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
                private owner entrance
              </p>
            </div>
          </div>

          <nav aria-label="Authentication navigation" className="flex items-center gap-[16px]">
            <ThemeToggle compact />
            <Link href="/setup" className="editorial-link type-body">
              Setup Status
            </Link>
          </nav>
        </header>

        <section className="mx-auto mt-[48px] max-w-[600px]">
          <div className="plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
            <p className="font-body-nunito text-[18px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Single-Owner Access
            </p>
            <h1 className="type-heading-lg mt-[8px] text-[var(--ink-heading)]">
              {phase === 'two-factor' ? 'Two-Factor Seal' : 'Enter the Salon'}
            </h1>
            <p className="type-prose-letter italic mt-[10px] text-[var(--ink-body)]">
              {phase === 'two-factor'
                ? 'Confirm your second factor with your authenticator app or a single-use recovery code.'
                : 'Sign in with the owner credentials initialized for this private installation.'}
            </p>

            {setupStatus && !setupStatus.initialized ? (
              <div className="mt-[24px] rounded-[28px] border border-[var(--border-accent)] bg-[var(--surface-input)] p-[22px]">
                <p className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                  Owner account not initialized yet
                </p>
                <p className="mt-[8px] font-body-nunito text-[18px] text-[var(--ink-muted)]">
                  This installation has no owner record yet. Complete <code className="font-mono">pnpm owner:init</code> on the server first.
                </p>
                <Link
                  href="/setup"
                  className="pill-button-coral mt-[16px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  View Setup Instructions
                </Link>
              </div>
            ) : null}

            {errorMessage ? (
              <div
                role="alert"
                className="mt-[22px] rounded-[24px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[18px] py-[12px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
              >
                {errorMessage}
              </div>
            ) : null}

            {phase === 'checking' ? (
              <p className="mt-[28px] font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
                Verifying salon session status…
              </p>
            ) : null}

            {phase === 'password' && setupStatus?.initialized !== false ? (
              <form onSubmit={handlePasswordSubmit} className="mt-[28px] space-y-[20px]">
                <div>
                  <label
                    htmlFor={emailId}
                    className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                  >
                    Owner email
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="owner@example.com"
                    className="mt-[8px] w-full rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={passwordId}
                    className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                  >
                    Password
                  </label>
                  <input
                    id={passwordId}
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter owner password"
                    className="mt-[8px] w-full rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                </div>

                <div className="pt-[6px]">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="pill-button-coral w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Lock aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span>{isSubmitting ? 'Signing in…' : 'Sign in as Owner'}</span>
                  </button>
                </div>

                <p className="font-body-nunito text-[16px] text-[var(--ink-muted)]">
                  Single-owner 21+ installation — public registration is disabled.
                </p>
              </form>
            ) : null}

            {phase === 'two-factor' ? (
              <form onSubmit={handleSecondFactorSubmit} className="mt-[28px] space-y-[20px]">
                <div
                  role="tablist"
                  aria-label="Second factor verification method"
                  className="grid grid-cols-2 gap-[10px] rounded-[300px] border border-[var(--border-accent)] bg-[var(--surface-input)] p-[6px]"
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
                      event.preventDefault()
                      const nextMethod: ChallengeMethod =
                        event.key === 'Home'
                          ? 'totp'
                          : event.key === 'End'
                            ? 'backup'
                            : challengeMethod === 'totp'
                              ? 'backup'
                              : 'totp'
                      setChallengeMethod(nextMethod)
                      setSecondFactorCode('')
                      setErrorMessage(null)
                      if (nextMethod === 'totp') {
                        totpTabRef.current?.focus()
                      } else {
                        backupTabRef.current?.focus()
                      }
                    }
                  }}
                >
                  <button
                    ref={totpTabRef}
                    id={totpTabId}
                    type="button"
                    role="tab"
                    tabIndex={challengeMethod === 'totp' ? 0 : -1}
                    aria-selected={challengeMethod === 'totp'}
                    aria-controls={twoFactorPanelId}
                    onClick={() => {
                      setChallengeMethod('totp')
                      setSecondFactorCode('')
                      setErrorMessage(null)
                    }}
                    className={`rounded-[300px] px-[14px] py-[8px] font-body-nunito text-[17px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                      challengeMethod === 'totp'
                        ? 'bg-[var(--accent-primary)] text-[var(--ink-on-accent)]'
                        : 'text-[var(--ink-heading)] hover:bg-[var(--accent-primary)]/10'
                    }`}
                  >
                    Authenticator Code
                  </button>
                  <button
                    ref={backupTabRef}
                    id={backupTabId}
                    type="button"
                    role="tab"
                    tabIndex={challengeMethod === 'backup' ? 0 : -1}
                    aria-selected={challengeMethod === 'backup'}
                    aria-controls={twoFactorPanelId}
                    onClick={() => {
                      setChallengeMethod('backup')
                      setSecondFactorCode('')
                      setErrorMessage(null)
                    }}
                    className={`rounded-[300px] px-[14px] py-[8px] font-body-nunito text-[17px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                      challengeMethod === 'backup'
                        ? 'bg-[var(--accent-primary)] text-[var(--ink-on-accent)]'
                        : 'text-[var(--ink-heading)] hover:bg-[var(--accent-primary)]/10'
                    }`}
                  >
                    Recovery Code
                  </button>
                </div>

                <div
                  id={twoFactorPanelId}
                  role="tabpanel"
                  aria-labelledby={challengeMethod === 'totp' ? totpTabId : backupTabId}
                >
                  <label
                    htmlFor={codeId}
                    className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                  >
                    {challengeMethod === 'totp' ? '6-digit TOTP code' : 'Single-use recovery code'}
                  </label>
                  <input
                    id={codeId}
                    type="text"
                    inputMode={challengeMethod === 'totp' ? 'numeric' : 'text'}
                    autoComplete="one-time-code"
                    required
                    value={secondFactorCode}
                    onChange={(event) => setSecondFactorCode(event.target.value)}
                    placeholder={challengeMethod === 'totp' ? '123456' : 'XXXXX-XXXXX'}
                    className="mt-[8px] w-full rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-mono text-[20px] tracking-[0.1em] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                </div>

                <label htmlFor={trustDeviceId} className="flex cursor-pointer items-center gap-[10px]">
                  <input
                    id={trustDeviceId}
                    type="checkbox"
                    checked={trustDevice}
                    onChange={(event) => setTrustDevice(event.target.checked)}
                    className="blush-checkbox"
                  />
                  <span className="font-body-nunito text-[18px] text-[var(--ink-body)]">
                    Trust this browser device for future challenges
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-[12px] pt-[6px]">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="pill-button-coral flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {challengeMethod === 'totp' ? (
                      <ShieldCheck aria-hidden="true" className="h-[18px] w-[18px]" />
                    ) : (
                      <KeyRound aria-hidden="true" className="h-[18px] w-[18px]" />
                    )}
                    <span>{isSubmitting ? 'Verifying…' : 'Complete Sign-In'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhase('password')
                      setSecondFactorCode('')
                      setErrorMessage(null)
                    }}
                    className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  )
}
