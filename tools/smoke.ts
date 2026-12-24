/** Checks a running release over the network: APP_URL, PUBLIC_ORIGIN, SMOKE_NAME, SMOKE_PASSWORD, and SMOKE_INVITE for a new account. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { AttemptResult, RoomTicket } from '@bhed/contracts'
import type { Action } from '@bhed/engine'
import { loadAll } from '@bhed/content/all'
import { Player } from './client.ts'

const env = (k: string): string => process.env[k] ?? assert.fail(`${k} is missing`)
const base = env('APP_URL')
const invite = process.env['SMOKE_INVITE']
const page = async (path: string): Promise<Response> => fetch(base + path, { signal: AbortSignal.timeout(10_000) })

for (let i = 0; (await page('/health/ready').catch(() => null))?.ok !== true; i++) {
  assert.ok(i < 60, 'The app never became ready')
  await new Promise((r) => setTimeout(r, 500))
}
assert.equal((await page('/health/live')).status, 200)
const home = await page('/')
assert.match(home.headers.get('content-security-policy') ?? '', /default-src 'self'.*frame-ancestors 'none'/)
const html = await home.text()
const script = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? assert.fail('No app script on the page')
assert.match((await page(script)).headers.get('cache-control') ?? '', /immutable/)
assert.equal((await page('/world/ghost')).status, 200)
for (const file of ['/sw.js', '/manifest.webmanifest']) assert.equal((await page(file)).status, 200, file)
for (const secret of ['/.env', '/package.json', '/main.js', '/packages/content/private/G.json'])
  assert.equal((await page(secret)).status, 404, secret)

const outsider = new Player(base, 'https://elsewhere.example')
assert.equal((await outsider.send('POST', '/login', { handle: 'x', password: 'y' })).status, 403, 'A foreign origin must be refused')
const me = new Player(base, env('PUBLIC_ORIGIN'))
assert.equal((await me.send('GET', '/me')).status, 401)
assert.equal(await me.enter(env('SMOKE_NAME'), env('SMOKE_PASSWORD'), invite), invite ? 201 : 200)

const level = (await loadAll()).get('G01') ?? assert.fail('G01')
const saved = JSON.parse(readFileSync(new URL('../packages/content/private/G.json', import.meta.url), 'utf8')) as Record<
  string,
  { witness: Action[] }[]
>
const actions = saved['G01']?.[0]?.witness ?? assert.fail('No solution')
const key = randomUUID()
const [a, b] = [1, 2].map(() => me.attempt<AttemptResult>('/campaign/G01/attempts', level.version, actions, key)) as [
  Promise<{ status: number; body: AttemptResult }>,
  Promise<{ status: number; body: AttemptResult }>,
]
const [first, again] = [await a, await b]
assert.equal(first.status, 200)
assert.deepEqual(again.body, first.body, 'A repeated request must return the stored result')
const xp = async (): Promise<unknown> => (await me.send<{ xp: unknown }>('GET', '/me')).body.xp
const before = await xp()
assert.ok(typeof before === 'number' && before > 0, 'Progress must be stored')
await me.attempt('/campaign/G01/attempts', level.version, actions)
assert.equal(await xp(), before, 'A level pays once')

const endless = await me.send<{ puzzle?: unknown }>('POST', '/runs', { mode: 'endless' })
assert.ok(endless.status < 300, 'The board generator must work')
const ticket = await me.send<RoomTicket>('POST', '/rooms', {})
const { ws, first: hello } = await me.live(ticket.body.room)
assert.equal(hello['t'], 'room')
ws.close()
console.log(`smoke passed (${invite ? 'new' : 'returning'} player, ${String(before)} XP)`)
