import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Action, Checkpoint } from '@bhed/engine'

export interface Draft {
  readonly version: number
  readonly engine: string
  readonly at: Checkpoint
  readonly actions: readonly Action[]
  readonly asked: number
  readonly rev: number
}
export interface Queued {
  id?: number
  readonly owner: string
  readonly op: string
  readonly path: string
  readonly body: unknown
  readonly xp: number
}
interface Schema extends DBSchema {
  profile: { key: string; value: unknown }
  drafts: { key: string; value: Draft }
  queue: { key: number; value: Queued; indexes: { owner: string } }
}
/** Same calls against memory when the browser refuses storage, so play still works for the session. */
interface Store {
  readonly durable: boolean
  profile(owner: string): Promise<unknown>
  saveProfile(owner: string, v: unknown): Promise<void>
  draft(owner: string, puzzle: string): Promise<Draft | undefined>
  saveDraft(owner: string, puzzle: string, d: Draft | null): Promise<void>
  queued(owner: string): Promise<Queued[]>
  enqueue(q: Queued): Promise<void>
  dequeue(q: Queued): Promise<void>
  wipe(owner: string): Promise<void>
}
const draftKey = (owner: string, puzzle: string): string => `${owner}|${puzzle}`

function memory(): Store {
  const profiles = new Map<string, unknown>()
  const drafts = new Map<string, Draft>()
  let queue: Queued[] = []
  const done = Promise.resolve()
  return {
    durable: false,
    profile: (o) => Promise.resolve(profiles.get(o)),
    saveProfile: (o, v) => {
      profiles.set(o, v)
      return done
    },
    draft: (o, p) => Promise.resolve(drafts.get(draftKey(o, p))),
    saveDraft: (o, p, d) => {
      if (d) drafts.set(draftKey(o, p), d)
      else drafts.delete(draftKey(o, p))
      return done
    },
    queued: (o) => Promise.resolve(queue.filter((q) => q.owner === o)),
    enqueue: (q) => {
      queue.push(q)
      return done
    },
    dequeue: (q) => {
      queue = queue.filter((x) => x.op !== q.op)
      return done
    },
    wipe: (o) => {
      profiles.delete(o)
      for (const k of drafts.keys()) if (k.startsWith(`${o}|`)) drafts.delete(k)
      queue = queue.filter((q) => q.owner !== o)
      return done
    },
  }
}
function indexed(db: IDBPDatabase<Schema>): Store {
  return {
    durable: true,
    profile: (o) => db.get('profile', o),
    saveProfile: async (o, v) => {
      await db.put('profile', v, o)
    },
    draft: (o, p) => db.get('drafts', draftKey(o, p)),
    saveDraft: async (o, p, d) => {
      await (d ? db.put('drafts', d, draftKey(o, p)) : db.delete('drafts', draftKey(o, p)))
    },
    queued: (o) => db.getAllFromIndex('queue', 'owner', o),
    enqueue: async (q) => {
      await db.add('queue', q)
    },
    dequeue: async (q) => {
      if (q.id !== undefined) await db.delete('queue', q.id)
    },
    wipe: async (o) => {
      const t = db.transaction(['profile', 'drafts', 'queue'], 'readwrite')
      await t.objectStore('profile').delete(o)
      await t.objectStore('drafts').delete(IDBKeyRange.bound(`${o}|`, `${o}|\uffff`))
      for (const k of await t.objectStore('queue').index('owner').getAllKeys(o)) await t.objectStore('queue').delete(k)
      await t.done
    },
  }
}
export async function openStore(): Promise<Store> {
  try {
    const db = await openDB<Schema>('bhed', 1, {
      upgrade: (d) => {
        d.createObjectStore('profile')
        d.createObjectStore('drafts')
        d.createObjectStore('queue', { keyPath: 'id', autoIncrement: true }).createIndex('owner', 'owner')
      },
      blocking: (_a, _b, e) => {
        ;(e.target as IDBDatabase).close()
      },
    })
    return indexed(db)
  } catch {
    return memory()
  }
}
export type { Store }

/** Small synchronous settings needed before the first paint. */
export const local = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(`bhed.${k}`)
    } catch {
      return null
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(`bhed.${k}`, v)
    } catch {
      /* Private mode. The session still works. */
    }
  },
}
