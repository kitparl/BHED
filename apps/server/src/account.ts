import { XP, rankOf } from '@bhed/content'
import type { Me, Preferences, Stats } from '@bhed/contracts'
import type { Context } from './context.ts'
import { tx, type Db, type Tx } from './db.ts'
import { Problem } from './errors.ts'
import { checkPassword, hashPassword, keyed, newCode, newToken } from './secrets.ts'

export const SESSION_DAYS = 30
export interface Session {
  readonly userId: string
  readonly handle: string
  readonly csrf: string
  readonly tokenHash: string
}
interface PrefRow {
  revision: number
  locale: Preferences['locale']
  reduced_motion: boolean
  contrast: boolean
  haptics: boolean
  tutorial_done: boolean
  last_mode: string
}

async function openSession(t: Tx | Db, cx: Context, userId: string): Promise<string> {
  const token = newToken()
  await t.query('INSERT INTO sessions (token_hash, user_id, csrf, created_at, last_used, expires_at) VALUES ($1,$2,$3,$4,$4,$5)', [
    keyed(cx.secret, token),
    userId,
    newToken(),
    new Date(cx.now()),
    new Date(cx.now() + SESSION_DAYS * 86_400_000),
  ])
  return token
}
export async function register(
  cx: Context,
  b: { handle: string; password: string; invite: string; locale: Preferences['locale'] },
): Promise<string> {
  const hash = await hashPassword(b.password)
  return tx(cx.db, async (t) => {
    const invite = await t.query('SELECT 1 FROM invites WHERE code_hash=$1 AND consumed_at IS NULL AND expires_at > $2 FOR UPDATE', [
      keyed(cx.secret, b.invite.toUpperCase()),
      new Date(cx.now()),
    ])
    // The same answer for a bad code and a taken name, so neither can be probed.
    if (!invite.rowCount) throw new Problem('signup')
    const u = await t.query<{ id: string }>(
      'INSERT INTO users (handle, handle_key, password_hash) VALUES ($1, lower($1), $2) ON CONFLICT (handle_key) DO NOTHING RETURNING id',
      [b.handle, hash],
    )
    const id = u.rows[0]?.id
    if (!id) throw new Problem('signup')
    await t.query('INSERT INTO preferences (user_id, locale) VALUES ($1,$2)', [id, b.locale])
    await t.query('UPDATE invites SET consumed_at=$2, consumed_by=$3 WHERE code_hash=$1', [
      keyed(cx.secret, b.invite.toUpperCase()),
      new Date(cx.now()),
      id,
    ])
    return openSession(t, cx, id)
  })
}
export async function login(cx: Context, b: { handle: string; password: string }): Promise<string> {
  const u = (
    await cx.db.query<{ id: string; password_hash: string }>('SELECT id, password_hash FROM users WHERE handle_key=lower($1)', [b.handle])
  ).rows[0]
  if (!(await checkPassword(u?.password_hash, b.password)) || !u) throw new Problem('credentials')
  return openSession(cx.db, cx, u.id)
}
export async function findSession(cx: Context, token: string | undefined): Promise<Session | null> {
  if (!token || token.length > 128) return null
  const h = keyed(cx.secret, token)
  const r = (
    await cx.db.query<{ user_id: string; csrf: string; handle: string; last_used: Date }>(
      'SELECT s.user_id, s.csrf, s.last_used, u.handle FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > $2',
      [h, new Date(cx.now())],
    )
  ).rows[0]
  if (!r) return null
  if (cx.now() - r.last_used.getTime() > 3_600_000)
    await cx.db.query('UPDATE sessions SET last_used=$2 WHERE token_hash=$1', [h, new Date(cx.now())])
  return { userId: r.user_id, handle: r.handle, csrf: r.csrf, tokenHash: h }
}
export const logout = async (cx: Context, s: Session): Promise<void> => {
  await cx.db.query('UPDATE sessions SET revoked_at=$2 WHERE token_hash=$1', [s.tokenHash, new Date(cx.now())])
}

const toPrefs = (r: PrefRow): Preferences => ({
  locale: r.locale,
  reducedMotion: r.reduced_motion,
  contrast: r.contrast,
  haptics: r.haptics,
  tutorialDone: r.tutorial_done,
  lastMode: r.last_mode,
})
export const xpOf = async (t: Tx | Db, userId: string): Promise<number> =>
  Number((await t.query<{ xp: string }>('SELECT coalesce(sum(amount),0) AS xp FROM rewards WHERE user_id=$1', [userId])).rows[0]?.xp ?? 0)

async function stats(cx: Context, id: string): Promise<Stats> {
  const [totals, miss, skills, bests, cleared] = await Promise.all([
    cx.db.query<{ rounds: string; hinted: string; first: string; a: string | null; b: string | null }>(
      "SELECT count(*) AS rounds, count(*) FILTER (WHERE hints>0) AS hinted, count(*) FILTER (WHERE first AND outcome='clear' AND hints=0) AS first, to_char(min(created_at) AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS a, to_char(max(created_at) AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS b FROM attempts WHERE user_id=$1",
      [id],
    ),
    cx.db.query<{ tag: string }>(
      'SELECT tag FROM attempts WHERE user_id=$1 AND tag IS NOT NULL GROUP BY tag ORDER BY count(*) DESC, tag LIMIT 1',
      [id],
    ),
    cx.db.query<{ skill: string; fresh: string; good: string }>(
      "SELECT skill, count(*) FILTER (WHERE first) AS fresh, count(*) FILTER (WHERE first AND outcome='clear' AND hints=0) AS good FROM attempts WHERE user_id=$1 GROUP BY skill ORDER BY skill",
      [id],
    ),
    cx.db.query<{ kind: string; value: number }>('SELECT kind, value FROM bests WHERE user_id=$1', [id]),
    cx.db.query<{ n: string }>('SELECT count(*) AS n FROM campaign_progress WHERE user_id=$1 AND stars>0', [id]),
  ])
  const t = totals.rows[0]
  const best = (k: string): number => bests.rows.find((b) => b.kind === k)?.value ?? 0
  return {
    rounds: Number(t?.rounds ?? 0),
    hinted: Number(t?.hinted ?? 0),
    firstTry: Number(t?.first ?? 0),
    from: t?.a ?? null,
    to: t?.b ?? null,
    cleared: Number(cleared.rows[0]?.n ?? 0),
    miss: miss.rows[0]?.tag ?? null,
    blitz: best('blitz'),
    endless: best('endless'),
    skills: skills.rows.map((r) => ({ skill: r.skill, fresh: Number(r.fresh), firstTry: Number(r.good) })),
  }
}
export async function me(cx: Context, s: Session): Promise<Me> {
  const [u, p, progress, xp, st] = await Promise.all([
    cx.db.query<{ revision: number }>('SELECT revision FROM users WHERE id=$1', [s.userId]),
    cx.db.query<PrefRow>('SELECT * FROM preferences WHERE user_id=$1', [s.userId]),
    cx.db.query<{ level: string; stars: number; attempts: number }>(
      'SELECT level, stars, attempts FROM campaign_progress WHERE user_id=$1 ORDER BY level',
      [s.userId],
    ),
    xpOf(cx.db, s.userId),
    stats(cx, s.userId),
  ])
  const prefs = p.rows[0]
  if (!prefs) throw new Problem('expired')
  return {
    handle: s.handle,
    csrf: s.csrf,
    xp,
    revision: u.rows[0]?.revision ?? 0,
    preferences: toPrefs(prefs),
    progress: progress.rows,
    stats: st,
    serverTime: cx.now(),
  }
}
export async function savePreferences(
  cx: Context,
  s: Session,
  patch: { [K in keyof Preferences]?: Preferences[K] | undefined },
): Promise<Preferences> {
  const r = await cx.db.query<PrefRow>(
    `UPDATE preferences SET revision=revision+1, locale=coalesce($2,locale), reduced_motion=coalesce($3,reduced_motion), contrast=coalesce($4,contrast),
    haptics=coalesce($5,haptics), tutorial_done=coalesce($6,tutorial_done), last_mode=coalesce($7,last_mode) WHERE user_id=$1 RETURNING *`,
    [
      s.userId,
      patch.locale ?? null,
      patch.reducedMotion ?? null,
      patch.contrast ?? null,
      patch.haptics ?? null,
      patch.tutorialDone ?? null,
      patch.lastMode ?? null,
    ],
  )
  const row = r.rows[0]
  if (!row) throw new Problem('expired')
  return toPrefs(row)
}
export async function exportAll(cx: Context, s: Session): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {
    format: 'bhed-export-1',
    handle: s.handle,
    exportedAt: new Date(cx.now()).toISOString(),
    xp: await xpOf(cx.db, s.userId),
    rank: rankOf(await xpOf(cx.db, s.userId)),
    xpRules: XP,
  }
  // Fixed table names, never input. Password hashes, sessions and room codes are left out.
  for (const table of [
    'preferences',
    'campaign_progress',
    'runs',
    'attempts',
    'rewards',
    'daily_solves',
    'skill_history',
    'shadow_weeks',
    'bests',
    'round_results',
  ]) {
    const rows = (await cx.db.query<Record<string, unknown>>(`SELECT * FROM ${table} WHERE user_id=$1 LIMIT 20000`, [s.userId])).rows
    out[table] = rows.map(({ user_id: _omit, ...r }) => r)
  }
  return out
}
export async function deleteAccount(cx: Context, s: Session, password: string): Promise<void> {
  const h = (await cx.db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id=$1', [s.userId])).rows[0]?.password_hash
  if (!(await checkPassword(h, password))) throw new Problem('credentials')
  await tx(cx.db, async (t) => {
    await t.query('DELETE FROM rooms WHERE id IN (SELECT room_id FROM room_members WHERE user_id=$1)', [s.userId])
    await t.query('DELETE FROM users WHERE id=$1', [s.userId])
  })
}

// ---------------------------------------------------------------- operator commands

export async function issueInvite(cx: Pick<Context, 'db' | 'now' | 'secret'>, hours = 72): Promise<{ code: string; expires: Date }> {
  const code = newCode(12)
  const expires = new Date(cx.now() + hours * 3_600_000)
  await cx.db.query('INSERT INTO invites (code_hash, expires_at) VALUES ($1,$2)', [keyed(cx.secret, code), expires])
  return { code, expires }
}
export async function resetPassword(cx: Pick<Context, 'db' | 'now'>, handle: string): Promise<string | null> {
  const password = newCode(16)
  const hash = await hashPassword(password)
  return tx(cx.db, async (t) => {
    const u = await t.query<{ id: string }>('UPDATE users SET password_hash=$2 WHERE handle_key=lower($1) RETURNING id', [handle, hash])
    if (!u.rows[0]) return null
    await t.query('UPDATE sessions SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [u.rows[0].id, new Date(cx.now())])
    return password
  })
}
