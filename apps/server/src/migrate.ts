import { migrate } from './db.ts'

// Connection settings come from the standard PG* variables. Only messages without values are printed.
try {
  await migrate({}, process.env['APP_DB_PASSWORD'] ?? '', (line) => {
    console.log(line)
  })
} catch (e) {
  console.error(`Migration failed: ${e instanceof Error ? e.message : 'unknown error'}`)
  process.exit(1)
}
