import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { DuelView, RoomTicket } from '@bhed/contracts'
import type { Puzzle } from '@bhed/engine'
import { resetPassword } from '../../apps/server/src/account.ts'
import { Client, ORIGIN, boot, clock, lose, owner, signUp, solve, type Booted } from './harness.ts'

let b: Booted
let port = 0
const START = clock.now
beforeAll(async () => {
  b = await boot({ beat: 200 })
  await b.app.listen({ port: 0, host: '127.0.0.1' })
  port = (b.app.server.address() as AddressInfo).port
})
afterAll(async () => {
  clock.now = START
  await b.close()
})

type V = DuelView & { puzzle: Puzzle | null }
class Player {
  view: V | null = null
  errors: string[] = []
  closed = 0
  readonly raw: string[] = []
  readonly ws: WebSocket
  constructor(ws: WebSocket) {
    this.ws = ws
    ws.on('message', (d: Buffer) => {
      this.raw.push(d.toString())
      const m = JSON.parse(d.toString()) as { t: string; code?: string }
      if (m.t === 'room') this.view = m as unknown as V
      if (m.t === 'error') this.errors.push(m.code ?? '')
    })
    ws.on('close', (c) => {
      this.closed = c
    })
  }
  send(m: object): void {
    this.ws.send(JSON.stringify(m))
  }
  async until(ok: (v: V) => boolean): Promise<V> {
    return waitFor(() => (this.view && ok(this.view) ? this.view : null))
  }
}
async function waitFor<T>(f: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 400; i++) {
    const x = f()
    if (x) return x
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error('timed out waiting')
}
async function connect(c: Client, room: string): Promise<Player> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`, { headers: { cookie: c.cookie, origin: ORIGIN } })
  const p = new Player(ws)
  await new Promise((ok, no) => {
    ws.once('open', ok)
    ws.once('error', no)
  })
  p.send({ t: 'room', room })
  await p.until(() => true)
  return p
}
async function table() {
  const [x, y] = [await signUp(b), await signUp(b)]
  const made = (await x.send<RoomTicket>('POST', '/rooms')).body
  const joined = await y.send<RoomTicket>('POST', '/rooms/join', { code: (made.code ?? '').toLowerCase() })
  expect(joined.body.room).toBe(made.room)
  return { x, y, made, px: await connect(x, made.room), py: await connect(y, made.room) }
}
const pass = (ms: number, ...ps: Player[]): void => {
  clock.now += ms
  for (const p of ps) p.send({ t: 'sync' })
}

describe('live duel', () => {
  test('two people play three rounds, one drops and returns, results are stored', async () => {
    const { x, y, made, px, py } = await table()
    px.send({ t: 'ready' })
    py.send({ t: 'ready' })
    await px.until((v) => v.phase === 'countdown')
    pass(3_000, px)
    const first = await px.until((v) => v.phase === 'round')
    await py.until((v) => v.phase === 'round')
    expect(py.view?.puzzle).toEqual(first.puzzle)
    const op = randomUUID()
    const answer = { t: 'submit', round: 0, op, actions: solve(first.puzzle as Puzzle) }
    px.send(answer)
    px.send(answer)
    await px.until((v) => v.me.finished)
    await py.until((v) => v.rival?.finished === true)
    expect(py.view?.rival?.solved).toBe(0)
    expect(py.raw.join()).not.toContain(JSON.stringify(answer.actions))
    // The rival's connection drops and comes back inside the grace period.
    py.ws.terminate()
    await px.until((v) => v.rival?.online === false)
    const back = await connect(y, made.room)
    await px.until((v) => v.rival?.online === true)
    expect(back.view?.until).toBe(first.until)
    back.send({ t: 'submit', round: 0, op: randomUUID(), actions: lose(first.puzzle as Puzzle) })
    await back.until((v) => v.me.misses === 1)
    back.send({ t: 'submit', round: 0, op: randomUUID(), actions: answer.actions })
    await px.until((v) => v.phase === 'result')
    for (const round of [1, 2]) {
      pass(6_000, px)
      await px.until((v) => v.phase === 'countdown' && v.round === round)
      pass(3_000, px)
      const v = await px.until((q) => q.phase === 'round' && q.round === round)
      await back.until((q) => q.phase === 'round' && q.round === round)
      px.send({ t: 'submit', round, op: randomUUID(), actions: solve(v.puzzle as Puzzle) })
      if (round === 1) back.send({ t: 'submit', round, op: randomUUID(), actions: solve(v.puzzle as Puzzle) })
      else {
        await px.until((q) => q.me.finished)
        pass(90_000, px)
      }
      await px.until((q) => q.phase === 'result' && q.round === round)
    }
    pass(6_000, px)
    expect((await px.until((v) => v.phase === 'complete')).outcome).toBe('win')
    expect((await back.until((v) => v.phase === 'complete')).outcome).toBe('lose')
    const rows = await owner.query<{ round: number; solved: boolean }>(
      'SELECT round, solved FROM round_results WHERE room_id=$1 ORDER BY round',
      [made.room],
    )
    expect(rows.rows).toHaveLength(6)
    expect(rows.rows.filter((r) => r.solved)).toHaveLength(5)
    px.send({ t: 'ready' })
    back.send({ t: 'ready' })
    await px.until((v) => v.phase === 'countdown' && v.results.length === 0)
    expect((await x.send('GET', `/rooms/${made.room}`)).status).toBe(200)
    px.send({ t: 'leave' })
    await back.until((v) => v.phase === 'closed')
    px.ws.close()
    back.ws.close()
  })
  test('strangers, third players and foreign origins stay out', async () => {
    const { made, px, py } = await table()
    const z = await signUp(b)
    expect((await z.send('GET', `/rooms/${made.room}`)).status).toBe(404)
    expect((await z.send('POST', '/rooms/join', { code: made.code })).body['code']).toBe('full')
    expect((await z.send('POST', '/rooms/join', { code: 'ZZZZZZ' })).status).toBe(404)
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`, { headers: { cookie: z.cookie, origin: ORIGIN } })
    const p = new Player(ws)
    await new Promise((ok) => ws.once('open', ok))
    p.send({ t: 'room', room: made.room })
    await waitFor(() => p.errors.length)
    expect(p.errors[0]).toBe('missing')
    ws.send('not json')
    await waitFor(() => p.errors.length > 1)
    ws.close()
    const refused = async (headers: Record<string, string>): Promise<number> =>
      new Promise((done) => {
        const q = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`, { headers })
        q.on('unexpected-response', (_r, res) => {
          done(res.statusCode ?? 0)
          q.terminate()
        })
        q.on('error', () => undefined)
        q.on('open', () => {
          done(101)
        })
      })
    expect(await refused({ cookie: z.cookie, origin: 'https://evil.test' })).toBe(403)
    expect(await refused({ origin: ORIGIN })).toBe(401)
    px.ws.close()
    py.ws.close()
  })
  test('signing out closes the socket', async () => {
    const { x, px, py } = await table()
    await x.send('POST', '/logout')
    expect(await waitFor(() => px.closed)).toBe(4401)
    py.ws.close()
  })
  test('a password reset from the command line also ends open sockets', async () => {
    const { x, px, py } = await table()
    expect(await resetPassword(b.cx, x.name)).toMatch(/^[A-Z2-9]{16}$/)
    expect(await waitFor(() => px.closed)).toBe(4401)
    expect(py.closed).toBe(0)
    py.ws.close()
  })
  test('a room survives a server restart', async () => {
    const { x, made, px, py } = await table()
    px.send({ t: 'ready' })
    py.send({ t: 'ready' })
    await px.until((v) => v.phase === 'countdown')
    px.ws.terminate()
    py.ws.terminate()
    const other = await boot()
    try {
      const c = new Client(other)
      c.cookie = x.cookie
      expect((await c.send<DuelView>('GET', `/rooms/${made.room}`)).body).toMatchObject({ phase: 'countdown', round: 0 })
    } finally {
      await other.close()
    }
  })
})
