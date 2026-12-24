/** The real server for browser tests. Request limits are off because every test shares one address. */
import { loadAll } from '@bhed/content/all'
import { buildApp } from '../apps/server/src/app.ts'
import { workerBoards } from '../apps/server/src/boards.ts'
import { readConfig } from '../apps/server/src/config.ts'
import { createPool } from '../apps/server/src/db.ts'

const config = readConfig(process.env)
if (config.production) throw new Error('Test server only')
const boards = workerBoards(new URL('../apps/server/src/board-worker.ts', import.meta.url))
const cx = { db: createPool(), now: Date.now, levels: await loadAll(), boards, secret: config.secret }
const app = await buildApp({ cx, config, limits: false })
process.on('SIGTERM', () => {
  void app
    .close()
    .then(() => boards.close())
    .then(() => cx.db.end())
    .then(() => process.exit(0))
})
await app.listen({ port: config.port, host: config.host })
