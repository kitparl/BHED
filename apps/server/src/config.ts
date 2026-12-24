export interface Config {
  readonly production: boolean
  readonly port: number
  readonly host: string
  readonly origin: string
  readonly secret: string
  readonly publicDir: string | null
  readonly version: string
}
/** Filled in when the server is bundled. */
declare const __VERSION__: string | undefined
type Env = Readonly<Record<string, string | undefined>>

/** Refuses to start with an unsafe setting instead of guessing a default. */
export function readConfig(env: Env): Config {
  const production = env['NODE_ENV'] === 'production'
  const secret = env['SESSION_SECRET'] ?? ''
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  const origin = new URL(env['PUBLIC_ORIGIN'] ?? (production ? '' : 'http://localhost:5173'))
  if (origin.pathname !== '/' || origin.search) throw new Error('PUBLIC_ORIGIN must be an origin without a path')
  if (production && origin.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN must use https in production')
  if ((env['SIGNUP_MODE'] ?? 'invite') !== 'invite') throw new Error('SIGNUP_MODE supports only "invite"')
  const port = Number(env['PORT'] ?? 8080)
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error('PORT is not valid')
  return {
    production,
    port,
    host: env['HOST'] ?? (production ? '0.0.0.0' : '127.0.0.1'),
    origin: origin.origin,
    secret,
    publicDir: env['PUBLIC_DIR'] ?? null,
    version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
  }
}
