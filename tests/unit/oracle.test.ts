import { expect, it } from 'vitest'
import { inspect } from '../../reference/ghost.mjs'
import { judge, trace, type Action, type Puzzle } from '@bhed/engine'
import { loadWorld, type WorldId } from '@bhed/content'

const first = async (w: WorldId): Promise<Puzzle> => (await loadWorld(w))[0] ?? expect.fail()
const pick = (...xs: number[]): Action[] => xs.map((a) => ({ t: 'pick', a }))
const go: Action = { t: 'go' }

it('G01 agrees with the independent reference on all 30 ordered plays', async () => {
  const p = await first('G')
  for (let a = 0; a < 6; a++)
    for (let b = 0; b < 6; b++)
      if (a !== b) {
        const ref = inspect([a, b]) as { outcome: string; gates: number[] }
        const t = trace(p, [...pick(a, b), go])
        expect(t[3]?.outcome).toBe(ref.outcome)
        const scene = t[2]?.board.view().scenes[0]
        expect(scene?.kind === 'gates' && scene.spirits.map((s) => s.gate)).toEqual(ref.gates)
      }
  expect(() => judge(p, pick(1, 1))).toThrow()
  expect(judge(p, [...pick(4, 3), go]).tag).toBe('WINDOW_EXPIRED')
})
it('N01 accepts both documented answers and rejects the forgotten 2', async () => {
  const p = await first('N')
  const put = (...xs: number[]): Action[] => [...xs.map((a) => ({ t: 'put', a })), go]
  expect(judge(p, put(0, 3)).outcome).toBe('clear') // 1 + 6
  expect(judge(p, put(1, 2)).outcome).toBe('clear') // 3 + 4
  expect(judge(p, put(1, 3)).outcome).toBe('miss') // 3 + 6
})
it('P01 needs three clockwise turns, one reaches east', async () => {
  const p = await first('P')
  const t = (n: number): Action[] => [...Array.from({ length: n }, () => ({ t: 'op', a: 0 })), go]
  expect(judge(p, t(3)).outcome).toBe('clear')
  expect(judge(p, t(1)).outcome).toBe('miss')
})
it('D01 has only B as a consistent holder', async () => {
  const p = await first('D')
  expect([0, 1, 2].map((a) => judge(p, [{ t: 'accuse', a }]).outcome)).toEqual(['miss', 'clear', 'miss'])
})
it('T01 sends both units to the second pond', async () => {
  const p = await first('T')
  expect(judge(p, [{ t: 'send', a: 1 }]).outcome).toBe('clear')
  expect(judge(p, [{ t: 'send', a: 2 }]).outcome).toBe('miss')
})
it('M01 needs the exact path, not just its end', async () => {
  const p = await first('M')
  expect(judge(p, [{ t: 'hide' }, ...pick(0, 1, 2, 3), go]).outcome).toBe('clear')
  expect(judge(p, [{ t: 'hide' }, ...pick(1, 0, 3, 2), go]).outcome).toBe('miss')
})
it('U01 isolates even with probe 2, and a lucky guess is not enough', async () => {
  const p = await first('U')
  expect(
    judge(p, [
      { t: 'probe', a: 2 },
      { t: 'say', a: 0 },
    ]).outcome,
  ).toBe('clear')
  expect(judge(p, [{ t: 'say', a: 0 }])).toMatchObject({ outcome: 'miss', tag: 'UNSUPPORTED_INFERENCE' })
})
