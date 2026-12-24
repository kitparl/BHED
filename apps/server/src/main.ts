import { existsSync } from 'node:fs'
import { loadAll } from '@bhed/content/all'
import { buildApp } from './app.ts'
import { workerBoards } from './boards.ts'
import { cleanup } from './cleanup.ts'
import { readConfig } from './config.ts'
import type { Context } from './context.ts'
import { createPool } from './db.ts'

const config = readConfig(process.env)
const built = new URL('./board-worker.js', import.meta.url)
const boards = workerBoards(existsSync(built) ? built : new URL('./board-worker.ts', import.meta.url))
const cx: Context = { db: createPool(), now: Date.now, levels: await loadAll(), boards, secret: config.secret }
const app = await buildApp({ cx, config, log: true })
const sweep = setInterval(
  () =>
    void cleanup(cx).catch(() => {
      app.log.warn('cleanup failed')
    }),
  3_600_000,
)
sweep.unref()

let stopping = false
const stop = async (): Promise<void> => {
  if (stopping) return
  stopping = true
  clearInterval(sweep)
  setTimeout(() => process.exit(1), 10_000).unref()
  await app.close()
  await boards.close()
  await cx.db.end()
  process.exit(0)
}
process.on('SIGTERM', () => void stop())
process.on('SIGINT', () => void stop())
await app.listen({ port: config.port, host: config.host })
