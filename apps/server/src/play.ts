import { randomUUID } from 'node:crypto'
import {
  ENGINE_VERSION,
  IllegalAction,
  indiaDay,
  settle,
  skillOf,
  trace,
  type Action,
  type Checkpoint,
  type Puzzle,
  type Settled,
} from '@bhed/engine'
import { XP, clearGrants, metaOf, previousOf, ALL_IDS, type Grant } from '@bhed/content'
import type { AttemptResult, Mode, RunView, ShadowReason } from '@bhed/contracts'
import { xpOf } from './account.ts'
import { puzzleFingerprint } from './boards.ts'
import type { Context } from './context.ts'
import { tx, type Tx } from './db.ts'
import { Problem } from './errors.ts'
import { sha } from './secrets.ts'

const RUN_DAYS = 45
export interface RunRow {
  id: string
  mode: Mode
  puzzle_id: string
  puzzle: Puzzle
  engine_version: string
  phase: number
  phase_moves: number[]
  draft: Action[]
  hints: number
  asked: number
  tries: number
  revision: number
  status: 'open' | 'cleared' | 'abandoned'
  day: string | null
  slot: number | null
  week: string | null
  reason: ShadowReason | null
  created_at: Date
  updated_at: Date
}
export const toView = (r: RunRow): RunView => ({
  id: r.id,
  mode: r.mode,
  puzzle: r.puzzle,
  revision: r.revision,
  phase: r.phase,
  spent: r.phase_moves,
  hints: r.hints,
  asked: r.asked,
  draft: r.draft,
  engineVersion: r.engine_version,
  day: r.day,
  slot: r.slot,
  reason: r.reason,
})

/** Every mutation takes this lock first, so one player's requests never interleave. */
export const lockUser = async (t: Tx, userId: string): Promise<void> => {
  const r = await t.query('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [userId])
  if (!r.rowCount) throw new Problem('expired')
}
/** Same key and payload returns the stored answer. Same key with another payload is refused. */
async function once<T>(cx: Context, userId: string, key: string, payload: unknown, work: (t: Tx) => Promise<T>): Promise<T> {
  const hash = sha(JSON.stringify(payload))
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    const had = (
      await t.query<{ payload_hash: string; response: T }>('SELECT payload_hash, response FROM operations WHERE user_id=$1 AND key=$2', [
        userId,
        key,
      ])
    ).rows[0]
    if (had) {
      if (had.payload_hash !== hash) throw new Problem('stale')
      return had.response
    }
    const out = await work(t)
    await t.query('INSERT INTO operations (user_id, key, payload_hash, response, expires_at) VALUES ($1,$2,$3,$4,$5)', [
      userId,
      key,
      hash,
      JSON.stringify(out),
      new Date(cx.now() + 30 * 86_400_000),
    ])
    return out
  })
}

export interface NewRun {
  readonly mode: Mode
  readonly puzzle: Puzzle
  readonly day?: string
  readonly slot?: number
  readonly week?: string
  readonly reason?: ShadowReason
}
export async function createRun(t: Tx, cx: Context, userId: string, n: NewRun): Promise<RunRow> {
  await t.query("UPDATE runs SET status='abandoned' WHERE user_id=$1 AND mode=$2 AND status='open' AND puzzle_id=$3", [
    userId,
    n.mode,
    n.puzzle.id,
  ])
  const at = new Date(cx.now())
  const r = await t.query<RunRow>(
    `INSERT INTO runs (user_id, mode, puzzle_id, puzzle, fingerprint, engine_version, day, slot, week, reason, created_at, updated_at, expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12) RETURNING *`,
    [
      userId,
      n.mode,
      n.puzzle.id,
      JSON.stringify(n.puzzle),
      puzzleFingerprint(n.puzzle),
      ENGINE_VERSION,
      n.day ?? null,
      n.slot ?? null,
      n.week ?? null,
      n.reason ? JSON.stringify(n.reason) : null,
      at,
      new Date(cx.now() + RUN_DAYS * 86_400_000),
    ],
  )
  return r.rows[0] as RunRow
}
export const openRun = async (t: Tx, userId: string, mode: Mode, puzzleId?: string): Promise<RunRow | null> =>
  (
    await t.query<RunRow>(
      "SELECT * FROM runs WHERE user_id=$1 AND mode=$2 AND status='open' AND engine_version=$3 AND ($4::text IS NULL OR puzzle_id=$4) ORDER BY updated_at DESC LIMIT 1 FOR UPDATE",
      [userId, mode, ENGINE_VERSION, puzzleId ?? null],
    )
  ).rows[0] ?? null

function levelOf(cx: Context, id: string): Puzzle {
  const p = cx.levels.get(id)
  if (!p) throw new Problem('missing')
  return p
}
async function requireUnlocked(t: Tx, userId: string, level: string): Promise<void> {
  const need = previousOf(level)
  if (!need) return
  const ok = await t.query('SELECT 1 FROM campaign_progress WHERE user_id=$1 AND level=$2 AND stars>0', [userId, need])
  if (!ok.rowCount) throw new Problem('forbidden')
}
export async function campaignRun(t: Tx, cx: Context, userId: string, level: string, fresh = false): Promise<RunRow> {
  const puzzle = levelOf(cx, level)
  await requireUnlocked(t, userId, level)
  const had = fresh ? null : await openRun(t, userId, 'campaign', level)
  // A new content version starts a new run. The old one stays readable in history.
  return had && had.puzzle.version === puzzle.version ? had : createRun(t, cx, userId, { mode: 'campaign', puzzle })
}
export async function getRun(cx: Context, userId: string, id: string): Promise<RunView> {
  const r = (await cx.db.query<RunRow>('SELECT * FROM runs WHERE user_id=$1 AND id=$2', [userId, id])).rows[0]
  if (!r) throw new Problem('missing')
  return toView(r)
}
async function lockRun(t: Tx, userId: string, id: string): Promise<RunRow> {
  const r = (await t.query<RunRow>('SELECT * FROM runs WHERE user_id=$1 AND id=$2 FOR UPDATE', [userId, id])).rows[0]
  if (!r) throw new Problem('missing')
  if (r.status !== 'open') throw new Problem('stale', { revision: r.revision })
  if (r.engine_version !== ENGINE_VERSION) throw new Problem('version')
  return r
}
const legally = <T>(work: () => T): T => {
  try {
    return work()
  } catch (e) {
    if (e instanceof IllegalAction || e instanceof RangeError) throw new Problem('illegal')
    throw e
  }
}

export async function saveDraft(
  cx: Context,
  userId: string,
  id: string,
  b: { revision: number; phase: number; actions: readonly Action[] },
): Promise<{ revision: number }> {
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    const r = await lockRun(t, userId, id)
    if (r.revision !== b.revision) throw new Problem('stale', { revision: r.revision, sent: b.revision })
    if (b.phase !== r.phase) throw new Problem('illegal')
    legally(() => trace(r.puzzle, b.actions, b.phase))
    await t.query('UPDATE runs SET draft=$2, revision=revision+1, updated_at=$3 WHERE id=$1', [
      id,
      JSON.stringify(b.actions),
      new Date(cx.now()),
    ])
    return { revision: r.revision + 1 }
  })
}
export async function recordHint(
  cx: Context,
  userId: string,
  id: string,
  b: { phase: number; depth: number },
): Promise<{ asked: number; key: string }> {
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    const r = await lockRun(t, userId, id)
    const p = r.puzzle.phases[b.phase]
    if (!p) throw new Problem('illegal')
    const asked = Math.max(r.asked, b.depth)
    await t.query('UPDATE runs SET asked=$2 WHERE id=$1', [id, asked])
    return { asked, key: b.depth === 1 ? `ask.${p.m}` : b.depth === 2 ? `clue.${p.m}` : p.hint?.do ? 'hint.do' : 'hint.not' }
  })
}

export interface AttemptInput {
  readonly engineVersion: string
  readonly version: number
  readonly phase: number
  readonly hints: number
  readonly actions: readonly Action[]
}
export const attemptRun = (cx: Context, userId: string, op: string, runId: string, b: AttemptInput): Promise<AttemptResult> =>
  once(cx, userId, op, { runId, ...b }, async (t) => attempt(t, cx, userId, op, await lockRun(t, userId, runId), b))
/** Needs no run ID, so rounds finished offline can be sent later in the order they were played. */
export const attemptLevel = (cx: Context, userId: string, op: string, level: string, b: AttemptInput): Promise<AttemptResult> =>
  once(cx, userId, op, { level, ...b }, async (t) => attempt(t, cx, userId, op, await campaignRun(t, cx, userId, level), b))

async function grant(t: Tx, cx: Context, userId: string, grants: readonly Grant[]): Promise<{ type: string; amount: number }[]> {
  const out: { type: string; amount: number }[] = []
  for (const g of grants) {
    const r = await t.query(
      'INSERT INTO rewards (user_id, type, scope, amount, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [userId, g.type, g.scope, g.amount, new Date(cx.now())],
    )
    if (r.rowCount) out.push({ type: g.type, amount: g.amount })
  }
  return out
}
async function clearLevel(
  t: Tx,
  cx: Context,
  userId: string,
  level: string,
  version: number,
  s: { stars: number; hints: number; clear: boolean },
): Promise<{ grants: { type: string; amount: number }[]; best: number }> {
  const meta = metaOf(level)
  if (!meta) throw new Problem('missing')
  const had = (
    await t.query<{ stars: number; attempts: number }>(
      'SELECT stars, attempts FROM campaign_progress WHERE user_id=$1 AND level=$2 FOR UPDATE',
      [userId, level],
    )
  ).rows[0] ?? { stars: 0, attempts: 0 }
  await t.query(
    `INSERT INTO campaign_progress (user_id, level, stars, attempts, first_clear, content_version, revision) VALUES ($1,$2,$3,1,$4,$5,1)
    ON CONFLICT (user_id, level) DO UPDATE SET stars=GREATEST(campaign_progress.stars, EXCLUDED.stars), attempts=campaign_progress.attempts+1,
    first_clear=coalesce(campaign_progress.first_clear, EXCLUDED.first_clear), content_version=EXCLUDED.content_version, revision=campaign_progress.revision+1`,
    [userId, level, s.stars, s.clear ? new Date(cx.now()) : null, version],
  )
  return {
    grants: s.clear ? await grant(t, cx, userId, clearGrants(meta, had.stars === 0, s.hints, had.attempts)) : [],
    best: Math.max(had.stars, s.stars),
  }
}

async function attempt(t: Tx, cx: Context, userId: string, op: string, r: RunRow, b: AttemptInput): Promise<AttemptResult> {
  if (b.engineVersion !== r.engine_version || b.version !== r.puzzle.version) throw new Problem('version')
  const at: Checkpoint = { phase: r.phase, spent: r.phase_moves, hints: r.hints }
  const s: Settled = legally(() => settle(r.puzzle, at, b.phase, b.actions, Math.max(b.hints, r.asked)))
  const outcome = s.verdict.outcome
  if (outcome === 'open') throw new Problem('illegal')
  const clear = outcome === 'clear'
  const now = new Date(cx.now())
  const mechanic = r.puzzle.phases[s.verdict.phase]?.m ?? ''
  const skill = skillOf(mechanic)
  const first = !(await t.query('SELECT 1 FROM attempts WHERE user_id=$1 AND puzzle_id=$2 LIMIT 1', [userId, r.puzzle_id])).rowCount
  await t.query(
    `INSERT INTO attempts (user_id, op_id, run_id, mode, puzzle_id, mechanic, skill, phase, actions, action_hash, outcome, moves, hints, stars, tag, first, server_ms, created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [
      userId,
      op,
      r.id,
      r.mode,
      r.puzzle_id,
      mechanic,
      skill,
      b.phase,
      JSON.stringify(b.actions),
      sha(JSON.stringify(b.actions)),
      outcome,
      s.verdict.moves,
      s.hints,
      s.stars,
      clear ? null : (s.verdict.tag ?? null),
      first,
      Math.min(2_147_483_647, Math.max(0, cx.now() - r.created_at.getTime())),
      now,
    ],
  )
  await t.query(
    `UPDATE runs SET phase=$2, phase_moves=$3, hints=$4, asked=0, draft='[]', tries=tries+1, revision=revision+1, status=$5, updated_at=$6 WHERE id=$1`,
    [r.id, s.next.phase, s.next.spent, s.next.hints, clear ? 'cleared' : 'open', now],
  )
  await t.query(
    `INSERT INTO skill_history (user_id, skill, clears, misses, last_at, last_miss) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (user_id, skill) DO UPDATE SET clears=skill_history.clears+EXCLUDED.clears, misses=skill_history.misses+EXCLUDED.misses, last_at=EXCLUDED.last_at, last_miss=coalesce(EXCLUDED.last_miss, skill_history.last_miss), revision=skill_history.revision+1`,
    [
      userId,
      skill,
      clear ? 1 : 0,
      clear ? 0 : 1,
      now,
      clear ? null : JSON.stringify({ puzzle: r.puzzle_id, mechanic, tag: s.verdict.tag ?? null }),
    ],
  )

  let grants: { type: string; amount: number }[] = []
  let best: number = s.stars
  let dailyDone: number | null = null
  let streak: number | null = null
  if (r.mode === 'campaign')
    ({ grants, best } = await clearLevel(t, cx, userId, r.puzzle_id, r.puzzle.version, { stars: s.stars, hints: s.hints, clear }))
  if (r.mode === 'daily' && r.day && r.slot) {
    // A set finished after midnight in India is practice. The server clock decides.
    if (clear && r.day === indiaDay(cx.now()))
      await t.query('INSERT INTO daily_solves (user_id, day, slot, solved_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [
        userId,
        r.day,
        r.slot,
        now,
      ])
    dailyDone = Number(
      (await t.query<{ n: string }>('SELECT count(*) AS n FROM daily_solves WHERE user_id=$1 AND day=$2', [userId, r.day])).rows[0]?.n ?? 0,
    )
    if (dailyDone === 5) grants = await grant(t, cx, userId, [{ type: 'daily', scope: r.day, amount: XP.daily }])
  }
  if (r.mode === 'weekly' && r.week && clear) grants = await grant(t, cx, userId, [{ type: 'weekly', scope: r.week, amount: XP.weekly }])
  if (r.mode === 'endless')
    streak =
      (
        await t.query<{ current: number }>(
          `INSERT INTO bests (user_id, kind, value, current) VALUES ($1,'endless',$2,$2)
    ON CONFLICT (user_id, kind) DO UPDATE SET current=CASE WHEN $2=1 THEN bests.current+1 ELSE 0 END, value=GREATEST(bests.value, CASE WHEN $2=1 THEN bests.current+1 ELSE 0 END) RETURNING current`,
          [userId, clear ? 1 : 0],
        )
      ).rows[0]?.current ?? 0
  await t.query('UPDATE users SET revision=revision+1 WHERE id=$1', [userId])
  return {
    outcome,
    phase: s.next.phase,
    stars: s.stars,
    bestStars: best,
    tag: clear ? null : (s.verdict.tag ?? null),
    grants,
    xp: await xpOf(t, userId),
    revision: r.revision + 1,
    dailyDone,
    streak,
  }
}

export interface GuestRecord {
  readonly level: string
  readonly version: number
  readonly hints: number
  readonly tries: number
  readonly actions: readonly Action[]
}
/** Replays every record in campaign order. Anything that does not hold up is skipped, never trusted. */
export async function importGuest(
  cx: Context,
  userId: string,
  op: string,
  records: readonly GuestRecord[],
): Promise<{ added: string[]; skipped: string[] }> {
  return once(cx, userId, op, records, async (t) => {
    const added: string[] = []
    const skipped: string[] = []
    const byLevel = new Map(records.map((r) => [r.level, r]))
    for (const level of ALL_IDS) {
      const r = byLevel.get(level)
      if (!r) continue
      const p = levelOf(cx, level)
      let s: Settled | null = null
      try {
        s = settle(p, { phase: 0, spent: [], hints: 0 }, 0, r.actions, r.hints)
      } catch {
        /* Illegal replays are skipped below. */
      }
      const need = previousOf(level)
      const open =
        !need || (await t.query('SELECT 1 FROM campaign_progress WHERE user_id=$1 AND level=$2 AND stars>0', [userId, need])).rowCount
      if (!s || s.verdict.outcome !== 'clear' || p.version !== r.version || !open) {
        skipped.push(level)
        continue
      }
      // Earlier misses on this device are carried over, so the first-try bonus stays honest.
      if (r.tries > 0)
        await t.query('INSERT INTO campaign_progress (user_id, level, attempts) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
          userId,
          level,
          r.tries,
        ])
      await clearLevel(t, cx, userId, level, r.version, { stars: s.stars, hints: s.hints, clear: true })
      added.push(level)
    }
    await t.query('UPDATE users SET revision=revision+1 WHERE id=$1', [userId])
    return { added, skipped }
  })
}
export const newPuzzleId = (mode: string): string => `${mode}-${randomUUID()}`
