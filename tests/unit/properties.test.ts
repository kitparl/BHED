import * as fc from 'fast-check'
import { expect, it } from 'vitest'
import { ENGINES, engine, rng, settle, FRESH, stars, trace, VARIANTS, type Action, type Phase, type Puzzle, type Tier } from '@bhed/engine'

/** Any mechanic, any tier, any walk. A failure is shrunk to the shortest list of moves that still breaks. */
const board = fc
  .record({
    e: fc.constantFrom(...ENGINES),
    tier: fc.integer({ min: 0, max: 4 }),
    v: fc.constantFrom(...VARIANTS),
    seed: fc.integer({ min: 0, max: 5000 }),
  })
  .map(({ e, tier, v, seed }): Phase | null => {
    for (let i = 0; i < 6; i++) {
      const c = engine(e.id).generate(rng(`p${seed}/${i}`), tier as Tier, v)
      if (c !== null) return { m: e.id, c }
    }
    return null
  })
  .filter((p) => p !== null)
const picks = fc.array(fc.nat(1000), { maxLength: 12 })
/** Turns free numbers into a legal game that has not ended before its last move. */
function walk(p: Puzzle, xs: readonly number[]): Action[] {
  const out: Action[] = []
  for (const x of xs) {
    const s = trace(p, out).at(-1)
    if (s?.outcome !== 'open' || !s.board.legal.length) break
    out.push(s.board.legal[x % s.board.legal.length] as Action)
  }
  return out
}
const whole = (p: Phase): Puzzle => ({ id: 'X', version: 1, phases: [p], par: 5 })

it('the same moves always lead to the same position, and undo is exactly a shorter list', async () => {
  await fc.assert(
    fc.property(board, picks, (p, xs) => {
      const puzzle = whole(p)
      const before = JSON.stringify(puzzle)
      const moves = walk(puzzle, xs)
      const keys = trace(puzzle, moves).map((s) => s.board.key)
      expect(trace(puzzle, moves).map((s) => s.board.key)).toEqual(keys)
      if (moves.length) expect(trace(puzzle, moves.slice(0, -1)).at(-1)?.board.key).toBe(keys.at(-2))
      expect(JSON.stringify(puzzle)).toBe(before)
    }),
    { numRuns: 400 },
  )
})
it('any action that is not offered is refused without changing the board', async () => {
  await fc.assert(
    fc.property(board, picks, fc.record({ t: fc.string({ maxLength: 6 }), a: fc.integer(), b: fc.integer() }), (p, xs, junk) => {
      const s = trace(whole(p), walk(whole(p), xs)).at(-1) ?? expect.fail()
      fc.pre(!s.board.legal.some((x) => x.t === junk.t && x.a === junk.a && x.b === junk.b))
      const { key } = s.board
      expect(() => s.board.step(junk)).toThrow('ILLEGAL_ACTION')
      expect(s.board.key).toBe(key)
    }),
    { numRuns: 300 },
  )
})
it('hints and extra moves never raise a score', async () => {
  await fc.assert(
    fc.property(board, picks, fc.nat(3), (p, xs, hints) => {
      const puzzle = whole(p)
      const moves = walk(puzzle, xs)
      fc.pre((trace(puzzle, moves).at(-1)?.outcome ?? 'open') !== 'open')
      const free = settle(puzzle, FRESH, 0, moves, 0)
      const aided = settle(puzzle, FRESH, 0, moves, hints)
      expect(aided.stars).toBeLessThanOrEqual(free.stars)
      expect(free.stars > 0).toBe(free.verdict.outcome === 'clear')
      expect(stars({ ...puzzle, par: 99 }, free.verdict, 0)).toBeGreaterThanOrEqual(free.stars)
    }),
    { numRuns: 300 },
  )
})
