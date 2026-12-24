import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect, tiles, replay } from './ghost.mjs'
test('all 30 ordered plays, both solutions and exact collision', () => {
  const wins = []
  for (const a of tiles) for (const b of tiles) {
    if (a === b) continue
    const { outcome, gates } = inspect([a, b])
    assert.deepEqual(gates, [5, Math.max(2, a, b), Math.max(a, b)])
    if (outcome === 'clear') wins.push([a,b])
  }
  assert.deepEqual(wins, [[0,1],[1,0]])
  assert.deepEqual(inspect([4,3]).gates,[5,4,4])
})
test('step-by-step replay is deterministic and isolated', () => {
  const moves = Object.freeze([1,0])
  const states = replay(moves)
  assert.deepEqual(states.map(s => s.gates),[[5,5,5],[5,5,2],[5,2,1]])
  assert.deepEqual(states[2].windows, [[2,3,5,2,1,0], [2,1,0], [1,0]])
  assert.equal(states[1].outcome,'draft')
  states[0].trail[0] = 99
  assert.equal(inspect().trail[0],2)
})
test('reject duplicate and malformed actions', () => {
  for (const pair of [null,{},[0,0],[-1,2],[6,1],[1.2,2],['1',2],[1,2,3],Array(1)]) {
    assert.throws(() => inspect(pair), RangeError)
  }
})
