/** Every key has both languages, and every interface key is used somewhere. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SOURCES } from '@bhed/i18n'
import { ui } from '../packages/i18n/src/ui.ts'

const problems: string[] = []
for (const [k, [en, hi]] of SOURCES) if (!en.trim() || !hi.trim()) problems.push(`${k} is empty`)
const code = ['apps', 'packages']
  .flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => join(dir, f)))
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('node_modules') && !f.startsWith(join('packages', 'i18n')))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n')
const used = new Set([...code.matchAll(/['"`]([a-z][\w-]*(?:\.[\w$-]+)*)/gi)].map((m) => m[1] ?? ''))
const families = [...code.matchAll(/['"`]([a-z][\w.-]*\.)\$\{/gi)].map((m) => m[1] ?? '')
const unused = Object.keys(ui).filter((k) => !used.has(k) && !families.some((f) => k.startsWith(f)))
for (const k of unused) problems.push(`${k} is never used`)
console.log(JSON.stringify({ keys: SOURCES.length, languages: 2, problems }, null, 2))
if (problems.length) process.exitCode = 1
