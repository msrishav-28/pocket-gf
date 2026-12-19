import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { join, resolve, sep } from 'node:path'
import { mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { Pool } from 'pg'
import { z } from 'zod'

const execute = promisify(execFile)
const binariesSchema = z.object({ initdb: z.string(), pg_ctl: z.string() })

async function runPgCtl(command: string, args: string[], timeoutMs: number, serverLogPath: string): Promise<void> {
  // Use stdio: 'ignore' so pg_ctl start on Windows does not leave postgres.exe
  // holding open stdout/stderr pipe handles after pg_ctl itself exits.
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true })
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      rejectPromise(new Error(`pg_ctl timed out after ${timeoutMs}ms (see ${serverLogPath})`))
    }, timeoutMs)

    child.once('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      rejectPromise(error)
    })

    child.once('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code === 0) {
        resolvePromise()
      } else {
        rejectPromise(new Error(`pg_ctl exited with code ${code ?? 'null'} signal ${signal ?? 'null'} (see ${serverLogPath})`))
      }
    })
  })
}

async function availablePort(): Promise<number> {
  const socket = createServer()
  await new Promise<void>((done, fail) => { socket.once('error', fail); socket.listen(0, '127.0.0.1', () => done()) })
  const address = socket.address()
  if (!address || typeof address === 'string') throw new Error('Failed to allocate a fixture port')
  const port = address.port
  await new Promise<void>((done, fail) => socket.close((error) => error ? fail(error) : done()))
  return port
}

export async function createPostgresFixture() {
  if (process.getuid?.() === 0) throw new Error('Run PostgreSQL tests as a non-root user; this fixture never creates system users.')
  const platforms: Record<string, string> = { win32: 'windows', linux: 'linux', darwin: 'darwin' }
  const platform = platforms[process.platform]
  if (!platform) throw new Error('This platform has no supported PostgreSQL test binary')

  // Resolve the platform package without importing the lifecycle wrapper: its
  // Windows shutdown/exit hooks can leave the Node test worker waiting.
  const require = createRequire(import.meta.resolve('embedded-postgres'))
  const modulePath = require.resolve(`@embedded-postgres/${platform}-${process.arch}`)
  const binaries = binariesSchema.parse(await import(pathToFileURL(modulePath).href))
  const parent = resolve('.cache/db-fixtures')
  await mkdir(parent, { recursive: true })
  const directory = await mkdtemp(join(parent, 'integration-'))
  const assertOwnedDirectory = async () => {
    if (!(await realpath(directory)).startsWith((await realpath(parent)) + sep)) throw new Error('Fixture directory escaped its expected parent')
  }
  await assertOwnedDirectory()
  const data = join(directory, 'data')
  const serverLog = join(directory, 'server.log')
  const passwordFile = join(directory, 'password')
  const port = await availablePort()
  const password = randomBytes(32).toString('hex')
  const url = `postgresql://fixture_owner:${password}@127.0.0.1:${port}/postgres`
  let started = false
  let closed = false
  const pool = new Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 5000, query_timeout: 10000 })
  const options = { timeout: 120000, maxBuffer: 1024 * 1024, windowsHide: true }

  const stopCluster = async () => {
    await assertOwnedDirectory()
    await runPgCtl(binaries.pg_ctl, ['-D', data, '-m', 'fast', '-w', '-t', '60', 'stop'], 65_000, serverLog)
    started = false
  }

  try {
    await writeFile(passwordFile, password + '\n', { mode: 0o600 })
    try {
      await execute(binaries.initdb, ['-D', data, '--username=fixture_owner', '--auth=scram-sha-256', `--pwfile=${passwordFile}`, '--encoding=UTF8', '--locale=C'], options)
    } finally {
      await unlink(passwordFile)
    }
    await runPgCtl(binaries.pg_ctl, ['-D', data, '-l', serverLog, '-w', '-t', '60', '-o', `-h 127.0.0.1 -p ${port} -c timezone=UTC -c max_connections=20`, 'start'], 65_000, serverLog)
    started = true
    const result = await pool.query<{ version: string; encoding: string; timezone: string }>("SELECT version(), current_setting('server_encoding') AS encoding, current_setting('TimeZone') AS timezone")
    return {
      pool,
      url,
      server: result.rows[0],
      async close() {
        if (closed) return
        await pool.end()
        await stopCluster()
        await assertOwnedDirectory()
        await rm(directory, { recursive: true })
        closed = true
      },
    }
  } catch (error) {
    await pool.end()
    // pg_ctl may have started the process before reporting a later failure.
    let pidExists = false
    try { await readFile(join(data, 'postmaster.pid')); pidExists = true } catch (readError) {
      if (!(readError instanceof Error && 'code' in readError && readError.code === 'ENOENT')) throw readError
    }
    if (started || pidExists) await stopCluster()
    await assertOwnedDirectory()
    await rm(directory, { recursive: true })
    throw error
  }
}

export type PostgresFixture = Awaited<ReturnType<typeof createPostgresFixture>>
