import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import type { Phase, Puzzle, Tier, Variant } from '@bhed/engine'
import { candidate, fingerprint } from '@bhed/solver'

export interface Ask {
  readonly m: string
  readonly tier: Tier
  readonly v: Variant
  readonly seed: string
  readonly avoid?: readonly string[]
}
export interface Made {
  readonly phase: Phase
  readonly cost: number
  readonly fingerprint: string
}
export interface Boards {
  make(a: Ask): Promise<Made | null>
  close(): Promise<void>
}

const BUDGET_MS = 1500
export function makeNow(a: Ask, clock: () => number = Date.now): Made | null {
  const end = clock() + BUDGET_MS
  const x = candidate(a.m, a.tier, a.v, a.seed, { tries: 80, cap: 20_000, expired: () => clock() > end, avoid: new Set(a.avoid ?? []) })
  return x ? { phase: x.phase, cost: x.solution.cost, fingerprint: x.fingerprint } : null
}
export const inlineBoards = (): Boards => ({ make: (a) => Promise.resolve(makeNow(a)), close: () => Promise.resolve() })

/** Generation and solving run off the request thread. A crashed or stuck worker is replaced and the caller falls back. */
export function workerBoards(entry: URL): Boards {
  let worker: Worker | null = null
  const waiting = new Map<string, (m: Made | null) => void>()
  const drop = (): void => {
    worker = null
    for (const f of waiting.values()) f(null)
    waiting.clear()
  }
  const get = (): Worker => {
    if (worker) return worker
    const w = new Worker(entry)
    w.unref()
    w.on('message', ({ id, made }: { id: string; made: Made | null }) => {
      waiting.get(id)?.(made)
      waiting.delete(id)
    })
    w.on('error', drop)
    w.on('exit', () => {
      if (worker === w) drop()
    })
    return (worker = w)
  }
  return {
    make: (ask) =>
      new Promise((done) => {
        const id = randomUUID()
        const timer = setTimeout(() => {
          if (waiting.delete(id)) {
            done(null)
            void worker?.terminate()
          }
        }, BUDGET_MS * 4)
        waiting.set(id, (m) => {
          clearTimeout(timer)
          done(m)
        })
        get().postMessage({ id, ask })
      }),
    close: async () => {
      await worker?.terminate()
    },
  }
}

/** Assembles generated stages into one encounter. Falls back to curated campaign boards so play never stalls. */
export async function assemble(boards: Boards, levels: ReadonlyMap<string, Puzzle>, asks: readonly Ask[], id: string): Promise<Puzzle> {
  const phases: Phase[] = []
  let par = 0
  for (const a of asks) {
    const made = await boards.make(a)
    if (made) {
      phases.push(made.phase)
      par += made.cost + (a.v === 'O' ? 0 : 1)
    } else {
      const pool = [...levels.values()].filter((l) => l.phases.length === 1 && l.phases[0]?.m === a.m)
      const fresh = pool.find((l) => l.phases[0] && !a.avoid?.includes(fingerprint(l.phases[0]))) ?? pool[0]
      const phase = fresh?.phases[0]
      if (!fresh || !phase) throw new Error(`No fallback for ${a.m}`)
      phases.push(phase)
      par += fresh.par
    }
  }
  return { id, version: 1, phases, par }
}
/** Boards for a score or a rival travel without their worked hint. */
export const unaided = (p: Puzzle): Puzzle => ({ ...p, phases: p.phases.map(({ hint: _hint, ...rest }) => rest) })
export const puzzleFingerprint = (p: Puzzle): string => p.phases.map(fingerprint).join('+')
