import { randomUUID } from 'node:crypto'
import * as fs from 'node:fs/promises'
import http from 'node:http'
import * as os from 'node:os'
import * as path from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listCharacters, POST as createCharacter } from '../../app/api/characters/route.ts'
import {
  DELETE as deleteCharacter,
  GET as getCharacter,
  PATCH as patchCharacter,
} from '../../app/api/characters/[characterId]/route.ts'
import { POST as createConversation } from '../../app/api/conversations/route.ts'
import { DELETE as removeConversation } from '../../app/api/conversations/[conversationId]/route.ts'
import {
  GET as listMemories,
  POST as createMemory,
} from '../../app/api/conversations/[conversationId]/memories/route.ts'
import {
  DELETE as deleteMemory,
  PATCH as patchMemory,
} from '../../app/api/conversations/[conversationId]/memories/[memoryId]/route.ts'
import {
  GET as listMemorySuggestions,
  POST as generateMemorySuggestions,
} from '../../app/api/conversations/[conversationId]/memory-suggestions/route.ts'
import { POST as approveMemorySuggestion } from '../../app/api/conversations/[conversationId]/memory-suggestions/[suggestionId]/approve/route.ts'
import { POST as rejectMemorySuggestion } from '../../app/api/conversations/[conversationId]/memory-suggestions/[suggestionId]/reject/route.ts'
import { POST as uploadPortrait } from '../../app/api/portraits/route.ts'
import { clearAuthCache, getAuth } from '../../lib/auth/auth.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools } from '../../lib/data/pool.ts'
import { MemoryRepo } from '../../lib/data/repositories/memory-repo.ts'
import { SettingsRepo } from '../../lib/data/repositories/settings-repo.ts'
import type { CharacterRecord, ConversationRecord, MemoryRecord, MemorySuggestionRecord } from '../../lib/domain/contracts.ts'
import { LocalPortraitStorage } from '../../lib/storage/local-storage.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture, type PostgresFixture } from '../helpers/postgres.ts'

function extractSessionCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error('Expected Set-Cookie header from Better Auth sign-in.')
  }
  const match = /(?:^|,\s*)((?:__Secure-)?better-auth\.session_token=[^;]+)/.exec(setCookieHeader)
  if (!match) {
    throw new Error(`Missing better-auth.session_token in Set-Cookie: ${setCookieHeader}`)
  }
  return match[1]
}

async function makeValidPngBuffer(): Promise<Buffer> {
  return sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 252, g: 225, b: 227 } },
  })
    .png()
    .toBuffer()
}

function makeCharacterPayload(overrides?: Partial<Record<string, unknown>>) {
  return {
    name: 'Margaux Delacroix',
    age: 28,
    archetype: 'seductive',
    traits: { devotion: 72, boldness: 64, passion: 81, command: 58 },
    profile: {
      epithet: 'Velvet Archivist',
      location: 'Left Bank Salon',
      hour: '11:40 PM',
      quote: 'Every inkblot remembers what you tried to omit.',
      editorialBio: 'An archivist of private letters who speaks in measured warmth.',
      voiceSignature: 'Measured, literary, warmly observant',
      openingMessage: 'The candle has burned halfway down; shall we open tonight’s folio?',
      traitPills: ['Observant', 'Witty', 'Tender'],
      sensoryNotes: {
        scent: 'Cedarwood and tea rose',
        soundtrack: 'Solo cello in rain',
        libation: 'Spiced plum cordial',
        attire: 'Burgundy silk wrap',
      },
      defaultScene: {
        title: 'Rain on the Conservatory Glass',
        setting: 'A quiet private study lit by amber lamps.',
        userRole: 'Returning confidant',
        intensity: 3,
      },
    },
    portrait: { kind: 'seed', key: 'clara' },
    ...overrides,
  }
}

interface MockOllamaState {
  url: string
  capturedPrompts: Array<{ messages: Array<{ role: string; content: string }> }>
  nextResponseText: string
  delayMs: number
  onRequestStart?: () => Promise<void> | void
  close: () => Promise<void>
}

async function startMockOllamaServer(): Promise<MockOllamaState> {
  const state: MockOllamaState = {
    url: '',
    capturedPrompts: [],
    nextResponseText: JSON.stringify({
      suggestions: [
        {
          category: 'Shared Secret',
          content: 'She hid a pressed violet inside the ledger cover.',
          emotionalWeight: 86,
        },
      ],
    }),
    delayMs: 0,
    close: async () => {},
  }

  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/api/chat') {
      res.writeHead(404).end()
      return
    }

    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      messages: Array<{ role: string; content: string }>
    }
    state.capturedPrompts.push({ messages: body.messages })

    if (state.onRequestStart) {
      await state.onRequestStart()
    }
    if (state.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, state.delayMs))
    }

    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
    res.write(`${JSON.stringify({ message: { content: state.nextResponseText }, done: false })}\n`)
    res.write(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop' })}\n`)
    res.end()
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind mock Ollama HTTP server.')
  }
  state.url = `http://127.0.0.1:${address.port}`
  state.close = () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
  return state
}

describe('P3 character, memory isolation, suggestion approval, and deletion API routes', () => {
  let postgres: PostgresFixture
  let portraitsDir: string
  let savedEnv: Record<string, string | undefined>
  let sessionCookie: string
  let ownerId: string
  let mockOllama: MockOllamaState

  function authedRequest(url: string, init: RequestInit = {}): Request {
    const headers = new Headers(init.headers)
    headers.set('cookie', sessionCookie)
    if (init.body && typeof init.body === 'string' && !headers.has('content-type')) {
      headers.set('content-type', 'application/json')
    }
    return new Request(url, { ...init, headers })
  }

  beforeAll(async () => {
    savedEnv = {
      APP_URL: process.env.APP_URL,
      DATABASE_URL: process.env.DATABASE_URL,
      DATABASE_DIRECT_URL: process.env.DATABASE_DIRECT_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      STORAGE_DRIVER: process.env.STORAGE_DRIVER,
      LOCAL_PORTRAITS_DIR: process.env.LOCAL_PORTRAITS_DIR,
      HOSTED_REQUIRE_2FA: process.env.HOSTED_REQUIRE_2FA,
      OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
    }

    postgres = await createPostgresFixture()
    await runMigrations(postgres.url)
    portraitsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lheure-p3-'))
    mockOllama = await startMockOllamaServer()

    process.env.APP_URL = 'http://127.0.0.1:3000'
    process.env.DATABASE_URL = postgres.url
    process.env.DATABASE_DIRECT_URL = postgres.url
    process.env.BETTER_AUTH_SECRET = 'synthetic-p3-integration-secret-with-at-least-32-chars'
    process.env.STORAGE_DRIVER = 'local'
    process.env.LOCAL_PORTRAITS_DIR = portraitsDir
    process.env.HOSTED_REQUIRE_2FA = 'false'
    process.env.OLLAMA_BASE_URL = mockOllama.url

    clearAuthCache()
    const env = readServerEnvironment(process.env)
    const email = 'owner-p3@salon.example'
    const password = 'synthetic-owner-p3-passphrase-2026'

    const init = await initializeOwner(env, { email, password, age: 27 })
    ownerId = init.owner.id

    const settings = await SettingsRepo.getSettings(postgres.pool, ownerId)
    await SettingsRepo.updateSettings(postgres.pool, ownerId, {
      activeProvider: 'ollama',
      ollamaBaseUrl: mockOllama.url,
      ollamaModel: 'synthetic-test-model',
      openrouterModel: settings.openrouterModel,
      openrouterEnabled: false,
      openrouterPrepaidCap: settings.openrouterPrepaidCap,
      revision: settings.revision,
    })

    const auth = getAuth(env)
    const signInRes = await auth.handler(
      new Request(`${env.appUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.appUrl },
        body: JSON.stringify({ email, password }),
      }),
    )
    expect(signInRes.status).toBe(200)
    sessionCookie = extractSessionCookie(signInRes.headers.get('set-cookie'))
  }, 120_000)

  afterAll(async () => {
    clearAuthCache()
    await mockOllama?.close()
    await closeServerPools()
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    if (portraitsDir) {
      await fs.rm(portraitsDir, { recursive: true, force: true })
    }
    await postgres?.close()
  })

  it('rejects unauthenticated access across P3 character, memory, and suggestion endpoints', async () => {
    const res1 = await listCharacters(new Request('http://127.0.0.1:3000/api/characters'))
    expect(res1.status).toBe(401)

    const res2 = await listMemories(new Request('http://127.0.0.1:3000/api/conversations/1/memories'), {
      params: Promise.resolve({ conversationId: '1' }),
    })
    expect(res2.status).toBe(401)

    const res3 = await generateMemorySuggestions(
      new Request('http://127.0.0.1:3000/api/conversations/1/memory-suggestions', { method: 'POST' }),
      { params: Promise.resolve({ conversationId: '1' }) },
    )
    expect(res3.status).toBe(401)
  })

  it('supports character CRUD, enforces age >= 21 and 409 stale revision, preserves transcripts, and deletes unused private portraits', async () => {
    const listRes = await listCharacters(authedRequest('http://127.0.0.1:3000/api/characters'))
    expect(listRes.status).toBe(200)
    const listJson = (await listRes.json()) as { characters: CharacterRecord[] }
    expect(listJson.characters).toHaveLength(8)

    // Reject age < 21 server-side.
    const underageRes = await createCharacter(
      authedRequest('http://127.0.0.1:3000/api/characters', {
        method: 'POST',
        body: JSON.stringify(makeCharacterPayload({ age: 20 })),
      }),
    )
    expect(underageRes.status).toBe(400)

    // Upload private portrait and attach to custom character.
    const png = await makeValidPngBuffer()
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'margaux.png')
    const uploadRes = await uploadPortrait(
      authedRequest('http://127.0.0.1:3000/api/portraits', { method: 'POST', body: form }),
    )
    expect(uploadRes.status).toBe(201)
    const uploaded = (await uploadRes.json()) as { portrait: { id: string; objectKey: string } }

    const createRes = await createCharacter(
      authedRequest('http://127.0.0.1:3000/api/characters', {
        method: 'POST',
        body: JSON.stringify(makeCharacterPayload({ portrait: { kind: 'private', assetId: uploaded.portrait.id } })),
      }),
    )
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { character: CharacterRecord }
    expect(created.character.revision).toBe(1)

    // Create a conversation + message for this character and verify character edits do not reset transcripts.
    const convRes = await createConversation(
      authedRequest('http://127.0.0.1:3000/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          characterId: created.character.id,
          title: 'First Evening',
          scene: created.character.profile.defaultScene,
        }),
      }),
    )
    expect(convRes.status).toBe(201)
    const convJson = (await convRes.json()) as { conversation: ConversationRecord }

    await postgres.pool.query(
      `INSERT INTO messages (owner_id, conversation_id, sequence, role, content, client_request_id)
       VALUES ($1, $2, 1, 'user', 'Keep this line intact.', $3)`,
      [ownerId, convJson.conversation.id, randomUUID()],
    )

    // Update character with current revision -> revision 2.
    const patchRes = await patchCharacter(
      authedRequest(`http://127.0.0.1:3000/api/characters/${created.character.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...makeCharacterPayload({
            name: 'Margaux V.',
            portrait: { kind: 'private', assetId: uploaded.portrait.id },
          }),
          revision: 1,
        }),
      }),
      { params: Promise.resolve({ characterId: created.character.id }) },
    )
    expect(patchRes.status).toBe(200)
    const patched = (await patchRes.json()) as { character: CharacterRecord }
    expect(patched.character.revision).toBe(2)
    expect(patched.character.name).toBe('Margaux V.')

    // Stale revision -> 409 CONFLICT.
    const staleRes = await patchCharacter(
      authedRequest(`http://127.0.0.1:3000/api/characters/${created.character.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...makeCharacterPayload({ name: 'Should Fail' }),
          revision: 1,
        }),
      }),
      { params: Promise.resolve({ characterId: created.character.id }) },
    )
    expect(staleRes.status).toBe(409)

    // Verify transcript was preserved after character edit.
    const msgCheck = await postgres.pool.query<{ content: string }>(
      `SELECT content FROM messages WHERE conversation_id = $1`,
      [convJson.conversation.id],
    )
    expect(msgCheck.rows).toEqual([{ content: 'Keep this line intact.' }])

    // Delete custom character -> removes character and unreferenced private portrait asset + file.
    const delRes = await deleteCharacter(
      authedRequest(`http://127.0.0.1:3000/api/characters/${created.character.id}`, { method: 'DELETE' }),
      { params: Promise.resolve({ characterId: created.character.id }) },
    )
    expect(delRes.status).toBe(200)
    const delJson = (await delRes.json()) as { deletedId: string; deletedPortraitAssetId: string | null }
    expect(delJson.deletedId).toBe(created.character.id)
    expect(delJson.deletedPortraitAssetId).toBe(uploaded.portrait.id)

    const getDeleted = await getCharacter(
      authedRequest(`http://127.0.0.1:3000/api/characters/${created.character.id}`),
      { params: Promise.resolve({ characterId: created.character.id }) },
    )
    expect(getDeleted.status).toBe(404)

    const localStorage = new LocalPortraitStorage({ rootDir: portraitsDir })
    await expect(localStorage.getStream(uploaded.portrait.objectKey)).rejects.toThrow()
  })

  it('isolates conversation memories, excludes pending/rejected suggestions from prompts, supports idempotent approval, and prevents resurrection on delete', async () => {
    const listCharsRes = await listCharacters(authedRequest('http://127.0.0.1:3000/api/characters'))
    const { characters } = (await listCharsRes.json()) as { characters: CharacterRecord[] }
    const clara = characters.find((c) => c.seedKey === 'clara-vance')!

    const createConv = async (title: string) => {
      const res = await createConversation(
        authedRequest('http://127.0.0.1:3000/api/conversations', {
          method: 'POST',
          body: JSON.stringify({ characterId: clara.id, title, scene: clara.profile.defaultScene }),
        }),
      )
      expect(res.status).toBe(201)
      return ((await res.json()) as { conversation: ConversationRecord }).conversation
    }

    const convA = await createConv('Conversation Alpha')
    const convB = await createConv('Conversation Beta')

    // New conversation starts fresh (0 memories) and includes labelled starter preview.
    const initialMemRes = await listMemories(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories`),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    expect(initialMemRes.status).toBe(200)
    const initialMemJson = (await initialMemRes.json()) as {
      memories: MemoryRecord[]
      starterStoryPreview: { label: string; memories: unknown[] }
    }
    expect(initialMemJson.memories).toEqual([])
    expect(initialMemJson.starterStoryPreview.label).toBe('Fictional starter context')
    expect(initialMemJson.starterStoryPreview.memories.length).toBeGreaterThan(0)

    // Create manual memory in A and another in B.
    const createMemA = await createMemory(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories`, {
        method: 'POST',
        body: JSON.stringify({
          category: 'Core Bond',
          content: 'ALPHA_APPROVED_ONLY_SECRET',
          pinned: true,
          emotionalWeight: 95,
        }),
      }),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    expect(createMemA.status).toBe(201)
    const memA = ((await createMemA.json()) as { memory: MemoryRecord }).memory

    const createMemB = await createMemory(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convB.id}/memories`, {
        method: 'POST',
        body: JSON.stringify({
          category: 'Shared Secret',
          content: 'BETA_FOREIGN_MEMORY_DO_NOT_LEAK',
          pinned: true,
          emotionalWeight: 95,
        }),
      }),
      { params: Promise.resolve({ conversationId: convB.id }) },
    )
    expect(createMemB.status).toBe(201)

    // Seed an unapproved pending suggestion & rejected suggestion in convA before calling POST memory-suggestions.
    const [seededPending] = await MemoryRepo.createSuggestions(postgres.pool, ownerId, convA.id, [
      { category: 'Recent Episode', content: 'PENDING_UNAPPROVED_SHOULD_NOT_ENTER_PROMPT', emotionalWeight: 70 },
    ])
    const [seededToReject] = await MemoryRepo.createSuggestions(postgres.pool, ownerId, convA.id, [
      { category: 'Recent Episode', content: 'REJECTED_SHOULD_NOT_ENTER_PROMPT', emotionalWeight: 70 },
    ])
    const rejectRes = await rejectMemorySuggestion(
      authedRequest(
        `http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions/${seededToReject.id}/reject`,
        { method: 'POST' },
      ),
      { params: Promise.resolve({ conversationId: convA.id, suggestionId: seededToReject.id }) },
    )
    expect(rejectRes.status).toBe(200)

    // Rejecting -> cannot later approve (409).
    const approveRejectedRes = await approveMemorySuggestion(
      authedRequest(
        `http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions/${seededToReject.id}/approve`,
        { method: 'POST' },
      ),
      { params: Promise.resolve({ conversationId: convA.id, suggestionId: seededToReject.id }) },
    )
    expect(approveRejectedRes.status).toBe(409)

    // Generate AI memory suggestions on convA and inspect captured model prompt.
    mockOllama.capturedPrompts.length = 0
    mockOllama.nextResponseText = JSON.stringify({
      suggestions: [
        {
          category: 'Sensory Preference',
          content: 'SUGGESTED_LAVENDER_CANDLE_MEMORY',
          emotionalWeight: 82,
        },
      ],
    })

    const genSugRes = await generateMemorySuggestions(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions`, {
        method: 'POST',
        body: JSON.stringify({ maxSuggestions: 2 }),
      }),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    expect(genSugRes.status).toBe(201)
    const genSugJson = (await genSugRes.json()) as { suggestions: MemorySuggestionRecord[] }
    expect(genSugJson.suggestions).toHaveLength(1)
    expect(genSugJson.suggestions[0].status).toBe('pending')

    // Verify prompt isolation: convA approved memory present; convB, pending, and rejected absent.
    expect(mockOllama.capturedPrompts).toHaveLength(1)
    const promptJoined = mockOllama.capturedPrompts[0].messages.map((m) => m.content).join('\n')
    expect(promptJoined).toContain('ALPHA_APPROVED_ONLY_SECRET')
    expect(promptJoined).not.toContain('BETA_FOREIGN_MEMORY_DO_NOT_LEAK')
    expect(promptJoined).not.toContain('PENDING_UNAPPROVED_SHOULD_NOT_ENTER_PROMPT')
    expect(promptJoined).not.toContain('REJECTED_SHOULD_NOT_ENTER_PROMPT')

    // Verify newly generated pending suggestion is NOT in conversation_memories yet.
    const listBeforeApprove = await listMemories(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories`),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    const beforeApproveJson = (await listBeforeApprove.json()) as { memories: MemoryRecord[] }
    expect(beforeApproveJson.memories.map((m) => m.content)).toEqual(['ALPHA_APPROVED_ONLY_SECRET'])

    // Approve newly created suggestion twice -> idempotent, only 1 new memory created.
    const targetSuggestionId = genSugJson.suggestions[0].id
    const approve1 = await approveMemorySuggestion(
      authedRequest(
        `http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions/${targetSuggestionId}/approve`,
        { method: 'POST' },
      ),
      { params: Promise.resolve({ conversationId: convA.id, suggestionId: targetSuggestionId }) },
    )
    expect(approve1.status).toBe(200)
    const approve1Json = (await approve1.json()) as { memory: MemoryRecord; suggestion: MemorySuggestionRecord }
    expect(approve1Json.suggestion.status).toBe('approved')

    const approve2 = await approveMemorySuggestion(
      authedRequest(
        `http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions/${targetSuggestionId}/approve`,
        { method: 'POST' },
      ),
      { params: Promise.resolve({ conversationId: convA.id, suggestionId: targetSuggestionId }) },
    )
    expect(approve2.status).toBe(200)
    const approve2Json = (await approve2.json()) as { memory: MemoryRecord }
    expect(approve2Json.memory.id).toBe(approve1Json.memory.id)

    // Verify GET memory-suggestions filters by status and updates memory with revision check + delete.
    const listPending = await listMemorySuggestions(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memory-suggestions?status=pending`),
      { params: Promise.resolve({ conversationId: convA.id }) },
    )
    expect(listPending.status).toBe(200)
    const pendingJson = (await listPending.json()) as { suggestions: MemorySuggestionRecord[] }
    expect(pendingJson.suggestions.map((s) => s.id)).toEqual([seededPending.id])

    const patchMemRes = await patchMemory(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories/${memA.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: false, revision: memA.revision }),
      }),
      { params: Promise.resolve({ conversationId: convA.id, memoryId: memA.id }) },
    )
    expect(patchMemRes.status).toBe(200)
    const staleMemRes = await patchMemory(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories/${memA.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: true, revision: memA.revision }),
      }),
      { params: Promise.resolve({ conversationId: convA.id, memoryId: memA.id }) },
    )
    expect(staleMemRes.status).toBe(409)

    const delMemRes = await deleteMemory(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convA.id}/memories/${memA.id}`, {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ conversationId: convA.id, memoryId: memA.id }) },
    )
    expect(delMemRes.status).toBe(200)

    // Confirmed deletion while suggestion generation is in flight -> no resurrection.
    mockOllama.onRequestStart = async () => {
      const delConvRes = await removeConversation(
        authedRequest(`http://127.0.0.1:3000/api/conversations/${convB.id}`, { method: 'DELETE' }),
        { params: Promise.resolve({ conversationId: convB.id }) },
      )
      expect(delConvRes.status).toBe(200)
    }
    const racedSugRes = await generateMemorySuggestions(
      authedRequest(`http://127.0.0.1:3000/api/conversations/${convB.id}/memory-suggestions`, {
        method: 'POST',
      }),
      { params: Promise.resolve({ conversationId: convB.id }) },
    )
    mockOllama.onRequestStart = undefined
    expect(racedSugRes.status).toBe(404)

    const remainingSugs = await postgres.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM memory_suggestions WHERE conversation_id = $1`,
      [convB.id],
    )
    expect(remainingSugs.rows[0].count).toBe('0')
  })
})
