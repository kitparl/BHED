import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GOAL_KEYS, ENGINES, MISS_TAGS, SKILLS } from '@bhed/engine'
import { ALL_IDS, metaOf } from '@bhed/content'
import { fill, hasKey, SOURCES, translator } from '@bhed/i18n'

const tokens = (s: string): string[] => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1] ?? ''))].sort()
it('has unique keys, non-empty text and matching values in both languages', () => {
  expect(new Set(SOURCES.map(([k]) => k)).size).toBe(SOURCES.length)
  for (const [k, [en, hi]] of SOURCES) {
    expect(en.trim() && hi.trim(), k).toBeTruthy()
    // Romanised only, and no name may be dropped from one language.
    expect(/[\u0900-\u097f]/.test(hi), k).toBe(false)
    expect(tokens(hi), k).toEqual(tokens(en))
  }
})
it('covers every goal, lesson, boss, miss tag and skill', () => {
  for (const k of GOAL_KEYS) expect(hasKey(k), k).toBe(true)
  for (const e of ENGINES) for (const p of ['title', 'ask', 'clue', 'why']) expect(hasKey(`${p}.${e.id}`), e.id).toBe(true)
  const bosses = ALL_IDS.filter((id) => ['boss', 'final'].includes(metaOf(id)?.encounter ?? ''))
  expect(bosses).toHaveLength(35)
  for (const id of bosses) for (const s of ['', '.intro', '.outro']) expect(hasKey(`boss.${id}${s}`), id).toBe(true)
  for (const t of MISS_TAGS) expect(hasKey(`miss.${t}`), t).toBe(true)
  for (const s of SKILLS) expect(hasKey(`skill.${s}`), s).toBe(true)
})
it('inserts values as text and picks plural forms', () => {
  expect(fill('{n} {n|move|moves}', { n: '1' }, { n: 1 })).toBe('1 move')
  expect(fill('{n} {n|move|moves}', { n: '2' }, { n: 2 })).toBe('2 moves')
  expect(fill('{a}', { a: '{b}', b: 'x' })).toBe('{b}')
  expect(translator('hi-Latn')('win.stars', { n: 2 })).toBe('3 mein se 2 stars')
})
it('keeps the starter dictionary meanings available', () => {
  const starter = JSON.parse(readFileSync('design/copy.json', 'utf8')) as Record<string, string[]>
  const texts = new Set(SOURCES.flatMap(([, p]) => p))
  for (const k of ['play', 'split', 'undo', 'draft', 'account.expired', 'next']) expect(texts.has(starter[k]?.[1] ?? ''), k).toBe(true)
})
