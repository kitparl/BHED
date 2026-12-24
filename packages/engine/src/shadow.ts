import type { MissTag } from './core.ts'
import { SKILLS, type Skill } from './skills.ts'

/** One finished round. Newest first when passed to `recommend`. */
export interface Round {
  readonly skill: Skill
  readonly mechanic: string
  readonly outcome: 'clear' | 'miss'
  readonly hints: number
  readonly tag?: MissTag | undefined
  readonly at: number
  readonly id: string
}
export type Reason = 'neutral' | 'explore' | 'miss' | 'hint'
export interface Pick {
  readonly reason: Reason
  readonly skill: Skill
  readonly count: number
  readonly priority: number
  readonly because: Round | null
}
export const DAY = 86_400_000
const WINDOW = 20
const DECAY = 0.9
const costOf = (r: Round): number => (r.outcome === 'miss' ? 1 : r.hints > 0 ? 0.45 : 0)

export const recent = (rounds: readonly Round[], skill: Skill, now: number): Round[] =>
  rounds.filter((r) => r.skill === skill && now - r.at <= 30 * DAY).slice(0, WINDOW)
/** (1 + weighted cost) / (2 + weight). Newer rounds weigh more. */
export function priority(rs: readonly Round[]): number {
  let cost = 0
  let weight = 0
  rs.forEach((r, i) => {
    const w = DECAY ** i
    cost += w * costOf(r)
    weight += w
  })
  return (1 + cost) / (2 + weight)
}
/** Explains itself from a concrete earlier round, or admits there is nothing to work on. */
export function recommend(rounds: readonly Round[], now: number, turn: number, unlocked: readonly Skill[]): Pick {
  const open = SKILLS.filter((s) => unlocked.includes(s))
  const least =
    [...open].sort((a, b) => recent(rounds, a, now).length - recent(rounds, b, now).length || SKILLS.indexOf(a) - SKILLS.indexOf(b))[0] ??
    'windows'
  const ranked = open
    .flatMap((skill) => {
      const rs = recent(rounds, skill, now)
      const because = rs.find((r) => r.outcome === 'miss') ?? rs.find((r) => r.hints > 0)
      return because
        ? [
            {
              skill,
              priority: priority(rs),
              because,
              count: rs.filter((r) => (because.outcome === 'miss' ? r.outcome === 'miss' : r.hints > 0)).length,
            },
          ]
        : []
    })
    .sort((a, b) => b.priority - a.priority || b.because.at - a.because.at || SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill))
  const top = ranked[0]
  if (!top) return { reason: 'neutral', skill: least, count: 0, priority: 0, because: null }
  if (turn % 4 === 3) return { reason: 'explore', skill: least, count: 0, priority: 0, because: null }
  return { reason: top.because.outcome === 'miss' ? 'miss' : 'hint', ...top }
}
/** One tier up after three clean clears in a row, one down after two misses in a row. */
export function adaptTier(rs: readonly Round[], base: number, max: number): number {
  const clean = rs.length >= 3 && rs.slice(0, 3).every((r) => r.outcome === 'clear' && r.hints === 0)
  const rough = rs.length >= 2 && rs.slice(0, 2).every((r) => r.outcome === 'miss')
  return Math.max(0, Math.min(max, base + (clean ? 1 : rough ? -1 : 0)))
}

const IST = 330 * 60_000
/** Calendar day in India as YYYY-MM-DD. India has no daylight saving, so a fixed offset is exact. */
export const indiaDay = (now: number): string => new Date(now + IST).toISOString().slice(0, 10)
export const nextIndiaMidnight = (now: number): number => (Math.floor((now + IST) / DAY) + 1) * DAY - IST
export const isIndiaSunday = (now: number): boolean => new Date(now + IST).getUTCDay() === 0
/** The Sunday that opens the current encounter week. */
export const indiaSunday = (now: number): string => indiaDay(now - new Date(now + IST).getUTCDay() * DAY)
