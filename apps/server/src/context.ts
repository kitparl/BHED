import type { Puzzle } from '@bhed/engine'
import type { Boards } from './boards.ts'
import type { Db } from './db.ts'

/** Everything a service needs, passed in so tests can control time, storage and generation. */
export interface Context {
  readonly db: Db
  readonly now: () => number
  readonly levels: ReadonlyMap<string, Puzzle>
  readonly boards: Boards
  readonly secret: string
}
