/**
 * Authoring tool. Drafts many boards per slot, keeps only verified ones, then freezes the chosen board.
 *   node tools/build-content.ts            add missing levels, never touch existing records
 *   node tools/build-content.ts --rewrite  regenerate everything (only before a first release)
 * Runs one worker per world.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import type { Phase, Puzzle, Variant } from '@bhed/engine'
import { canonical, candidate, verify, type Verified } from '@bhed/solver'
import { levelId, metaOf, stagesOf, WORLDS, type WorldId } from '../packages/content/src/recipe.ts'

const LEVELS = new URL('../packages/content/src/levels/', import.meta.url)
const PRIVATE = new URL('../packages/content/private/', import.meta.url)
interface Proof {
  cost: number
  method: string
  witness: unknown
  miss: unknown
  luck: number
}

/** The seven opening boards are specified exactly in docs/02-game.md and docs/04-campaign.md. */
const FIXTURES: Record<string, unknown> = {
  G01: {
    start: [2, 3, 5, 2],
    tiles: [0, 1, 2, 3, 4, 5],
    reuse: false,
    min: 2,
    max: 2,
    gates: 6,
    goal: 'split',
    target: [],
    shapes: false,
    rules: [
      { f: 'max', w: 0, odd: null },
      { f: 'max', w: 3, odd: null },
      { f: 'max', w: 2, odd: null },
    ],
  },
  N01: { left: 9, right: 2, weights: [1, 3, 4, 6], k: 2, full: false },
  P01: { m: 4, start: [0], target: [3], ops: [[1]], shapes: [[1, 3, 4, 5]] },
  D01: {
    n: 3,
    claims: [
      { k: 'is', a: 1, b: 0 },
      { k: 'not', a: 0, b: 0 },
      { k: 'is', a: 2, b: 0 },
    ],
    count: 1,
    mode: 'false',
    out: [2],
  },
  T01: { ponds: [4, 1, 1], goal: [2, 2, 2], turns: [[0, 2]], flows: [[1, 2, 1]], pull: false },
  M01: { w: 2, h: 2, start: 0, moves: [0, 1, 2, 3], mirror: 'none', back: false, marks: [], changed: -1, into: 0 },
  U01: {
    items: [[0], [1], [2], [3], [4], [5]],
    rules: [
      { k: 'even', n: 0, m: 0 },
      { k: 'gt', n: 2, m: 0 },
      { k: 'eq', n: 3, m: 0 },
    ],
    truth: 0,
    given: [4],
    max: 2,
    predict: 5,
  },
}
/** Which end of the difficulty range each position in an arc should come from. */
const REACH: Record<Variant, number> = { D: 0.25, R: 0.5, T: 0.6, O: 0.85 }
const PAR: Record<Variant, number> = { D: 2, R: 1, T: 1, O: 0 }

function buildWorld(w: WorldId, keep: readonly Puzzle[]): { levels: Puzzle[]; proofs: Record<string, Proof[]>; gaps: string[] } {
  const levels: Puzzle[] = []
  const proofs: Record<string, Proof[]> = {}
  const gaps: string[] = []
  const used = new Set<string>()
  for (let n = 1; n <= 50; n++) {
    const id = levelId(w, n)
    const meta = metaOf(id)
    if (!meta) throw new Error(id)
    const old = keep.find((x) => x.id === id)
    const phases: Phase[] = []
    const proof: Proof[] = []
    let par = 0
    for (const [k, st] of stagesOf(meta).entries()) {
      const pool: Verified[] = []
      const frozen = old?.phases[k]
      if (frozen) {
        const x = verify(frozen.m, frozen.c, frozen.m === st.m ? st.v : 'D', `${id}/keep`, { luck: 0.8 })
        if (x) pool.push(x)
      } else if (n === 1) {
        const x = verify(st.m, FIXTURES[id], 'D', `${id}/fixture`, { luck: 0.8 })
        if (x) pool.push(x)
      } else {
        for (let i = 0; i < 9; i++) {
          const x = candidate(st.m, meta.tier, st.v, `content-v1/${id}/${k}/${i}`, { tries: 150, avoid: used, cap: 30_000 })
          if (x) pool.push(x)
        }
      }
      pool.sort((a, b) => a.score - b.score || (a.fingerprint < b.fingerprint ? -1 : 1))
      const x = pool[Math.min(pool.length - 1, Math.floor(pool.length * REACH[st.v]))]
      if (!x) {
        gaps.push(`${id}/${k} ${st.m} ${st.v}`)
        continue
      }
      used.add(x.fingerprint)
      par += x.solution.cost + PAR[st.v]
      phases.push(frozen ?? x.phase)
      proof.push({ cost: x.solution.cost, method: x.solution.method, witness: x.solution.witness, miss: x.miss, luck: x.luck })
    }
    levels.push(old ?? { id, version: 1, phases, par })
    proofs[id] = proof
  }
  return { levels, proofs, gaps }
}

if (!isMainThread) {
  const { w, keep } = workerData as { w: WorldId; keep: Puzzle[] }
  parentPort?.postMessage(buildWorld(w, keep))
} else {
  const rewrite = process.argv.includes('--rewrite')
  mkdirSync(LEVELS, { recursive: true })
  mkdirSync(PRIVATE, { recursive: true })
  const t0 = Date.now()
  const gaps = await Promise.all(
    WORLDS.map(
      (w) =>
        new Promise<string[]>((done, fail) => {
          const file = new URL(`${w}.json`, LEVELS)
          const keep: Puzzle[] = !rewrite && existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Puzzle[]) : []
          const worker = new Worker(new URL(import.meta.url), { workerData: { w, keep } })
          worker.on('message', (x: ReturnType<typeof buildWorld>) => {
            const text = `[\n${x.levels.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`
            if (keep.length === 50 && canonical(keep) !== canonical(x.levels)) fail(new Error(`${w}: frozen levels would change`))
            writeFileSync(file, text)
            writeFileSync(
              new URL(`${w}.json`, PRIVATE),
              `{\n${Object.entries(x.proofs)
                .map(([id, p]) => `${JSON.stringify(id)}:${JSON.stringify(p)}`)
                .join(',\n')}\n}\n`,
            )
            console.log(
              `${w}: ${x.levels.length} levels, ${x.levels.reduce((a, l) => a + l.phases.length, 0)} boards, ${((Date.now() - t0) / 1000).toFixed(1)}s`,
            )
            done(x.gaps)
          })
          worker.on('error', fail)
        }),
    ),
  )
  const missing = gaps.flat()
  if (missing.length) {
    console.error('No verified board for:', missing.join('; '))
    process.exitCode = 1
  }
}
