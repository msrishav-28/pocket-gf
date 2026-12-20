import { createHmac } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools } from '../../lib/data/pool.ts'
import { clearAuthCache } from '../../lib/auth/auth.ts'
import { assertAdultBirthDateOrAge } from '../../lib/auth/age-gate.ts'
import { requireOwnerSession } from '../../lib/auth/session.ts'
import { toErrorResponse } from '../../lib/http/errors.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { GET as authGet, POST as authPost } from '../../app/api/auth/[...all]/route.ts'
import { GET as setupStatusGet } from '../../app/api/setup/status/route.ts'
import { GET as healthGet } from '../../app/api/health/route.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'

function decodeBase32(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const cleaned = input.replace(/=+$/, '').toUpperCase()
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function generateTotp(totpUri: string, timestampMs = Date.now()): string {
  const parsed = new URL(totpUri)
  const secret = parsed.searchParams.get('secret')
  if (!secret) throw new Error('Missing secret in totpURI')
  const key = decodeBase32(secret)
  const counter = Math.floor(timestampMs / 1000 / 30)
  const counterBuf = Buffer.alloc(8)
  counterBuf.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac('sha1', key).update(counterBuf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    (((hmac[offset] & 0x7f) << 24)
      | ((hmac[offset + 1] & 0xff) << 16)
      | ((hmac[offset + 2] & 0xff) << 8)
      | (hmac[offset + 3] & 0xff))
    % 1_000_000
  return code.toString().padStart(6, '0')
}

function applySetCookies(jar: Map<string, string>, response: Response): void {
  const setCookies = response.headers.getSetCookie?.() ?? []
  for (const header of setCookies) {
    const firstPart = header.split(';')[0] ?? ''
    const eqIndex = firstPart.indexOf('=')
    if (eqIndex <= 0) continue
    const name = firstPart.slice(0, eqIndex).trim()
    const value = firstPart.slice(eqIndex + 1).trim()
    if (value === '' || header.toLowerCase().includes('max-age=0')) {
      jar.delete(name)
    } else {
      jar.set(name, value)
    }
  }
}

function formatCookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
}

describe('P1-004 private single-owner authentication, 2FA, and 21+ gate', () => {
  let fixture: PostgresFixture
  const prevEnv: Record<string, string | undefined> = {}
  const appUrl = 'http://127.0.0.1:3000'
  const authSecret = 'synthetic-auth-p1-004-secret-at-least-32-chars'
  const ownerEmail = 'owner@synthetic-lheure.local'
  const ownerPassword = 'Velvet-Corail-Passphrase-21!'

  beforeAll(async () => {
    fixture = await createPostgresFixture()
    const applied = await runMigrations(fixture.url)
    expect(applied.length).toBeGreaterThanOrEqual(3)

    for (const key of ['APP_URL', 'DATABASE_URL', 'DATABASE_DIRECT_URL', 'BETTER_AUTH_SECRET', 'HOSTED_REQUIRE_2FA']) {
      prevEnv[key] = process.env[key]
    }
    process.env.APP_URL = appUrl
    process.env.DATABASE_URL = fixture.url
    process.env.DATABASE_DIRECT_URL = fixture.url
    process.env.BETTER_AUTH_SECRET = authSecret
    delete process.env.HOSTED_REQUIRE_2FA
  }, 120_000)

  afterAll(async () => {
    clearAuthCache()
    await closeServerPools()
    for (const [key, value] of Object.entries(prevEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await fixture?.close()
  }, 60_000)

  async function callAuth(
    path: string,
    options: { method?: 'GET' | 'POST'; body?: unknown; jar?: Map<string, string> } = {},
  ): Promise<Response> {
    const method = options.method ?? 'POST'
    const headers = new Headers({ Origin: appUrl })
    if (options.jar && options.jar.size > 0) {
      headers.set('Cookie', formatCookieHeader(options.jar))
    }
    let body: string | undefined
    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(options.body)
    }
    const req = new Request(`${appUrl}${path}`, { method, headers, body })
    const res = method === 'GET' ? await authGet(req) : await authPost(req)
    if (options.jar) applySetCookies(options.jar, res)
    return res
  }

  it('rejects public sign-up and enforces 21+ age check and single-owner initialization', async () => {
    const env = readServerEnvironment(process.env)

    // 1. Public sign-up blocked
    const signupRes = await callAuth('/api/auth/sign-up/email', {
      body: { email: 'intruder@example.com', password: 'Intruder-Password-123!', name: 'Intruder' },
    })
    expect(signupRes.status).toBe(403)
    const signupBody = await signupRes.json() as { error: { code: string } }
    expect(signupBody.error.code).toBe('FORBIDDEN')

    // 2. Age gate boundary checks (<21 rejected, 21 accepted)
    const now = new Date('2026-12-15T12:00:00Z')
    expect(() => assertAdultBirthDateOrAge({ birthDate: '2005-12-16' }, now)).toThrowError(/21/)
    expect(assertAdultBirthDateOrAge({ birthDate: '2005-12-15' }, now).age).toBe(21)

    await expect(
      initializeOwner(env, {
        email: ownerEmail,
        password: ownerPassword,
        birthDate: '2008-01-01',
      }),
    ).rejects.toMatchObject({ code: 'AGE_VERIFICATION_REQUIRED' })

    // 3. Valid 21+ initialization succeeds and seeds 8 characters
    const initialized = await initializeOwner(env, {
      email: ownerEmail,
      password: ownerPassword,
      name: 'Atelier Owner',
      birthDate: '1995-05-14',
    })
    expect(initialized.owner.ageDeclared21Plus).toBe(true)
    expect(initialized.characters).toHaveLength(8)

    // 4. Second owner refused
    await expect(
      initializeOwner(env, {
        email: 'second@synthetic-lheure.local',
        password: 'Another-Long-Password-21!',
        birthDate: '1990-01-01',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('enforces hosted 2FA, fails closed on pending 2FA cookies, verifies TOTP & backup codes, and revokes sessions', async () => {
    const jar = new Map<string, string>()

    // Unauthenticated request fails closed with 401
    await expect(
      requireOwnerSession(new Request(`${appUrl}/api/test`)),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })

    // Sign in before 2FA is enabled
    const signIn1 = await callAuth('/api/auth/sign-in/email', {
      body: { email: ownerEmail, password: ownerPassword },
      jar,
    })
    expect(signIn1.status).toBe(200)

    // Local mode allows access when 2FA is not yet enabled
    const localSession = await requireOwnerSession(
      new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(jar) } }),
    )
    expect(localSession.email).toBe(ownerEmail)
    expect(localSession.twoFactorEnabled).toBe(false)
    expect(localSession.twoFactorVerified).toBe(false)
    expect(localSession.ageDeclared21Plus).toBe(true)

    // Hosted mode rejects access without completed 2FA
    process.env.HOSTED_REQUIRE_2FA = 'true'
    try {
      await requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(jar) } }),
      )
      expect.fail('Expected hosted mode without 2FA to reject')
    } catch (error) {
      const res = toErrorResponse(error)
      expect(res.status).toBe(403)
      const body = await res.json() as { error: { code: string } }
      expect(body.error.code).toBe('TWO_FACTOR_REQUIRED')
    }

    // Mint a second pre-2FA session before enrollment so we can prove enabling 2FA
    // revokes / blocks older unverified sessions instead of trusting the account flag.
    const preTwoFactorJar = new Map<string, string>()
    const preTwoFactorSignIn = await callAuth('/api/auth/sign-in/email', {
      body: { email: ownerEmail, password: ownerPassword },
      jar: preTwoFactorJar,
    })
    expect(preTwoFactorSignIn.status).toBe(200)

    // Enable TOTP 2FA and verify initial TOTP code
    const enableRes = await callAuth('/api/auth/two-factor/enable', {
      body: { password: ownerPassword },
      jar,
    })
    expect(enableRes.status).toBe(200)
    const enableData = await enableRes.json() as { totpURI: string; backupCodes: string[] }
    expect(enableData.totpURI).toContain('otpauth://totp/')
    expect(enableData.backupCodes.length).toBeGreaterThanOrEqual(5)

    const initialTotp = generateTotp(enableData.totpURI)
    const verifyInitialRes = await callAuth('/api/auth/two-factor/verify-totp', {
      body: { code: initialTotp, trustDevice: false },
      jar,
    })
    expect(verifyInitialRes.status).toBe(200)

    // Pre-2FA session must fail closed (never treated as 2FA-verified).
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(preTwoFactorJar) } }),
      ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })

    // Even if an unverified session row existed after 2FA is enabled, fail closed with TWO_FACTOR_REQUIRED
    // in both local and hosted modes.
    await fixture.pool.query(
      `UPDATE session SET "twoFactorVerified" = FALSE WHERE "userId" = (SELECT auth_user_id FROM owners LIMIT 1)`,
    )
    process.env.HOSTED_REQUIRE_2FA = 'false'
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(jar) } }),
      ),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_REQUIRED' })
    process.env.HOSTED_REQUIRE_2FA = 'true'
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(jar) } }),
      ),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_REQUIRED' })
    await fixture.pool.query(
      `UPDATE session SET "twoFactorVerified" = TRUE WHERE "userId" = (SELECT auth_user_id FROM owners LIMIT 1)`,
    )

    // Fresh sign-in now triggers a pending 2FA challenge (no session granted yet)
    const pendingJar = new Map<string, string>()
    const signIn2 = await callAuth('/api/auth/sign-in/email', {
      body: { email: ownerEmail, password: ownerPassword },
      jar: pendingJar,
    })
    expect(signIn2.status).toBe(200)
    const signIn2Json = await signIn2.json() as { twoFactorRedirect?: boolean }
    expect(signIn2Json.twoFactorRedirect).toBe(true)

    // Protected route access with ONLY the pending 2FA cookie fails closed
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(pendingJar) } }),
      ),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_REQUIRED' })

    const statusPendingRes = await setupStatusGet(
      new Request(`${appUrl}/api/setup/status`, { headers: { Cookie: formatCookieHeader(pendingJar) } }),
    )
    expect(statusPendingRes.status).toBe(200)
    const statusPending = await statusPendingRes.json() as Record<string, boolean>
    expect(statusPending).toMatchObject({
      initialized: true,
      hostedRequire2fa: true,
      twoFactorEnabled: true,
      ageDeclared21Plus: true,
      authenticated: false,
      twoFactorPending: true,
    })

    // Complete 2FA challenge with TOTP -> hosted session succeeds
    const challengeTotp = generateTotp(enableData.totpURI)
    const verifyChallenge = await callAuth('/api/auth/two-factor/verify-totp', {
      body: { code: challengeTotp, trustDevice: false },
      jar: pendingJar,
    })
    expect(verifyChallenge.status).toBe(200)

    const hostedSession = await requireOwnerSession(
      new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(pendingJar) } }),
    )
    expect(hostedSession.twoFactorEnabled).toBe(true)
    expect(hostedSession.twoFactorVerified).toBe(true)

    // Sign in again and complete 2FA with a single-use recovery backup code
    const recoveryJar = new Map<string, string>()
    await callAuth('/api/auth/sign-in/email', {
      body: { email: ownerEmail, password: ownerPassword },
      jar: recoveryJar,
    })
    const backupCode = enableData.backupCodes[0]
    const backupRes = await callAuth('/api/auth/two-factor/verify-backup-code', {
      body: { code: backupCode, trustDevice: false },
      jar: recoveryJar,
    })
    expect(backupRes.status).toBe(200)
    const recoveredSession = await requireOwnerSession(
      new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(recoveryJar) } }),
    )
    expect(recoveredSession.twoFactorVerified).toBe(true)

    // Reusing the spent backup code fails explicitly (4xx, never 5xx) and session remains 2FA-unverified
    const reuseJar = new Map<string, string>()
    const reuseSignIn = await callAuth('/api/auth/sign-in/email', {
      body: { email: ownerEmail, password: ownerPassword },
      jar: reuseJar,
    })
    expect(reuseSignIn.status).toBe(200)
    const reuseRes = await callAuth('/api/auth/two-factor/verify-backup-code', {
      body: { code: backupCode, trustDevice: false },
      jar: reuseJar,
    })
    expect(reuseRes.status).toBeGreaterThanOrEqual(400)
    expect(reuseRes.status).toBeLessThan(500)
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(reuseJar) } }),
      ),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_REQUIRED' })

    // Server-side age_declared_21_plus flag revocation fails closed even with a valid session
    await fixture.pool.query(`UPDATE owners SET age_declared_21_plus = FALSE WHERE id = $1`, [hostedSession.ownerId])
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(pendingJar) } }),
      ),
    ).rejects.toMatchObject({ code: 'AGE_VERIFICATION_REQUIRED' })
    await fixture.pool.query(`UPDATE owners SET age_declared_21_plus = TRUE WHERE id = $1`, [hostedSession.ownerId])

    // Session revocation invalidates old session cookies across all sessions even if replayed
    const oldCookieHeader = formatCookieHeader(recoveryJar)
    const revokeRes = await callAuth('/api/auth/revoke-sessions', {
      body: {},
      jar: recoveryJar,
    })
    expect(revokeRes.status).toBe(200)
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: oldCookieHeader } }),
      ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
    await expect(
      requireOwnerSession(
        new Request(`${appUrl}/api/test`, { headers: { Cookie: formatCookieHeader(pendingJar) } }),
      ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })

    // Health and setup status never leak secrets or email
    const healthRes = await healthGet()
    expect(healthRes.status).toBe(200)
    const healthText = await healthRes.text()
    expect(healthText).not.toContain(authSecret)
    expect(healthText).not.toContain(fixture.url)
    expect(healthText).not.toContain(ownerEmail)
    expect(JSON.parse(healthText)).toMatchObject({
      ok: true,
      status: 'ready',
      checks: { config: 'valid', db: 'ready' },
    })

    const statusText = await (
      await setupStatusGet(new Request(`${appUrl}/api/setup/status`))
    ).text()
    expect(statusText).not.toContain(ownerEmail)
    expect(statusText).not.toContain(authSecret)
  })
})
