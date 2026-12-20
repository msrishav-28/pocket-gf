import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import * as fs from 'node:fs/promises'
import http from 'node:http'
import * as path from 'node:path'
import { generateBackupKey } from '../../lib/backup/crypto.ts'
import { readServerEnvironment } from '../../lib/config/environment.ts'
import { runMigrations } from '../../lib/data/migrations.ts'
import { closeServerPools, createPool } from '../../lib/data/pool.ts'
import { SettingsRepo } from '../../lib/data/repositories/settings-repo.ts'
import { initializeOwner } from '../../scripts/owner-init.ts'
import { createPostgresFixture } from '../helpers/postgres.ts'

export const E2E_PORT = 3199
export const E2E_APP_URL = `http://127.0.0.1:${E2E_PORT}`
export const E2E_STATE_FILE = path.resolve('.cache/e2e/harness.json')
export const E2E_OWNER_EMAIL = 'owner-e2e@salon.example'
export const E2E_OWNER_PASSWORD = 'synthetic-e2e-owner-passphrase-2026'
const E2E_AUTH_SECRET = 'synthetic-playwright-e2e-secret-with-at-least-32-chars'

interface CapturedPrompt {
  messages: Array<{ role: string; content: string }>
}

async function startMockOllamaServer(): Promise<{
  url: string
  close: () => Promise<void>
}> {
  const capturedPrompts: CapturedPrompt[] = []

  const server = http.createServer(async (req, res) => {
    if (req.url === '/__e2e__/prompts' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ prompts: capturedPrompts }))
      return
    }

    if (req.url === '/__e2e__/prompts' && req.method === 'DELETE') {
      capturedPrompts.length = 0
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ cleared: true }))
      return
    }

    if (req.url !== '/api/chat' || req.method !== 'POST') {
      res.writeHead(404).end()
      return
    }

    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      messages?: Array<{ role: string; content: string }>
    }
    const messages = body.messages ?? []
    capturedPrompts.push({ messages })

    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''

    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })

    if (lastUser.includes('Allowed categories:')) {
      const suggestionPayload = JSON.stringify({
        suggestions: [
          {
            category: 'Shared Secret',
            content: 'E2E_SUGGESTED_MEMORY_CAMELIA',
            emotionalWeight: 87,
          },
        ],
      })
      res.write(`${JSON.stringify({ message: { content: suggestionPayload }, done: false })}\n`)
      res.write(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop' })}\n`)
      res.end()
      return
    }

    if (lastUser.includes('SLOW_RELOAD_CHECK')) {
      await new Promise((resolve) => setTimeout(resolve, 60))
      res.write(`${JSON.stringify({ message: { content: 'Candlelight flickers ' }, done: false })}\n`)
      await new Promise((resolve) => setTimeout(resolve, 1800))
      res.write(`${JSON.stringify({ message: { content: 'across the blush folio.' }, done: false })}\n`)
      res.write(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop' })}\n`)
      res.end()
      return
    }

    res.write(`${JSON.stringify({ message: { content: 'Your letter arrived on warm blush paper.' }, done: false })}\n`)
    res.write(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop' })}\n`)
    res.end()
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind mock Ollama HTTP server for E2E.')
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

async function waitForServerReady(url: string, child: ChildProcess, logs: string[]): Promise<void> {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next.js E2E server exited prematurely (${child.exitCode}):\n${logs.join('')}`)
    }
    try {
      const response = await fetch(`${url}/api/health`)
      if (response.ok) return
    } catch {
      // Server still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Timed out waiting for Next.js E2E server at ${url}:\n${logs.join('')}`)
}

async function stopProcessTree(child: ChildProcess | null): Promise<void> {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    })
    return
  }
  child.kill('SIGTERM')
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL')
      resolve()
    }, 5000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

export default async function globalSetup() {
  const e2eCacheRoot = path.resolve('.cache/e2e')
  await fs.mkdir(e2eCacheRoot, { recursive: true })
  const portraitsDir = await fs.mkdtemp(path.join(e2eCacheRoot, 'portraits-'))
  const backupsDir = await fs.mkdtemp(path.join(e2eCacheRoot, 'backups-'))
  const backupKey = generateBackupKey()

  const postgres = await createPostgresFixture()
  let mockOllama: { url: string; close: () => Promise<void> } | null = null
  let serverChild: ChildProcess | null = null

  try {
    await runMigrations(postgres.url)
    mockOllama = await startMockOllamaServer()

    const envInput: NodeJS.ProcessEnv = {
      ...process.env,
      APP_URL: E2E_APP_URL,
      DATABASE_URL: postgres.url,
      DATABASE_DIRECT_URL: postgres.url,
      BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
      STORAGE_DRIVER: 'local',
      LOCAL_PORTRAITS_DIR: portraitsDir,
      BACKUP_DIR: backupsDir,
      BACKUP_ENCRYPTION_KEY: backupKey,
      HOSTED_REQUIRE_2FA: 'false',
      OLLAMA_BASE_URL: mockOllama.url,
      NEXT_TELEMETRY_DISABLED: '1',
    }
    const env = readServerEnvironment(envInput)

    const init = await initializeOwner(env, {
      email: E2E_OWNER_EMAIL,
      password: E2E_OWNER_PASSWORD,
      name: 'E2E Owner',
      age: 27,
      twoFactorEnforced: false,
    })

    const settingsPool = createPool(postgres.url, { max: 2 })
    try {
      const settings = await SettingsRepo.getSettings(settingsPool, init.owner.id)
      await SettingsRepo.updateSettings(settingsPool, init.owner.id, {
        activeProvider: 'ollama',
        ollamaBaseUrl: mockOllama.url,
        ollamaModel: 'synthetic-e2e-model',
        openrouterModel: settings.openrouterModel,
        openrouterEnabled: false,
        openrouterPrepaidCap: settings.openrouterPrepaidCap,
        revision: settings.revision,
      })
    } finally {
      await settingsPool.end()
    }

    await fs.writeFile(
      E2E_STATE_FILE,
      JSON.stringify({
        appUrl: E2E_APP_URL,
        email: E2E_OWNER_EMAIL,
        password: E2E_OWNER_PASSWORD,
        mockOllamaUrl: mockOllama.url,
      }),
      'utf8',
    )

    const serverLogs: string[] = []
    const spawnedServer: ChildProcess =
      process.platform === 'win32'
        ? spawn('cmd.exe', ['/d', '/s', '/c', `pnpm start --port ${E2E_PORT}`], {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
            env: envInput,
          })
        : spawn('pnpm', ['start', '--port', String(E2E_PORT)], {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
            env: envInput,
          })
    serverChild = spawnedServer
    spawnedServer.stdout?.on('data', (chunk: Buffer) => serverLogs.push(chunk.toString('utf8')))
    spawnedServer.stderr?.on('data', (chunk: Buffer) => serverLogs.push(chunk.toString('utf8')))

    await waitForServerReady(E2E_APP_URL, spawnedServer, serverLogs)

    return async function globalTeardown() {
      await stopProcessTree(serverChild)
      await mockOllama?.close()
      await closeServerPools()
      await postgres.close()
      await fs.rm(portraitsDir, { recursive: true, force: true })
      await fs.rm(backupsDir, { recursive: true, force: true })
      await fs.rm(E2E_STATE_FILE, { force: true })
    }
  } catch (error) {
    await stopProcessTree(serverChild)
    await mockOllama?.close()
    await closeServerPools()
    await postgres.close()
    await fs.rm(portraitsDir, { recursive: true, force: true })
    await fs.rm(backupsDir, { recursive: true, force: true })
    await fs.rm(E2E_STATE_FILE, { force: true })
    throw error
  }
}
