import type { Pool, PoolClient } from 'pg'

export async function withTransaction<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  let destroyed = false
  try {
    await client.query('BEGIN')
    const result = await operation(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      destroyed = true
      client.release(true)
      throw new AggregateError([error, rollbackError], 'Database transaction and rollback failed.')
    }
    throw error
  } finally {
    // release(true) destroys the client after a rollback failure; avoid releasing
    // it again in that path, because pg treats a double release as an error.
    if (!destroyed) client.release()
  }
}
