import {
  act,
  at,
  bool,
  eq,
  gcd,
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
  setAt,
  subsets,
  sum,
  uniq,
  type Action,
  type Cell,
  type Face,
  type Mechanic,
  type Msg,
  type Rng,
} from '../core.ts'
import { chosen, fillKit, subsetKit, vector, type ChoiceState, type VectorConfig } from '../kits.ts'
import { legalAct, letter, personFace, person, text, tile } from '../shared.ts'

const itemDock = (
  faces: readonly Face[],
  s: ChoiceState,
  label = 'dock.pieces',
): { label: Msg; tiles: { face: Face; act?: Action; used?: boolean }[] } => ({
  label: msg(label),
  tiles: faces.map((face, i) => ({ face, ...(s.done ? {} : { act: act('put', i) }), used: at(s.on, i) })),
})

// ------------------------------------------------------------------ N01 balance bridge

interface BalanceConfig {
  readonly left: number
  readonly right: number
  readonly weights: readonly number[]
  readonly k: number
  readonly full: boolean
}
const rightPan = (c: BalanceConfig, p: readonly number[]): number => c.right + sum(p.map((i) => at(c.weights, i)))
export const N01: Mechanic<BalanceConfig, ChoiceState> = subsetKit(
  (c) => c.weights.length,
  (c) => c.full,
  (c, p) => rightPan(c, p) === c.left && (c.k === 0 || p.length === c.k),
  {
    id: 'N01',
    check: obj<BalanceConfig>({ left: int(1, 999), right: int(0, 999), weights: list(int(1, 99), 10), k: int(0, 10), full: bool }),
    missTag: (c, s) => (rightPan(c, chosen(s)) === c.left ? 'CONSTRAINT_BROKEN' : 'CARRY_MISSED'),
    view: (c, s) => {
      const p = chosen(s)
      const r = rightPan(c, p)
      return {
        scenes: [
          {
            kind: 'balance',
            left: [num(c.left, 'amber')],
            right: [...(c.right ? [num(c.right, 'amber')] : []), ...p.map((i) => num(at(c.weights, i), 'mint'))],
            l: c.left,
            r,
          },
        ],
        facts: [
          msg('balance.rule', { n: c.left }),
          ...(c.k ? [msg('balance.exact', { k: c.k })] : []),
          ...(c.right ? [msg('balance.base', { n: c.right })] : []),
        ],
        docks: [
          itemDock(
            c.weights.map((w) => num(w)),
            s,
            c.full ? 'dock.unload' : 'dock.weights',
          ),
        ],
        go: goButton(!s.done && (c.k === 0 || p.length === c.k)),
        status: msg('balance.now', { l: c.left, r }),
      }
    },
    // Forgets what was already on the pan, or grabs the heaviest pieces first.
    naive: (c) => {
      const need = c.left
      const p =
        subsets(c.weights.length).find(
          (q) => (c.k === 0 || q.length === c.k) && q.length > 0 && sum(q.map((i) => at(c.weights, i))) === need,
        ) ??
        range(c.weights.length)
          .sort((a, b) => at(c.weights, b) - at(c.weights, a))
          .slice(0, c.k || 2)
      return [
        ...range(c.weights.length)
          .filter((i) => p.includes(i) !== c.full)
          .map((i) => act('put', i)),
        GO,
      ]
    },
    generate: (r, t, v) => {
      const n = 4 + (t >> 1) + (v === 'O' ? 1 : 0)
      const weights = r
        .shuffle(range(9 + t * 3, 1))
        .slice(0, n)
        .sort((a, b) => a - b)
      const k = v === 'O' ? 0 : r.int(2, Math.min(3 + (t >> 1), n - 1))
      const p = r.shuffle(range(n)).slice(0, k || r.int(2, 3))
      const right = v === 'R' ? 0 : r.int(1, 6 + t * 2)
      return { left: right + sum(p.map((i) => at(weights, i))), right, weights, k: v === 'R' ? 0 : k, full: v === 'R' }
    },
  },
)

// ------------------------------------------------------------------ N02 linked lamps

const vectorCheck = obj<VectorConfig>({
  m: int(2, 60),
  start: list(int(0, 59), 16),
  target: list(int(0, 59), 16),
  ops: list(list(int(-59, 59), 16), 20),
})
export function togglePuzzle(r: Rng, links: readonly number[][], n: number, v: string, presses: number): VectorConfig | null {
  const ops = links.map((l) => range(n).map((i) => (l.includes(i) ? 1 : 0)))
  const base = v === 'R' ? range(n).map(() => 0) : v === 'T' ? range(n).map(() => r.int(0, 1)) : range(n).map(() => 1)
  const press = r.shuffle(range(links.length)).slice(0, presses)
  const start = base.map((b, i) => mod(b + sum(press.map((o) => at(at(ops, o), i))), 2))
  return eq(start, base) ? null : { m: 2, start, target: base, ops }
}
/** Presses the switch under each wrong lamp once, ignoring what it drags along. */
export const oneEach = (c: VectorConfig): Action[] =>
  c.start.flatMap((s, i) => (s !== c.target[i] && i < c.ops.length ? [act('op', i)] : []))
export const N02 = vector<VectorConfig>({
  id: 'N02',
  check: vectorCheck,
  view: (c, s) => {
    const n = s.length
    const pos = (i: number): { x: number; y: number } => ({
      x: Math.round(50 + 38 * Math.sin((2 * Math.PI * i) / n)),
      y: Math.round(50 - 38 * Math.cos((2 * Math.PI * i) / n)),
    })
    const links = c.ops.map((o) => o.flatMap((d, j) => (d ? [j] : [])))
    return {
      scenes: [
        {
          kind: 'graph',
          nodes: s.map((v, i) => ({
            ...pos(i),
            face: { text: letter(i), label: msg(v ? 'lamp.on' : 'lamp.off', { t: letter(i) }) },
            on: v === 1,
            goal: c.target[i] === 1,
            act: eq(s, c.target) ? undefined : act('op', i),
          })),
          edges: links.flatMap((l, i) => l.filter((j) => j !== i).map((j) => ({ a: i, b: j, directed: true }))),
        },
      ],
      facts: links.map((l, i) => msg('lamp.link', { t: letter(i), xs: l.map((j) => text(letter(j))) })),
      docks: [],
      status: msg('lamp.now', { n: s.filter((v, i) => v === c.target[i]).length, m: n }),
    }
  },
  naive: oneEach,
  generate: (r, t, v) => {
    const n = 4 + Math.min(3, (t + 1) >> 1) + (v === 'O' ? 1 : 0)
    const links = range(n).map((i) => uniq([i, ...r.shuffle(range(n)).slice(0, r.int(1, 2))]))
    return togglePuzzle(r, links, n, v, 2 + (t >> 1) + (v === 'O' ? 1 : 0))
  },
})

// ------------------------------------------------------------------ N03 clock garden

const signed = (n: number): string => (n > 0 ? `+${n}` : `−${-n}`)
export const N03 = vector<VectorConfig>({
  id: 'N03',
  check: vectorCheck,
  view: (c, s) => ({
    scenes: [
      { kind: 'dials', dials: s.map((v, i) => ({ name: msg('clock.hand', { t: letter(i) }), marks: c.m, at: v, goal: c.target[i] })) },
    ],
    facts: [msg('clock.rule', { m: c.m }), ...s.map((_, i) => msg('clock.goal', { t: letter(i), n: at(c.target, i) }))],
    docks: [
      {
        label: msg('dock.jumps'),
        tiles: c.ops.map((o, i) => {
          const moved = o.flatMap((d, j) => (d ? [j] : []))
          const d = at(o, at(moved, 0))
          const who = moved.map(letter).join('+')
          return {
            face: { text: `${who} ${signed(d)}`, label: msg('clock.jump', { t: who, d: signed(d) }) },
            ...(eq(s, c.target) ? {} : { act: act('op', i) }),
          }
        }),
      },
    ],
    status: msg('clock.now', { xs: s.map((v, i) => msg('clock.at', { t: letter(i), n: v })) }),
  }),
  // Always walks forward with the first jump and never considers going back through zero.
  naive: () => range(4).map(() => act('op', 0)),
  generate: (r, t, v) => {
    const m = r.pick([8, 10, 12])
    const hands = 1 + (t > 0 ? 1 : 0) + (t > 3 ? 1 : 0)
    const a = r.int(2, 5)
    const b = r.int(1, 4)
    if (gcd(gcd(a, b), m) !== 1 || a === b) return null
    const one = (h: number, d: number): number[] => range(hands).map((i) => (i === h ? d : 0))
    const both = (d: number): number[] => range(hands).map((i) => (i < 2 ? d : 0))
    const sign = v === 'R' ? -1 : 1
    const ops =
      hands === 1
        ? [one(0, a * sign), one(0, -b * sign)]
        : [both(a * sign), one(0, -b * sign), one(1, r.pick([1, -1, 3])), ...(hands > 2 ? [one(2, a), one(2, -b)] : [])]
    const start = range(hands).map(() => r.int(0, m - 1))
    let target = start
    for (let i = 0; i < 3 + t; i++) target = target.map((x, h) => x + at(ops[i < 1 ? 0 : r.int(0, ops.length - 1)] ?? [], h))
    target = target.map((x) => mod(x, m))
    return eq(start, target) ? null : { m, start, target, ops }
  },
})

// ------------------------------------------------------------------ N04 missing share

type Frac = readonly number[]
interface ShareConfig {
  readonly target: Frac
  readonly parts: readonly Frac[]
  readonly full: boolean
  readonly most: number
}
const frac: (raw: unknown, p: string) => Frac = list(int(1, 60), 2)
/** Exact comparison over a common denominator. No floating point. */
const lcmAll = (parts: readonly Frac[]): number => parts.reduce((a, f) => (a * at(f, 1)) / gcd(a, at(f, 1)), 1)
const units = (f: Frac, d: number): number => (at(f, 0) * d) / at(f, 1)
const show = (f: Frac): string => `${at(f, 0)}/${at(f, 1)}`
const shareSum = (c: ShareConfig, p: readonly number[]): { have: number; want: number; d: number } => {
  const d = lcmAll([c.target, ...c.parts])
  return { have: sum(p.map((i) => units(at(c.parts, i), d))), want: units(c.target, d), d }
}
const reduce = (n: number, d: number): string => (n === 0 ? '0' : n === d ? '1' : `${n / gcd(n, d)}/${d / gcd(n, d)}`)
export const N04: Mechanic<ShareConfig, ChoiceState> = subsetKit(
  (c) => c.parts.length,
  (c) => c.full,
  (c, p) => {
    const x = shareSum(c, p)
    return x.have === x.want && (c.most === 0 || p.length <= c.most)
  },
  {
    id: 'N04',
    check: obj<ShareConfig>({ target: frac, parts: list(frac, 10), full: bool, most: int(0, 10) }),
    missTag: () => 'CARRY_MISSED',
    view: (c, s) => {
      const p = chosen(s)
      const x = shareSum(c, p)
      const max = Math.max(x.d, sum(c.parts.map((f) => units(f, x.d))))
      const face = (f: Frac): Face => ({ text: show(f), label: msg('share.part', { a: at(f, 0), b: at(f, 1) }) })
      return {
        scenes: [
          {
            kind: 'gauges',
            style: 'share',
            gauges: [{ name: msg('share.pot'), value: x.have, max, goal: x.want, note: text(reduce(x.have, x.d)), tone: 'mint' }],
          },
        ],
        facts: [msg('share.rule', { t: show(c.target) }), ...(c.most ? [msg('share.most', { n: c.most })] : [])],
        docks: [itemDock(c.parts.map(face), s, c.full ? 'dock.unload' : 'dock.pieces')],
        go: goButton(!s.done && p.length > 0),
        status: msg('share.now', { a: reduce(x.have, x.d), b: show(c.target) }),
      }
    },
    naive: (c) => {
      // Largest first, stop when the next piece would overflow.
      const d = lcmAll([c.target, ...c.parts])
      let left = units(c.target, d)
      const take: number[] = []
      for (const i of range(c.parts.length).sort((a, b) => units(at(c.parts, b), d) - units(at(c.parts, a), d))) {
        const u = units(at(c.parts, i), d)
        if (u <= left) {
          take.push(i)
          left -= u
        }
      }
      return [
        ...range(c.parts.length)
          .filter((i) => take.includes(i) !== c.full)
          .map((i) => act('put', i)),
        GO,
      ]
    },
    generate: (r, t, v) => {
      const pool: Frac[] = r.shuffle(
        (
          [
            [1, 2],
            [1, 3],
            [2, 3],
            [1, 4],
            [3, 4],
            [1, 6],
            [5, 6],
            [1, 12],
            [5, 12],
            [2, 4],
            [2, 6],
            [3, 8],
            [1, 8],
            [5, 8],
          ] as Frac[]
        ).slice(0, 8 + t * 2),
      )
      const parts = pool.slice(0, 5 + (t >> 1))
      const d = lcmAll(parts)
      const p = r.shuffle(range(parts.length)).slice(0, r.int(2, 3))
      const n = sum(p.map((i) => units(at(parts, i), d)))
      if (n > d || p.length === 0) return null
      const g = gcd(n, d)
      return { target: n === d ? [1, 1] : [n / g, d / g], parts, full: v === 'R', most: v === 'O' ? 2 : 0 }
    },
  },
)

// ------------------------------------------------------------------ N05 factor forge

interface GearConfig {
  readonly gears: readonly number[]
  readonly first: number
  readonly last: number
  readonly slots: number
  readonly coprime: boolean
}
const meshes = (c: GearConfig, a: number, b: number): boolean => gcd(a, b) > 1 !== c.coprime
const gearChain = (c: GearConfig, p: readonly number[]): number[] => [c.first, ...p.map((i) => at(c.gears, i)), c.last]
export const N05 = fillKit<GearConfig>(
  (c) => c.slots,
  (c, s) => range(c.gears.length).filter((i) => !s.p.includes(i)),
  (c, p) => {
    const x = gearChain(c, p)
    return x.every((v, i) => i === 0 || meshes(c, at(x, i - 1), v))
  },
  {
    id: 'N05',
    check: obj<GearConfig>({ gears: list(int(1, 99), 8), first: int(1, 99), last: int(1, 99), slots: int(1, 6), coprime: bool }),
    missTag: () => 'CONSTRAINT_BROKEN',
    view: (c, s) => {
      const p = s.p.map((i) => at(c.gears, i))
      const cells: Cell[] = [c.first, ...p].map((v, i, all) => ({
        face: { ...num(v), glyph: 'gear' },
        mark: i === 0 ? 'ghost' : meshes(c, at(all, i - 1), v) ? 'ok' : 'bad',
      }))
      const blanks: Cell[] = range(c.slots - p.length).map(() => ({ label: msg('ui.blank') }))
      const done = p.length === c.slots
      const end: Cell = {
        face: { ...num(c.last), glyph: 'gear' },
        mark: done ? (meshes(c, at([c.first, ...p], p.length), c.last) ? 'ok' : 'bad') : 'ghost',
      }
      return {
        scenes: [{ kind: 'row', cells: [...cells, ...blanks, end] }],
        facts: [msg(c.coprime ? 'gear.coprime' : 'gear.share'), msg('gear.ends', { a: c.first, b: c.last })],
        docks: [
          {
            label: msg('dock.gears'),
            tiles: c.gears
              .map((g, i) => tile(s.done || done ? [] : [act('pick', i)], act('pick', i), { ...num(g), glyph: 'gear' }, s.p.includes(i)))
              .map((t, i) => (s.p.includes(i) ? { face: t.face, used: true } : t)),
          },
        ],
        go: goButton(!s.done && done),
        status: msg('ui.filled', { n: p.length, m: c.slots }),
      }
    },
    naive: (c) => [...range(c.slots).map((i) => act('pick', i)), GO],
    generate: (r, t, v) => {
      const pool = r.shuffle(
        [4, 6, 8, 9, 10, 12, 14, 15, 18, 20, 21, 22, 25, 26, 27, 28, 30, 33, 35, 39, 45, 49, 55, 77].slice(0, 12 + t * 3),
      )
      const slots = 2 + (t > 1 ? 1 : 0) + (v === 'O' ? 1 : 0)
      return { gears: pool.slice(0, slots + 2 + (t >> 1)), first: at(pool, 9), last: at(pool, 10), slots, coprime: v === 'R' }
    },
  },
)

// ------------------------------------------------------------------ N06 budget boat

interface BoatConfig {
  readonly cap: number
  readonly items: readonly (readonly number[])[]
  readonly goal: number
  readonly exact: number
}
const load = (c: BoatConfig, p: readonly number[]): { w: number; v: number } => ({
  w: sum(p.map((i) => at(at(c.items, i), 0))),
  v: sum(p.map((i) => at(at(c.items, i), 1))),
})
const bestLoad = (cap: number, items: BoatConfig['items'], exact: number): number =>
  Math.max(
    0,
    ...subsets(items.length)
      .filter((p) => exact === 0 || p.length === exact)
      .map((p) => load({ cap, items, goal: 0, exact }, p))
      .filter((x) => x.w <= cap)
      .map((x) => x.v),
  )
export const N06: Mechanic<BoatConfig, ChoiceState> = subsetKit(
  (c) => c.items.length,
  () => false,
  (c, p) => {
    const x = load(c, p)
    return x.w <= c.cap && x.v >= c.goal && (c.exact === 0 || p.length === c.exact)
  },
  {
    id: 'N06',
    check: obj<BoatConfig>({ cap: int(1, 99), items: list(list(int(1, 99), 2), 9), goal: int(1, 999), exact: int(0, 9) }),
    missTag: (c, s) => (load(c, chosen(s)).w > c.cap ? 'BUDGET_EXCEEDED' : undefined),
    view: (c, s) => {
      const x = load(c, chosen(s))
      return {
        scenes: [
          {
            kind: 'gauges',
            style: 'bar',
            gauges: [
              { name: msg('boat.weight'), value: x.w, max: Math.max(c.cap, x.w), goal: c.cap, tone: x.w > c.cap ? 'rose' : 'blue' },
              { name: msg('boat.value'), value: x.v, max: Math.max(c.goal, x.v), goal: c.goal, tone: 'amber' },
            ],
          },
        ],
        facts: [msg('boat.rule', { w: c.cap, v: c.goal }), ...(c.exact ? [msg('boat.exact', { n: c.exact })] : [])],
        docks: [
          itemDock(
            c.items.map((i) => ({ text: `${at(i, 1)}★ ${at(i, 0)}kg`, label: msg('boat.item', { w: at(i, 0), v: at(i, 1) }) })),
            s,
            'dock.cargo',
          ),
        ],
        go: goButton(!s.done),
        status: msg('boat.now', { w: x.w, cap: c.cap, v: x.v, goal: c.goal }),
      }
    },
    naive: (c) => {
      let room = c.cap
      const p = range(c.items.length)
        .sort((a, b) => at(at(c.items, b), 1) * at(at(c.items, a), 0) - at(at(c.items, a), 1) * at(at(c.items, b), 0))
        .filter((i) => {
          const w = at(at(c.items, i), 0)
          if (w > room) return false
          room -= w
          return true
        })
      return [...p.sort((a, b) => a - b).map((i) => act('put', i)), GO]
    },
    generate: (r, t, v) => {
      const items = range(4 + ((t + 1) >> 1)).map(() => [r.int(2, 8 + t), r.int(3, 14 + t * 2)])
      const cap = Math.round(sum(items.map((i) => at(i, 0))) * 0.5)
      const exact = v === 'R' ? r.int(2, 3) : 0
      const goal = bestLoad(cap, items, exact)
      return goal ? { cap, items, exact, goal: v === 'D' ? Math.max(1, goal - 1) : goal } : null
    },
  },
)

// ------------------------------------------------------------------ N07 digit loom

const RULES = ['mult', 'rmult', 'gt', 'lt', 'sum', 'best', 'zero'] as const
interface DigitConfig {
  readonly tiles: readonly number[]
  readonly slots: number
  readonly rules: readonly { k: (typeof RULES)[number]; n: number }[]
}
const read = (c: DigitConfig, p: readonly number[]): number[] => p.map((i) => at(c.tiles, i))
const valueOf = (d: readonly number[]): number => d.reduce((a, x) => a * 10 + x, 0)
function digitRule(r: DigitConfig['rules'][number], d: readonly number[]): boolean {
  const v = valueOf(d)
  switch (r.k) {
    case 'mult':
      return v % r.n === 0
    case 'rmult':
      return valueOf([...d].reverse()) % r.n === 0
    case 'gt':
      return v > r.n
    case 'lt':
      return v < r.n
    case 'sum':
      return sum(d) === r.n
    case 'zero':
      return d[0] !== 0
    case 'best':
      return v === r.n
  }
}
const arrangements = (n: number, k: number): number[][] =>
  k === 0
    ? [[]]
    : arrangements(n, k - 1).flatMap((p) =>
        range(n)
          .filter((i) => !p.includes(i))
          .map((i) => [...p, i]),
      )
export const N07 = fillKit<DigitConfig>(
  (c) => c.slots,
  (c, s) => range(c.tiles.length).filter((i) => !s.p.includes(i)),
  (c, p) => c.rules.every((r) => digitRule(r, read(c, p))),
  {
    id: 'N07',
    check: obj<DigitConfig>({
      tiles: list(int(0, 9), 7),
      slots: int(2, 5),
      rules: list(obj<{ k: (typeof RULES)[number]; n: number }>({ k: oneOf(...RULES), n: int(0, 99999) }), 5),
    }),
    missTag: () => 'CONSTRAINT_BROKEN',
    view: (c, s) => {
      const d = read(c, s.p)
      return {
        scenes: [
          {
            kind: 'row',
            cells: range(c.slots).map((i) => (i < d.length ? { face: num(at(d, i)), mark: 'focus' as const } : { label: msg('ui.blank') })),
          },
        ],
        facts: c.rules.map((r) => (r.k === 'best' ? msg('digit.best') : msg(`digit.${r.k}`, { n: r.n }))),
        factState: c.rules.map((r) => (s.done ? digitRule(r, d) : null)),
        docks: [
          {
            label: msg('dock.digits'),
            tiles: c.tiles.map((v, i) =>
              s.p.includes(i)
                ? { face: num(v), used: true }
                : s.p.length < c.slots
                  ? { face: num(v), act: act('pick', i) }
                  : { face: num(v) },
            ),
          },
        ],
        go: goButton(!s.done && s.p.length === c.slots),
        status: d.length ? msg('digit.now', { n: d.join('') }) : msg('ui.filled', { n: 0, m: c.slots }),
      }
    },
    naive: (c) => [
      ...range(c.tiles.length)
        .sort((a, b) => at(c.tiles, b) - at(c.tiles, a))
        .slice(0, c.slots)
        .map((i) => act('pick', i)),
      GO,
    ],
    generate: (r, t, v) => {
      const slots = 3 + (t > 2 ? 1 : 0)
      const tiles = r
        .shuffle(range(10))
        .slice(0, slots + 1 + (t >> 1))
        .sort((a, b) => a - b)
      const m = r.pick([3, 4, 6, 7, 8, 9, 11].slice(0, 3 + t))
      const rules: DigitConfig['rules'][number][] = [
        { k: v === 'R' ? 'rmult' : 'mult', n: m },
        { k: 'zero', n: 0 },
      ]
      const c0: DigitConfig = { tiles, slots, rules }
      const ok = arrangements(tiles.length, slots)
        .map((p) => read(c0, p))
        .filter((d) => rules.every((x) => digitRule(x, d)))
      if (!ok.length) return null
      const d = r.pick(ok)
      if (v === 'O') return { ...c0, rules: [...rules, { k: 'best', n: Math.max(...ok.map(valueOf)) }] }
      return {
        ...c0,
        rules: [...rules, { k: 'sum', n: sum(d) }, ...(v === 'T' ? [{ k: 'lt' as const, n: valueOf(d) + r.int(1, 40) }] : [])],
      }
    },
  },
)

// ------------------------------------------------------------------ N08 remainder wells

interface WellConfig {
  readonly start: number
  readonly max: number
  readonly clues: readonly (readonly number[])[]
  readonly ops: readonly number[]
}
interface WellState {
  readonly x: number
  readonly done: boolean
}
const fits = (c: WellConfig, x: number): boolean => c.clues.every((q) => x % at(q, 0) === at(q, 1))
export const N08: Mechanic<WellConfig, WellState> = {
  id: 'N08',
  check: obj<WellConfig>({ start: int(0, 200), max: int(5, 200), clues: list(list(int(0, 30), 2), 4), ops: list(int(-50, 50), 5) }),
  initial: (c) => ({ x: c.start, done: false }),
  actions: (c, s) => (s.done ? [] : [...c.ops.flatMap((d, i) => (s.x + d >= 0 && s.x + d <= c.max ? [act('op', i)] : [])), GO]),
  step: (c, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, x: s.x + at(c.ops, a.a ?? 0) }),
  outcome: (c, s) => (!s.done ? 'open' : fits(c, s.x) ? 'clear' : 'miss'),
  missTag: () => 'CARRY_MISSED',
  view: (c, s) => ({
    scenes: [{ kind: 'gauges', style: 'pond', gauges: [{ name: msg('well.level'), value: s.x, max: c.max, tone: 'blue' }] }],
    facts: c.clues.map((q) => msg('well.clue', { m: at(q, 0), r: at(q, 1) })),
    factState: c.clues.map((q) => (s.done ? s.x % at(q, 0) === at(q, 1) : null)),
    docks: [
      {
        label: msg('dock.buckets'),
        tiles: c.ops.map((d, i) =>
          tile(N08.actions(c, s), act('op', i), { text: signed(d), label: msg(d > 0 ? 'well.add' : 'well.drain', { n: Math.abs(d) }) }),
        ),
      },
    ],
    go: goButton(!s.done),
    status: msg('well.now', { n: s.x }),
  }),
  // Satisfies only the first clue it reaches.
  naive: (c) => {
    const out: Action[] = []
    let x = c.start
    const q = at(c.clues, 0)
    for (let i = 0; i < 12 && x % at(q, 0) !== at(q, 1); i++) {
      const j = c.ops.findIndex((d) => x + d >= 0 && x + d <= c.max && Math.abs(d) === 1)
      if (j < 0) break
      out.push(act('op', j))
      x += at(c.ops, j)
    }
    return [...out, GO]
  },
  generate: (r, t, v) => {
    const mods = r.shuffle([3, 4, 5, 7, 8, 9]).slice(0, 2 + (t > 2 ? 1 : 0))
    const max = 30 + t * 15
    const x = r.int(8, max - 2)
    const down = v === 'R'
    const big = r.pick([7, 9, 10, 11])
    return {
      start: down ? max : 0,
      max,
      clues: mods.map((m) => [m, x % m]),
      ops: down ? [-1, -r.int(3, 5), -big] : v === 'O' ? [1, r.int(3, 5), big, -r.int(2, 3)] : [1, r.int(3, 5), big],
    }
  },
}

// ------------------------------------------------------------------ N09 fair exchange

interface DebtConfig {
  readonly start: readonly number[]
  readonly target: readonly number[]
}
const payable = (c: DebtConfig, s: readonly number[], i: number, j: number): number =>
  Math.min(at(s, i) - at(c.target, i), at(c.target, j) - at(s, j))
export const N09: Mechanic<DebtConfig, readonly number[]> = {
  id: 'N09',
  check: obj<DebtConfig>({ start: list(int(0, 99), 6), target: list(int(0, 99), 6) }),
  initial: (c) => c.start,
  actions: (c, s) =>
    range(s.length).flatMap((i) => range(s.length).flatMap((j) => (i !== j && payable(c, s, i, j) > 0 ? [act('pay', i, j)] : []))),
  step: (c, s, a) => {
    const i = a.a ?? 0
    const j = a.b ?? 0
    const n = payable(c, s, i, j)
    return setAt(setAt(s, i, at(s, i) - n), j, at(s, j) + n)
  },
  outcome: (c, s) => (eq(s, c.target) ? 'clear' : 'open'),
  view: (c, s, held) => {
    const la = N09.actions(c, s)
    const max = Math.max(...c.start, ...c.target, 1)
    return {
      scenes: [
        {
          kind: 'gauges',
          style: 'bar',
          gauges: s.map((v, i) => ({
            name: person(i),
            value: v,
            max,
            goal: c.target[i],
            act: held === undefined ? undefined : legalAct(la, act('pay', held, i)),
            tone: v > at(c.target, i) ? ('amber' as const) : v < at(c.target, i) ? ('blue' as const) : ('mint' as const),
          })),
        },
      ],
      facts: [msg('debt.rule'), ...(held === undefined ? [msg('debt.pick')] : [msg('debt.to', { who: person(held) })])],
      docks: [
        {
          label: msg('dock.giver'),
          tiles: range(s.length).map((i) =>
            la.some((x) => x.a === i) ? { face: personFace(i), hold: i } : { face: personFace(i), used: true },
          ),
        },
      ],
      status: msg('debt.now', { n: s.filter((v, i) => v === c.target[i]).length, m: s.length }),
    }
  },
  naive: (c) => {
    let s = c.start
    const out: Action[] = []
    for (let k = 0; k < 8; k++) {
      const a = N09.actions(c, s)[0]
      if (!a) break
      out.push(a)
      s = N09.step(c, s, a)
    }
    return out
  },
  generate: (r, t, v) => {
    const n = 4 + Math.min(2, (t + 1) >> 1)
    const even = r.int(8, 14)
    const target = range(n).map(() => (v === 'R' ? r.int(2, 14) : even))
    const d = range(n).map(() => 0)
    // Two or more independently balanced groups create a real reason to pair carefully.
    const order = r.shuffle(range(n))
    const cut = r.int(2, n - 2)
    for (const g of [order.slice(0, cut), order.slice(cut)]) {
      const xs = g.slice(1).map(() => r.pick([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]))
      g.slice(1).forEach((i, k) => {
        d[i] = at(xs, k)
      })
      d[at(g, 0)] = -sum(xs)
    }
    const start = target.map((x, i) => x + at(d, i))
    return start.some((x) => x < 0) || d.some((x) => x === 0) ? null : { start, target }
  },
}

// ------------------------------------------------------------------ N10 market eclipse

interface MarketConfig {
  readonly prices: readonly number[]
  readonly need: number
  readonly stock: readonly number[]
  readonly fee: number
  readonly budget: number
  readonly sell: boolean
}
interface MarketState {
  readonly day: number
  readonly have: number
  readonly money: number
  readonly log: readonly number[]
}
const marketBest = (c: MarketConfig): number => {
  let best: number | null = null
  const go = (d: number, have: number, money: number): void => {
    if (have > c.need) return
    if (d === c.prices.length) {
      if (have === c.need && (best === null || (c.sell ? money > best : money < best))) best = money
      return
    }
    for (let q = 0; q <= at(c.stock, d); q++) go(d + 1, have + q, money + q * at(c.prices, d) + (q ? (c.sell ? -c.fee : c.fee) : 0))
  }
  go(0, 0, 0)
  return (best as number | null) ?? -1
}
export const N10: Mechanic<MarketConfig, MarketState> = {
  id: 'N10',
  check: obj<MarketConfig>({
    prices: list(int(1, 99), 7),
    need: int(1, 12),
    stock: list(int(0, 5), 7),
    fee: int(0, 30),
    budget: int(0, 999),
    sell: bool,
  }),
  initial: () => ({ day: 0, have: 0, money: 0, log: [] }),
  actions: (c, s) =>
    N10.outcome(c, s) !== 'open'
      ? []
      : range(at(c.stock, s.day) + 1)
          .filter((q) => s.have + q <= c.need)
          .map((q) => act('buy', q)),
  step: (c, s, a) => {
    const q = a.a ?? 0
    return {
      day: s.day + 1,
      have: s.have + q,
      money: s.money + q * at(c.prices, s.day) + (q ? (c.sell ? -c.fee : c.fee) : 0),
      log: [...s.log, q],
    }
  },
  outcome: (c, s) => {
    if (!c.sell && s.money > c.budget) return 'miss'
    if (s.day < c.prices.length) return 'open'
    return s.have === c.need && (c.sell ? s.money >= c.budget : true) ? 'clear' : 'miss'
  },
  missTag: (c, s) => (s.have === c.need || (!c.sell && s.money > c.budget) ? 'BUDGET_EXCEEDED' : 'CONSTRAINT_BROKEN'),
  view: (c, s) => ({
    scenes: [
      {
        kind: 'row',
        cells: c.prices.map((p, i) => ({
          face: { text: `₹${p}`, label: msg('market.day', { d: i + 1, p }) },
          mark: i === s.day ? 'focus' : i < s.day ? (at(s.log, i) ? 'ok' : 'wall') : 'ghost',
          ...(i < s.day ? { label: msg('market.did', { d: i + 1, q: at(s.log, i) }) } : {}),
        })),
      },
      {
        kind: 'gauges',
        style: 'bar',
        gauges: [
          { name: msg(c.sell ? 'market.sold' : 'market.have'), value: s.have, max: c.need, goal: c.need, tone: 'mint' },
          {
            name: msg(c.sell ? 'market.earned' : 'market.spent'),
            value: s.money,
            max: Math.max(c.budget, s.money),
            goal: c.budget,
            tone: 'amber',
          },
        ],
      },
    ],
    facts: [
      msg(c.sell ? 'market.sell' : 'market.buy', { n: c.need, b: c.budget }),
      msg('market.fee', { f: c.fee }),
      msg('market.stock', { t: c.stock.join(', ') }),
    ],
    docks: [
      {
        label: msg(c.sell ? 'dock.sell' : 'dock.buy'),
        tiles: range(Math.max(...c.stock) + 1).map((q) => tile(N10.actions(c, s), act('buy', q), num(q))),
      },
    ],
    status: msg('market.now', { d: Math.min(s.day + 1, c.prices.length), m: s.money }),
  }),
  // Best prices first, blind to the per-visit fee.
  naive: (c) => {
    let left = c.need
    const plan = c.prices.map(() => 0)
    for (const d of range(c.prices.length).sort((a, b) => (c.sell ? -1 : 1) * (at(c.prices, a) - at(c.prices, b)) || a - b)) {
      const q = Math.min(at(c.stock, d), left)
      plan[d] = q
      left -= q
    }
    return plan.map((q) => act('buy', q))
  },
  generate: (r, t, v) => {
    const days = 4 + (t > 2 ? 1 : 0)
    const stock = range(days).map(() => r.int(1, 3 + (t > 1 ? 1 : 0)))
    const c0: MarketConfig = {
      prices: range(days).map(() => r.int(4, 14)),
      need: r.int(3, 4 + (t >> 1)),
      stock,
      fee: r.int(3, 6 + t),
      budget: 0,
      sell: v === 'R',
    }
    const best = marketBest(c0)
    return best < 0 ? null : { ...c0, budget: v === 'D' ? best + 1 : best }
  },
}
