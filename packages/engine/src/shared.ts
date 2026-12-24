import { at, msg, same, type Action, type Cell, type Face, type Msg, type Tile, type Tone } from './core.ts'

export const SYMBOLS = ['leaf', 'moon', 'star', 'drop', 'flame', 'shell', 'bell', 'feather'] as const
const TONES: readonly Tone[] = ['mint', 'amber', 'blue', 'rose', 'violet', 'plain']
export const PEOPLE = ['asha', 'bala', 'chirag', 'devi', 'esha', 'farid'] as const
export const DIRS = [
  { k: 'right', dx: 1, dy: 0 },
  { k: 'down', dx: 0, dy: 1 },
  { k: 'left', dx: -1, dy: 0 },
  { k: 'up', dx: 0, dy: -1 },
] as const

export const sym = (i: number, tone?: Tone): Face => {
  const g = at(SYMBOLS, i)
  return { glyph: g, label: msg(`sym.${g}`), tone: tone ?? at(TONES, i % TONES.length) }
}
export const person = (i: number): Msg => msg(`who.${at(PEOPLE, i)}`)
export const personFace = (i: number): Face => ({ glyph: `who${i}`, label: person(i), tone: at(TONES, i % 6) })
export const arrow = (d: number): Face => {
  const k = at(DIRS, d).k
  return { glyph: `arrow-${k}`, label: msg(`dir.${k}`) }
}
export const letter = (i: number): string => String.fromCharCode(65 + i)
export const letterFace = (i: number, tone?: Tone): Face => ({
  text: letter(i),
  label: msg('t', { t: letter(i) }),
  ...(tone ? { tone } : {}),
})
export const text = (t: string): Msg => msg('t', { t })

/** Values a player has entered so far, shown as a trail with the next slot focused. */
export const trailOf = (faces: readonly Face[], slots: number): { cells: Cell[]; slots: number } => ({
  cells: faces.map((face) => ({ face })),
  slots,
})
/** Neighbours on a w-wide grid with a hard boundary. */
export const around = (i: number, w: number, h: number): number[] => {
  const x = i % w
  const y = (i - x) / w
  return DIRS.flatMap(({ dx, dy }) => {
    const nx = x + dx
    const ny = y + dy
    return nx >= 0 && ny >= 0 && nx < w && ny < h ? [ny * w + nx] : []
  })
}
/** A dock tile that is live only while its action is legal. */
export const tile = (legal: readonly Action[], a: Action, face: Face, used = false): Tile =>
  legal.some((x) => same(x, a)) ? { face, act: a } : { face, used }
export const legalAct = (legal: readonly Action[], a: Action): Action | undefined => legal.find((x) => same(x, a))
