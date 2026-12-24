import { useSyncExternalStore } from 'react'
import {
  DAY,
  ENGINE_VERSION,
  FRESH,
  SKILLS,
  adaptTier,
  indiaDay,
  mechanicsOf,
  recent,
  recommend,
  settle,
  skillOf,
  trace,
  type Action,
  type Checkpoint,
  type Puzzle,
  type Round as Evidence,
  type Settled,
  type Skill,
} from '@bhed/engine'
import { clearGrants, loadWorld, metaOf, previousOf, ALL_IDS } from '@bhed/content'
import type { AttemptResult, DailyView, Me, Mode, Practice, Preferences, RunView, ShadowReason } from '@bhed/contracts'
import { isLocale } from '@bhed/i18n'
import { ApiError, call, codeOf, setCsrf, uuid, type FailCode } from './api.ts'
import { local, openStore, type Draft, type Queued, type Store } from './storage.ts'

interface LocalRound extends Evidence {
  readonly puzzleId: string
  readonly first: boolean
}
interface Past {
  readonly puzzle: Puzzle
  readonly phase: number
  readonly actions: readonly Action[]
}
export interface Profile {
  progress: Record<string, { stars: number; attempts: number }>
  /** Guest clears kept as moves, so an account can replay them on import. */
  wins: Record<string, { version: number; hints: number; tries: number; actions: readonly Action[] }>
  stage: Record<string, readonly Action[]>
  xp: number
  rounds: LocalRound[]
  past: Record<string, Past>
  hinted: number
  total: number
  firstTry: number
  streak: number
  endless: number
  daily: { day: string; solved: number[] }
  shadowTurn: number
  last: string
}
const blank = (): Profile => ({
  progress: {},
  wins: {},
  stage: {},
  xp: 0,
  rounds: [],
  past: {},
  hinted: 0,
  total: 0,
  firstTry: 0,
  streak: 0,
  endless: 0,
  daily: { day: '', solved: [] },
  shadowTurn: 0,
  last: 'G01',
})

export interface State {
  readonly ready: boolean
  readonly owner: string
  readonly me: Me | null
  readonly prefs: Preferences
  readonly profile: Profile
  readonly pending: number
  readonly pendingXp: number
  readonly net: 'ok' | 'offline' | 'expired'
  readonly durable: boolean
  readonly offerImport: boolean
}
const GUEST = 'guest'
const languages = local.get('locale')
let state: State = {
  ready: false,
  owner: local.get('owner') ?? GUEST,
  me: null,
  profile: blank(),
  pending: 0,
  pendingXp: 0,
  net: 'ok',
  durable: true,
  offerImport: false,
  prefs: {
    locale: isLocale(languages) ? languages : 'hi-Latn',
    reducedMotion: local.get('calm') === '1',
    contrast: local.get('contrast') === '1',
    haptics: local.get('haptics') === '1',
    tutorialDone: local.get('tutorial') === '1',
    lastMode: 'campaign',
  },
}
const listeners = new Set<() => void>()
const set = (p: Partial<State>): void => {
  state = { ...state, ...p }
  for (const f of listeners) f()
}
export const getState = (): State => state
const subscribe = (f: () => void): (() => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const useApp = <T>(pick: (s: State) => T): T => useSyncExternalStore(subscribe, () => pick(state))
export const signedIn = (s: State): boolean => s.owner !== GUEST

let store: Store
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bhed') : null
const saveProfile = (profile: Profile): void => {
  set({ profile })
  void store.saveProfile(state.owner, profile).catch(() => {
    set({ durable: false })
  })
}
const refreshPending = async (): Promise<void> => {
  const q = await store.queued(state.owner)
  set({ pending: q.length, pendingXp: q.reduce((a, b) => a + b.xp, 0) })
}

export async function boot(): Promise<void> {
  store = await openStore()
  const kept = (await store.profile(state.owner).catch(() => undefined)) as Partial<Profile> | undefined
  set({ ready: true, durable: store.durable, profile: { ...blank(), ...kept } })
  await refreshPending()
  channel?.addEventListener('message', (e: MessageEvent<'account' | Delivered>) => {
    if (e.data === 'account') {
      location.reload()
      return
    }
    waiting.get(e.data.op)?.(e.data.result)
    waiting.delete(e.data.op)
    void refreshPending()
  })
  addEventListener('online', () => {
    void sync()
  })
  addEventListener('offline', () => {
    set({ net: 'offline' })
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync()
  })
  await sync()
}

// ---------------------------------------------------------------- account

const adopt = (m: Me): void => {
  setCsrf(m.csrf)
  const progress = Object.fromEntries(m.progress.map((p) => [p.level, { stars: p.stars, attempts: p.attempts }]))
  // Rounds still waiting to sync stay visible on top of the server's answer.
  if (state.pending > 0)
    for (const [k, v] of Object.entries(state.profile.progress)) {
      const s = progress[k]
      progress[k] = { stars: Math.max(s?.stars ?? 0, v.stars), attempts: Math.max(s?.attempts ?? 0, v.attempts) }
    }
  set({ me: m, net: 'ok', prefs: m.preferences })
  remember(m.preferences)
  saveProfile({ ...state.profile, progress, xp: m.xp, endless: m.stats.endless })
}
const remember = (p: Preferences): void => {
  local.set('locale', p.locale)
  local.set('calm', p.reducedMotion ? '1' : '0')
  local.set('contrast', p.contrast ? '1' : '0')
  local.set('haptics', p.haptics ? '1' : '0')
  local.set('tutorial', p.tutorialDone ? '1' : '0')
}
async function pullMe(): Promise<void> {
  const m = await call<Me>('GET', '/me')
  // Another account signed in from a different tab. Never mix the two.
  if (`user:${m.handle}` !== state.owner) {
    local.set('owner', `user:${m.handle}`)
    location.reload()
    return
  }
  if (dirtyPrefs) {
    await call('PATCH', '/me/preferences', { body: state.prefs }).catch(() => undefined)
    dirtyPrefs = false
    adopt({ ...m, preferences: state.prefs })
  } else adopt(m)
}
export async function enter(kind: 'login' | 'register', body: object): Promise<void> {
  const guestWins = state.owner === GUEST ? Object.keys(state.profile.wins).length : 0
  await call('POST', `/${kind}`, { body })
  local.set('leaving', '0')
  const m = await call<Me>('GET', '/me')
  const owner = `user:${m.handle}`
  local.set('owner', owner)
  const kept = (await store.profile(owner)) as Partial<Profile> | undefined
  set({ owner, profile: { ...blank(), ...kept }, offerImport: guestWins > 0 })
  await refreshPending()
  adopt(m)
  channel?.postMessage('account')
  void flush()
}
export async function leave(): Promise<void> {
  // Offline, this device forgets the account now and the server session is closed on the next connection.
  await call('POST', '/logout').catch((e: unknown) => {
    const c = codeOf(e)
    if (c === 'network' || c === 'down') local.set('leaving', '1')
    else if (c !== 'expired') throw e
  })
  await dropAccount()
}
async function finishLeaving(): Promise<void> {
  if (local.get('leaving') !== '1' || signedIn(state)) return
  try {
    setCsrf((await call<Me>('GET', '/me')).csrf)
    await call('POST', '/logout')
  } catch (e) {
    if (codeOf(e) !== 'expired') return
  }
  setCsrf('')
  local.set('leaving', '0')
}
async function dropAccount(): Promise<void> {
  await store.wipe(state.owner)
  local.set('owner', GUEST)
  setCsrf('')
  const kept = (await store.profile(GUEST)) as Partial<Profile> | undefined
  set({ owner: GUEST, me: null, net: 'ok', offerImport: false, profile: { ...blank(), ...kept } })
  await refreshPending()
  channel?.postMessage('account')
}
export async function removeAccount(password: string): Promise<void> {
  await call('DELETE', '/me', { body: { password, confirm: true } })
  await dropAccount()
}
let importKey = ''
export async function importGuest(): Promise<number> {
  const guest = { ...blank(), ...((await store.profile(GUEST)) as Partial<Profile> | undefined) }
  importKey ||= uuid()
  const r = await call<{ added: string[] }>('POST', '/guest-import', {
    key: importKey,
    timeout: 30_000,
    body: { consent: true, records: Object.entries(guest.wins).map(([level, w]) => ({ level, ...w })) },
  })
  importKey = ''
  await pullMe()
  return r.added.length
}
export const guestWins = async (): Promise<number> =>
  Object.keys(((await store.profile(GUEST)) as Partial<Profile> | undefined)?.wins ?? {}).length
export const closeImport = (): void => {
  set({ offerImport: false })
}

let dirtyPrefs = false
export function setPrefs(p: Partial<Preferences>): void {
  const prefs = { ...state.prefs, ...p }
  set({ prefs })
  remember(prefs)
  if (!signedIn(state)) return
  dirtyPrefs = true
  void call('PATCH', '/me/preferences', { body: p }).then(
    () => {
      dirtyPrefs = false
    },
    () => undefined,
  )
}

// ---------------------------------------------------------------- sync queue

const waiting = new Map<string, (r: AttemptResult | null) => void>()
interface Delivered {
  readonly op: string
  readonly result: AttemptResult | null
}
/** Tabs share one queue, so the tab that sent a round may not be the one waiting for its answer. */
const deliver = (op: string, result: AttemptResult | null): void => {
  const mine = waiting.get(op)
  if (mine) mine(result)
  else channel?.postMessage({ op, result } satisfies Delivered)
}
let flushing: Promise<void> | null = null
let backoff = 0
let retry: ReturnType<typeof setTimeout> | undefined
/** Sends finished rounds in the order they were played, only for the account that played them. */
const flush = (): Promise<void> =>
  (flushing ??= exclusively(drain).finally(() => {
    flushing = null
  }))
const exclusively = (work: () => Promise<void>): Promise<void> =>
  'locks' in navigator ? navigator.locks.request('bhed-sync', work) : work()
async function drain(): Promise<void> {
  const { owner } = state
  if (owner === GUEST) return
  let sent = false
  let healed = false
  for (;;) {
    const q = (await store.queued(owner))[0]
    if (!q || state.owner !== owner) break
    try {
      const r = await call<AttemptResult>('POST', q.path, { body: q.body, key: q.op })
      await store.dequeue(q)
      sent = true
      backoff = 0
      deliver(q.op, r)
    } catch (e) {
      const code = codeOf(e)
      if (code === 'expired') {
        set({ net: 'expired' })
        break
      }
      if (e instanceof ApiError && e.passing) {
        set({ net: code === 'network' ? 'offline' : state.net })
        again()
        break
      }
      if (code === 'forbidden' && !healed) {
        healed = true
        try {
          await pullMe()
          continue
        } catch {
          again()
          break
        }
      }
      // The server will never accept this one. Keeping it would block everything behind it.
      await store.dequeue(q)
      deliver(q.op, null)
    }
    waiting.delete(q.op)
  }
  await refreshPending()
  if (sent && state.pending === 0) await pullMe().catch(() => undefined)
}
function again(): void {
  clearTimeout(retry)
  backoff = Math.min(6, backoff + 1)
  retry = setTimeout(
    () => {
      void flush()
    },
    2 ** backoff * 1000 * (0.7 + Math.random() * 0.6),
  )
}
export async function sync(): Promise<void> {
  if (!signedIn(state)) {
    set({ net: navigator.onLine ? 'ok' : 'offline' })
    await finishLeaving()
    return
  }
  try {
    await pullMe()
    await flush()
  } catch (e) {
    const c = codeOf(e)
    if (c === 'expired') set({ net: 'expired' })
    else if (c === 'network') {
      set({ net: 'offline' })
      again()
    }
  }
}

// ---------------------------------------------------------------- rounds

export interface Round {
  readonly mode: Mode
  readonly puzzle: Puzzle
  readonly draft: Draft
  readonly remote: { id: string; revision: number } | null
  readonly reason: ShadowReason | null
  readonly day: string | null
  readonly slot: number | null
  readonly theirs: RunView | null
}
const cleanDraft = (p: Puzzle, at: Checkpoint = FRESH, actions: readonly Action[] = [], asked = 0, rev = -1): Draft => ({
  version: p.version,
  engine: ENGINE_VERSION,
  at,
  actions,
  asked,
  rev,
})
/** A saved draft is only used if today's engine still accepts every step of it. */
const usable = (p: Puzzle, d: Draft | undefined): Draft | null => {
  if (d?.version !== p.version || d.engine !== ENGINE_VERSION || d.at.phase >= p.phases.length) return null
  try {
    return trace(p, d.actions, d.at.phase).at(-1)?.outcome === 'open' ? d : null
  } catch {
    return null
  }
}
const fromRun = (r: RunView): Round => {
  const puzzle = r.puzzle as Puzzle
  return {
    mode: r.mode,
    puzzle,
    remote: { id: r.id, revision: r.revision },
    reason: r.reason,
    day: r.day,
    slot: r.slot,
    theirs: null,
    draft: cleanDraft(puzzle, { phase: r.phase, spent: r.spent, hints: r.hints }, r.draft as Action[], r.asked, r.revision),
  }
}
const localRound = async (mode: Mode, puzzle: Puzzle, o: Partial<Round> = {}): Promise<Round> => ({
  mode,
  puzzle,
  remote: null,
  reason: null,
  day: null,
  slot: null,
  theirs: null,
  draft: usable(puzzle, await store.draft(state.owner, puzzle.id)) ?? cleanDraft(puzzle),
  ...o,
})

export const isOpen = (s: State, level: string): boolean => {
  const need = previousOf(level)
  return !need || (s.profile.progress[need]?.stars ?? 0) > 0
}
export const nextLevel = (s: State): string => ALL_IDS.find((id) => !s.profile.progress[id]?.stars) ?? 'U50'
async function levelPuzzle(id: string): Promise<Puzzle> {
  const meta = metaOf(id)
  const p = meta && (await loadWorld(meta.world)).find((x) => x.id === id)
  if (!p) throw new ApiError('missing', 404)
  return p
}
export async function openLevel(id: string): Promise<Round> {
  const puzzle = await levelPuzzle(id)
  const mine = await localRound('campaign', puzzle)
  saveProfile({ ...state.profile, last: id })
  if (!signedIn(state) || state.net !== 'ok' || state.pending > 0) return mine
  try {
    const view = await call<RunView>('POST', '/runs', { body: { mode: 'campaign', level: id }, timeout: 2500 })
    const run = fromRun(view)
    if (run.puzzle.version !== puzzle.version) return mine
    const same = JSON.stringify([run.draft.at.phase, run.draft.actions]) === JSON.stringify([mine.draft.at.phase, mine.draft.actions])
    if (same || !mine.draft.actions.length) return run
    // This device edited last, on top of what the server already has.
    if (mine.draft.rev === run.draft.rev || !run.draft.actions.length)
      return { ...run, draft: { ...mine.draft, at: run.draft.at.phase === mine.draft.at.phase ? run.draft.at : mine.draft.at } }
    return {
      ...run,
      draft: mine.draft,
      theirs: view,
    }
  } catch {
    return mine
  }
}
export const takeTheirs = (r: Round): Round => (r.theirs ? fromRun(r.theirs) : r)

export async function openMode(
  mode: Exclude<Mode, 'campaign'>,
  o: { slot?: number; mechanic?: string; fresh?: boolean; day?: string } = {},
): Promise<Round> {
  if (signedIn(state)) return fromRun(await call<RunView>('POST', '/runs', { body: { mode, ...o } }))
  if (mode === 'daily') {
    const d = await loadDaily()
    const p = d.puzzles[(o.slot ?? 1) - 1] as Puzzle | undefined
    if (!p) throw new ApiError('missing', 404)
    return localRound('daily', p, { day: d.day, slot: o.slot ?? 1 })
  }
  const open = learned(state)
  const seen = state.profile.rounds
  const seed = uuid()
  const ask = (kind: string, m: string, skill: Skill): Promise<Practice> => {
    const base = metaOf(discover(m))?.tier ?? 0
    return call<Practice>(
      'GET',
      `/practice?mode=${kind}&mechanic=${m}&tier=${adaptTier(recent(seen, skill, Date.now()), base, Math.min(4, base + 1))}&seed=${seed}`,
    )
  }
  if (mode === 'endless') {
    const m = o.mechanic ?? pick(open)
    return localRound('endless', (await ask('endless', m, skillOf(m))).puzzle as Puzzle)
  }
  if (mode === 'mystery')
    return localRound('mystery', (await call<Practice>('GET', `/practice?mode=mystery&seed=${seed}`)).puzzle as Puzzle)
  if (mode !== 'shadow') throw new ApiError('expired', 401)
  const reason = guestShadow()
  const row = state.profile.rounds.find((r) => r.id === guestChoice().because?.id)
  const m = row?.mechanic ?? pick(mechanicsOf(reason.skill as Skill).filter((x) => open.includes(x)))
  const puzzle = (await ask('shadow', m, reason.skill as Skill)).puzzle as Puzzle
  saveProfile({ ...state.profile, shadowTurn: state.profile.shadowTurn + 1 })
  return localRound('shadow', puzzle, { reason })
}
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T
export const discover = (m: string): string => `${m.slice(0, 1)}${String(Number(m.slice(1)) * 5 - 4).padStart(2, '0')}`
export const learned = (s: State): string[] =>
  SKILLS.flatMap(mechanicsOf)
    .filter((m) => m === 'G01' || (s.profile.progress[discover(m)]?.stars ?? 0) > 0)
    .sort((a, b) => ALL_IDS.indexOf(discover(a)) - ALL_IDS.indexOf(discover(b)))
const guestChoice = (): ReturnType<typeof recommend> =>
  recommend(
    state.profile.rounds.filter((r) => r.puzzleId !== 'G01'),
    Date.now(),
    state.profile.shadowTurn,
    SKILLS.filter((s) => mechanicsOf(s).some((m) => learned(state).includes(m))),
  )
export function guestShadow(): ShadowReason {
  const p = guestChoice()
  const past = p.because ? (state.profile.past[p.because.id] ?? null) : null
  return { reason: p.reason, skill: p.skill, count: p.count, tag: p.because?.tag ?? null, past }
}
export const resetGuestShadow = (): void => {
  saveProfile({ ...state.profile, rounds: [], past: {}, shadowTurn: 0 })
}

let daily: { at: number; view: DailyView } | null = null
export async function loadDaily(fresh = false): Promise<DailyView> {
  if (!fresh && daily && Date.now() - daily.at < 60_000 && Date.now() < daily.view.endsAt) return daily.view
  const v = await call<DailyView>('GET', '/daily')
  const mine = state.profile.daily.day === v.day ? state.profile.daily.solved : []
  const view = signedIn(state) ? v : { ...v, solved: mine, complete: mine.length === 5 }
  daily = { at: Date.now(), view }
  return view
}

export function saveDraft(r: Round, at: Checkpoint, actions: readonly Action[], asked: number, rev: number): void {
  const empty = !actions.length && at.phase === 0 && !asked
  void store.saveDraft(state.owner, r.puzzle.id, empty ? null : cleanDraft(r.puzzle, at, actions, asked, rev)).catch(() => {
    set({ durable: false })
  })
}
export const pushDraft = (id: string, revision: number, phase: number, actions: readonly Action[]): Promise<{ revision: number }> =>
  call('PUT', `/runs/${id}/draft`, { body: { revision, phase, actions } })
export const pushHint = (id: string, phase: number, depth: number): void => {
  void call('POST', `/runs/${id}/hints`, { body: { phase, depth } }).catch(() => undefined)
}

export interface Finished {
  readonly grants: readonly { type: string; amount: number }[]
  readonly xpBefore: number
  readonly xpAfter: number
  readonly pending: boolean
  readonly best: number
  readonly dailyDone: number | null
  readonly streak: number | null
  readonly revision: number | null
  readonly rejected: boolean
}
/** Applies a finished attempt here first, then confirms it with the server when there is an account. */
export async function finish(
  r: Round,
  from: number,
  at: Checkpoint,
  actions: readonly Action[],
  hints: number,
): Promise<{ settled: Settled; done: Finished }> {
  const s = settle(r.puzzle, at, from, actions, hints)
  const clear = s.verdict.outcome === 'clear'
  const p = state.profile
  const mechanic = r.puzzle.phases[s.verdict.phase]?.m ?? ''
  const meta = r.mode === 'campaign' ? metaOf(r.puzzle.id) : null
  const had = p.progress[r.puzzle.id] ?? { stars: 0, attempts: 0 }
  const guest = !signedIn(state)
  const first = !p.rounds.some((x) => x.puzzleId === r.puzzle.id) && had.attempts === 0
  const id = uuid()
  const tag = s.verdict.tag
  const round: LocalRound = {
    id,
    puzzleId: r.puzzle.id,
    first,
    skill: skillOf(mechanic),
    mechanic,
    outcome: clear ? 'clear' : 'miss',
    hints: s.hints,
    at: Date.now(),
    ...(tag && !clear ? { tag } : {}),
  }
  const grants =
    meta && clear ? clearGrants(meta, had.stars === 0, s.hints, had.attempts).map(({ type, amount }) => ({ type, amount })) : []
  const gained = grants.reduce((a, b) => a + b.amount, 0)
  const streak = r.mode === 'endless' ? (clear ? p.streak + 1 : 0) : p.streak
  const today = indiaDay(Date.now())
  const solvedDaily =
    r.mode === 'daily' && clear && r.slot && r.day === today
      ? [...new Set([...(p.daily.day === today ? p.daily.solved : []), r.slot])].sort()
      : p.daily.day === today
        ? p.daily.solved
        : []
  const before = p.stage[r.puzzle.id]
  // The winning moves of each cleared stage, joined so a full replay starts from the beginning.
  const line = from === 0 ? actions : [...(before ?? []), ...actions]
  const useful = p.rounds.filter((x) => Date.now() - x.at < 30 * DAY).slice(0, 199)
  const past = Object.fromEntries(
    Object.entries({ ...p.past, ...(clear && s.hints === 0 ? {} : { [id]: { puzzle: r.puzzle, phase: from, actions } }) }).filter(
      ([k]) => k === id || useful.slice(0, 40).some((x) => x.id === k),
    ),
  )
  const { [r.puzzle.id]: _old, ...stages } = p.stage
  const cleared = clearedMoves(r.puzzle, line, clear)
  daily = null
  saveProfile({
    ...p,
    streak,
    endless: Math.max(p.endless, streak),
    rounds: [round, ...useful],
    past,
    total: p.total + 1,
    hinted: p.hinted + (s.hints ? 1 : 0),
    firstTry: p.firstTry + (first && clear && !s.hints ? 1 : 0),
    daily: { day: today, solved: solvedDaily },
    stage: clear || !cleared.length ? stages : { ...stages, [r.puzzle.id]: cleared },
    ...(meta ? { progress: { ...p.progress, [r.puzzle.id]: { stars: Math.max(had.stars, s.stars), attempts: had.attempts + 1 } } } : {}),
    ...(guest && meta && clear && s.stars > had.stars
      ? {
          wins: {
            ...p.wins,
            [r.puzzle.id]: { version: r.puzzle.version, hints: s.hints, tries: p.wins[r.puzzle.id]?.tries ?? had.attempts, actions: line },
          },
        }
      : {}),
    ...(guest ? { xp: p.xp + gained } : {}),
  })
  void store.saveDraft(state.owner, r.puzzle.id, s.next.phase > 0 ? cleanDraft(r.puzzle, s.next) : null).catch(() => undefined)
  const base: Finished = {
    grants,
    xpBefore: p.xp,
    xpAfter: p.xp + gained,
    pending: false,
    best: Math.max(had.stars, s.stars),
    dailyDone: r.mode === 'daily' ? solvedDaily.length : null,
    streak: r.mode === 'endless' ? streak : null,
    revision: null,
    rejected: false,
  }
  if (guest) return { settled: s, done: base }
  const path = r.mode === 'campaign' ? `/campaign/${r.puzzle.id}/attempts` : r.remote ? `/runs/${r.remote.id}/attempts` : null
  if (!path) return { settled: s, done: base }
  const q: Queued = {
    owner: state.owner,
    op: id,
    path,
    xp: gained,
    body: { engineVersion: ENGINE_VERSION, version: r.puzzle.version, phase: from, hints: Math.min(3, hints), actions },
  }
  const answer = new Promise<AttemptResult | null>((ok) => {
    waiting.set(id, ok)
  })
  await store.enqueue(q)
  await refreshPending()
  void flush()
  const late = Symbol('late')
  const a = await Promise.race([
    answer,
    new Promise<typeof late>((ok) => {
      setTimeout(() => {
        ok(late)
      }, 3500)
    }),
    new Promise<typeof late>((ok) => {
      if (!navigator.onLine) ok(late)
    }),
  ])
  if (a === late) return { settled: s, done: { ...base, pending: true } }
  if (!a) return { settled: s, done: { ...base, grants: [], xpAfter: p.xp, rejected: true } }
  return {
    settled: s,
    done: {
      grants: a.grants,
      xpBefore: p.xp,
      xpAfter: a.xp,
      pending: false,
      best: a.bestStars,
      dailyDone: a.dailyDone,
      streak: a.streak,
      revision: a.revision,
      rejected: false,
    },
  }
}
/** Moves up to the last stage that was cleared. */
function clearedMoves(p: Puzzle, line: readonly Action[], clear: boolean): readonly Action[] {
  if (clear) return line
  try {
    const t = trace(p, line, 0)
    const last = t.at(-1)?.phase ?? 0
    return last === 0
      ? []
      : line.slice(
          0,
          t.findIndex((x) => x.phase === last),
        )
  } catch {
    return []
  }
}
export const failText = (c: FailCode): `err.${FailCode}` => `err.${c}`
