'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Lock, RefreshCw, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react'
import {
  api,
  ApiClientError,
  type HealthResponse,
  type SetupStatusResponse,
} from '@/lib/client/api'

export default function SetupPage() {
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fetchStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const [statusData, healthData] = await Promise.all([
        api.getSetupStatus(signal),
        api.getHealth(signal),
      ])
      setSetupStatus(statusData)
      setHealth(healthData)
      setErrorMessage(null)
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      const message =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to check installation setup status.'
      setErrorMessage(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setErrorMessage(null)
    void fetchStatus()
  }, [fetchStatus])

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitialStatus() {
      try {
        const [statusData, healthData] = await Promise.all([
          api.getSetupStatus(controller.signal),
          api.getHealth(controller.signal),
        ])
        setSetupStatus(statusData)
        setHealth(healthData)
        setErrorMessage(null)
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Unable to check installation setup status.',
        )
      } finally {
        setLoading(false)
      }
    }
    void loadInitialStatus()
    return () => controller.abort()
  }, [])

  const twoFactorBlocked =
    Boolean(setupStatus?.initialized) &&
    Boolean(setupStatus?.hostedRequire2fa) &&
    !setupStatus?.twoFactorEnabled

  return (
    <main className="min-h-screen bg-[#fce1e3] px-[20px] py-[40px] text-[#db404f] md:px-[40px] md:py-[58px]">
      <div className="mx-auto max-w-[1040px]">
        {/* Editorial Chapter Header */}
        <header className="flex flex-wrap items-center justify-between gap-[15px] border-b border-[#db404f]/20 pb-[24px]">
          <div className="flex items-center gap-[15px]">
            <Link
              href="/"
              aria-label="L'Heure Corail — Salon Home"
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff] transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
            >
              <span className="font-display-sansita text-[22px] leading-none">LC</span>
            </Link>
            <div>
              <p className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[#db404f]">
                L&apos;Heure Corail
              </p>
              <p className="font-prose-clarkson italic text-[18px] text-[#db404f]/85">
                installation &amp; single-owner readiness
              </p>
            </div>
          </div>

          <nav aria-label="Setup navigation" className="flex flex-wrap items-center gap-[20px]">
            <Link href="/login" className="editorial-link type-body font-bold">
              Owner Sign-In
            </Link>
            {setupStatus?.authenticated ? (
              <>
                <Link href="/2fa" className="editorial-link type-body">
                  2FA Security
                </Link>
                <Link href="/settings" className="editorial-link type-body">
                  Settings
                </Link>
                <Link href="/" className="editorial-link type-body">
                  Enter Salon
                </Link>
              </>
            ) : null}
          </nav>
        </header>

        <section className="mt-[48px]">
          <div className="flex flex-wrap items-end justify-between gap-[20px]">
            <div className="max-w-[700px]">
              <p className="font-body-nunito text-[18px] font-bold uppercase tracking-[0.08em] text-[#db404f]/80">
                Installation Ledger
              </p>
              <h1 className="type-heading-lg mt-[8px] text-[#db404f]">
                Private Salon Setup Status
              </h1>
              <p className="type-body mt-[12px] text-[#db404f]/90">
                L&apos;Heure Corail is a private, single-owner salon. Public sign-ups are permanently disabled; owner onboarding happens explicitly via the server CLI.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw aria-hidden="true" className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Checking…' : 'Refresh status'}</span>
            </button>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-[28px] rounded-[28px] border border-[#db404f] bg-[#db404f]/10 p-[20px] font-body-nunito text-[18px] font-semibold text-[#db404f]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="mt-[36px] grid gap-[24px] md:grid-cols-3">
            {/* Owner Initialization Card */}
            <article className="plasmamorphic-blush-vessel rounded-[40px] p-[28px]">
              <div className="flex items-center gap-[10px]">
                {setupStatus?.initialized ? (
                  <CheckCircle2 aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                ) : (
                  <Terminal aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                )}
                <h2 className="type-heading-sm text-[#db404f]">Owner Initialization</h2>
              </div>
              <p className="mt-[14px] font-body-nunito text-[18px] font-bold text-[#db404f]">
                {loading
                  ? 'Checking owner record…'
                  : setupStatus?.initialized
                    ? 'Initialized'
                    : 'Not initialized yet'}
              </p>
              <p className="mt-[8px] font-body-nunito text-[18px] text-[#db404f]/85">
                {setupStatus?.initialized
                  ? 'The single-owner profile and eight seed muses are provisioned in PostgreSQL.'
                  : 'Run the CLI setup command on the server before signing in.'}
              </p>
            </article>

            {/* 21+ Rule Card */}
            <article className="plasmamorphic-blush-vessel rounded-[40px] p-[28px]">
              <div className="flex items-center gap-[10px]">
                <ShieldCheck aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                <h2 className="type-heading-sm text-[#db404f]">21+ Age Gate</h2>
              </div>
              <p className="mt-[14px] font-body-nunito text-[18px] font-bold text-[#db404f]">
                {loading
                  ? 'Checking verification…'
                  : setupStatus?.ageDeclared21Plus
                    ? 'Verified 21+ on file'
                    : 'Required during owner:init'}
              </p>
              <p className="mt-[8px] font-body-nunito text-[18px] text-[#db404f]/85">
                Every request fails closed unless the server-side owner record confirms 21+ adult eligibility.
              </p>
            </article>

            {/* Hosted 2FA Card */}
            <article className="plasmamorphic-blush-vessel rounded-[40px] p-[28px]">
              <div className="flex items-center gap-[10px]">
                {twoFactorBlocked ? (
                  <ShieldAlert aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                ) : (
                  <Lock aria-hidden="true" className="h-[22px] w-[22px] text-[#db404f]" />
                )}
                <h2 className="type-heading-sm text-[#db404f]">Hosted 2FA Policy</h2>
              </div>
              <p className="mt-[14px] font-body-nunito text-[18px] font-bold text-[#db404f]">
                {loading
                  ? 'Checking 2FA policy…'
                  : setupStatus?.hostedRequire2fa
                    ? setupStatus.twoFactorEnabled
                      ? 'Hosted 2FA active'
                      : 'Hosted 2FA required before access'
                    : setupStatus?.twoFactorEnabled
                      ? 'TOTP 2FA enabled (local mode)'
                      : 'Local mode (2FA optional, recommended)'}
              </p>
              <p className="mt-[8px] font-body-nunito text-[18px] text-[#db404f]/85">
                HTTPS or hosted deployments require verified TOTP two-factor authentication before salon APIs respond.
              </p>
            </article>
          </div>

          {/* CLI Instructions when uninitialized */}
          {!loading && setupStatus && !setupStatus.initialized ? (
            <section className="mt-[36px] rounded-[48px] bg-[#0e1736] p-[32px] text-[#fce1e3] md:p-[48px]">
              <h2 className="type-heading text-[#fce1e3]">
                Initialize the single owner via CLI
              </h2>
              <p className="type-body mt-[12px] text-[#fce1e3]/85">
                Run migrations and create the single owner account with your 21+ birth date or age confirmation from the project root:
              </p>
              <pre className="no-scrollbar mt-[20px] overflow-x-auto rounded-[24px] border border-[#fce1e3]/20 bg-[#0e1736]/80 p-[20px] font-mono text-[16px] leading-[1.6] text-[#fce1e3] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                <code>{`pnpm db:migrate\nOWNER_PASSWORD="replace-with-12plus-char-password" pnpm owner:init -- --email owner@example.com --birth-date 1995-05-14`}</code>
              </pre>
              <p className="mt-[16px] font-prose-clarkson italic text-[18px] text-[#fce1e3]/80">
                After initialization succeeds, refresh this page or continue to owner sign-in.
              </p>
            </section>
          ) : null}

          {/* Redacted Health Summary */}
          {health ? (
            <section className="mt-[28px] rounded-[36px] border border-[#db404f]/25 bg-[#ffffff]/55 p-[24px]">
              <div className="flex flex-wrap items-center justify-between gap-[12px]">
                <h2 className="font-body-nunito text-[18px] font-bold text-[#db404f]">
                  Server Readiness: {health.status === 'ready' ? 'Ready' : 'Degraded'}
                </h2>
                <div className="flex flex-wrap gap-[12px] font-body-nunito text-[16px] text-[#db404f]/85">
                  <span>Config: {health.checks.config}</span>
                  <span>·</span>
                  <span>DB: {health.checks.db}</span>
                  <span>·</span>
                  <span>Storage: {health.checks.storage}</span>
                  <span>·</span>
                  <span>Provider: {health.checks.provider}</span>
                </div>
              </div>
            </section>
          ) : null}

          {/* Action Links */}
          <div className="mt-[36px] flex flex-wrap items-center gap-[15px]">
            <Link
              href="/login"
              className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e1736]"
            >
              Continue to Owner Sign-In
            </Link>
            {setupStatus?.authenticated ? (
              <>
                <Link
                  href="/2fa"
                  className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
                >
                  Manage 2FA &amp; Recovery Codes
                </Link>
                <Link
                  href="/"
                  className="editorial-link type-body font-bold"
                >
                  Return to Salon
                </Link>
              </>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  )
}
