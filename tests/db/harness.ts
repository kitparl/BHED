import { randomUUID } from 'node:crypto'
import { ENGINE_VERSION, type Action, type Puzzle } from '@bhed/engine'
import { ALL_IDS } from '@bhed/content'
import { loadAll } from '@bhed/content/all'
import { shortcutMiss, solvePhase, wander } from '@bhed/solver'
import { buildApp } from '../../apps/server/src/app.ts'
import { issueInvite } from '../../apps/server/src/account.ts'
import { inlineBoards, type Boards } from '../../apps/server/src/boards.ts'
import type { Context } from '../../apps/server/src/context.ts'
import { createPool } from '../../apps/server/src/db.ts'

export const ORIGIN = 'https://bhed.test'
const SECRET = 'test-only-secret-test-only-secret-0000'
export const owner = createPool({ max: 2 })
const levels = await loadAll()
/** A Wednesday afternoon in India. Tests move this clock, never the real one. */
export const clock = { now: Date.UTC(2027, 0, 6, 9, 0, 0) }

export async function boot(o: { limits?: boolean; boards?: Boards; beat?: number } = {}) {
  const db = createPool({ user: 'bhed_app', password: process.env['APP_DB_PASSWORD'] ?? '', max: 10 })
  const cx: Context = { db, now: () => clock.now, levels, boards: o.boards ?? inlineBoards(), secret: SECRET }
  const app = await buildApp({
    cx,
    limits: o.limits ?? false,
    ...(o.beat ? { beat: o.beat } : {}),
    config: { production: true, port: 0, host: '127.0.0.1', origin: ORIGIN, secret: SECRET, publicDir: null, version: 'test' },
  })
  return {
    app,
    cx,
    close: async () => {
      await app.close()
      await db.end()
    },
  }
}
export type Booted = Awaited<ReturnType<typeof boot>>
export interface Reply<T> {
  status: number
  body: T
  headers: Record<string, unknown>
}

export class Client {
  cookie = ''
  csrf = ''
  private readonly b: Booted
  constructor(b: Booted) {
    this.b = b
  }
  async send<T = Record<string, unknown>>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply<T>> {
    const r = await this.b.app.inject({
      method,
      url: `/api/v1${path}`,
      headers: {
        origin: ORIGIN,
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(this.csrf ? { 'x-csrf-token': this.csrf } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { payload: body as object }),
    })
    const set = r.headers['set-cookie']
    if (typeof set === 'string') this.cookie = set.split(';')[0] ?? ''
    return { status: r.statusCode, body: r.json(), headers: r.headers }
  }
  async refresh(): Promise<this> {
    this.csrf = (await this.send<{ csrf: string }>('GET', '/me')).body.csrf
    return this
  }
  attempt<T = import('@bhed/contracts').AttemptResult>(
    path: string,
    actions: readonly Action[],
    o: { phase?: number; hints?: number; key?: string; version?: number } = {},
  ): Promise<Reply<T>> {
    return this.send<T>(
      'POST',
      path,
      { engineVersion: ENGINE_VERSION, version: o.version ?? 1, phase: o.phase ?? 0, hints: o.hints ?? 0, actions },
      { 'idempotency-key': o.key ?? randomUUID() },
    )
  }
  level(id: string, actions = win(id), o = {}) {
    return this.attempt(`/campaign/${id}/attempts`, actions, o)
  }
}
export const PASSWORD = 'correct horse battery'
let n = 0
export async function signUp(b: Booted, name = `player_${process.pid % 1000}_${++n}`): Promise<Client & { name: string }> {
  const { code } = await issueInvite(b.cx)
  const c = Object.assign(new Client(b), { name })
  const r = await c.send('POST', '/register', { handle: name, password: PASSWORD, invite: code, locale: 'hi-Latn' })
  if (r.status !== 201) throw new Error(`sign up failed ${r.status}`)
  await c.refresh()
  return c
}
/** Winning actions computed by the solver from the public board. */
export const solve = (p: Puzzle): Action[] => p.phases.flatMap((x) => [...(solvePhase(x.m, x.c)?.witness ?? [])])
export const lose = (p: Puzzle, phase = 0): Action[] => {
  const x = p.phases[phase]
  if (!x) throw new Error('phase')
  const naive = shortcutMiss(x)
  if (naive) return [...naive]
  for (let i = 0; i < 400; i++) {
    const w = wander(x, `lose-${i}`, 60)
    if (w.outcome === 'miss') return w.actions
  }
  throw new Error('no miss found')
}
export const get = (id: string): Puzzle => {
  const p = levels.get(id)
  if (!p) throw new Error(id)
  return p
}
export const win = (id: string): Action[] => solve(get(id))
/** Puts a player just before `level` without replaying everything. Uses the owner connection on purpose. */
export async function skipTo(name: string, level: string): Promise<void> {
  const ids = ALL_IDS.slice(0, ALL_IDS.indexOf(level))
  await owner.query(
    'INSERT INTO campaign_progress (user_id, level, stars, attempts, first_clear) SELECT u.id, l, 1, 1, now() FROM users u, unnest($2::text[]) l WHERE u.handle=$1 ON CONFLICT DO NOTHING',
    [name, ids],
  )
}
