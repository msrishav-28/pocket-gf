import { runner } from 'node-pg-migrate'
import { fileURLToPath } from 'node:url'

export async function runMigrations(databaseUrl: string) {
  return runner({
    databaseUrl,
    dir: fileURLToPath(new URL('../../migrations/', import.meta.url)),
    migrationsTable: 'schema_migrations',
    direction: 'up',
    checkOrder: true,
    singleTransaction: true,
    log: () => { /* The CLI prints a count; migration SQL and connection values stay out of logs. */ },
  })
}
