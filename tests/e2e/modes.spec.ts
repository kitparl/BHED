import { expect, test, type Page } from '@playwright/test'
import type { Action, Puzzle } from '@bhed/engine'
import { solvePhase } from '@bhed/solver'
import { perform, signUp, start, visit } from './kit.ts'

/** Finds the winning moves of a board the server just made, the way a very good player would. */
const answer = (p: Puzzle): readonly Action[] => p.phases.flatMap((x) => solvePhase(x.m, x.c)?.witness ?? [])
const dockOnly = (p: Puzzle): boolean => /^[GN]/.test(p.phases[0]?.m ?? '')
async function join(a: Page, b: Page): Promise<void> {
  await visit(a, '/duel')
  await a.getByRole('button', { name: 'Create a room' }).click()
  const code = (await a.locator('.code').textContent()) ?? ''
  expect(code).toMatch(/^[A-Z2-9]{6}$/)
  await visit(b, '/duel')
  await b.getByLabel("Your friend's code").fill(code)
  await b.getByRole('button', { name: 'Join with a code' }).click()
}

test('a private duel starts for both, survives a lost connection and never shows the answer', async ({ page, browser }) => {
  test.setTimeout(70_000)
  const b = await (await browser.newContext()).newPage()
  const frames: string[] = []
  b.on('websocket', (w) => {
    w.on('framereceived', (f) => frames.push(String(f.payload)))
  })
  const [one] = await Promise.all([signUp(page), signUp(b)])
  await join(page, b)
  await page.getByRole('button', { name: 'I am ready' }).click()
  await b.getByRole('button', { name: 'I am ready' }).click()
  for (const p of [page, b]) await expect(p.getByRole('heading', { name: 'Round 1 of 3' })).toBeVisible({ timeout: 12_000 })
  const board = async (p: Page): Promise<string> => (await p.locator('.stage').innerText()) + (await p.locator('p.goal').innerText())
  expect(await board(page)).toBe(await board(b))
  // Leaving the page drops the socket in every browser. WebKit's offline emulation leaves sockets working.
  const room = page.url()
  await page.goto('about:blank')
  await expect(b.locator('.score')).toContainText(one)
  await expect(b.getByText(`${one} lost connection`)).toBeVisible({ timeout: 40_000 })
  await page.goto(room)
  await expect(page.getByRole('heading', { name: 'Round 1 of 3' })).toBeVisible({ timeout: 10_000 })
  await expect(b.getByText(`${one} lost connection`)).toHaveCount(0)
  expect(frames.join('')).not.toMatch(/"(witness|hint|solution|actions)"/)
  await b.getByRole('button', { name: 'Leave room' }).or(b.locator('.top a').nth(2)).first().click()
  await b.context().close()
})
test("today's five open for a guest and count", async ({ page }) => {
  await start(page, '/daily')
  await expect(page.locator('.five a')).toHaveCount(5)
  const { puzzles } = await page.evaluate(async () => (await (await fetch('/api/v1/daily')).json()) as { puzzles: unknown[] })
  const slot = (puzzles as Puzzle[]).findIndex(dockOnly)
  test.skip(slot < 0, 'No dock-only board today')
  await page.locator('.five a').nth(slot).click()
  const p = puzzles[slot] as Puzzle
  await expect(page.locator('.stage')).toBeVisible()
  await perform(page, p, answer(p))
  await expect(page.locator('.won')).toContainText('1')
  await page.goto('/daily')
  await expect(page.locator('.five .done')).toHaveCount(1)
})
test('blitz counts down, runs on the server clock and ends', async ({ page }) => {
  await signUp(page)
  await visit(page, '/blitz/play')
  await expect(page.getByRole('heading', { name: /\d+ s|second/ })).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.stage')).toBeVisible()
  const shown = async (): Promise<string> =>
    `${await page.locator('p.goal').innerText()} ${await page.locator('.side').innerHTML()} ${await page.locator('.stage').innerHTML()}`.replace(
      /\d+ seconds left/,
      '',
    )
  const before = await shown()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect.poll(shown).not.toBe(before)
})
test('every signed-in mode opens straight from a reload', async ({ page }) => {
  await signUp(page)
  // A slow profile request is the hard case: the page is ready before its security token.
  await page.route('**/api/v1/me', async (r) => {
    await new Promise((ok) => setTimeout(ok, 700))
    await r.continue()
  })
  for (const path of ['/blitz/play', '/endless/G01', '/mystery', '/play/G01']) {
    await page.goto(path)
    await expect(page.locator('.stage')).toBeVisible({ timeout: 12_000 })
    await expect(page.locator('.failed')).toHaveCount(0)
  }
})
for (const [path, name] of [
  ['/endless/G01', 'endless'],
  ['/mystery', 'mystery'],
  ['/shadow/play', 'shadow'],
  ['/blitz/practice', 'blitz practice'],
] as const)
  test(`${name} opens a fresh board for a guest`, async ({ page }) => {
    await start(page, path)
    await expect(page.locator('.stage')).toBeVisible()
    await expect(page.locator('.dock .tile:enabled, .stage button:enabled, .buttons .go:enabled').first()).toBeVisible()
  })
