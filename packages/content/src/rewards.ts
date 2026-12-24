import { XP } from './index.ts'
import type { LevelMeta } from './recipe.ts'

export interface Grant {
  readonly type: 'clear' | 'unaided' | 'first-try' | 'daily' | 'weekly'
  readonly scope: string
  readonly amount: number
}
/** XP for a first clear. Later clears only improve stars. Uniqueness is enforced again by the database. */
export function clearGrants(meta: LevelMeta, first: boolean, hints: number, earlierAttempts: number): Grant[] {
  if (!first) return []
  const boss = meta.encounter === 'boss' || meta.encounter === 'final'
  return [
    { type: 'clear', scope: meta.id, amount: boss ? XP.boss : XP.clear },
    ...(hints === 0 ? [{ type: 'unaided' as const, scope: meta.id, amount: XP.unaided }] : []),
    ...(hints === 0 && earlierAttempts === 0 ? [{ type: 'first-try' as const, scope: meta.id, amount: XP.firstTry }] : []),
  ]
}
