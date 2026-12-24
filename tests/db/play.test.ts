import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { DailyView, Me, RunView, ShadowView, BlitzView } from '@bhed/contracts'
import type { Puzzle } from '@bhed/engine'
import { Client, boot, clock, get, lose, owner, signUp, skipTo, solve, win, type Booted } from './harness.ts'

let b: Booted
const START = clock.now
beforeAll(async () => {
  b = await boot()
})
afterAll(async () => {
  clock.now = START
  await b.close()
})
const me = async (c: Client): Promise<Me> => (await c.send<Me>('GET', '/me')).body
const run = async (c: Client, body: object): Promise<RunView & { puzzle: Puzzle }> => {
  const r = await c.send<RunView & { puzzle: Puzzle }>('POST', '/runs', body)
  expect(r.status).toBe(200)
  return r.body
}

describe('campaign', () => {
  test('a clean first solve earns 20 XP once', async () => {
    const c = await signUp(b)
    const r = await c.level('G01')
    expect(r.body).toMatchObject({ outcome: 'clear', stars: 3, xp: 20 })
    expect(r.body.grants.map((g) => g.amount)).toEqual([10, 5, 5])
    const again = await c.level('G01')
    expect(again.body).toMatchObject({ outcome: 'clear', xp: 20, grants: [] })
  })
  test('a miss then a solve earns no first-try bonus, a hint drops the unaided one', async () => {
    const c = await signUp(b)
    const miss = await c.level('G01', lose(get('G01')))
    expect(miss.body).toMatchObject({ outcome: 'miss', stars: 0, xp: 0 })
    expect(miss.body.tag).toBe('WINDOW_EXPIRED')
    expect((await c.level('G01')).body.xp).toBe(15)
    const hinted = await c.level('G02', win('G02'), { hints: 2 })
    expect(hinted.body).toMatchObject({ stars: 2, xp: 25 })
    const better = await c.level('G02')
    expect(better.body).toMatchObject({ stars: 3, bestStars: 3, xp: 25 })
  })
  test('every world can be started at once, and only its first level', async () => {
    const c = await signUp(b)
    for (const w of ['N', 'U']) {
      expect((await c.level(`${w}02`)).status).toBe(403)
      expect((await c.level(`${w}01`)).status).toBe(200)
      expect((await c.level(`${w}02`)).status).toBe(200)
    }
  })
  test('locked levels, unfinished rounds, illegal moves and old versions are refused', async () => {
    const c = await signUp(b)
    expect((await c.level('G03')).status).toBe(403)
    expect((await c.level('G01', win('G01').slice(0, 1))).status).toBe(422)
    expect((await c.level('G01', [{ t: 'win' }])).status).toBe(422)
    expect((await c.level('G01', win('G01'), { version: 7 })).body).toMatchObject({ code: 'version' })
    expect(
      (
        await c.send(
          'POST',
          '/campaign/G01/attempts',
          { engineVersion: 'bhed-1', version: 1, phase: 0, hints: 0, actions: win('G01'), stars: 3 },
          { 'idempotency-key': randomUUID() },
        )
      ).status,
    ).toBe(400)
    expect(
      (await c.send('POST', '/campaign/G01/attempts', { engineVersion: 'bhed-1', version: 1, phase: 0, hints: 0, actions: win('G01') }))
        .status,
    ).toBe(400)
    expect((await me(c)).xp).toBe(0)
  })
  test('the same operation key returns the stored answer', async () => {
    const c = await signUp(b)
    const key = randomUUID()
    const first = await c.level('G01', win('G01'), { key })
    const again = await c.level('G01', win('G01'), { key })
    expect(again.body).toEqual(first.body)
    expect((await c.level('G01', lose(get('G01')), { key })).status).toBe(409)
    expect((await me(c)).stats.rounds).toBe(1)
  })
  test('twelve simultaneous boss clears pay once', async () => {
    const c = await signUp(b)
    await skipTo(c.name, 'G10')
    const key = randomUUID()
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => c.level('G10', win('G10'), i % 2 ? { key } : {})))
    expect(rs.every((r) => r.status === 200)).toBe(true)
    const total = (
      await owner.query<{ s: string }>('SELECT sum(r.amount) s FROM rewards r JOIN users u ON u.id=r.user_id WHERE u.handle=$1', [c.name])
    ).rows[0]?.s
    expect(Number(total)).toBe(40)
  })
  test('a boss resumes from its checkpoint and still adds every move', async () => {
    const c = await signUp(b)
    await skipTo(c.name, 'G10')
    const p = get('G10')
    const stage = (i: number) => solve({ ...p, phases: p.phases.slice(i, i + 1) })
    const missed = await c.level('G10', [...stage(0), ...lose(p, 1)])
    expect(missed.body).toMatchObject({ outcome: 'miss', phase: 1 })
    const r = await run(c, { mode: 'campaign', level: 'G10' })
    expect(r.phase).toBe(1)
    expect((await c.level('G10', stage(2), { phase: 2 })).status).toBe(422)
    const done = await c.level(
      'G10',
      p.phases.slice(1).flatMap((_, i) => stage(i + 1)),
      { phase: 1 },
    )
    expect(done.body).toMatchObject({ outcome: 'clear', stars: 3 })
    expect(done.body.grants.map((g) => g.type)).toEqual(['clear', 'unaided'])
  })
  test('drafts use revisions and stay private', async () => {
    const [x, y] = [await signUp(b), await signUp(b)]
    const r = await run(x, { mode: 'campaign', level: 'G01' })
    const draft = win('G01').slice(0, 1)
    const saved = await x.send<{ revision: number }>('PUT', `/runs/${r.id}/draft`, { revision: r.revision, phase: 0, actions: draft })
    expect(saved.body.revision).toBe(r.revision + 1)
    const stale = await x.send('PUT', `/runs/${r.id}/draft`, { revision: r.revision, phase: 0, actions: [] })
    expect(stale.body).toMatchObject({ code: 'stale', params: { revision: r.revision + 1, sent: r.revision } })
    expect((await run(x, { mode: 'campaign', level: 'G01' })).draft).toEqual(draft)
    for (const [m, path, body] of [
      ['GET', '', undefined],
      ['PUT', '/draft', { revision: 1, phase: 0, actions: [] }],
      ['POST', '/hints', { phase: 0, depth: 1 }],
    ] as const)
      expect((await y.send(m, `/runs/${r.id}${path}`, body)).status).toBe(404)
    expect((await y.attempt(`/runs/${r.id}/attempts`, win('G01'))).status).toBe(404)
  })
  test('a recorded hint counts even if the client forgets it', async () => {
    const c = await signUp(b)
    const r = await run(c, { mode: 'campaign', level: 'G01' })
    expect((await c.send('POST', `/runs/${r.id}/hints`, { phase: 0, depth: 2 })).body).toEqual({ asked: 2, key: 'clue.G01' })
    expect((await c.level('G01')).body.stars).toBe(2)
  })
  test('guest import replays everything and never pays twice', async () => {
    const c = await signUp(b)
    const rec = (level: string, o = {}) => ({ level, version: 1, hints: 0, tries: 0, actions: win(level), ...o })
    const records = [rec('G02', { tries: 2 }), rec('G01'), rec('G03', { actions: lose(get('G03')) }), rec('G04')]
    expect((await c.send('POST', '/guest-import', { records }, { 'idempotency-key': randomUUID() })).status).toBe(400)
    const r = await c.send('POST', '/guest-import', { consent: true, records }, { 'idempotency-key': randomUUID() })
    expect(r.body).toEqual({ added: ['G01', 'G02'], skipped: ['G03', 'G04'] })
    expect((await me(c)).xp).toBe(35)
    await c.send('POST', '/guest-import', { consent: true, records }, { 'idempotency-key': randomUUID() })
    expect((await me(c)).xp).toBe(35)
  })
})

describe('daily', () => {
  test('everyone gets the same frozen five, and midnight in India turns them into practice', async () => {
    const [x, y] = [await signUp(b), await signUp(b)]
    clock.now = Date.UTC(2027, 0, 10, 18, 29, 0) // 23:59 in India
    try {
      const [dx, dy] = await Promise.all([x.send<DailyView>('GET', '/daily'), y.send<DailyView>('GET', '/daily')])
      expect(dx.body.day).toBe('2027-01-10')
      expect(dx.body.puzzles).toHaveLength(5)
      expect(dx.body.puzzles).toEqual(dy.body.puzzles)
      expect(dx.body.endsAt - clock.now).toBe(60_000)
      const r = await run(x, { mode: 'daily', slot: 1 })
      expect(r.puzzle).toEqual(dx.body.puzzles[0])
      await x.send('PUT', `/runs/${r.id}/draft`, { revision: 0, phase: 0, actions: solve(r.puzzle).slice(0, 1) })
      clock.now += 120_000
      const next = await y.send<DailyView>('GET', '/daily')
      expect(next.body.day).toBe('2027-01-11')
      expect(next.body.puzzles).not.toEqual(dx.body.puzzles)
      expect((await x.send<RunView>('GET', `/runs/${r.id}`)).body.draft).toHaveLength(1)
      const late = await x.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))
      expect(late.body).toMatchObject({ outcome: 'clear', dailyDone: 0, grants: [] })
    } finally {
      clock.now = START
    }
  })
  test('five solves pay 15 XP once', async () => {
    const c = await signUp(b)
    for (let slot = 1; slot <= 5; slot++) {
      const r = await run(c, { mode: 'daily', slot })
      const a = await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))
      expect(a.body).toMatchObject({ outcome: 'clear', dailyDone: slot, xp: slot === 5 ? 15 : 0 })
    }
    const r = await run(c, { mode: 'daily', slot: 1 })
    expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body.xp).toBe(15)
    expect((await c.send<DailyView>('GET', '/daily')).body).toMatchObject({ solved: [1, 2, 3, 4, 5], complete: true })
  })
})

describe('shadow', () => {
  test('explains itself from a real earlier round, per account', async () => {
    const [x, y] = [await signUp(b), await signUp(b)]
    expect((await x.send<ShadowView>('GET', '/shadow')).body.pick).toMatchObject({ reason: 'neutral', past: null })
    for (const c of [x, y]) await skipTo(c.name, 'G12')
    const wrong = lose(get('G11'))
    await x.level('G11', wrong)
    const pick = (await x.send<ShadowView>('GET', '/shadow')).body.pick
    expect(pick).toMatchObject({ reason: 'miss', skill: 'windows', count: 1 })
    expect(pick.past?.actions).toEqual(wrong)
    expect((await y.send<ShadowView>('GET', '/shadow')).body.pick.reason).toBe('neutral')
    const r = await run(x, { mode: 'shadow' })
    expect(r.puzzle.phases[0]?.m).toBe('G03')
    // New evidence never changes an open board.
    await x.level('G12', lose(get('G12')))
    const same = await run(x, { mode: 'shadow' })
    expect(same.puzzle).toEqual(r.puzzle)
    expect((await x.send<ShadowView>('GET', '/shadow')).body.pick.count).toBe(1)
    expect((await x.send('DELETE', '/shadow')).status).toBe(200)
    expect((await x.send<ShadowView>('GET', '/shadow')).body.pick).toMatchObject({ reason: 'neutral', past: null })
    expect((await me(x)).progress.length).toBeGreaterThan(5)
  })
  test('the Sunday boss is one trio and pays once a week', async () => {
    const c = await signUp(b)
    await skipTo(c.name, 'G20')
    expect((await c.send('POST', '/runs', { mode: 'weekly' })).status).toBe(403)
    clock.now = Date.UTC(2027, 0, 9, 18, 31, 0) // Just past Sunday midnight in India
    try {
      const r = await run(c, { mode: 'weekly' })
      expect(r.puzzle.phases).toHaveLength(3)
      expect((await run(c, { mode: 'weekly' })).id).toBe(r.id)
      expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body.grants).toEqual([{ type: 'weekly', amount: 10 }])
      const again = await run(c, { mode: 'weekly' })
      expect(again.puzzle).toEqual(r.puzzle)
      expect((await c.attempt(`/runs/${again.id}/attempts`, solve(r.puzzle))).body.grants).toEqual([])
    } finally {
      clock.now = START
    }
  })
  test('the cross-world mix waits for all seven world bosses', async () => {
    const c = await signUp(b)
    const clear = (levels: string[]) =>
      owner.query(
        'INSERT INTO campaign_progress (user_id, level, stars) SELECT id, l, 1 FROM users, unnest($2::text[]) l WHERE handle=$1 ON CONFLICT DO NOTHING',
        [c.name, levels],
      )
    // The last world alone is not enough now that every world can be started first.
    await skipTo(c.name, 'U50')
    await owner.query("DELETE FROM campaign_progress WHERE level='G50' AND user_id=(SELECT id FROM users WHERE handle=$1)", [c.name])
    await clear(['U50'])
    expect((await c.send('POST', '/runs', { mode: 'mix' })).status).toBe(403)
    await clear(['G50'])
    const r = await run(c, { mode: 'mix' })
    expect(new Set(r.puzzle.phases.map((p) => p.m[0])).size).toBe(3)
    expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body.outcome).toBe('clear')
  })
})

describe('endless, mystery and blitz', () => {
  test('endless only uses learned mechanics and tracks the best run', async () => {
    const c = await signUp(b)
    expect((await c.send('POST', '/runs', { mode: 'endless', mechanic: 'U10' })).status).toBe(403)
    const seen = new Set<string>()
    for (let i = 1; i <= 3; i++) {
      const r = await run(c, { mode: 'endless', mechanic: 'G01' })
      seen.add(JSON.stringify(r.puzzle.phases))
      expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body).toMatchObject({ streak: i, xp: 0 })
    }
    expect(seen.size).toBe(3)
    const r = await run(c, { mode: 'endless', mechanic: 'G01' })
    expect((await c.attempt(`/runs/${r.id}/attempts`, lose(r.puzzle))).body.streak).toBe(0)
    expect((await me(c)).stats.endless).toBe(3)
  })
  test('mystery asks for a rule, then a prediction, and guests can practise it', async () => {
    const c = await signUp(b)
    const r = await run(c, { mode: 'mystery' })
    expect(r.puzzle.phases).toHaveLength(2)
    expect(r.puzzle.phases[0]?.m[0]).toBe('U')
    expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body.outcome).toBe('clear')
    const g = new Client(b)
    const one = await g.send<{ puzzle: Puzzle }>('GET', '/practice?mode=mystery&seed=abcdef-1')
    expect((await g.send('GET', '/practice?mode=mystery&seed=abcdef-1')).body).toEqual(one.body)
    expect((await g.send('GET', '/practice?mode=mystery&seed=x')).status).toBe(400)
  })
  test('blitz hides the first board, uses the server clock and ignores repeats', async () => {
    const c = await signUp(b)
    const s = (await c.send<BlitzView>('POST', '/blitz')).body
    expect(s.puzzle).toBeNull()
    try {
      clock.now += 3_000
      let v = (await c.send<BlitzView & { puzzle: Puzzle }>('GET', `/blitz/${s.id}`)).body
      const first = { index: 0, actions: solve(v.puzzle) }
      v = (await c.send<BlitzView & { puzzle: Puzzle }>('POST', `/blitz/${s.id}/answers`, first)).body
      expect(v).toMatchObject({ index: 1, score: 1, correct: true })
      expect((await c.send<BlitzView>('POST', `/blitz/${s.id}/answers`, first)).body).toMatchObject({ index: 1, score: 1, correct: null })
      v = (await c.send<BlitzView & { puzzle: Puzzle }>('POST', `/blitz/${s.id}/answers`, { index: 1, actions: null })).body
      expect(v).toMatchObject({ index: 2, score: 1 })
      v = (await c.send<BlitzView & { puzzle: Puzzle }>('POST', `/blitz/${s.id}/answers`, { index: 2, actions: lose(v.puzzle) })).body
      expect(v).toMatchObject({ index: 3, score: 1, correct: false })
      const last = solve(v.puzzle)
      clock.now += 60_000
      expect((await c.send<BlitzView>('POST', `/blitz/${s.id}/answers`, { index: 3, actions: last })).body).toMatchObject({
        over: true,
        score: 1,
        best: 1,
        puzzle: null,
      })
    } finally {
      clock.now = START
    }
    const y = await signUp(b)
    expect((await y.send('GET', `/blitz/${s.id}`)).status).toBe(404)
  })
  test('a broken generator falls back to curated boards', async () => {
    const x = await boot({ boards: { make: () => Promise.resolve(null), close: () => Promise.resolve() } })
    try {
      const c = await signUp(x)
      const r = await run(c, { mode: 'endless' })
      expect((await c.attempt(`/runs/${r.id}/attempts`, solve(r.puzzle))).body.outcome).toBe('clear')
    } finally {
      await x.close()
    }
  })
})
