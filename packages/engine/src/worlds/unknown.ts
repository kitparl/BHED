import {
  act,
  at,
  bool,
  int,
  list,
  mod,
  msg,
  num,
  obj,
  oneOf,
  opt,
  permutations,
  range,
  sum,
  uniq,
  type Card,
  type Cell,
  type Face,
  type Mechanic,
  type Msg,
  type Rng,
  type Scene,
  type Variant,
  type View,
} from '../core.ts'
import { alive, probeKit, probesNeeded, seenAll, type ProbeBase, type ProbeSpec, type ProbeState } from '../kits.ts'
import { letter, letterFace, sym, text, tile, legalAct } from '../shared.ts'

interface Bench<C> {
  hyp(c: C, h: number): Msg
  probe(c: C, p: number): Face
  result(c: C, v: number): Face
  scene?(c: C, s: ProbeState): readonly Scene[]
  facts(c: C): readonly Msg[]
}
const YESNO = [
  { glyph: 'no', label: msg('ui.no') },
  { glyph: 'yes', label: msg('ui.yes') },
] as const
const yesNo = (v: number): Face => at(YESNO, v)
const baseShape = { truth: int(0, 31), given: list(int(0, 63), 4), max: int(0, 6), predict: opt(int(0, 63)) }

/** The workbench. Hypotheses are never struck out for the player, only after they commit. */
function bench<C extends ProbeBase>(k: ProbeSpec<C>, b: Bench<C>, c: C, s: ProbeState): View {
  const seen = seenAll(c, s)
  const open = s.said === null
  const left = c.max - s.seen.length
  const live = alive(k, c, seen)
  const log: Cell[] = seen.flatMap((p, i) => [
    { face: b.probe(c, p), ...(i < c.given.length ? { mark: 'ghost' as const } : {}) },
    { face: b.result(c, k.out(c, c.truth, p)), mark: 'focus' as const },
  ])
  const names = range(k.hyps(c))
  const values = c.predict === null ? [] : uniq(names.map((h) => k.out(c, h, c.predict ?? 0))).sort((x, y) => x - y)
  return {
    scenes: [
      ...(b.scene?.(c, s) ?? []),
      {
        kind: 'cards',
        cards: names.map((h): Card => ({
          face: letterFace(h),
          title: b.hyp(c, h),
          state: open ? undefined : h === c.truth ? 'ok' : live.includes(h) ? 'on' : 'off',
          act: open && c.predict === null ? act('say', h) : undefined,
        })),
      },
    ],
    facts: [...b.facts(c), msg('bench.rule')],
    docks: [
      {
        label: msg('dock.probe', { n: left }),
        tiles: range(k.probes(c))
          .filter((p) => p !== c.predict)
          .map((p) => ({
            face: b.probe(c, p),
            ...(open && left > 0 && !seen.includes(p) ? { act: act('probe', p) } : { used: seen.includes(p) }),
          })),
      },
      // Without a prediction the cards themselves are the answer.
      ...(c.predict === null
        ? []
        : [
            {
              label: msg('bench.predict', { x: b.probe(c, c.predict).label }),
              tiles: values.map((v) => ({ face: b.result(c, v), ...(open ? { act: act('say', v) } : {}) })),
            },
          ]),
    ],
    trail: { cells: log, slots: (c.given.length + c.max) * 2 },
    status: open ? msg('bench.now', { n: s.seen.length, m: c.max }) : msg('bench.left', { n: live.length }),
  }
}
/** Tightens the budget to what the evidence truly needs, then drops configs that are trivial or impossible. */
function tune<C extends ProbeBase>(k: ProbeSpec<C>, c: C, v: Variant, least: number): C | null {
  const need = probesNeeded(k, c, 4)
  return need === null || need < least ? null : { ...c, max: Math.min(6, need + (v === 'D' ? 1 : 0)) }
}
/** Rare first evidence that fits several rules makes the opening guess tempting. */
const temptingStart = <C extends ProbeBase>(k: ProbeSpec<C>, c: C, r: Rng): C => {
  const ps = r.shuffle(range(k.probes(c)).filter((p) => p !== c.predict))
  const p = ps.find((x) => {
    const n = alive(k, c, [x]).length
    return n > 1 && n < k.hyps(c)
  })
  return p === undefined ? c : { ...c, given: [p] }
}

// ------------------------------------------------------------------ U01 black box and U10 the final BHED

const PRED = ['even', 'odd', 'gt', 'lt', 'eq', 'mult', 'sym', 'tone', 'and', 'or'] as const
interface Pred {
  readonly k: (typeof PRED)[number]
  readonly n: number
  readonly m: number
}
interface BoxConfig extends ProbeBase {
  readonly items: readonly (readonly number[])[]
  readonly rules: readonly Pred[]
}
const TONE3 = ['mint', 'amber', 'blue'] as const
function pred(p: Pred, x: readonly number[]): boolean {
  const v = at(x, 0)
  switch (p.k) {
    case 'even':
      return v % 2 === 0
    case 'odd':
      return v % 2 === 1
    case 'gt':
      return v > p.n
    case 'lt':
      return v < p.n
    case 'eq':
      return v === p.n
    case 'mult':
      return v % p.n === 0
    case 'sym':
      return v === p.n
    case 'tone':
      return x[1] === p.m
    case 'and':
      return x.length > 1 ? v === p.n && x[1] === p.m : v % 2 === 0 && v > p.n
    case 'or':
      return x.length > 1 ? v === p.n || x[1] === p.m : v % p.n === 0 || v > p.m
  }
}
const predMsg = (p: Pred, shapes: boolean): Msg =>
  shapes
    ? msg(`pred.s.${p.k}`, { s: sym(Math.min(7, p.n)).label, c: msg(`tone.${at(TONE3, p.m % 3)}`) })
    : msg(`pred.${p.k}`, { n: p.n, m: p.m })
const boxFace = (x: readonly number[]): Face => {
  if (x.length < 2) return num(at(x, 0))
  const tone = at(TONE3, at(x, 1))
  const s = sym(at(x, 0), tone)
  return { ...s, label: msg('sym.toned', { s: s.label, c: msg(`tone.${tone}`) }) }
}
const boxSpec: ProbeSpec<BoxConfig> = {
  hyps: (c) => c.rules.length,
  probes: (c) => c.items.length,
  out: (c, h, p) => (pred(at(c.rules, h), at(c.items, p)) ? 1 : 0),
}
const boxCheck = obj<BoxConfig>({
  ...baseShape,
  items: list(list(int(0, 20), 2), 16),
  rules: list(obj<Pred>({ k: oneOf(...PRED), n: int(0, 20), m: int(0, 20) }), 8),
})
const boxBench: Bench<BoxConfig> = {
  hyp: (c, h) => predMsg(at(c.rules, h), at(c.items, 0).length > 1),
  probe: (c, p) => boxFace(at(c.items, p)),
  result: (_, v) => yesNo(v),
  facts: (c) => [msg(c.predict === null ? 'box.find' : 'box.predict')],
}
const P = (k: Pred['k'], n = 0, m = 0): Pred => ({ k, n, m })
const numberRules = (r: Rng, top: number): Pred[] =>
  r.shuffle([P('even'), P('odd'), P('gt', r.int(1, top - 2)), P('lt', r.int(2, top - 1)), P('eq', r.int(1, top - 1)), P('mult', 3)])
const comboRules = (r: Rng, top: number): Pred[] =>
  r.shuffle([
    P('and', r.int(1, top - 3)),
    P('and', r.int(1, top - 3)),
    P('or', 3, r.int(3, top - 2)),
    P('or', 2, r.int(3, top - 2)),
    P('or', 4, r.int(2, top - 2)),
    P('gt', r.int(1, top - 2)),
    P('mult', 3),
    P('even'),
  ])
const shapeRules = (r: Rng, s: readonly number[], combo: boolean): Pred[] => {
  const q = (): [number, number] => [r.pick(s), r.int(0, 2)]
  return r.shuffle([
    ...(combo ? [] : [P('sym', ...q()), P('sym', ...q())]),
    P('tone', 0, r.int(0, 2)),
    P('and', ...q()),
    P('or', ...q()),
    P('or', ...q()),
    P('tone', 0, r.int(0, 2)),
    P('and', ...q()),
  ])
}
function box(id: string, combo: boolean): Mechanic<BoxConfig, ProbeState> {
  return probeKit<BoxConfig>(boxSpec, {
    id,
    check: boxCheck,
    view: (c, s) => bench(boxSpec, boxBench, c, s),
    generate: (r, t, v) => {
      const shapes = (combo && r.chance(0.5)) || (!combo && t > 1)
      const syms = r.shuffle(range(8)).slice(0, 3)
      const top = combo ? 9 : 6 + t
      const items = shapes
        ? r.shuffle(syms.flatMap((s) => range(3).map((c) => [s, c]))).slice(0, 7 + (combo ? 1 : 0))
        : range(top + 1).map((n) => [n])
      const n = 3 + ((t + 1) >> 1) + (combo ? 1 : 0)
      const rules = [
        ...new Map(
          (shapes ? shapeRules(r, syms, combo) : combo ? comboRules(r, top) : numberRules(r, top)).map((x) => [JSON.stringify(x), x]),
        ).values(),
      ].slice(0, Math.min(7, n))
      let c: BoxConfig = {
        items,
        rules,
        truth: r.int(0, rules.length - 1),
        given: [],
        max: 6,
        predict: v === 'R' ? r.int(0, items.length - 1) : null,
      }
      c = temptingStart(boxSpec, c, r)
      const same = range(rules.length).some((a) =>
        range(a).some((b) => range(items.length).every((p) => boxSpec.out(c, a, p) === boxSpec.out(c, b, p))),
      )
      return same ? null : tune(boxSpec, c, v, t > 1 && v !== 'R' ? 2 : 1)
    },
  })
}
export const U01 = box('U01', false)
export const U10 = box('U10', true)

// ------------------------------------------------------------------ U02 alien abacus

const OPS = ['add', 'mul', 'max', 'min', 'dist', 'dbl', 'addone', 'first'] as const
interface AbacusConfig extends ProbeBase {
  readonly pairs: readonly (readonly number[])[]
  readonly ops: readonly (typeof OPS)[number][]
}
const applyOp = (k: (typeof OPS)[number], a: number, b: number): number =>
  ({
    add: a + b,
    mul: a * b,
    max: Math.max(a, b),
    min: Math.min(a, b),
    dist: Math.abs(a - b),
    dbl: 2 * a + b,
    addone: a + b + 1,
    first: 2 * a,
  })[k]
const abacusSpec: ProbeSpec<AbacusConfig> = {
  hyps: (c) => c.ops.length,
  probes: (c) => c.pairs.length,
  out: (c, h, p) => applyOp(at(c.ops, h), at(at(c.pairs, p), 0), at(at(c.pairs, p), 1)),
}
export const U02 = probeKit<AbacusConfig>(abacusSpec, {
  id: 'U02',
  check: obj<AbacusConfig>({ ...baseShape, pairs: list(list(int(0, 9), 2), 12), ops: list(oneOf(...OPS), 8) }),
  view: (c, s) =>
    bench(
      abacusSpec,
      {
        hyp: (q, h) => msg(`op.${at(q.ops, h)}`),
        probe: (q, p) => ({
          text: at(q.pairs, p).join(' , '),
          label: msg('abacus.pair', { a: at(at(q.pairs, p), 0), b: at(at(q.pairs, p), 1) }),
        }),
        result: (_, v) => num(v),
        facts: (q) => [msg('abacus.rule'), msg(q.predict === null ? 'box.find' : 'box.predict')],
      },
      c,
      s,
    ),
  generate: (r, t, v) => {
    const pairs = uniq([[0, 0], [2, 2], [1, 1], ...range(8).map(() => [r.int(0, 5), r.int(0, 5)])].map((x) => x.join()))
      .slice(0, 6 + (t >> 1))
      .map((x) => x.split(',').map(Number))
    const ops = r.shuffle(OPS).slice(0, 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
    return tune(
      abacusSpec,
      temptingStart(
        abacusSpec,
        {
          pairs: r.shuffle(pairs),
          ops,
          truth: r.int(0, ops.length - 1),
          given: [],
          max: 6,
          predict: v === 'R' ? r.int(0, pairs.length - 1) : null,
        },
        r,
      ),
      v,
      1,
    )
  },
})

// ------------------------------------------------------------------ U03 fickle compass

interface CompassConfig extends ProbeBase {
  readonly maps: readonly (readonly number[])[]
}
/** [sign, turn for cardinals, turn for diagonals] on eight directions. */
const compassSpec: ProbeSpec<CompassConfig> = {
  hyps: (c) => c.maps.length,
  probes: () => 8,
  out: (c, h, p) => {
    const [s = 1, a = 0, b = 0] = at(c.maps, h)
    return mod(s * p + (p % 2 ? b : a), 8)
  },
}
const bearing = (d: number): Face => ({ glyph: `bearing${d}`, label: msg(`bearing.${d}`) })
export const U03 = probeKit<CompassConfig>(compassSpec, {
  id: 'U03',
  check: obj<CompassConfig>({ ...baseShape, maps: list(list(int(-7, 7), 3), 8) }),
  view: (c, s) =>
    bench(
      compassSpec,
      {
        hyp: (q, h) => {
          const [g = 1, a = 0, b = 0] = at(q.maps, h)
          return msg(`compass.${g < 0 ? 'flip' : 'turn'}${a === b ? '' : '.split'}`, { a: a * 45, b: b * 45 })
        },
        probe: (_, p) => bearing(p),
        result: (_, v) => bearing(v),
        facts: (q) => [msg('compass.rule'), msg(q.predict === null ? 'box.find' : 'box.predict')],
      },
      c,
      s,
    ),
  generate: (r, t, v) => {
    const pool = [
      [1, 2, 2],
      [1, 4, 4],
      [1, 6, 6],
      [-1, 0, 0],
      [-1, 4, 4],
      [1, 2, 4],
      [1, 4, 2],
      [-1, 0, 4],
      [1, 2, 6],
      [1, 0, 4],
    ]
    const maps = r.shuffle(pool).slice(0, 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
    const truth = r.int(0, maps.length - 1)
    return tune(
      compassSpec,
      temptingStart(compassSpec, { maps, truth, given: [], max: 6, predict: v === 'R' ? r.int(0, 7) : null }, r),
      v,
      1,
    )
  },
})

// ------------------------------------------------------------------ U04 two machines

const MACHINES = ['add', 'mul', 'cap', 'mod'] as const
interface MachineConfig extends ProbeBase {
  readonly parts: readonly { k: (typeof MACHINES)[number]; n: number }[]
  readonly orders: readonly (readonly number[])[]
  readonly top: number
}
const runPart = (p: MachineConfig['parts'][number], x: number): number =>
  p.k === 'add' ? x + p.n : p.k === 'mul' ? x * p.n : p.k === 'cap' ? Math.min(x, p.n) : x % p.n
const machineSpec: ProbeSpec<MachineConfig> = {
  hyps: (c) => c.orders.length,
  probes: (c) => c.top + 1,
  out: (c, h, p) => at(c.orders, h).reduce((x, i) => runPart(at(c.parts, i), x), p),
}
const partMsg = (p: MachineConfig['parts'][number]): Msg => msg(`machine.${p.k}`, { n: p.n })
export const U04 = probeKit<MachineConfig>(machineSpec, {
  id: 'U04',
  check: obj<MachineConfig>({
    ...baseShape,
    parts: list(obj<MachineConfig['parts'][number]>({ k: oneOf(...MACHINES), n: int(1, 20) }), 4),
    orders: list(list(int(0, 3), 4), 8),
    top: int(3, 12),
  }),
  view: (c, s) =>
    bench(
      machineSpec,
      {
        hyp: (q, h) => msg('machine.order', { xs: at(q.orders, h).map((i) => partMsg(at(q.parts, i))) }),
        probe: (_, p) => num(p),
        result: (_, v) => num(v, 'mint'),
        facts: (q) => [msg('machine.rule'), msg(q.predict === null ? 'box.find' : 'box.predict')],
      },
      c,
      s,
    ),
  generate: (r, t, v) => {
    const parts = r
      .shuffle([
        { k: 'add' as const, n: r.int(1, 4) },
        { k: 'mul' as const, n: r.int(2, 3) },
        { k: 'cap' as const, n: r.int(4, 8) },
        { k: 'mod' as const, n: r.int(3, 6) },
      ])
      .slice(0, t > 1 ? 3 : 2)
    const orders = r.shuffle(permutations(parts.length)).slice(0, 2 + (t > 1 ? 1 + (t >> 1) : 0))
    const c: MachineConfig = {
      parts,
      orders,
      top: 7,
      truth: r.int(0, orders.length - 1),
      given: [],
      max: 6,
      predict: v === 'R' ? r.int(4, 7) : null,
    }
    const given = t < 2 ? range(8).filter((p) => p !== c.predict && machineSpec.out(c, 0, p) === machineSpec.out(c, 1, p)) : []
    return tune(machineSpec, given.length ? { ...c, given: [r.pick(given)] } : temptingStart(machineSpec, c, r), v, 1)
  },
})

// ------------------------------------------------------------------ U05 hidden weight

interface ScaleConfig extends ProbeBase {
  readonly n: number
  readonly cards: readonly { l: readonly number[]; r: readonly number[] }[]
  readonly light: boolean
}
/** Hypothesis h: stone h is odd. With `light` the sign is unknown, so h + n means stone h is light. */
const scaleSpec: ProbeSpec<ScaleConfig> = {
  hyps: (c) => c.n * (c.light ? 2 : 1),
  probes: (c) => c.cards.length,
  out: (c, h, p) => {
    const w = h < c.n ? 1 : -1
    const s = h % c.n
    const { l, r } = at(c.cards, p)
    const d = (l.includes(s) ? w : 0) - (r.includes(s) ? w : 0)
    return d === 0 ? 0 : d > 0 ? 1 : 2
  },
}
const TILT: readonly Face[] = [
  { glyph: 'level', label: msg('scale.level') },
  { glyph: 'tiltl', label: msg('scale.left') },
  { glyph: 'tiltr', label: msg('scale.right') },
]
export const U05 = probeKit<ScaleConfig>(scaleSpec, {
  id: 'U05',
  check: obj<ScaleConfig>({
    ...baseShape,
    n: int(3, 9),
    light: bool,
    cards: list(obj<ScaleConfig['cards'][number]>({ l: list(int(0, 8), 4), r: list(int(0, 8), 4) }), 8),
  }),
  view: (c, s) => {
    const last = s.seen[s.seen.length - 1]
    return bench(
      scaleSpec,
      {
        hyp: (q, h) => msg(h < q.n ? 'scale.heavy' : 'scale.light', { t: letter(h % q.n) }),
        probe: (q, p) => ({
          text: `${at(q.cards, p).l.map(letter).join('')}|${at(q.cards, p).r.map(letter).join('')}`,
          label: msg('scale.card', { a: at(q.cards, p).l.map(letter).join(' '), b: at(q.cards, p).r.map(letter).join(' ') }),
        }),
        result: (_, v) => at(TILT, v),
        scene: (q) =>
          last === undefined
            ? []
            : [
                {
                  kind: 'balance',
                  left: at(q.cards, last).l.map((i) => letterFace(i, 'mint')),
                  right: at(q.cards, last).r.map((i) => letterFace(i, 'mint')),
                  secret: true,
                  l: scaleSpec.out(q, q.truth, last) === 1 ? 1 : 0,
                  r: scaleSpec.out(q, q.truth, last) === 2 ? 1 : 0,
                },
              ],
        facts: (q) => [msg(q.light ? 'scale.rule.odd' : 'scale.rule', { n: q.n })],
      },
      c,
      s,
    )
  },
  generate: (r, t, v) => {
    const light = v === 'R' && t < 3 ? true : v === 'R'
    const n = light ? 3 + (t >> 1) : 4 + t + (v === 'O' ? 1 : 0)
    const cards = range(5 + (t >> 1)).map(() => {
      const k = r.int(1, Math.min(3, n >> 1))
      const x = r.shuffle(range(n))
      return { l: x.slice(0, k).sort((a, b) => a - b), r: x.slice(k, 2 * k).sort((a, b) => a - b) }
    })
    if (uniq(cards.map((x) => JSON.stringify(x))).length !== cards.length) return null
    return tune(scaleSpec, { n, light, cards, truth: r.int(0, n * (light ? 2 : 1) - 1), given: [], max: 6, predict: null }, v, 2)
  },
})

// ------------------------------------------------------------------ U06 boundary stones

interface EdgeConfig extends ProbeBase {
  readonly n: number
  readonly above: boolean
}
const edgeSpec: ProbeSpec<EdgeConfig> = { hyps: (c) => c.n, probes: (c) => c.n, out: (c, h, p) => ((c.above ? p >= h : p <= h) ? 1 : 0) }
export const U06 = probeKit<EdgeConfig>(edgeSpec, {
  id: 'U06',
  check: obj<EdgeConfig>({ ...baseShape, n: int(4, 24), above: bool }),
  view: (c, s) => {
    const v = bench(
      edgeSpec,
      {
        hyp: (q, h) => msg(q.above ? 'edge.first' : 'edge.last', { n: h + 1 }),
        probe: (_, p) => num(p + 1),
        result: (_, x) => yesNo(x),
        facts: (q) => [msg(q.above ? 'edge.rule.above' : 'edge.rule.below', { n: q.n }), msg('edge.ends')],
      },
      c,
      s,
    )
    const seen = seenAll(c, s)
    // The stones themselves are the tests. Only the answer needs its own row of tiles.
    const row: Scene = {
      kind: 'row',
      cells: range(c.n).map((i): Cell => ({
        face: num(i + 1),
        ...(s.said === null && s.seen.length < c.max && !seen.includes(i) && i !== c.predict ? { act: act('probe', i) } : {}),
        ...(seen.includes(i)
          ? { mark: edgeSpec.out(c, c.truth, i) ? ('ok' as const) : ('bad' as const) }
          : s.said === i
            ? { mark: 'focus' as const }
            : {}),
      })),
    }
    const name =
      c.predict === null
        ? [
            {
              label: msg('dock.conclude'),
              tiles: range(c.n).map((h) => ({
                face: { ...num(h + 1), label: msg(c.above ? 'edge.first' : 'edge.last', { n: h + 1 }) },
                ...(s.said === null ? { act: act('say', h) } : {}),
              })),
            },
          ]
        : []
    return { ...v, scenes: [row], docks: c.predict === null ? name : v.docks }
  },
  generate: (r, t, v) => {
    const n = [6, 8, 10, 12, 15][t] ?? 8
    const c: EdgeConfig = { n: n + (v === 'O' ? 1 : 0), above: v !== 'R', truth: 0, given: [], max: 0, predict: null }
    const worst = Math.ceil(Math.log2(c.n))
    // Endpoints are legitimate thresholds and are what trap levels test.
    const truth = v === 'T' ? r.pick([0, c.n - 1]) : r.int(0, c.n - 1)
    return { ...c, truth, max: worst + (v === 'D' ? 1 : 0) }
  },
})

// ------------------------------------------------------------------ U07 silent automaton

const AUTO = ['even', 'three', 'last', 'pair', 'reset', 'first', 'more'] as const
interface AutoConfig extends ProbeBase {
  readonly kinds: readonly (typeof AUTO)[number][]
  readonly inputs: readonly (readonly number[])[]
}
/** Inputs are strings of A (0) and B (1). The lamp shows the final state only. */
function automaton(k: (typeof AUTO)[number], xs: readonly number[]): number {
  const as = xs.filter((x) => x === 0).length
  switch (k) {
    case 'even':
      return as % 2
    case 'three':
      return as >= 3 ? 1 : 0
    case 'last':
      return xs[xs.length - 1] === 0 ? 1 : 0
    case 'pair':
      return xs.some((x, i) => i > 0 && x === 0 && xs[i - 1] === 0) ? 1 : 0
    case 'reset':
      return xs.reduce((s, x) => (x === 1 ? 0 : 1 - s), 0)
    case 'first':
      return xs[0] === 0 ? 1 : 0
    case 'more':
      return as > xs.length - as ? 1 : 0
  }
}
const autoSpec: ProbeSpec<AutoConfig> = {
  hyps: (c) => c.kinds.length,
  probes: (c) => c.inputs.length,
  out: (c, h, p) => automaton(at(c.kinds, h), at(c.inputs, p)),
}
export const U07 = probeKit<AutoConfig>(autoSpec, {
  id: 'U07',
  check: obj<AutoConfig>({ ...baseShape, kinds: list(oneOf(...AUTO), 7), inputs: list(list(int(0, 1), 6), 12) }),
  view: (c, s) =>
    bench(
      autoSpec,
      {
        hyp: (q, h) => msg(`auto.${at(q.kinds, h)}`),
        probe: (q, p) => {
          const t = at(q.inputs, p).map(letter).join('')
          return { text: t, label: text(t) }
        },
        result: (_, v) => ({ glyph: v ? 'on' : 'off', label: msg(v ? 'auto.lit' : 'auto.dark') }),
        facts: (q) => [msg('auto.rule'), msg(q.predict === null ? 'box.find' : 'box.predict')],
      },
      c,
      s,
    ),
  generate: (r, t, v) => {
    const kinds = r.shuffle(AUTO).slice(0, 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
    const inputs = uniq(
      range(12).map(() =>
        range(r.int(1, 3 + (t >> 1)))
          .map(() => r.int(0, 1))
          .join(''),
      ),
    )
      .slice(0, 6 + (t >> 1))
      .map((x) => x.split('').map(Number))
    return tune(
      autoSpec,
      temptingStart(
        autoSpec,
        { kinds, inputs, truth: r.int(0, kinds.length - 1), given: [], max: 6, predict: v === 'R' ? r.int(0, inputs.length - 1) : null },
        r,
      ),
      v,
      t > 1 && v !== 'R' ? 2 : 1,
    )
  },
})

// ------------------------------------------------------------------ U08 impossible room

interface RoomConfig {
  readonly w: number
  readonly h: number
  readonly start: number
  readonly moves: readonly (readonly number[])[]
  readonly goals: readonly number[]
  readonly want: 'blocked' | 'open'
}
interface RoomState {
  readonly at: number
  readonly claim: number | null
}
const hop = (c: RoomConfig, i: number, m: readonly number[]): number | null => {
  const x = (i % c.w) + at(m, 0)
  const y = Math.floor(i / c.w) + at(m, 1)
  return x < 0 || y < 0 || x >= c.w || y >= c.h ? null : y * c.w + x
}
const reachable = (c: RoomConfig): number[] => {
  const seen = [c.start]
  for (const i of seen)
    for (const m of c.moves) {
      const n = hop(c, i, m)
      if (n !== null && !seen.includes(n)) seen.push(n)
    }
  return seen
}
export const U08: Mechanic<RoomConfig, RoomState> = {
  id: 'U08',
  check: obj<RoomConfig>({
    w: int(3, 7),
    h: int(3, 7),
    start: int(0, 48),
    moves: list(list(int(-3, 3), 2), 8),
    goals: list(int(0, 48), 6),
    want: oneOf('blocked', 'open'),
  }),
  initial: (c) => ({ at: c.start, claim: null }),
  actions: (c, s) =>
    s.claim !== null
      ? []
      : [...c.moves.flatMap((m, i) => (hop(c, s.at, m) === null ? [] : [act('try', i)])), ...c.goals.map((_, i) => act('claim', i))],
  step: (c, s, a) => (a.t === 'claim' ? { ...s, claim: a.a ?? 0 } : { ...s, at: hop(c, s.at, at(c.moves, a.a ?? 0)) ?? s.at }),
  outcome: (c, s) => (s.claim === null ? 'open' : reachable(c).includes(at(c.goals, s.claim)) === (c.want === 'open') ? 'clear' : 'miss'),
  missTag: () => 'UNSUPPORTED_INFERENCE',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'grids',
        panes: [
          {
            title: msg('room.board'),
            w: c.w,
            cells: range(c.w * c.h).map((i): Cell => {
              const g = c.goals.indexOf(i)
              const m = c.moves.findIndex((x) => hop(c, s.at, x) === i)
              return {
                label: msg('grid.at', { r: Math.floor(i / c.w) + 1, c: (i % c.w) + 1 }),
                ...(g >= 0 ? { face: letterFace(g, 'amber') } : i === s.at ? { face: { glyph: 'who0', label: msg('room.you') } } : {}),
                ...(i === s.at
                  ? { on: true, mark: 'focus' as const }
                  : s.claim !== null && reachable(c).includes(i)
                    ? { mark: 'ok' as const }
                    : {}),
                act: m < 0 ? undefined : legalAct(U08.actions(c, s), act('try', m)),
              }
            }),
          },
        ],
      },
    ],
    facts: [msg(`room.${c.want}`), msg('room.moves', { xs: c.moves.map((m) => text(`(${at(m, 0)}, ${at(m, 1)})`)) }), msg('room.hint')],
    docks: [{ label: msg('dock.claim'), tiles: c.goals.map((_, i) => tile(U08.actions(c, s), act('claim', i), letterFace(i, 'amber'))) }],
    status:
      s.claim === null
        ? msg('room.now', { r: Math.floor(s.at / c.w) + 1, c: (s.at % c.w) + 1 })
        : msg('room.count', { n: reachable(c).length }),
  }),
  solve: (c) => {
    const r = reachable(c)
    return [
      act(
        'claim',
        c.goals.findIndex((g) => r.includes(g) === (c.want === 'open')),
      ),
    ]
  },
  // Picks the farthest goal, as if distance were the obstacle.
  naive: (c) => {
    const d = (i: number): number => Math.abs((i % c.w) - (c.start % c.w)) + Math.abs(Math.floor(i / c.w) - Math.floor(c.start / c.w))
    const far = [...c.goals].sort((a, b) => (c.want === 'open' ? d(a) - d(b) : d(b) - d(a)))[0] ?? 0
    return [act('claim', c.goals.indexOf(far))]
  },
  generate: (r, t, v) => {
    const w = 4 + (t >> 1)
    const sets = [
      [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ],
      [
        [2, 0],
        [0, 1],
        [-2, 0],
        [0, -1],
      ],
      [
        [2, 1],
        [-2, -1],
        [1, 2],
        [-1, -2],
        [1, -1],
        [-1, 1],
      ],
      [
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
        [1, 1],
        [-1, -1],
      ],
      [
        [3, 0],
        [-3, 0],
        [0, 1],
        [0, -1],
      ],
    ]
    const c: RoomConfig = {
      w,
      h: w,
      start: r.int(0, w * w - 1),
      moves: at(sets, r.int(0, Math.min(4, 1 + t))),
      goals: [],
      want: v === 'R' ? 'open' : 'blocked',
    }
    const ok = reachable(c)
    const rest = r.shuffle(range(w * w).filter((i) => i !== c.start))
    const yes = rest.filter((i) => ok.includes(i))
    const no = rest.filter((i) => !ok.includes(i))
    const n = 3 + ((t + 1) >> 1)
    const [one, many] = c.want === 'blocked' ? [no, yes] : [yes, no]
    return one.length < 1 || many.length < n ? null : { ...c, goals: r.shuffle([at(one, 0), ...many.slice(0, n - 1)]) }
  },
}

// ------------------------------------------------------------------ U09 one exception

const PAIR = ['gt', 'ge', 'ne', 'sumeven', 'prodeven', 'sumlt', 'sumle', 'double', 'bigsum', 'bothsmall'] as const
type PairRule = (typeof PAIR)[number]
interface ExceptConfig {
  readonly f: PairRule
  readonly g: PairRule
  readonly n: number
  readonly k: number
  readonly want: 'differ' | 'agree'
}
interface ExceptState {
  readonly a: number | null
  readonly b: number | null
}
const pairRule = (r: PairRule, a: number, b: number, k: number): boolean =>
  ({
    gt: a > b,
    ge: a >= b,
    ne: a !== b,
    sumeven: (a + b) % 2 === 0,
    prodeven: (a * b) % 2 === 0,
    sumlt: a + b < k,
    sumle: a + b <= k,
    double: a === 2 * b,
    bigsum: a + b > k,
    bothsmall: a < k && b < k,
  })[r]
const exceptHit = (c: ExceptConfig, a: number, b: number): boolean =>
  (pairRule(c.f, a, b, c.k) !== pairRule(c.g, a, b, c.k)) === (c.want === 'differ')
export const U09: Mechanic<ExceptConfig, ExceptState> = {
  id: 'U09',
  check: obj<ExceptConfig>({ f: oneOf(...PAIR), g: oneOf(...PAIR), n: int(3, 8), k: int(1, 12), want: oneOf('differ', 'agree') }),
  initial: () => ({ a: null, b: null }),
  actions: (c, s) => (s.a !== null ? [] : range(c.n).flatMap((a) => range(c.n).map((b) => act('give', a, b)))),
  step: (_, __, x) => ({ a: x.a ?? 0, b: x.b ?? 0 }),
  outcome: (c, s) => (s.a === null || s.b === null ? 'open' : exceptHit(c, s.a, s.b) ? 'clear' : 'miss'),
  missTag: () => 'PROBE_REDUNDANT',
  view: (c, s, held) => {
    const { a, b } = s
    const done = a !== null && b !== null
    const show = (r: PairRule): Msg | undefined => (done ? msg(pairRule(r, a, b, c.k) ? 'ui.yes' : 'ui.no') : undefined)
    return {
      scenes: [
        {
          kind: 'cards',
          cards: [
            { face: letterFace(0, 'mint'), title: msg(`pair2.${c.f}`, { k: c.k }), body: show(c.f) },
            { face: letterFace(1, 'amber'), title: msg(`pair2.${c.g}`, { k: c.k }), body: show(c.g) },
          ],
        },
        {
          kind: 'row',
          cells: [s.a ?? held, s.b].map((v): Cell =>
            v === null || v === undefined ? { label: msg('ui.blank') } : { face: num(v), mark: 'focus' },
          ),
        },
      ],
      facts: [msg(`except.${c.want}`), msg('except.domain', { n: c.n - 1 })],
      docks: [
        { label: msg('except.a'), tiles: range(c.n).map((i) => (done ? { face: num(i) } : { face: num(i), hold: i })) },
        {
          label: msg('except.b'),
          tiles: range(c.n).map((i) => (done || held === undefined ? { face: num(i) } : { face: num(i), act: act('give', held, i) })),
        },
      ],
      status: done ? msg('except.tried', { a, b }) : msg(held === undefined ? 'except.pick' : 'except.then', { a: held ?? 0 }),
    }
  },
  naive: () => [act('give', 1, 0)],
  generate: (r, t, v) => {
    const [f, g] = r.shuffle(PAIR) as [PairRule, PairRule]
    const c: ExceptConfig = { f, g, n: 5 + (t >> 1), k: r.int(3, 7), want: v === 'R' ? 'agree' : 'differ' }
    const hits = sum(range(c.n).flatMap((a) => range(c.n).map((b) => (exceptHit(c, a, b) ? 1 : 0))))
    // The exception must be rare enough to need thought, never unique by accident of the domain edge alone.
    return hits >= 1 && hits <= 9 - t ? c : null
  },
}
