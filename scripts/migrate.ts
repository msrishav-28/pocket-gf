import nextEnv from '@next/env'
import { readServerEnvironment, ConfigurationError } from '../lib/config/environment.ts'
import { runMigrations } from '../lib/data/migrations.ts'

try {
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')
  const config = readServerEnvironment(process.env)
  const migrations = await runMigrations(config.databaseDirectUrl)
  console.log(`Applied ${migrations.length} pending migration(s).`)
} catch (error) {
  console.error(error instanceof ConfigurationError ? error.message : 'Database migration failed. Verify the selected connection, permissions, and migration state; no connection values were logged.')
  process.exitCode = 1
}
