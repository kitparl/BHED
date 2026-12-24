import { expect, it } from 'vitest'
import { start, trace, type Action, type View } from '@bhed/engine'
import { loadAll } from '@bhed/content/all'
import { wander } from '@bhed/solver'
import { isDrawn } from '@bhed/ui'

interface Found {
  acts: Action[]
  holds: number[]
  glyphs: string[]
}
function collect(v: View): Found {
  const f: Found = { acts: [], holds: [], glyphs: [] }
  const walk = (x: unknown): void => {
    if (typeof x !== 'object' || x === null) return
    for (const [k, y] of Object.entries(x)) {
      if (k === 'act' && y) f.acts.push(y as Action)
      else if (k === 'acts') f.acts.push(...(y as (Action | undefined)[]).filter((a) => a !== undefined))
      else if ((k === 'hold' || k === 'turn') && typeof y === 'number') f.holds.push(y)
      else if (k === 'glyph' && typeof y === 'string') f.glyphs.push(y)
      else walk(y)
    }
  }
  walk(v)
  return f
}
const levels = await loadAll()

it('every legal move of every board can be made with the controls on screen', () => {
  for (const l of levels.values())
    l.phases.forEach((p, i) => {
      for (const s of [start(l, i), ...trace({ ...l, phases: [p] }, wander(p, `${l.id}/v`).actions)]) {
        if (s.outcome !== 'open') continue
        const seen = new Set<string>()
        const held = new Set<number>()
        const queue: (number | undefined)[] = [undefined]
        while (queue.length) {
          const f = collect(s.board.view(queue.shift()))
          for (const a of f.acts) seen.add(JSON.stringify(a))
          for (const h of f.holds)
            if (!held.has(h)) {
              held.add(h)
              queue.push(h)
            }
        }
        expect(
          s.board.legal.filter((a) => !seen.has(JSON.stringify(a))),
          `${l.id}/${i}`,
        ).toEqual([])
      }
    })
})
it('never asks for a picture that was not drawn', () => {
  const missing = new Set<string>()
  for (const l of levels.values())
    l.phases.forEach((p) => {
      for (const s of trace({ ...l, phases: [p] }, wander(p, `${l.id}/g`).actions))
        for (const g of collect(s.board.view()).glyphs) if (!isDrawn(g)) missing.add(`${p.m}:${g}`)
    })
  expect([...missing]).toEqual([])
})
