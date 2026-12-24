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
  obj,
  oneOf,
  permutations,
  range,
  setAt,
  subsets,
  sum,
  uniq,
  type Action,
  type Cell,
  type EdgeV,
  type Mechanic,
  type Msg,
  type NodeV,
  type Outcome,
} from '../core.ts'
import { chooseWitness, chosen, fillKit, fillWitness, subsetKit } from '../kits.ts'
import { around, legalAct, letter, letterFace, person, personFace, text, tile } from '../shared.ts'
import { gridPlace } from './mutation.ts'

const ring = (i: number, n: number): { x: number; y: number } => ({
  x: Math.round(50 + 38 * Math.sin((2 * Math.PI * i) / n)),
  y: Math.round(50 - 38 * Math.cos((2 * Math.PI * i) / n)),
})

// ------------------------------------------------------------------ T01 river fork

interface RiverConfig {
  readonly ponds: readonly number[]
  readonly goal: readonly number[]
  readonly turns: readonly (readonly number[])[]
  readonly flows: readonly (readonly number[])[]
  readonly pull: boolean
}
interface RiverState {
  readonly p: readonly number[]
  readonly t: number
}
const pour = (p: readonly number[], from: number, to: number, n: number): number[] => {
  const k = Math.min(n, at(p, from))
  return setAt(setAt(p, from, at(p, from) - k), to, at(p, to) + k)
}
export const T01: Mechanic<RiverConfig, RiverState> = {
  id: 'T01',
  check: obj<RiverConfig>({
    ponds: list(int(0, 30), 6),
    goal: list(int(0, 60), 6),
    turns: list(list(int(0, 9), 2), 5),
    flows: list(list(int(0, 9), 3), 6),
    pull: bool,
  }),
  initial: (c) => ({ p: c.ponds, t: 0 }),
  actions: (c, s) =>
    s.t >= c.turns.length
      ? []
      : range(c.ponds.length)
          .filter((i) => i !== at(at(c.turns, s.t), 0))
          .map((i) => act('send', i)),
  step: (c, s, a) => {
    const [me = 0, n = 0] = at(c.turns, s.t)
    const other = a.a ?? 0
    const moved = c.pull ? pour(s.p, other, me, n) : pour(s.p, me, other, n)
    return { t: s.t + 1, p: c.flows.reduce<number[]>((q, [f = 0, to = 0, k = 0]) => pour(q, f, to, k), moved) }
  },
  outcome: (c, s) => (s.t < c.turns.length ? 'open' : eq(s.p, c.goal) ? 'clear' : 'miss'),
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => {
    const la = T01.actions(c, s)
    const cur = c.turns[s.t]
    const max = Math.max(...c.goal, ...s.p, 4)
    return {
      scenes: [
        {
          kind: 'gauges',
          style: 'pond',
          gauges: s.p.map((v, i) => ({
            name: msg('river.pond', { t: letter(i) }),
            value: v,
            max,
            goal: c.goal[i],
            act: legalAct(la, act('send', i)),
            tone: v === c.goal[i] ? ('mint' as const) : ('blue' as const),
          })),
        },
      ],
      facts: [
        msg('river.goal', { t: c.goal.join(', ') }),
        ...c.flows.map(([f = 0, to = 0, k = 0]) => msg('river.flow', { a: letter(f), b: letter(to), n: k })),
        ...c.turns.map(([i = 0, n = 0], k) => msg(c.pull ? 'river.pull' : 'river.push', { k: k + 1, a: letter(i), n })),
      ],
      factState: [],
      docks: [
        {
          label: cur ? msg(c.pull ? 'river.ask.pull' : 'river.ask.push', { a: letter(at(cur, 0)), n: at(cur, 1) }) : msg('dock.answer'),
          tiles: range(c.ponds.length).map((i) => tile(la, act('send', i), letterFace(i, 'blue'))),
        },
      ],
      status: msg('river.now', { t: s.p.join(', ') }),
    }
  },
  // Sends water straight to the emptiest pond and forgets that the stream moves next.
  naive: (c) => {
    let s = T01.initial(c)
    return c.turns.map(() => {
      const la = T01.actions(c, s)
      const lack = (i: number): number => (at(c.goal, i) - at(s.p, i)) * (c.pull ? -1 : 1)
      const a = [...la].sort((x, y) => lack(y.a ?? 0) - lack(x.a ?? 0) || (y.a ?? 0) - (x.a ?? 0))[0] ?? act('send', 0)
      s = T01.step(c, s, a)
      return a
    })
  },
  generate: (r, t, v) => {
    const n = 3 + ((t + 1) >> 1 > 1 ? 1 : 0)
    const turns = range(1 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)).map(() => [r.int(0, n - 1), r.int(1, 3)])
    const flows = range(1 + (t > 1 ? 1 : 0)).map(() => {
      const [a, b] = r.shuffle(range(n)) as [number, number]
      return [a, b, r.int(1, 2)]
    })
    const c: RiverConfig = { ponds: range(n).map(() => r.int(1, 6)), goal: [], turns, flows, pull: v === 'R' }
    let s: RiverState = { p: c.ponds, t: 0 }
    while (s.t < turns.length) s = T01.step(c, s, r.pick(T01.actions(c, s)))
    return { ...c, goal: s.p }
  },
}

// ------------------------------------------------------------------ T02 light relay

interface RelayConfig {
  readonly n: number
  readonly feeds: readonly (readonly number[])[]
  readonly sources: readonly number[]
  readonly start: readonly number[]
  readonly goal: readonly number[]
  readonly ticks: number
  readonly xor: boolean
}
interface RelayState {
  readonly on: readonly number[]
  readonly t: number
}
export const T02: Mechanic<RelayConfig, RelayState> = {
  id: 'T02',
  check: obj<RelayConfig>({
    n: int(3, 7),
    feeds: list(list(int(0, 6), 2), 10),
    sources: list(int(0, 6), 2),
    start: list(int(0, 1), 7),
    goal: list(int(0, 1), 7),
    ticks: int(1, 6),
    xor: bool,
  }),
  initial: (c) => ({ on: c.start, t: 0 }),
  actions: (c, s) => (s.t >= c.ticks ? [] : range(2 ** c.sources.length).map((m) => act('tick', m))),
  step: (c, s, a) => ({
    t: s.t + 1,
    on: s.on.map((_, i) => {
      const k = c.sources.indexOf(i)
      const input = c.feeds.filter((f) => f[1] === i).map((f) => at(s.on, at(f, 0)))
      const press = k >= 0 ? ((a.a ?? 0) >> k) & 1 : 0
      return c.xor ? (sum(input) + press) % 2 : input.includes(1) || press === 1 ? 1 : 0
    }),
  }),
  outcome: (c, s) => (s.t < c.ticks ? 'open' : eq(s.on, c.goal) ? 'clear' : 'miss'),
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'graph',
        nodes: s.on.map((v, i) => ({
          ...ring(i, c.n),
          face: { text: letter(i), label: msg(v ? 'lamp.on' : 'lamp.off', { t: letter(i) }) },
          on: v === 1,
          goal: c.goal[i] === 1,
        })),
        edges: c.feeds.map(([a = 0, b = 0]) => ({ a, b, directed: true })),
      },
    ],
    facts: [
      msg('relay.rule'),
      msg(c.xor ? 'relay.xor' : 'relay.or'),
      msg('relay.goal', { xs: c.goal.flatMap((v, i) => (v ? [text(letter(i))] : [])), n: c.ticks }),
    ],
    docks: [
      {
        label: msg('dock.tick', { n: s.t + 1, m: c.ticks }),
        tiles: range(2 ** c.sources.length).map((m) =>
          tile(
            T02.actions(c, s),
            act('tick', m),
            m === 0
              ? { glyph: 'wait', label: msg('relay.wait') }
              : {
                  text: c.sources
                    .filter((_, k) => (m >> k) & 1)
                    .map(letter)
                    .join('+'),
                  label: msg('relay.press', {
                    t: c.sources
                      .filter((_, k) => (m >> k) & 1)
                      .map(letter)
                      .join('+'),
                  }),
                },
          ),
        ),
      },
    ],
    status: msg('relay.now', { t: s.t, m: c.ticks, xs: s.on.flatMap((v, i) => (v ? [text(letter(i))] : [])) }),
  }),
  // Presses only on the last beat, as if light arrived at once.
  naive: (c) => range(c.ticks).map((k) => act('tick', k === c.ticks - 1 ? 2 ** c.sources.length - 1 : 0)),
  generate: (r, t, v) => {
    const n = 4 + (t >> 1)
    const sources = t > 0 ? [0, 1] : [0]
    const feeds = [
      ...range(n - sources.length, sources.length).map((i) => [r.int(Math.max(0, i - 2), i - 1), i]),
      ...(t > 1 ? [[r.int(0, n - 2), n - 1]] : []),
      ...(t > 2 ? [[n - 1, r.int(0, 1)]] : []),
    ]
    if (uniq(feeds.map((f) => f.join())).length !== feeds.length || feeds.some((f) => f[0] === f[1])) return null
    const c: RelayConfig = {
      n,
      feeds,
      sources,
      start: range(n).map(() => (v === 'R' ? 1 : 0)),
      goal: [],
      ticks: 3 + ((t + 1) >> 1) - (v === 'D' ? 1 : 0),
      xor: t > 2 || v === 'R',
    }
    let s = T02.initial(c)
    while (s.t < c.ticks) s = T02.step(c, s, r.pick(T02.actions(c, s)))
    return sum(s.on) === 0 && v !== 'R' ? null : { ...c, goal: s.on }
  },
}

// ------------------------------------------------------------------ T03 rescue line

interface RescueConfig {
  readonly gates: readonly (readonly number[])[]
  readonly slots: number
}
interface RescueState {
  readonly t: number
  readonly safe: readonly number[]
}
export const T03: Mechanic<RescueConfig, RescueState> = {
  id: 'T03',
  check: obj<RescueConfig>({ gates: list(list(int(1, 9), 2), 7), slots: int(2, 9) }),
  initial: () => ({ t: 0, safe: [] }),
  actions: (c, s) =>
    T03.outcome(c, s) !== 'open'
      ? []
      : [
          ...c.gates.flatMap(([o = 1, z = 1], i) => (!s.safe.includes(i) && s.t + 1 >= o && s.t + 1 <= z ? [act('save', i)] : [])),
          act('wait'),
        ],
  step: (_, s, a) => ({ t: s.t + 1, safe: a.t === 'save' ? [...s.safe, a.a ?? 0].sort((x, y) => x - y) : s.safe }),
  outcome: (c, s): Outcome => {
    if (s.safe.length === c.gates.length) return 'clear'
    return s.t >= c.slots || c.gates.some(([, z = 0], i) => !s.safe.includes(i) && z <= s.t) ? 'miss' : 'open'
  },
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'grids',
        panes: [
          {
            title: msg('rescue.board', { n: Math.min(s.t + 1, c.slots) }),
            w: c.slots,
            cells: c.gates.flatMap(([o = 1, z = 1], i) =>
              range(c.slots, 1).map((k): Cell => ({
                on: k >= o && k <= z,
                label: msg('rescue.cell', { a: person(i), n: k }),
                ...(k === o ? { face: personFace(i) } : {}),
                ...(s.safe.includes(i)
                  ? { mark: 'ok' as const }
                  : k <= s.t
                    ? { mark: 'wall' as const }
                    : k === s.t + 1
                      ? { mark: 'focus' as const }
                      : {}),
                act: k === s.t + 1 ? legalAct(T03.actions(c, s), act('save', i)) : undefined,
              })),
            ),
          },
        ],
      },
    ],
    facts: [msg('rescue.rule'), ...c.gates.map(([o = 1, z = 1], i) => msg('rescue.gate', { a: person(i), o, z }))],
    docks: [
      {
        label: msg('dock.slot', { n: Math.min(s.t + 1, c.slots), m: c.slots }),
        tiles: [
          ...c.gates.map((_, i) => tile(T03.actions(c, s), act('save', i), personFace(i), s.safe.includes(i))),
          tile(T03.actions(c, s), act('wait'), { glyph: 'wait', label: msg('relay.wait') }),
        ],
      },
    ],
    status: msg('rescue.now', { n: s.safe.length, m: c.gates.length }),
  }),
  // Always takes the first open gate on the list.
  naive: (c) => {
    let s = T03.initial(c)
    const out: Action[] = []
    while (T03.outcome(c, s) === 'open') {
      const a = at(T03.actions(c, s), 0)
      out.push(a)
      s = T03.step(c, s, a)
    }
    return out
  },
  generate: (r, t, v) => {
    const n = 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)
    const slots = n + (v === 'R' ? 1 : 0)
    const at0 = r.shuffle(range(slots, 1)).slice(0, n)
    return {
      slots,
      gates: at0.map((k) => [v === 'D' && t < 2 ? 1 : Math.max(1, k - r.int(0, 2)), Math.min(slots, k + r.int(0, v === 'O' ? 1 : 2))]),
    }
  },
}

// ------------------------------------------------------------------ T04 forest watch

interface FireConfig {
  readonly w: number
  readonly h: number
  readonly fire: readonly number[]
  readonly homes: readonly number[]
  readonly rocks: readonly number[]
  readonly diag: boolean
  readonly origin: number
}
interface FireState {
  readonly fire: readonly number[]
  readonly walls: readonly number[]
  readonly pick: number | null
}
function spread(c: FireConfig, fire: readonly number[], walls: readonly number[]): number[] {
  const near = (i: number): number[] => {
    if (!c.diag) return around(i, c.w, c.h)
    const x = i % c.w
    const y = Math.floor(i / c.w)
    return range(9).flatMap((k) => {
      const nx = x + (k % 3) - 1
      const ny = y + Math.floor(k / 3) - 1
      return k !== 4 && nx >= 0 && ny >= 0 && nx < c.w && ny < c.h ? [ny * c.w + nx] : []
    })
  }
  return uniq([...fire, ...fire.flatMap(near).filter((i) => !walls.includes(i) && !c.rocks.includes(i))]).sort((a, b) => a - b)
}
const burnt = (c: FireConfig, from: number): number[] => range(c.origin).reduce<number[]>((f) => spread(c, f, []), [from])
export const T04: Mechanic<FireConfig, FireState> = {
  id: 'T04',
  check: obj<FireConfig>({
    w: int(3, 6),
    h: int(3, 6),
    fire: list(int(0, 35), 36),
    homes: list(int(0, 35), 6),
    rocks: list(int(0, 35), 14),
    diag: bool,
    origin: int(0, 4),
  }),
  initial: (c) => ({ fire: c.fire, walls: [], pick: null }),
  actions: (c, s) => {
    if (T04.outcome(c, s) !== 'open') return []
    if (c.origin) return c.fire.map((i) => act('origin', i))
    return range(c.w * c.h)
      .filter((i) => !s.fire.includes(i) && !s.walls.includes(i) && !c.rocks.includes(i) && !c.homes.includes(i))
      .map((i) => act('wall', i))
  },
  step: (c, s, a) => {
    if (a.t === 'origin') return { ...s, pick: a.a ?? 0 }
    const walls = [...s.walls, a.a ?? 0].sort((x, y) => x - y)
    return { ...s, walls, fire: spread(c, s.fire, walls) }
  },
  outcome: (c, s) => {
    if (c.origin) return s.pick === null ? 'open' : eq(burnt(c, s.pick), c.fire) ? 'clear' : 'miss'
    if (c.homes.some((i) => s.fire.includes(i))) return 'miss'
    let f = s.fire
    for (let k = 0; k < c.w * c.h; k++) f = spread(c, f, s.walls)
    return c.homes.some((i) => f.includes(i)) ? 'open' : 'clear'
  },
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'grids',
        panes: [
          {
            title: msg('fire.map'),
            w: c.w,
            cells: range(c.w * c.h).map((i): Cell => ({
              label: gridPlace(i, c.w),
              act: legalAct(T04.actions(c, s), act(c.origin ? 'origin' : 'wall', i)),
              ...(s.fire.includes(i)
                ? { mark: 'fire' as const, on: true, ...(s.pick === i ? { face: { glyph: 'flame', label: msg('sym.flame') } } : {}) }
                : c.homes.includes(i)
                  ? { mark: 'home' as const, face: { glyph: 'home', label: msg('fire.home') } }
                  : s.walls.includes(i) || c.rocks.includes(i)
                    ? { mark: 'wall' as const }
                    : {}),
            })),
          },
        ],
      },
    ],
    facts: [msg(c.origin ? 'fire.origin' : 'fire.rule', { n: c.origin }), msg(c.diag ? 'fire.diag' : 'fire.side')],
    docks: [],
    status: msg(c.origin ? 'fire.count' : 'fire.now', { n: s.fire.length, m: s.walls.length }),
  }),
  // Walls the cell beside the first home rather than the choke point.
  naive: (c) => {
    if (c.origin) return [act('origin', at(c.fire, 0))]
    let s = T04.initial(c)
    const out: Action[] = []
    while (T04.outcome(c, s) === 'open' && out.length < 12) {
      const la = T04.actions(c, s)
      const a = la.find((x) => around(at(c.homes, 0), c.w, c.h).includes(x.a ?? -1)) ?? la[0]
      if (!a) break
      out.push(a)
      s = T04.step(c, s, a)
    }
    return out
  },
  generate: (r, t, v) => {
    const w = 4 + (t > 0 ? 1 : 0)
    const h = 4 + (t > 2 ? 1 : 0)
    const cells = r.shuffle(range(w * h))
    const rocks = cells.slice(3, 3 + 3 + t)
    const base: FireConfig = {
      w,
      h,
      fire: [at(cells, 0)],
      homes: v === 'R' ? [] : cells.slice(1, 2 + (t > 1 ? 1 : 0)),
      rocks,
      diag: t > 2,
      origin: 0,
    }
    if (v === 'R') {
      const c = { ...base, origin: 2 + (t > 1 ? 1 : 0) }
      const fire = burnt(c, at(cells, 0))
      return fire.length > 4 && fire.filter((i) => eq(burnt(c, i), fire)).length === 1 ? { ...c, fire } : null
    }
    return base.homes.some((i) => around(i, w, h).includes(at(cells, 0))) ? null : base
  },
}

// ------------------------------------------------------------------ T05 power grid

interface GridConfig {
  readonly n: number
  readonly cables: readonly (readonly number[])[]
  readonly homes: readonly number[]
  readonly cap: number
  readonly full: boolean
}
const lit = (c: GridConfig, p: readonly number[]): number[] => {
  let seen = [0]
  for (let k = 0; k < c.n; k++)
    seen = uniq([
      ...seen,
      ...p.flatMap((i) => {
        const [a = 0, b = 0] = at(c.cables, i)
        return seen.includes(a) ? [b] : seen.includes(b) ? [a] : []
      }),
    ])
  return seen
}
const cableCost = (c: GridConfig, p: readonly number[]): number => sum(p.map((i) => at(at(c.cables, i), 2)))
const powered = (c: GridConfig, p: readonly number[]): boolean => {
  const l = lit(c, p)
  return c.homes.every((x) => l.includes(x))
}
export const T05 = subsetKit<GridConfig>(
  (c) => c.cables.length,
  (c) => c.full,
  (c, p) => powered(c, p) && cableCost(c, p) <= c.cap,
  {
    id: 'T05',
    check: obj<GridConfig>({ n: int(4, 7), cables: list(list(int(0, 30), 3), 10), homes: list(int(1, 6), 5), cap: int(1, 90), full: bool }),
    missTag: (c, s) => (cableCost(c, chosen(s)) > c.cap ? 'BUDGET_EXCEEDED' : 'CONSTRAINT_BROKEN'),
    solve: (c) =>
      subsets(c.cables.length)
        .filter((p) => powered(c, p) && cableCost(c, p) <= c.cap)
        .map((p) => chooseWitness(c.full, c.cables.length, p))
        .sort((a, b) => a.length - b.length)[0] ?? [],
    view: (c, s) => {
      const p = chosen(s)
      const on = lit(c, p)
      const cost = cableCost(c, p)
      return {
        scenes: [
          {
            kind: 'graph',
            nodes: range(c.n).map((i): NodeV => ({
              ...ring(i, c.n),
              face:
                i === 0
                  ? { glyph: 'plug', label: msg('power.source') }
                  : c.homes.includes(i)
                    ? { glyph: 'home', label: msg('power.home', { t: letter(i) }) }
                    : letterFace(i),
              on: on.includes(i),
              goal: c.homes.includes(i),
            })),
            edges: c.cables.map(([a = 0, b = 0, k = 0], i): EdgeV => ({
              a,
              b,
              on: at(s.on, i),
              text: String(k),
              act: s.done ? undefined : act('put', i),
            })),
          },
          {
            kind: 'gauges',
            style: 'bar',
            gauges: [
              {
                name: msg('power.load'),
                value: cost,
                max: Math.max(c.cap, sum(c.cables.map((x) => at(x, 2)))),
                goal: c.cap,
                tone: cost > c.cap ? 'rose' : 'mint',
              },
            ],
          },
        ],
        facts: [msg('power.rule', { n: c.cap }), msg('power.shared')],
        docks: [
          {
            label: msg('dock.cables'),
            tiles: c.cables.map(([a = 0, b = 0, k = 0], i) => ({
              face: { text: `${letter(a)}${letter(b)} ${k}`, label: msg('power.cable', { a: letter(a), b: letter(b), n: k }) },
              used: at(s.on, i),
              ...(s.done ? {} : { act: act('put', i) }),
            })),
          },
        ],
        go: goButton(!s.done),
        status: msg('power.now', { n: c.homes.filter((x) => on.includes(x)).length, m: c.homes.length, k: cost, cap: c.cap }),
      }
    },
    // Adds the cheapest cables until every home lights up.
    naive: (c) => {
      const p: number[] = []
      for (const i of range(c.cables.length).sort((a, b) => at(at(c.cables, a), 2) - at(at(c.cables, b), 2) || a - b)) {
        if (powered(c, p)) break
        p.push(i)
      }
      return chooseWitness(c.full, c.cables.length, p)
    },
    generate: (r, t, v) => {
      const n = 5 + (t > 2 ? 1 : 0)
      const pairs = r
        .shuffle(
          range(n).flatMap((a) =>
            range(n)
              .filter((b) => b > a)
              .map((b) => [a, b]),
          ),
        )
        .slice(0, n + 1 + (t > 1 ? 1 : 0))
      const c: GridConfig = {
        n,
        cables: pairs.map((x) => [...x, r.int(1, 6)]),
        homes: r
          .shuffle(range(n - 1, 1))
          .slice(0, 2 + (t > 2 ? 1 : 0))
          .sort((a, b) => a - b),
        cap: 90,
        full: v === 'R',
      }
      const costs = subsets(c.cables.length)
        .filter((p) => powered(c, p))
        .map((p) => cableCost(c, p))
      return costs.length ? { ...c, cap: Math.min(...costs) + (v === 'D' ? 1 : 0) } : null
    },
  },
)

// ------------------------------------------------------------------ T06 busy station

interface StationConfig {
  readonly jobs: readonly (readonly number[])[]
  readonly bound: number
  readonly back: boolean
}
const serve = (c: StationConfig, p: readonly number[]): { wait: number; late: boolean; ends: number[] } => {
  let clock = 0
  let wait = 0
  let late = false
  const ends: number[] = []
  for (const i of c.back ? [...p].reverse() : p) {
    const [d = 0, due = 0] = at(c.jobs, i)
    wait += clock
    clock += d
    ends.push(clock)
    if (clock > due) late = true
  }
  return { wait, late, ends }
}
const stationBest = (c: StationConfig): number[] | undefined =>
  permutations(c.jobs.length)
    .filter((p) => !serve(c, p).late)
    .sort((a, b) => serve(c, a).wait - serve(c, b).wait)[0]
export const T06 = fillKit<StationConfig>(
  (c) => c.jobs.length,
  (c, s) => range(c.jobs.length).filter((i) => !s.p.includes(i)),
  (c, p) => {
    const x = serve(c, p)
    return !x.late && x.wait <= c.bound
  },
  {
    id: 'T06',
    check: obj<StationConfig>({ jobs: list(list(int(1, 60), 2), 6), bound: int(0, 200), back: bool }),
    missTag: (c, s) => (serve(c, s.p).late ? 'DELAY_IGNORED' : 'BUDGET_EXCEEDED'),
    solve: (c) => fillWitness(stationBest(c) ?? []),
    view: (c, s) => {
      const x = serve(c, s.p)
      const full = s.p.length === c.jobs.length
      return {
        scenes: [
          {
            kind: 'row',
            cells: range(c.jobs.length).map((k): Cell => {
              const i = s.p[k]
              return i === undefined
                ? { label: msg('ui.blank') }
                : {
                    face: personFace(i),
                    mark:
                      s.done && full ? (at(x.ends, c.back ? c.jobs.length - 1 - k : k) <= at(at(c.jobs, i), 1) ? 'ok' : 'bad') : 'focus',
                  }
            }),
          },
        ],
        facts: [
          msg('station.rule', { n: c.bound }),
          msg(c.back ? 'station.back' : 'station.front'),
          ...c.jobs.map(([d = 0, due = 0], i) => msg('station.job', { a: person(i), d, due })),
        ],
        docks: [
          {
            label: msg('dock.people'),
            tiles: c.jobs.map((_, i) =>
              s.p.includes(i) ? { face: personFace(i), used: true } : { face: personFace(i), ...(s.done ? {} : { act: act('pick', i) }) },
            ),
          },
        ],
        go: goButton(!s.done && full),
        status: s.done
          ? msg(x.late ? 'station.late' : 'station.wait', { n: x.wait, m: c.bound })
          : msg('ui.filled', { n: s.p.length, m: c.jobs.length }),
      }
    },
    // Shortest job first, whatever the deadlines say.
    naive: (c) => {
      const o = range(c.jobs.length).sort((a, b) => at(at(c.jobs, a), 0) - at(at(c.jobs, b), 0) || a - b)
      return fillWitness(c.back ? o.reverse() : o)
    },
    generate: (r, t, v) => {
      const n = 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)
      if (n > 6) return null
      const d = range(n).map(() => r.int(1, 7))
      const total = sum(d)
      const c: StationConfig = {
        jobs: d.map((x) => [x, r.chance(0.45) ? r.int(x, Math.max(x, total - 2)) : total]),
        bound: 0,
        back: v === 'R',
      }
      const best = stationBest(c)
      return best ? { ...c, bound: serve(c, best).wait + (v === 'D' ? 1 : 0) } : null
    },
  },
)

// ------------------------------------------------------------------ T07 growing city

interface CityConfig {
  readonly turns: number
  readonly coins: number
  readonly farms: number
  readonly homes: number
  readonly price: readonly number[]
  readonly yield: number
  readonly upkeep: number
  readonly goalHomes: number
  readonly goalCoins: number
  readonly sell: boolean
}
interface CityState {
  readonly t: number
  readonly coins: number
  readonly farms: number
  readonly homes: number
}
const cityStep = (c: CityConfig, s: CityState, a: Action): CityState => {
  const n = { ...s, t: s.t + 1 }
  if (a.t === 'farm') {
    n.coins -= at(c.price, 0)
    n.farms++
  }
  if (a.t === 'home') {
    n.coins -= at(c.price, 1)
    n.homes++
  }
  if (a.t === 'sell') {
    n.coins += 2
    n.homes--
  }
  n.coins += n.farms * c.yield - n.homes * c.upkeep
  return n
}
export const T07: Mechanic<CityConfig, CityState> = {
  id: 'T07',
  check: obj<CityConfig>({
    turns: int(2, 9),
    coins: int(0, 40),
    farms: int(0, 6),
    homes: int(0, 8),
    price: list(int(1, 20), 2),
    yield: int(1, 6),
    upkeep: int(0, 5),
    goalHomes: int(0, 12),
    goalCoins: int(0, 99),
    sell: bool,
  }),
  initial: (c) => ({ t: 0, coins: c.coins, farms: c.farms, homes: c.homes }),
  actions: (c, s) =>
    T07.outcome(c, s) !== 'open'
      ? []
      : [
          ...(s.coins >= at(c.price, 0) ? [act('farm')] : []),
          ...(s.coins >= at(c.price, 1) ? [act('home')] : []),
          ...(c.sell && s.homes > 0 ? [act('sell')] : []),
          act('save'),
        ],
  step: cityStep,
  outcome: (c, s) => (s.coins < 0 ? 'miss' : s.t < c.turns ? 'open' : s.homes >= c.goalHomes && s.coins >= c.goalCoins ? 'clear' : 'miss'),
  missTag: (_, s) => (s.coins < 0 ? 'BUDGET_EXCEEDED' : 'DELAY_IGNORED'),
  view: (c, s) => {
    const la = T07.actions(c, s)
    const b = (t: string, p: Record<string, number>): ReturnType<typeof tile> => tile(la, act(t), { glyph: t, label: msg(`city.${t}`, p) })
    return {
      scenes: [
        {
          kind: 'gauges',
          style: 'bar',
          gauges: [
            {
              name: msg('city.coins'),
              value: Math.max(0, s.coins),
              max: Math.max(12, c.goalCoins, s.coins),
              goal: c.goalCoins,
              tone: 'amber',
            },
            { name: msg('city.homes'), value: s.homes, max: Math.max(c.goalHomes, s.homes, 3), goal: c.goalHomes, tone: 'mint' },
            { name: msg('city.farms'), value: s.farms, max: Math.max(4, s.farms), tone: 'blue' },
          ],
        },
      ],
      facts: [
        msg('city.goal', { h: c.goalHomes, c: c.goalCoins, n: c.turns }),
        msg('city.farmrule', { p: at(c.price, 0), y: c.yield }),
        msg('city.homerule', { p: at(c.price, 1), u: c.upkeep }),
      ],
      docks: [
        {
          label: msg('dock.turn', { n: Math.min(s.t + 1, c.turns), m: c.turns }),
          tiles: [
            b('farm', { p: at(c.price, 0) }),
            b('home', { p: at(c.price, 1) }),
            ...(c.sell ? [b('sell', { p: 2 })] : []),
            b('save', {}),
          ],
        },
      ],
      status: msg('city.now', { c: s.coins, d: s.farms * c.yield - s.homes * c.upkeep }),
    }
  },
  // Buys homes the moment they are affordable.
  naive: (c) => {
    let s = T07.initial(c)
    const out: Action[] = []
    while (T07.outcome(c, s) === 'open') {
      const la = T07.actions(c, s)
      const a = la.find((x) => x.t === 'home') ?? act('save')
      out.push(a)
      s = cityStep(c, s, a)
    }
    return out
  },
  generate: (r, t, v) => {
    const R = v === 'R'
    const c: CityConfig = {
      turns: 4 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0),
      coins: r.int(4, 7),
      farms: R ? 1 : r.int(0, 1),
      homes: R ? r.int(3, 4) : 0,
      price: [r.int(2, 4), r.int(3, 5)],
      yield: r.int(1, 2) + (t > 2 ? 1 : 0),
      upkeep: 1,
      goalHomes: 0,
      goalCoins: 0,
      sell: R,
    }
    // Walk every plan, then ask for a result only a few plans reach.
    let layer = new Map([[JSON.stringify(T07.initial(c)), T07.initial(c)]])
    for (let k = 0; k < c.turns; k++) {
      const next = new Map<string, CityState>()
      for (const s of layer.values())
        for (const a of ['farm', 'home', 'sell', 'save']) {
          if (
            (a === 'farm' && s.coins < at(c.price, 0)) ||
            (a === 'home' && s.coins < at(c.price, 1)) ||
            (a === 'sell' && (!c.sell || s.homes < 1))
          )
            continue
          const n = cityStep(c, s, act(a))
          if (n.coins >= 0) next.set(JSON.stringify(n), n)
        }
      layer = next
    }
    const ends = [...layer.values()].filter((s) => s.homes >= (R ? 1 : 2))
    if (!ends.length) return null
    const homes = R ? r.int(1, 3) : Math.max(...ends.map((s) => s.homes)) - (v === 'D' ? 1 : 0)
    const coins = Math.max(-1, ...ends.filter((s) => s.homes >= homes).map((s) => s.coins))
    return coins < 0 || homes < 1 ? null : { ...c, goalHomes: homes, goalCoins: Math.max(0, coins - (v === 'D' ? 2 : 0)) }
  },
}

// ------------------------------------------------------------------ T08 echo loop

interface LoopConfig {
  readonly wires: readonly (readonly number[])[]
  readonly start: readonly number[]
  readonly blink: boolean
}
interface LoopState {
  readonly pin: readonly [number, number] | null
}
/** Every node copies (or inverts) one other node from the previous tick. Node 0 is the alarm. */
const loopRun = (c: LoopConfig, pin: LoopState['pin'], ticks: number): number[][] => {
  const out = [pin ? setAt(c.start, pin[0], pin[1]) : [...c.start]]
  for (let k = 0; k < ticks; k++)
    out.push(c.wires.map(([src = 0, neg = 0], i) => (pin && pin[0] === i ? pin[1] : mod(at(at(out, k), src) + neg, 2))))
  return out
}
const loopGood = (c: LoopConfig, pin: LoopState['pin']): boolean => {
  const run = loopRun(c, pin, 24).slice(16)
  return c.blink ? uniq(run.map((x) => x[0])).length === 2 : run.every((x) => eq(x, run[0]) && x[0] === 0)
}
export const T08: Mechanic<LoopConfig, LoopState> = {
  id: 'T08',
  check: obj<LoopConfig>({ wires: list(list(int(0, 6), 2), 6), start: list(int(0, 1), 6), blink: bool }),
  initial: () => ({ pin: null }),
  actions: (c, s) => (s.pin ? [] : range(c.wires.length - 1, 1).flatMap((i) => [act('pin', i, 0), act('pin', i, 1)])),
  step: (_, __, a) => ({ pin: [a.a ?? 0, a.b ?? 0] }),
  outcome: (c, s) => (!s.pin ? 'open' : loopGood(c, s.pin) ? 'clear' : 'miss'),
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => {
    const n = c.wires.length
    const pane = (title: string, pin: LoopState['pin']): { title: Msg; w: number; cells: Cell[] } => {
      const run = loopRun(c, pin, 7)
      return {
        title: msg(title),
        w: 8,
        cells: range(n).flatMap((i) =>
          run.map((x, k): Cell => ({
            on: x[i] === 1,
            label: msg('loop.cell', { t: letter(i), n: k }),
            ...(k === 0 ? { face: letterFace(i) } : {}),
            ...(pin && pin[0] === i ? { mark: 'focus' as const } : {}),
          })),
        ),
      }
    }
    return {
      scenes: [
        {
          kind: 'graph',
          nodes: range(n).map((i) => ({
            ...ring(i, n),
            face: i === 0 ? { glyph: 'bell', label: msg('loop.alarm') } : letterFace(i),
            on: (s.pin?.[0] === i ? s.pin[1] : c.start[i]) === 1,
          })),
          edges: c.wires.map(([src = 0, neg = 0], i) => ({ a: src, b: i, directed: true, ...(neg ? { text: '≠' } : {}) })),
        },
        { kind: 'grids', panes: [pane('loop.before', null), ...(s.pin ? [pane('loop.after', s.pin)] : [])] },
      ],
      facts: [
        msg(c.blink ? 'loop.blink' : 'loop.calm'),
        ...c.wires.map(([src = 0, neg = 0], i) => msg(neg ? 'loop.not' : 'loop.copy', { a: letter(i), b: letter(src) })),
        msg('loop.pin'),
      ],
      docks: [
        {
          label: msg('dock.pin'),
          tiles: range(n - 1, 1).flatMap((i) =>
            [1, 0].map((v) =>
              tile(T08.actions(c, s), act('pin', i, v), {
                text: letter(i),
                glyph: v ? 'on' : 'off',
                label: msg(v ? 'loop.on' : 'loop.off', { t: letter(i) }),
              }),
            ),
          ),
        },
      ],
      status: msg(s.pin ? 'loop.done' : 'loop.open'),
    }
  },
  // Switches off the neighbour that currently feeds the alarm.
  naive: (c) => {
    const [src = 1] = at(c.wires, 0)
    return [act('pin', src === 0 ? 1 : src, 0)]
  },
  generate: (r, t, v) => {
    const n = 4 + (t > 1 ? 1 : 0) + (v === 'O' ? 1 : 0)
    if (n > 6) return null
    const wires = range(n).map((i) => [r.pick(range(n).filter((j) => j !== i)), r.int(0, 1)])
    const c: LoopConfig = { wires, start: range(n).map(() => r.int(0, 1)), blink: v === 'R' }
    const good = T08.actions(c, { pin: null }).filter((a) => loopGood(c, [a.a ?? 0, a.b ?? 0])).length
    const before = uniq(
      loopRun(c, null, 24)
        .slice(16)
        .map((x) => x[0]),
    ).length
    return good >= 1 && good <= (v === 'O' ? 1 : 2) && (v === 'R' ? true : before === 2) ? c : null
  },
}

// ------------------------------------------------------------------ T09 alternate future

const EV = ['set', 'clear', 'flip', 'copy'] as const
interface FutureConfig {
  readonly start: readonly number[]
  readonly events: readonly { k: (typeof EV)[number]; a: number; b: number }[]
  readonly happened: readonly boolean[]
  readonly goal: readonly number[]
  readonly edit: 'events' | 'start'
}
interface FutureState {
  readonly on: readonly boolean[]
  readonly done: boolean
}
const futureOf = (c: FutureConfig, s: FutureState): number[] => {
  const start = c.edit === 'start' ? s.on.map(Number) : c.start
  return c.events.reduce<number[]>(
    (x, e, i) =>
      c.edit === 'events' && !s.on[i]
        ? x
        : setAt(x, e.a, e.k === 'set' ? 1 : e.k === 'clear' ? 0 : e.k === 'flip' ? 1 - at(x, e.a) : at(x, e.b)),
    [...start],
  )
}
const lampRow = (xs: readonly number[], goal?: readonly number[]): Cell[] =>
  xs.map((v, i) => ({
    face: letterFace(i),
    on: v === 1,
    label: msg(v ? 'lamp.on' : 'lamp.off', { t: letter(i) }),
    ...(goal ? { mark: goal[i] === v ? ('ok' as const) : ('bad' as const) } : {}),
  }))
export const T09: Mechanic<FutureConfig, FutureState> = {
  id: 'T09',
  check: obj<FutureConfig>({
    start: list(int(0, 1), 5),
    goal: list(int(0, 1), 5),
    happened: list(bool, 8),
    edit: oneOf('events', 'start'),
    events: list(obj<FutureConfig['events'][number]>({ k: oneOf(...EV), a: int(0, 4), b: int(0, 4) }), 8),
  }),
  initial: (c) => ({ on: c.edit === 'events' ? c.happened : c.start.map((v) => v === 1), done: false }),
  actions: (_, s) => (s.done ? [] : [...s.on.map((_x, i) => act('change', i)), GO]),
  step: (_, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, on: s.on.map((v, i) => (i === a.a ? !v : v)) }),
  outcome: (c, s) => (!s.done ? 'open' : eq(futureOf(c, s), c.goal) ? 'clear' : 'miss'),
  missTag: () => 'ORDER_REVERSED',
  view: (c, s) => {
    const ev = c.edit === 'events'
    const now = futureOf(c, s)
    const evMsg = (e: FutureConfig['events'][number]): Msg => msg(`future.${e.k}`, { a: letter(e.a), b: letter(e.b) })
    return {
      scenes: [
        {
          kind: 'cards',
          cards: c.events.map((e, i) => ({
            title: msg('future.event', { n: i + 1 }),
            body: evMsg(e),
            state: !ev || at(s.on, i) ? ('on' as const) : ('off' as const),
            act: ev && !s.done ? act('change', i) : undefined,
          })),
        },
        {
          kind: 'grids',
          panes: [
            {
              title: msg('future.start'),
              w: c.start.length,
              cells: ev
                ? lampRow(c.start)
                : lampRow(s.on.map(Number)).map((x, i) => ({ ...x, act: s.done ? undefined : act('change', i) })),
            },
            // The forked outcome is revealed only after the commit, so the order still has to be reasoned out.
            ...(s.done ? [{ title: msg('future.now'), w: c.start.length, cells: lampRow(now, c.goal) }] : []),
            { title: msg('ui.target'), w: c.goal.length, cells: lampRow(c.goal) },
          ],
        },
      ],
      facts: [msg(ev ? 'future.rule' : 'future.rule.start'), msg('future.order')],
      docks: [],
      go: goButton(!s.done),
      status: msg('future.changed', { n: s.on.filter((v, i) => v !== T09.initial(c).on[i]).length }),
    }
  },
  // Fixes each wrong lamp with the first event that touches it, ignoring later overwrites.
  naive: (c) => {
    if (c.edit === 'start') return [...c.goal.flatMap((g, i) => (g !== c.start[i] ? [act('change', i)] : [])), GO]
    const now = futureOf(c, T09.initial(c))
    return [
      ...uniq(
        c.goal.flatMap((g, i) => {
          const k = c.events.findIndex((e) => e.a === i)
          return g !== now[i] && k >= 0 ? [k] : []
        }),
      ).map((k) => act('change', k)),
      GO,
    ]
  },
  generate: (r, t, v) => {
    const n = 3 + (t > 1 ? 1 : 0)
    const events = range(4 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)).map(() => {
      const [a, b] = r.shuffle(range(n)) as [number, number]
      return { k: r.pick(EV), a, b }
    })
    const c: FutureConfig = {
      start: range(n).map(() => r.int(0, 1)),
      events,
      happened: events.map(() => r.chance(0.7)),
      goal: [],
      edit: v === 'R' ? 'start' : 'events',
    }
    const s0 = T09.initial(c)
    const flips = r.shuffle(range(s0.on.length)).slice(0, 1 + (t > 0 ? 1 : 0))
    const goal = futureOf(c, { on: s0.on.map((x, i) => x !== flips.includes(i)), done: true })
    return eq(goal, futureOf(c, s0)) ? null : { ...c, goal }
  },
}

// ------------------------------------------------------------------ T10 midnight valley

interface VitalConfig {
  readonly level: readonly number[]
  readonly drain: readonly number[]
  readonly boost: number
  readonly horizon: number
  readonly max: number
  readonly vent: boolean
}
interface VitalState {
  readonly x: readonly number[]
  readonly t: number
}
export const T10: Mechanic<VitalConfig, VitalState> = {
  id: 'T10',
  check: obj<VitalConfig>({
    level: list(int(0, 20), 5),
    drain: list(int(1, 6), 5),
    boost: int(1, 30),
    horizon: int(2, 12),
    max: int(4, 20),
    vent: bool,
  }),
  initial: (c) => ({ x: c.level, t: 0 }),
  actions: (c, s) => (T10.outcome(c, s) !== 'open' ? [] : range(c.level.length).map((i) => act('help', i))),
  step: (c, s, a) => ({
    t: s.t + 1,
    x: s.x.map((v, i) =>
      c.vent
        ? Math.max(0, v - (a.a === i ? c.boost : 0)) + at(c.drain, i)
        : Math.min(c.max, v + (a.a === i ? c.boost : 0)) - at(c.drain, i),
    ),
  }),
  outcome: (c, s) => (s.x.some((v) => (c.vent ? v >= c.max : v <= 0)) ? 'miss' : s.t >= c.horizon ? 'clear' : 'open'),
  missTag: () => 'DELAY_IGNORED',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'gauges',
        style: 'bar',
        gauges: s.x.map((v, i) => ({
          name: msg(`vital.${i}`),
          value: Math.max(0, Math.min(v, c.max)),
          max: c.max,
          act: legalAct(T10.actions(c, s), act('help', i)),
          note: msg(c.vent ? 'vital.rise' : 'vital.drain', { n: at(c.drain, i) }),
          tone: (c.vent ? c.max - v : v) <= at(c.drain, i) ? ('rose' as const) : ('mint' as const),
        })),
      },
    ],
    facts: [msg(c.vent ? 'vital.vent' : 'vital.rule', { n: c.boost, h: c.horizon, m: c.max }), msg('vital.last')],
    docks: [
      {
        label: msg('dock.turn', { n: Math.min(s.t + 1, c.horizon), m: c.horizon }),
        tiles: c.level.map((_, i) => tile(T10.actions(c, s), act('help', i), { glyph: `vital${i}`, label: msg(`vital.${i}`) })),
      },
    ],
    status: msg('vital.now', { t: s.t, h: c.horizon }),
  }),
  // Always helps whichever gauge looks worst, not whichever fails first.
  naive: (c) => {
    let s = T10.initial(c)
    const out: Action[] = []
    while (T10.outcome(c, s) === 'open') {
      const i = range(s.x.length).sort((a, b) => (c.vent ? -1 : 1) * (at(s.x, a) - at(s.x, b)) || a - b)[0] ?? 0
      out.push(act('help', i))
      s = T10.step(c, s, act('help', i))
    }
    return out
  },
  generate: (r, t, v) => {
    const n = 3 + (t > 1 ? 1 : 0)
    const drain = range(n).map(() => r.int(1, 2 + (t >> 1)))
    const vent = v === 'R'
    const max = 9 + t
    return {
      level: range(n).map(() => (vent ? r.int(1, max - 4) : r.int(3, max))),
      drain,
      boost: sum(drain) + (v === 'O' ? 0 : r.int(0, 1)),
      horizon: 4 + t + (v === 'O' ? 1 : 0),
      max,
      vent,
    }
  },
}
