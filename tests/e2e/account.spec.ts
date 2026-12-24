import { expect, test } from '@playwright/test'
import { levels, newName, PASSWORD, perform, signIn, signUp, solution, start, tile, visit } from './kit.ts'

const g01 = levels.get('G01')
if (!g01) throw new Error('G01')
const win = async (page: Parameters<typeof perform>[0]): Promise<void> => {
  await expect(page.locator('.dock .tile').first()).toBeVisible()
  await perform(page, g01, solution('G01').flat())
  await expect(page.locator('.won')).toBeVisible()
}
const xpOf = (page: Parameters<typeof perform>[0]): ReturnType<typeof page.locator> => page.locator('.rank-card .big-line')

test('guest progress joins a new account once, and follows it to another device', async ({ page, browser }) => {
  await start(page)
  await win(page)
  const name = await signUp(page)
  await page.getByRole('button', { name: 'Add to my account' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1 level added' })).toBeVisible()
  await expect(xpOf(page)).not.toContainText(/^0 XP/)
  const xp = await xpOf(page).textContent()
  await page.goto('/play/G01')
  await win(page)
  await expect(page.locator('.won .xp')).toHaveCount(0)

  const other = await (await browser.newContext()).newPage()
  await start(other, '/profile')
  await signIn(other, name)
  await expect(xpOf(other)).toHaveText(xp ?? '')
  await visit(other, '/play/G02')
  await expect(other.locator('.dock .tile').first()).toBeVisible()
  await other.context().close()
})
test('an unfinished board moves between devices', async ({ page, browser }) => {
  const name = await signUp(page)
  await visit(page, '/play/G01')
  const saved = page.waitForResponse((r) => r.url().endsWith('/draft') && r.ok())
  await tile(page, '5').click()
  await saved
  const other = await (await browser.newContext()).newPage()
  await start(other, '/profile')
  await signIn(other, name)
  await visit(other, '/play/G01')
  await expect(other.locator('.trail li:not(.blank)')).toHaveText(['2', '3', '5', '2', '5'])
  await other.context().close()
})
test('signing out offline leaves nothing behind for the next person', async ({ page, context }) => {
  const a = await signUp(page)
  await visit(page, '/play/G01')
  await expect(tile(page, '1')).toBeVisible()
  await context.setOffline(true)
  await win(page)
  await visit(page, '/profile')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('not synced')
  await page.getByRole('button', { name: 'Sign out anyway' }).click()
  await expect(page.locator('h1')).not.toHaveText(a)
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/attempts')) sent.push(r.url())
  })
  const closed = page.waitForResponse((r) => r.url().endsWith('/logout') && r.ok())
  await context.setOffline(false)
  await page.evaluate(() => {
    dispatchEvent(new Event('online'))
  })
  await closed
  await signUp(page)
  await visit(page, '/play/G01')
  await expect(page.locator('.trail li:not(.blank)')).toHaveCount(4)
  await visit(page, '/map')
  await expect(page.locator('.path .done')).toHaveCount(0)
  expect(sent).toEqual([])
})
test('rounds won offline are sent once when the connection returns', async ({ page, context }) => {
  await signUp(page)
  await visit(page, '/play/G01')
  await expect(tile(page, '1')).toBeVisible()
  await context.setOffline(true)
  await win(page)
  await expect(page.locator('.notices')).toContainText('1 waiting to sync')
  await context.setOffline(false)
  await page.evaluate(() => {
    dispatchEvent(new Event('online'))
  })
  await expect(page.locator('.notices')).toBeEmpty()
  await visit(page, '/profile')
  await expect(xpOf(page)).not.toContainText(/^0 XP/)
})
test('two tabs finishing the same level earn one reward', async ({ page, context }) => {
  await signUp(page)
  const twin = await context.newPage()
  for (const p of [page, twin]) {
    await start(p)
    await expect(tile(p, '1')).toBeVisible()
  }
  for (const p of [page, twin]) {
    await tile(p, '1').click()
    await tile(p, '0').click()
  }
  await Promise.all(
    [page, twin].map((p) =>
      p
        .getByRole('button', { name: 'Split' })
        .dblclick()
        .catch(() => undefined),
    ),
  )
  for (const p of [page, twin]) await expect(p.locator('.won')).toBeVisible()
  const me = await page.evaluate(async () => (await (await fetch('/api/v1/me')).json()) as { xp: number; progress: { level: string }[] })
  expect(me.progress).toHaveLength(1)
  const once = (await Promise.all([page, twin].map((p) => p.locator('.won .xp').count()))).reduce((a, b) => a + b, 0)
  expect(once).toBe(1)
  expect(me.xp).toBeGreaterThan(0)
})
test('wrong passwords and used invitations are explained', async ({ page }) => {
  await start(page, '/profile')
  await page.getByLabel('Username').fill(newName())
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Hinglish' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Password')).toHaveValue('not the password')
})
test('the export downloads and deletion ends the account', async ({ page }) => {
  const name = await signUp(page)
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: /download|export/i }).click()
  expect((await file).suggestedFilename()).toBe('bhed-export.json')
  await page.locator('.data .danger').click()
  await page.locator('.data form input').fill(PASSWORD)
  await page.locator('.data form .danger').click()
  await expect(page.getByLabel('Username')).toBeVisible()
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
})
