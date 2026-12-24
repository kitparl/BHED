import { issueInvite, resetPassword } from './account.ts'
import { createPool } from './db.ts'

/** Local operator commands. Run inside the container, never exposed over HTTP. */
const [command, arg] = process.argv.slice(2)
const secret = process.env['SESSION_SECRET'] ?? ''
const db = createPool({ max: 1 })
const cx = { db, now: Date.now, secret }
try {
  if (command === 'invite') {
    if (secret.length < 32) throw new Error('SESSION_SECRET is missing')
    const { code, expires } = await issueInvite(cx)
    console.log(`Invite code: ${code}\nWorks once, until ${expires.toISOString()}`)
  } else if (command === 'reset-password' && arg) {
    const password = await resetPassword(cx, arg)
    if (!password) throw new Error('No account has that name')
    console.log(`Temporary password: ${password}\nAll sessions were signed out.`)
  } else {
    console.log(
      'Commands:\n  invite                   print a one-use invitation code\n  reset-password HANDLE    set a temporary password and sign the account out everywhere',
    )
    process.exitCode = 2
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : 'Failed')
  process.exitCode = 1
} finally {
  await db.end()
}
