import { API, type ErrorCode, type ErrorEnvelope } from '@bhed/contracts'

export type FailCode = ErrorCode | 'network'
export class ApiError extends Error {
  readonly code: FailCode
  readonly status: number
  readonly params: Readonly<Record<string, string | number>>
  constructor(code: FailCode, status = 0, params: Readonly<Record<string, string | number>> = {}) {
    super(code)
    this.code = code
    this.status = status
    this.params = params
  }
  /** Worth trying again later without changing anything. */
  get passing(): boolean {
    return this.code === 'network' || this.status >= 500 || this.status === 429
  }
}
export const codeOf = (e: unknown): FailCode => (e instanceof ApiError ? e.code : 'generic')
let csrf = ''
export const setCsrf = (x: string): void => {
  csrf = x
}

/** After a reload a page may write before the profile has arrived. The token is fetched first, once for everyone waiting. */
let asking: Promise<void> | null = null
const needToken = (): Promise<void> =>
  (asking ??= call<{ csrf: string }>('GET', '/me')
    .then((m) => {
      csrf ||= m.csrf
    })
    .finally(() => {
      asking = null
    }))

interface Call {
  readonly body?: unknown
  readonly key?: string
  readonly timeout?: number
}
export async function call<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { body, key, timeout = 10_000 }: Call = {},
): Promise<T> {
  if (!csrf && method !== 'GET' && path !== '/login' && path !== '/register') await needToken()
  let r: Response
  try {
    r = await fetch(API + path, {
      method,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(timeout),
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {}),
        ...(key ? { 'idempotency-key': key } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  } catch {
    throw new ApiError('network')
  }
  if (r.ok) return (await r.json()) as T
  let e: Partial<ErrorEnvelope> = {}
  try {
    e = (await r.json()) as ErrorEnvelope
  } catch {
    /* A proxy page instead of our own error. */
  }
  throw new ApiError(e.code ?? (r.status >= 502 ? 'down' : 'generic'), r.status, e.params)
}
export const uuid = (): string => crypto.randomUUID()
