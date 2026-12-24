import { migrate } from '../../apps/server/src/db.ts'

export default async function setup(): Promise<void> {
  if (process.env['PGDATABASE'] !== 'bhed_test') throw new Error('Run this through tools/test-db.sh. It never runs on a real database.')
  await migrate({}, process.env['APP_DB_PASSWORD'] ?? '')
}
