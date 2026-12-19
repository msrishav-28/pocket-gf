import { z } from 'zod'
import { ConflictError, DomainError, IdSchema, parseInput, type OwnerRecord } from '../../domain/contracts.ts'
import { getPgError, toIsoString, type DbExecutor } from '../pool.ts'

const AuthUserIdSchema = z.string().trim().min(1).max(128)
const CreateOwnerInputSchema = z.strictObject({
  authUserId: AuthUserIdSchema,
  ageDeclared21Plus: z.boolean().default(false),
  twoFactorEnforced: z.boolean().default(false),
})
const UpdateFlagsSchema = z.strictObject({
  ageDeclared21Plus: z.boolean().optional(),
  twoFactorEnforced: z.boolean().optional(),
})

interface OwnerRow {
  id: string
  auth_user_id: string
  age_declared_21_plus: boolean
  two_factor_enforced: boolean
  created_at: Date | string
}

const OWNER_COLUMNS = `id::text, auth_user_id, age_declared_21_plus, two_factor_enforced, created_at`

function mapOwnerRow(row: OwnerRow): OwnerRecord {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    ageDeclared21Plus: row.age_declared_21_plus,
    twoFactorEnforced: row.two_factor_enforced,
    createdAt: toIsoString(row.created_at),
  }
}

export const OwnerRepo = {
  async getOwner(db: DbExecutor): Promise<OwnerRecord | null> {
    const result = await db.query<OwnerRow>(`SELECT ${OWNER_COLUMNS} FROM owners LIMIT 1`)
    return result.rows[0] ? mapOwnerRow(result.rows[0]) : null
  },

  async getOwnerByAuthUserId(db: DbExecutor, authUserId: string): Promise<OwnerRecord | null> {
    const parsedAuthUserId = parseInput(AuthUserIdSchema, authUserId)
    const result = await db.query<OwnerRow>(
      `SELECT ${OWNER_COLUMNS} FROM owners WHERE auth_user_id = $1`,
      [parsedAuthUserId],
    )
    return result.rows[0] ? mapOwnerRow(result.rows[0]) : null
  },

  async createOwner(
    db: DbExecutor,
    input: { authUserId: string; ageDeclared21Plus?: boolean; twoFactorEnforced?: boolean },
  ): Promise<OwnerRecord> {
    const parsed = parseInput(CreateOwnerInputSchema, input)
    try {
      const result = await db.query<OwnerRow>(
        `INSERT INTO owners (auth_user_id, age_declared_21_plus, two_factor_enforced)
         VALUES ($1, $2, $3)
         RETURNING ${OWNER_COLUMNS}`,
        [parsed.authUserId, parsed.ageDeclared21Plus, parsed.twoFactorEnforced],
      )
      return mapOwnerRow(result.rows[0])
    } catch (error) {
      const pgErr = getPgError(error)
      if (pgErr?.code === '23505') {
        throw new ConflictError('An owner already exists for this installation.', ['authUserId'])
      }
      if (pgErr?.code === '23503') {
        throw new DomainError('NOT_FOUND', 'Referenced auth user account does not exist.', ['authUserId'])
      }
      throw error
    }
  },

  async updateOwnerSecurityFlags(
    db: DbExecutor,
    ownerId: string,
    flags: { ageDeclared21Plus?: boolean; twoFactorEnforced?: boolean },
  ): Promise<OwnerRecord> {
    const parsedOwnerId = parseInput(IdSchema, ownerId)
    const parsedFlags = parseInput(UpdateFlagsSchema, flags)
    const result = await db.query<OwnerRow>(
      `UPDATE owners
       SET age_declared_21_plus = COALESCE($2, age_declared_21_plus),
           two_factor_enforced = COALESCE($3, two_factor_enforced)
       WHERE id = $1
       RETURNING ${OWNER_COLUMNS}`,
      [
        parsedOwnerId,
        parsedFlags.ageDeclared21Plus ?? null,
        parsedFlags.twoFactorEnforced ?? null,
      ],
    )
    if (!result.rows[0]) {
      throw new DomainError('NOT_FOUND', 'Owner record not found.')
    }
    return mapOwnerRow(result.rows[0])
  },
}
