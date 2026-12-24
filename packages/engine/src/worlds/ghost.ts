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
  opt,
  range,
  sum,
  uniq,
  type Action,
  type Face,
  type Mechanic,
  type MissTag,
  type Msg,
  type Rng,
  type Tier,
  type Tile,
  type Variant,
} from '../core.ts'
import { sym, tile, trailOf } from '../shared.ts'

// ------------------------------------------------------------------ spirits on gates

const FNS = ['max', 'min', 'median', 'distinct', 'run', 'summod', 'diff', 'last', 'oldest', 'stack'] as const
type Fn = (typeof FNS)[number]
export interface Rule {
  readonly f: Fn
  readonly w: number
  readonly odd: { readonly f: Fn; readonly w: number } | null
}
export interface GhostConfig {
  readonly start: readonly number[]
  readonly tiles: readonly number[]
  readonly reuse: boolean
  readonly min: number
  readonly max: number
  readonly gates: number
  readonly goal: 'split' | 'gather' | 'target'
  readonly target: readonly number[]
  readonly rules: readonly Rule[]
  readonly shapes: boolean
}
interface GhostState {
  readonly p: readonly number[]
  readonly done: boolean
}

const windowOf = (trail: readonly number[], w: number): number[] => (w === 0 ? [...trail] : trail.slice(-w))
function evalFn(f: Fn, w: number, trail: readonly number[]): number {
  const xs = windowOf(trail, w)
  switch (f) {
    case 'max':
      return Math.max(...xs)
    case 'min':
      return Math.min(...xs)
    case 'median':
      return at(
        [...xs].sort((a, b) => a - b),
        (xs.length - 1) >> 1,
      )
    case 'distinct':
      return uniq(xs).length
    case 'run': {
      let best = 0
      let n = 0
      xs.forEach((x, i) => {
        n = i > 0 && xs[i - 1] === x ? n + 1 : 1
        best = Math.max(best, n)
      })
      return best
    }
    case 'summod':
      return mod(sum(xs), 6)
    case 'diff':
      return Math.abs(at(xs, xs.length - 1) - at(xs, xs.length - 2))
    case 'last':
      return at(xs, xs.length - 1)
    case 'oldest':
      return at(xs, 0)
    case 'stack': {
      const st: number[] = []
      for (const x of xs)
        if (st[st.length - 1] === x) st.pop()
        else st.push(x)
      return st[st.length - 1] ?? 0
    }
  }
}
const active = (r: Rule, trail: readonly number[]): { f: Fn; w: number } => (r.odd && at(trail, trail.length - 1) % 2 === 1 ? r.odd : r)
const gateOf = (r: Rule, trail: readonly number[]): number => {
  const a = active(r, trail)
  return evalFn(a.f, a.w, trail)
}
const trailFor = (c: GhostConfig, s: GhostState): number[] => [...c.start, ...s.p.map((i) => at(c.tiles, i))]
const ruleMsg = (f: Fn, w: number): Msg => msg(w === 0 ? `rule.${f}` : `rule.${f}.w`, { n: w })
const fullRule = (r: Rule): Msg =>
  r.odd ? msg('rule.cond', { even: ruleMsg(r.f, r.w), odd: ruleMsg(r.odd.f, r.odd.w) }) : ruleMsg(r.f, r.w)
const spirit = (i: number): Msg => msg(`spirit.${i}`)

const solved = (c: GhostConfig, gates: readonly number[]): boolean =>
  c.goal === 'split' ? uniq(gates).length === gates.length : c.goal === 'gather' ? uniq(gates).length === 1 : eq(gates, c.target)

const TAG: Partial<Record<Fn, MissTag>> = {
  max: 'WINDOW_EXPIRED',
  min: 'WINDOW_EXPIRED',
  oldest: 'WINDOW_EXPIRED',
  median: 'MEDIAN_TIE',
  distinct: 'DUPLICATE_IGNORED',
  run: 'DUPLICATE_IGNORED',
  summod: 'CARRY_MISSED',
  stack: 'ORDER_REVERSED',
}
/** First pair of spirits that breaks the goal. */
function clash(c: GhostConfig, gates: readonly number[]): [number, number] | null {
  for (let i = 0; i < gates.length; i++) {
    if (c.goal === 'target') {
      if (gates[i] !== c.target[i]) return [i, i]
      continue
    }
    for (let j = i + 1; j < gates.length; j++) if ((gates[i] === gates[j]) === (c.goal === 'split')) return [i, j]
  }
  return null
}

const fnShape = { f: oneOf(...FNS), w: int(0, 9) }
const parse = obj<GhostConfig>({
  start: list(int(0, 9)),
  tiles: list(int(0, 9), 12),
  reuse: bool,
  min: int(1, 8),
  max: int(1, 8),
  gates: int(2, 9),
  goal: oneOf('split', 'gather', 'target'),
  target: list(int(0, 9)),
  shapes: bool,
  rules: list(obj<Rule>({ ...fnShape, odd: opt(obj<{ f: Fn; w: number }>(fnShape)) }), 4),
})

type Gen = (r: Rng, tier: Tier, v: Variant) => Partial<GhostConfig> & Pick<GhostConfig, 'rules' | 'start' | 'tiles'>
const R = (f: Fn, w = 0, odd: Rule['odd'] = null): Rule => ({ f, w, odd })

function ghost(id: string, gen: Gen, naiveOrder: (tiles: readonly number[]) => number[]): Mechanic<GhostConfig, GhostState> {
  const legal = (c: GhostConfig, s: GhostState): Action[] => {
    if (s.done) return []
    const out =
      s.p.length < c.max
        ? range(c.tiles.length)
            .filter((i) => c.reuse || !s.p.includes(i))
            .map((i) => act('pick', i))
        : []
    return s.p.length >= c.min ? [...out, GO] : out
  }
  const face = (c: GhostConfig, v: number): Face => (c.shapes ? sym(v) : num(v))
  return {
    id,
    check: parse,
    initial: () => ({ p: [], done: false }),
    actions: legal,
    step: (_, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, p: [...s.p, a.a ?? 0] }),
    outcome: (c, s) => {
      if (!s.done) return 'open'
      const t = trailFor(c, s)
      return solved(
        c,
        c.rules.map((r) => gateOf(r, t)),
      )
        ? 'clear'
        : 'miss'
    },
    missTag: (c, s) => {
      const t = trailFor(c, s)
      const pair = clash(
        c,
        c.rules.map((r) => gateOf(r, t)),
      )
      if (!pair) return undefined
      return TAG[active(at(c.rules, pair[1]), t).f] ?? TAG[active(at(c.rules, pair[0]), t).f]
    },
    view: (c, s) => {
      const t = trailFor(c, s)
      const gates = c.rules.map((r) => gateOf(r, t))
      const pair = s.done ? clash(c, gates) : null
      const allowed = legal(c, s)
      return {
        scenes: [
          {
            kind: 'gates',
            gates: c.gates,
            draft: !s.done,
            spirits: c.rules.map((r, i) => {
              const w = active(r, t).w
              return {
                gate: at(gates, i),
                goal: c.goal === 'target' ? c.target[i] : undefined,
                rule: fullRule(r),
                window: range(w === 0 ? t.length : Math.min(w, t.length), w === 0 ? 0 : Math.max(0, t.length - w)),
              }
            }),
          },
        ],
        facts: c.rules.map(fullRule),
        factState: c.rules.map((_, i) => (pair ? !pair.includes(i) : null)),
        trail: {
          cells: t.map((v, i) => ({ face: face(c, v), mark: i >= c.start.length ? ('focus' as const) : ('ghost' as const) })),
          slots: c.start.length + c.max,
        },
        docks: [
          {
            label: msg('dock.tiles'),
            tiles: c.tiles.map((v, i) => {
              return tile(allowed, act('pick', i), face(c, v), !c.reuse && s.p.includes(i))
            }),
          },
        ],
        go: goButton(!s.done && s.p.length >= c.min, c.goal === 'gather' ? 'ui.gather' : c.goal === 'split' ? 'ui.split' : 'ui.send'),
        status: !pair
          ? msg('gates.now', { xs: gates.map((g, i) => msg('gates.at', { who: spirit(i), g })) })
          : c.goal === 'target'
            ? msg('gates.wrong', { a: spirit(pair[0]), gate: at(gates, pair[0]), want: at(c.target, pair[0]) })
            : c.goal === 'split'
              ? msg('gates.collide', { a: spirit(pair[0]), b: spirit(pair[1]), gate: at(gates, pair[0]) })
              : msg('gates.apart', { a: spirit(pair[0]), b: spirit(pair[1]) }),
      }
    },
    naive: (c) => {
      const order = naiveOrder(c.tiles)
      return [...order.slice(0, c.min).map((i) => act('pick', i)), GO]
    },
    generate: (r, tier, v) => {
      const g = gen(r, tier, v)
      const n = Math.min(2 + (tier >> 1), g.reuse ? 4 : g.tiles.length)
      const base: GhostConfig = {
        reuse: false,
        min: v === 'O' ? 1 : n,
        max: v === 'O' ? Math.min(n + 2, g.reuse ? 5 : g.tiles.length) : n,
        gates: 6,
        goal: v === 'R' ? (r.chance(0.35) ? 'gather' : 'target') : 'split',
        target: [],
        shapes: false,
        ...g,
      }
      const outputs = (p: number[]): number[] => {
        const t = [...base.start, ...p.map((i) => at(base.tiles, i))]
        return base.rules.map((x) => gateOf(x, t))
      }
      if (base.goal !== 'target') return base
      const p = base.reuse
        ? range(base.max).map(() => r.int(0, base.tiles.length - 1))
        : r.shuffle(range(base.tiles.length)).slice(0, base.max)
      return { ...base, target: outputs(p) }
    },
  }
}

const digits = (r: Rng, n: number, lo = 0, hi = 5): number[] => range(n).map(() => r.int(lo, hi))
const fresh = (r: Rng, n: number): number[] =>
  r
    .shuffle(range(6))
    .slice(0, n)
    .sort((a, b) => a - b)
const byValue =
  (dir: 1 | -1) =>
  (tiles: readonly number[]): number[] =>
    range(tiles.length).sort((a, b) => dir * (at(tiles, a) - at(tiles, b)) || a - b)
const asListed = (tiles: readonly number[]): number[] => range(tiles.length)

export const G01 = ghost(
  'G01',
  (r, t) => {
    const far = 3 + (t >> 1)
    return {
      start: digits(r, 4 + (t >> 1)),
      tiles: fresh(r, t < 1 ? 6 : 5),
      rules: r.pick([
        [R('max'), R('max', far), R('max', 2)],
        [R('max'), R('max', far + 1), R('max', 2)],
        [R('max'), R('max', 3), R('last')],
      ]),
    }
  },
  byValue(-1),
)
export const G02 = ghost(
  'G02',
  (r, t, v) => {
    const n = 3 + (t >> 1)
    const tiles = digits(r, v === 'O' ? n + 1 : n)
    return {
      start: digits(r, 2 + (n % 2)),
      tiles,
      min: v === 'O' ? 1 : n,
      max: tiles.length,
      rules: [R('max', r.pick([0, 3])), R('median', r.pick([0, 3, 5])), R('last')],
    }
  },
  asListed,
)
export const G03 = ghost(
  'G03',
  (r, t) => ({
    start: digits(r, 3 + (t >> 1), 0, 3),
    tiles: range(3 + (t >> 1)),
    reuse: true,
    gates: 7,
    shapes: true,
    rules: [R('distinct'), R('distinct', r.pick([3, 4])), R('run', r.pick([0, 0, 4]))],
  }),
  asListed,
)
export const G04 = ghost(
  'G04',
  (r, t) => ({
    start: digits(r, 3 + (t >> 1)),
    tiles: fresh(r, 5),
    rules: [R('summod', r.pick([0, 0, 3])), R('diff'), R('last')],
  }),
  byValue(-1),
)
export const G05 = ghost(
  'G05',
  (r, t) => ({
    start: digits(r, 4 + (t >> 1)),
    tiles: fresh(r, 5),
    rules: [R('min'), R('min', 3 + (t >> 2)), R('min', 2)],
  }),
  byValue(1),
)
export const G06 = ghost(
  'G06',
  (r, t) => {
    const a = r.pick([R('max', 3), R('min', 3), R('median', 3)])
    const b = r.pick([R('min', 2), R('max', 2), R('diff')])
    return {
      start: digits(r, 4 + (t >> 1)),
      tiles: fresh(r, 5),
      rules: [{ ...a, odd: { f: b.f, w: b.w } }, r.pick([R('max'), R('min')]), r.pick([R('last'), R('oldest', 3)])],
    }
  },
  byValue(-1),
)
export const G10 = ghost(
  'G10',
  (r, t) => ({
    start: digits(r, 4 + (t >> 1)),
    tiles: digits(r, 5),
    rules: [R('oldest', r.pick([3, 4])), R('stack'), R('max', r.pick([2, 3]))],
  }),
  byValue(-1),
)

// ------------------------------------------------------------------ queue ferry and stack cliffs

export interface BufferConfig {
  readonly shape: 'fifo' | 'lifo'
  readonly arrivals: readonly number[]
  readonly goal: readonly number[]
  readonly capacity: number
  /** Arrivals may go straight to shore without boarding. */
  readonly walk: boolean
  readonly predict: readonly string[]
}
interface BufferState {
  readonly i: number
  readonly held: readonly number[]
  readonly shore: readonly number[]
}

/** Runs a printed script of load / unload / walk steps. Used when the player predicts instead of operates. */
function runScript(c: BufferConfig): number[] {
  let held: number[] = []
  const shore: number[] = []
  let i = 0
  for (const op of c.predict) {
    if (op === 'load') held.push(at(c.arrivals, i++))
    else if (op === 'walk') shore.push(at(c.arrivals, i++))
    else if (c.shape === 'fifo') {
      shore.push(at(held, 0))
      held = held.slice(1)
    } else {
      shore.push(at(held, held.length - 1))
      held = held.slice(0, -1)
    }
  }
  return shore
}
const token = (i: number): Face => sym(i)

function buffer(id: string, shape: 'fifo' | 'lifo'): Mechanic<BufferConfig, BufferState> {
  const want = (c: BufferConfig): readonly number[] => (c.predict.length ? runScript(c) : c.goal)
  const legal = (c: BufferConfig, s: BufferState): Action[] => {
    if (outcome(c, s) !== 'open') return []
    if (c.predict.length)
      return range(c.arrivals.length)
        .filter((k) => !s.shore.includes(at(c.arrivals, k)))
        .map((k) => act('pick', k))
    const out: Action[] = []
    if (s.i < c.arrivals.length) {
      if (s.held.length < c.capacity) out.push(act('load'))
      if (c.walk) out.push(act('walk'))
    }
    if (s.held.length) out.push(act('unload'))
    return out
  }
  const outcome = (c: BufferConfig, s: BufferState): 'open' | 'miss' | 'clear' => {
    const w = want(c)
    if (s.shore.some((x, i) => x !== w[i])) return 'miss'
    return s.shore.length === w.length ? 'clear' : 'open'
  }
  const front = (s: BufferState): number => (shape === 'fifo' ? 0 : s.held.length - 1)
  return {
    id,
    check: obj<BufferConfig>({
      shape: oneOf('fifo', 'lifo'),
      arrivals: list(int(0, 7), 8),
      goal: list(int(0, 7), 8),
      capacity: int(1, 8),
      walk: bool,
      predict: list(oneOf('load', 'unload', 'walk'), 20),
    }),
    initial: () => ({ i: 0, held: [], shore: [] }),
    actions: legal,
    step: (c, s, a) => {
      if (a.t === 'pick') return { ...s, shore: [...s.shore, at(c.arrivals, a.a ?? 0)] }
      if (a.t === 'load') return { ...s, i: s.i + 1, held: [...s.held, at(c.arrivals, s.i)] }
      if (a.t === 'walk') return { ...s, i: s.i + 1, shore: [...s.shore, at(c.arrivals, s.i)] }
      const f = front(s)
      return { ...s, held: s.held.filter((_, k) => k !== f), shore: [...s.shore, at(s.held, f)] }
    },
    outcome,
    missTag: () => 'ORDER_REVERSED',
    view: (c, s) => {
      const la = legal(c, s)
      const btn = (t: string, glyph: string): Tile => tile(la, act(t), { glyph, label: msg(`buf.${shape}.${t}`) })
      const predict = c.predict.length > 0
      return {
        scenes: [
          {
            kind: 'lane',
            shape,
            arrivals: c.arrivals.slice(s.i).map(token),
            held: s.held.map(token),
            capacity: c.capacity,
            shore: s.shore.map(token),
            goal: predict ? [] : c.goal.map(token),
          },
        ],
        facts: predict
          ? [msg(`buf.${shape}.rule`), msg('buf.script', { xs: c.predict.map((o) => msg(`buf.${shape}.${o}`)) })]
          : [msg(`buf.${shape}.rule`), msg('buf.cap', { n: c.capacity })],
        docks: [
          {
            label: msg('dock.moves'),
            tiles: predict
              ? c.arrivals.map((v, k) => tile(la, act('pick', k), token(v), s.shore.includes(v)))
              : [btn('load', 'load'), ...(c.walk ? [btn('walk', 'walk')] : []), btn('unload', 'unload')],
          },
        ],
        ...(predict ? { trail: trailOf(s.shore.map(token), c.arrivals.length) } : {}),
        status: msg('buf.status', { held: s.held.length, shore: s.shore.length, n: want(c).length }),
      }
    },
    naive: (c) => {
      if (c.predict.length) return range(c.arrivals.length).map((k) => act('pick', k))
      return c.walk && c.arrivals.length
        ? range(c.arrivals.length).map(() => act('walk'))
        : range(c.arrivals.length).flatMap(() => [act('load'), act('unload')])
    },
    generate: (r, tier, v) => {
      const n = 4 + Math.min(2, tier >> 1) + (v === 'O' ? 1 : 0)
      const arrivals = r.shuffle(range(7)).slice(0, n)
      const capacity = r.int(2, 3)
      const walk = shape === 'fifo'
      const script: string[] = []
      let i = 0
      let h = 0
      while (i < n || h > 0) {
        const o = r.pick([...(i < n && h < capacity ? ['load', 'load'] : []), ...(i < n && walk ? ['walk'] : []), ...(h ? ['unload'] : [])])
        script.push(o)
        if (o !== 'unload') i++
        h += o === 'load' ? 1 : o === 'unload' ? -1 : 0
      }
      const base: BufferConfig = { shape, arrivals, capacity, walk, goal: [], predict: script }
      const goal = runScript(base)
      if (eq(goal, arrivals)) return null
      return v === 'R' ? base : { ...base, goal, predict: [] }
    },
  }
}
export const G07 = buffer('G07', 'fifo')
export const G08 = buffer('G08', 'lifo')

// ------------------------------------------------------------------ twin scouts

interface ScoutConfig {
  readonly xs: readonly number[]
  readonly target: number
  readonly op: 'sum' | 'diff'
  readonly pairs: number
}
interface ScoutState {
  readonly l: number
  readonly r: number
  readonly got: number
  readonly bad: boolean
}
export const G09: Mechanic<ScoutConfig, ScoutState> = {
  id: 'G09',
  check: obj<ScoutConfig>({ xs: list(int(0, 99), 14), target: int(0, 199), op: oneOf('sum', 'diff'), pairs: int(1, 3) }),
  initial: (c) => ({ l: 0, r: c.op === 'sum' ? c.xs.length - 1 : 1, got: 0, bad: false }),
  actions: (c, s) => {
    if (s.bad || s.got >= c.pairs) return []
    const out: Action[] = []
    if (s.l + 1 < s.r) out.push(act('left'))
    if (c.op === 'sum' ? s.r - 1 > s.l : s.r + 1 < c.xs.length) out.push(act('right'))
    return [...out, act('take')]
  },
  step: (c, s, a) => {
    const right = c.op === 'sum' ? -1 : 1
    if (a.t === 'left') return { ...s, l: s.l + 1 }
    if (a.t === 'right') return { ...s, r: s.r + right }
    const v = c.op === 'sum' ? at(c.xs, s.l) + at(c.xs, s.r) : at(c.xs, s.r) - at(c.xs, s.l)
    if (v !== c.target) return { ...s, bad: true }
    const got = s.got + 1
    if (got >= c.pairs) return { ...s, got }
    const l = s.l + 1
    const nr = c.op === 'sum' ? s.r - 1 : Math.min(c.xs.length - 1, s.r + 1)
    return l < nr ? { l, r: nr, got, bad: false } : { l, r: nr, got, bad: true }
  },
  outcome: (c, s) => (s.bad ? 'miss' : s.got >= c.pairs ? 'clear' : 'open'),
  view: (c, s) => {
    const la = G09.actions(c, s)
    const b = (t: string, glyph: string): Tile => tile(la, act(t), { glyph, label: msg(`scout.${c.op}.${t}`) })
    const x = at(c.xs, Math.min(s.l, c.xs.length - 1))
    const y = at(c.xs, Math.max(0, s.r))
    return {
      scenes: [
        {
          kind: 'row',
          cells: c.xs.map((v, i) => ({ face: num(v), mark: i === s.l || i === s.r ? 'focus' : i > s.l && i < s.r ? 'ghost' : 'wall' })),
          pointers: [
            { at: s.l, label: spirit(0), tone: 'blue' },
            { at: s.r, label: spirit(1), tone: 'amber' },
          ],
        },
      ],
      facts: [msg(`scout.${c.op}.rule`), msg('scout.goal', { n: c.target, pairs: c.pairs })],
      docks: [
        {
          label: msg('dock.moves'),
          tiles: [b('left', 'arrow-right'), b('right', c.op === 'sum' ? 'arrow-left' : 'arrow-right'), b('take', 'net')],
        },
      ],
      status: msg(`scout.${c.op}.now`, { a: x, b: y, v: c.op === 'sum' ? x + y : y - x, n: c.target, got: s.got, pairs: c.pairs }),
    }
  },
  naive: () => [act('take')],
  generate: (r, tier, v) => {
    const n = 6 + tier
    const xs = range(n)
      .map(() => r.int(1, 12 + tier * 4))
      .sort((a, b) => a - b)
    const op = v === 'R' ? 'diff' : 'sum'
    const i = r.int(0, n - 2)
    const j = r.int(i + 1, n - 1)
    const target = op === 'sum' ? at(xs, i) + at(xs, j) : at(xs, j) - at(xs, i)
    return target === 0 ? null : { xs, op, target, pairs: v === 'O' && tier > 1 ? 2 : 1 }
  },
}
