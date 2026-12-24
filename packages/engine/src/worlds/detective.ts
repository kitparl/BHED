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
  permutations,
  range,
  setAt,
  sum,
  uniq,
  type Action,
  type Card,
  type Face,
  type Mechanic,
  type Msg,
  type Rng,
} from '../core.ts'
import {
  chooseWitness,
  chosen,
  fillKit,
  fillWitness,
  probeKit,
  probesNeeded,
  seenAll,
  alive,
  subsetKit,
  type ChoiceState,
  type ProbeBase,
  type ProbeSpec,
} from '../kits.ts'
import { legalAct, person, personFace, tile } from '../shared.ts'

const who = int(0, 5)
/** One decisive pick, used wherever a case ends in a single accusation or a single rejected clue. */
interface OnePick {
  readonly v: number | null
}

// ------------------------------------------------------------------ D01 one false clue

const SAYS = ['is', 'not', 'either'] as const
interface Claim {
  readonly k: (typeof SAYS)[number]
  readonly a: number
  readonly b: number
}
interface FalseConfig {
  readonly n: number
  readonly claims: readonly Claim[]
  readonly count: number
  readonly mode: 'false' | 'true'
  readonly out: readonly number[]
}
const holds = (x: Claim, h: number): boolean => (x.k === 'is' ? h === x.a : x.k === 'not' ? h !== x.a : h === x.a || h === x.b)
const culprits = (c: FalseConfig): number[] =>
  range(c.n).filter((h) => !c.out.includes(h) && c.claims.filter((x) => holds(x, h) === (c.mode === 'true')).length === c.count)
const claimMsg = (x: Claim): Msg => msg(`claim.${x.k}`, { a: person(x.a), b: person(x.b) })
export const D01: Mechanic<FalseConfig, OnePick> = {
  id: 'D01',
  check: obj<FalseConfig>({
    n: int(3, 6),
    claims: list(obj<Claim>({ k: oneOf(...SAYS), a: who, b: who }), 6),
    count: int(0, 6),
    mode: oneOf('false', 'true'),
    out: list(who, 5),
  }),
  initial: () => ({ v: null }),
  actions: (c, s) => (s.v === null ? range(c.n).map((i) => act('accuse', i)) : []),
  step: (_, __, a) => ({ v: a.a ?? 0 }),
  outcome: (c, s) => (s.v === null ? 'open' : culprits(c).includes(s.v) ? 'clear' : 'miss'),
  missTag: () => 'UNSUPPORTED_INFERENCE',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'cards',
        cards: range(c.n).map((i): Card => {
          const x = c.claims[i]
          return {
            face: personFace(i),
            title: person(i),
            body: x ? msg('claim.says', { x: claimMsg(x) }) : msg('claim.silent'),
            state: s.v === null || !x ? undefined : holds(x, s.v) ? 'ok' : 'bad',
            act: legalAct(D01.actions(c, s), act('accuse', i)),
          }
        }),
      },
    ],
    facts: [msg(`claim.${c.mode}`, { n: c.count }), ...c.out.map((i) => msg('claim.receipt', { a: person(i) })), msg('claim.one')],
    docks: [],
    status:
      s.v === null
        ? msg('claim.open', { n: c.n })
        : msg('claim.count', {
            a: person(s.v),
            t: c.claims.filter((x) => holds(x, s.v ?? 0)).length,
            f: c.claims.filter((x) => !holds(x, s.v ?? 0)).length,
          }),
  }),
  // Believes the loudest accusation.
  naive: (c) => {
    const x = c.claims.find((q) => q.k === 'is')
    return [act('accuse', x ? x.a : 0)]
  },
  generate: (r, t, v) => {
    const n = 3 + ((t + 1) >> 1)
    const claims = range(n).map((): Claim => {
      const [a, b] = r.shuffle(range(n)) as [number, number]
      return { k: r.pick(SAYS), a, b }
    })
    if (uniq(claims.map((x) => `${x.k}${x.a}${x.k === 'either' ? x.b : ''}`)).length !== n) return null
    const c: FalseConfig = { n, claims, count: v === 'O' || t > 2 ? 2 : 1, mode: v === 'R' ? 'true' : 'false', out: [] }
    const cs = culprits(c)
    if (cs.length === 1) return c
    // One receipt may break a two-way tie, which keeps the deduction honest and unique.
    return cs.length === 2 ? { ...c, out: [r.pick(cs)] } : null
  },
}

// ------------------------------------------------------------------ D02 and D03 seating and arrival order

const REL = ['next', 'apart', 'opp', 'left', 'before', 'gap', 'at', 'notat'] as const
interface Clue {
  readonly k: (typeof REL)[number]
  readonly a: number
  readonly b: number
  readonly n: number
}
interface SeatConfig {
  readonly n: number
  readonly clues: readonly Clue[]
  readonly ask: 'seat' | 'lie' | 'pair'
}
interface SeatState {
  readonly seats: readonly number[]
  readonly done: boolean
  readonly pick: Action | null
}
function clueOk(x: Clue, seats: readonly number[], circle: boolean): boolean {
  const n = seats.length
  const p = seats.indexOf(x.a)
  const q = seats.indexOf(x.b)
  const d = circle ? Math.min(mod(p - q, n), mod(q - p, n)) : Math.abs(p - q)
  switch (x.k) {
    case 'next':
      return d === 1
    case 'apart':
      return d !== 1
    case 'opp':
      return d * 2 === n
    case 'left':
      return circle ? mod(p + 1, n) === q : p + 1 === q
    case 'before':
      return p < q
    case 'gap':
      return d === x.n + 1
    case 'at':
      return p === x.n
    case 'notat':
      return p !== x.n
  }
}
function seating(id: string, circle: boolean, kinds: readonly Clue['k'][]): Mechanic<SeatConfig, SeatState> {
  const fitsAll = (n: number, clues: readonly Clue[]): number[][] => permutations(n).filter((p) => clues.every((x) => clueOk(x, p, circle)))
  const canon = (p: readonly number[]): string => {
    if (!circle) return p.join()
    const z = p.indexOf(0)
    return [...p.slice(z), ...p.slice(0, z)].join()
  }
  const liars = (c: SeatConfig): number[] =>
    range(c.clues.length).filter(
      (i) =>
        fitsAll(
          c.n,
          c.clues.filter((_, j) => j !== i),
        ).length > 0,
    )
  const loose = (c: SeatConfig): [number, number][] => {
    const all = fitsAll(c.n, c.clues)
    return range(c.n).flatMap((a) =>
      range(c.n).flatMap((b): [number, number][] =>
        a < b && uniq(all.map((p) => p.indexOf(a) < p.indexOf(b))).length > 1 ? [[a, b]] : [],
      ),
    )
  }
  const clueMsg = (x: Clue): Msg =>
    msg(`clue.${circle ? 'c' : 'l'}.${x.k}`, { a: person(x.a), b: person(x.b), n: x.k === 'at' || x.k === 'notat' ? x.n + 1 : x.n })
  const self: Mechanic<SeatConfig, SeatState> = {
    id,
    check: obj<SeatConfig>({
      n: int(3, 6),
      ask: oneOf('seat', 'lie', 'pair'),
      clues: list(obj<Clue>({ k: oneOf(...REL), a: who, b: who, n: int(0, 6) }), 9),
    }),
    initial: (c) => ({ seats: range(c.n).map(() => -1), done: false, pick: null }),
    actions: (c, s) => {
      if (s.done) return []
      if (c.ask === 'lie') return c.clues.map((_, i) => act('drop', i))
      if (c.ask === 'pair')
        return range(c.n).flatMap((a) =>
          range(c.n)
            .filter((b) => b > a)
            .map((b) => act('pair', a, b)),
        )
      if (!s.seats.includes(-1)) return [GO]
      return range(c.n)
        .filter((p) => !s.seats.includes(p))
        .flatMap((p) =>
          range(c.n)
            .filter((i) => s.seats[i] === -1)
            .map((i) => act('sit', p, i)),
        )
    },
    step: (_, s, a) =>
      a.t === 'sit' ? { ...s, seats: setAt(s.seats, a.b ?? 0, a.a ?? 0) } : { ...s, done: true, pick: a.t === 'go' ? null : a },
    outcome: (c, s) => {
      if (!s.done) return 'open'
      if (c.ask === 'lie') return s.pick && liars(c).includes(s.pick.a ?? -1) ? 'clear' : 'miss'
      if (c.ask === 'pair') return loose(c).some(([a, b]) => a === s.pick?.a && b === s.pick.b) ? 'clear' : 'miss'
      return c.clues.every((x) => clueOk(x, s.seats, circle)) ? 'clear' : 'miss'
    },
    missTag: (c) => (c.ask === 'seat' ? 'CONSTRAINT_BROKEN' : 'UNSUPPORTED_INFERENCE'),
    solve: (c) => {
      if (c.ask === 'lie') return [act('drop', at(liars(c), 0))]
      if (c.ask === 'pair') return [act('pair', ...at(loose(c), 0))]
      return [...at(fitsAll(c.n, c.clues), 0).map((p, i) => act('sit', p, i)), GO]
    },
    view: (c, s, held) => {
      const la = self.actions(c, s)
      const dock =
        c.ask === 'lie'
          ? { label: msg('dock.lie'), tiles: c.clues.map((_, i) => tile(la, act('drop', i), num(i + 1))) }
          : {
              label: msg(c.ask === 'pair' ? 'dock.pair' : 'dock.people'),
              tiles: range(c.n).map((p) => {
                if (s.seats.includes(p) || s.done) return { face: personFace(p), used: true }
                const pair =
                  c.ask === 'pair' && held !== undefined ? legalAct(la, act('pair', Math.min(held, p), Math.max(held, p))) : undefined
                if (pair) return { face: personFace(p), act: pair }
                return { face: personFace(p), hold: p }
              }),
            }
      return {
        scenes:
          c.ask === 'seat'
            ? [
                {
                  kind: 'seats',
                  circle,
                  seats: s.seats.map((p, i) =>
                    p >= 0
                      ? { face: personFace(p), label: msg('seat.taken', { n: i + 1, a: person(p) }) }
                      : { label: msg('seat.empty', { n: i + 1 }), act: held === undefined ? undefined : legalAct(la, act('sit', held, i)) },
                  ),
                },
              ]
            : c.ask === 'lie'
              ? [
                  {
                    kind: 'cards',
                    cards: c.clues.map((x, i) => ({
                      title: msg('clue.n', { n: i + 1 }),
                      body: clueMsg(x),
                      act: legalAct(la, act('drop', i)),
                    })),
                  },
                ]
              : [{ kind: 'seats', circle, seats: range(c.n).map((i) => ({ label: msg('seat.empty', { n: i + 1 }) })) }],
        facts: [msg(`seat.${c.ask}.${circle ? 'c' : 'l'}`), ...(c.ask === 'lie' ? [] : c.clues.map(clueMsg))],
        factState: s.done && c.ask === 'seat' ? [null, ...c.clues.map((x) => clueOk(x, s.seats, circle))] : [],
        docks: [dock],
        ...(c.ask === 'seat' ? { go: goButton(!s.done && !s.seats.includes(-1)) } : {}),
        status: c.ask === 'seat' ? msg('ui.filled', { n: s.seats.filter((x) => x >= 0).length, m: c.n }) : msg('ui.choose'),
      }
    },
    naive: (c) => {
      if (c.ask === 'lie') return [act('drop', c.clues.length - 1)]
      if (c.ask === 'pair') return [act('pair', 0, 1)]
      // Seats everyone in the order the clues first mention them.
      const order = uniq([...c.clues.flatMap((x) => [x.a, x.b]), ...range(c.n)])
      return [...order.map((p, i) => act('sit', p, i)), GO]
    },
    generate: (r, t, v) => {
      const n = circle ? 4 + (t > 1 ? 1 : 0) + (v === 'O' && t > 2 ? 1 : 0) : 4 + (t > 2 ? 1 : 0)
      const truth = r.shuffle(range(n))
      const make = (want: boolean): Clue | null => {
        const [a, b] = r.shuffle(range(n)) as [number, number]
        const x: Clue = { k: r.pick(kinds), a, b, n: r.int(0, 2) }
        if (x.k === 'opp' && n % 2) return null
        return clueOk(x, truth, circle) === want ? x : null
      }
      const clues: Clue[] = []
      const ask = v === 'R' ? (circle ? 'lie' : 'pair') : 'seat'
      for (let k = 0; k < 60 && clues.length < 7; k++) {
        const x = make(true)
        if (!x || clues.some((y) => eq(x, y))) continue
        const before = fitsAll(n, clues).length
        if (fitsAll(n, [...clues, x]).length < before) clues.push(x)
        const forms = uniq(fitsAll(n, clues).map(canon)).length
        if (ask === 'pair' ? loose({ n, clues, ask }).length === 1 : forms === 1) break
      }
      if (ask === 'pair') return loose({ n, clues, ask }).length === 1 ? { n, clues, ask } : null
      if (uniq(fitsAll(n, clues).map(canon)).length !== 1) return null
      if (ask === 'seat') return { n, clues: r.shuffle(clues), ask }
      for (let k = 0; k < 20; k++) {
        const x = make(false)
        if (!x) continue
        const c: SeatConfig = { n, clues: r.shuffle([...clues, x]), ask }
        if (liars(c).length === 1) return c
      }
      return null
    },
  }
  return self
}
export const D02 = seating('D02', true, ['next', 'apart', 'opp', 'left', 'left', 'gap'])
export const D03 = seating('D03', false, ['before', 'before', 'next', 'gap', 'notat'])

// ------------------------------------------------------------------ D04 twin alibis

interface AlibiConfig {
  readonly n: number
  readonly clues: readonly { k: 'po' | 'pr' | 'or'; a: number; b: number; yes: boolean }[]
  readonly by: 'person' | 'room'
}
const thing = (i: number): Msg => msg(`thing.${i}`)
const room = (i: number): Msg => msg(`room.${i}`)
const alibiFits = (c: AlibiConfig, ob: readonly number[], rm: readonly number[]): boolean =>
  c.clues.every((x) => (x.k === 'po' ? ob[x.a] === x.b : x.k === 'pr' ? rm[x.a] === x.b : rm[ob.indexOf(x.a)] === x.b) === x.yes)
/** Player answers in reading order: person → thing, room or room → person, thing. */
const alibiRead = (c: AlibiConfig, p: readonly number[]): { ob: number[]; rm: number[] } => {
  if (c.by === 'person') return { ob: range(c.n).map((i) => at(p, i * 2)), rm: range(c.n).map((i) => at(p, i * 2 + 1)) }
  const ob = range(c.n).map(() => -1)
  const rm = range(c.n).map(() => -1)
  range(c.n).forEach((q) => {
    const w = at(p, q * 2)
    ob[w] = at(p, q * 2 + 1)
    rm[w] = q
  })
  return { ob, rm }
}
const alibiAll = (c: AlibiConfig): { ob: number[]; rm: number[] }[] =>
  permutations(c.n).flatMap((ob) =>
    permutations(c.n)
      .filter((rm) => alibiFits(c, ob, rm))
      .map((rm) => ({ ob, rm })),
  )
export const D04 = fillKit<AlibiConfig>(
  (c) => c.n * 2,
  (c, s) => {
    const k = s.p.length % 2
    return range(c.n).filter((i) => !s.p.some((v, j) => j % 2 === k && v === i))
  },
  (c, p) => {
    const x = alibiRead(c, p)
    return alibiFits(c, x.ob, x.rm)
  },
  {
    id: 'D04',
    check: obj<AlibiConfig>({
      n: int(3, 4),
      by: oneOf('person', 'room'),
      clues: list(obj<AlibiConfig['clues'][number]>({ k: oneOf('po', 'pr', 'or'), a: int(0, 3), b: int(0, 3), yes: bool }), 14),
    }),
    missTag: () => 'CONSTRAINT_BROKEN',
    solve: (c) => {
      const x = at(alibiAll(c), 0)
      return fillWitness(
        range(c.n).flatMap((i) => (c.by === 'person' ? [at(x.ob, i), at(x.rm, i)] : [x.rm.indexOf(i), at(x.ob, x.rm.indexOf(i))])),
      )
    },
    view: (c, s) => {
      const k = s.p.length % 2
      const slot = Math.floor(s.p.length / 2)
      const label = (kind: number, i: number): Msg =>
        c.by === 'person' ? (kind === 0 ? thing(i) : room(i)) : kind === 0 ? person(i) : thing(i)
      const faceOf = (kind: number, i: number): Face =>
        c.by === 'room' && kind === 0
          ? personFace(i)
          : { glyph: `${c.by === 'person' && kind === 1 ? 'room' : 'thing'}${i}`, label: label(kind, i) }
      const open = !s.done && s.p.length < c.n * 2
      return {
        scenes: [
          {
            kind: 'cards',
            cards: range(c.n).map((i): Card => {
              const a = s.p[i * 2]
              const b = s.p[i * 2 + 1]
              return {
                ...(c.by === 'person'
                  ? { face: personFace(i), title: person(i) }
                  : { face: { glyph: `room${i}`, label: room(i) }, title: room(i) }),
                body: a === undefined ? undefined : b === undefined ? label(0, a) : msg('alibi.pair', { a: label(0, a), b: label(1, b) }),
                state: open && i === slot ? 'on' : undefined,
              }
            }),
          },
        ],
        facts: c.clues.map((x) =>
          msg(`alibi.${x.k}.${x.yes ? 'yes' : 'no'}`, {
            a: x.k === 'or' ? thing(x.a) : person(x.a),
            b: x.k === 'po' ? thing(x.b) : room(x.b),
          }),
        ),
        docks: [
          {
            label: open ? msg('alibi.ask', { a: c.by === 'person' ? person(slot) : room(slot) }) : msg('dock.answer'),
            tiles: range(c.n).map((i) =>
              open && !s.p.some((v, j) => j % 2 === k && v === i)
                ? { face: faceOf(k, i), act: act('pick', i) }
                : { face: faceOf(k, i), used: true },
            ),
          },
        ],
        go: goButton(!s.done && s.p.length === c.n * 2),
        status: msg('ui.filled', { n: s.p.length, m: c.n * 2 }),
      }
    },
    naive: (c) => fillWitness(range(c.n).flatMap((i) => [i, i])),
    generate: (r, t, v) => {
      const n = t > 2 ? 4 : 3
      const ob = r.shuffle(range(n))
      const rm = r.shuffle(range(n))
      let c: AlibiConfig = { n, clues: [], by: v === 'R' ? 'room' : 'person' }
      let fit = alibiAll(c)
      for (let k = 0; k < 120 && fit.length > 1; k++) {
        const kind = r.pick(['po', 'pr', 'or'] as const)
        const a = r.int(0, n - 1)
        const b = r.int(0, n - 1)
        const yes = kind === 'po' ? ob[a] === b : kind === 'pr' ? rm[a] === b : rm[ob.indexOf(a)] === b
        // Positive clues give too much away. Exclusions carry the deduction.
        if (yes && (v === 'O' || c.clues.some((x) => x.yes))) continue
        const clue = { k: kind, a, b, yes }
        const rest = fit.filter((x) => alibiFits({ ...c, clues: [clue] }, x.ob, x.rm))
        if (rest.length < fit.length) {
          c = { ...c, clues: [...c.clues, clue] }
          fit = rest
        }
      }
      return fit.length === 1 && c.clues.length <= (n > 3 ? 14 : 8) ? c : null
    },
  },
)

// ------------------------------------------------------------------ D05 silent witness

interface WitnessConfig extends ProbeBase {
  readonly cases: readonly (readonly number[])[]
}
const D05spec: ProbeSpec<WitnessConfig> = {
  hyps: (c) => c.cases.length,
  probes: (c) => at(c.cases, 0).length,
  out: (c, h, p) => at(at(c.cases, h), p),
}
export const D05 = probeKit<WitnessConfig>(D05spec, {
  id: 'D05',
  check: obj<WitnessConfig>({
    truth: int(0, 7),
    given: list(int(0, 7), 4),
    max: int(0, 6),
    predict: opt(int(0, 7)),
    cases: list(list(int(0, 1), 8), 8),
  }),
  view: (c, s) => {
    const seen = seenAll(c, s)
    const q = (p: number): Msg => msg(`trait.${p}`)
    const live = s.said === null
    return {
      scenes: [
        {
          kind: 'cards',
          cards: c.cases.map((x, i): Card => ({
            face: personFace(i % 6),
            title: person(i % 6),
            body: msg('witness.traits', { xs: x.flatMap((v, p) => (v ? [q(p)] : [])) }),
            state: s.said === i ? 'on' : undefined,
            act: live && c.predict === null ? act('say', i) : undefined,
          })),
        },
      ],
      facts: [msg('witness.rule'), ...seen.map((p) => msg(at(at(c.cases, c.truth), p) ? 'witness.yes' : 'witness.no', { q: q(p) }))],
      docks: [
        {
          label: msg('dock.ask', { n: c.max - s.seen.length }),
          tiles: range(at(c.cases, 0).length)
            .filter((p) => p !== c.predict)
            .map((p) => ({
              face: { glyph: `trait${p}`, label: q(p) },
              ...(live && s.seen.length < c.max && !seen.includes(p) ? { act: act('probe', p) } : { used: seen.includes(p) }),
            })),
        },
        ...(c.predict === null
          ? []
          : [
              {
                label: msg('witness.predict', { q: q(c.predict) }),
                tiles: [0, 1]
                  .filter((v) => c.cases.some((x) => x[c.predict ?? 0] === v))
                  .map((v) => ({
                    face: { glyph: v ? 'yes' : 'no', label: msg(v ? 'ui.yes' : 'ui.no') },
                    ...(live ? { act: act('say', v) } : {}),
                  })),
              },
            ]),
      ],
      // Only counts what the evidence entails. The player still has to work out who is left.
      status:
        s.said === null ? msg('witness.now', { n: s.seen.length, m: c.max }) : msg('witness.left', { n: alive(D05spec, c, seen).length }),
    }
  },
  generate: (r, t, v) => {
    const n = 4 + Math.min(2, (t + 1) >> 1)
    const traits = 4 + (t >> 1)
    const cases = range(n).map(() => range(traits).map(() => r.int(0, 1)))
    if (uniq(cases.map((x) => x.join())).length !== n) return null
    const c: WitnessConfig = { cases, truth: r.int(0, n - 1), given: [], max: 5, predict: v === 'R' ? traits - 1 : null }
    const need = probesNeeded(D05spec, c, 4)
    return need === null || need < 2 ? null : { ...c, max: need + (v === 'D' ? 1 : 0) }
  },
})

// ------------------------------------------------------------------ D06 broken clocks

interface OffsetConfig {
  readonly shown: number
  readonly offsets: readonly number[]
  readonly inverse: boolean
  readonly ops: readonly number[]
}
interface OffsetState {
  readonly x: number
  readonly done: boolean
}
const trueTime = (c: OffsetConfig): number => c.shown + (c.inverse ? 1 : -1) * sum(c.offsets)
const hhmm = (x: number): string => {
  const m = mod(x, 1440)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
const dayMsg = (x: number): Msg => msg(x < 0 ? 'day.before' : x >= 1440 ? 'day.after' : 'day.same')
export const D06: Mechanic<OffsetConfig, OffsetState> = {
  id: 'D06',
  check: obj<OffsetConfig>({ shown: int(0, 1439), offsets: list(int(-600, 600), 4), inverse: bool, ops: list(int(-240, 240), 6) }),
  initial: (c) => ({ x: c.shown, done: false }),
  actions: (c, s) => (s.done ? [] : [...c.ops.flatMap((d, i) => (Math.abs(s.x + d - c.shown) <= 720 ? [act('op', i)] : [])), GO]),
  step: (c, s, a) => (a.t === 'go' ? { ...s, done: true } : { ...s, x: s.x + at(c.ops, a.a ?? 0) }),
  outcome: (c, s) => (!s.done ? 'open' : s.x === trueTime(c) ? 'clear' : 'miss'),
  missTag: (c, s) => (s.x - c.shown === -(trueTime(c) - c.shown) ? 'ORDER_REVERSED' : 'CARRY_MISSED'),
  view: (c, s) => ({
    scenes: [
      {
        kind: 'dials',
        dials: [
          { name: msg(c.inverse ? 'offset.true' : 'offset.shown'), marks: 12, at: mod(c.shown / 60, 12), text: hhmm(c.shown) },
          { name: msg('offset.answer'), marks: 12, at: mod(s.x / 60, 12), text: hhmm(s.x) },
        ],
      },
    ],
    facts: [
      ...c.offsets.map((d, i) => msg(`offset.${i === 0 ? 'first' : 'then'}.${d > 0 ? 'fast' : 'slow'}`, { n: Math.abs(d) })),
      msg(c.inverse ? 'offset.ask.shown' : 'offset.ask.true'),
    ],
    docks: [
      {
        label: msg('dock.time'),
        tiles: c.ops.map((d, i) =>
          tile(D06.actions(c, s), act('op', i), {
            text: `${d > 0 ? '+' : '−'}${Math.abs(d) % 60 === 0 ? `${Math.abs(d) / 60}h` : `${Math.abs(d)}m`}`,
            label: msg(d > 0 ? 'offset.add' : 'offset.sub', { n: Math.abs(d) }),
          }),
        ),
      },
    ],
    go: goButton(!s.done),
    status: msg('offset.now', { t: hhmm(s.x), d: dayMsg(s.x) }),
  }),
  // Adds the error instead of removing it.
  naive: (c) => {
    let left = -(trueTime(c) - c.shown)
    const out: Action[] = []
    while (left !== 0 && out.length < 20) {
      const i = range(c.ops.length)
        .filter((k) => Math.sign(at(c.ops, k)) === Math.sign(left) && Math.abs(at(c.ops, k)) <= Math.abs(left))
        .sort((a, b) => Math.abs(at(c.ops, b)) - Math.abs(at(c.ops, a)))[0]
      if (i === undefined) break
      out.push(act('op', i))
      left -= at(c.ops, i)
    }
    return [...out, GO]
  },
  generate: (r, t, v) => {
    const offsets = range(1 + ((t + 1) >> 1)).map(() => r.pick([-1, 1]) * r.int(1, 9 + t * 2) * 15)
    const total = sum(offsets)
    if (total === 0) return null
    const near = v === 'T' || t > 2
    const c: OffsetConfig = {
      shown: near ? mod(r.pick([-1, 1]) * r.int(1, 4) * 15, 1440) : r.int(20, 76) * 15,
      offsets,
      inverse: v === 'R',
      ops: v === 'O' ? [120, -120, 45, -45, 15, -15] : [60, -60, 15, -15],
    }
    const x = trueTime(c)
    return v === 'T' && x >= 0 && x < 1440 ? null : Math.abs(x - c.shown) <= 420 ? c : null
  },
}

// ------------------------------------------------------------------ D07 parcel trail

interface ParcelConfig {
  readonly n: number
  readonly log: readonly (readonly number[])[]
  readonly missing: number
  readonly ask: readonly number[]
}
/** holder[person] = parcel. Parcel i starts with person i. */
const trade = (n: number, log: ParcelConfig['log']): number[] =>
  log.reduce<number[]>((h, [a = 0, b = 0]) => h.map((v, i) => (i === a ? at(h, b) : i === b ? at(h, a) : v)), range(n))
const parcelAnswer = (c: ParcelConfig): number[] =>
  c.missing >= 0 ? [...at(c.log, c.missing)] : c.ask.map((p) => trade(c.n, c.log).indexOf(p))
export const D07 = fillKit<ParcelConfig>(
  (c) => (c.missing >= 0 ? 2 : c.ask.length),
  (c, s) => range(c.n).filter((i) => c.missing < 0 || !s.p.includes(i)),
  (c, p) =>
    c.missing < 0
      ? eq(p, parcelAnswer(c))
      : eq(
          trade(
            c.n,
            c.log.map((x, i) => (i === c.missing ? p : x)),
          ),
          trade(c.n, c.log),
        ),
  {
    id: 'D07',
    check: obj<ParcelConfig>({ n: int(3, 5), log: list(list(int(0, 4), 2), 8), missing: int(-1, 7), ask: list(int(0, 4), 4) }),
    missTag: () => 'ORDER_REVERSED',
    solve: (c) => fillWitness(parcelAnswer(c)),
    view: (c, s) => {
      const slots = c.missing >= 0 ? 2 : c.ask.length
      const end = trade(c.n, c.log)
      const showEnd = c.missing >= 0 || s.done
      const open = !s.done && s.p.length < slots
      const next = c.ask[s.p.length]
      return {
        scenes: [
          {
            kind: 'cards',
            cards: range(c.n).map((i): Card => ({
              face: personFace(i),
              title: person(i),
              body: showEnd ? msg('parcel.both', { a: thing(i), b: thing(at(end, i)) }) : msg('parcel.start', { a: thing(i) }),
            })),
          },
        ],
        facts: c.log.map(([a = 0, b = 0], i) =>
          i === c.missing ? msg('parcel.torn', { n: i + 1 }) : msg('parcel.swap', { n: i + 1, a: person(a), b: person(b) }),
        ),
        docks: [
          {
            label:
              c.missing >= 0 ? msg('parcel.ask.pair') : next === undefined ? msg('dock.answer') : msg('parcel.ask.who', { a: thing(next) }),
            tiles: range(c.n).map((i) =>
              open && (c.missing < 0 || !s.p.includes(i))
                ? { face: personFace(i), act: act('pick', i) }
                : { face: personFace(i), used: s.p.includes(i) },
            ),
          },
        ],
        trail: { cells: s.p.map((i) => ({ face: personFace(i) })), slots },
        go: goButton(!s.done && !open),
        status: msg('ui.filled', { n: s.p.length, m: slots }),
      }
    },
    // Reads only the last line that mentions the parcel's first owner.
    naive: (c) =>
      c.missing >= 0
        ? fillWitness([0, 1])
        : fillWitness(
            c.ask.map((p) => {
              const x = c.log.find((q) => q.includes(p))
              return x ? (x[0] === p ? at(x, 1) : at(x, 0)) : p
            }),
          ),
    generate: (r, t, v) => {
      const n = 3 + ((t + 1) >> 1 > 1 ? 2 : (t + 1) >> 1)
      const log = range(3 + t + (v === 'O' ? 1 : 0)).map(() =>
        r
          .shuffle(range(n))
          .slice(0, 2)
          .sort((a, b) => a - b),
      )
      if (log.some((x, i) => i > 0 && eq(x, log[i - 1]))) return null
      return {
        n,
        log,
        missing: v === 'R' ? r.int(1, log.length - 2) : -1,
        ask: v === 'R' ? [] : r.shuffle(range(n)).slice(0, 1 + (t > 0 ? 1 : 0) + (v === 'O' ? 1 : 0)),
      }
    },
  },
)

// ------------------------------------------------------------------ D08 truth council

const COUNCIL = ['is', 'same', 'if', 'count'] as const
interface Speech {
  readonly k: (typeof COUNCIL)[number]
  readonly a: number
  readonly b: number
  readonly va: boolean
  readonly vb: boolean
  readonly n: number
}
interface CouncilConfig {
  readonly says: readonly Speech[]
  readonly known: readonly boolean[] | null
}
interface CouncilState {
  readonly honest: readonly boolean[]
  readonly done: boolean
  readonly pick: number | null
}
const speechTrue = (x: Speech, w: readonly boolean[]): boolean => {
  switch (x.k) {
    case 'is':
      return w[x.a] === x.va
    case 'same':
      return (w[x.a] === w[x.b]) === x.va
    case 'if':
      return w[x.a] !== x.va || w[x.b] === x.vb
    case 'count':
      return w.filter(Boolean).length === x.n
  }
}
const councilOk = (c: CouncilConfig, w: readonly boolean[]): boolean => c.says.every((x, i) => speechTrue(x, w) === w[i])
const worlds = (n: number): boolean[][] => range(2 ** n).map((m) => range(n).map((i) => ((m >> i) & 1) === 0))
const role = (v: boolean): Msg => msg(v ? 'role.honest' : 'role.liar')
const speechMsg = (x: Speech): Msg =>
  msg(x.k === 'if' ? 'council.when' : `council.${x.k}${x.k === 'same' && !x.va ? '.not' : ''}`, {
    a: person(x.a),
    b: person(x.b),
    ra: role(x.va),
    rb: role(x.vb),
    n: x.n,
  })
export const D08: Mechanic<CouncilConfig, CouncilState> = {
  id: 'D08',
  check: obj<CouncilConfig>({
    known: opt(list(bool, 5)),
    says: list(obj<Speech>({ k: oneOf(...COUNCIL), a: who, b: who, va: bool, vb: bool, n: int(0, 5) }), 5),
  }),
  initial: (c) => ({ honest: c.known ?? c.says.map(() => true), done: false, pick: null }),
  actions: (c, s) => (s.done ? [] : c.known ? c.says.map((_, i) => act('drop', i)) : [...c.says.map((_, i) => act('flip', i)), GO]),
  step: (_, s, a) =>
    a.t === 'flip' ? { ...s, honest: s.honest.map((v, i) => (i === a.a ? !v : v)) } : { ...s, done: true, pick: a.a ?? null },
  outcome: (c, s) => {
    if (!s.done) return 'open'
    if (c.known) {
      const x = c.says[s.pick ?? -1]
      return x && speechTrue(x, c.known) !== c.known[s.pick ?? -1] ? 'clear' : 'miss'
    }
    return councilOk(c, s.honest) ? 'clear' : 'miss'
  },
  missTag: () => 'UNSUPPORTED_INFERENCE',
  view: (c, s) => ({
    scenes: [
      {
        kind: 'cards',
        cards: c.says.map((x, i): Card => ({
          face: personFace(i),
          title: msg('council.name', { a: person(i), r: role(at(s.honest, i)) }),
          body: msg('claim.says', { x: speechMsg(x) }),
          state: s.done ? (speechTrue(x, s.honest) === s.honest[i] ? 'ok' : 'bad') : at(s.honest, i) ? 'on' : 'off',
          act: s.done ? undefined : act(c.known ? 'drop' : 'flip', i),
        })),
      },
    ],
    facts: [msg('council.rule'), msg('council.if'), msg(c.known ? 'council.find' : 'council.assign')],
    docks: c.known ? [{ label: msg('dock.lie'), tiles: c.says.map((_, i) => tile(D08.actions(c, s), act('drop', i), personFace(i))) }] : [],
    ...(c.known ? {} : { go: goButton(!s.done) }),
    status: msg('council.now', { h: s.honest.filter(Boolean).length, l: s.honest.filter((x) => !x).length }),
  }),
  // Trusts everybody.
  naive: (c) => (c.known ? [act('drop', 0)] : [GO]),
  generate: (r, t, v) => {
    const n = 3 + ((t + 1) >> 1 > 0 ? 1 : 0) + (t > 3 ? 1 : 0)
    const kinds: Speech['k'][] = t < 1 ? ['is', 'same'] : ['is', 'same', 'if', 'if', 'count']
    const says = range(n).map((i): Speech => {
      const [a, b] = r.shuffle(range(n).filter((x) => x !== i)) as [number, number]
      return { k: r.pick(kinds), a, b, va: r.chance(0.5), vb: r.chance(0.5), n: r.int(1, n - 1) }
    })
    if (v === 'R') {
      const known = at(worlds(n), r.int(1, 2 ** n - 2))
      return says.filter((x, i) => speechTrue(x, known) !== known[i]).length === 1 ? { says, known } : null
    }
    const c: CouncilConfig = { says, known: null }
    const ok = worlds(n).filter((w) => councilOk(c, w))
    return ok.length === 1 && !at(ok, 0).every(Boolean) ? c : null
  },
}

// ------------------------------------------------------------------ D09 missing evidence

interface ProofConfig {
  readonly n: number
  readonly links: readonly (readonly number[])[]
  readonly known: readonly (readonly number[])[]
  readonly claims: readonly number[]
  readonly options: readonly (readonly number[])[]
}
const models = (c: ProofConfig, extra: ProofConfig['known'] = []): boolean[][] =>
  worlds(c.n).filter(
    (w) =>
      [...c.known, ...extra].every(([a = 0, v]) => w[a] === (v === 1)) &&
      c.links.every(([a = 0, va, b = 0, vb]) => w[a] !== (va === 1) || w[b] === (vb === 1)),
  )
const verdict = (c: ProofConfig, a: number, extra: ProofConfig['known'] = []): number => {
  const m = models(c, extra)
  return m.every((w) => w[a]) ? 0 : m.every((w) => !w[a]) ? 1 : 2
}
const prop = (a: number, v: number | undefined): Msg => msg(v === 1 ? `prop.${a}` : `prop.${a}.not`)
const VERDICTS = ['proven', 'disproven', 'unknown'] as const
export const D09 = fillKit<ProofConfig>(
  (c) => (c.options.length ? 1 : c.claims.length),
  (c) => range(c.options.length || 3),
  (c, p) =>
    c.options.length
      ? models(c, [at(c.options, at(p, 0))]).length > 0 && verdict(c, at(c.claims, 0), [at(c.options, at(p, 0))]) === 0
      : p.every((v, i) => v === verdict(c, at(c.claims, i))),
  {
    id: 'D09',
    check: obj<ProofConfig>({
      n: int(3, 6),
      links: list(list(int(0, 5), 4), 6),
      known: list(list(int(0, 5), 2), 4),
      claims: list(int(0, 5), 5),
      options: list(list(int(0, 5), 2), 5),
    }),
    missTag: () => 'UNSUPPORTED_INFERENCE',
    view: (c, s) => {
      const open = !s.done && s.p.length < (c.options.length ? 1 : c.claims.length)
      const cur = c.claims[s.p.length]
      return {
        scenes: [
          {
            kind: 'cards',
            cards: c.claims.map((a, i): Card => {
              const v = c.options.length ? undefined : s.p[i]
              return {
                title: prop(a, 1),
                body: v === undefined ? msg('proof.open') : msg(`proof.${at(VERDICTS, v)}`),
                state: s.done && v !== undefined ? (v === verdict(c, a) ? 'ok' : 'bad') : open && i === s.p.length ? 'on' : undefined,
              }
            }),
          },
        ],
        facts: [
          ...c.known.map(([a = 0, v]) => msg('proof.known', { a: prop(a, v) })),
          ...c.links.map(([a = 0, va, b = 0, vb]) => msg('proof.link', { a: prop(a, va), b: prop(b, vb) })),
        ],
        docks: [
          {
            label: c.options.length ? msg('proof.which') : cur === undefined ? msg('dock.answer') : msg('proof.mark', { a: prop(cur, 1) }),
            tiles: c.options.length
              ? c.options.map(([a = 0, v], i) => ({
                  face: { text: i + 1, label: prop(a, v) },
                  ...(open ? { act: act('pick', i) } : { used: s.p.includes(i) }),
                }))
              : VERDICTS.map((x, i) => ({ face: { glyph: x, label: msg(`proof.${x}`) }, ...(open ? { act: act('pick', i) } : {}) })),
          },
        ],
        go: goButton(!s.done && !open),
        status: msg('ui.filled', { n: s.p.length, m: c.options.length ? 1 : c.claims.length }),
      }
    },
    // Reads "not mentioned" as "false" and runs implications backwards.
    naive: (c) => fillWitness(c.options.length ? [0] : c.claims.map((a) => (c.known.some((k) => k[0] === a && k[1] === 1) ? 0 : 1))),
    generate: (r, t, v) => {
      const n = 4 + (t > 1 ? 1 : 0) + (t > 3 ? 1 : 0)
      const order = r.shuffle(range(n))
      const links = range(2 + (t >> 1) + 1).map(() => {
        const [a, b] = r.shuffle(order) as [number, number]
        return [a, r.int(0, 1), b, r.int(0, 1)]
      })
      const known = [[at(order, 0), 1], ...(t > 2 ? [[at(order, 1), r.int(0, 1)]] : [])]
      const c0: ProofConfig = { n, links, known, claims: [], options: [] }
      if (!models(c0).length) return null
      const rest = range(n).filter((a) => !known.some((k) => k[0] === a))
      if (v === 'R') {
        const claim = rest.find((a) => verdict(c0, a) === 2)
        if (claim === undefined) return null
        const c = { ...c0, claims: [claim] }
        const options = r
          .shuffle(
            rest
              .filter((a) => a !== claim)
              .flatMap((a) => [
                [a, 0],
                [a, 1],
              ]),
          )
          .slice(0, 4)
        const good = options.filter((o) => models(c, [o]).length > 0 && verdict(c, claim, [o]) === 0).length
        return good === 1 && options.length > 2 ? { ...c, options } : null
      }
      const claims = rest.slice(0, 2 + ((t + 1) >> 1) + (v === 'O' ? 1 : 0))
      const vs = claims.map((a) => verdict(c0, a))
      return vs.includes(2) && vs.some((x) => x !== 2) ? { ...c0, claims } : null
    },
  },
)

// ------------------------------------------------------------------ D10 last hearing

interface HearingConfig {
  readonly n: number
  readonly clues: readonly (readonly number[])[]
  readonly most: number
  readonly full: boolean
}
const suspects = (c: HearingConfig, p: readonly number[]): number[] => range(c.n).filter((s) => p.every((i) => at(c.clues, i).includes(s)))
const hearingBest = (c: HearingConfig): readonly number[] | null => {
  const n = c.clues.length
  for (let k = 1; k <= n; k++)
    for (const m of range(2 ** n)) {
      const p = range(n).filter((i) => (m >> i) & 1)
      if (p.length === k && suspects(c, p).length === 1) return p
    }
  return null
}
export const D10 = subsetKit<HearingConfig>(
  (c) => c.clues.length,
  (c) => c.full,
  (c, p) => p.length <= c.most && suspects(c, p).length === 1,
  {
    id: 'D10',
    check: obj<HearingConfig>({ n: int(3, 6), clues: list(list(who, 6), 7), most: int(1, 7), full: bool }),
    missTag: (c, s: ChoiceState) => (chosen(s).length > c.most ? 'PROBE_REDUNDANT' : 'UNSUPPORTED_INFERENCE'),
    solve: (c) => {
      // Reveals nothing about cost beyond the toggles themselves: |start △ goal| over every valid goal set.
      const n = c.clues.length
      const ok = range(2 ** n)
        .map((m) => range(n).filter((i) => (m >> i) & 1))
        .filter((p) => p.length > 0 && p.length <= c.most && suspects(c, p).length === 1)
      return ok.map((p) => chooseWitness(c.full, n, p)).sort((a, b) => a.length - b.length)[0] ?? []
    },
    view: (c, s) => {
      const p = chosen(s)
      return {
        scenes: [
          {
            kind: 'cards',
            cards: c.clues.map((x, i): Card => ({
              face: { glyph: `evidence${i}`, label: msg(`evidence.${i}`) },
              title: msg(`evidence.${i}`),
              body: msg('hearing.points', { xs: x.map(person) }),
              state: at(s.on, i) ? 'on' : 'off',
              act: s.done ? undefined : act('put', i),
            })),
          },
        ],
        facts: [msg('hearing.rule'), msg('hearing.most', { n: c.most }), msg('hearing.also')],
        docks: [],
        go: goButton(!s.done && p.length > 0, 'ui.present'),
        status: s.done ? msg('hearing.left', { xs: suspects(c, p).map(person) }) : msg('hearing.now', { n: p.length, m: c.most }),
      }
    },
    // Starts with the most striking clue and keeps adding.
    naive: (c) => {
      const o = range(c.clues.length)
        .sort((a, b) => at(c.clues, a).length - at(c.clues, b).length || a - b)
        .slice(0, c.most)
      return chooseWitness(c.full, c.clues.length, o)
    },
    generate: (r: Rng, t, v) => {
      const n = 4 + ((t + 1) >> 1 > 1 ? 2 : (t + 1) >> 1)
      const guilty = r.int(0, n - 1)
      const clues = range(5 + (t > 2 ? 1 : 0)).map(() =>
        uniq([guilty, ...r.shuffle(range(n)).slice(0, r.int(1, n - 2))]).sort((a, b) => a - b),
      )
      const c: HearingConfig = { n, clues, most: 9, full: v === 'R' }
      const best = hearingBest(c)
      return best && best.length >= 2 ? { ...c, most: Math.min(7, best.length + (v === 'D' ? 1 : 0)) } : null
    },
  },
)
