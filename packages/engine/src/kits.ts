/** Reusable state shapes. A kit owns transitions only. Each mechanic keeps its own rules, view and generator. */
import { act, at, eq, GO, goButton, mod, range, setAt, type Action, type Mechanic, type MissTag, type Outcome, type View } from './core.ts'

type Rest<C, S> = Omit<Mechanic<C, S>, 'initial' | 'actions' | 'step' | 'outcome'>

/** Modular counters nudged by vector operations until they equal a target. */
export interface VectorConfig {
  readonly m: number
  readonly start: readonly number[]
  readonly target: readonly number[]
  readonly ops: readonly (readonly number[])[]
}
export interface VectorState {
  readonly v: readonly number[]
  readonly done: boolean
}
type VectorRest<C> = Omit<Rest<C, VectorState>, 'view' | 'missTag'> & {
  readonly view: (c: C, v: readonly number[]) => View
  readonly missTag?: (c: C) => MissTag
}
/** With `commit` the player decides when the position is right. Otherwise reaching the target ends the puzzle. */
export const vector = <C extends VectorConfig>({ view, missTag, ...rest }: VectorRest<C>, commit = false): Mechanic<C, VectorState> => ({
  initial: (c) => ({ v: c.start, done: false }),
  actions: (c, s) => (s.done ? [] : [...range(c.ops.length).map((i) => act('op', i)), ...(commit ? [GO] : [])]),
  step: (c, s, a) => {
    if (a.t === 'go') return { ...s, done: true }
    const v = s.v.map((x, i) => mod(x + at(at(c.ops, a.a ?? 0), i), c.m))
    return { v, done: !commit && eq(v, c.target) }
  },
  outcome: (c, s) => (!s.done ? 'open' : eq(s.v, c.target) ? 'clear' : 'miss'),
  view: (c, s) => ({ ...view(c, s.v), ...(commit ? { go: goButton(!s.done) } : {}) }),
  ...(missTag ? { missTag } : {}),
  ...rest,
})

/** Toggle membership of items, then commit. */
export interface ChoiceState {
  readonly on: readonly boolean[]
  readonly done: boolean
}
export const chosen = (s: ChoiceState): number[] => s.on.flatMap((v, i) => (v ? [i] : []))
export const subsetKit = <C>(
  size: (c: C) => number,
  full: (c: C) => boolean,
  judge: (c: C, picked: readonly number[]) => boolean,
  rest: Rest<C, ChoiceState>,
): Mechanic<C, ChoiceState> => ({
  initial: (c) => ({ on: range(size(c)).map(() => full(c)), done: false }),
  actions: (c, s) => (s.done ? [] : [...range(size(c)).map((i) => act('put', i)), GO]),
  step: (_, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, on: setAt(s.on, a.a ?? 0, !at(s.on, a.a ?? 0)) }),
  outcome: (c, s) => (!s.done ? 'open' : judge(c, chosen(s)) ? 'clear' : 'miss'),
  ...rest,
})
/** Toggling every wanted difference once is both sufficient and necessary, so this witness is minimal for its target set. */
export const chooseWitness = (full: boolean, n: number, want: readonly number[]): Action[] => [
  ...range(n)
    .filter((i) => want.includes(i) !== full)
    .map((i) => act('put', i)),
  GO,
]

/** Fill ordered slots from a palette, then commit. `n` may depend on the config only. */
export interface FillState {
  readonly p: readonly number[]
  readonly done: boolean
}
export const fillKit = <C>(
  slots: (c: C) => number,
  palette: (c: C, s: FillState) => readonly number[],
  judge: (c: C, p: readonly number[]) => boolean,
  rest: Rest<C, FillState>,
): Mechanic<C, FillState> => ({
  initial: () => ({ p: [], done: false }),
  actions: (c, s) => (s.done ? [] : s.p.length >= slots(c) ? [GO] : palette(c, s).map((i) => act('pick', i))),
  step: (_, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, p: [...s.p, a.a ?? 0] }),
  outcome: (c, s) => (!s.done ? 'open' : judge(c, s.p) ? 'clear' : 'miss'),
  ...rest,
})
export const fillWitness = (p: readonly number[]): Action[] => [...p.map((i) => act('pick', i)), GO]

/** Paint a grid until it equals a computed pattern. Each toggle changes one cell, so Hamming distance is a tight bound. */
export interface PaintState {
  readonly on: readonly number[]
  readonly done: boolean
}
export const paintKit = <C>(
  cells: (c: C) => number,
  start: (c: C) => readonly number[],
  locked: (c: C) => readonly number[],
  target: (c: C) => readonly number[],
  tag: MissTag,
  rest: Omit<Rest<C, PaintState>, 'solve' | 'missTag'>,
): Mechanic<C, PaintState> => {
  const outcome = (c: C, s: PaintState): Outcome =>
    !s.done
      ? 'open'
      : eq(
            s.on,
            [...target(c)].sort((a, b) => a - b),
          )
        ? 'clear'
        : 'miss'
  return {
    initial: (c) => ({ on: [...start(c)].sort((a, b) => a - b), done: false }),
    actions: (c, s) =>
      s.done
        ? []
        : [
            ...range(cells(c))
              .filter((i) => !locked(c).includes(i))
              .map((i) => act('dab', i)),
            GO,
          ],
    step: (_, s, a) => {
      if (a.t === 'go') return { ...s, done: true }
      const i = a.a ?? 0
      return { ...s, on: s.on.includes(i) ? s.on.filter((x) => x !== i) : [...s.on, i].sort((x, y) => x - y) }
    },
    outcome,
    missTag: () => tag,
    solve: (c) => [
      ...range(cells(c))
        .filter((i) => start(c).includes(i) !== target(c).includes(i))
        .map((i) => act('dab', i)),
      GO,
    ],
    ...rest,
  }
}

/**
 * Hidden-rule experiments. A conclusion only counts when the evidence already separates it
 * from every rival, so a lucky guess is a miss.
 */
export interface ProbeBase {
  readonly truth: number
  readonly given: readonly number[]
  readonly max: number
  readonly predict: number | null
}
export interface ProbeState {
  readonly seen: readonly number[]
  readonly said: number | null
}
export interface ProbeSpec<C> {
  hyps(c: C): number
  probes(c: C): number
  out(c: C, h: number, p: number): number
}
export const seenAll = <C extends ProbeBase>(c: C, s: ProbeState): number[] => [...c.given, ...s.seen]
export const alive = <C extends ProbeBase>(k: ProbeSpec<C>, c: C, seen: readonly number[]): number[] =>
  range(k.hyps(c)).filter((h) => seen.every((p) => k.out(c, h, p) === k.out(c, c.truth, p)))
/** Indistinguishable on the whole domain means equivalent, and either name is accepted. */
const twins = <C>(k: ProbeSpec<C>, c: C, a: number, b: number): boolean =>
  range(k.probes(c)).every((p) => k.out(c, a, p) === k.out(c, b, p))
const settled = <C extends ProbeBase>(k: ProbeSpec<C>, c: C, seen: readonly number[]): boolean => {
  const target = c.predict
  return alive(k, c, seen).every((h) => (target === null ? twins(k, c, h, c.truth) : k.out(c, h, target) === k.out(c, c.truth, target)))
}
export const probeKit = <C extends ProbeBase>(
  k: ProbeSpec<C>,
  rest: Omit<Rest<C, ProbeState>, 'missTag' | 'naive'>,
): Mechanic<C, ProbeState> => ({
  initial: () => ({ seen: [], said: null }),
  actions: (c, s) => {
    if (s.said !== null) return []
    const p =
      s.seen.length < c.max
        ? range(k.probes(c))
            .filter((i) => i !== c.predict && !seenAll(c, s).includes(i))
            .map((i) => act('probe', i))
        : []
    const answers =
      c.predict === null ? range(k.hyps(c)) : [...new Set(range(k.hyps(c)).map((h) => k.out(c, h, c.predict ?? 0)))].sort((a, b) => a - b)
    return [...p, ...answers.map((a) => act('say', a))]
  },
  step: (_, s, a) => (a.t === 'say' ? { ...s, said: a.a ?? 0 } : { ...s, seen: [...s.seen, a.a ?? 0] }),
  outcome: (c, s) => {
    if (s.said === null) return 'open'
    const right = c.predict === null ? twins(k, c, s.said, c.truth) : s.said === k.out(c, c.truth, c.predict)
    return right && settled(k, c, seenAll(c, s)) ? 'clear' : 'miss'
  },
  missTag: (c, s) => {
    const all = seenAll(c, s)
    const wasted = s.seen.some(
      (_, i) => alive(k, c, [...c.given, ...s.seen.slice(0, i)]).length === alive(k, c, [...c.given, ...s.seen.slice(0, i + 1)]).length,
    )
    return !settled(k, c, all) ? (wasted ? 'PROBE_REDUNDANT' : 'UNSUPPORTED_INFERENCE') : 'CONSTRAINT_BROKEN'
  },
  /** Names the first explanation that still fits, without testing it. */
  naive: (c) => {
    const h = at(alive(k, c, c.given), 0)
    return [act('say', c.predict === null ? h : k.out(c, h, c.predict))]
  },
  solve: (c) => {
    const s = separating(k, c, c.max)
    return s ? [...s.map((p) => act('probe', p)), act('say', c.predict === null ? c.truth : k.out(c, c.truth, c.predict))] : []
  },
  ...rest,
})
/** Smallest separating experiment, found by trying every set of probes in order of size. */
const separating = <C extends ProbeBase>(k: ProbeSpec<C>, c: C, cap = 5): readonly number[] | null => {
  const pool = range(k.probes(c)).filter((p) => p !== c.predict && !c.given.includes(p))
  let layer: number[][] = [[]]
  for (let d = 0; d <= cap; d++) {
    const hit = layer.find((s) => settled(k, c, [...c.given, ...s]))
    if (hit) return hit
    layer = layer.flatMap((s) => pool.filter((p) => p > (s[s.length - 1] ?? -1)).map((p) => [...s, p]))
    if (layer.length > 4000) return null
  }
  return null
}
export const probesNeeded = <C extends ProbeBase>(k: ProbeSpec<C>, c: C, cap = 5): number | null => separating(k, c, cap)?.length ?? null
