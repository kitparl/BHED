/** Ten busy players and two open duels against a running test server for 20 seconds. Run: npm run check:load */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { RoomTicket } from '@bhed/contracts'
import type { Action } from '@bhed/engine'
import { loadAll } from '@bhed/content/all'
import { Player } from './client.ts'

const base = process.env['APP_URL'] ?? assert.fail('APP_URL')
const pid = process.env['APP_PID'] ?? assert.fail('APP_PID')
const levels = await loadAll()
const saved = JSON.parse(readFileSync('packages/content/private/G.json', 'utf8')) as Record<string, { witness: Action[] }[]>
const invite = (): string =>
  /code: (\S+)/.exec(execFileSync(process.execPath, ['apps/server/src/admin.ts', 'invite'], { encoding: 'utf8' }))?.[1] ?? ''
const memory = (): number => Math.round(Number(execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' })) / 1024)

const players = Array.from({ length: 10 }, () => new Player(base, base))
const codes = players.map(invite)
await Promise.all(
  players.map(async (p, i) =>
    assert.equal(await p.enter(`load_${randomBytes(5).toString('hex')}`, 'correct horse battery', codes[i]), 201),
  ),
)
for (const [a, b] of [
  [players[0], players[1]],
  [players[2], players[3]],
]) {
  const { room, code } = (await a?.send<RoomTicket>('POST', '/rooms', {}))?.body ?? assert.fail()
  await b?.send('POST', '/rooms/join', { code })
  for (const p of [a, b]) (await p?.live(room))?.ws.send(JSON.stringify({ t: 'ready' }))
}
const times = new Map<string, number[]>()
let bad = 0
const timed = async (name: string, run: () => Promise<{ status: number }>): Promise<void> => {
  const t = performance.now()
  if ((await run()).status >= 400) bad++
  times.set(name, [...(times.get(name) ?? []), performance.now() - t])
}
const start = memory()
let peak = start
const end = Date.now() + 20_000
await Promise.all(
  players.map(async (p) => {
    for (let n = 0; Date.now() < end; n++) {
      const id = `G0${(n % 4) + 1}`
      await timed('attempt', () => p.attempt(`/campaign/${id}/attempts`, levels.get(id)?.version ?? 0, saved[id]?.[0]?.witness ?? []))
      await timed('profile', () => p.send('GET', '/me'))
      if (n % 5 === 0) await timed('new board', () => p.send('POST', '/runs', { mode: n % 10 ? 'mystery' : 'endless' }))
      peak = Math.max(peak, memory())
      await new Promise((r) => setTimeout(r, 200))
    }
  }),
)
for (const [name, xs] of times) {
  xs.sort((a, b) => a - b)
  const at = (q: number): number => Math.round(xs[Math.floor((xs.length - 1) * q)] ?? 0)
  console.log(`${name}: ${xs.length} requests, median ${at(0.5)} ms, 95% within ${at(0.95)} ms, slowest ${at(1)} ms`)
}
console.log(`memory ${start} MiB at start, ${peak} MiB at most, ${bad} failed`)
assert.equal(bad, 0)
process.exit()
