import { expect, test } from '@playwright/test'
import { WORLDS } from '@bhed/content'
import { PASSWORD, levels, newName, perform, solution, start, unlock, visit } from './kit.ts'

/** Runs against `npm run dev`, whose unbundled files can fail where the built app does not. */
test('levels of every world open and G01 can be won in development', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await start(page)
  const g01 = levels.get('G01')
  if (!g01) throw new Error('G01 is missing')
  await perform(page, g01, solution('G01')[0] ?? [])
  await expect(page.locator('.won')).toBeVisible()
  await unlock(page)
  for (const w of WORLDS) {
    await visit(page, `/play/${w}01`)
    await expect(page.locator('.mission h1')).toContainText(`${w}01`)
    await expect(page.locator('.stage')).toBeVisible()
  }
  expect(errors).toEqual([])
})
test('an account, a live duel room and Blitz work in development', async ({ page }) => {
  test.setTimeout(60_000)
  const name = newName()
  await start(page, '/profile')
  await page.getByRole('button', { name: 'I have an invitation code' }).click()
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByLabel('Invitation code').fill(process.env['DEV_INVITE'] ?? '')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await visit(page, '/duel')
  await page.getByRole('button', { name: 'Create a room' }).click()
  await expect(page.getByText('Waiting for your friend to join')).toBeVisible()
  for (let i = 0; i < 3; i++) {
    await page.goto('/blitz/play')
    await expect(page.locator('.stage')).toBeVisible({ timeout: 8_000 })
  }
  for (const path of ['/endless/G01', '/mystery', '/shadow/play', '/daily/1', '/play/G01']) {
    await page.goto(path)
    await expect(page.locator('.stage'), path).toBeVisible()
  }
})
