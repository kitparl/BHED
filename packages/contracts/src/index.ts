import { z } from 'zod'
import { MODES } from './wire.ts'
export * from './wire.ts'

/** Request shapes are validated at the edge. Legality is decided later by the engine. */
export const actionSchema = z
  .strictObject({ t: z.string().min(1).max(12), a: z.int().min(-1).max(4096).optional(), b: z.int().min(-1).max(4096).optional() })
  .transform((x): { t: string; a?: number; b?: number } => ({
    t: x.t,
    ...(x.a !== undefined ? { a: x.a } : {}),
    ...(x.b !== undefined ? { b: x.b } : {}),
  }))
export const actionsSchema = z.array(actionSchema).max(400)
const handle = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{3,24}$/)
const password = z.string().min(10).max(128)
export const localeSchema = z.enum(['en', 'hi-Latn'])

export const registerBody = z.strictObject({ handle, password, invite: z.string().trim().min(8).max(64), locale: localeSchema })
export const loginBody = z.strictObject({ handle: z.string().trim().min(1).max(64), password: z.string().min(1).max(128) })
export const preferencesBody = z
  .strictObject({
    locale: localeSchema,
    reducedMotion: z.boolean(),
    contrast: z.boolean(),
    haptics: z.boolean(),
    tutorialDone: z.boolean(),
    lastMode: z.string().max(16),
  })
  .partial()
export const deleteBody = z.strictObject({ password: z.string().min(1).max(128), confirm: z.literal(true) })
export const runBody = z.strictObject({
  mode: z.enum(MODES),
  level: z
    .string()
    .regex(/^[GNPDTMU]\d\d$/)
    .optional(),
  slot: z.int().min(1).max(5).optional(),
  day: z.iso.date().optional(),
  mechanic: z
    .string()
    .regex(/^[GNPDTMU]\d\d$/)
    .optional(),
  fresh: z.boolean().optional(),
})
export const draftBody = z.strictObject({ revision: z.int().min(0), phase: z.int().min(0).max(8), actions: actionsSchema })
export const hintBody = z.strictObject({ phase: z.int().min(0).max(8), depth: z.int().min(1).max(3) })
export const attemptBody = z.strictObject({
  engineVersion: z.string().max(24),
  version: z.int().min(1),
  phase: z.int().min(0).max(8),
  hints: z.int().min(0).max(3),
  actions: actionsSchema,
})
export const importBody = z.strictObject({
  consent: z.literal(true),
  records: z
    .array(
      z.strictObject({
        level: z.string().regex(/^[GNPDTMU]\d\d$/),
        version: z.int().min(1),
        hints: z.int().min(0).max(3),
        tries: z.int().min(0).max(999),
        actions: actionsSchema,
      }),
    )
    .max(350),
})
export const blitzBody = z.strictObject({ index: z.int().min(0).max(400), actions: actionsSchema.nullable() })
export const joinBody = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z2-9]{6}$/),
})
export const practiceQuery = z.strictObject({
  mode: z.enum(['endless', 'shadow', 'mystery', 'blitz']),
  mechanic: z
    .string()
    .regex(/^[GNPDTMU]\d\d$/)
    .optional(),
  tier: z.coerce.number().int().min(0).max(4).default(0),
  seed: z.string().regex(/^[\w-]{6,40}$/),
})
export const socketMessage = z.discriminatedUnion('t', [
  z.strictObject({ t: z.literal('room'), room: z.uuid() }),
  z.strictObject({ t: z.literal('ready') }),
  z.strictObject({ t: z.literal('sync') }),
  z.strictObject({ t: z.literal('ping') }),
  z.strictObject({ t: z.literal('leave') }),
  z.strictObject({ t: z.literal('submit'), round: z.int().min(0).max(30), op: z.uuid(), actions: actionsSchema }),
])
export type SocketMessage = z.infer<typeof socketMessage>
