/** A minimal player that talks to a running server over the network, the way a browser would. */
import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'
import { ENGINE_VERSION, type Action } from '@bhed/engine'

interface Reply<T> {
  readonly status: number
  readonly body: T
}
export class Player {
  private readonly base: string
  private readonly origin: string
  private cookie = ''
  private csrf = ''
  constructor(base: string, origin: string) {
    this.base = base
    this.origin = origin
  }
  async send<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const r = await fetch(`${this.base}/api/v1${path}`, {
      method,
      signal: AbortSignal.timeout(10_000),
      headers: {
        origin: this.origin,
        cookie: this.cookie,
        'x-csrf-token': this.csrf,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const set = r.headers.getSetCookie()[0]
    if (set) this.cookie = set.split(';')[0] ?? ''
    return { status: r.status, body: (await r.json()) as T }
  }
  /** Signs up with an invitation, or signs in when there is none. */
  async enter(handle: string, password: string, invite?: string): Promise<number> {
    const r = invite
      ? await this.send('POST', '/register', { handle, password, invite, locale: 'en' })
      : await this.send('POST', '/login', { handle, password })
    if (r.status < 300) this.csrf = (await this.send<{ csrf: string }>('GET', '/me')).body.csrf
    return r.status
  }
  attempt<T>(path: string, version: number, actions: readonly Action[], key: string = randomUUID()): Promise<Reply<T>> {
    const body = { engineVersion: ENGINE_VERSION, version, phase: 0, hints: 0, actions }
    return this.send<T>('POST', path, body, { 'idempotency-key': key })
  }
  /** Opens the live socket, enters a room and resolves with the first room message. */
  async live(room: string): Promise<{ ws: WebSocket; first: Record<string, unknown> }> {
    const ws = new WebSocket(`${this.base.replace(/^http/, 'ws')}/api/v1/live`, { headers: { cookie: this.cookie, origin: this.origin } })
    const first = await new Promise<Record<string, unknown>>((ok, no) => {
      const timer = setTimeout(() => {
        no(new Error('The room did not answer'))
      }, 10_000)
      ws.once('error', no)
      ws.once('open', () => {
        ws.send(JSON.stringify({ t: 'room', room }))
      })
      ws.once('message', (raw: Buffer) => {
        clearTimeout(timer)
        ok(JSON.parse(raw.toString('utf8')) as Record<string, unknown>)
      })
    })
    return { ws, first }
  }
}
