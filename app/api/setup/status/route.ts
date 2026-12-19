import { getAuth } from '../../../../lib/auth/auth.ts'
import { isHostedSecurityMode } from '../../../../lib/auth/session.ts'
import { readServerEnvironment } from '../../../../lib/config/environment.ts'
import { getServerPool } from '../../../../lib/data/pool.ts'
import { OwnerRepo } from '../../../../lib/data/repositories/owner-repo.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'

function hasTwoFactorChallengeCookie(request: Request): boolean {
  const cookieHeader = request.headers.get('cookie') ?? ''
  return /(?:^|;\s*)(?:__Secure-)?better-auth\.two_factor=/.test(cookieHeader)
}

export async function GET(request: Request): Promise<Response> {
  try {
    const env = readServerEnvironment(process.env)
    const pool = getServerPool(env.databaseUrl)
    const hostedRequire2fa = isHostedSecurityMode(env)
    const owner = await OwnerRepo.getOwner(pool)

    if (!owner) {
      return Response.json(
        {
          initialized: false,
          hostedRequire2fa,
          twoFactorEnabled: false,
          ageDeclared21Plus: false,
          authenticated: false,
          twoFactorPending: false,
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
        },
      )
    }

    const userRes = await pool.query<{ twoFactorEnabled: boolean }>(
      `SELECT "twoFactorEnabled" FROM "user" WHERE id = $1`,
      [owner.authUserId],
    )
    const twoFactorEnabled = Boolean(userRes.rows[0]?.twoFactorEnabled)
    const auth = getAuth(env)
    const session = await auth.api.getSession({ headers: request.headers })
    let sessionTwoFactorVerified = Boolean(
      (session?.session as { twoFactorVerified?: boolean | null } | undefined)?.twoFactorVerified,
    )
    if (session?.session && 'id' in session.session && !sessionTwoFactorVerified) {
      const sessionRes = await pool.query<{ two_factor_verified: boolean }>(
        `SELECT "twoFactorVerified" AS two_factor_verified
         FROM session
         WHERE id = $1 AND "userId" = $2
         LIMIT 1`,
        [session.session.id, owner.authUserId],
      )
      sessionTwoFactorVerified = Boolean(sessionRes.rows[0]?.two_factor_verified)
    }
    const authenticated = Boolean(
      session?.user &&
        session?.session &&
        session.user.id === owner.authUserId &&
        (!twoFactorEnabled || sessionTwoFactorVerified),
    )
    const twoFactorPending = !authenticated && hasTwoFactorChallengeCookie(request)

    return Response.json(
      {
        initialized: true,
        hostedRequire2fa,
        twoFactorEnabled,
        ageDeclared21Plus: owner.ageDeclared21Plus,
        authenticated,
        twoFactorPending,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
      },
    )
  } catch (error) {
    return toErrorResponse(error)
  }
}
