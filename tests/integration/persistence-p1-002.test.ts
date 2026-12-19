import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { createPool } from '../../lib/data/pool.ts'
import { withTransaction } from '../../lib/data/transaction.ts'
import { ensureOwnerAndSeedCharacters } from '../../lib/data/seed.ts'
import { ConflictError, DomainError } from '../../lib/domain/contracts.ts'
import { CharacterRepo } from '../../lib/data/repositories/character-repo.ts'
import { ConversationRepo } from '../../lib/data/repositories/conversation-repo.ts'
import { MessageRepo } from '../../lib/data/repositories/message-repo.ts'
import { MemoryRepo } from '../../lib/data/repositories/memory-repo.ts'
import { GenerationRepo } from '../../lib/data/repositories/generation-repo.ts'
import { SettingsRepo } from '../../lib/data/repositories/settings-repo.ts'
import { OwnerRepo } from '../../lib/data/repositories/owner-repo.ts'

async function insertSyntheticAuthUser(pool: ReturnType<typeof createPool>, authUserId: string, email: string) {
  await pool.query(
    `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", "twoFactorEnabled")
     VALUES ($1, $2, $3, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false)`,
    [authUserId, 'Synthetic Owner', email],
  )
}

describe('P1-002 PostgreSQL migrations, contracts, seed, and repositories', () => {
  let fixture: PostgresFixture
  let pool: ReturnType<typeof createPool>
  let ownerId: string
  const authUserId = 'auth-owner-primary'

  beforeAll(async () => {
    fixture = await createPostgresFixture()
    const applied = await runMigrations(fixture.url)
    expect(applied.length).toBeGreaterThanOrEqual(3)
    pool = createPool(fixture.url)
    await insertSyntheticAuthUser(pool, authUserId, 'owner@synthetic.local')
    const seeded = await ensureOwnerAndSeedCharacters(pool, authUserId, {
      ageDeclared21Plus: true,
      twoFactorEnforced: false,
    })
    ownerId = seeded.owner.id
  }, 120_000)

  afterAll(async () => {
    await pool?.end()
    await fixture?.close()
  }, 60_000)

  it('creates all expected tables and constraints on a clean database and seeds 8 characters idempotently', async () => {
    const tables = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`,
    )
    const names = tables.rows.map((r) => r.table_name)
    expect(names).toEqual(
      expect.arrayContaining([
        'owners',
        'portrait_assets',
        'characters',
        'conversations',
        'messages',
        'conversation_memories',
        'user',
        'session',
        'account',
        'verification',
        'twoFactor',
        'provider_settings',
        'generation_attempts',
        'memory_suggestions',
        'spend_ledger',
        'deletion_tombstones',
      ]),
    )

    const characters = await CharacterRepo.list(pool, ownerId)
    expect(characters).toHaveLength(8)
    expect(characters.every((c) => c.age >= 21)).toBe(true)

    // Re-seeding with the same authUserId is idempotent and preserves edits.
    const edited = await CharacterRepo.update(pool, ownerId, characters[0].id, {
      ...characters[0],
      name: 'Clara Vance Edited',
      revision: characters[0].revision,
    })
    const reseeded = await ensureOwnerAndSeedCharacters(pool, authUserId)
    expect(reseeded.owner.id).toBe(ownerId)
    expect(reseeded.newlySeededCount).toBe(0)
    const afterReseed = await CharacterRepo.getById(pool, ownerId, characters[0].id)
    expect(afterReseed?.name).toBe('Clara Vance Edited')
    expect(afterReseed?.revision).toBe(edited.revision)

    // Restoring original name so later tests stay clean.
    await CharacterRepo.update(pool, ownerId, characters[0].id, {
      ...characters[0],
      revision: edited.revision,
    })

    // A second owner cannot be created for a different authUserId.
    const secondAuthId = 'auth-owner-second'
    await insertSyntheticAuthUser(pool, secondAuthId, 'second@synthetic.local')
    await expect(
      OwnerRepo.createOwner(pool, {
        authUserId: secondAuthId,
        ageDeclared21Plus: true,
        twoFactorEnforced: false,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('enforces PostgreSQL check constraints, client_request_id uniqueness, and cross-owner composite FKs', async () => {
    const characters = await CharacterRepo.list(pool, ownerId)
    const clara = characters[0]

    // age < 21 rejected both by contract and by raw PostgreSQL CHECK constraint
    await expect(
      CharacterRepo.create(pool, ownerId, {
        ...clara,
        age: 20,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })

    await expect(
      pool.query(
        `INSERT INTO characters (owner_id, name, age, archetype, devotion, boldness, passion, command, profile, portrait_seed_key)
         VALUES ($1, 'Underage Test', 20, 'shy', 50, 50, 50, 50, $2::jsonb, 'clara')`,
        [ownerId, JSON.stringify(clara.profile)],
      ),
    ).rejects.toThrow()

    // intensity 0 or 6 rejected by raw PostgreSQL CHECK constraint
    await expect(
      pool.query(
        `INSERT INTO conversations (owner_id, character_id, title, scene_title, scene_setting, user_role, intensity)
         VALUES ($1, $2, 'Invalid Intensity', 'Scene', 'Setting', 'Partner', 0)`,
        [ownerId, clara.id],
      ),
    ).rejects.toThrow()

    await expect(
      pool.query(
        `INSERT INTO conversations (owner_id, character_id, title, scene_title, scene_setting, user_role, intensity)
         VALUES ($1, $2, 'Invalid Intensity', 'Scene', 'Setting', 'Partner', 6)`,
        [ownerId, clara.id],
      ),
    ).rejects.toThrow()

    // Cross-owner composite FK rejected: create conversation referencing wrong owner_id
    await expect(
      pool.query(
        `INSERT INTO conversations (owner_id, character_id, title, scene_title, scene_setting, user_role, intensity)
         VALUES ($1, $2, 'Cross Owner', 'Scene', 'Setting', 'Partner', 3)`,
        ['99999999', clara.id],
      ),
    ).rejects.toThrow()

    // Duplicate client_request_id rejected at SQL level
    const conv = await ConversationRepo.create(pool, ownerId, {
      characterId: clara.id,
      title: 'Constraint Check Thread',
      scene: clara.profile.defaultScene,
    })
    const reqId = randomUUID()
    await pool.query(
      `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
       VALUES ($1, $2, 1, 'user', 'First turn', $3)`,
      [ownerId, conv.id, reqId],
    )
    await expect(
      pool.query(
        `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
         VALUES ($1, $2, 2, 'user', 'Duplicate turn', $3)`,
        [ownerId, conv.id, reqId],
      ),
    ).rejects.toThrow()

    await ConversationRepo.remove(pool, ownerId, conv.id)
  })

  it('rejects stale revisions with ConflictError and rolls back failed transactions cleanly', async () => {
    const characters = await CharacterRepo.list(pool, ownerId)
    const target = characters[1]

    const updated = await CharacterRepo.update(pool, ownerId, target.id, {
      ...target,
      name: 'Yuki Revised',
      revision: target.revision,
    })
    expect(updated.revision).toBe(target.revision + 1)

    // Stale revision fails with ConflictError
    await expect(
      CharacterRepo.update(pool, ownerId, target.id, {
        ...target,
        name: 'Yuki Stale Overwrite',
        revision: target.revision,
      }),
    ).rejects.toBeInstanceOf(ConflictError)

    // Restore name
    await CharacterRepo.update(pool, ownerId, target.id, {
      ...target,
      revision: updated.revision,
    })

    // Transaction rollback leaves no partial rows
    const beforeCount = (await ConversationRepo.listByCharacter(pool, ownerId, target.id)).items.length
    await expect(
      withTransaction(pool, async (client) => {
        await ConversationRepo.create(client, ownerId, {
          characterId: target.id,
          title: 'Should Rollback',
          scene: target.profile.defaultScene,
        })
        throw new Error('Intentional mid-transaction failure')
      }),
    ).rejects.toThrow('Intentional mid-transaction failure')

    const afterCount = (await ConversationRepo.listByCharacter(pool, ownerId, target.id)).items.length
    expect(afterCount).toBe(beforeCount)
  })

  it('isolates conversation memories and approves memory suggestions atomically & idempotently', async () => {
    const [clara] = await CharacterRepo.list(pool, ownerId)
    const convA = await ConversationRepo.create(pool, ownerId, {
      characterId: clara.id,
      title: 'Thread Alpha',
      scene: clara.profile.defaultScene,
    })
    const convB = await ConversationRepo.create(pool, ownerId, {
      characterId: clara.id,
      title: 'Thread Beta',
      scene: clara.profile.defaultScene,
    })

    // Fresh conversations start with 0 memories
    expect(await MemoryRepo.listByConversation(pool, ownerId, convA.id)).toHaveLength(0)

    const memA = await MemoryRepo.create(pool, ownerId, convA.id, {
      category: 'Core Bond',
      content: 'Memory strictly belonging to Alpha',
      pinned: true,
      emotionalWeight: 90,
    })

    const [pendingSuggestion, rejectedSuggestion] = await MemoryRepo.createSuggestions(pool, ownerId, convA.id, [
      {
        category: 'Shared Secret',
        content: 'Suggested secret waiting for approval',
        emotionalWeight: 85,
      },
      {
        category: 'Recent Episode',
        content: 'Suggested memory that gets rejected',
        emotionalWeight: 60,
      },
    ])

    // Pending suggestions do NOT appear in approved memories for prompt
    let promptMemoriesA = await MemoryRepo.listApprovedForPrompt(pool, ownerId, convA.id)
    expect(promptMemoriesA.map((m) => m.id)).toEqual([memA.id])
    expect(await MemoryRepo.listApprovedForPrompt(pool, ownerId, convB.id)).toHaveLength(0)

    // Rejecting one marks it rejected without creating a memory
    const rejected = await MemoryRepo.rejectSuggestion(pool, ownerId, convA.id, rejectedSuggestion.id)
    expect(rejected.status).toBe('rejected')

    // Approving creates the memory once and is idempotent on repeat calls
    const firstApproval = await MemoryRepo.approveSuggestion(pool, ownerId, convA.id, pendingSuggestion.id)
    expect(firstApproval.suggestion.status).toBe('approved')
    expect(firstApproval.suggestion.approvedMemoryId).toBe(firstApproval.memory.id)
    expect(firstApproval.memory.source).toBe('story')

    const secondApproval = await MemoryRepo.approveSuggestion(pool, ownerId, convA.id, pendingSuggestion.id)
    expect(secondApproval.memory.id).toBe(firstApproval.memory.id)

    promptMemoriesA = await MemoryRepo.listApprovedForPrompt(pool, ownerId, convA.id)
    expect(promptMemoriesA).toHaveLength(2)
    expect(await MemoryRepo.listApprovedForPrompt(pool, ownerId, convB.id)).toHaveLength(0)

    await ConversationRepo.remove(pool, ownerId, convA.id)
    await ConversationRepo.remove(pool, ownerId, convB.id)
  })

  it('handles idempotent sends, single-active-generation lock, lease recovery, retry, and deletion tombstones', async () => {
    const [clara] = await CharacterRepo.list(pool, ownerId)
    const conv = await ConversationRepo.create(pool, ownerId, {
      characterId: clara.id,
      title: 'Durable Generation Thread',
      scene: clara.profile.defaultScene,
    })

    const clientRequestId = randomUUID()
    // Concurrent duplicate sends with identical clientRequestId produce one user message & one attempt
    const [res1, res2] = await Promise.all([
      GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
        clientRequestId,
        content: 'Hello Clara, the rain started.',
        provider: 'ollama',
        model: 'llama3.2:latest',
      }),
      GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
        clientRequestId,
        content: 'Hello Clara, the rain started.',
        provider: 'ollama',
        model: 'llama3.2:latest',
      }),
    ])
    expect(res1.userMessage.id).toBe(res2.userMessage.id)
    expect(res1.attempt.id).toBe(res2.attempt.id)
    expect(res1.deduplicated !== res2.deduplicated).toBe(true)

    // Reusing clientRequestId with different content fails with IDEMPOTENCY_CONFLICT
    await expect(
      GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
        clientRequestId,
        content: 'Mutated content',
        provider: 'ollama',
        model: 'llama3.2:latest',
      }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })

    // A second distinct send while active fails with GENERATION_IN_PROGRESS
    await expect(
      GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
        clientRequestId: randomUUID(),
        content: 'Second concurrent message',
        provider: 'ollama',
        model: 'llama3.2:latest',
      }),
    ).rejects.toMatchObject({ code: 'GENERATION_IN_PROGRESS' })

    // Lease acquisition, partial checkpoint, and stale lease expiration
    const leased = await GenerationRepo.acquireLease(pool, ownerId, res1.attempt.id, 30_000)
    expect(leased?.status).toBe('streaming')
    expect(await GenerationRepo.flushPartialContent(pool, ownerId, res1.attempt.id, 'The teacup')).toBe(true)

    // Simulate expired lease
    await pool.query(
      `UPDATE generation_attempts SET lease_expires_at = CURRENT_TIMESTAMP - interval '5 seconds' WHERE owner_id = $1 AND id = $2`,
      [ownerId, res1.attempt.id],
    )
    const expiredCount = await GenerationRepo.expireStaleLeases(pool, ownerId, conv.id)
    expect(expiredCount).toBe(1)

    // Explicit retry creates a new attempt referencing the existing user message
    const retryAttempt = await GenerationRepo.createRetryAttempt(pool, ownerId, conv.id, res1.attempt.id, {
      provider: 'ollama',
      model: 'llama3.2:latest',
    })
    expect(retryAttempt.userMessageId).toBe(res1.userMessage.id)
    expect(retryAttempt.id).not.toBe(res1.attempt.id)

    await GenerationRepo.acquireLease(pool, ownerId, retryAttempt.id, 30_000)
    const completed = await GenerationRepo.completeAttempt(pool, ownerId, retryAttempt.id, {
      content: 'Welcome home, darling.',
    })
    expect(completed.attempt.status).toBe('completed')
    expect(completed.assistantMessage.role).toBe('assistant')

    // Message pagination returns both user and assistant messages in chronological order
    const page = await MessageRepo.listByConversation(pool, ownerId, conv.id, { limit: 10 })
    expect(page.items.map((m) => m.role)).toEqual(['user', 'assistant'])

    // Deletion while a new attempt is active tombstones conversation and blocks completion resurrection
    const thirdSend = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Message right before delete',
      provider: 'ollama',
      model: 'llama3.2:latest',
    })
    await GenerationRepo.acquireLease(pool, ownerId, thirdSend.attempt.id, 30_000)
    await ConversationRepo.remove(pool, ownerId, conv.id)

    expect(await GenerationRepo.flushPartialContent(pool, ownerId, thirdSend.attempt.id, 'Partial')).toBe(false)
    await expect(
      GenerationRepo.completeAttempt(pool, ownerId, thirdSend.attempt.id, {
        content: 'Must never resurrect',
      }),
    ).rejects.toBeInstanceOf(DomainError)
  })

  it('enforces OpenRouter disabled-by-default and atomic prepaid spend cap reservations in spend_ledger', async () => {
    const initial = await SettingsRepo.getSettings(pool, ownerId)
    expect(initial.activeProvider).toBe('ollama')
    expect(initial.openrouterEnabled).toBe(false)
    expect(Number(initial.openrouterPrepaidCap)).toBe(0)

    const [clara] = await CharacterRepo.list(pool, ownerId)
    const conv = await ConversationRepo.create(pool, ownerId, {
      characterId: clara.id,
      title: 'Spend Ledger Thread',
      scene: clara.profile.defaultScene,
    })
    const { attempt } = await GenerationRepo.enqueueSend(pool, ownerId, conv.id, {
      clientRequestId: randomUUID(),
      content: 'Test spend cap',
      provider: 'openrouter',
      model: 'openai/gpt-4o-mini',
    })

    // Fails when openrouter is disabled
    await expect(
      SettingsRepo.reserveOpenRouterSpend(pool, ownerId, attempt.id, '0.250000'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    // Enable with $1.00 cap
    const updated = await SettingsRepo.updateSettings(pool, ownerId, {
      activeProvider: 'openrouter',
      ollamaBaseUrl: initial.ollamaBaseUrl,
      ollamaModel: initial.ollamaModel,
      openrouterModel: 'openai/gpt-4o-mini',
      openrouterEnabled: true,
      openrouterPrepaidCap: '1.000000',
      revision: initial.revision,
    })
    expect(updated.openrouterEnabled).toBe(true)

    // Exceeding cap fails with SPEND_LIMIT_EXCEEDED
    await expect(
      SettingsRepo.reserveOpenRouterSpend(pool, ownerId, attempt.id, '1.500000'),
    ).rejects.toMatchObject({ code: 'SPEND_LIMIT_EXCEEDED' })

    // Valid reservation succeeds and settles actual cost accurately
    const reserved = await SettingsRepo.reserveOpenRouterSpend(pool, ownerId, attempt.id, '0.400000')
    expect(Number(reserved.settings.openrouterSpent)).toBeCloseTo(0.4, 6)

    // Duplicate reserve for same attempt fails
    await expect(
      SettingsRepo.reserveOpenRouterSpend(pool, ownerId, attempt.id, '0.100000'),
    ).rejects.toMatchObject({ code: 'CONFLICT' })

    const settled = await SettingsRepo.settleOpenRouterSpend(pool, ownerId, attempt.id, '0.125000')
    expect(Number(settled.settings.openrouterSpent)).toBeCloseTo(0.125, 6)

    const ledger = await SettingsRepo.listSpendLedger(pool, ownerId)
    expect(ledger.items).toHaveLength(2)

    await ConversationRepo.remove(pool, ownerId, conv.id)
  })
})
