import { parentPort } from 'node:worker_threads'
import { makeNow, type Ask } from './boards.ts'

parentPort?.on('message', ({ id, ask }: { id: string; ask: Ask }) => {
  let made = null
  try {
    made = makeNow(ask)
  } catch {
    /* The caller falls back to a curated board. */
  }
  parentPort?.postMessage({ id, made })
})
