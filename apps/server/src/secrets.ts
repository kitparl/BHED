import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'

export const newToken = (): string => randomBytes(32).toString('base64url')
export const sha = (x: string): string => createHash('sha256').update(x).digest('hex')
/** Codes and tokens are stored only as keyed hashes, so a database copy cannot be used to sign in. */
export const keyed = (secret: string, x: string): string => createHmac('sha256', secret).update(x).digest('hex')
export const sameText = (a: string, b: string): boolean => {
  const x = Buffer.from(sha(a))
  const y = Buffer.from(sha(b))
  return timingSafeEqual(x, y)
}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = (n: number): string => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

/** Two hashes at a time keeps memory use bounded on a small host. */
const slots = { free: 2, queue: [] as (() => void)[] }
async function bounded<T>(work: () => Promise<T>): Promise<T> {
  if (slots.free > 0) slots.free--
  else await new Promise<void>((go) => slots.queue.push(go))
  try {
    return await work()
  } finally {
    const next = slots.queue.shift()
    if (next) next()
    else slots.free++
  }
}
// OWASP minimum for Argon2id: 19 MiB, two passes, one lane. Id is this package's default algorithm.
const COST = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }
export const hashPassword = (p: string): Promise<string> => bounded(() => hash(p, COST))
let decoy: Promise<string> | undefined
/** Unknown names cost the same time as wrong passwords, so timing does not reveal who exists. */
export async function checkPassword(stored: string | undefined, p: string): Promise<boolean> {
  const against = stored ?? (await (decoy ??= hashPassword(newToken())))
  const ok = await bounded(() => verify(against, p))
  return ok && stored !== undefined
}
