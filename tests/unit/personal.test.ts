import { expect, it } from 'vitest'
import { clearGrants, XP, type LevelMeta } from '@bhed/content'
import {
  adaptTier,
  DAY,
  indiaDay,
  indiaSunday,
  isIndiaSunday,
  isMissTag,
  mechanicsOf,
  ENGINES,
  nextIndiaMidnight,
  priority,
  recent,
  recommend,
  skillOf,
  SKILLS,
  type Round,
  type Skill,
} from '@bhed/engine'

const NOW = Date.UTC(2026, 6, 15, 12)
let n = 0
const round = (skill: Skill, outcome: Round['outcome'], hints = 0, ago = 1): Round => ({
  skill,
  mechanic: mechanicsOf(skill)[0] ?? '',
  outcome,
  hints,
  at: NOW - ago * DAY,
  id: `r${n++}`,
})

it('every mechanic trains exactly one skill', () => {
  const all = SKILLS.flatMap(mechanicsOf)
  expect(new Set(all).size).toBe(all.length)
  expect([...all].sort()).toEqual(ENGINES.map((e) => e.id).sort())
  for (const s of SKILLS) for (const m of mechanicsOf(s)) expect(skillOf(m)).toBe(s)
  expect(skillOf('nothing')).toBe('deduction')
  expect(isMissTag('zzz', [])).toBe(false)
})
it('priority starts neutral, rises with misses and falls with clean clears', () => {
  expect(priority([])).toBe(0.5)
  expect(priority([round('order', 'miss')])).toBeCloseTo(2 / 3)
  expect(priority([round('order', 'clear')])).toBeCloseTo(1 / 3)
  expect(priority([round('order', 'clear', 1)])).toBeCloseTo(1.45 / 3)
  const fresh = [round('order', 'miss'), round('order', 'clear')]
  expect(priority(fresh)).toBeGreaterThan(priority([...fresh].reverse()))
})
it('only the last twenty rounds of the last thirty days count', () => {
  const many = Array.from({ length: 25 }, () => round('space', 'miss'))
  expect(recent(many, 'space', NOW)).toHaveLength(20)
  expect(recent([round('space', 'miss', 0, 31)], 'space', NOW)).toEqual([])
  expect(recent(many, 'order', NOW)).toEqual([])
})
it('a recommendation names the round it came from, or says there is none', () => {
  expect(recommend([], NOW, 0, SKILLS)).toEqual({ reason: 'neutral', skill: 'windows', count: 0, priority: 0, because: null })
  expect(recommend([], NOW, 0, [])).toMatchObject({ reason: 'neutral', skill: 'windows' })
  const miss = round('planning', 'miss')
  const hinted = round('space', 'clear', 2)
  expect(recommend([hinted, miss, round('planning', 'miss', 0, 2)], NOW, 0, SKILLS)).toMatchObject({
    reason: 'miss',
    skill: 'planning',
    count: 2,
    because: miss,
  })
  expect(recommend([hinted], NOW, 1, SKILLS)).toMatchObject({ reason: 'hint', skill: 'space', count: 1, because: hinted })
  expect(recommend([miss], NOW, 3, SKILLS)).toMatchObject({ reason: 'explore', skill: 'windows', because: null })
  expect(recommend([miss], NOW, 0, ['order'])).toMatchObject({ reason: 'neutral', skill: 'order' })
  expect(recommend([round('cause', 'clear')], NOW, 0, SKILLS).reason).toBe('neutral')
})
it('equal priorities go to the newer round, then to the fixed skill order', () => {
  const older = round('order', 'miss', 0, 5)
  const newer = round('memory', 'miss', 0, 1)
  expect(recommend([newer, older], NOW, 0, SKILLS).skill).toBe('memory')
  expect(recommend([round('memory', 'miss'), round('order', 'miss')], NOW, 0, SKILLS).skill).toBe('order')
})
it('difficulty moves one tier at a time and stays inside its limits', () => {
  const clean = [1, 2, 3].map(() => round('order', 'clear'))
  const rough = [1, 2].map(() => round('order', 'miss'))
  expect(adaptTier(clean, 2, 4)).toBe(3)
  expect(adaptTier(clean, 4, 4)).toBe(4)
  expect(adaptTier(rough, 2, 4)).toBe(1)
  expect(adaptTier(rough, 0, 4)).toBe(0)
  expect(adaptTier(clean.slice(0, 2), 2, 4)).toBe(2)
  expect(adaptTier([round('order', 'clear', 1), ...clean], 2, 4)).toBe(2)
})
it('the Indian day turns at 18:30 UTC', () => {
  const turn = Date.UTC(2026, 6, 18, 18, 30)
  expect(indiaDay(turn - 1)).toBe('2026-07-18')
  expect(indiaDay(turn)).toBe('2026-07-19')
  expect(nextIndiaMidnight(turn - 1)).toBe(turn)
  expect(nextIndiaMidnight(turn)).toBe(turn + DAY)
  expect(isIndiaSunday(turn)).toBe(true)
  expect(isIndiaSunday(turn - 1)).toBe(false)
  expect(indiaSunday(turn - 1)).toBe('2026-07-12')
  expect(indiaSunday(turn)).toBe('2026-07-19')
})
it('a first clear pays once, with extra for no hints and for the first attempt', () => {
  const meta = (encounter: LevelMeta['encounter']): LevelMeta => ({ id: 'G05', encounter }) as LevelMeta
  const paid = (...a: Parameters<typeof clearGrants>): number => clearGrants(...a).reduce((s, g) => s + g.amount, 0)
  expect(clearGrants(meta('boss'), false, 0, 0)).toEqual([])
  expect(paid(meta('normal' as LevelMeta['encounter']), true, 0, 0)).toBe(XP.clear + XP.unaided + XP.firstTry)
  expect(paid(meta('boss'), true, 0, 2)).toBe(XP.boss + XP.unaided)
  expect(paid(meta('final'), true, 1, 0)).toBe(XP.boss)
})
