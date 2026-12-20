'use client'

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, Copy, KeyRound, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { api, ApiClientError, type SetupStatusResponse } from '@/lib/client/api'

// Compact pure-TypeScript QR Code encoder (Byte mode, ECC Level L, Versions 1..10)
// Keeps TOTP secrets strictly inside the browser with zero third-party image requests.
interface QrVersionSpec {
  version: number
  size: number
  alignment: readonly number[]
  blocks: readonly { count: number; dataCodewords: number; ecCodewords: number }[]
  remainderBits: number
}

const QR_VERSION_SPECS: readonly QrVersionSpec[] = [
  { version: 1, size: 21, alignment: [], blocks: [{ count: 1, dataCodewords: 19, ecCodewords: 7 }], remainderBits: 0 },
  { version: 2, size: 25, alignment: [6, 18], blocks: [{ count: 1, dataCodewords: 34, ecCodewords: 10 }], remainderBits: 7 },
  { version: 3, size: 29, alignment: [6, 22], blocks: [{ count: 1, dataCodewords: 55, ecCodewords: 15 }], remainderBits: 7 },
  { version: 4, size: 33, alignment: [6, 26], blocks: [{ count: 1, dataCodewords: 80, ecCodewords: 20 }], remainderBits: 7 },
  { version: 5, size: 37, alignment: [6, 30], blocks: [{ count: 1, dataCodewords: 108, ecCodewords: 26 }], remainderBits: 7 },
  { version: 6, size: 41, alignment: [6, 34], blocks: [{ count: 2, dataCodewords: 68, ecCodewords: 18 }], remainderBits: 7 },
  { version: 7, size: 45, alignment: [6, 22, 38], blocks: [{ count: 2, dataCodewords: 78, ecCodewords: 20 }], remainderBits: 0 },
  { version: 8, size: 49, alignment: [6, 24, 42], blocks: [{ count: 2, dataCodewords: 97, ecCodewords: 24 }], remainderBits: 0 },
  { version: 9, size: 53, alignment: [6, 26, 46], blocks: [{ count: 2, dataCodewords: 116, ecCodewords: 30 }], remainderBits: 0 },
  {
    version: 10,
    size: 57,
    alignment: [6, 28, 50],
    blocks: [
      { count: 2, dataCodewords: 68, ecCodewords: 18 },
      { count: 2, dataCodewords: 69, ecCodewords: 18 },
    ],
    remainderBits: 0,
  },
]

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let value = 1
  for (let index = 0; index < 255; index += 1) {
    GF_EXP[index] = value
    GF_LOG[value] = index
    value <<= 1
    if (value & 0x100) value ^= 0x11d
  }
  for (let index = 255; index < 512; index += 1) {
    GF_EXP[index] = GF_EXP[index - 255]
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let index = 0; index < degree; index += 1) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[index]
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const generator = rsGeneratorPoly(ecCount)
  const buffer = new Uint8Array(data.length + ecCount)
  buffer.set(data, 0)
  for (let i = 0; i < data.length; i += 1) {
    const lead = buffer[i]
    if (lead === 0) continue
    for (let j = 0; j < generator.length; j += 1) {
      buffer[i + j] ^= gfMul(generator[j], lead)
    }
  }
  return buffer.slice(data.length)
}

function buildQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text)
  const spec = QR_VERSION_SPECS.find((candidate) => {
    const totalData = candidate.blocks.reduce((sum, block) => sum + block.count * block.dataCodewords, 0)
    const headerBits = candidate.version <= 9 ? 12 : 20
    return Math.ceil((headerBits + bytes.length * 8) / 8) <= totalData
  })
  if (!spec) return null

  const totalDataCodewords = spec.blocks.reduce((sum, block) => sum + block.count * block.dataCodewords, 0)
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let shift = len - 1; shift >= 0; shift -= 1) {
      bits.push((val >> shift) & 1)
    }
  }

  pushBits(0b0100, 4)
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16)
  for (const byte of bytes) pushBits(byte, 8)

  const maxDataBits = totalDataCodewords * 8
  const terminatorLen = Math.min(4, maxDataBits - bits.length)
  for (let i = 0; i < terminatorLen; i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataCodewords = new Uint8Array(totalDataCodewords)
  for (let i = 0; i < bits.length / 8; i += 1) {
    let byte = 0
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i * 8 + b]
    }
    dataCodewords[i] = byte
  }
  let padToggle = 0
  for (let i = bits.length / 8; i < totalDataCodewords; i += 1) {
    dataCodewords[i] = padToggle === 0 ? 0xec : 0x11
    padToggle ^= 1
  }

  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i += 1) {
      const slice = dataCodewords.slice(offset, offset + group.dataCodewords)
      offset += group.dataCodewords
      dataBlocks.push(slice)
      ecBlocks.push(rsComputeEc(slice, group.ecCodewords))
    }
  }

  const interleaved: number[] = []
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length))
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i])
    }
  }
  const maxEcLen = Math.max(...ecBlocks.map((b) => b.length))
  for (let i = 0; i < maxEcLen; i += 1) {
    for (const block of ecBlocks) {
      if (i < block.length) interleaved.push(block[i])
    }
  }

  const streamBits: number[] = []
  for (const codeword of interleaved) {
    for (let shift = 7; shift >= 0; shift -= 1) {
      streamBits.push((codeword >> shift) & 1)
    }
  }
  for (let i = 0; i < spec.remainderBits; i += 1) streamBits.push(0)

  const size = spec.size
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const isFunction = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  const setFunctionModule = (row: number, col: number, dark: boolean) => {
    modules[row][col] = dark
    isFunction[row][col] = true
  }

  const drawFinder = (topRow: number, leftCol: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = topRow + r
        const cc = leftCol + c
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6
        const inBorder = r === 0 || r === 6 || c === 0 || c === 6
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4
        setFunctionModule(rr, cc, inOuter && (inBorder || inCenter))
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  for (let i = 8; i < size - 8; i += 1) {
    setFunctionModule(6, i, i % 2 === 0)
    setFunctionModule(i, 6, i % 2 === 0)
  }

  for (const rCenter of spec.alignment) {
    for (const cCenter of spec.alignment) {
      const overlapsFinder =
        (rCenter <= 8 && cCenter <= 8) ||
        (rCenter <= 8 && cCenter >= size - 9) ||
        (rCenter >= size - 9 && cCenter <= 8)
      if (overlapsFinder) continue
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setFunctionModule(rCenter + dr, cCenter + dc, dark)
        }
      }
    }
  }

  setFunctionModule(size - 8, 8, true)

  // Reserve format info cells
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      isFunction[8][i] = true
      isFunction[i][8] = true
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunction[8][i] = true
    isFunction[i][8] = true
  }

  // Version info for >= 7
  if (spec.version >= 7) {
    let rem = spec.version
    for (let i = 0; i < 12; i += 1) {
      rem = (rem << 1) ^ ((rem >> 11) * 0x1f25)
    }
    const versionBits = (spec.version << 12) | rem
    for (let i = 0; i < 18; i += 1) {
      const dark = ((versionBits >> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunctionModule(a, b, dark)
      setFunctionModule(b, a, dark)
    }
  }

  // Place data bits in zig-zag columns
  let bitCursor = 0
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const col = rightCol - j
        const upward = ((rightCol + 1) & 2) === 0
        const row = upward ? size - 1 - vert : vert
        if (!isFunction[row][col] && bitCursor < streamBits.length) {
          modules[row][col] = streamBits[bitCursor] === 1
          bitCursor += 1
        }
      }
    }
  }

  const shouldInvert = (mask: number, r: number, c: number): boolean => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0
      case 1: return r % 2 === 0
      case 2: return c % 3 === 0
      case 3: return (r + c) % 3 === 0
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    }
  }

  const applyFormatInfo = (grid: boolean[][], mask: number) => {
    // EC Level L (01) + 3-bit mask
    const data = (0b01 << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i += 1) {
      rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    }
    const formatBits = ((data << 10) | rem) ^ 0x5412

    for (let i = 0; i <= 5; i += 1) grid[8][i] = ((formatBits >> i) & 1) === 1
    grid[8][7] = ((formatBits >> 6) & 1) === 1
    grid[8][8] = ((formatBits >> 7) & 1) === 1
    grid[7][8] = ((formatBits >> 8) & 1) === 1
    for (let i = 9; i < 15; i += 1) grid[14 - i][8] = ((formatBits >> i) & 1) === 1

    for (let i = 0; i < 8; i += 1) grid[size - 1 - i][8] = ((formatBits >> i) & 1) === 1
    for (let i = 8; i < 15; i += 1) grid[8][size - 15 + i] = ((formatBits >> i) & 1) === 1
  }

  let bestGrid = modules
  let bestPenalty = Number.POSITIVE_INFINITY

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = modules.map((row, r) =>
      row.map((cell, c) => (!isFunction[r][c] && shouldInvert(mask, r, c) ? !cell : cell)),
    )
    applyFormatInfo(candidate, mask)

    let penalty = 0
    for (let r = 0; r < size; r += 1) {
      let runLen = 1
      for (let c = 1; c < size; c += 1) {
        if (candidate[r][c] === candidate[r][c - 1]) {
          runLen += 1
          if (runLen === 5) penalty += 3
          else if (runLen > 5) penalty += 1
        } else {
          runLen = 1
        }
      }
    }
    for (let c = 0; c < size; c += 1) {
      let runLen = 1
      for (let r = 1; r < size; r += 1) {
        if (candidate[r][c] === candidate[r - 1][c]) {
          runLen += 1
          if (runLen === 5) penalty += 3
          else if (runLen > 5) penalty += 1
        } else {
          runLen = 1
        }
      }
    }
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const dark = candidate[r][c]
        if (candidate[r][c + 1] === dark && candidate[r + 1][c] === dark && candidate[r + 1][c + 1] === dark) {
          penalty += 3
        }
      }
    }

    if (penalty < bestPenalty) {
      bestPenalty = penalty
      bestGrid = candidate
    }
  }

  return bestGrid
}

function extractSecretFromTotpUri(uri: string): string | null {
  try {
    const parsed = new URL(uri)
    return parsed.searchParams.get('secret')
  } catch {
    return null
  }
}

export default function TwoFactorPage() {
  const router = useRouter()
  const enablePasswordId = useId()
  const verifyCodeId = useId()
  const managePasswordId = useId()

  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null)
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [enablePassword, setEnablePassword] = useState('')
  const [totpUri, setTotpUri] = useState<string | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)
  const [managePassword, setManagePassword] = useState('')

  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null)

  const fetchState = useCallback(async (signal?: AbortSignal) => {
    try {
      const status = await api.getSetupStatus(signal)
      setSetupStatus(status)

      if (!status.initialized) {
        router.replace('/setup')
        return
      }

      if (!status.authenticated) {
        router.replace('/login')
        return
      }

      const authSession = await api.getAuthSession(signal)
      setOwnerEmail(authSession?.user?.email ?? null)
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'Unable to verify two-factor security status.',
      )
    } finally {
      setLoading(false)
    }
  }, [router])

  const loadState = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    await fetchState()
  }, [fetchState])

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitialState() {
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

        const authSession = await api.getAuthSession(controller.signal)
        setOwnerEmail(authSession?.user?.email ?? null)
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Unable to verify two-factor security status.',
        )
      } finally {
        setLoading(false)
      }
    }
    void loadInitialState()
    return () => controller.abort()
  }, [router])

  const qrMatrix = useMemo(() => (totpUri ? buildQrMatrix(totpUri) : null), [totpUri])
  const extractedSecret = useMemo(() => (totpUri ? extractSecretFromTotpUri(totpUri) : null), [totpUri])

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedLabel(label)
      window.setTimeout(() => setCopiedLabel((prev) => (prev === label ? null : prev)), 2200)
    } catch {
      setErrorMessage('Clipboard access was denied. Select and copy the value manually.')
    }
  }

  const handleStartEnrollment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busyAction || !enablePassword) return
    setBusyAction('enable')
    setErrorMessage(null)
    setNoticeMessage(null)
    try {
      const result = await api.enableTwoFactor({
        password: enablePassword,
        issuer: 'Maison du Désir',
      })
      setEnablePassword('')
      if (result.totpURI) {
        setTotpUri(result.totpURI)
      }
      if (result.backupCodes && result.backupCodes.length > 0) {
        setBackupCodes(result.backupCodes)
      }
      setNoticeMessage('Authenticator URI generated. Scan the QR code and verify a 6-digit code to activate 2FA.')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to start 2FA enrollment.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleVerifyEnrollment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busyAction || !verifyCode.trim()) return
    setBusyAction('verify')
    setErrorMessage(null)
    setNoticeMessage(null)
    try {
      await api.verifyTotp({ code: verifyCode.trim(), trustDevice: false })
      setVerifyCode('')
      setTotpUri(null)
      setNoticeMessage('Two-factor authentication is now verified and active.')
      await loadState()
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Invalid authenticator code.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleRevealTotpUri = async () => {
    if (busyAction || !managePassword) {
      setErrorMessage('Enter your current owner password first.')
      return
    }
    setBusyAction('uri')
    setErrorMessage(null)
    setNoticeMessage(null)
    try {
      const result = await api.getTotpUri(managePassword)
      setTotpUri(result.totpURI)
      setNoticeMessage('Authenticator QR and secret URI revealed below.')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to retrieve TOTP URI.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleRegenerateBackupCodes = async () => {
    if (busyAction || !managePassword) {
      setErrorMessage('Enter your current owner password first.')
      return
    }
    setBusyAction('backup')
    setErrorMessage(null)
    setNoticeMessage(null)
    try {
      const result = await api.generateBackupCodes(managePassword)
      setBackupCodes(result.backupCodes)
      setNoticeMessage('New single-use recovery codes generated. Previous recovery codes are now invalid.')
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to regenerate recovery codes.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleDisableTwoFactor = async () => {
    if (busyAction || !managePassword) {
      setErrorMessage('Enter your current owner password first.')
      return
    }
    setBusyAction('disable')
    setErrorMessage(null)
    setNoticeMessage(null)
    try {
      await api.disableTwoFactor(managePassword)
      setManagePassword('')
      setTotpUri(null)
      setBackupCodes(null)
      setNoticeMessage('Two-factor authentication has been disabled.')
      await loadState()
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to disable 2FA.')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <main className="min-h-screen bg-[var(--surface-canvas)] px-[20px] py-[40px] text-[var(--ink-body)] transition-colors duration-300 md:px-[40px] md:py-[58px]">
      <div className="mx-auto max-w-[1040px]">
        <header className="flex flex-wrap items-center justify-between gap-[15px] border-b border-[var(--border-subtle)] pb-[24px]">
          <div className="flex items-center gap-[15px]">
            <Link
              href="/"
              aria-label="Maison du Désir — Salon Home"
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[90px] bg-[var(--accent-primary)] text-[var(--ink-on-accent)] transition-transform duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <span className="font-display-sansita text-[22px] leading-none">MD</span>
            </Link>
            <div>
              <p className="font-display-sansita text-[28px] leading-[1.1] tracking-[-0.56px] text-[var(--ink-heading)]">
                Maison du Désir
              </p>
              <p className="font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
                two-factor authenticator &amp; recovery ledger
              </p>
            </div>
          </div>

          <nav aria-label="Security navigation" className="flex flex-wrap items-center gap-[16px]">
            <ThemeToggle compact />
            <Link href="/" className="editorial-link type-body font-bold">
              Salon Workspace
            </Link>
            <Link href="/settings" className="editorial-link type-body">
              Settings
            </Link>
            <Link href="/setup" className="editorial-link type-body">
              Setup Status
            </Link>
          </nav>
        </header>

        <section className="mt-[48px]">
          <div className="flex flex-wrap items-end justify-between gap-[20px]">
            <div>
              <p className="font-body-nunito text-[18px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Owner Security
              </p>
              <h1 className="type-heading-lg mt-[8px] text-[var(--ink-heading)]">
                Two-Factor Authentication
              </h1>
              {ownerEmail ? (
                <p className="type-prose-letter italic mt-[8px] text-[var(--ink-muted)]">
                  Signed in as {ownerEmail}
                </p>
              ) : null}
            </div>
          </div>

          {/* Enforcement Status Banner */}
          <div className="mt-[28px] grid gap-[20px] md:grid-cols-3">
            <div className="plasmamorphic-blush-vessel rounded-[36px] p-[24px]">
              <div className="flex items-center gap-[10px]">
                {setupStatus?.twoFactorEnabled ? (
                  <ShieldCheck aria-hidden="true" className="h-[22px] w-[22px] text-[var(--ink-heading)]" />
                ) : (
                  <ShieldAlert aria-hidden="true" className="h-[22px] w-[22px] text-[var(--ink-heading)]" />
                )}
                <h2 className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">2FA Status</h2>
              </div>
              <p className="mt-[10px] font-display-sansita text-[26px] text-[var(--ink-heading)]">
                {loading ? 'Checking…' : setupStatus?.twoFactorEnabled ? 'Enabled & Verified' : 'Not Enabled'}
              </p>
            </div>

            <div className="plasmamorphic-blush-vessel rounded-[36px] p-[24px]">
              <h2 className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                Deployment Enforcement
              </h2>
              <p className="mt-[10px] font-display-sansita text-[26px] text-[var(--ink-heading)]">
                {loading
                  ? 'Checking…'
                  : setupStatus?.hostedRequire2fa
                    ? 'Required (Hosted)'
                    : 'Optional (Local)'}
              </p>
            </div>

            <div className="plasmamorphic-blush-vessel rounded-[36px] p-[24px]">
              <h2 className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                21+ Owner Gate
              </h2>
              <p className="mt-[10px] font-display-sansita text-[26px] text-[var(--ink-heading)]">
                {loading
                  ? 'Checking…'
                  : setupStatus?.ageDeclared21Plus
                    ? 'Verified 21+'
                    : 'Pending'}
              </p>
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-[24px] rounded-[24px] border border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
            >
              {errorMessage}
            </div>
          ) : null}

          {noticeMessage ? (
            <div
              role="status"
              className="mt-[24px] rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[14px] font-body-nunito text-[18px] font-semibold text-[var(--ink-heading)]"
            >
              {noticeMessage}
            </div>
          ) : null}

          {/* Enrollment Form when 2FA is not enabled */}
          {!loading && setupStatus && !setupStatus.twoFactorEnabled ? (
            <section className="mt-[32px] plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
              <h2 className="type-heading text-[var(--ink-heading)]">
                Set up TOTP Authenticator
              </h2>
              <p className="type-body mt-[10px] text-[var(--ink-body)]">
                Confirm your owner password to generate a secret key for Google Authenticator, 1Password, or any RFC 6238 TOTP app.
              </p>

              <form onSubmit={handleStartEnrollment} className="mt-[24px] flex flex-col gap-[16px] sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor={enablePasswordId}
                    className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                  >
                    Owner password
                  </label>
                  <input
                    id={enablePasswordId}
                    type="password"
                    autoComplete="current-password"
                    required
                    value={enablePassword}
                    onChange={(event) => setEnablePassword(event.target.value)}
                    placeholder="Confirm password to generate TOTP secret"
                    className="mt-[8px] w-full rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="pill-button-coral shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <KeyRound aria-hidden="true" className="h-[18px] w-[18px]" />
                  <span>{busyAction === 'enable' ? 'Generating…' : 'Generate TOTP Secret'}</span>
                </button>
              </form>

              {totpUri ? (
                <form onSubmit={handleVerifyEnrollment} className="mt-[28px] border-t border-[var(--border-subtle)] pt-[28px]">
                  <h3 className="type-heading-sm text-[var(--ink-heading)]">
                    Verify your authenticator code
                  </h3>
                  <p className="type-body mt-[8px] text-[var(--ink-muted)]">
                    After scanning the QR code below, enter the current 6-digit code to activate two-factor protection.
                  </p>

                  <div className="mt-[18px] flex flex-col gap-[16px] sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor={verifyCodeId}
                        className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                      >
                        6-digit verification code
                      </label>
                      <input
                        id={verifyCodeId}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        required
                        value={verifyCode}
                        onChange={(event) => setVerifyCode(event.target.value)}
                        placeholder="123456"
                        className="mt-[8px] w-full rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-mono text-[20px] tracking-[0.12em] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="pill-button-coral shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <ShieldCheck aria-hidden="true" className="h-[18px] w-[18px]" />
                      <span>{busyAction === 'verify' ? 'Verifying…' : 'Verify & Activate 2FA'}</span>
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
          ) : null}

          {/* Active 2FA Management */}
          {!loading && setupStatus?.twoFactorEnabled ? (
            <section className="mt-[32px] plasmamorphic-blush-vessel rounded-[48px] p-[28px] md:p-[48px]">
              <h2 className="type-heading text-[var(--ink-heading)]">
                Manage Authenticator &amp; Recovery Codes
              </h2>
              <p className="type-body mt-[10px] text-[var(--ink-body)]">
                Enter your owner password to reveal your authenticator QR URI, regenerate single-use recovery codes, or disable 2FA.
              </p>

              <div className="mt-[22px]">
                <label
                  htmlFor={managePasswordId}
                  className="block font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]"
                >
                  Confirm owner password
                </label>
                <input
                  id={managePasswordId}
                  type="password"
                  autoComplete="current-password"
                  value={managePassword}
                  onChange={(event) => setManagePassword(event.target.value)}
                  placeholder="Enter password to unlock 2FA actions"
                  className="mt-[8px] w-full max-w-[460px] rounded-[24px] border border-[var(--border-accent)] bg-[var(--surface-input)] px-[20px] py-[12px] font-body-nunito text-[18px] text-[var(--ink-body)] placeholder:text-[var(--ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </div>

              <div className="mt-[22px] flex flex-wrap items-center gap-[12px]">
                <button
                  type="button"
                  onClick={() => void handleRevealTotpUri()}
                  disabled={busyAction !== null}
                  className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <KeyRound aria-hidden="true" className="h-[18px] w-[18px]" />
                  <span>{busyAction === 'uri' ? 'Loading…' : 'Show Authenticator QR / URI'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRegenerateBackupCodes()}
                  disabled={busyAction !== null}
                  className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw aria-hidden="true" className="h-[18px] w-[18px]" />
                  <span>{busyAction === 'backup' ? 'Regenerating…' : 'Regenerate Recovery Codes'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDisableTwoFactor()}
                  disabled={busyAction !== null}
                  className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldOff aria-hidden="true" className="h-[18px] w-[18px]" />
                  <span>{busyAction === 'disable' ? 'Disabling…' : 'Disable 2FA'}</span>
                </button>
              </div>

              {setupStatus.hostedRequire2fa ? (
                <p className="mt-[16px] font-prose-clarkson italic text-[18px] text-[var(--ink-muted)]">
                  Note: Hosted enforcement is active. Disabling 2FA will immediately lock protected salon endpoints until 2FA is re-enabled.
                </p>
              ) : null}
            </section>
          ) : null}

          {/* QR Code & Secret URI Display (keeps light QR modules + white quiet zone for scanner reliability) */}
          {totpUri ? (
            <section className="mt-[28px] rounded-[48px] border border-[var(--border-accent)] bg-[var(--surface-input)] p-[28px] md:p-[40px]">
              <h2 className="type-heading-sm text-[var(--ink-heading)]">
                Authenticator QR &amp; Secret Key
              </h2>
              <div className="mt-[20px] flex flex-col items-start gap-[28px] md:flex-row md:items-center">
                {qrMatrix ? (
                  <div className="shrink-0 rounded-[28px] border border-[var(--border-accent)] bg-[#ffffff] p-[16px]">
                    <svg
                      role="img"
                      aria-label="TOTP Authenticator QR Code"
                      width={210}
                      height={210}
                      viewBox={`0 0 ${qrMatrix.length + 8} ${qrMatrix.length + 8}`}
                    >
                      <rect width="100%" height="100%" fill="#ffffff" />
                      {qrMatrix.map((row, r) =>
                        row.map((dark, c) =>
                          dark ? (
                            <rect
                              key={`${r}-${c}`}
                              x={c + 4}
                              y={r + 4}
                              width={1}
                              height={1}
                              fill="#0e1736"
                            />
                          ) : null,
                        ),
                      )}
                    </svg>
                  </div>
                ) : null}

                <div className="min-w-0 flex-1 space-y-[16px]">
                  {extractedSecret ? (
                    <div>
                      <p className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                        Manual setup secret
                      </p>
                      <div className="mt-[6px] flex flex-wrap items-center gap-[10px]">
                        <code className="rounded-[16px] border border-[var(--border-accent)] bg-[var(--surface-canvas)] px-[14px] py-[8px] font-mono text-[18px] text-[var(--ink-body)] break-all">
                          {extractedSecret}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyValue('secret', extractedSecret)}
                          className="pill-button-outline px-[18px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        >
                          {copiedLabel === 'secret' ? (
                            <Check aria-hidden="true" className="h-[16px] w-[16px]" />
                          ) : (
                            <Copy aria-hidden="true" className="h-[16px] w-[16px]" />
                          )}
                          <span>{copiedLabel === 'secret' ? 'Copied' : 'Copy secret'}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <p className="font-body-nunito text-[18px] font-bold text-[var(--ink-heading)]">
                      otpauth URI
                    </p>
                    <div className="mt-[6px] flex flex-wrap items-center gap-[10px]">
                      <code className="block max-w-full break-all rounded-[16px] border border-[var(--border-accent)] bg-[var(--surface-canvas)] px-[14px] py-[8px] font-mono text-[15px] text-[var(--ink-body)]">
                        {totpUri}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyValue('uri', totpUri)}
                        className="pill-button-outline px-[18px] py-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                      >
                        {copiedLabel === 'uri' ? (
                          <Check aria-hidden="true" className="h-[16px] w-[16px]" />
                        ) : (
                          <Copy aria-hidden="true" className="h-[16px] w-[16px]" />
                        )}
                        <span>{copiedLabel === 'uri' ? 'Copied' : 'Copy URI'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* Recovery Backup Codes */}
          {backupCodes && backupCodes.length > 0 ? (
            <section className="mt-[28px] rounded-[48px] border border-[var(--plate-border)] bg-[var(--plate-bg)] p-[28px] text-[var(--plate-text)] md:p-[40px]">
              <div className="flex flex-wrap items-center justify-between gap-[14px]">
                <div>
                  <h2 className="type-heading-sm text-[var(--plate-text)]">
                    Single-Use Recovery Codes
                  </h2>
                  <p className="type-body mt-[6px] text-[var(--plate-muted)]">
                    Store these codes offline. Each recovery code can only be used once if you lose access to your authenticator.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void copyValue('codes', backupCodes.join('\n'))}
                  className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--plate-focus)]"
                >
                  {copiedLabel === 'codes' ? (
                    <Check aria-hidden="true" className="h-[17px] w-[17px]" />
                  ) : (
                    <Copy aria-hidden="true" className="h-[17px] w-[17px]" />
                  )}
                  <span>{copiedLabel === 'codes' ? 'Copied all codes' : 'Copy all codes'}</span>
                </button>
              </div>

              <ul className="mt-[22px] grid grid-cols-2 gap-[12px] sm:grid-cols-3 md:grid-cols-5">
                {backupCodes.map((code) => (
                  <li
                    key={code}
                    className="rounded-[20px] border border-[var(--plate-border)] bg-[var(--plate-bg-elevated)] px-[14px] py-[10px] text-center font-mono text-[17px] tracking-[0.06em] text-[var(--plate-text)]"
                  >
                    {code}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </section>
      </div>
    </main>
  )
}
