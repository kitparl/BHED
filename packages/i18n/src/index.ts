import type { Msg, Param } from '@bhed/engine'
import { board } from './board.ts'
import { BOSSES, GOALS, LESSONS } from './mechanics.ts'
import { ui } from './ui.ts'

export const LOCALES = ['en', 'hi-Latn'] as const
export type Locale = (typeof LOCALES)[number]
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { en: 'English', 'hi-Latn': 'Hinglish' }
export const isLocale = (x: unknown): x is Locale => LOCALES.some((l) => l === x)
type Pair = readonly [string, string]

const lessonEntries = Object.entries(LESSONS).flatMap(([id, l]): [string, Pair][] => [
  [`title.${id}`, l.title],
  [`ask.${id}`, l.ask],
  [`clue.${id}`, l.clue],
  [`why.${id}`, l.why],
])
const bossEntries = Object.entries(BOSSES).flatMap(([id, [name, intro, outro]]): [string, Pair][] => [
  [`boss.${id}`, [name, name]],
  [`boss.${id}.intro`, intro],
  [`boss.${id}.outro`, outro],
])
/** The single dictionary. Duplicate keys are rejected by the i18n check. */
export const SOURCES: readonly (readonly [string, Pair])[] = [
  ...Object.entries(board),
  ...Object.entries(GOALS),
  ...Object.entries(ui),
  ...lessonEntries,
  ...bossEntries,
]
const DICT: ReadonlyMap<string, Pair> = new Map(SOURCES)
export type UiKey = keyof typeof ui | keyof typeof board

/** Reads {name} and {name|one|many}. Values are inserted as text and never parsed again. */
export function fill(template: string, p: Readonly<Record<string, string>>, raw: Readonly<Record<string, Param>> = {}): string {
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^{}]*))?\}/g, (_, k: string, one?: string, many?: string) => {
    if (one !== undefined && many !== undefined) return Number(raw[k]) === 1 ? one : many
    return p[k] ?? `{${k}}`
  })
}
export type Translate = (m: Msg | UiKey, params?: Readonly<Record<string, Param>>) => string
export function translator(locale: Locale, onMissing?: (key: string) => void): Translate {
  const i = locale === 'en' ? 0 : 1
  const say = (key: string, p: Readonly<Record<string, Param>> = {}): string => {
    const pair = DICT.get(key)
    if (!pair) {
      onMissing?.(key)
      return key
    }
    const values: Record<string, string> = {}
    for (const [k, v] of Object.entries(p)) values[k] = value(v)
    return fill(pair[i], values, p)
  }
  const value = (v: Param): string =>
    typeof v === 'string'
      ? v
      : typeof v === 'number'
        ? String(v).replace('-', '−')
        : isList(v)
          ? v.length
            ? v.map((x) => say(x.k, x.p)).join(', ')
            : '—'
          : say(v.k, v.p)
  return (m, params) => (typeof m === 'string' ? say(m, params) : say(m.k, m.p))
}
const isList = (v: Param): v is readonly Msg[] => Array.isArray(v)
export const hasKey = (k: string): boolean => DICT.has(k)

/** India dates with Roman month names in both languages. */
export const formatDay = (isoDay: string): string =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoDay}T00:00:00Z`))
