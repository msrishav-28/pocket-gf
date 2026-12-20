import { betterAuth, type BetterAuthPlugin } from 'better-auth'
import { createAuthMiddleware, isAPIError } from 'better-auth/api'
import { twoFactor } from 'better-auth/plugins/two-factor'
import type { Pool } from 'pg'
import { readServerEnvironment, type ServerEnvironment } from '../config/environment.ts'
import { getServerPool } from '../data/pool.ts'

export const APP_AUTH_NAME = 'Maison du Désir'

const TWO_FACTOR_VERIFY_PATHS = new Set([
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
])

function ownerTwoFactorAssurancePlugin(pool: Pool): BetterAuthPlugin {
  return {
    id: 'owner-two-factor-assurance',
    hooks: {
      after: [
        {
          matcher(context) {
            const path = context.path ?? ''
            return (
              TWO_FACTOR_VERIFY_PATHS.has(path) ||
              path === '/two-factor/enable' ||
              path === '/two-factor/disable' ||
              path === '/sign-in/email'
            )
          },
          handler: createAuthMiddleware(async (ctx) => {
            if (isAPIError(ctx.context.returned) || ctx.context.returned instanceof Error) {
              return
            }

            const path = ctx.path ?? ''

            if (path === '/two-factor/disable') {
              const newSessionId = ctx.context.newSession?.session?.id
              if (newSessionId) {
                await pool.query(
                  `UPDATE session SET "twoFactorVerified" = FALSE WHERE id = $1`,
                  [newSessionId],
                )
              }
              return
            }

            if (TWO_FACTOR_VERIFY_PATHS.has(path)) {
              const active = ctx.context.newSession ?? ctx.context.session
              if (active?.session?.id && active?.user?.id) {
                await pool.query(
                  `UPDATE session SET "twoFactorVerified" = TRUE WHERE id = $1 AND "userId" = $2`,
                  [active.session.id, active.user.id],
                )
                // Revoke any pre-existing sessions that never completed 2FA once verified.
                await pool.query(
                  `DELETE FROM session WHERE "userId" = $1 AND id <> $2 AND "twoFactorVerified" = FALSE`,
                  [active.user.id, active.session.id],
                )
              }
              return
            }

            const next = ctx.context.newSession
            if (
              (path === '/sign-in/email' || path === '/two-factor/enable') &&
              next?.session?.id &&
              next?.user?.id &&
              Boolean((next.user as { twoFactorEnabled?: boolean | null }).twoFactorEnabled)
            ) {
              await pool.query(
                `UPDATE session SET "twoFactorVerified" = TRUE WHERE id = $1 AND "userId" = $2`,
                [next.session.id, next.user.id],
              )
              if (path === '/two-factor/enable') {
                await pool.query(
                  `DELETE FROM session WHERE "userId" = $1 AND id <> $2 AND "twoFactorVerified" = FALSE`,
                  [next.user.id, next.session.id],
                )
              }
            }
          }),
        },
      ],
    },
  }
}

function buildAuthInstance(env: ServerEnvironment) {
  const pool = getServerPool(env.databaseUrl)
  const isHttps = env.appUrl.startsWith('https://')

  return betterAuth({
    appName: APP_AUTH_NAME,
    baseURL: env.appUrl,
    basePath: '/api/auth',
    secret: env.authSecret,
    database: pool,
    trustedOrigins: [env.appUrl],
    session: {
      additionalFields: {
        twoFactorVerified: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    advanced: {
      useSecureCookies: isHttps,
    },
    plugins: [
      twoFactor({
        issuer: APP_AUTH_NAME,
        skipVerificationOnEnable: false,
      }),
      ownerTwoFactorAssurancePlugin(pool),
    ],
  })
}

export type AppAuth = ReturnType<typeof buildAuthInstance>

const globalForAuth = globalThis as { __maisonDuDesirAuth?: Map<string, AppAuth> }

export function getAuth(envInput: ServerEnvironment = readServerEnvironment(process.env)): AppAuth {
  if (!globalForAuth.__maisonDuDesirAuth) {
    globalForAuth.__maisonDuDesirAuth = new Map()
  }
  const cacheKey = `${envInput.databaseUrl}|${envInput.appUrl}|${envInput.authSecret}`
  const existing = globalForAuth.__maisonDuDesirAuth.get(cacheKey)
  if (existing) return existing
  const instance = buildAuthInstance(envInput)
  globalForAuth.__maisonDuDesirAuth.set(cacheKey, instance)
  return instance
}

export function clearAuthCache(): void {
  globalForAuth.__maisonDuDesirAuth?.clear()
}
