import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import nextEnv from '@next/env'
import { hashPassword } from 'better-auth/crypto'
import { z } from 'zod'
import { assertAdultBirthDateOrAge } from '../lib/auth/age-gate.ts'
import { ConfigurationError, readServerEnvironment, type ServerEnvironment } from '../lib/config/environment.ts'
import { createPool } from '../lib/data/pool.ts'
import { OwnerRepo } from '../lib/data/repositories/owner-repo.ts'
import { ensureOwnerAndSeedCharacters } from '../lib/data/seed.ts'
import { withTransaction } from '../lib/data/transaction.ts'
import { ConflictError, DomainError, parseInput, type CharacterRecord, type OwnerRecord } from '../lib/domain/contracts.ts'

const OwnerInitInputSchema = z.strictObject({
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
  name: z.string().trim().min(1).max(200).default('Owner'),
  birthDate: z.string().trim().optional(),
  age: z.number().int().optional(),
  twoFactorEnforced: z.boolean().optional(),
})

export interface InitializeOwnerInput {
  email: string
  password: string
  name?: string
  birthDate?: string
  age?: number
  twoFactorEnforced?: boolean
}

export interface InitializeOwnerResult {
  owner: OwnerRecord
  characters: CharacterRecord[]
  newlySeededCount: number
}

export async function initializeOwner(
  env: ServerEnvironment,
  input: InitializeOwnerInput,
): Promise<InitializeOwnerResult> {
  const parsed = parseInput(OwnerInitInputSchema, input)
  assertAdultBirthDateOrAge({ birthDate: parsed.birthDate, age: parsed.age })

  const twoFactorEnforced = parsed.twoFactorEnforced
    ?? (env.appUrl.startsWith('https://') || process.env.HOSTED_REQUIRE_2FA === 'true')

  const pool = createPool(env.databaseUrl, { max: 4 })
  try {
    const passwordHash = await hashPassword(parsed.password)
    return await withTransaction(pool, async (client) => {
      const existingOwner = await OwnerRepo.getOwner(client)
      if (existingOwner) {
        throw new ConflictError('An owner is already initialized for this installation.', ['email'])
      }

      const authUserId = randomUUID()
      const accountRowId = randomUUID()

      await client.query(
        `INSERT INTO "user" (
           id, name, email, "emailVerified", "createdAt", "updatedAt", "twoFactorEnabled"
         )
         VALUES ($1, $2, $3, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, FALSE)`,
        [authUserId, parsed.name, parsed.email],
      )

      await client.query(
        `INSERT INTO account (
           id, "userId", "accountId", "providerId", password, "createdAt", "updatedAt"
         )
         VALUES ($1, $2, $2, 'credential', $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [accountRowId, authUserId, passwordHash],
      )

      return ensureOwnerAndSeedCharacters(client, authUserId, {
        ageDeclared21Plus: true,
        twoFactorEnforced,
        defaultOllamaBaseUrl: env.ollamaBaseUrl,
      })
    })
  } finally {
    await pool.end().catch(() => {})
  }
}

function parseCliFlag(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  if (index === -1) return undefined
  const value = process.argv[index + 1]
  if (!value || value.startsWith('--')) {
    throw new DomainError('INVALID_INPUT', `Flag ${flag} requires a value.`)
  }
  return value
}

async function runCli(): Promise<void> {
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')
  const env = readServerEnvironment(process.env)
  const ageInput = parseCliFlag('--age') ?? process.env.OWNER_AGE
  let rawAge: number | undefined
  if (ageInput !== undefined && ageInput.trim().length > 0) {
    const trimmedAge = ageInput.trim()
    if (!/^\d{1,3}$/.test(trimmedAge)) {
      throw new DomainError('INVALID_INPUT', 'Age must be a whole integer.', ['age'])
    }
    rawAge = Number.parseInt(trimmedAge, 10)
  }
  const result = await initializeOwner(env, {
    email: parseCliFlag('--email') ?? process.env.OWNER_EMAIL ?? '',
    password: process.env.OWNER_PASSWORD ?? '',
    name: parseCliFlag('--name') ?? (process.env.OWNER_NAME || 'Owner'),
    birthDate: parseCliFlag('--birth-date') ?? process.env.OWNER_BIRTH_DATE,
    age: rawAge,
  })
  console.log(`Initialized single owner (id=${result.owner.id}) and seeded ${result.newlySeededCount} character(s).`)
}

const isDirectExecution = process.argv[1]
  ? import.meta.url === pathToFileURL(resolve(process.argv[1])).href
  : false

if (isDirectExecution) {
  runCli().catch((error: unknown) => {
    if (error instanceof ConfigurationError || error instanceof DomainError) {
      console.error(error.message)
    } else {
      console.error('Owner initialization failed. Verify database connectivity, migrations, and OWNER_* inputs; no credentials were logged.')
    }
    process.exitCode = 1
  })
}
