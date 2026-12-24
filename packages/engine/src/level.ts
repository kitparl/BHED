import { cost, type Action, type Outcome, type MissTag } from './core.ts'
import { engine, type Board } from './registry.ts'

export const ENGINE_VERSION = 'bhed-1'
/** One checkpointed stage. Ordinary levels have one, combined levels two, bosses three or more. */
export interface Phase {
  readonly m: string
  readonly c: unknown
  /** Hard cap. Spending more than this many moves is a miss. */
  readonly limit?: number
  /** Third-depth hint: one worked sub-step, never the whole answer. */
  readonly hint?: { readonly do?: Action; readonly not?: Action }
}
export interface Puzzle {
  readonly id: string
  readonly version: number
  readonly phases: readonly Phase[]
  /** Total move budget for the third star, across all phases. */
  readonly par: number
}
export interface Play {
  readonly phase: number
  readonly board: Board
  readonly outcome: Outcome
  /** Moves spent in the current phase, and overall. */
  readonly moves: number
  readonly total: number
  readonly tag: MissTag | undefined
}
const phaseAt = (p: Puzzle, i: number): Phase => {
  const x = p.phases[i]
  if (!x) throw new RangeError('PHASE')
  return x
}
export function start(p: Puzzle, phase = 0): Play {
  const x = phaseAt(p, phase)
  const board = engine(x.m).open(x.c)
  return { phase, board, outcome: board.outcome, moves: 0, total: 0, tag: undefined }
}
export function play(p: Puzzle, s: Play, a: Action): Play {
  const x = phaseAt(p, s.phase)
  const board = s.board.step(a)
  const moves = s.moves + cost(a)
  const total = s.total + cost(a)
  const over =
    x.limit !== undefined && (moves > x.limit || (moves === x.limit && board.outcome === 'open' && !board.legal.some((q) => cost(q) === 0)))
  if (over && !(board.outcome === 'clear' && moves <= x.limit))
    return { phase: s.phase, board, outcome: 'miss', moves, total, tag: board.tag ?? 'BUDGET_EXCEEDED' }
  if (board.outcome === 'clear' && s.phase + 1 < p.phases.length) return { ...start(p, s.phase + 1), total }
  return { phase: s.phase, board, outcome: board.outcome, moves, total, tag: board.tag }
}
/** Every intermediate position. Replays and scrubbing read from this list, never from the clock. */
export function trace(p: Puzzle, actions: readonly Action[], phase = 0): Play[] {
  const out = [start(p, phase)]
  for (const a of actions) {
    const s = out[out.length - 1]
    if (!s) break
    out.push(play(p, s, a))
  }
  return out
}
export interface Verdict {
  readonly outcome: Outcome
  readonly moves: number
  readonly phase: number
  readonly tag: MissTag | undefined
  readonly spent: readonly number[]
}
export function judge(p: Puzzle, actions: readonly Action[], phase = 0): Verdict {
  const t = trace(p, actions, phase)
  const last = t[t.length - 1] ?? start(p, phase)
  // Moves per stage, so a boss resumed from a checkpoint still adds up honestly.
  const spent = p.phases.map(() => 0)
  t.forEach((s, i) => {
    const prev = t[i - 1]
    if (prev) spent[prev.phase] = (spent[prev.phase] ?? 0) + s.total - prev.total
  })
  return { outcome: last.outcome, moves: last.total, phase: last.phase, tag: last.tag, spent }
}
export function stars(p: Puzzle, v: Verdict, hints: number): 0 | 1 | 2 | 3 {
  if (v.outcome !== 'clear') return 0
  const unaided = hints === 0
  return unaided && v.moves <= p.par ? 3 : unaided || v.moves <= p.par ? 2 : 1
}

/** Checkpoint record for a round. `hints` is the deepest hint used in stages already cleared. */
export interface Checkpoint {
  readonly phase: number
  readonly spent: readonly number[]
  readonly hints: number
}
export const FRESH: Checkpoint = { phase: 0, spent: [], hints: 0 }
export interface Settled {
  readonly verdict: Verdict
  readonly next: Checkpoint
  readonly stars: 0 | 1 | 2 | 3
  readonly hints: number
  readonly moves: number
}
/**
 * Scores one attempt that starts at stage `from`. The browser and the server both call this, so a
 * boss resumed from a checkpoint adds up the same way everywhere. Starting again at stage 0 forgets earlier stages.
 */
export function settle(p: Puzzle, at: Checkpoint, from: number, actions: readonly Action[], hints: number): Settled {
  if (from > at.phase) throw new RangeError('PHASE')
  const base = from === 0 ? FRESH : { ...at, spent: at.spent.slice(0, from) }
  const v = judge(p, actions, from)
  const clear = v.outcome === 'clear'
  const aided = Math.max(base.hints, hints)
  const spent = [...base.spent, ...v.spent.slice(from, clear ? p.phases.length : v.phase)]
  const moves = spent.reduce((a, b) => a + b, 0)
  return {
    verdict: v,
    hints: aided,
    moves,
    stars: clear ? stars(p, { ...v, moves }, aided) : 0,
    next: clear ? FRESH : { phase: v.phase, spent, hints: v.phase > from ? aided : base.hints },
  }
}
