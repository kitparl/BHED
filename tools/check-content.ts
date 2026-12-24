/** Machine-readable coverage of the frozen campaign. Exits with an error if anything is missing, repeated or unsolved. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { judge, type Action, type Puzzle } from '@bhed/engine'
import { ALL_IDS, metaOf, WORLDS } from '@bhed/content'
import { loadAll } from '@bhed/content/all'
import { canonical, fingerprint } from '@bhed/solver'

const levels = await loadAll()
const problems: string[] = []
const seen = new Map<string, string>()
const mechanics = new Set<string>()
const count = { levels: 0, stages: 0, bosses: 0 }
for (const id of ALL_IDS) {
  const level: Puzzle | undefined = levels.get(id)
  if (!level) {
    problems.push(`${id} is missing`)
    continue
  }
  const proofs = (
    JSON.parse(readFileSync(new URL(`../packages/content/private/${id.slice(0, 1)}.json`, import.meta.url), 'utf8')) as Record<
      string,
      { witness: Action[] }[]
    >
  )[id]
  const solved =
    proofs &&
    judge(
      level,
      proofs.flatMap((p) => p.witness),
    ).outcome === 'clear'
  if (!solved) problems.push(`${id} has no working solution`)
  else count.levels++
  const what = metaOf(id)?.encounter
  if (what === 'boss' || what === 'final') count.bosses++
  const whole = level.phases.map(fingerprint).join('+')
  if (seen.has(whole)) problems.push(`${id} repeats ${seen.get(whole) ?? ''}`)
  seen.set(whole, id)
  for (const p of level.phases) {
    mechanics.add(p.m)
    count.stages++
    const board = fingerprint(p)
    if (level.phases.length > 1 && seen.has(board)) problems.push(`${id} reuses the board of ${seen.get(board) ?? ''}`)
  }
}
if (count.levels !== 350 || count.bosses !== 35 || mechanics.size !== 70)
  problems.push('Coverage is not 350 levels, 35 bosses, 70 mechanics')
const hash = createHash('sha256')
  .update(ALL_IDS.map((id) => canonical(levels.get(id))).join('\n'))
  .digest('hex')
console.log(
  JSON.stringify({ ...count, worlds: WORLDS.length, mechanics: mechanics.size, unique: seen.size, sha256: hash, problems }, null, 2),
)
if (problems.length) process.exitCode = 1
