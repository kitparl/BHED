import type { Tier, Variant } from '@bhed/engine'

export const WORLDS = ['G', 'N', 'P', 'D', 'T', 'M', 'U'] as const
export type WorldId = (typeof WORLDS)[number]
export type Encounter = 'discover' | 'reverse' | 'trap' | 'optimize' | 'combine' | 'boss' | 'final'
const pad = (n: number): string => String(n).padStart(2, '0')
export const levelId = (w: WorldId, n: number): string => `${w}${pad(n)}`
export const ALL_IDS: readonly string[] = WORLDS.flatMap((w) => Array.from({ length: 50 }, (_, i) => levelId(w, i + 1)))
export const isWorld = (x: string): x is WorldId => WORLDS.some((w) => w === x)

/** Everything about a level that follows from its permanent ID. */
export interface LevelMeta {
  readonly id: string
  readonly world: WorldId
  readonly n: number
  readonly arc: number
  readonly mechanic: string
  readonly encounter: Encounter
  readonly tier: Tier
}
export function metaOf(id: string): LevelMeta | null {
  const w = id.slice(0, 1)
  const n = Number(id.slice(1))
  if (!/^[A-Z]\d\d$/.test(id) || !isWorld(w) || n < 1 || n > 50) return null
  const arc = Math.ceil(n / 5)
  const pos = (n - 1) % 5
  const encounter: Encounter =
    n === 50 ? 'final' : n % 10 === 0 ? 'boss' : ((['discover', 'reverse', 'trap', 'optimize', 'combine'] as const)[pos] ?? 'combine')
  return { id, world: w, n, arc, mechanic: `${w}${pad(arc)}`, encounter, tier: Math.floor((n - 1) / 10) as Tier }
}
/** The campaign prerequisite. Null for the first level of each world, so every world can be started at once. */
export function previousOf(id: string): string | null {
  const i = ALL_IDS.indexOf(id)
  return i <= 0 || id.endsWith('01') ? null : (ALL_IDS[i - 1] ?? null)
}
export const nextOf = (id: string): string | null => ALL_IDS[ALL_IDS.indexOf(id) + 1] ?? null

/** Which mechanic and which twist each checkpoint uses. */
export function stagesOf(x: LevelMeta): readonly { m: string; v: Variant }[] {
  const m = (arc: number): string => `${x.world}${pad(arc)}`
  switch (x.encounter) {
    case 'discover':
      return [{ m: x.mechanic, v: 'D' }]
    case 'reverse':
      return [{ m: x.mechanic, v: 'R' }]
    case 'trap':
      return [{ m: x.mechanic, v: 'T' }]
    case 'optimize':
      return [{ m: x.mechanic, v: 'O' }]
    case 'combine':
      return x.arc === 1
        ? [
            { m: x.mechanic, v: 'R' },
            { m: x.mechanic, v: 'T' },
          ]
        : [
            { m: m(x.arc - 1), v: 'T' },
            { m: x.mechanic, v: 'R' },
          ]
    case 'boss':
      return [
        { m: m(x.arc - 1), v: 'R' },
        { m: x.mechanic, v: 'T' },
        ...(x.n >= 40 ? [{ m: m(x.arc - 2), v: 'O' as const }] : []),
        { m: x.mechanic, v: 'O' },
      ]
    case 'final':
      return [
        { m: m(6), v: 'T' },
        { m: m(7), v: 'R' },
        { m: m(8), v: 'O' },
        { m: m(9), v: 'T' },
        { m: m(10), v: 'O' },
      ]
  }
}
