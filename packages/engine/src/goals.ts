import { msg, type Msg } from './core.ts'
import { engine } from './registry.ts'

type Raw = Readonly<Record<string, unknown>>
const has =
  (k: string) =>
  (c: Raw): boolean => {
    const v = c[k]
    return Array.isArray(v) ? v.length > 0 : v !== null && v !== false && v !== undefined
  }
const is =
  (k: string, v: unknown) =>
  (c: Raw): boolean =>
    c[k] === v
/** Mechanics whose reversed form asks for something different, not just a different board. */
const ALT: Readonly<Record<string, (c: Raw) => boolean>> = {
  G07: has('predict'),
  G08: has('predict'),
  G09: is('op', 'diff'),
  N01: has('full'),
  N04: has('full'),
  N05: has('coprime'),
  N10: has('sell'),
  P02: has('wrong'),
  P04: has('inverse'),
  P06: has('carve'),
  P09: has('inverse'),
  D01: is('mode', 'true'),
  D02: is('ask', 'lie'),
  D03: is('ask', 'pair'),
  D05: has('predict'),
  D06: has('inverse'),
  D07: (c) => c.missing !== -1,
  D08: has('known'),
  D09: has('options'),
  T04: (c) => c.origin !== 0,
  T08: has('blink'),
  T09: is('edit', 'start'),
  T10: has('vent'),
  M01: has('back'),
  M02: has('counts'),
  M03: has('swapped'),
  M04: has('gaps'),
  M05: has('inverse'),
  M08: has('split'),
  U01: has('predict'),
  U02: has('predict'),
  U03: has('predict'),
  U04: has('predict'),
  U07: has('predict'),
  U10: has('predict'),
  U08: is('want', 'open'),
  U09: is('want', 'agree'),
}
const GATES = new Set(['G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G10'])
/** The one-sentence mission for a board. */
export function goalOf(m: string, raw: unknown): Msg {
  const c = engine(m).validate(raw) as Raw
  if (GATES.has(m)) return msg(`goal.gates.${String(c.goal)}`)
  return msg(ALT[m]?.(c) ? `goal.${m}.alt` : `goal.${m}`)
}
/** Every goal key that can appear, so translations can be checked for completeness. */
export const GOAL_KEYS: readonly string[] = [
  'goal.gates.split',
  'goal.gates.gather',
  'goal.gates.target',
  ...'GNPDTMU'
    .split('')
    .flatMap((w) => Array.from({ length: 10 }, (_, i) => `${w}${String(i + 1).padStart(2, '0')}`))
    .filter((m) => !GATES.has(m))
    .flatMap((m) => [`goal.${m}`, ...(ALT[m] ? [`goal.${m}.alt`] : [])]),
]
