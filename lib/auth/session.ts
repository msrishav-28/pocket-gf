import { readServerEnvironment, type ServerEnvironment } from '../config/environment.ts'
import { getServerPool } from '../data/pool.ts'
import { OwnerRepo } from '../data/repositories/owner-repo.ts'
import { DomainError } from '../domain/contracts.ts'
import { getAuth } from './auth.ts'

export interface OwnerSession {
  ownerId: string
  authUserId: string
  email: string
  twoFactorEnabled: boolean
  twoFactorVerified: boolean
  ageDeclared21Plus: boolean
}

function hasPendingTwoFactorCookie(request: Request): boolean {
  const cookieHeader = request.headers.get('cookie') ?? ''
  return /(?:^|;\s*)(?:__Secure-)?better-auth\.two_factor=/.test(cookieHeader)
}

export function isHostedSecurityMode(env: ServerEnvironment): boolean {
  if (env.appUrl.startsWith('https://')) return true
  if ('hostedRequire2fa' in env && Boolean((env as { hostedRequire2fa?: unknown }).hostedRequire2fa)) {
    return true
  }
  return process.env.HOSTED_REQUIRE_2FA === 'true'
}

export async function requireOwnerSession(
  request: Request,
  envInput?: ServerEnvironment,
): Promise<OwnerSession> {
  const env = envInput ?? readServerEnvironment(process.env)
  const auth = getAuth(env)
  const sessionResult = await auth.api.getSession({
    headers: request.headers,
  })

  if (!sessionResult || !sessionResult.user || !sessionResult.session) {
    if (hasPendingTwoFactorCookie(request)) {
      throw new DomainError(
        'TWO_FACTOR_REQUIRED',
        'Two-factor authentication challenge must be completed before accessing this resource.',
      )
    }
    throw new DomainError('AUTH_REQUIRED', 'Authentication is required.')
  }

  const pool = getServerPool(env.databaseUrl)
  const owner = await OwnerRepo.getOwnerByAuthUserId(pool, sessionResult.user.id)
  if (!owner) {
    throw new DomainError('AUTH_REQUIRED', 'Owner installation profile has not been initialized.')
  }

  if (owner.ageDeclared21Plus !== true) {
    throw new DomainError(
      'AGE_VERIFICATION_REQUIRED',
      'Owner 21+ age verification is required.',
      ['ageDeclared21Plus'],
    )
  }

  const twoFactorEnabled = Boolean((sessionResult.user as { twoFactorEnabled?: boolean | null }).twoFactorEnabled)
  const sessionId = (sessionResult.session as { id?: string }).id
  let twoFactorVerified = false
  if (sessionId) {
    const verificationRes = await pool.query<{ two_factor_verified: boolean }>(
      `SELECT "twoFactorVerified" AS two_factor_verified
       FROM session
       WHERE id = $1 AND "userId" = $2
       LIMIT 1`,
      [sessionId, sessionResult.user.id],
    )
    twoFactorVerified = Boolean(verificationRes.rows[0]?.two_factor_verified)
  }

  // Enforce per-session 2FA assurance whenever 2FA is enabled on the account,
  // preventing pre-2FA sessions from bypassing verification in local or hosted mode.
  if (twoFactorEnabled && !twoFactorVerified) {
    throw new DomainError(
      'TWO_FACTOR_REQUIRED',
      'Two-factor authentication verification is required for this session.',
    )
  }

  if (isHostedSecurityMode(env) && (!twoFactorEnabled || !twoFactorVerified)) {
    throw new DomainError(
      'TWO_FACTOR_REQUIRED',
      'Hosted access requires completed two-factor authentication.',
    )
  }

  return {
    ownerId: owner.id,
    authUserId: owner.authUserId,
    email: sessionResult.user.email,
    twoFactorEnabled,
    twoFactorVerified,
    ageDeclared21Plus: owner.ageDeclared21Plus,
  }
}
