/**
 * Pure puzzle contract. No clocks, DOM, network, locale or global randomness here.
 * Every mechanic enumerates its legal actions, so legality, keyboard access and the
 * exhaustive solver all share one definition and cannot drift apart.
 */
export type Outcome = 'open' | 'miss' | 'clear'

/** The only shape that ever crosses the network. Legality is decided by membership in `actions`. */
export interface Action {
  readonly t: string
  readonly a?: number
  readonly b?: number
}

/** Text is always a key plus parameters. Nested messages and lists are allowed, markup is not. */
export type Param = string | number | Msg | readonly Msg[]
export interface Msg {
  readonly k: string
  readonly p?: Readonly<Record<string, Param>>
}
export const msg = (k: string, p?: Readonly<Record<string, Param>>): Msg => (p ? { k, p } : { k })

/** Position in a five-level arc. Combined and boss encounters chain these four. */
export type Variant = 'D' | 'R' | 'T' | 'O'
export type Tier = 0 | 1 | 2 | 3 | 4
export const VARIANTS: readonly Variant[] = ['D', 'R', 'T', 'O']

export interface Mechanic<C, S> {
  readonly id: string
  /** Rejects anything that is not a well-formed config. Content and network configs both pass here. */
  check(raw: unknown): C
  initial(c: C): S
  actions(c: C, s: S): readonly Action[]
  step(c: C, s: S, a: Action): S
  outcome(c: C, s: S): Outcome
  /** `held` is UI-only selection, never part of the attempt. */
  view(c: C, s: S, held?: number): View
  /** Identifies a miss the engine can actually prove. Absent means "unspecified". */
  missTag?(c: C, s: S): MissTag | undefined
  /** Candidate configs. The solver decides whether one is good enough to be shown. */
  generate(r: Rng, tier: Tier, v: Variant): C | null
  /** The natural shortcut. Trap levels are only accepted when this misses. */
  naive?(c: C): readonly Action[]
  /** Constructive witness of provably minimal cost, for state spaces too wide to search. */
  solve?(c: C): readonly Action[]
}

export const MISS_TAGS = [
  'WINDOW_EXPIRED',
  'MEDIAN_TIE',
  'DUPLICATE_IGNORED',
  'CARRY_MISSED',
  'ROTATION_REFLECTED',
  'UNSUPPORTED_INFERENCE',
  'DELAY_IGNORED',
  'ORDER_REVERSED',
  'PROBE_REDUNDANT',
  'BUDGET_EXCEEDED',
  'CONSTRAINT_BROKEN',
  'RECALL_SLIP',
] as const
export type MissTag = (typeof MISS_TAGS)[number]

/** Actions that explore or confirm without spending a move. */
const FREE = new Set(['go', 'hide', 'try'])
/** Undo never crosses these. Taking back an experiment or a hidden study card would give away information. */
const REVEALS = new Set(['hide', 'probe'])
export const reveals = (a: Action): boolean => REVEALS.has(a.t)
export const cost = (a: Action): number => (FREE.has(a.t) ? 0 : 1)
export const act = (t: string, a?: number, b?: number): Action => (a === undefined ? { t } : b === undefined ? { t, a } : { t, a, b })
export const GO = act('go')
export const same = (x: Action, y: Action): boolean => x.t === y.t && x.a === y.a && x.b === y.b

export class ConfigError extends Error {
  constructor(what: string) {
    super(`Invalid puzzle config: ${what}`)
    this.name = 'ConfigError'
  }
}
export class IllegalAction extends Error {
  constructor() {
    super('ILLEGAL_ACTION')
    this.name = 'IllegalAction'
  }
}

// ---------------------------------------------------------------- randomness

export interface Rng {
  int(min: number, max: number): number
  pick<T>(xs: readonly T[]): T
  shuffle<T>(xs: readonly T[]): T[]
  chance(p: number): boolean
}
/** FNV-1a into mulberry32. Integer math only, so the stream is identical in every browser. */
export function hash32(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}
export function rng(seed: string): Rng {
  let a = hash32(seed)
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
  const int = (min: number, max: number): number => min + (next() % (max - min + 1))
  return {
    int,
    pick: (xs) => at(xs, int(0, xs.length - 1)),
    shuffle: (xs) => {
      const out = [...xs]
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i)
        const x = at(out, i)
        out[i] = at(out, j)
        out[j] = x
      }
      return out
    },
    chance: (p) => next() < p * 0x100000000,
  }
}

// ---------------------------------------------------------------- small helpers

export function at<T>(xs: readonly T[], i: number): T {
  if (i < 0 || i >= xs.length) throw new RangeError('INDEX')
  return xs[i] as T
}
export const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => i + from)
export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
export const uniq = <T>(xs: readonly T[]): T[] => [...new Set(xs)]
export const setAt = <T>(xs: readonly T[], i: number, v: T): T[] => xs.map((x, j) => (j === i ? v : x))
export const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
export const mod = (n: number, m: number): number => ((n % m) + m) % m
export const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
export function permutations(n: number): number[][] {
  if (n === 0) return [[]]
  return permutations(n - 1).flatMap((p) => range(n).map((i) => [...p.slice(0, i), n - 1, ...p.slice(i)]))
}
export function subsets(n: number): number[][] {
  return range(2 ** n).map((m) => range(n).filter((i) => (m >> i) & 1))
}

// ---------------------------------------------------------------- config shape checks

type Check<T> = (raw: unknown, path: string) => T
const bad = (path: string): never => {
  throw new ConfigError(path)
}
export const int =
  (min = -999, max = 9999): Check<number> =>
  (x, p) =>
    typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max ? x : bad(p)
export const bool: Check<boolean> = (x, p) => (typeof x === 'boolean' ? x : bad(p))
export const oneOf =
  <T extends string>(...xs: readonly T[]): Check<T> =>
  (x, p) =>
    xs.find((v) => v === x) ?? bad(p)
export const list =
  <T>(item: Check<T>, max = 64): Check<readonly T[]> =>
  (x, p) =>
    Array.isArray(x) && x.length <= max ? x.map((v, i) => item(v, `${p}[${i}]`)) : bad(p)
export const opt =
  <T>(item: Check<T>): Check<T | null> =>
  (x, p) =>
    x === null || x === undefined ? null : item(x, p)
export const obj =
  <T extends object>(shape: { [K in keyof T]: Check<T[K]> }): ((raw: unknown, path?: string) => T) =>
  (x, p = 'config') => {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return bad(p)
    const src = x as Record<string, unknown>
    for (const k of Object.keys(src)) if (!(k in shape)) bad(`${p}.${k}`)
    const out: Partial<T> = {}
    for (const k in shape) out[k] = shape[k](src[k], `${p}.${k}`)
    return out as T
  }

// ---------------------------------------------------------------- semantic view model

/** Glyph families the UI knows how to draw. Always paired with a text label for assistive tech. */
export interface Face {
  readonly glyph?: string
  readonly text?: string | number
  readonly label: Msg
  readonly tone?: Tone
  readonly bits?: { readonly w: number; readonly on: readonly number[] }
}
export type Tone = 'mint' | 'blue' | 'amber' | 'rose' | 'violet' | 'plain'
export interface Tile {
  readonly face: Face
  /** Exactly one of these: play at once, or pick up and then choose a place. */
  readonly act?: Action
  readonly hold?: number
  /** Hold value after a quarter turn. The UI offers a rotate control when present. */
  readonly turn?: number
  readonly used?: boolean
}
export interface Dock {
  readonly label: Msg
  readonly tiles: readonly Tile[]
}
export interface Cell {
  readonly face?: Face
  readonly on?: boolean
  readonly mark?: 'goal' | 'ok' | 'bad' | 'focus' | 'ghost' | 'wall' | 'fire' | 'home'
  readonly act?: Action | undefined
  readonly label?: Msg
}
export interface GridPane {
  readonly title: Msg
  readonly w: number
  readonly cells: readonly Cell[]
  readonly axis?: 'v' | 'h' | undefined
}
export interface Gauge {
  readonly name: Msg
  readonly value: number
  readonly max: number
  readonly goal?: number | undefined
  readonly note?: Msg
  readonly act?: Action | undefined
  readonly tone?: Tone
}
export interface NodeV {
  readonly x: number
  readonly y: number
  readonly face: Face
  readonly on: boolean
  readonly goal?: boolean | undefined
  readonly act?: Action | undefined
}
export interface EdgeV {
  readonly a: number
  readonly b: number
  readonly on?: boolean
  readonly text?: string
  readonly act?: Action | undefined
  readonly directed?: boolean
}
export interface Card {
  readonly face?: Face
  readonly title: Msg
  readonly body?: Msg | undefined
  readonly state?: 'on' | 'off' | 'bad' | 'ok' | undefined
  readonly act?: Action | undefined
}
export type Scene =
  | {
      readonly kind: 'gates'
      readonly gates: number
      readonly spirits: readonly { gate: number; goal?: number | undefined; rule: Msg; window: readonly number[] }[]
      readonly draft: boolean
    }
  | {
      readonly kind: 'lane'
      readonly shape: 'fifo' | 'lifo'
      readonly arrivals: readonly Face[]
      readonly held: readonly Face[]
      readonly capacity: number
      readonly shore: readonly Face[]
      readonly goal: readonly Face[]
    }
  | { readonly kind: 'row'; readonly cells: readonly Cell[]; readonly pointers?: readonly { at: number; label: Msg; tone: Tone }[] }
  | {
      readonly kind: 'balance'
      readonly left: readonly Face[]
      readonly right: readonly Face[]
      readonly l: number
      readonly r: number
      readonly secret?: boolean
    }
  | { readonly kind: 'graph'; readonly nodes: readonly NodeV[]; readonly edges: readonly EdgeV[] }
  | {
      readonly kind: 'dials'
      readonly dials: readonly { name: Msg; marks: number; at: number; goal?: number | undefined; text?: string }[]
    }
  | { readonly kind: 'grids'; readonly panes: readonly GridPane[] }
  | {
      readonly kind: 'towers'
      readonly w: number
      readonly heights: readonly number[]
      readonly max: number
      readonly front: readonly number[]
      readonly side: readonly number[]
      readonly acts: readonly (Action | undefined)[]
    }
  | { readonly kind: 'gauges'; readonly gauges: readonly Gauge[]; readonly style: 'pond' | 'bar' | 'share' }
  | { readonly kind: 'cards'; readonly cards: readonly Card[] }
  | { readonly kind: 'seats'; readonly circle: boolean; readonly seats: readonly Cell[] }
  | { readonly kind: 'study'; readonly items: readonly Face[]; readonly hidden: boolean }

export interface View {
  readonly scenes: readonly Scene[]
  readonly docks: readonly Dock[]
  /** Inspectable rules and clues, one row each. */
  readonly facts: readonly Msg[]
  readonly factState?: readonly (boolean | null)[]
  /** Ordered record the player is building. `slots` is how many entries are expected. */
  readonly trail?: { readonly cells: readonly Cell[]; readonly slots: number }
  /** Present when the player must confirm. */
  readonly go?: { readonly label: Msg; readonly act: Action; readonly ready: boolean }
  /** One plain sentence describing the position. Drives the polite live region. */
  readonly status: Msg
}

export const num = (n: number, tone?: Tone): Face => ({ text: n, label: msg('n', { n }), ...(tone ? { tone } : {}) })
export const goButton = (ready: boolean, k = 'ui.check'): NonNullable<View['go']> => ({ label: msg(k), act: GO, ready })
