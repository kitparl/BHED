import type { Puzzle } from '@bhed/engine'
import type { WorldId } from './recipe.ts'
export * from './recipe.ts'
export * from './rewards.ts'

/** Worlds load on demand so the first screen only pays for the one being played. */
const LOADERS: Readonly<Record<WorldId, () => Promise<{ default: unknown }>>> = {
  G: () => import('./levels/G.json', { with: { type: 'json' } }),
  N: () => import('./levels/N.json', { with: { type: 'json' } }),
  P: () => import('./levels/P.json', { with: { type: 'json' } }),
  D: () => import('./levels/D.json', { with: { type: 'json' } }),
  T: () => import('./levels/T.json', { with: { type: 'json' } }),
  M: () => import('./levels/M.json', { with: { type: 'json' } }),
  U: () => import('./levels/U.json', { with: { type: 'json' } }),
}
/** Our own build output, still opened through each mechanic's validator before play. */
export async function loadWorld(w: WorldId): Promise<readonly Puzzle[]> {
  return (await LOADERS[w]()).default as readonly Puzzle[]
}
export const XP = { clear: 10, boss: 30, unaided: 5, firstTry: 5, daily: 15, weekly: 10 } as const
export const RANKS = [0, 100, 350, 800, 1600, 3000, 4500] as const
export const rankOf = (xp: number): number => RANKS.reduce<number>((r, min, i) => (xp >= min ? i : r), 0)
