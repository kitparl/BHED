import type { Context } from './context.ts'

/** Bounded retention. Progress, rewards and summary counts are never touched here. */
export async function cleanup(cx: Pick<Context, 'db' | 'now'>): Promise<void> {
  const now = new Date(cx.now())
  const old = (days: number): Date => new Date(cx.now() - days * 86_400_000)
  await cx.db.query('DELETE FROM sessions WHERE expires_at < $1 OR revoked_at < $1', [now])
  await cx.db.query('DELETE FROM operations WHERE expires_at < $1', [now])
  await cx.db.query('DELETE FROM rooms WHERE expires_at < $1', [old(1)])
  await cx.db.query('DELETE FROM blitz WHERE ends_at < $1', [old(7)])
  await cx.db.query('DELETE FROM invites WHERE expires_at < $1', [old(30)])
  await cx.db.query("DELETE FROM runs WHERE expires_at < $1 AND status <> 'open'", [now])
  // Shadow looks back 30 days. After 90 only the result of a round is kept, not its moves.
  await cx.db.query("UPDATE attempts SET actions='[]' WHERE created_at < $1 AND actions <> '[]'", [old(90)])
}
