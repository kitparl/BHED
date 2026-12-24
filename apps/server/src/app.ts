import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import cookie from '@fastify/cookie'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import statics from '@fastify/static'
import websocket from '@fastify/websocket'
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { z } from 'zod'
import {
  API,
  attemptBody,
  blitzBody,
  deleteBody,
  draftBody,
  hintBody,
  importBody,
  joinBody,
  loginBody,
  practiceQuery,
  preferencesBody,
  registerBody,
  runBody,
  type ErrorCode,
  type ErrorEnvelope,
} from '@bhed/contracts'
import { ALL_IDS, metaOf, previousOf } from '@bhed/content'
import * as account from './account.ts'
import type { Config } from './config.ts'
import type { Context } from './context.ts'
import { ready } from './db.ts'
import { Problem } from './errors.ts'
import { Hub } from './live.ts'
import * as modes from './modes.ts'
import * as play from './play.ts'
import { sameText } from './secrets.ts'

const uuid = z.uuid()
const levelId = z.string().regex(/^[GNPDTMU]\d\d$/)
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw)
  if (!r.success) throw new Problem('malformed')
  return r.data
}
/** Slows guessing against one name, on top of the per-address limit. */
class Throttle {
  private readonly seen = new Map<string, { n: number; until: number }>()
  private readonly now: () => number
  private readonly max: number
  private readonly span: number
  constructor(now: () => number, max: number, span: number) {
    this.now = now
    this.max = max
    this.span = span
  }
  check(key: string): void {
    const e = this.seen.get(key)
    if (e && e.until > this.now() && e.n >= this.max) throw new Problem('slow', { n: Math.ceil((e.until - this.now()) / 1000) })
  }
  fail(key: string): void {
    if (this.seen.size > 5_000) for (const [k, v] of this.seen) if (v.until <= this.now()) this.seen.delete(k)
    const e = this.seen.get(key)
    this.seen.set(key, e && e.until > this.now() ? { ...e, n: e.n + 1 } : { n: 1, until: this.now() + this.span })
  }
  clear(key: string): void {
    this.seen.delete(key)
  }
}

export interface AppOptions {
  readonly cx: Context
  readonly config: Config
  readonly log?: boolean
  readonly limits?: boolean
  readonly beat?: number
}
export async function buildApp({ cx, config, log = false, limits = true, beat }: AppOptions): Promise<FastifyInstance> {
  const secure = config.origin.startsWith('https:')
  const cookieName = secure ? '__Host-bhed' : 'bhed'
  const app = Fastify({
    // The container port is bound to loopback, so exactly one trusted proxy sits in front of it.
    trustProxy: config.production ? (_address: string, hop: number) => hop === 0 : false,
    bodyLimit: 64 * 1024,
    genReqId: () => randomUUID(),
    requestTimeout: 15_000,
    // Only the route pattern is logged. Addresses, cookies, names and bodies never are.
    logger: log
      ? {
          level: 'info',
          base: { version: config.version },
          serializers: {
            req: (r: FastifyRequest) => ({ method: r.method, route: r.routeOptions.url ?? 'unmatched' }),
            res: (r: { statusCode?: number }) => ({ status: r.statusCode }),
            err: (e: Error) => ({ type: e.name, message: '', stack: '' }),
          },
        }
      : false,
  })
  const wsOrigin = config.origin.replace(/^http/, 'ws')
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", wsOrigin],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: 'same-origin' },
    frameguard: { action: 'deny' },
    hsts: secure ? { maxAge: 15_552_000, includeSubDomains: false } : false,
  })
  await app.register(cookie)
  await app.register(websocket, { options: { maxPayload: 32 * 1024 } })
  if (limits)
    await app.register(rateLimit, {
      global: true,
      max: 300,
      timeWindow: 60_000,
      skipOnError: true,
      allowList: (r) => r.url.startsWith('/health/') || !r.url.startsWith(API),
      errorResponseBuilder: (_r, c) => new Problem('slow', { n: Math.ceil(c.ttl / 1000) }),
    })
  const perMinute = (max: number): { config: object } => (limits ? { config: { rateLimit: { max, timeWindow: 60_000 } } } : { config: {} })

  const fail = (r: FastifyRequest, reply: FastifyReply, code: ErrorCode, status: number, params: Problem['params'] = {}): FastifyReply => {
    const body: ErrorEnvelope = { code, messageKey: `err.${code}`, params, requestId: r.id, retryable: status >= 500 || status === 429 }
    if (code === 'slow') reply.header('retry-after', String(params['n'] ?? 30))
    return reply.code(status).header('cache-control', 'no-store').send(body)
  }
  app.setErrorHandler((e: Error & { statusCode?: number; code?: string }, r, reply) => {
    if (e instanceof Problem) return fail(r, reply, e.code, e.status, e.params)
    const status = e.statusCode ?? 500
    if (status < 500) return fail(r, reply, 'malformed', status === 413 || status === 415 ? status : 400)
    r.log.error({ failure: e.name, dbCode: /^[0-9A-Z]{5}$/.test(e.code ?? '') ? e.code : undefined }, 'request failed')
    const down =
      /ECONNREFUSED|ECONNRESET|ENOTFOUND|57P0/.test(e.code ?? '') ||
      /timeout exceeded when trying to connect|Connection terminated/.test(e.message)
    return down ? fail(r, reply, 'down', 503) : fail(r, reply, 'generic', 500)
  })

  const hub = new Hub(cx, beat)
  app.addHook('onClose', () => {
    hub.close()
  })
  const token = (r: FastifyRequest): string | undefined => r.cookies[cookieName]
  const session = async (r: FastifyRequest): Promise<account.Session> => {
    const s = await account.findSession(cx, token(r))
    if (!s) throw new Problem('expired')
    return s
  }
  /** Every write needs our own origin, a live session and its CSRF token. */
  const writer = async (r: FastifyRequest): Promise<account.Session> => {
    const s = await session(r)
    const sent = r.headers['x-csrf-token']
    if (typeof sent !== 'string' || !sameText(sent, s.csrf)) throw new Problem('forbidden')
    return s
  }
  const callers = new WeakMap<FastifyRequest, account.Session>()
  const opKey = (r: FastifyRequest): string => parse(uuid, r.headers['idempotency-key'])
  const idParam = (r: FastifyRequest): string => {
    const x = uuid.safeParse((r.params as { id?: string }).id)
    if (!x.success) throw new Problem('missing')
    return x.data
  }
  const setCookie = (reply: FastifyReply, value: string): void => {
    reply.setCookie(cookieName, value, { path: '/', httpOnly: true, secure, sameSite: 'lax', maxAge: account.SESSION_DAYS * 86_400 })
  }
  const clearCookie = (reply: FastifyReply): void => {
    reply.clearCookie(cookieName, { path: '/', httpOnly: true, secure, sameSite: 'lax' })
  }

  app.get('/health/live', { logLevel: 'silent' }, (_r, reply) => reply.header('cache-control', 'no-store').send({ ok: true }))
  app.get('/health/ready', { logLevel: 'silent' }, async (_r, reply) => {
    const ok = await ready(cx.db)
    return reply
      .code(ok ? 200 : 503)
      .header('cache-control', 'no-store')
      .send({ ok, version: config.version })
  })

  await app.register(
    (api) => {
      api.addHook('onRequest', async (r, reply) => {
        reply.header('cache-control', 'no-store')
        if (r.method !== 'GET' && r.method !== 'HEAD' && r.headers.origin !== config.origin) throw new Problem('forbidden')
      })
      const byName = new Throttle(cx.now, 10, 15 * 60_000)
      api.post('/register', perMinute(10), async (r, reply) => {
        const b = parse(registerBody, r.body)
        setCookie(reply, await account.register(cx, b))
        return reply.code(201).send({ ok: true })
      })
      api.post('/login', perMinute(12), async (r, reply) => {
        const b = parse(loginBody, r.body)
        const name = b.handle.toLowerCase()
        byName.check(name)
        const old = await account.findSession(cx, token(r))
        let next: string
        try {
          next = await account.login(cx, b)
        } catch (e) {
          byName.fail(name)
          throw e
        }
        byName.clear(name)
        // A fresh token on every sign-in. The one this browser held stops working.
        if (old) await account.logout(cx, old)
        setCookie(reply, next)
        return { ok: true }
      })
      api.post('/logout', async (r, reply) => {
        const s = await writer(r)
        await account.logout(cx, s)
        hub.dropSession(s.tokenHash)
        clearCookie(reply)
        return { ok: true }
      })

      api.get('/me', async (r) => account.me(cx, await session(r)))
      api.patch('/me/preferences', async (r) => {
        const s = await writer(r)
        return account.savePreferences(cx, s, parse(preferencesBody, r.body))
      })
      api.get('/me/export', perMinute(6), async (r, reply) => {
        const s = await session(r)
        return reply.header('content-disposition', 'attachment; filename="bhed-export.json"').send(await account.exportAll(cx, s))
      })
      api.delete('/me', perMinute(6), async (r, reply) => {
        const s = await writer(r)
        await account.deleteAccount(cx, s, parse(deleteBody, r.body).password)
        hub.dropUser(s.userId)
        clearCookie(reply)
        return { ok: true }
      })
      api.post('/guest-import', { ...perMinute(6), bodyLimit: 2 * 1024 * 1024 }, async (r) => {
        const s = await writer(r)
        const b = parse(importBody, r.body)
        return play.importGuest(cx, s.userId, opKey(r), b.records)
      })

      api.get('/campaign', () => ({
        levels: ALL_IDS.map((id) => {
          const m = metaOf(id)
          return {
            id,
            version: cx.levels.get(id)?.version ?? 0,
            encounter: m?.encounter,
            tier: m?.tier,
            needs: previousOf(id),
            stages: cx.levels.get(id)?.phases.length ?? 0,
          }
        }),
      }))
      api.post('/campaign/:level/attempts', async (r) => {
        const s = await writer(r)
        const level = parse(levelId, (r.params as { level: string }).level)
        const b = parse(attemptBody, r.body)
        return play.attemptLevel(cx, s.userId, opKey(r), level, b)
      })
      api.get('/daily', async (r) => modes.dailyView(cx, (await account.findSession(cx, token(r)))?.userId ?? null))
      api.get('/practice', perMinute(60), async (r) => ({ puzzle: await modes.practice(cx, parse(practiceQuery, r.query)) }))

      api.post('/runs', perMinute(90), async (r) => {
        const s = await writer(r)
        return modes.openMode(cx, s.userId, parse(runBody, r.body))
      })
      api.get('/runs/:id', async (r) => {
        const s = await session(r)
        return play.getRun(cx, s.userId, idParam(r))
      })
      api.put('/runs/:id/draft', async (r) => {
        const s = await writer(r)
        const b = parse(draftBody, r.body)
        return play.saveDraft(cx, s.userId, idParam(r), b)
      })
      api.post('/runs/:id/hints', async (r) => {
        const s = await writer(r)
        return play.recordHint(cx, s.userId, idParam(r), parse(hintBody, r.body))
      })
      api.post('/runs/:id/attempts', async (r) => {
        const s = await writer(r)
        const b = parse(attemptBody, r.body)
        return play.attemptRun(cx, s.userId, opKey(r), idParam(r), b)
      })

      api.get('/shadow', async (r) => {
        const s = await session(r)
        return modes.shadowView(cx, s.userId)
      })
      api.delete('/shadow', async (r) => {
        const s = await writer(r)
        await modes.resetShadow(cx, s.userId)
        return { ok: true }
      })
      api.post('/blitz', perMinute(12), async (r) => {
        const s = await writer(r)
        return modes.startBlitz(cx, s.userId)
      })
      api.get('/blitz/:id', async (r) => {
        const s = await session(r)
        return modes.readBlitz(cx, s.userId, idParam(r))
      })
      api.post('/blitz/:id/answers', async (r) => {
        const s = await writer(r)
        const b = parse(blitzBody, r.body)
        return modes.answerBlitz(cx, s.userId, idParam(r), b)
      })

      api.post('/rooms', perMinute(10), async (r) => {
        const s = await writer(r)
        return hub.create(s)
      })
      api.post('/rooms/join', perMinute(15), async (r) => {
        const s = await writer(r)
        return hub.join(s, parse(joinBody, r.body).code)
      })
      api.get('/rooms/:id', async (r) => {
        const s = await session(r)
        return hub.view(s, idParam(r))
      })
      api.get(
        '/live',
        {
          websocket: true,
          preValidation: async (r) => {
            if (r.headers.origin !== config.origin) throw new Problem('forbidden')
            callers.set(r, await session(r))
          },
          // Listeners attach in the same tick as the upgrade, so an eager first message is not lost.
        },
        (ws, r) => {
          const s = callers.get(r)
          if (s) hub.attach(ws, s)
          else ws.close(4401)
        },
      )
      api.setNotFoundHandler((r, reply) => fail(r, reply, 'missing', 404))
      return Promise.resolve()
    },
    { prefix: API },
  )

  const dir = config.publicDir
  if (dir && existsSync(join(dir, 'index.html'))) {
    await app.register(statics, {
      root: dir,
      preCompressed: true,
      index: ['index.html'],
      cacheControl: false,
      setHeaders: (res, path) => {
        res.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    })
    // Deep links open the app. A missing file with an extension stays a plain 404.
    app.setNotFoundHandler((r, reply) =>
      r.method === 'GET' && !r.url.startsWith(API) && !/\.\w+(\?|$)/.test(r.url)
        ? reply.header('cache-control', 'no-cache').sendFile('index.html')
        : fail(r, reply, 'missing', 404),
    )
  } else app.setNotFoundHandler((r, reply) => fail(r, reply, 'missing', 404))
  return app
}
