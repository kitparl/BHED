import { createHash } from 'node:crypto'
import pg from 'pg'
import { MIGRATIONS, SCHEMA_VERSION } from './migrations.ts'

// Dates stay as YYYY-MM-DD strings. A JS Date would silently shift them across time zones.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v)
export type Db = pg.Pool
export type Tx = pg.PoolClient
export const createPool = (config: pg.PoolConfig = {}): Db => {
  const pool = new pg.Pool({ max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000, statement_timeout: 10_000, ...config })
  // An idle connection can drop when the database restarts. The pool replaces it on next use.
  pool.on('error', () => undefined)
  return pool
}

const TRANSIENT = new Set(['40001', '40P01'])
/** Runs `work` in one transaction. Deadlocks and serialization failures retry a bounded number of times. */
export async function tx<T>(db: Db, work: (t: Tx) => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    const c = await db.connect()
    let broken = false
    try {
      await c.query('BEGIN')
      const out = await work(c)
      await c.query('COMMIT')
      return out
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {
        broken = true
      })
      if (tries < 3 && e instanceof pg.DatabaseError && TRANSIENT.has(e.code ?? '')) continue
      throw e
    } finally {
      c.release(broken)
    }
  }
}

const checksum = (sql: string): string => createHash('sha256').update(sql).digest('hex')
/** Applies pending migrations as the schema owner, then reconciles the least-privilege runtime role. */
export async function migrate(owner: pg.ClientConfig, appPassword: string, log: (line: string) => void = () => undefined): Promise<void> {
  if (appPassword.length < 16) throw new Error('APP_DB_PASSWORD must be at least 16 characters')
  const c = new pg.Client(owner)
  await c.connect()
  try {
    await c.query('SELECT pg_advisory_lock(727433)')
    await c.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (id integer PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    const done = new Map(
      (await c.query<{ id: number; checksum: string }>('SELECT id, checksum FROM schema_migrations')).rows.map((r) => [r.id, r.checksum]),
    )
    for (const m of MIGRATIONS) {
      const sum = checksum(m.sql)
      const had = done.get(m.id)
      if (had !== undefined) {
        if (had !== sum) throw new Error(`Migration ${m.id} was edited after release`)
        continue
      }
      await c.query('BEGIN')
      try {
        await c.query(m.sql)
        await c.query('INSERT INTO schema_migrations (id, checksum) VALUES ($1, $2)', [m.id, sum])
        await c.query('COMMIT')
      } catch (e) {
        await c.query('ROLLBACK')
        throw e
      }
      log(`Applied migration ${m.id}`)
    }
    // Utility statements take no bind parameters, so the server quotes the password itself.
    const exists = (await c.query("SELECT 1 FROM pg_roles WHERE rolname = 'bhed_app'")).rowCount
    const ddl = await c.query<{ sql: string }>(
      `SELECT format('${exists ? 'ALTER' : 'CREATE'} ROLE bhed_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', $1::text) AS sql`,
      [appPassword],
    )
    await c.query(ddl.rows[0]?.sql ?? '')
    const name = (await c.query<{ d: string }>('SELECT quote_ident(current_database()) AS d')).rows[0]?.d ?? ''
    await c.query(`REVOKE ALL ON DATABASE ${name} FROM PUBLIC; GRANT CONNECT ON DATABASE ${name} TO bhed_app;
      REVOKE ALL ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO bhed_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bhed_app;
      REVOKE INSERT, UPDATE, DELETE ON schema_migrations FROM bhed_app`)
    log(`Schema ready at version ${SCHEMA_VERSION}`)
  } finally {
    await c.end()
  }
}
/** Newer schemas are fine: migrations are additive, so an older image keeps working after a rollback. */
export async function ready(db: Db): Promise<boolean> {
  try {
    const r = await db.query<{ v: number | null }>('SELECT max(id) AS v FROM schema_migrations')
    return (r.rows[0]?.v ?? 0) >= SCHEMA_VERSION
  } catch {
    return false
  }
}
