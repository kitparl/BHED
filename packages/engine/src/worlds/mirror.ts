import {
  act,
  at,
  bool,
  eq,
  GO,
  goButton,
  int,
  list,
  mod,
  msg,
  num,
  obj,
  oneOf,
  range,
  sum,
  uniq,
  type Action,
  type Cell,
  type Dock,
  type Face,
  type Mechanic,
  type Msg,
  type Outcome,
  type Rng,
  type Scene,
  type Tone,
} from '../core.ts'
import { arrow, DIRS, letterFace, sym } from '../shared.ts'
import { gridPlace, moveStars } from './mutation.ts'

interface RecallState {
  readonly phase: number
  readonly p: readonly number[]
  readonly done: boolean
}
interface RecallSpec<C> {
  id: string
  check(raw: unknown): C
  /** Number of study cards the player turns before recall begins. */
  steps?(c: C): number
  expected(c: C): readonly number[]
  /** Order-free answers compare as sets. */
  loose?: boolean
  palette(c: C, slot: number): readonly Face[]
  /** Called with `study` null during recall, and again after commit for the side-by-side review. */
  scene(c: C, study: number | null, s: RecallState): readonly Scene[]
  facts(c: C, studying: boolean): readonly Msg[]
  shortcut(c: C): readonly number[]
  generate: Mechanic<C, RecallState>['generate']
}
function recall<C>(k: RecallSpec<C>): Mechanic<C, RecallState> {
  const steps = (c: C): number => k.steps?.(c) ?? 1
  const key = (xs: readonly number[]): readonly number[] => (k.loose ? [...xs].sort((a, b) => a - b) : xs)
  const outcome = (c: C, s: RecallState): Outcome => (!s.done ? 'open' : eq(key(s.p), key(k.expected(c))) ? 'clear' : 'miss')
  const play = (c: C, p: readonly number[]): Action[] => [...range(steps(c)).map(() => act('hide')), ...p.map((i) => act('pick', i)), GO]
  return {
    id: k.id,
    check: (raw) => k.check(raw),
    initial: () => ({ phase: 0, p: [], done: false }),
    actions: (c, s) => {
      if (s.done) return []
      if (s.phase < steps(c)) return [act('hide')]
      const n = k.expected(c).length
      return s.p.length >= n
        ? [GO]
        : range(k.palette(c, s.p.length).length)
            .filter((i) => !k.loose || !s.p.includes(i))
            .map((i) => act('pick', i))
    },
    step: (_, s, a) =>
      a.t === 'hide' ? { ...s, phase: s.phase + 1 } : a.t === 'go' ? { ...s, done: true } : { ...s, p: [...s.p, a.a ?? 0] },
    outcome,
    missTag: () => 'RECALL_SLIP',
    solve: (c) => play(c, k.expected(c)),
    naive: (c) => play(c, k.shortcut(c)),
    generate: k.generate,
    view: (c, s) => {
      const studying = s.phase < steps(c)
      const want = k.expected(c)
      const open = !studying && !s.done && s.p.length < want.length
      const last = s.phase === steps(c) - 1
      const faces = studying ? [] : k.palette(c, Math.min(s.p.length, want.length - 1))
      const dock: Dock = {
        label: msg('dock.recall', { n: Math.min(s.p.length + 1, want.length), m: want.length }),
        tiles: faces.map((face, i) => ({ face, ...(open && !(k.loose && s.p.includes(i)) ? { act: act('pick', i) } : {}) })),
      }
      const cell = (v: number, i: number): Cell => ({
        face: k.palette(c, i)[v] ?? num(v),
        ...(s.done ? { mark: (k.loose ? want.includes(v) : want[i] === v) ? ('ok' as const) : ('bad' as const) } : {}),
      })
      return {
        scenes: k.scene(c, studying ? s.phase : s.done ? 0 : null, s),
        facts: k.facts(c, studying),
        docks: studying ? [] : [dock],
        ...(studying ? {} : { trail: { cells: s.p.map(cell), slots: want.length } }),
        go: studying ? { label: msg(last ? 'ui.hide' : 'ui.nextcard'), act: act('hide'), ready: true } : goButton(!s.done && !open),
        status: studying ? msg('recall.study', { n: s.phase + 1, m: steps(c) }) : msg('ui.filled', { n: s.p.length, m: want.length }),
      }
    },
  }
}
const study = (items: readonly Face[], hidden: boolean): Scene => ({
  kind: 'study',
  items: hidden ? items.map(() => ({ label: msg('ui.hidden') })) : items,
  hidden,
})

// ------------------------------------------------------------------ routes: M01, M07, M10

interface RouteConfig {
  readonly w: number
  readonly h: number
  readonly start: number
  readonly moves: readonly number[]
  readonly mirror: 'none' | 'v' | 'h' | 'b'
  readonly back: boolean
  readonly marks: readonly (readonly number[])[]
  readonly changed: number
  readonly into: number
}
const routeCheck = obj<RouteConfig>({
  w: int(2, 6),
  h: int(2, 6),
  start: int(0, 35),
  moves: list(int(0, 3), 12),
  mirror: oneOf('none', 'v', 'h', 'b'),
  back: bool,
  marks: list(list(int(0, 35), 2), 6),
  changed: int(-1, 5),
  into: int(0, 7),
})
const stepTo = (c: RouteConfig, i: number, d: number): number | null => {
  const x = (i % c.w) + at(DIRS, d).dx
  const y = Math.floor(i / c.w) + at(DIRS, d).dy
  return x < 0 || y < 0 || x >= c.w || y >= c.h ? null : y * c.w + x
}
const track = (c: RouteConfig, start: number, moves: readonly number[]): number[] =>
  moves.reduce<number[]>(
    (p, d) => {
      const n = stepTo(c, at(p, p.length - 1), d)
      return n === null ? p : [...p, n]
    },
    [start],
  )
const flipDir = (m: RouteConfig['mirror'], d: number): number =>
  d % 2 === 0 ? (m === 'v' || m === 'b' ? (d + 2) % 4 : d) : m === 'h' || m === 'b' ? (d + 2) % 4 : d
const flipCell = (c: RouteConfig, i: number): number => {
  const x = i % c.w
  const y = Math.floor(i / c.w)
  return (c.mirror === 'h' || c.mirror === 'b' ? c.h - 1 - y : y) * c.w + (c.mirror === 'v' || c.mirror === 'b' ? c.w - 1 - x : x)
}
const routeMoves = (c: RouteConfig): number[] => {
  const m = c.moves.map((d) => flipDir(c.mirror, d))
  return c.back ? m.map((d) => (d + 2) % 4).reverse() : m
}
const routeStart = (c: RouteConfig): number => {
  const p = track(c, c.start, c.moves).map((i) => flipCell(c, i))
  return at(p, c.back ? p.length - 1 : 0)
}
function routeScene(c: RouteConfig, phase: number | null, s: RecallState): Scene[] {
  const path = track(c, c.start, c.moves)
  const marks = (swap: boolean): Map<number, number> =>
    new Map(c.marks.map(([i = 0, m = 0], k) => [i, swap && k === c.changed ? c.into : m]))
  const pane = (
    title: Msg,
    line: readonly number[],
    numbered: boolean,
    seen: Map<number, number>,
  ): { title: Msg; w: number; cells: Cell[] } => ({
    title,
    w: c.w,
    cells: range(c.w * c.h).map((i): Cell => {
      const steps = line.flatMap((x, k) => (x === i ? [k] : []))
      const m = seen.get(i)
      return {
        label: gridPlace(i, c.w),
        ...(steps.length ? { on: true } : {}),
        ...(i === line[line.length - 1] ? { mark: 'focus' as const } : i === line[0] ? { mark: 'goal' as const } : {}),
        ...(m !== undefined
          ? { face: sym(m) }
          : numbered && steps.length
            ? { face: { text: steps.map((x) => (x === 0 ? '●' : x)).join('/'), label: msg('route.steps', { t: steps.join(', ') }) } }
            : {}),
      }
    }),
  })
  const panes = []
  if (phase !== null) panes.push(pane(msg('route.shown'), path, true, marks(false)))
  if (phase === null || s.done)
    panes.push(
      pane(
        msg(c.mirror === 'none' ? 'route.yours' : 'route.mirrored'),
        track(c, routeStart(c), s.p.slice(0, c.moves.length)),
        false,
        c.changed >= 0 && s.p.length >= c.moves.length ? marks(true) : new Map<number, never>(),
      ),
    )
  return [{ kind: 'grids', panes }, ...(phase === null || c.marks.length ? [] : [study(c.moves.map(arrow), false)])]
}
const routeFacts = (c: RouteConfig): Msg[] => [
  msg(c.back ? 'route.back' : 'route.forward', { n: c.moves.length }),
  ...(c.mirror === 'none' ? [] : [msg(`route.${c.mirror}`)]),
  ...(c.changed >= 0 ? [msg('route.landmark')] : [msg('route.revisit')]),
]
function makeRoute(r: Rng, w: number, h: number, n: number): Pick<RouteConfig, 'w' | 'h' | 'start' | 'moves'> | null {
  const start = r.int(0, w * h - 1)
  const c: RouteConfig = { w, h, start, moves: [], mirror: 'none', back: false, marks: [], changed: -1, into: 0 }
  const moves: number[] = []
  let p = start
  while (moves.length < n) {
    const last = moves[moves.length - 1]
    const ok = range(4).filter((d) => stepTo(c, p, d) !== null && (last === undefined || d !== (last + 2) % 4))
    if (!ok.length) return null
    const d = r.pick(ok)
    moves.push(d)
    p = stepTo(c, p, d) ?? p
  }
  return uniq(moves).length < 2 ? null : { w, h, start, moves }
}
const ARROWS = range(4).map(arrow)
const plainRoute = { mirror: 'none', back: false, marks: [], changed: -1, into: 0 } as const
export const M01 = recall<RouteConfig>({
  id: 'M01',
  check: routeCheck,
  expected: routeMoves,
  palette: () => ARROWS,
  scene: routeScene,
  facts: routeFacts,
  shortcut: (c) => [...routeMoves(c)].reverse(),
  generate: (r, t, v) => {
    const m = makeRoute(r, 3 + (t >> 1), 3, 4 + t + (v === 'O' ? 1 : 0))
    return m &&
      !eq([...routeMoves({ ...plainRoute, ...m, back: v === 'R' })].reverse(), routeMoves({ ...plainRoute, ...m, back: v === 'R' }))
      ? { ...plainRoute, ...m, back: v === 'R' }
      : null
  },
})
export const M07 = recall<RouteConfig>({
  id: 'M07',
  check: routeCheck,
  expected: routeMoves,
  palette: () => ARROWS,
  scene: routeScene,
  facts: routeFacts,
  // Replays the studied arrows as they were, without the mirror.
  shortcut: (c) => c.moves,
  generate: (r, t, v) => {
    const m = makeRoute(r, 3 + (t >> 2), 3, 3 + t + (v === 'O' ? 1 : 0))
    return m ? { ...plainRoute, ...m, mirror: v === 'R' ? 'b' : r.pick(['v', 'h']) } : null
  },
})
export const M10 = recall<RouteConfig>({
  id: 'M10',
  check: routeCheck,
  expected: (c) => [...routeMoves(c), c.changed],
  scene: routeScene,
  facts: routeFacts,
  palette: (c, slot) =>
    slot < c.moves.length
      ? ARROWS
      : c.marks.map(([i = 0, m = 0], k) => ({
          ...sym(k === c.changed ? c.into : m),
          label: msg('route.mark', { s: sym(k === c.changed ? c.into : m).label, p: gridPlace(i, c.w) }),
        })),
  shortcut: (c) => [...c.moves, c.changed],
  generate: (r, t, v) => {
    const m = makeRoute(r, 3 + (t >> 1 > 1 ? 1 : 0), 3, 3 + (t >> 1) + (v === 'O' ? 1 : 0))
    if (!m) return null
    const cells = r.shuffle(range(m.w * m.h)).slice(0, 3 + (t >> 2))
    const syms = r.shuffle(range(8))
    return {
      ...m,
      mirror: 'none',
      back: v !== 'R',
      marks: cells.map((i, k) => [i, at(syms, k)]),
      changed: r.int(0, cells.length - 1),
      into: at(syms, 7),
    }
  },
})

// ------------------------------------------------------------------ M02 soundless pulse

interface PulseConfig {
  readonly groups: readonly (readonly number[])[]
  readonly counts: boolean
}
const PULSES: readonly Face[] = [
  { glyph: 'short', label: msg('pulse.short') },
  { glyph: 'long', label: msg('pulse.long') },
  { glyph: 'pause', label: msg('pulse.pause') },
]
const pulseLine = (c: PulseConfig): number[] => c.groups.flatMap((g, i) => (i ? [2, ...g] : [...g]))
export const M02 = recall<PulseConfig>({
  id: 'M02',
  check: obj<PulseConfig>({ groups: list(list(int(0, 1), 5), 6), counts: bool }),
  expected: (c) => (c.counts ? c.groups.map((g) => g.length - 1) : pulseLine(c)),
  palette: (c) => (c.counts ? range(4, 1).map((n) => num(n)) : PULSES),
  scene: (c, p) => [
    study(
      pulseLine(c).map((i) => at(PULSES, i)),
      p === null,
    ),
  ],
  facts: (c) => [msg('pulse.rule'), msg(c.counts ? 'pulse.counts' : 'pulse.replay')],
  shortcut: (c) =>
    c.counts
      ? c.groups.map((g) => sum(g)).map((x) => Math.max(0, x - 1))
      : [...pulseLine(c).filter((x) => x !== 2), ...c.groups.slice(1).map(() => 2)],
  generate: (r, t, v) => ({
    counts: v === 'R',
    groups: range(2 + ((t + 1) >> 1) + (v === 'O' || v === 'R' ? 1 : 0)).map(() => range(r.int(1, 3)).map(() => r.int(0, 1))),
  }),
})

// ------------------------------------------------------------------ M03 vanishing tiles

interface VanishConfig {
  readonly w: number
  readonly cells: readonly number[]
  readonly gone: readonly number[]
  readonly swapped: readonly number[]
}
const vanishSyms = (c: VanishConfig): number[] => uniq([...c.cells, ...c.swapped]).sort((a, b) => a - b)
export const M03 = recall<VanishConfig>({
  id: 'M03',
  check: obj<VanishConfig>({ w: int(2, 5), cells: list(int(0, 7), 20), gone: list(int(0, 19), 6), swapped: list(int(0, 7), 6) }),
  expected: (c) => (c.swapped.length ? c.gone : c.gone.map((i) => vanishSyms(c).indexOf(at(c.cells, i)))),
  palette: (c) =>
    c.swapped.length
      ? c.cells.map((v, i) => {
          const k = c.gone.indexOf(i)
          return {
            ...sym(k < 0 ? v : at(c.swapped, k)),
            text: i + 1,
            label: msg('vanish.cell', { p: gridPlace(i, c.w), s: sym(k < 0 ? v : at(c.swapped, k)).label }),
          }
        })
      : vanishSyms(c).map((v) => sym(v)),
  scene: (c, p, s) => {
    const full = c.cells.map((v, i): Cell => ({ face: sym(v), label: msg('vanish.cell', { p: gridPlace(i, c.w), s: sym(v).label }) }))
    const now = c.cells.map((_, i): Cell => {
      const k = c.gone.indexOf(i)
      if (k < 0) return at(full, i)
      if (c.swapped.length) return { face: sym(at(c.swapped, k)) }
      const got = s.p[k]
      return got === undefined
        ? { mark: k === s.p.length ? 'focus' : 'ghost', label: msg('ui.blank') }
        : { face: sym(at(vanishSyms(c), got)), mark: 'focus' }
    })
    return [
      {
        kind: 'grids',
        panes: [
          ...(p !== null ? [{ title: msg('vanish.shown'), w: c.w, cells: full }] : []),
          ...(p === null || s.done ? [{ title: msg('vanish.now'), w: c.w, cells: now }] : []),
        ],
      },
    ]
  },
  facts: (c) => [msg(c.swapped.length ? 'vanish.changed' : 'vanish.rule', { n: c.gone.length }), msg('vanish.repeat')],
  shortcut: (c) => {
    const e = c.swapped.length ? c.gone : c.gone.map((i) => vanishSyms(c).indexOf(at(c.cells, i)))
    return [...e].reverse()
  },
  generate: (r, t, v) => {
    const w = 3 + (t > 2 ? 1 : 0)
    const kinds = r.shuffle(range(8)).slice(0, 4 + (t >> 1))
    const cells = range(w * (t > 0 ? 3 : 2)).map(() => r.pick(kinds))
    const gone = r
      .shuffle(range(cells.length))
      .slice(0, 2 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
      .sort((a, b) => a - b)
    const spare = range(8)
    const swapped = v === 'R' ? gone.map((i) => r.pick(spare.filter((x) => x !== cells[i]))) : []
    return uniq(gone.map((i) => cells[i])).length < 2 ? null : { w, cells, gone, swapped }
  },
})

// ------------------------------------------------------------------ M04 reverse climb, M06 selective recall, M08 paired trails, M09 changing cue

interface ClimbConfig {
  readonly xs: readonly number[]
  readonly gaps: readonly number[]
}
const climbBack = (c: ClimbConfig): number[] => [...c.xs].reverse()
const kindsOf = (xs: readonly number[]): number[] => uniq(xs).sort((a, b) => a - b)
export const M04 = recall<ClimbConfig>({
  id: 'M04',
  check: obj<ClimbConfig>({ xs: list(int(0, 7), 10), gaps: list(int(0, 9), 5) }),
  expected: (c) => {
    const b = climbBack(c).map((x) => kindsOf(c.xs).indexOf(x))
    return c.gaps.length ? c.gaps.map((i) => at(b, i)) : b
  },
  palette: (c) => kindsOf(c.xs).map((x) => sym(x)),
  scene: (c, p, s) => [
    study(
      c.xs.map((x) => sym(x)),
      p === null,
    ),
    ...(c.gaps.length && p === null
      ? [
          {
            kind: 'row' as const,
            cells: climbBack(c).map((x, i): Cell => {
              const k = c.gaps.indexOf(i)
              return k < 0
                ? { face: sym(x) }
                : s.p[k] !== undefined
                  ? { face: sym(at(kindsOf(c.xs), s.p[k])), mark: 'focus' }
                  : { label: msg('ui.blank'), mark: k === s.p.length ? 'focus' : 'ghost' }
            }),
          },
        ]
      : []),
  ],
  facts: (c) => [msg(c.gaps.length ? 'climb.gaps' : 'climb.rule'), msg('climb.middle')],
  shortcut: (c) => {
    const f = c.xs.map((x) => kindsOf(c.xs).indexOf(x))
    return c.gaps.length ? c.gaps.map((i) => at(f, i)) : f
  },
  generate: (r, t, v) => {
    const n = 4 + t + (v === 'O' ? 1 : 0)
    const kinds = r.shuffle(range(8)).slice(0, 4 + (t >> 1))
    const xs = range(n).map(() => r.pick(kinds))
    const gaps =
      v === 'R'
        ? r
            .shuffle(range(n))
            .slice(0, 2 + (t >> 1))
            .sort((a, b) => a - b)
        : []
    return kindsOf(xs).length < 3 || xs.some((x, i) => x === xs[i - 1]) ? null : { xs, gaps }
  },
})

const CUE_TONES: readonly Tone[] = ['mint', 'amber', 'blue']
interface CueConfig {
  readonly items: readonly (readonly number[])[]
  readonly cue: readonly number[]
  readonly later: readonly number[]
  readonly negate: boolean
}
/** A cue is [0, symbol] or [1, tone]. */
const cueHit = (x: readonly number[], q: readonly number[]): boolean => at(x, at(q, 0)) === at(q, 1)
const cueFace = (x: readonly number[]): Face => {
  const tone = at(CUE_TONES, at(x, 1))
  const s = sym(at(x, 0), tone)
  return { ...s, label: msg('sym.toned', { s: s.label, c: msg(`tone.${tone}`) }) }
}
const cueMsg = (q: readonly number[]): Msg => (q[0] === 0 ? sym(at(q, 1)).label : msg(`tone.${at(CUE_TONES, at(q, 1))}`))
const cueKinds = (c: CueConfig): (readonly number[])[] =>
  [...new Map(c.items.map((x) => [x.join(), x])).values()].sort((a, b) => at(a, 0) * 9 + at(a, 1) - at(b, 0) * 9 - at(b, 1))
const cuePick = (c: CueConfig, q: readonly number[], neg: boolean): number[] => {
  const k = cueKinds(c).map((x) => x.join())
  return c.items.filter((x) => cueHit(x, q) !== neg).map((x) => k.indexOf(x.join()))
}
const cueCheck = obj<CueConfig>({ items: list(list(int(0, 7), 2), 10), cue: list(int(0, 7), 2), later: list(int(0, 7), 2), negate: bool })
const cueFinal = (c: CueConfig): readonly number[] => (c.later.length ? c.later : c.cue)
function cueGen(change: boolean): RecallSpec<CueConfig>['generate'] {
  return (r, t, v) => {
    const n = 5 + t + (v === 'O' ? 1 : 0)
    const syms = r.shuffle(range(8)).slice(0, 3)
    const items = range(n).map(() => [r.pick(syms), r.int(0, 2)])
    const q = r.shuffle([
      [0, at(syms, 0)],
      [1, r.int(0, 2)],
    ])
    const c: CueConfig = { items, cue: at(q, 0), later: change ? at(q, 1) : [], negate: v === 'R' }
    const e = cuePick(c, cueFinal(c), c.negate)
    return e.length < 2 || e.length > 6 || uniq(e).length < 2 || eq(e, cuePick(c, c.cue, change ? false : !c.negate)) ? null : c
  }
}
const cueSpec = (id: string, change: boolean): RecallSpec<CueConfig> => ({
  id,
  check: cueCheck,
  expected: (c) => cuePick(c, cueFinal(c), c.negate),
  palette: (c) => cueKinds(c).map(cueFace),
  scene: (c, p) => [study(c.items.map(cueFace), p === null)],
  facts: (c, studying) =>
    change
      ? [
          msg('cue.first', { q: cueMsg(c.cue) }),
          studying ? msg('cue.may') : msg(c.negate ? 'cue.now.not' : 'cue.now', { q: cueMsg(c.later) }),
          msg('cue.order'),
        ]
      : [msg(c.negate ? 'cue.not' : 'cue.only', { q: cueMsg(c.cue) }), msg('cue.order')],
  shortcut: (c) => {
    const e = cuePick(c, cueFinal(c), c.negate)
    const w = cuePick(c, c.cue, change ? false : !c.negate)
    return range(e.length).map((i) => w[i] ?? 0)
  },
  generate: cueGen(change),
})
export const M06 = recall<CueConfig>(cueSpec('M06', false))
export const M09 = recall<CueConfig>(cueSpec('M09', true))

interface PairConfig {
  readonly a: readonly number[]
  readonly b: readonly number[]
  readonly order: readonly number[]
  readonly split: boolean
}
const weave = (c: PairConfig): number[] => {
  let i = 0
  let j = 0
  return c.order.map((o) => (o === 0 ? at(c.a, i++) : at(c.b, j++)))
}
const pairKinds = (c: PairConfig): number[] => kindsOf([...c.a, ...c.b])
export const M08 = recall<PairConfig>({
  id: 'M08',
  check: obj<PairConfig>({ a: list(int(0, 7), 6), b: list(int(0, 7), 6), order: list(int(0, 1), 12), split: bool }),
  expected: (c) => (c.split ? c.b : weave(c)).map((x) => pairKinds(c).indexOf(x)),
  palette: (c) => pairKinds(c).map((x) => sym(x)),
  scene: (c, p) => [
    ...(c.split
      ? [
          study(
            weave(c).map((x) => sym(x)),
            p === null,
          ),
        ]
      : [
          study(
            c.a.map((x) => sym(x, 'blue')),
            p === null,
          ),
          study(
            c.b.map((x) => sym(x, 'amber')),
            p === null,
          ),
        ]),
    { kind: 'row', cells: c.order.map((o) => ({ face: letterFace(o, o ? 'amber' : 'blue') })) },
  ],
  facts: (c) => [msg(c.split ? 'pair.split' : 'pair.rule'), msg('pair.finish')],
  shortcut: (c) => {
    const k = pairKinds(c)
    return c.split
      ? weave(c)
          .slice(0, c.b.length)
          .map((x) => k.indexOf(x))
      : [...c.a, ...c.b].map((x) => k.indexOf(x))
  },
  generate: (r, t, v) => {
    const a = range(2 + ((t + 1) >> 1)).map(() => r.int(0, 7))
    const b = range(2 + (t >> 1) + (v === 'O' || v === 'R' ? 1 : 0)).map(() => r.int(0, 7))
    const c = { a, b, order: r.shuffle([...a.map(() => 0), ...b.map(() => 1)]), split: v === 'R' }
    return pairKinds(c).length < 3 || pairKinds(c).length > 6 || eq(c.order, [...c.order].sort()) ? null : c
  },
})

// ------------------------------------------------------------------ M05 moving masks

interface MaskConfig {
  readonly n: number
  readonly swaps: readonly (readonly number[])[]
  readonly mark: number
  readonly inverse: boolean
}
/** mark is a starting position, or the final one when the question runs backward. */
const maskAnswer = (c: MaskConfig): number => {
  const end = moveStars(
    c.n,
    c.swaps.map((s) => [1, ...s]),
  )
  return c.inverse ? at(end, c.mark) : end.indexOf(c.mark)
}
export const M05 = recall<MaskConfig>({
  id: 'M05',
  check: obj<MaskConfig>({ n: int(3, 6), swaps: list(list(int(0, 5), 2), 9), mark: int(0, 5), inverse: bool }),
  steps: (c) => c.swaps.length + 1,
  expected: (c) => [maskAnswer(c)],
  palette: (c) => range(c.n).map((i) => num(i + 1)),
  scene: (c, p, s) => {
    const swap = p !== null && p > 0 && !s.done ? c.swaps[p - 1] : undefined
    const showStart = p === 0 && !s.done && !c.inverse
    const cells = range(c.n).map((i): Cell => ({
      face: {
        glyph:
          showStart && i === c.mark
            ? 'maskon'
            : (!s.done && p === null && c.inverse && i === c.mark) || (s.done && i === maskAnswer(c))
              ? 'maskon'
              : 'mask',
        text: i + 1,
        label: msg(showStart && i === c.mark ? 'mask.marked' : 'mask.at', { n: i + 1 }),
      },
      ...(swap?.includes(i) ? { mark: 'focus' as const } : {}),
    }))
    return [{ kind: 'row', cells }]
  },
  facts: (c, studying) => [
    msg(c.inverse ? 'mask.inverse' : 'mask.rule', { n: c.mark + 1 }),
    ...(studying ? [msg('mask.watch', { n: c.swaps.length })] : []),
  ],
  shortcut: (c) => [
    at(
      moveStars(
        c.n,
        c.swaps.slice(0, 1).map((s) => [1, ...s]),
      ),
      c.mark,
    ) === maskAnswer(c)
      ? mod(maskAnswer(c) + 1, c.n)
      : at(
          moveStars(
            c.n,
            c.swaps.slice(0, 1).map((s) => [1, ...s]),
          ),
          c.mark,
        ),
  ],
  generate: (r, t, v) => {
    const n = 3 + ((t + 1) >> 1)
    const swaps = range(3 + t + (v === 'O' ? 1 : 0)).map(() =>
      r
        .shuffle(range(n))
        .slice(0, 2)
        .sort((a, b) => a - b),
    )
    const c = { n, swaps, mark: r.int(0, n - 1), inverse: v === 'R' }
    return swaps.some((s, i) => i > 0 && eq(s, swaps[i - 1])) || maskAnswer(c) === c.mark ? null : c
  },
})
