import { randomUUID } from 'node:crypto'
import type { WebSocket } from '@fastify/websocket'
import type { RawData } from 'ws'
import { judge, rng, type Puzzle, type Tier } from '@bhed/engine'
import { socketMessage, type RoomTicket } from '@bhed/contracts'
import type { Session } from './account.ts'
import type { Context } from './context.ts'
import { tx } from './db.ts'
import { ROUNDS, newRoom, reduce, viewFor, wakeAt, type DuelEvent, type Room } from './duel.ts'
import { Problem } from './errors.ts'
import { QUICK, quick } from './modes.ts'
import { keyed, newCode } from './secrets.ts'

const ROOM_LIFE = 2 * 3_600_000
const BEAT = 15_000
interface Peer {
  readonly ws: WebSocket
  readonly userId: string
  readonly tokenHash: string
  room: string | null
  alive: boolean
  frames: number
}
interface Live {
  room: Room
  timer: NodeJS.Timeout | null
  queue: Promise<unknown>
  seen: Set<string>
}

/** One process owns every open room. Each change is written before anyone is told about it. */
const textOf = (raw: RawData): string =>
  (Array.isArray(raw) ? Buffer.concat(raw) : raw instanceof ArrayBuffer ? Buffer.from(raw) : raw).toString('utf8')
export class Hub {
  private readonly rooms = new Map<string, Live>()
  private readonly peers = new Set<Peer>()
  private readonly beat: NodeJS.Timeout
  private readonly cx: Context
  constructor(cx: Context, beat = BEAT) {
    this.cx = cx
    this.beat = setInterval(() => this.heartbeat(), beat)
    this.beat.unref()
  }
  close(): void {
    clearInterval(this.beat)
    for (const l of this.rooms.values()) if (l.timer) clearTimeout(l.timer)
    for (const p of this.peers) p.ws.close(1001)
  }
  /** Signing out also ends that session's sockets. */
  dropSession(tokenHash: string): void {
    for (const p of this.peers) if (p.tokenHash === tokenHash) p.ws.close(4401)
  }
  dropUser(userId: string): void {
    for (const p of this.peers) if (p.userId === userId) p.ws.close(4401)
  }

  async create(s: Session): Promise<RoomTicket> {
    const { cx } = this
    const open = await cx.db.query<{ n: string }>(
      'SELECT count(*) AS n FROM rooms r JOIN room_members m ON m.room_id=r.id WHERE m.user_id=$1 AND r.expires_at > $2',
      [s.userId, new Date(cx.now())],
    )
    if (Number(open.rows[0]?.n) >= 8) throw new Problem('slow', { n: 600 })
    const code = newCode(6)
    const expiresAt = cx.now() + ROOM_LIFE
    const room = await tx(cx.db, async (t) => {
      const r = await t.query<{ id: string }>('INSERT INTO rooms (code_hash, state, seq, expires_at) VALUES ($1,$2,1,$3) RETURNING id', [
        keyed(cx.secret, code),
        JSON.stringify(newRoom(s.userId, s.handle)),
        new Date(expiresAt),
      ])
      const id = r.rows[0]?.id ?? ''
      await t.query('INSERT INTO room_members (room_id, user_id, seat) VALUES ($1,$2,0)', [id, s.userId])
      return id
    })
    return { room, code, expiresAt }
  }
  async join(s: Session, code: string): Promise<RoomTicket> {
    const { cx } = this
    const r = (
      await cx.db.query<{ id: string; expires_at: Date }>('SELECT id, expires_at FROM rooms WHERE code_hash=$1 AND expires_at > $2', [
        keyed(cx.secret, code),
        new Date(cx.now()),
      ])
    ).rows[0]
    if (!r) throw new Problem('missing')
    await this.change(r.id, async (room) => {
      if (room.phase === 'closed') throw new Problem('missing')
      if (room.seats.some((x) => x.id === s.userId)) return room
      if (room.seats.length > 1) throw new Problem('full')
      await cx.db.query('INSERT INTO room_members (room_id, user_id, seat) VALUES ($1,$2,1) ON CONFLICT DO NOTHING', [r.id, s.userId])
      return reduce(room, { t: 'join', id: s.userId, name: s.handle }, cx.now())
    })
    return { room: r.id, code: null, expiresAt: r.expires_at.getTime() }
  }
  async view(s: Session, id: string): Promise<ReturnType<typeof viewFor>> {
    const l = await this.load(id)
    const v = l ? viewFor(l.room, id, s.userId, this.cx.now()) : null
    if (!v) throw new Problem('missing')
    return v
  }

  attach(ws: WebSocket, s: Session): void {
    const p: Peer = { ws, userId: s.userId, tokenHash: s.tokenHash, room: null, alive: true, frames: 0 }
    this.peers.add(p)
    ws.on('pong', () => {
      p.alive = true
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      this.peers.delete(p)
      const { room } = p
      // A second tab in the same room keeps the player online.
      if (room && ![...this.peers].some((q) => q.userId === p.userId && q.room === room))
        void this.event(room, { t: 'offline', id: p.userId }).catch(() => undefined)
    })
    ws.on('message', (raw) => {
      if (++p.frames > 120) {
        ws.close(4429)
        return
      }
      void this.receive(p, textOf(raw)).catch((e: unknown) => {
        this.send(p, { t: 'error', code: e instanceof Problem ? e.code : 'generic' })
      })
    })
  }
  private heartbeat(): void {
    for (const p of this.peers) {
      p.frames = 0
      if (!p.alive) {
        p.ws.terminate()
        continue
      }
      p.alive = false
      p.ws.ping()
    }
    void this.recheck().catch(() => undefined)
  }
  /** An operator can end sessions from another process, so open sockets are checked again on every beat. */
  async recheck(): Promise<void> {
    if (!this.peers.size) return
    const live = await this.cx.db.query<{ token_hash: string }>(
      'SELECT token_hash FROM sessions WHERE token_hash = ANY($1) AND revoked_at IS NULL AND expires_at > $2',
      [[...this.peers].map((p) => p.tokenHash), new Date(this.cx.now())],
    )
    const ok = new Set(live.rows.map((r) => r.token_hash))
    for (const p of this.peers) if (!ok.has(p.tokenHash)) p.ws.close(4401)
  }
  private send(p: Peer, x: unknown): void {
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify(x))
  }
  private async receive(p: Peer, raw: string): Promise<void> {
    let json: unknown
    try {
      json = JSON.parse(raw)
    } catch {
      throw new Problem('malformed')
    }
    const parsed = socketMessage.safeParse(json)
    if (!parsed.success) throw new Problem('malformed')
    const m = parsed.data
    if (m.t === 'ping') {
      this.send(p, { t: 'pong', serverTime: this.cx.now() })
      return
    }
    if (m.t === 'room') {
      const l = await this.load(m.room)
      if (!l?.room.seats.some((x) => x.id === p.userId)) throw new Problem('missing')
      p.room = m.room
      await this.event(m.room, { t: 'online', id: p.userId })
      this.show(p, m.room, l.room)
      return
    }
    const { room } = p
    if (!room) throw new Problem('missing')
    if (m.t === 'sync') {
      await this.event(room, { t: 'tick' })
      const l = await this.load(room)
      if (l) this.show(p, room, l.room)
      return
    }
    if (m.t === 'leave') {
      await this.event(room, { t: 'leave', id: p.userId })
      return
    }
    if (m.t === 'ready') {
      // Decided inside the queue: two people pressing Ready together must still start the game.
      await this.change(room, async (r) => {
        const starts = r.seats.length === 2 && r.seats.every((x) => x.id === p.userId || x.ready)
        return reduce(r, { t: 'ready', id: p.userId, puzzles: starts ? await this.puzzles() : [] }, this.cx.now())
      })
      return
    }
    await this.change(room, (r, l) => {
      const puzzle = r.puzzles[m.round]
      // An answer sent twice, early, late or for another round changes nothing.
      if (!puzzle || r.phase !== 'round' || m.round !== r.round || l.seen.has(m.op)) return Promise.resolve(r)
      let clear: boolean
      try {
        const v = judge(puzzle, m.actions)
        if (v.outcome === 'open') throw new Problem('illegal')
        clear = v.outcome === 'clear'
      } catch {
        throw new Problem('illegal')
      }
      l.seen.add(m.op)
      return Promise.resolve(reduce(r, { t: 'answer', id: p.userId, round: m.round, clear }, this.cx.now()))
    })
  }
  private async puzzles(): Promise<Puzzle[]> {
    const seed = randomUUID()
    const order = rng(seed).shuffle(QUICK)
    return Promise.all(Array.from({ length: ROUNDS }, (_, i) => quick(this.cx, `duel-${seed}-${i}`, Math.min(1, i) as Tier, order[i])))
  }
  private show(p: Peer, id: string, room: Room): void {
    const v = viewFor(room, id, p.userId, this.cx.now())
    if (v) this.send(p, v)
  }

  private event(id: string, e: DuelEvent): Promise<void> {
    return this.change(id, (r) => Promise.resolve(reduce(r, e, this.cx.now())))
  }
  private async load(id: string): Promise<Live | null> {
    const had = this.rooms.get(id)
    if (had) return had
    const r = (
      await this.cx.db.query<{ state: Room }>('SELECT state FROM rooms WHERE id=$1 AND expires_at > $2', [id, new Date(this.cx.now())])
    ).rows[0]
    const again = this.rooms.get(id)
    if (again) return again
    if (!r) return null
    // After a restart nobody is connected yet, so everyone starts inside the grace period.
    const now = this.cx.now()
    const l: Live = {
      room: { ...r.state, seats: r.state.seats.map((s) => ({ ...s, lostAt: s.lostAt ?? now })) },
      timer: null,
      queue: Promise.resolve(),
      seen: new Set(),
    }
    this.rooms.set(id, l)
    this.wake(id, l)
    return l
  }
  /** Changes to one room run strictly one after another. */
  private async change(id: string, work: (r: Room, l: Live) => Promise<Room>): Promise<void> {
    const l = await this.load(id)
    if (!l) throw new Problem('missing')
    const job = l.queue.then(async () => {
      const before = l.room
      const after = await work(before, l)
      if (after !== before) {
        await this.persist(id, before, after)
        l.room = after
      }
      if (after !== before) for (const p of this.peers) if (p.room === id) this.show(p, id, after)
      this.wake(id, l)
      if (after.phase === 'closed') {
        if (l.timer) clearTimeout(l.timer)
        this.rooms.delete(id)
      }
    })
    l.queue = job.catch(() => undefined)
    await job
  }
  private async persist(id: string, before: Room, after: Room): Promise<void> {
    await tx(this.cx.db, async (t) => {
      await t.query('UPDATE rooms SET state=$2, seq=$3, expires_at=CASE WHEN $4 THEN $5 ELSE expires_at END WHERE id=$1', [
        id,
        JSON.stringify(after),
        after.seq,
        after.phase === 'closed',
        new Date(this.cx.now()),
      ])
      if (after.results.length > before.results.length || (after.game !== before.game && after.results.length)) {
        const round = (after.game - 1) * ROUNDS + after.results.length - 1
        for (const s of after.seats)
          await t.query(
            'INSERT INTO round_results (room_id, round, user_id, solved, misses) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
            [id, round, s.id, s.solvedNow, s.missesNow],
          )
      }
    })
  }
  private wake(id: string, l: Live): void {
    if (l.timer) clearTimeout(l.timer)
    l.timer = null
    const at = wakeAt(l.room)
    if (at !== null) {
      l.timer = setTimeout(() => void this.event(id, { t: 'tick' }).catch(() => undefined), Math.max(5, at - this.cx.now()))
      l.timer.unref()
    }
    // Forget idle rooms. They load again from the database when somebody returns.
    else if (![...this.peers].some((p) => p.room === id)) this.rooms.delete(id)
  }
}
