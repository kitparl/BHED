import {
  ENGINE_VERSION,
  SKILLS,
  adaptTier,
  indiaDay,
  indiaSunday,
  isIndiaSunday,
  judge,
  mechanicsOf,
  nextIndiaMidnight,
  recent,
  recommend,
  rng,
  skillOf,
  IllegalAction,
  type Action,
  type MissTag,
  type Pick as Choice,
  type Puzzle,
  type Round,
  type Tier,
  type Variant,
} from '@bhed/engine'
import { WORLDS, levelId, metaOf } from '@bhed/content'
import type { BlitzView, DailyView, Mode, ShadowReason, ShadowView } from '@bhed/contracts'
import { assemble, puzzleFingerprint, type Ask, unaided } from './boards.ts'
import type { Context } from './context.ts'
import { tx, type Db, type Tx } from './db.ts'
import { Problem } from './errors.ts'
import { campaignRun, createRun, lockUser, newPuzzleId, openRun, toView, type RunRow } from './play.ts'
import { sha } from './secrets.ts'
import type { RunView } from '@bhed/contracts'

const DISCOVER = (m: string): string => `${m.slice(0, 1)}${String(Number(m.slice(1)) * 5 - 4).padStart(2, '0')}`
const tierOf = (m: string): Tier => metaOf(DISCOVER(m))?.tier ?? 0
/** Quick boards for the clock modes: small, readable at a glance and solvable in a few moves. */
export const QUICK = ['G01', 'G02', 'G04', 'G05', 'N01', 'N07', 'P01', 'P02', 'D01', 'D02', 'T01', 'M02'] as const

/** Mechanics whose first level this player has cleared. The opening mechanic is always available. */
async function learned(t: Tx | Db, userId: string): Promise<string[]> {
  const r = await t.query<{ level: string }>('SELECT level FROM campaign_progress WHERE user_id=$1 AND stars>0', [userId])
  const cleared = new Set(r.rows.map((x) => x.level))
  return SKILLS.flatMap(mechanicsOf).filter((m) => m === 'G01' || cleared.has(DISCOVER(m)))
}
/** The mix draws on any world, so it waits for all seven final bosses. */
async function finished(t: Tx | Db, userId: string): Promise<boolean> {
  const finals = WORLDS.map((w) => levelId(w, 50))
  const r = await t.query('SELECT 1 FROM campaign_progress WHERE user_id=$1 AND stars>0 AND level = ANY($2)', [userId, finals])
  return r.rowCount === finals.length
}
async function rounds(cx: Context, t: Tx | Db, userId: string): Promise<{ rounds: Round[]; turn: number }> {
  const u = (
    await t.query<{ shadow_since: Date; shadow_turn: number }>('SELECT shadow_since, shadow_turn FROM users WHERE id=$1', [userId])
  ).rows[0]
  if (!u) throw new Problem('expired')
  const since = new Date(Math.max(u.shadow_since.getTime(), cx.now() - 30 * 86_400_000))
  // G01 is the guided first round, so it is never used as evidence.
  const r = await t.query<{
    id: string
    skill: string
    mechanic: string
    outcome: 'clear' | 'miss'
    hints: number
    tag: string | null
    created_at: Date
  }>(
    "SELECT id, skill, mechanic, outcome, hints, tag, created_at FROM attempts WHERE user_id=$1 AND created_at > $2 AND puzzle_id <> 'G01' ORDER BY created_at DESC, id DESC LIMIT 400",
    [userId, since],
  )
  return {
    turn: u.shadow_turn,
    rounds: r.rows.map((x) => ({
      id: x.id,
      skill: skillOf(x.mechanic),
      mechanic: x.mechanic,
      outcome: x.outcome,
      hints: x.hints,
      at: x.created_at.getTime(),
      ...(x.tag ? { tag: x.tag as MissTag } : {}),
    })),
  }
}
const avoidFor = async (t: Tx | Db, userId: string): Promise<string[]> =>
  (
    await t.query<{ fingerprint: string }>(
      "SELECT fingerprint FROM runs WHERE user_id=$1 AND mode <> 'campaign' ORDER BY created_at DESC LIMIT 20",
      [userId],
    )
  ).rows.flatMap((x) => x.fingerprint.split('+'))

async function explain(t: Tx | Db, userId: string, p: Choice): Promise<ShadowReason> {
  const row = p.because
    ? (
        await t.query<{ actions: Action[]; phase: number; puzzle: Puzzle | null }>(
          'SELECT a.actions, a.phase, r.puzzle FROM attempts a LEFT JOIN runs r ON r.id=a.run_id WHERE a.user_id=$1 AND a.id=$2',
          [userId, p.because.id],
        )
      ).rows[0]
    : undefined
  return {
    reason: p.reason,
    skill: p.skill,
    count: p.count,
    tag: p.because?.tag ?? null,
    past: row?.puzzle ? { puzzle: row.puzzle, phase: row.phase, actions: row.actions } : null,
  }
}
/** Which board answers a recommendation. Shared by signed-in play and guest practice. */
function shadowAsk(p: Choice, open: readonly string[], rs: readonly Round[], now: number, seed: string, avoid: readonly string[]): Ask {
  const pool = mechanicsOf(p.skill).filter((m) => open.includes(m))
  const m = p.because?.mechanic ?? rng(seed).pick(pool.length ? pool : ['G01'])
  const base = tierOf(m)
  return {
    m,
    tier: adaptTier(recent(rs, p.skill, now), base, Math.min(4, base + 1)) as Tier,
    v: p.reason === 'miss' ? 'T' : 'R',
    seed,
    avoid,
  }
}
const endlessAsk = (m: string, rs: readonly Round[], seed: string, avoid: readonly string[]): Ask => {
  const base = tierOf(m)
  return {
    m,
    tier: adaptTier(
      rs.filter((r) => r.mechanic === m),
      base,
      Math.min(4, base + 1),
    ) as Tier,
    v: rng(seed).pick<Variant>(['D', 'R', 'T', 'O']),
    seed,
    avoid,
  }
}
const MYSTERIES = ['U01', 'U02', 'U03', 'U05', 'U06', 'U07', 'U09'] as const
const mysteryAsks = (seed: string, avoid: readonly string[]): Ask[] => {
  const r = rng(seed)
  const m = r.pick(MYSTERIES)
  return [
    { m, tier: 0, v: 'D', seed: `${seed}/1`, avoid },
    { m, tier: tierOf(m), v: 'R', seed: `${seed}/2`, avoid },
  ]
}

export interface OpenInput {
  readonly mode: Mode
  readonly level?: string | undefined
  readonly slot?: number | undefined
  readonly day?: string | undefined
  readonly mechanic?: string | undefined
  readonly fresh?: boolean | undefined
}
/** Resumes the open round for a mode, or builds and pins a new one. Boards are made outside the transaction. */
export async function openMode(cx: Context, userId: string, b: OpenInput): Promise<RunView> {
  const { db } = cx
  if (b.mode === 'campaign') {
    const level = b.level
    if (!level) throw new Problem('malformed')
    return tx(db, async (t) => {
      await lockUser(t, userId)
      return toView(await campaignRun(t, cx, userId, level, b.fresh))
    })
  }
  if (b.mode === 'daily') {
    if (!b.slot) throw new Problem('malformed')
    const today = indiaDay(cx.now())
    const day = b.day ?? today
    const set = day === today ? await dailySet(cx, day) : await storedDaily(db, day)
    const puzzle = set?.[b.slot - 1]
    if (!puzzle) throw new Problem('missing')
    return start(cx, userId, b, { puzzle, day, slot: b.slot })
  }
  if (!b.fresh) {
    const had = await tx(db, async (t) => {
      await lockUser(t, userId)
      return openRun(t, userId, b.mode)
    })
    const wanted = b.mechanic === undefined || had?.puzzle.phases[0]?.m === b.mechanic
    if (had && wanted) return toView(had)
  }
  const seed = newPuzzleId(b.mode)
  const [open, avoid, seen] = await Promise.all([learned(db, userId), avoidFor(db, userId), rounds(cx, db, userId)])
  switch (b.mode) {
    case 'endless': {
      if (b.mechanic && !open.includes(b.mechanic)) throw new Problem('forbidden')
      const m = b.mechanic ?? rng(seed).pick(open)
      return start(cx, userId, b, { puzzle: await assemble(cx.boards, cx.levels, [endlessAsk(m, seen.rounds, seed, avoid)], seed) })
    }
    case 'mystery':
      return start(cx, userId, b, { puzzle: await assemble(cx.boards, cx.levels, mysteryAsks(seed, avoid), seed) })
    case 'shadow': {
      const pick = recommend(
        seen.rounds,
        cx.now(),
        seen.turn,
        SKILLS.filter((s) => mechanicsOf(s).some((m) => open.includes(m))),
      )
      const reason = await explain(db, userId, pick)
      const puzzle = await assemble(cx.boards, cx.levels, [shadowAsk(pick, open, seen.rounds, cx.now(), seed, avoid)], seed)
      return start(cx, userId, b, { puzzle, reason }, true)
    }
    case 'weekly': {
      const week = indiaSunday(cx.now())
      const kept = (await db.query<{ puzzle: Puzzle }>('SELECT puzzle FROM shadow_weeks WHERE user_id=$1 AND week=$2', [userId, week]))
        .rows[0]?.puzzle
      if (!kept && !isIndiaSunday(cx.now())) throw new Problem('forbidden')
      const puzzle = kept ?? (await assemble(cx.boards, cx.levels, weeklyAsks(seen.rounds, open, cx.now(), seed, avoid), `weekly-${week}`))
      return tx(db, async (t) => {
        await lockUser(t, userId)
        await t.query('INSERT INTO shadow_weeks (user_id, week, puzzle) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
          userId,
          week,
          JSON.stringify(puzzle),
        ])
        const pinned =
          (await t.query<{ puzzle: Puzzle }>('SELECT puzzle FROM shadow_weeks WHERE user_id=$1 AND week=$2', [userId, week])).rows[0]
            ?.puzzle ?? puzzle
        return toView(
          (await openRun(t, userId, 'weekly', pinned.id)) ?? (await createRun(t, cx, userId, { mode: 'weekly', puzzle: pinned, week })),
        )
      })
    }
    case 'mix': {
      if (!(await finished(db, userId))) throw new Problem('forbidden')
      const r = rng(seed)
      const asks = r
        .shuffle(WORLDS)
        .slice(0, 3)
        .map((w, i): Ask => {
          const m = r.pick(open.filter((x) => x.startsWith(w)))
          return { m, tier: tierOf(m), v: r.pick<Variant>(['R', 'T', 'O']), seed: `${seed}/${i}`, avoid }
        })
      return start(cx, userId, b, { puzzle: await assemble(cx.boards, cx.levels, asks, seed) })
    }
  }
}
function start(
  cx: Context,
  userId: string,
  b: OpenInput,
  n: { puzzle: Puzzle; day?: string; slot?: number; reason?: ShadowReason },
  turn = false,
): Promise<RunView> {
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    // Another tab may have opened the same round while the board was being made.
    const had = b.fresh ? null : await openRun(t, userId, b.mode, n.day ? n.puzzle.id : undefined)
    if (had && (n.day || had.puzzle.phases[0]?.m === n.puzzle.phases[0]?.m)) return toView(had)
    if (!n.day) await t.query("UPDATE runs SET status='abandoned' WHERE user_id=$1 AND mode=$2 AND status='open'", [userId, b.mode])
    if (turn) await t.query('UPDATE users SET shadow_turn=shadow_turn+1 WHERE id=$1', [userId])
    return toView(await createRun(t, cx, userId, { mode: b.mode, ...n }))
  })
}

/** Three stages from what caught this player most, topped up with other learned mechanics. */
function weeklyAsks(rs: readonly Round[], open: readonly string[], now: number, seed: string, avoid: readonly string[]): Ask[] {
  const r = rng(seed)
  const caught = [...new Set(rs.filter((x) => x.outcome === 'miss' && now - x.at <= 30 * 86_400_000).map((x) => x.mechanic))]
  const pool = [...new Set([...caught, ...r.shuffle(open)])].slice(0, 3)
  return Array.from({ length: 3 }, (_, i): Ask => {
    const m = pool[i % pool.length] ?? 'G01'
    return { m, tier: tierOf(m), v: (['R', 'T', 'O'] as const)[i] ?? 'R', seed: `${seed}/${i}`, avoid }
  })
}
export async function shadowView(cx: Context, userId: string): Promise<ShadowView> {
  const now = cx.now()
  const week = indiaSunday(now)
  const [open, seen, kept, done, mix, run] = await Promise.all([
    learned(cx.db, userId),
    rounds(cx, cx.db, userId),
    cx.db.query('SELECT 1 FROM shadow_weeks WHERE user_id=$1 AND week=$2', [userId, week]),
    cx.db.query("SELECT 1 FROM rewards WHERE user_id=$1 AND type='weekly' AND scope=$2", [userId, week]),
    finished(cx.db, userId),
    cx.db.query<RunRow>(
      "SELECT * FROM runs WHERE user_id=$1 AND mode='shadow' AND status='open' AND engine_version=$2 ORDER BY updated_at DESC LIMIT 1",
      [userId, ENGINE_VERSION],
    ),
  ])
  // An open board keeps the reason it was chosen for, even if new misses arrive.
  const pick =
    run.rows[0]?.reason ??
    (await explain(
      cx.db,
      userId,
      recommend(
        seen.rounds,
        now,
        seen.turn,
        SKILLS.filter((s) => mechanicsOf(s).some((m) => open.includes(m))),
      ),
    ))
  return { pick, weekly: { open: isIndiaSunday(now) || !!kept.rowCount, week, done: !!done.rowCount }, mix }
}
export async function resetShadow(cx: Context, userId: string): Promise<void> {
  await tx(cx.db, async (t) => {
    await lockUser(t, userId)
    await t.query('UPDATE users SET shadow_since=$2, shadow_turn=0 WHERE id=$1', [userId, new Date(cx.now())])
    await t.query("UPDATE runs SET status='abandoned', reason=NULL WHERE user_id=$1 AND mode='shadow'", [userId])
    await t.query('DELETE FROM skill_history WHERE user_id=$1', [userId])
  })
}

// ---------------------------------------------------------------- daily

const DAILY_TIERS: readonly Tier[] = [0, 1, 1, 2, 3]
const DAILY_TWISTS: readonly Variant[] = ['D', 'R', 'T', 'O', 'T']
function dailyAsks(day: string): Ask[] {
  const r = rng(`daily/${day}`)
  return r
    .shuffle(WORLDS)
    .slice(0, 5)
    .map((w, i): Ask => {
      const tier = DAILY_TIERS[i] ?? 0
      const arc = Math.min(10, tier * 2 + r.int(1, 2))
      return { m: `${w}${String(arc).padStart(2, '0')}`, tier, v: DAILY_TWISTS[i] ?? 'R', seed: `daily/${day}/${i + 1}` }
    })
}
async function storedDaily(db: Db | Tx, day: string): Promise<Puzzle[] | null> {
  const r = await db.query<{ puzzle: Puzzle }>('SELECT puzzle FROM daily_sets WHERE day=$1 ORDER BY slot', [day])
  return r.rows.length === 5 ? r.rows.map((x) => x.puzzle) : null
}
const making = new WeakMap<Context, Map<string, Promise<Puzzle[]>>>()
/** The set is written once, before anyone plays it. Later reads always return the stored rows. */
async function dailySet(cx: Context, day: string): Promise<Puzzle[]> {
  const had = await storedDaily(cx.db, day)
  if (had) return had
  const mine = making.get(cx) ?? new Map<string, Promise<Puzzle[]>>()
  making.set(cx, mine)
  const going = mine.get(day)
  if (going) return going
  const job = (async () => {
    const puzzles = await Promise.all(dailyAsks(day).map((a, i) => assemble(cx.boards, cx.levels, [a], `daily-${day}-${i + 1}`)))
    return tx(cx.db, async (t) => {
      await t.query('SELECT pg_advisory_xact_lock(727434)')
      for (const [i, p] of puzzles.entries())
        await t.query('INSERT INTO daily_sets (day, slot, puzzle, engine_version, hash) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [
          day,
          i + 1,
          JSON.stringify(p),
          ENGINE_VERSION,
          sha(puzzleFingerprint(p)),
        ])
      return (await storedDaily(t, day)) ?? puzzles
    })
  })()
  mine.set(day, job)
  try {
    return await job
  } finally {
    mine.delete(day)
  }
}
export async function dailyView(cx: Context, userId: string | null): Promise<DailyView> {
  const now = cx.now()
  const day = indiaDay(now)
  const puzzles = await dailySet(cx, day)
  const solved = userId
    ? (
        await cx.db.query<{ slot: number }>('SELECT slot FROM daily_solves WHERE user_id=$1 AND day=$2 ORDER BY slot', [userId, day])
      ).rows.map((r) => r.slot)
    : []
  return { day, endsAt: nextIndiaMidnight(now), serverTime: now, puzzles, solved, complete: solved.length === 5 }
}

/** Seeded practice for guests. The same seed always returns the same board, and nothing is stored. */
export async function practice(
  cx: Context,
  q: { mode: 'endless' | 'shadow' | 'mystery' | 'blitz'; mechanic?: string | undefined; tier: number; seed: string },
): Promise<Puzzle> {
  const id = `${q.mode}-${q.seed}`
  if (q.mode === 'mystery') return assemble(cx.boards, cx.levels, mysteryAsks(id, []), id)
  if (q.mode === 'blitz') return quick(cx, id)
  const m = q.mechanic ?? 'G01'
  return assemble(
    cx.boards,
    cx.levels,
    [
      {
        m,
        tier: Math.min(q.tier, tierOf(m) + 1) as Tier,
        v: q.mode === 'shadow' ? 'T' : rng(id).pick<Variant>(['D', 'R', 'T', 'O']),
        seed: id,
      },
    ],
    id,
  )
}

// ---------------------------------------------------------------- blitz

export const quick = (
  cx: Pick<Context, 'boards' | 'levels'>,
  seed: string,
  tier: Tier = 0,
  m: string = rng(seed).pick(QUICK),
): Promise<Puzzle> => assemble(cx.boards, cx.levels, [{ m, tier, v: rng(`${seed}/v`).pick<Variant>(['D', 'R']), seed }], seed).then(unaided)
const BLITZ_LEAD = 3_000
const BLITZ_LENGTH = 60_000
interface BlitzRow {
  id: string
  starts_at: Date
  ends_at: Date
  idx: number
  score: number
  puzzle: Puzzle
  over: boolean
}
const blitzBest = async (t: Tx | Db, userId: string): Promise<number> =>
  (await t.query<{ value: number }>("SELECT value FROM bests WHERE user_id=$1 AND kind='blitz'", [userId])).rows[0]?.value ?? 0
const blitzView = (r: BlitzRow, now: number, best: number, correct: boolean | null): BlitzView => {
  const over = r.over || now >= r.ends_at.getTime()
  // The first board stays hidden until the clock starts.
  return {
    id: r.id,
    startsAt: r.starts_at.getTime(),
    endsAt: r.ends_at.getTime(),
    serverTime: now,
    index: r.idx,
    score: r.score,
    puzzle: over || now < r.starts_at.getTime() ? null : r.puzzle,
    over,
    best,
    correct,
  }
}
export async function startBlitz(cx: Context, userId: string): Promise<BlitzView> {
  const puzzle = await quick(cx, newPuzzleId('blitz'))
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    await t.query('UPDATE blitz SET over=true WHERE user_id=$1 AND NOT over', [userId])
    const from = cx.now() + BLITZ_LEAD
    const r = await t.query<BlitzRow>('INSERT INTO blitz (user_id, starts_at, ends_at, puzzle) VALUES ($1,$2,$3,$4) RETURNING *', [
      userId,
      new Date(from),
      new Date(from + BLITZ_LENGTH),
      JSON.stringify(puzzle),
    ])
    return blitzView(r.rows[0] as BlitzRow, cx.now(), await blitzBest(t, userId), null)
  })
}
export async function readBlitz(cx: Context, userId: string, id: string): Promise<BlitzView> {
  const r = (await cx.db.query<BlitzRow>('SELECT * FROM blitz WHERE id=$1 AND user_id=$2', [id, userId])).rows[0]
  if (!r) throw new Problem('missing')
  return blitzView(r, cx.now(), await blitzBest(cx.db, userId), null)
}
export async function answerBlitz(
  cx: Context,
  userId: string,
  id: string,
  b: { index: number; actions: readonly Action[] | null },
): Promise<BlitzView> {
  const next = await quick(cx, newPuzzleId('blitz'))
  return tx(cx.db, async (t) => {
    await lockUser(t, userId)
    const r = (await t.query<BlitzRow>('SELECT * FROM blitz WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, userId])).rows[0]
    if (!r) throw new Problem('missing')
    const now = cx.now()
    // A repeated or late answer changes nothing. The caller just gets the current position.
    if (r.over || now >= r.ends_at.getTime() || now < r.starts_at.getTime() || b.index !== r.idx)
      return blitzView(r, now, await blitzBest(t, userId), null)
    let correct = false
    if (b.actions) {
      try {
        correct = judge(r.puzzle, b.actions).outcome === 'clear'
      } catch (e) {
        if (e instanceof IllegalAction) throw new Problem('illegal')
        throw e
      }
    }
    const after = (
      await t.query<BlitzRow>('UPDATE blitz SET idx=idx+1, score=score+$2, puzzle=$3 WHERE id=$1 RETURNING *', [
        id,
        correct ? 1 : 0,
        JSON.stringify(next),
      ])
    ).rows[0] as BlitzRow
    if (correct)
      await t.query(
        "INSERT INTO bests (user_id, kind, value) VALUES ($1,'blitz',$2) ON CONFLICT (user_id, kind) DO UPDATE SET value=GREATEST(bests.value, EXCLUDED.value)",
        [userId, after.score],
      )
    return blitzView(after, now, await blitzBest(t, userId), b.actions ? correct : null)
  })
}
