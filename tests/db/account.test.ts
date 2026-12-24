import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { issueInvite, resetPassword } from '../../apps/server/src/account.ts'
import { MIGRATIONS } from '../../apps/server/src/migrations.ts'
import { migrate } from '../../apps/server/src/db.ts'
import { cleanup } from '../../apps/server/src/cleanup.ts'
import { Client, PASSWORD, boot, clock, owner, signUp, type Booted } from './harness.ts'

let b: Booted
beforeAll(async () => {
  b = await boot()
})
afterAll(async () => {
  await b.close()
})

describe('schema', () => {
  test('migrating again changes nothing and an edited migration is refused', async () => {
    await migrate({}, process.env['APP_DB_PASSWORD'] ?? '')
    expect((await owner.query('SELECT id FROM schema_migrations')).rowCount).toBe(MIGRATIONS.length)
    await owner.query("UPDATE schema_migrations SET checksum='x' WHERE id=1")
    await expect(migrate({}, process.env['APP_DB_PASSWORD'] ?? '')).rejects.toThrow('edited after release')
    const { createHash } = await import('node:crypto')
    await owner.query('UPDATE schema_migrations SET checksum=$1 WHERE id=1', [
      createHash('sha256')
        .update(MIGRATIONS[0]?.sql ?? '')
        .digest('hex'),
    ])
    await migrate({}, process.env['APP_DB_PASSWORD'] ?? '')
  })
  test('the runtime role cannot change the schema or the migration record', async () => {
    await expect(b.cx.db.query('CREATE TABLE sneaky (id int)')).rejects.toThrow('permission denied')
    await expect(b.cx.db.query('DROP TABLE users')).rejects.toThrow('must be owner')
    await expect(b.cx.db.query("INSERT INTO schema_migrations (id, checksum) VALUES (99,'x')")).rejects.toThrow('permission denied')
  })
  test('every foreign key has an index', async () => {
    const r = await owner.query(`SELECT c.conrelid::regclass AS t, c.conname FROM pg_constraint c WHERE c.contype='f' AND NOT EXISTS
      (SELECT 1 FROM pg_index i WHERE i.indrelid=c.conrelid AND i.indkey[0]=c.conkey[1])`)
    expect(r.rows).toEqual([])
  })
})

describe('accounts', () => {
  test('health reports liveness and schema readiness', async () => {
    expect((await b.app.inject('/health/live')).statusCode).toBe(200)
    const r = await b.app.inject('/health/ready')
    expect(r.statusCode).toBe(200)
    expect(r.headers['cache-control']).toBe('no-store')
  })
  test('an invitation works once and refusals look the same', async () => {
    const { code } = await issueInvite(b.cx)
    const body = { handle: 'Invited_1', password: PASSWORD, invite: code, locale: 'en' }
    const first = await new Client(b).send('POST', '/register', body)
    expect(first.status).toBe(201)
    const cookie = String(first.headers['set-cookie'])
    for (const part of ['__Host-bhed=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(cookie).toContain(part)
    expect(cookie).not.toContain('Domain')
    const reused = await new Client(b).send('POST', '/register', { ...body, handle: 'Invited_2' })
    const { code: fresh } = await issueInvite(b.cx)
    const taken = await new Client(b).send('POST', '/register', { ...body, handle: 'INVITED_1', invite: fresh })
    expect([reused.status, reused.body['code']]).toEqual([403, 'signup'])
    expect([taken.status, taken.body['code']]).toEqual([403, 'signup'])
    const { code: old } = await issueInvite(b.cx, -1)
    expect((await new Client(b).send('POST', '/register', { ...body, handle: 'Invited_3', invite: old })).status).toBe(403)
  })
  test('secrets are never stored in the clear', async () => {
    const c = await signUp(b)
    const u = (await owner.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE handle=$1', [c.name])).rows[0]
    expect(u?.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    const token = c.cookie.split('=')[1] ?? ''
    expect((await owner.query('SELECT 1 FROM sessions WHERE token_hash=$1', [token])).rowCount).toBe(0)
  })
  test('sign-in rotates the session, sign-out ends it', async () => {
    const c = await signUp(b)
    const before = c.cookie
    expect((await c.send('POST', '/login', { handle: c.name.toUpperCase(), password: PASSWORD })).status).toBe(200)
    expect(c.cookie).not.toBe(before)
    const stale = new Client(b)
    stale.cookie = before
    expect((await stale.send('GET', '/me')).status).toBe(401)
    await c.refresh()
    const live = c.cookie
    expect((await c.send('POST', '/logout')).status).toBe(200)
    stale.cookie = live
    expect((await stale.send('GET', '/me')).body['code']).toBe('expired')
  })
  test('sessions expire', async () => {
    const c = await signUp(b)
    const now = clock.now
    clock.now += 31 * 86_400_000
    try {
      expect((await c.send('GET', '/me')).status).toBe(401)
      await cleanup(b.cx)
    } finally {
      clock.now = now
    }
  })
  test('old rounds keep their result but not their moves', async () => {
    const c = await signUp(b)
    await c.level('G01')
    const moves = async (): Promise<unknown> =>
      (await owner.query('SELECT a.actions, a.outcome FROM attempts a JOIN users u ON u.id=a.user_id WHERE u.handle=$1', [c.name])).rows
    const before = await moves()
    await cleanup(b.cx)
    expect(await moves()).toEqual(before)
    await cleanup({ db: b.cx.db, now: () => clock.now + 91 * 86_400_000 })
    expect(await moves()).toEqual([{ actions: [], outcome: 'clear' }])
  })
  test('wrong passwords and unknown names answer alike, then slow down', async () => {
    const c = await signUp(b)
    const x = new Client(b)
    const wrong = await x.send('POST', '/login', { handle: c.name, password: 'nope nope nope' })
    const nobody = await x.send('POST', '/login', { handle: 'nobody_here', password: 'nope nope nope' })
    expect([wrong.status, wrong.body['code'], wrong.body['messageKey']]).toEqual([
      nobody.status,
      nobody.body['code'],
      nobody.body['messageKey'],
    ])
    for (let i = 0; i < 9; i++) await x.send('POST', '/login', { handle: c.name, password: 'nope nope nope' })
    const slow = await x.send('POST', '/login', { handle: c.name, password: PASSWORD })
    expect(slow.status).toBe(429)
    expect(Number(slow.headers['retry-after'])).toBeGreaterThan(0)
  })
  test('writes need our origin and the CSRF token', async () => {
    const c = await signUp(b)
    expect((await c.send('PATCH', '/me/preferences', { locale: 'en' }, { origin: 'https://evil.test' })).status).toBe(403)
    expect((await c.send('PATCH', '/me/preferences', { locale: 'en' }, { 'x-csrf-token': 'x' })).status).toBe(403)
    expect((await c.send('PATCH', '/me/preferences', { locale: 'en' })).body['locale']).toBe('en')
    expect((await c.send('PATCH', '/me/preferences', { locale: 'fr' })).status).toBe(400)
    expect((await c.send('PATCH', '/me/preferences', { admin: true })).status).toBe(400)
  })
  test('preferences belong to one account', async () => {
    const [x, y] = [await signUp(b), await signUp(b)]
    await x.send('PATCH', '/me/preferences', { locale: 'en', contrast: true })
    const read = async (c: Client) => (await c.send<{ preferences: { locale: string; contrast: boolean } }>('GET', '/me')).body.preferences
    expect(await read(x)).toMatchObject({ locale: 'en', contrast: true })
    expect(await read(y)).toMatchObject({ locale: 'hi-Latn', contrast: false })
  })
  test('operator password reset signs every device out', async () => {
    const c = await signUp(b)
    const fresh = await resetPassword(b.cx, c.name)
    expect((await c.send('GET', '/me')).status).toBe(401)
    expect((await new Client(b).send('POST', '/login', { handle: c.name, password: PASSWORD })).status).toBe(401)
    expect((await new Client(b).send('POST', '/login', { handle: c.name, password: fresh ?? '' })).status).toBe(200)
    expect(await resetPassword(b.cx, 'nobody_here')).toBeNull()
  })
  test('export holds only my data, delete removes all of it', async () => {
    const [x, y] = [await signUp(b), await signUp(b)]
    await x.level('G01')
    await y.level('G01')
    const file = await x.send('GET', '/me/export')
    const text = JSON.stringify(file.body)
    expect(text).toContain(x.name)
    expect(text).not.toContain(y.name)
    expect(text).not.toMatch(/password|argon2|token_hash|csrf/)
    expect((file.body['attempts'] as unknown[]).length).toBe(1)
    expect((await x.send('DELETE', '/me', { password: 'wrong wrong', confirm: true })).status).toBe(401)
    expect((await x.send('DELETE', '/me', { password: PASSWORD })).status).toBe(400)
    const id = (await owner.query<{ id: string }>('SELECT id FROM users WHERE handle=$1', [x.name])).rows[0]?.id
    expect((await x.send('DELETE', '/me', { password: PASSWORD, confirm: true })).status).toBe(200)
    for (const t of ['sessions', 'preferences', 'campaign_progress', 'runs', 'attempts', 'operations', 'rewards', 'skill_history'])
      expect((await owner.query(`SELECT 1 FROM ${t} WHERE user_id=$1`, [id])).rowCount, t).toBe(0)
    expect((await y.send('GET', '/me')).status).toBe(200)
  })
  test('errors carry a key and an ID, never internals', async () => {
    const r = await new Client(b).send('GET', '/nope')
    expect(r.body).toMatchObject({ code: 'missing', messageKey: 'err.missing', retryable: false })
    const bad = await b.app.inject({
      method: 'POST',
      url: '/api/v1/login',
      headers: { origin: 'https://bhed.test', 'content-type': 'application/json' },
      payload: '{oops',
    })
    expect(bad.statusCode).toBe(400)
    expect(bad.body).not.toMatch(/at |stack|Unexpected/)
  })
  test('security headers', async () => {
    const r = await b.app.inject('/api/v1/daily')
    expect(r.headers['content-security-policy']).toContain("script-src 'self'")
    expect(r.headers['content-security-policy']).not.toContain('unsafe')
    expect(r.headers['x-content-type-options']).toBe('nosniff')
    expect(r.headers['access-control-allow-origin']).toBeUndefined()
  })
})
test('per-address limits answer with a wait time', async () => {
  const x = await boot({ limits: true })
  try {
    const c = new Client(x)
    let last = 0
    let wait: unknown
    for (let i = 0; i < 14; i++) {
      const r = await c.send('POST', '/login', { handle: `ghost_${i}`, password: 'nope nope nope' })
      last = r.status
      wait = r.headers['retry-after']
    }
    expect(last).toBe(429)
    expect(Number(wait)).toBeGreaterThan(0)
  } finally {
    await x.close()
  }
})
