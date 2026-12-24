import type { MissTag } from './core.ts'

export const SKILLS = ['windows', 'order', 'arithmetic', 'planning', 'space', 'deduction', 'cause', 'memory', 'experiment'] as const
export type Skill = (typeof SKILLS)[number]
const TABLE: Record<Skill, readonly string[]> = {
  windows: ['G01', 'G02', 'G03', 'G05', 'G06', 'G09', 'G10'],
  order: ['G07', 'G08', 'P09', 'P10', 'D03', 'D07', 'M04', 'U04'],
  arithmetic: ['G04', 'N01', 'N03', 'N04', 'N05', 'N07', 'N08', 'D06'],
  planning: ['N06', 'N09', 'N10', 'T03', 'T05', 'T06', 'T07', 'T10'],
  space: ['P01', 'P02', 'P03', 'P04', 'P06', 'P07', 'P08', 'M07'],
  deduction: ['D01', 'D02', 'D04', 'D08', 'D09', 'D10', 'U08'],
  cause: ['N02', 'P05', 'T01', 'T02', 'T04', 'T08', 'T09'],
  memory: ['M01', 'M02', 'M03', 'M05', 'M06', 'M08', 'M09', 'M10'],
  experiment: ['D05', 'U01', 'U02', 'U03', 'U05', 'U06', 'U07', 'U09', 'U10'],
}
const bySkill = new Map(SKILLS.flatMap((s) => TABLE[s].map((m) => [m, s] as const)))
export const skillOf = (mechanic: string): Skill => bySkill.get(mechanic) ?? 'deduction'
export const mechanicsOf = (s: Skill): readonly string[] => TABLE[s]
export const isMissTag = (x: unknown, tags: readonly MissTag[]): x is MissTag => tags.some((t) => t === x)
