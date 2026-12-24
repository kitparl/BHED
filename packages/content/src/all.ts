import type { Puzzle } from '@bhed/engine'
import { loadWorld, WORLDS } from './index.ts'

/** Server and tools only. The web app loads one world at a time. */
export async function loadAll(): Promise<ReadonlyMap<string, Puzzle>> {
  const worlds = await Promise.all(WORLDS.map(loadWorld))
  return new Map(worlds.flat().map((l) => [l.id, l]))
}
