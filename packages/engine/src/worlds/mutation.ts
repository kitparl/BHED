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
  type Face,
  type GridPane,
  type Mechanic,
  type Msg,
  type Rng,
} from '../core.ts'
import { fillKit, fillWitness, paintKit, vector, type PaintState, type VectorConfig } from '../kits.ts'
import { around, legalAct, letter, letterFace, sym } from '../shared.ts'
import { oneEach, togglePuzzle } from './number.ts'

const cellsOf = (max = 63): ReturnType<typeof list<number>> => list(int(0, max), 64)
const rotBits = (bits: readonly number[], w: number, k: number): number[] => {
  let out = [...bits]
  for (let q = 0; q < mod(k, 4); q++)
    out = out.map((i) => {
      const x = i % w
      const y = (i - x) / w
      return x * w + (w - 1 - y)
    })
  return out.sort((a, b) => a - b)
}
const place = (i: number, w: number): Msg => msg('grid.at', { r: Math.floor(i / w) + 1, c: (i % w) + 1 })

// ------------------------------------------------------------------ P01 turning leaves

interface TurnConfig extends VectorConfig {
  readonly shapes: readonly (readonly number[])[]
}
const LEAVES: readonly (readonly number[])[] = [
  [1, 3, 4, 5],
  [0, 3, 6, 7],
  [0, 1, 4, 7],
  [1, 2, 4, 6],
  [0, 3, 4, 7],
  [1, 4, 5, 6],
]
const tileFace = (shape: readonly number[], k: number, i: number): Face => ({
  bits: { w: 3, on: rotBits(shape, 3, k) },
  label: msg('turn.tile', { t: letter(i), d: k * 90 }),
})
export const P01 = vector<TurnConfig>(
  {
    id: 'P01',
    check: obj<TurnConfig>({
      m: int(4, 4),
      start: list(int(0, 3), 6),
      target: list(int(0, 3), 6),
      ops: list(list(int(-3, 3), 6), 10),
      shapes: list(cellsOf(8), 6),
    }),
    missTag: () => 'ROTATION_REFLECTED',
    view: (c, s) => ({
      scenes: [
        {
          kind: 'grids',
          panes: [
            { title: msg('ui.yours'), w: s.length, cells: s.map((k, i) => ({ face: tileFace(at(c.shapes, i), k, i) })) },
            {
              title: msg('ui.target'),
              w: s.length,
              cells: c.target.map((k, i) => ({ face: tileFace(at(c.shapes, i), k, i), mark: 'goal' })),
            },
          ],
        },
      ],
      facts: [
        msg('turn.rule'),
        ...c.ops.map((o) => {
          const hit = o.flatMap((d, j) => (d ? [j] : []))
          return msg(sum(o) > 0 ? 'turn.cw' : 'turn.ccw', { t: hit.map(letter).join(' + ') })
        }),
      ],
      docks: [
        {
          label: msg('dock.turns'),
          tiles: c.ops.map((o, i) => {
            const hit = o.flatMap((d, j) => (d ? [letter(j)] : [])).join('+')
            const cw = sum(o) > 0
            return { face: { glyph: cw ? 'cw' : 'ccw', text: hit, label: msg(cw ? 'turn.cw' : 'turn.ccw', { t: hit }) }, act: act('op', i) }
          }),
        },
      ],
      status: msg('turn.now', { n: s.filter((k, i) => k === c.target[i]).length, m: s.length }),
    }),
    naive: (c) => [...oneEach(c), GO],
    generate: (r, t, v) => {
      const n = 2 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)
      const d = v === 'R' ? -1 : 1
      const ops = range(n).map((i) => range(n).map((j) => (j === i || (i > 0 && t + (v === 'T' ? 2 : 0) > 1 && j === i - 1) ? d : 0)))
      const start = range(n).map(() => r.int(0, 3))
      const target = range(n).map(() => r.int(0, 3))
      return start.filter((x, i) => x !== target[i]).length < 2 ? null : { m: 4, start, target, ops, shapes: r.shuffle(LEAVES).slice(0, n) }
    },
  },
  true,
)

// ------------------------------------------------------------------ P02 mirror lake

interface MirrorConfig {
  readonly w: number
  readonly h: number
  readonly axis: 'v' | 'h' | 'b'
  readonly motif: readonly number[]
  readonly wrong: readonly number[]
}
const inSource = (c: MirrorConfig, i: number): boolean => {
  const x = i % c.w
  const y = Math.floor(i / c.w)
  return (c.axis === 'h' || x <= (c.w - 1) / 2) && (c.axis === 'v' || y <= (c.h - 1) / 2)
}
const reflectAll = (c: MirrorConfig): number[] =>
  uniq(
    c.motif.flatMap((i) => {
      const x = i % c.w
      const y = Math.floor(i / c.w)
      const xs = c.axis === 'h' ? [x] : [x, c.w - 1 - x]
      const ys = c.axis === 'v' ? [y] : [y, c.h - 1 - y]
      return ys.flatMap((q) => xs.map((p) => q * c.w + p))
    }),
  )
const paintCells = (n: number, w: number, s: PaintState, locked: readonly number[], truth: readonly number[]): Cell[] =>
  range(n).map((i) => ({
    on: s.on.includes(i),
    label: place(i, w),
    ...(s.done
      ? s.on.includes(i) !== truth.includes(i)
        ? { mark: 'bad' as const }
        : s.on.includes(i)
          ? { mark: 'ok' as const }
          : {}
      : locked.includes(i)
        ? { mark: 'ghost' as const }
        : { act: act('dab', i) }),
  }))
export const P02 = paintKit<MirrorConfig>(
  (c) => c.w * c.h,
  (c) => uniq([...c.motif, ...c.wrong]),
  (c) => range(c.w * c.h).filter((i) => inSource(c, i)),
  reflectAll,
  'ROTATION_REFLECTED',
  {
    id: 'P02',
    check: obj<MirrorConfig>({ w: int(3, 8), h: int(3, 8), axis: oneOf('v', 'h', 'b'), motif: cellsOf(), wrong: cellsOf() }),
    view: (c, s) => ({
      scenes: [
        {
          kind: 'grids',
          panes: [
            {
              title: msg('mirror.lake'),
              w: c.w,
              cells: paintCells(
                c.w * c.h,
                c.w,
                s,
                range(c.w * c.h).filter((i) => inSource(c, i)),
                reflectAll(c),
              ),
              axis: c.axis === 'h' ? 'h' : 'v',
            },
          ],
        },
      ],
      facts: [msg(`mirror.${c.axis}`), msg('mirror.axis')],
      docks: [],
      go: goButton(!s.done),
      status: msg('paint.now', { n: s.on.length }),
    }),
    // Slides the motif across instead of reflecting it.
    naive: (c) => {
      const slid = c.motif
        .map((i) => (c.axis === 'h' ? i + Math.ceil(c.h / 2) * c.w : i + Math.ceil(c.w / 2)))
        .filter((i) => i < c.w * c.h && !inSource(c, i))
      return [
        ...uniq(slid)
          .filter((i) => !c.wrong.includes(i))
          .map((i) => act('dab', i)),
        GO,
      ]
    },
    generate: (r, t, v) => {
      const w = v === 'T' || t > 1 ? 5 + (t > 2 ? 2 : 0) : 4 + r.int(0, 1)
      const h = 4 + (t >> 1)
      const base: MirrorConfig = { w, h, axis: t > 2 && v === 'O' ? 'b' : r.pick(['v', 'h']), motif: [], wrong: [] }
      const src = range(w * h).filter((i) => inSource(base, i))
      const c = {
        ...base,
        motif: r
          .shuffle(src)
          .slice(0, 3 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
          .sort((a, b) => a - b),
      }
      if (v !== 'R') return c
      const truth = reflectAll(c).filter((i) => !src.includes(i))
      const free = range(w * h).filter((i) => !src.includes(i) && !truth.includes(i))
      // Starts from a flawed reflection. Only the wrong cells need repair.
      return { ...c, wrong: [...truth.slice(1 + (t >> 1)), ...r.shuffle(free).slice(0, 2 + (t >> 1))].sort((a, b) => a - b) }
    },
  },
)

// ------------------------------------------------------------------ P03 color weave

interface WeaveConfig {
  readonly a: readonly number[]
  readonly b: readonly number[]
  readonly pa: number
  readonly pb: number
  readonly len: number
  readonly blanks: readonly number[]
}
const weaveAt = (c: WeaveConfig, i: number): number => mod(i + c.pa, c.a.length) * c.b.length + mod(i + c.pb, c.b.length)
const WEAVE_TONES = ['mint', 'amber', 'blue', 'rose', 'violet'] as const
const weaveFace = (c: WeaveConfig, v: number): Face => {
  const tone = at(WEAVE_TONES, at(c.b, v % c.b.length))
  const s = sym(at(c.a, Math.floor(v / c.b.length)), tone)
  return { ...s, label: msg('sym.toned', { s: s.label, c: msg(`tone.${tone}`) }) }
}
export const P03 = fillKit<WeaveConfig>(
  (c) => c.blanks.length,
  (c) => range(c.a.length * c.b.length),
  (c, p) => p.every((v, i) => v === weaveAt(c, at(c.blanks, i))),
  {
    id: 'P03',
    check: obj<WeaveConfig>({
      a: list(int(0, 7), 5),
      b: list(int(0, 4), 5),
      pa: int(0, 5),
      pb: int(0, 5),
      len: int(4, 14),
      blanks: list(int(0, 13), 5),
    }),
    solve: (c) => fillWitness(c.blanks.map((i) => weaveAt(c, i))),
    view: (c, s) => ({
      scenes: [
        {
          kind: 'row',
          cells: range(c.len).map((i) => {
            const k = c.blanks.indexOf(i)
            if (k < 0) return { face: weaveFace(c, weaveAt(c, i)) }
            const v = s.p[k]
            return v === undefined
              ? { label: msg('ui.blank'), mark: k === s.p.length ? 'focus' : 'ghost' }
              : { face: weaveFace(c, v), mark: s.done ? (v === weaveAt(c, i) ? 'ok' : 'bad') : 'focus' }
          }),
        },
      ],
      facts: [msg('weave.a', { xs: c.a.map((x) => sym(x).label) }), msg('weave.b', { n: c.b.length })],
      docks: [
        {
          label: msg('dock.pieces'),
          tiles: range(c.a.length * c.b.length).map((v) => ({
            face: weaveFace(c, v),
            ...(s.p.length < c.blanks.length ? { act: act('pick', v) } : {}),
          })),
        },
      ],
      go: goButton(!s.done && s.p.length === c.blanks.length),
      status: msg('ui.filled', { n: s.p.length, m: c.blanks.length }),
    }),
    // Treats both cycles as if they had the same length.
    naive: (c) => fillWitness(c.blanks.map((i) => mod(i + c.pa, c.a.length) * c.b.length + (mod(i + c.pa, c.a.length) % c.b.length))),
    generate: (r, t, v) => {
      const [la, lb] = r.pick<readonly [number, number]>(
        t < 2
          ? [
              [3, 2],
              [2, 3],
            ]
          : [
              [3, 2],
              [3, 4],
              [4, 3],
              [2, 5],
            ],
      )
      const len = Math.min(13, la * lb + 2 + t)
      const n = v === 'O' ? 4 : 2 + (t >> 1)
      const blanks =
        v === 'R'
          ? range(n)
          : v === 'D'
            ? range(n, len - n)
            : r
                .shuffle(range(len - 2, 1))
                .slice(0, n)
                .sort((a, b) => a - b)
      return {
        a: r.shuffle(range(8)).slice(0, la),
        b: r.shuffle(range(5)).slice(0, lb),
        pa: r.int(0, la - 1),
        pb: r.int(0, lb - 1),
        len,
        blanks,
      }
    },
  },
)

// ------------------------------------------------------------------ P04 folded path

const FOLDS = ['l', 'r', 'u', 'd'] as const
interface FoldConfig {
  readonly n: number
  readonly folds: readonly (typeof FOLDS)[number][]
  readonly punch: readonly number[]
  readonly inverse: boolean
}
/** Where each sheet cell ends up after all folds, plus the folded size. */
function foldMap(c: FoldConfig): { map: number[]; w: number; h: number } {
  let w = c.n
  let h = c.n
  let pos = range(c.n * c.n).map((i) => [i % c.n, Math.floor(i / c.n)] as [number, number])
  for (const f of c.folds) {
    if (f === 'l' || f === 'r') {
      const q = w / 2
      pos = pos.map(([x, y]) => [f === 'l' ? (x < q ? q - 1 - x : x - q) : x >= q ? w - 1 - x : x, y])
      w = q
    } else {
      const q = h / 2
      pos = pos.map(([x, y]) => [x, f === 'u' ? (y < q ? q - 1 - y : y - q) : y >= q ? h - 1 - y : y])
      h = q
    }
  }
  const fw = w
  return { map: pos.map(([x, y]) => y * fw + x), w, h }
}
const unfolded = (c: FoldConfig): number[] => foldMap(c).map.flatMap((p, i) => (c.punch.includes(p) ? [i] : []))
const foldAnswer = (c: FoldConfig): readonly number[] => (c.inverse ? c.punch : unfolded(c))
const foldSize = (c: FoldConfig): { w: number; h: number } => (c.inverse ? foldMap(c) : { w: c.n, h: c.n })
export const P04 = paintKit<FoldConfig>(
  (c) => {
    const z = foldSize(c)
    return z.w * z.h
  },
  () => [],
  () => [],
  foldAnswer,
  'ROTATION_REFLECTED',
  {
    id: 'P04',
    check: obj<FoldConfig>({ n: int(4, 8), folds: list(oneOf(...FOLDS), 4), punch: cellsOf(), inverse: bool }),
    view: (c, s) => {
      const f = foldMap(c)
      const z = foldSize(c)
      const paint: GridPane = {
        title: msg(c.inverse ? 'fold.folded' : 'fold.sheet'),
        w: z.w,
        cells: paintCells(z.w * z.h, z.w, s, [], foldAnswer(c)),
      }
      const given: GridPane = c.inverse
        ? { title: msg('fold.sheet'), w: c.n, cells: range(c.n * c.n).map((i) => ({ on: unfolded(c).includes(i), label: place(i, c.n) })) }
        : { title: msg('fold.folded'), w: f.w, cells: range(f.w * f.h).map((i) => ({ on: c.punch.includes(i), label: place(i, f.w) })) }
      return {
        scenes: [{ kind: 'grids', panes: [given, paint] }],
        facts: [...c.folds.map((x, i) => msg(`fold.${x}`, { n: i + 1 })), msg(c.inverse ? 'fold.inverse' : 'fold.rule')],
        docks: [],
        go: goButton(!s.done && s.on.length > 0),
        status: msg('paint.now', { n: s.on.length }),
      }
    },
    // Copies the punch without mirroring it over each crease.
    naive: (c) => {
      const f = foldMap(c)
      const cells = c.inverse
        ? unfolded(c).map((i) => (Math.floor(i / c.n) % f.h) * f.w + ((i % c.n) % f.w))
        : range(c.n * c.n).filter((i) => c.punch.includes((Math.floor(i / c.n) % f.h) * f.w + ((i % c.n) % f.w)))
      return [...uniq(cells).map((i) => act('dab', i)), GO]
    },
    generate: (r, t, v) => {
      const k = 1 + (t > 0 ? 1 : 0) + (t > 2 ? 1 : 0)
      const c: FoldConfig = {
        n: t > 3 && v === 'O' ? 8 : 4,
        folds: range(k).map((i) => (i < 2 ? r.pick(i === 0 ? ['l', 'r'] : ['u', 'd']) : r.pick(FOLDS))),
        punch: [],
        inverse: v === 'R',
      }
      const f = foldMap(c)
      return {
        ...c,
        punch: r
          .shuffle(range(f.w * f.h))
          .slice(0, Math.min(f.w * f.h - 1, v === 'O' ? 2 : r.int(1, 2)))
          .sort((a, b) => a - b),
      }
    },
  },
)

// ------------------------------------------------------------------ P05 switch bloom

export const P05 = vector<VectorConfig>({
  id: 'P05',
  check: obj<VectorConfig>({ m: int(2, 2), start: list(int(0, 1), 16), target: list(int(0, 1), 16), ops: list(list(int(0, 1), 16), 16) }),
  view: (c, s) => {
    const w = s.length > 9 ? 4 : 3
    const goal = uniq(c.target).length > 1
    return {
      scenes: [
        {
          kind: 'grids',
          panes: [
            {
              title: msg('ui.yours'),
              w,
              cells: s.map((v, i) => ({
                on: v === 1,
                label: place(i, w),
                mark: v === c.target[i] ? 'ok' : 'focus',
                act: eq(s, c.target) ? undefined : act('op', i),
              })),
            },
            ...(goal
              ? [
                  {
                    title: msg('ui.target'),
                    w,
                    cells: c.target.map((v, i) => ({ on: v === 1, label: place(i, w), mark: 'goal' as const })),
                  },
                ]
              : []),
          ],
        },
      ],
      facts: [msg('bloom.rule'), msg(goal ? 'bloom.match' : c.target[0] === 1 ? 'bloom.open' : 'bloom.shut')],
      docks: [],
      status: msg('lamp.now', { n: s.filter((v, i) => v === c.target[i]).length, m: s.length }),
    }
  },
  naive: oneEach,
  generate: (r, t, v) => {
    const [w, h] = t > 1 ? [3, 3] : [3, 2]
    const links = range(w * h).map((i) => [i, ...around(i, w, h)])
    return togglePuzzle(r, links, w * h, v, 2 + (t >> 1) + (v === 'O' ? 1 : 0))
  },
})

// ------------------------------------------------------------------ P06 shadow tiles

interface TowerConfig {
  readonly w: number
  readonly front: readonly number[]
  readonly side: readonly number[]
  readonly max: number
  readonly most: number
  readonly carve: boolean
}
interface TowerState {
  readonly h: readonly number[]
  readonly done: boolean
}
const frontOf = (w: number, h: readonly number[]): number[] => range(w).map((x) => Math.max(...range(w).map((y) => at(h, y * w + x))))
const sideOf = (w: number, h: readonly number[]): number[] => range(w).map((y) => Math.max(...range(w).map((x) => at(h, y * w + x))))
/** Σ v·max(columns of height v, rows of height v): each such column and row needs its own peak. */
function fewestCubes(front: readonly number[], side: readonly number[]): number[] {
  const w = front.length
  const h = range(w * w).map(() => 0)
  const top = side.indexOf(Math.max(...side))
  const topC = front.indexOf(Math.max(...front))
  for (const v of uniq([...front, ...side]).filter((x) => x > 0)) {
    const cs = range(w).filter((x) => front[x] === v)
    const rs = range(w).filter((y) => side[y] === v)
    range(Math.max(cs.length, rs.length)).forEach((k) => {
      h[(rs[k] ?? top) * w + (cs[k] ?? topC)] = Math.max(v, h[(rs[k] ?? top) * w + (cs[k] ?? topC)] ?? 0)
    })
  }
  return h
}
export const P06: Mechanic<TowerConfig, TowerState> = {
  id: 'P06',
  check: obj<TowerConfig>({
    w: int(2, 4),
    front: list(int(0, 4), 4),
    side: list(int(0, 4), 4),
    max: int(1, 4),
    most: int(0, 40),
    carve: bool,
  }),
  initial: (c) => ({ h: range(c.w * c.w).map(() => (c.carve ? c.max : 0)), done: false }),
  actions: (c, s) =>
    s.done
      ? []
      : [
          ...range(c.w * c.w)
            .filter((i) => (c.carve ? at(s.h, i) > 0 : at(s.h, i) < c.max))
            .map((i) => act('cube', i)),
          GO,
        ],
  step: (c, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, h: s.h.map((v, i) => (i === a.a ? v + (c.carve ? -1 : 1) : v)) }),
  outcome: (c, s) =>
    !s.done
      ? 'open'
      : eq(frontOf(c.w, s.h), c.front) && eq(sideOf(c.w, s.h), c.side) && (c.most === 0 || sum(s.h) <= c.most)
        ? 'clear'
        : 'miss',
  missTag: (c, s) => (c.most > 0 && sum(s.h) > c.most ? 'BUDGET_EXCEEDED' : 'CONSTRAINT_BROKEN'),
  view: (c, s) => ({
    scenes: [
      {
        kind: 'towers',
        w: c.w,
        heights: s.h,
        max: c.max,
        front: frontOf(c.w, s.h),
        side: sideOf(c.w, s.h),
        acts: range(c.w * c.w).map((i) => legalAct(P06.actions(c, s), act('cube', i))),
      },
    ],
    facts: [
      msg('tower.front', { t: c.front.join(' ') }),
      msg('tower.side', { t: c.side.join(' ') }),
      ...(c.most ? [msg('tower.most', { n: c.most })] : []),
      msg(c.carve ? 'tower.carve' : 'tower.build'),
    ],
    factState: s.done ? [eq(frontOf(c.w, s.h), c.front), eq(sideOf(c.w, s.h), c.side), ...(c.most ? [sum(s.h) <= c.most] : []), null] : [],
    docks: [],
    go: goButton(!s.done),
    status: msg('tower.now', { a: frontOf(c.w, s.h).join(' '), b: sideOf(c.w, s.h).join(' '), n: sum(s.h) }),
  }),
  solve: (c) => {
    const goal = c.carve
      ? range(c.w * c.w).map((i) => Math.min(at(c.front, i % c.w), at(c.side, Math.floor(i / c.w))))
      : fewestCubes(c.front, c.side)
    return [...goal.flatMap((v, i) => range(c.carve ? c.max - v : v).map(() => act('cube', i))), GO]
  },
  // Fills every cell to the lower of its two outlines. Right outline, too many cubes.
  naive: (c) => {
    if (c.carve) return [GO]
    return [
      ...range(c.w * c.w).flatMap((i) => range(Math.min(at(c.front, i % c.w), at(c.side, Math.floor(i / c.w)))).map(() => act('cube', i))),
      GO,
    ]
  },
  generate: (r, t, v) => {
    const w = t > 1 ? 3 : 2
    const max = 2 + (t > 2 ? 1 : 0)
    const h = range(w * w).map(() => r.int(0, max))
    const front = frontOf(w, h)
    const side = sideOf(w, h)
    if (sum(front) < 2) return null
    const least = sum(fewestCubes(front, side))
    return { w, front, side, max, carve: v === 'R', most: v === 'T' || v === 'O' ? least + (v === 'T' ? 1 : 0) : 0 }
  },
}

// ------------------------------------------------------------------ P07 broken mosaic

interface MosaicConfig {
  readonly w: number
  readonly h: number
  readonly walls: readonly number[]
  readonly pieces: readonly number[]
  readonly fixed: readonly number[]
}
interface MosaicState {
  readonly who: readonly number[]
}
/** Offsets as [dx, dy] with the reading-order first cell at the origin. */
const PIECES: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0, 0],
    [1, 0],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
]
const turned = (p: number, k: number): [number, number][] => {
  let xs = at(PIECES, p).map(([x, y]) => [x, y] as [number, number])
  for (let q = 0; q < k; q++) xs = xs.map(([x, y]) => [-y, x])
  xs.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const [ox, oy] = at(xs, 0)
  return xs.map(([x, y]) => [x - ox, y - oy])
}
function footprint(c: MosaicConfig, who: readonly number[], code: number, cell: number): number[] | null {
  const x0 = cell % c.w
  const y0 = Math.floor(cell / c.w)
  const out: number[] = []
  for (const [dx, dy] of turned(at(c.pieces, code >> 2), code & 3)) {
    const x = x0 + dx
    const y = y0 + dy
    if (x < 0 || y < 0 || x >= c.w || y >= c.h || who[y * c.w + x] !== -1) return null
    out.push(y * c.w + x)
  }
  return out
}
const pieceTone = (i: number): Face['tone'] => at(['mint', 'amber', 'blue', 'rose', 'violet', 'plain'], i % 6)
const pieceFace = (c: MosaicConfig, code: number): Face => {
  const xs = turned(at(c.pieces, code >> 2), code & 3)
  const mx = Math.min(...xs.map((p) => p[0]))
  return {
    bits: { w: 4, on: xs.map(([x, y]) => y * 4 + x - mx) },
    tone: pieceTone(code >> 2) as NonNullable<Face['tone']>,
    label: msg('piece.name', { t: letter(code >> 2), n: xs.length, d: (code & 3) * 90 }),
  }
}
export const P07: Mechanic<MosaicConfig, MosaicState> = {
  id: 'P07',
  check: obj<MosaicConfig>({ w: int(2, 6), h: int(2, 6), walls: cellsOf(35), pieces: list(int(0, 7), 8), fixed: list(int(0, 7), 8) }),
  initial: (c) => ({ who: range(c.w * c.h).map((i) => (c.walls.includes(i) ? -2 : -1)) }),
  actions: (c, s) =>
    range(c.pieces.length)
      .filter((p) => !s.who.includes(p))
      .flatMap((p) => {
        const seen = new Set<string>()
        return range(4).flatMap((k) => {
          const key = JSON.stringify(turned(at(c.pieces, p), k))
          if (seen.has(key)) return []
          seen.add(key)
          return range(c.w * c.h)
            .filter((i) => footprint(c, s.who, p * 4 + k, i))
            .map((i) => act('put', p * 4 + k, i))
        })
      }),
  step: (c, s, a) => {
    const f = footprint(c, s.who, a.a ?? 0, a.b ?? 0) ?? []
    return { who: s.who.map((v, i) => (f.includes(i) ? (a.a ?? 0) >> 2 : v)) }
  },
  // An isolated pocket ends the attempt, so the lesson lands on the move that caused it.
  outcome: (c, s) => (!s.who.includes(-1) ? 'clear' : P07.actions(c, s).length ? 'open' : 'miss'),
  missTag: () => 'CONSTRAINT_BROKEN',
  view: (c, s, held) => {
    const la = P07.actions(c, s)
    // Symmetric pieces list only their distinct turns, so map a held turn to its legal twin.
    const find = (i: number): Action | undefined =>
      held === undefined
        ? undefined
        : la.find(
            (x) =>
              x.b === i &&
              x.a !== undefined &&
              x.a >> 2 === held >> 2 &&
              eq(turned(at(c.pieces, held >> 2), x.a & 3), turned(at(c.pieces, held >> 2), held & 3)),
          )
    return {
      scenes: [
        {
          kind: 'grids',
          panes: [
            {
              title: msg('mosaic.region'),
              w: c.w,
              cells: s.who.map((v, i) =>
                v === -2
                  ? { mark: 'wall' as const, label: msg('grid.wall') }
                  : v === -1
                    ? { label: place(i, c.w), act: find(i) }
                    : { on: true, face: letterFace(v, pieceTone(v)), label: place(i, c.w) },
              ),
            },
          ],
        },
      ],
      facts: [
        msg('mosaic.rule'),
        ...(sum(c.pieces.map((p) => at(PIECES, p).length)) > c.w * c.h - c.walls.length ? [msg('mosaic.spare')] : []),
        msg('mosaic.how'),
      ],
      docks: [
        {
          label: msg('dock.pieces'),
          tiles: c.pieces.map((_, p) => {
            const code = held !== undefined && held >> 2 === p ? held : p * 4
            return s.who.includes(p)
              ? { face: pieceFace(c, code), used: true }
              : { face: pieceFace(c, code), hold: code, turn: p * 4 + ((code + 1) & 3) }
          }),
        },
      ],
      status: msg('mosaic.now', { n: s.who.filter((v) => v === -1).length }),
    }
  },
  naive: (c) => {
    let s = P07.initial(c)
    const out: Action[] = []
    for (;;) {
      const a = P07.actions(c, s)[0]
      if (!a) return out
      out.push(a)
      s = P07.step(c, s, a)
    }
  },
  generate: (r, t, v) => {
    const w = 3 + (t > 1 ? 1 : 0)
    const h = 3 + (t > 3 ? 1 : 0)
    const who = range(w * h).map(() => -1)
    const pieces: number[] = []
    const base: MosaicConfig = { w, h, walls: [], pieces, fixed: [] }
    // Grow a tiling first, then remove leftovers. A solution therefore exists by construction.
    for (let tries = 0; tries < 60 && pieces.length < 3 + (t >> 1); tries++) {
      const free = range(w * h).filter((i) => who[i] === -1)
      if (!free.length) break
      const p = r.int(t < 1 ? 0 : 1, PIECES.length - 1)
      const f = footprint({ ...base, pieces: [...pieces, p] }, who, pieces.length * 4 + r.int(0, 3), at(free, 0))
      if (f) {
        f.forEach((i) => {
          who[i] = pieces.length
        })
        pieces.push(p)
      } else if (r.chance(0.2)) who[at(free, 0)] = -2
    }
    const walls = who.flatMap((x, i) => (x < 0 ? [i] : []))
    if (pieces.length < 3 || walls.length > w) return null
    return { ...base, walls, pieces: r.shuffle(v === 'R' || v === 'O' ? [...pieces, r.int(1, 7)] : pieces) }
  },
}

// ------------------------------------------------------------------ P08 growth rings

const GROW = ['any', 'one', 'two', 'exact2'] as const
interface GrowConfig {
  readonly w: number
  readonly seed: readonly number[]
  readonly birth: (typeof GROW)[number]
  readonly diag: boolean
  readonly frames: number
  readonly ask: number
}
function grow(w: number, on: readonly number[], birth: GrowConfig['birth'], diag: boolean): number[] {
  const near = (i: number): number[] => {
    if (!diag) return around(i, w, w)
    const x = i % w
    const y = Math.floor(i / w)
    return range(9)
      .filter((k) => k !== 4)
      .flatMap((k) => {
        const nx = x + (k % 3) - 1
        const ny = y + Math.floor(k / 3) - 1
        return nx >= 0 && ny >= 0 && nx < w && ny < w ? [ny * w + nx] : []
      })
  }
  return range(w * w).filter((i) => {
    if (on.includes(i)) return true
    const n = near(i).filter((j) => on.includes(j)).length
    return birth === 'any' ? n >= 1 : birth === 'one' ? n === 1 : birth === 'two' ? n >= 2 : n === 2
  })
}
const growFrames = (c: GrowConfig, birth = c.birth, diag = c.diag): number[][] => {
  const out: number[][] = [[...c.seed].sort((a, b) => a - b)]
  for (let i = 1; i < c.frames; i++) out.push(grow(c.w, at(out, i - 1), birth, diag))
  return out
}
/** Every rule in the disclosed family that explains the visible frames must give the same answer. */
const growUnique = (c: GrowConfig): boolean => {
  const truth = growFrames(c)
  return GROW.every((b) =>
    [false, true].every((d) => {
      const f = growFrames(c, b, d)
      return !f.every((x, i) => i === c.ask || eq(x, truth[i])) || eq(f[c.ask], truth[c.ask])
    }),
  )
}
export const P08 = paintKit<GrowConfig>(
  (c) => c.w * c.w,
  (c) => at(growFrames(c), c.ask - 1),
  (c) => at(growFrames(c), c.ask - 1),
  (c) => at(growFrames(c), c.ask),
  'UNSUPPORTED_INFERENCE',
  {
    id: 'P08',
    check: obj<GrowConfig>({ w: int(3, 6), seed: cellsOf(35), birth: oneOf(...GROW), diag: bool, frames: int(3, 5), ask: int(1, 4) }),
    view: (c, s) => {
      const f = growFrames(c)
      return {
        scenes: [
          {
            kind: 'grids',
            panes: f.map((on, k) =>
              k === c.ask
                ? { title: msg('grow.ask', { n: k }), w: c.w, cells: paintCells(c.w * c.w, c.w, s, at(f, k - 1), on) }
                : {
                    title: msg('grow.step', { n: k }),
                    w: c.w,
                    cells: range(c.w * c.w).map((i) => ({ on: on.includes(i), label: place(i, c.w) })),
                  },
            ),
          },
        ],
        facts: [msg('grow.family'), msg('grow.edge'), msg('grow.stay')],
        docks: [],
        go: goButton(!s.done),
        status: msg('paint.now', { n: s.on.length }),
      }
    },
    naive: (c) => {
      const prev = at(growFrames(c), c.ask - 1)
      return [
        ...grow(c.w, prev, 'any', false)
          .filter((i) => !prev.includes(i))
          .map((i) => act('dab', i)),
        GO,
      ]
    },
    generate: (r, t, v) => {
      const w = 4 + (t > 1 ? 1 : 0)
      const frames = v === 'D' ? 3 : 4
      const c: GrowConfig = {
        w,
        seed: r.shuffle(range(w * w)).slice(0, 2 + (t >> 1)),
        birth: r.pick(GROW),
        diag: t > 0 && r.chance(0.5),
        frames,
        ask: v === 'R' ? r.int(1, 2) : frames - 1,
      }
      const f = growFrames(c)
      const n = at(f, c.ask).length - at(f, c.ask - 1).length
      return growUnique(c) && n >= 2 && n <= 9 ? c : null
    },
  },
)

// ------------------------------------------------------------------ P09 moving constellations

interface StarConfig {
  readonly n: number
  readonly ops: readonly (readonly number[])[]
  readonly ask: readonly number[]
  readonly inverse: boolean
}
/** order[position] = star. Ops are [0, k, 0] for a rotation by k and [1, i, j] for a swap of positions. */
export function moveStars(n: number, ops: StarConfig['ops'], from: readonly number[] = range(n)): number[] {
  return ops.reduce<number[]>(
    (s, o) => {
      if (o[0] === 0) return range(n).map((i) => at(s, mod(i - at(o, 1), n)))
      const [i, j] = [at(o, 1), at(o, 2)]
      return s.map((v, k) => (k === i ? at(s, j) : k === j ? at(s, i) : v))
    },
    [...from],
  )
}
const starAnswer = (c: StarConfig, ops = c.ops): number[] => {
  const e = moveStars(c.n, ops)
  return c.ask.map((q) => (c.inverse ? at(e, q) : e.indexOf(q)))
}
const starOpMsg = (o: readonly number[]): Msg =>
  o[0] === 0 ? msg('star.turn', { n: at(o, 1) }) : msg('star.swap', { a: at(o, 1) + 1, b: at(o, 2) + 1 })
export const P09 = fillKit<StarConfig>(
  (c) => c.ask.length,
  (c) => range(c.n),
  (c, p) => eq(p, starAnswer(c)),
  {
    id: 'P09',
    check: obj<StarConfig>({ n: int(3, 7), ops: list(list(int(0, 6), 3), 8), ask: list(int(0, 6), 4), inverse: bool }),
    missTag: () => 'ORDER_REVERSED',
    solve: (c) => fillWitness(starAnswer(c)),
    view: (c, s) => {
      const open = !s.done && s.p.length < c.ask.length
      const pos = (i: number): { x: number; y: number } => ({
        x: Math.round(50 + 38 * Math.sin((2 * Math.PI * i) / c.n)),
        y: Math.round(50 - 38 * Math.cos((2 * Math.PI * i) / c.n)),
      })
      const end = moveStars(c.n, c.ops)
      return {
        scenes: [
          {
            kind: 'graph',
            nodes: range(c.n).map((i) => ({
              ...pos(i),
              face: {
                glyph: 'star',
                text: s.done ? `${i + 1}:${letter(at(end, i))}` : `${i + 1}:${letter(i)}`,
                label: msg('star.at', { p: i + 1, t: letter(s.done ? at(end, i) : i) }),
              },
              on: true,
              ...(open ? { act: act('pick', i) } : {}),
            })),
            edges: range(c.n).map((i) => ({ a: i, b: (i + 1) % c.n })),
          },
        ],
        facts: c.ops.map(starOpMsg),
        docks: [
          {
            label: open
              ? c.inverse
                ? msg('star.who', { p: at(c.ask, s.p.length) + 1 })
                : msg('star.where', { t: letter(at(c.ask, s.p.length)) })
              : msg('dock.answer'),
            tiles: range(c.n).map((i) => ({ face: c.inverse ? letterFace(i) : num(i + 1), ...(open ? { act: act('pick', i) } : {}) })),
          },
        ],
        trail: {
          cells: s.p.map((v, i) => ({
            face: c.inverse
              ? { text: `${at(c.ask, i) + 1}:${letter(v)}`, label: msg('star.at', { p: at(c.ask, i) + 1, t: letter(v) }) }
              : { text: `${letter(at(c.ask, i))}→${v + 1}`, label: msg('star.at', { p: v + 1, t: letter(at(c.ask, i)) }) },
          })),
          slots: c.ask.length,
        },
        go: goButton(!s.done && s.p.length === c.ask.length),
        status: msg('ui.filled', { n: s.p.length, m: c.ask.length }),
      }
    },
    // Follows the swaps and forgets that the whole ring turned.
    naive: (c) =>
      fillWitness(
        starAnswer(
          c,
          c.ops.filter((o) => o[0] === 1),
        ),
      ),
    generate: (r, t, v) => {
      const n = 4 + (t >> 1)
      const ops = range(2 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0)).map((k) => {
        if (k % 2 === 1) return [0, r.int(1, n - 1), 0]
        const [i, j] = r.shuffle(range(n)) as [number, number]
        return [1, Math.min(i, j), Math.max(i, j)]
      })
      return { n, ops, ask: r.shuffle(range(n)).slice(0, 1 + (t > 0 ? 1 : 0) + (v === 'O' ? 1 : 0)), inverse: v === 'R' }
    },
  },
)

// ------------------------------------------------------------------ P10 prism gate

const XF = ['cw', 'ccw', 'fh', 'fv', 'cyc'] as const
type Xf = (typeof XF)[number]
interface PrismConfig {
  readonly target: readonly number[]
  readonly scramble: readonly Xf[]
  readonly ops: readonly Xf[]
  readonly shown: boolean
}
function prism(g: readonly number[], x: Xf): number[] {
  const w = 3
  const from = (r: number, c: number): number =>
    ({ cw: (w - 1 - c) * w + r, ccw: c * w + (w - 1 - r), fh: r * w + (w - 1 - c), fv: (w - 1 - r) * w + c, cyc: r * w + c })[x]
  const out = range(9).map((i) => at(g, from(Math.floor(i / w), i % w)))
  return x === 'cyc' ? out.map((v) => (v === 0 ? 0 : (v % 3) + 1)) : out
}
const PRISM_TONES = ['plain', 'mint', 'amber', 'blue'] as const
const prismCells = (g: readonly number[], goal?: readonly number[]): Cell[] =>
  g.map((v, i) => ({
    ...(v
      ? {
          face: { glyph: at(['leaf', 'leaf', 'moon', 'drop'], v), tone: at(PRISM_TONES, v), label: msg(`tone.${at(PRISM_TONES, v)}`) },
          on: true,
        }
      : { label: place(i, 3) }),
    ...(goal && goal[i] === v ? { mark: 'ok' as const } : {}),
  }))
const emblem = (r: Rng): number[] => range(9).map(() => (r.chance(0.55) ? r.int(1, 3) : 0))
export const P10: Mechanic<PrismConfig, readonly number[]> = {
  id: 'P10',
  check: obj<PrismConfig>({ target: list(int(0, 3), 9), scramble: list(oneOf(...XF), 6), ops: list(oneOf(...XF), 5), shown: bool }),
  initial: (c) => c.scramble.reduce<number[]>(prism, [...c.target]),
  actions: (c, s) => (eq(s, c.target) ? [] : c.ops.map((_, i) => act('op', i))),
  step: (c, s, a) => prism(s, at(c.ops, a.a ?? 0)),
  outcome: (c, s) => (eq(s, c.target) ? 'clear' : 'open'),
  view: (c, s) => ({
    scenes: [
      {
        kind: 'grids',
        panes: [
          { title: msg('ui.yours'), w: 3, cells: prismCells(s, c.target) },
          { title: msg('ui.target'), w: 3, cells: prismCells(c.target) },
        ],
      },
    ],
    facts: [
      msg('prism.rule'),
      ...(c.shown ? [msg('prism.shown', { xs: c.scramble.map((x) => msg(`prism.${x}`)) })] : []),
      ...(c.ops.includes('cyc') ? [msg('prism.cycle')] : []),
    ],
    docks: [
      {
        label: msg('dock.prisms'),
        tiles: c.ops.map((x, i) => ({ face: { glyph: x, label: msg(`prism.${x}`) }, ...(eq(s, c.target) ? {} : { act: act('op', i) }) })),
      },
    ],
    status: msg('lamp.now', { n: s.filter((v, i) => v === c.target[i]).length, m: 9 }),
  }),
  // Repeats the scramble in its original order instead of undoing it backwards.
  naive: (c) =>
    c.scramble.flatMap((x) => {
      const i = c.ops.indexOf(x)
      return i < 0 ? [] : [act('op', i)]
    }),
  generate: (r, t, v) => {
    const pool: Xf[] = v === 'R' ? ['ccw', 'fv'] : ['cw', 'fh']
    const ops: Xf[] = [
      ...pool,
      ...(t > 0 ? ['cyc' as const] : []),
      ...(t > 2 && v !== 'O' ? [v === 'R' ? ('fh' as const) : ('fv' as const)] : []),
    ]
    const target = emblem(r)
    const scramble = range(2 + (t >> 1) + (v === 'O' ? 1 : 0)).map(() => r.pick(XF.slice(0, t > 0 ? 5 : 4)))
    return eq(scramble.reduce<number[]>(prism, [...target]), target) ? null : { target, scramble, ops, shown: v !== 'O' }
  },
}
export const gridPlace = place
