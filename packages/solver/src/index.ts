/** Server and build-time only. Import boundaries keep this package out of the web bundle. */
import { cost, engine, hash32, judge, rng, type Action, type Board, type Phase, type Puzzle, type Tier, type Variant } from '@bhed/engine'

export interface Solution {
  readonly witness: readonly Action[]
  readonly cost: number
  /** 'search' means every cheaper state was exhausted. 'construct' means a mechanic-specific lower bound applies. */
  readonly method: 'search' | 'construct'
}
export const NODE_CAP = 60_000

/** 0–1 breadth-first search over canonical states, so the first clear found is a cheapest one. */
export function search(root: Board, cap = NODE_CAP, budget = Infinity): Solution | null | 'capped' {
  interface Node {
    b: Board
    via: Action | null
    from: Node | null
    d: number
  }
  let layer: Node[] = [{ b: root, via: null, from: null, d: 0 }]
  const best = new Map<string, number>([[root.key, 0]])
  let seen = 0
  for (let d = 0; layer.length && d <= budget; d++) {
    const next: Node[] = []
    for (let i = 0; i < layer.length; i++) {
      const n = layer[i] as Node
      if ((best.get(n.b.key) ?? d) < n.d) continue
      if (++seen > cap) return 'capped'
      if (n.b.outcome === 'clear') {
        const witness: Action[] = []
        for (let x: Node | null = n; x?.via; x = x.from) witness.unshift(x.via)
        return { witness, cost: d, method: 'search' }
      }
      for (const a of n.b.legal) {
        const b = n.b.step(a)
        if (b.outcome === 'miss') continue
        const e = d + cost(a)
        const old = best.get(b.key)
        if (old !== undefined && old <= e) continue
        best.set(b.key, e)
        ;(e === d ? layer : next).push({ b, via: a, from: n, d: e })
      }
    }
    layer = next
  }
  return null
}

export function solvePhase(m: string, c: unknown, cap = NODE_CAP): Solution | null {
  const built = engine(m).solve(c)
  if (built) {
    const v = judge({ id: '', version: 1, phases: [{ m, c }], par: 0 }, built)
    return v.outcome === 'clear' ? { witness: built, cost: v.moves, method: 'construct' } : null
  }
  const s = search(engine(m).open(c), cap)
  return s === 'capped' ? null : s
}

const single = (p: Phase): Puzzle => ({ id: '', version: 1, phases: [p], par: 0 })
export const runs = (p: Phase, actions: readonly Action[]): 'clear' | 'miss' | 'open' | 'illegal' => {
  try {
    return judge(single(p), actions).outcome
  } catch {
    return 'illegal'
  }
}
/** Longest legal prefix of the natural shortcut that ends in a miss, if there is one. */
export function shortcutMiss(p: Phase): readonly Action[] | null {
  const naive = engine(p.m).naive(p.c)
  if (!naive) return null
  for (let n = 1; n <= naive.length; n++) {
    const r = runs(p, naive.slice(0, n))
    if (r === 'miss') return naive.slice(0, n)
    if (r !== 'open') return null
  }
  return null
}
/** Plays legal moves at random. Deterministic for a seed. */
export function wander(p: Phase, seed: string, cap = 40): { actions: Action[]; outcome: string } {
  const r = rng(seed)
  const actions: Action[] = []
  let b = engine(p.m).open(p.c)
  let spent = 0
  for (let i = 0; i < cap && b.outcome === 'open'; i++) {
    const legal = b.legal
    if (!legal.length) break
    // Commits early often enough to hit both outcomes.
    const go = legal.find((a) => a.t === 'go' || a.t === 'hide')
    const a = go && r.chance(0.25) ? go : r.pick(legal)
    if (p.limit !== undefined && spent + cost(a) > p.limit) {
      actions.push(a)
      return { actions, outcome: 'miss' }
    }
    actions.push(a)
    spent += cost(a)
    b = b.step(a)
    if (p.limit !== undefined && spent === p.limit && b.outcome === 'open' && !b.legal.some((x) => cost(x) === 0))
      return { actions, outcome: 'miss' }
  }
  return { actions, outcome: b.outcome }
}

export interface Verified {
  readonly phase: Phase
  readonly solution: Solution
  readonly miss: readonly Action[]
  readonly luck: number
  readonly score: number
  readonly fingerprint: string
}
/** Extra moves allowed over the proven optimum, by position in the arc. */
const SLACK: Record<Variant, number> = { D: 3, R: 2, T: 0, O: 0 }
/** Mechanics that end the moment the target is reached need a cap, or they could never be missed. */
const ENDLESS = new Set(['N02', 'N03', 'N09', 'P05', 'P10'])

export const canonical = (x: unknown): string => {
  if (Array.isArray(x)) return `[${x.map(canonical).join()}]`
  if (typeof x === 'object' && x !== null)
    return `{${Object.entries(x)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${k}:${canonical(v)}`)
      .join()}}`
  return x === undefined ? 'null' : JSON.stringify(x)
}
export const fingerprint = (p: Phase): string => `${p.m}-${hash32(canonical(p.c)).toString(36)}`

/** Accepts a config only if it is solvable, missable, not mostly luck, and honest about being a trap. */
export function verify(
  m: string,
  c: unknown,
  v: Variant,
  seed: string,
  opts: { cap?: number | undefined; luck?: number } = {},
): Verified | null {
  const solution = solvePhase(m, c, opts.cap)
  if (!solution || solution.cost < 1) return null
  const capped = ENDLESS.has(m) || v === 'O'
  const base: Phase = { m, c, ...(capped ? { limit: solution.cost + (m === 'N09' ? 0 : SLACK[v]) } : {}) }
  if (runs(base, solution.witness) !== 'clear') return null
  const trap = shortcutMiss(base)
  if (v === 'T' && !trap) return null
  let clears = 0
  let miss = trap
  const n = 40
  for (let i = 0; i < n; i++) {
    const w = wander(base, `${seed}/${i}`)
    if (w.outcome === 'clear') clears++
    else if (w.outcome === 'miss') miss ??= w.actions
  }
  const luck = clears / n
  if (!miss || luck > (opts.luck ?? 0.5)) return null
  const paid = solution.witness.filter((a) => cost(a) > 0)
  const first = paid[0]
  const wrong = miss.find((a) => cost(a) > 0 && !paid.some((x) => canonical(x) === canonical(a)))
  const hint = paid.length > 1 && first ? { do: first } : wrong ? { not: wrong } : undefined
  const phase: Phase = { ...base, ...(hint ? { hint } : {}) }
  return { phase, solution, miss, luck, score: solution.cost + 6 * (1 - luck) + (trap ? 1 : 0), fingerprint: fingerprint(phase) }
}

/** Bounded by attempts and by wall time supplied by the caller. Returns null instead of stalling. */
export function candidate(
  m: string,
  tier: Tier,
  v: Variant,
  seed: string,
  opts: { tries?: number; cap?: number; expired?: () => boolean; avoid?: ReadonlySet<string> } = {},
): Verified | null {
  const e = engine(m)
  for (let i = 0; i < (opts.tries ?? 60); i++) {
    if (opts.expired?.()) return null
    const c = e.generate(rng(`${seed}#${i}`), tier, v)
    if (c === null) continue
    const x = verify(m, e.validate(JSON.parse(JSON.stringify(c))), v, `${seed}#${i}`, { cap: opts.cap })
    if (x && !opts.avoid?.has(x.fingerprint)) return x
  }
  return null
}
