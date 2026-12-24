import type { DuelPhase, DuelView } from '@bhed/contracts'
import type { Puzzle } from '@bhed/engine'

/** Pure room rules. Time always arrives as an argument, so every path can be tested without waiting. */
export const ROUNDS = 3
export const COUNTDOWN = 3_000
export const ROUND = 90_000
export const RESULT = 6_000
export const GRACE = 20_000
export interface Seat {
  readonly id: string
  readonly name: string
  readonly ready: boolean
  readonly lostAt: number | null
  readonly done: boolean
  readonly solvedNow: boolean
  readonly missesNow: number
  readonly solved: number
  readonly misses: number
}
export interface Room {
  readonly phase: DuelPhase
  readonly game: number
  readonly round: number
  readonly until: number | null
  readonly seats: readonly Seat[]
  readonly puzzles: readonly Puzzle[]
  readonly results: readonly (readonly boolean[])[]
  readonly seq: number
}
export type DuelEvent =
  | { readonly t: 'join'; readonly id: string; readonly name: string }
  | { readonly t: 'online' | 'offline' | 'leave'; readonly id: string }
  /** `puzzles` is required when this ready starts a game. */
  | { readonly t: 'ready'; readonly id: string; readonly puzzles: readonly Puzzle[] }
  | { readonly t: 'answer'; readonly id: string; readonly round: number; readonly clear: boolean }
  | { readonly t: 'tick' }

const CLEAN = { done: false, solvedNow: false, missesNow: 0 }
export const newRoom = (id: string, name: string): Room => ({
  phase: 'lobby',
  game: 0,
  round: 0,
  until: null,
  seats: [seat(id, name)],
  puzzles: [],
  results: [],
  seq: 1,
})
const seat = (id: string, name: string): Seat => ({ id, name, ready: false, lostAt: null, solved: 0, misses: 0, ...CLEAN })
const edit = (r: Room, id: string, f: (s: Seat) => Partial<Seat>): Room => ({
  ...r,
  seats: r.seats.map((s) => (s.id === id ? { ...s, ...f(s) } : s)),
})
/** Ends the round and keeps the score. Unsolved seats simply do not gain a point. */
const finish = (r: Room, now: number): Room => ({
  ...r,
  phase: 'result',
  until: now + RESULT,
  results: [...r.results, r.seats.map((s) => s.solvedNow)],
  seats: r.seats.map((s) => ({ ...s, done: true, solved: s.solved + (s.solvedNow ? 1 : 0), misses: s.misses + s.missesNow })),
})
const settleRound = (r: Room, now: number): Room => (r.phase === 'round' && r.seats.every((s) => s.done) ? finish(r, now) : r)

function advance(r: Room, now: number): Room {
  let x = r
  // A player away past the grace period gives up this round. The deadline itself never moves.
  if (x.phase === 'round')
    x = settleRound({ ...x, seats: x.seats.map((s) => (s.lostAt !== null && now - s.lostAt >= GRACE ? { ...s, done: true } : s)) }, now)
  if (x.until === null || now < x.until) return x
  if (x.phase === 'countdown') return { ...x, phase: 'round', until: x.until + ROUND, seats: x.seats.map((s) => ({ ...s, ...CLEAN })) }
  if (x.phase === 'round') return finish(x, now)
  if (x.phase === 'result')
    return x.round + 1 < ROUNDS
      ? { ...x, phase: 'countdown', round: x.round + 1, until: now + COUNTDOWN }
      : { ...x, phase: 'complete', until: null, seats: x.seats.map((s) => ({ ...s, ready: false })) }
  return x
}
function apply(r: Room, e: DuelEvent, now: number): Room {
  if (e.t === 'tick' || r.phase === 'closed') return r
  if (e.t === 'join')
    return r.seats.length < 2 && r.phase === 'lobby' && !r.seats.some((s) => s.id === e.id)
      ? { ...r, seats: [...r.seats, seat(e.id, e.name)] }
      : r
  if (!r.seats.some((s) => s.id === e.id)) return r
  switch (e.t) {
    case 'online':
      return edit(r, e.id, () => ({ lostAt: null }))
    case 'offline':
      return edit(r, e.id, (s) => ({ lostAt: s.lostAt ?? now, ready: r.phase === 'lobby' || r.phase === 'complete' ? false : s.ready }))
    case 'leave':
      return { ...r, phase: 'closed', until: null }
    case 'ready': {
      if (r.phase !== 'lobby' && r.phase !== 'complete') return r
      const x = edit(r, e.id, () => ({ ready: true }))
      if (x.seats.length < 2 || !x.seats.every((s) => s.ready && s.lostAt === null) || e.puzzles.length !== ROUNDS) return x
      return {
        ...x,
        phase: 'countdown',
        game: x.game + 1,
        round: 0,
        until: now + COUNTDOWN,
        puzzles: e.puzzles,
        results: [],
        seats: x.seats.map((s) => ({ ...s, solved: 0, misses: 0, ...CLEAN })),
      }
    }
    case 'answer': {
      const s = r.seats.find((q) => q.id === e.id)
      if (r.phase !== 'round' || e.round !== r.round || !s || s.done) return r
      return settleRound(
        edit(r, e.id, (q) => (e.clear ? { done: true, solvedNow: true } : { missesNow: q.missesNow + 1 })),
        now,
      )
    }
  }
}
/** Deadlines are applied before the event, so an answer that arrives late meets a finished round. */
export function reduce(r: Room, e: DuelEvent, now: number): Room {
  let x = r
  for (let i = 0; i < 20; i++) {
    const n = advance(x, now)
    if (n === x || JSON.stringify(n) === JSON.stringify(x)) break
    x = n
  }
  x = advance(apply(x, e, now), now)
  const { seq: _a, ...before } = r
  const { seq: _b, ...after } = x
  return JSON.stringify(before) === JSON.stringify(after) ? r : { ...x, seq: r.seq + 1 }
}
/** When the hub must look again, or null when only a player can move things on. */
export function wakeAt(r: Room): number | null {
  const times = [
    r.until,
    ...(r.phase === 'round' ? r.seats.map((s) => (s.lostAt !== null && !s.done ? s.lostAt + GRACE : null)) : []),
  ].filter((x) => x !== null)
  return times.length ? Math.min(...times) : null
}
export function viewFor(r: Room, room: string, userId: string, now: number): DuelView | null {
  const i = r.seats.findIndex((s) => s.id === userId)
  const me = r.seats[i]
  if (!me) return null
  const rival = r.seats[1 - i]
  const shown = r.phase !== 'round'
  const face = (s: Seat, own: boolean): DuelView['me'] => ({
    name: s.name,
    ready: s.ready,
    online: s.lostAt === null,
    finished: s.done,
    solved: s.solved,
    misses: own && !shown ? s.misses + s.missesNow : s.misses,
  })
  const score = rival ? me.solved - rival.solved || rival.misses - me.misses : 0
  return {
    t: 'room',
    room,
    seq: r.seq,
    serverTime: now,
    phase: r.phase,
    round: r.round,
    until: r.until,
    puzzle: r.phase === 'round' || r.phase === 'result' ? (r.puzzles[r.round] ?? null) : null,
    me: face(me, true),
    rival: rival ? face(rival, false) : null,
    results: r.results.map((x) => ({ me: x[i] ?? false, rival: x[1 - i] ?? false })),
    outcome: r.phase === 'complete' ? (score > 0 ? 'win' : score < 0 ? 'lose' : 'draw') : null,
  }
}
