import { describe, expect, test } from 'vitest'
import { COUNTDOWN, GRACE, RESULT, ROUND, newRoom, reduce, viewFor, wakeAt, type DuelEvent, type Room } from '../../apps/server/src/duel.ts'
import { loadAll } from '@bhed/content/all'

const levels = await loadAll()
const puzzles = ['G01', 'N01', 'P01'].map((id) => {
  const p = levels.get(id)
  if (!p) throw new Error(id)
  return p
})
const T = 1_000_000
const play = (r: Room, ...es: [DuelEvent, number][]): Room => es.reduce((x, [e, at]) => reduce(x, e, at), r)
const ready = (id: string): DuelEvent => ({ t: 'ready', id, puzzles })
const answer = (id: string, round: number, clear = true): DuelEvent => ({ t: 'answer', id, round, clear })
const pair = (): Room => play(newRoom('a', 'Asha'), [{ t: 'join', id: 'b', name: 'Bir' }, T])
const started = (): Room => play(pair(), [ready('a'), T], [ready('b'), T], [{ t: 'tick' }, T + COUNTDOWN])

describe('private duel', () => {
  test('starts only when two players are ready, and hides the board until then', () => {
    const one = play(newRoom('a', 'Asha'), [ready('a'), T])
    expect(one.phase).toBe('lobby')
    const both = play(pair(), [ready('a'), T], [ready('b'), T])
    expect(both.phase).toBe('countdown')
    expect(viewFor(both, 'r', 'a', T)?.puzzle).toBeNull()
    expect(wakeAt(both)).toBe(T + COUNTDOWN)
    expect(viewFor(started(), 'r', 'a', T + COUNTDOWN)?.puzzle).toEqual(puzzles[0])
  })
  test('a third player and strangers change nothing', () => {
    const r = pair()
    expect(reduce(r, { t: 'join', id: 'c', name: 'Chotu' }, T)).toBe(r)
    expect(reduce(r, ready('c'), T)).toBe(r)
    expect(viewFor(r, 'r', 'c', T)).toBeNull()
  })
  test('early, repeated and wrong-round answers are ignored', () => {
    const r = pair()
    expect(reduce(r, answer('a', 0), T)).toBe(r)
    const s = started()
    expect(reduce(s, answer('a', 1), T + COUNTDOWN + 1)).toBe(s)
    const done = reduce(s, answer('a', 0), T + COUNTDOWN + 1)
    expect(reduce(done, answer('a', 0), T + COUNTDOWN + 2)).toBe(done)
  })
  test('a rival sees that I finished, never how I did', () => {
    const t = T + COUNTDOWN + 5
    const r = play(started(), [answer('a', 0, false), t], [answer('a', 0), t])
    const v = viewFor(r, 'r', 'b', t)
    expect(v?.rival).toMatchObject({ finished: true, solved: 0, misses: 0 })
    expect(viewFor(r, 'r', 'a', t)?.me.misses).toBe(1)
  })
  test('the round ends early when both finish, and at the deadline otherwise', () => {
    const t = T + COUNTDOWN + 5
    expect(play(started(), [answer('a', 0), t], [answer('b', 0), t]).phase).toBe('result')
    const late = reduce(started(), answer('a', 0), T + COUNTDOWN + ROUND)
    expect(late.phase).toBe('result')
    expect(late.results).toEqual([[false, false]])
  })
  const game = (moves: (round: number, r: Room, t: number) => Room): Room => {
    let r = started()
    let t = T + COUNTDOWN
    for (let i = 0; i < 3; i++) {
      r = moves(i, r, t + 10)
      if (r.phase === 'round') r = reduce(r, { t: 'tick' }, t + ROUND)
      const end = r.until ?? 0
      r = reduce(r, { t: 'tick' }, end)
      t = r.until ?? end
      r = reduce(r, { t: 'tick' }, t)
    }
    return r
  }
  test('most solved wins', () => {
    const r = game((i, x, t) => play(x, [answer('a', i), t], ...(i === 0 ? [[answer('b', i), t] as [DuelEvent, number]] : [])))
    expect(r.phase).toBe('complete')
    expect(viewFor(r, 'r', 'a', 0)).toMatchObject({ outcome: 'win', me: { solved: 3 }, rival: { solved: 1 } })
    expect(viewFor(r, 'r', 'b', 0)?.outcome).toBe('lose')
  })
  test('fewer misses breaks a tie, otherwise it is a draw', () => {
    const tie = game((i, x, t) =>
      play(x, ...(i === 1 ? [[answer('b', i, false), t] as [DuelEvent, number]] : []), [answer('a', i), t], [answer('b', i), t]),
    )
    expect(viewFor(tie, 'r', 'a', 0)?.outcome).toBe('win')
    expect(
      viewFor(
        game((_i, x) => x),
        'r',
        'a',
        0,
      )?.outcome,
    ).toBe('draw')
  })
  test('a short drop is forgiven, a long one forfeits only this round, and the deadline never moves', () => {
    const t = T + COUNTDOWN
    const gone = reduce(started(), { t: 'offline', id: 'b' }, t + 1_000)
    expect(gone.until).toBe(t + ROUND)
    const back = play(gone, [{ t: 'online', id: 'b' }, t + 1_000 + GRACE - 1], [{ t: 'tick' }, t + 1_000 + GRACE + 5])
    expect(back.seats[1]?.done).toBe(false)
    expect(back.until).toBe(t + ROUND)
    expect(wakeAt(gone)).toBe(t + 1_000 + GRACE)
    const lost = reduce(gone, { t: 'tick' }, t + 1_000 + GRACE)
    expect(lost.seats[1]?.done).toBe(true)
    const won = reduce(lost, answer('a', 0), t + 30_000)
    expect(won.results).toEqual([[true, false]])
    const next = reduce(reduce(won, { t: 'online', id: 'b' }, t + 31_000), { t: 'tick' }, t + 30_000 + RESULT)
    expect(next.phase).toBe('countdown')
  })
  test('leaving closes the room', () => {
    const r = reduce(started(), { t: 'leave', id: 'a' }, T + COUNTDOWN)
    expect(r.phase).toBe('closed')
    expect(reduce(r, ready('b'), T)).toBe(r)
  })
  test('a rematch starts a clean game', () => {
    const over = game((i, x, t) => play(x, [answer('a', i), t]))
    const again = play(over, [ready('a'), T * 2], [ready('b'), T * 2])
    expect(again).toMatchObject({ phase: 'countdown', game: 2, round: 0, results: [] })
    expect(again.seats.every((s) => s.solved === 0)).toBe(true)
  })
  test('sequence numbers only move when something changed', () => {
    const r = started()
    expect(reduce(r, { t: 'tick' }, T + COUNTDOWN + 1)).toBe(r)
    expect(reduce(r, answer('a', 0), T + COUNTDOWN + 1).seq).toBe(r.seq + 1)
  })
})
