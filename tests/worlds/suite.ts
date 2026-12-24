import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  cost,
  engine,
  goalOf,
  judge,
  play,
  rng,
  start,
  stars,
  trace,
  VARIANTS,
  type Action,
  type Puzzle,
  type Tier,
  type View,
} from '@bhed/engine'
import { loadWorld, metaOf, stagesOf, type WorldId } from '@bhed/content'
import { translator } from '@bhed/i18n'
import { runs, shortcutMiss, solvePhase, wander } from '@bhed/solver'

interface Proof {
  cost: number
  method: string
  witness: Action[]
  miss: Action[]
  luck: number
}
const deepFreeze = <T>(x: T): T => {
  if (typeof x === 'object' && x !== null) {
    Object.values(x).forEach(deepFreeze)
    Object.freeze(x)
  }
  return x
}
const missing = new Set<string>()
const say = [translator('en', (k) => missing.add(k)), translator('hi-Latn', (k) => missing.add(k))]
/** Renders every message in a view, in both languages, and returns any unresolved text. */
function speak(x: unknown): string[] {
  const bad: string[] = []
  const walk = (v: unknown): void => {
    if (typeof v !== 'object' || v === null) return
    if ('k' in v && typeof v.k === 'string')
      for (const s of say) {
        const t = s(v as { k: string })
        if (/\{\w+|undefined|NaN/.test(t)) bad.push(`${v.k}: ${t}`)
      }
    Object.values(v).forEach(walk)
  }
  walk(x)
  bad.push(...missing)
  missing.clear()
  return bad
}
/** Every action a view offers must be legal, so the screen can never propose an impossible move. */
function offered(v: View): Action[] {
  const out: Action[] = []
  const walk = (x: unknown): void => {
    if (typeof x !== 'object' || x === null) return
    for (const [k, y] of Object.entries(x)) {
      if (k === 'act' && y) out.push(y as Action)
      else if (k === 'acts') out.push(...(y as (Action | undefined)[]).filter((a) => a !== undefined))
      else walk(y)
    }
  }
  walk({ ...v, go: undefined })
  return out
}

export function worldSuite(w: WorldId): void {
  describe(`world ${w}`, async () => {
    const levels = await loadWorld(w)
    const proofs = JSON.parse(readFileSync(new URL(`../../packages/content/private/${w}.json`, import.meta.url), 'utf8')) as Record<
      string,
      Proof[]
    >

    it('has 50 levels in order with the planned stages', () => {
      expect(levels.map((l) => l.id)).toEqual(Array.from({ length: 50 }, (_, i) => `${w}${String(i + 1).padStart(2, '0')}`))
      for (const l of levels)
        expect(
          l.phases.map((p) => p.m),
          l.id,
        ).toEqual(stagesOf(metaOf(l.id) ?? expect.fail()).map((s) => s.m))
    })

    it('every board: independent optimum, valid witness, recorded miss, honest hint and trap', () => {
      for (const l of levels)
        l.phases.forEach((p, i) => {
          const at = `${l.id}/${i}`
          const proof = proofs[l.id]?.[i] ?? expect.fail(at)
          const again = solvePhase(p.m, p.c) ?? expect.fail(at)
          expect(again.cost, at).toBe(proof.cost)
          expect(runs(p, proof.witness), at).toBe('clear')
          expect(runs(p, proof.miss), at).toBe('miss')
          if (p.limit !== undefined) expect(p.limit, at).toBeGreaterThanOrEqual(proof.cost)
          if (p.hint?.do) expect(proof.witness, at).toContainEqual(p.hint.do)
          if (p.hint?.not) expect(proof.witness, at).not.toContainEqual(p.hint.not)
          if (stagesOf(metaOf(l.id) ?? expect.fail())[i]?.v === 'T' && l.id !== `${w}01`)
            expect(shortcutMiss(p), `${at} trap`).not.toBeNull()
        })
    })

    it('clears end to end within par, restores every checkpoint, and replays identically', () => {
      for (const l of levels) {
        const all = l.phases.flatMap((_, i) => proofs[l.id]?.[i]?.witness ?? [])
        const v = judge(l, all)
        expect(v.outcome, l.id).toBe('clear')
        expect(v.moves, l.id).toBeLessThanOrEqual(l.par)
        expect(stars(l, v, 0)).toBe(3)
        expect(stars(l, v, 2)).toBe(2)
        l.phases.forEach((_, i) =>
          expect(
            judge(
              l,
              l.phases.slice(i).flatMap((__, k) => proofs[l.id]?.[i + k]?.witness ?? []),
              i,
            ).outcome,
            `${l.id} from ${i}`,
          ).toBe('clear'),
        )
        expect(trace(l, all).map((s) => s.board.key)).toEqual(trace(l, all).map((s) => s.board.key))
        expect(() => judge(l, [...all, all[0] ?? { t: 'go' }])).toThrow('ILLEGAL_ACTION')
      }
    })

    it('never mutates input, offers only legal moves, and speaks both languages in every state', () => {
      for (const l of levels) {
        const puzzle = deepFreeze<Puzzle>(structuredClone(l))
        puzzle.phases.forEach((p, i) => {
          expect(speak(goalOf(p.m, p.c)), l.id).toEqual([])
          for (const actions of [proofs[l.id]?.[i]?.witness ?? [], wander(p, `${l.id}/w`).actions]) {
            let s = start(puzzle, i)
            for (const a of [...actions, null]) {
              for (const held of [undefined, 0, 1, 5]) {
                const v = s.board.view(held)
                expect(speak(v), `${l.id}/${i}`).toEqual([])
                if (s.outcome === 'open')
                  for (const o of offered(v)) expect(s.board.legal, `${l.id}/${i} ${JSON.stringify(o)}`).toContainEqual(o)
                if (v.go?.ready) expect(s.board.legal, l.id).toContainEqual(v.go.act)
              }
              if (!a || s.outcome !== 'open' || s.phase !== i) break
              s = play(puzzle, s, a)
            }
          }
        })
      }
    })

    it('rejects malformed configs and actions without changing state', () => {
      for (const l of levels.filter((_, i) => i % 5 === 0)) {
        const p = l.phases[0] ?? expect.fail()
        for (const raw of [null, [], {}, { ...(p.c as object), extra: 1 }, 'x', 7]) expect(() => engine(p.m).validate(raw), l.id).toThrow()
        const b = engine(p.m).open(p.c)
        const key = b.key
        for (const a of [{ t: 'nope' }, { t: 'pick', a: 99 }, { t: '', a: -1 }, { t: 'pick', a: 0.5 }])
          expect(() => b.step(a), l.id).toThrow('ILLEGAL_ACTION')
        expect(b.key).toBe(key)
      }
    })

    it('generators are deterministic, valid and speakable at every tier', () => {
      const ids = [...new Set(levels.flatMap((l) => l.phases.map((p) => p.m)))]
      for (const m of ids)
        for (const v of VARIANTS)
          for (const t of [0, 1, 2, 3, 4] as Tier[])
            for (let i = 0; i < 4; i++) {
              const a = engine(m).generate(rng(`t${i}`), t, v)
              expect(engine(m).generate(rng(`t${i}`), t, v)).toEqual(a)
              if (a === null) continue
              const c = engine(m).validate(JSON.parse(JSON.stringify(a)))
              const w2 = wander({ m, c }, `${i}`)
              let b = engine(m).open(c)
              for (const x of w2.actions) {
                expect(speak(b.view())).toEqual([])
                b = b.step(x)
                expect(cost(x)).toBeLessThanOrEqual(1)
              }
              expect(speak(b.view()), `${m}${v}${t}`).toEqual([])
            }
    })
  })
}
