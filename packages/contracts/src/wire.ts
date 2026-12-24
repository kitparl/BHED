/** Shapes shared with the browser. No validation library here, so the app does not ship one. */
export const API = '/api/v1'
export const MODES = ['campaign', 'daily', 'endless', 'shadow', 'weekly', 'mix', 'mystery'] as const
export type Mode = (typeof MODES)[number]
export const ERROR_STATUS = {
  malformed: 400,
  credentials: 401,
  expired: 401,
  signup: 403,
  forbidden: 403,
  missing: 404,
  stale: 409,
  version: 409,
  full: 409,
  illegal: 422,
  slow: 429,
  generic: 500,
  down: 503,
} as const
export type ErrorCode = keyof typeof ERROR_STATUS
export interface ErrorEnvelope {
  readonly code: ErrorCode
  readonly messageKey: `err.${ErrorCode}`
  readonly params: Readonly<Record<string, string | number>>
  readonly requestId: string
  readonly retryable: boolean
}

export interface Preferences {
  locale: 'en' | 'hi-Latn'
  reducedMotion: boolean
  contrast: boolean
  haptics: boolean
  tutorialDone: boolean
  lastMode: string
}
export interface LevelProgress {
  readonly level: string
  readonly stars: number
  readonly attempts: number
}
export interface SkillStat {
  readonly skill: string
  readonly fresh: number
  readonly firstTry: number
}
export interface Stats {
  readonly rounds: number
  readonly hinted: number
  readonly cleared: number
  readonly firstTry: number
  readonly blitz: number
  readonly endless: number
  readonly miss: string | null
  readonly from: string | null
  readonly to: string | null
  readonly skills: readonly SkillStat[]
}
export interface Me {
  readonly handle: string
  readonly csrf: string
  readonly xp: number
  readonly revision: number
  readonly preferences: Preferences
  readonly progress: readonly LevelProgress[]
  readonly stats: Stats
  readonly serverTime: number
}
/** Puzzle payloads are engine `Puzzle` JSON. Kept opaque here so this package stays free of domain types. */
export interface RunView {
  readonly id: string
  readonly mode: Mode
  readonly puzzle: unknown
  readonly revision: number
  readonly phase: number
  readonly spent: readonly number[]
  readonly hints: number
  readonly asked: number
  readonly draft: readonly { t: string; a?: number | undefined; b?: number | undefined }[]
  readonly engineVersion: string
  readonly day: string | null
  readonly slot: number | null
  readonly reason: ShadowReason | null
}
export interface ShadowReason {
  readonly reason: 'neutral' | 'explore' | 'miss' | 'hint'
  readonly skill: string
  readonly count: number
  readonly tag: string | null
  readonly past: {
    readonly puzzle: unknown
    readonly phase: number
    readonly actions: readonly { t: string; a?: number | undefined; b?: number | undefined }[]
  } | null
}
export interface AttemptResult {
  readonly outcome: 'clear' | 'miss'
  readonly phase: number
  readonly stars: number
  readonly bestStars: number
  readonly tag: string | null
  readonly grants: readonly { type: string; amount: number }[]
  readonly xp: number
  readonly revision: number
  readonly dailyDone: number | null
  readonly streak: number | null
}
export interface DailyView {
  readonly day: string
  readonly endsAt: number
  readonly serverTime: number
  readonly puzzles: readonly unknown[]
  readonly solved: readonly number[]
  readonly complete: boolean
}
export interface ShadowView {
  readonly pick: ShadowReason
  readonly weekly: { readonly open: boolean; readonly week: string; readonly done: boolean }
  readonly mix: boolean
}
export interface BlitzView {
  readonly id: string
  readonly startsAt: number
  readonly endsAt: number
  readonly serverTime: number
  readonly index: number
  readonly score: number
  /** Null until the clock starts. */
  readonly puzzle: unknown
  readonly over: boolean
  readonly best: number
  readonly correct: boolean | null
}
export type DuelPhase = 'lobby' | 'countdown' | 'round' | 'result' | 'complete' | 'closed'
export interface DuelView {
  readonly t: 'room'
  readonly room: string
  readonly seq: number
  readonly serverTime: number
  readonly phase: DuelPhase
  readonly round: number
  readonly until: number | null
  /** Null until the clock starts. */
  readonly puzzle: unknown
  readonly me: DuelPlayer
  readonly rival: DuelPlayer | null
  readonly results: readonly { me: boolean; rival: boolean }[]
  readonly outcome: 'win' | 'lose' | 'draw' | null
}
export interface DuelPlayer {
  readonly name: string
  readonly ready: boolean
  readonly online: boolean
  readonly finished: boolean
  readonly solved: number
  readonly misses: number
}
export interface RoomTicket {
  readonly room: string
  readonly code: string | null
  readonly expiresAt: number
}
export interface Practice {
  readonly puzzle: unknown
}
