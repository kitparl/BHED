import type { Action, Mechanic, Outcome, Rng, Tier, Variant, View, MissTag } from './core.ts'
import { ConfigError, IllegalAction, same } from './core.ts'
import * as ghost from './worlds/ghost.ts'
import * as number from './worlds/number.ts'
import * as mutation from './worlds/mutation.ts'
import * as detective from './worlds/detective.ts'
import * as butterfly from './worlds/butterfly.ts'
import * as mirror from './worlds/mirror.ts'
import * as unknown from './worlds/unknown.ts'

/**
 * A mechanic with its config and state types sealed inside. Callers hold opaque handles, so
 * untrusted JSON can only become a puzzle by passing the mechanic's own `check`.
 */
export interface Board {
  readonly outcome: Outcome
  readonly legal: readonly Action[]
  readonly key: string
  readonly tag: MissTag | undefined
  view(held?: number): View
  step(a: Action): Board
}
export interface Engine {
  readonly id: string
  validate(raw: unknown): unknown
  open(raw: unknown): Board
  generate(r: Rng, tier: Tier, v: Variant): unknown
  naive(raw: unknown): readonly Action[] | null
  solve(raw: unknown): readonly Action[] | null
}
function seal<C, S>(m: Mechanic<C, S>): Engine {
  const board = (c: C, s: S): Board => {
    const outcome = m.outcome(c, s)
    const legal = outcome === 'open' ? m.actions(c, s) : []
    return {
      outcome,
      legal,
      key: JSON.stringify(s),
      tag: outcome === 'miss' ? m.missTag?.(c, s) : undefined,
      view: (held) => m.view(c, s, held),
      step: (a) => {
        const found = legal.find((x) => same(x, a))
        if (!found) throw new IllegalAction()
        return board(c, m.step(c, s, found))
      },
    }
  }
  return {
    id: m.id,
    validate: (raw) => m.check(raw),
    open: (raw) => {
      const c = m.check(raw)
      return board(c, m.initial(c))
    },
    generate: (r, t, v) => m.generate(r, t, v),
    naive: (raw) => m.naive?.(m.check(raw)) ?? null,
    solve: (raw) => m.solve?.(m.check(raw)) ?? null,
  }
}
const g = ghost,
  n = number,
  p = mutation,
  d = detective,
  t = butterfly,
  m = mirror,
  u = unknown
export const ENGINES: readonly Engine[] = [
  seal(g.G01),
  seal(g.G02),
  seal(g.G03),
  seal(g.G04),
  seal(g.G05),
  seal(g.G06),
  seal(g.G07),
  seal(g.G08),
  seal(g.G09),
  seal(g.G10),
  seal(n.N01),
  seal(n.N02),
  seal(n.N03),
  seal(n.N04),
  seal(n.N05),
  seal(n.N06),
  seal(n.N07),
  seal(n.N08),
  seal(n.N09),
  seal(n.N10),
  seal(p.P01),
  seal(p.P02),
  seal(p.P03),
  seal(p.P04),
  seal(p.P05),
  seal(p.P06),
  seal(p.P07),
  seal(p.P08),
  seal(p.P09),
  seal(p.P10),
  seal(d.D01),
  seal(d.D02),
  seal(d.D03),
  seal(d.D04),
  seal(d.D05),
  seal(d.D06),
  seal(d.D07),
  seal(d.D08),
  seal(d.D09),
  seal(d.D10),
  seal(t.T01),
  seal(t.T02),
  seal(t.T03),
  seal(t.T04),
  seal(t.T05),
  seal(t.T06),
  seal(t.T07),
  seal(t.T08),
  seal(t.T09),
  seal(t.T10),
  seal(m.M01),
  seal(m.M02),
  seal(m.M03),
  seal(m.M04),
  seal(m.M05),
  seal(m.M06),
  seal(m.M07),
  seal(m.M08),
  seal(m.M09),
  seal(m.M10),
  seal(u.U01),
  seal(u.U02),
  seal(u.U03),
  seal(u.U04),
  seal(u.U05),
  seal(u.U06),
  seal(u.U07),
  seal(u.U08),
  seal(u.U09),
  seal(u.U10),
]
const byId = new Map(ENGINES.map((e) => [e.id, e]))
export function engine(id: string): Engine {
  const e = byId.get(id)
  if (!e) throw new ConfigError(`mechanic ${id}`)
  return e
}
