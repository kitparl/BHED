/** Developer check: how reliably and how fast each generator yields verified boards. */
import { ENGINES, VARIANTS, type Tier } from '@bhed/engine'
import { candidate } from '@bhed/solver'
const want = process.argv[2] ?? ''
for (const e of ENGINES.filter((x) => x.id.startsWith(want))) {
  const out: string[] = []
  for (const v of VARIANTS)
    for (const t of [0, 2, 4] as Tier[]) {
      const t0 = performance.now()
      let ok = 0
      let err = ''
      for (let i = 0; i < 3; i++)
        try {
          if (candidate(e.id, t, v, `probe${i}`, { tries: 120, expired: () => performance.now() - t0 > 2500 })) ok++
        } catch (x) {
          err = x instanceof Error ? x.message : 'error'
        }
      const ms = performance.now() - t0
      if (ok < 3 || ms > 900 || err) out.push(`${v}${t}:${ok}/3 ${Math.round(ms)}ms ${err}`)
    }
  console.log(e.id, out.length ? out.join(' | ') : 'ok')
}
