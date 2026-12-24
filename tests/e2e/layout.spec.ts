import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { WORLDS } from '@bhed/content'
import { levels, solution, unlock, visit } from './kit.ts'

const SIZES: readonly (readonly [number, number])[] = [
  [320, 568],
  [360, 740],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1280, 800],
  [1440, 900],
]
const PAGES = ['/map', '/modes', '/daily', '/shadow', '/endless', '/blitz', '/duel', '/profile']
/** Page wider than the screen, text cut off inside a control, or a control too small to press. */
const faults = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = []
    const wide = document.documentElement.scrollWidth - innerWidth
    if (wide > 0) out.push(`page is ${wide}px too wide`)
    for (const e of document.querySelectorAll<HTMLElement>(
      'main button, main a, main input:not([type=range]), header button, header a:not(.skip)',
    )) {
      const b = e.getBoundingClientRect()
      if (!b.width || e.matches('.spirit')) continue
      const name = `${e.className || e.tagName} "${(e.getAttribute('aria-label') ?? e.innerText).slice(0, 30)}"`
      const hit = e.matches('input[type=checkbox], input[type=radio]') ? (e.closest('label')?.getBoundingClientRect() ?? b) : b
      if (Math.min(hit.width, hit.height) < 40) out.push(`${name} is ${Math.round(hit.width)}x${Math.round(hit.height)}`)
      if (e.scrollWidth > e.clientWidth + 2 && !e.matches('input, .node')) out.push(`${name} text is cut off`)
      if ((b.right > innerWidth + 1 || b.left < -1) && !e.closest('.worlds')) out.push(`${name} is off screen`)
    }
    return [...new Set(out)]
  })
// Every mechanic and every boss at every size, and all 350 boards on the smallest phone.
const groups = SIZES.flatMap(([width, height]) =>
  width === 320
    ? [...WORLDS].map((w) => ({ width, height, what: `world ${w}`, ids: [...levels.keys()].filter((id) => id.startsWith(w)) }))
    : [
        {
          width,
          height,
          what: 'every screen',
          ids: [...levels.keys()].filter((id) => Number(id.slice(1)) % 5 === 1 || Number(id.slice(1)) % 10 === 0),
        },
      ],
)
for (const { width, height, what, ids } of groups)
  test(`${what} fits ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await unlock(page)
    const bad: string[] = []
    for (const [i, path] of [...PAGES, ...ids.map((id) => `/play/${id}`)].entries()) {
      if (i % 2)
        await page
          .locator('.lang button')
          .nth(i % 4 === 1 ? 1 : 0)
          .click()
      await visit(page, path)
      const id = path.split('/')[2]
      if (id) await expect(page.locator('.mission h1')).toContainText(id)
      else await expect(page.locator('.page h1')).toBeVisible()
      for (const f of await faults(page)) bad.push(`${path}: ${f}`)
    }
    expect(bad).toEqual([])
  })
test('text at 200% still fits', async ({ page }) => {
  // Doubling the zoom of a 1280 by 800 window leaves this much room.
  await page.setViewportSize({ width: 640, height: 400 })
  await unlock(page)
  const bad: string[] = []
  for (const path of [...PAGES, '/play/G01', '/play/D16', '/play/T36', '/play/U50']) {
    await visit(page, path)
    await expect(page.locator('h1')).toBeVisible()
    for (const f of await faults(page)) bad.push(`${path}: ${f}`)
  }
  expect(bad).toEqual([])
})
test('labels 40% longer than ours still fit a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await unlock(page)
  const bad: string[] = []
  for (const path of [...PAGES, '/play/G01', '/play/N06', '/play/D16', '/play/T36', '/play/M01', '/play/U26']) {
    await visit(page, path)
    await expect(page.locator('h1')).toBeVisible()
    await page.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const text = n.nodeValue ?? ''
        // Words only. Numbers, codes and names do not grow in translation.
        if (/[a-z]{3}/.test(text) && !n.parentElement?.closest('script, style, svg, .brand'))
          n.nodeValue = `${text} ${'lamba '.repeat(Math.ceil((text.length * 0.4) / 6)).slice(0, Math.max(2, Math.ceil(text.length * 0.4)))}`
      }
    })
    for (const f of await faults(page)) bad.push(`${path}: ${f}`)
  }
  expect(bad).toEqual([])
})
for (const locale of [0, 1])
  test(`no accessibility violations in language ${locale}`, async ({ page }) => {
    test.setTimeout(80_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await unlock(page)
    await page.locator('.lang button').nth(locale).click()
    const bad: string[] = []
    const boards = [
      'G01',
      'G31',
      'N01',
      'N06',
      'N11',
      'N16',
      'N26',
      'P06',
      'P26',
      'P31',
      'D01',
      'D06',
      'D16',
      'D26',
      'T21',
      'T36',
      'M01',
      'M21',
      'U01',
      'U26',
    ]
    for (const path of [...PAGES, ...boards.map((id) => `/play/${id}`)]) {
      await visit(page, path)
      await expect(page.locator(path.includes('/play/') ? '.stage' : '.page h1')).toBeVisible()
      for (const v of (await new AxeBuilder({ page }).analyze()).violations)
        for (const n of v.nodes) bad.push(`${path}: ${v.id} ${n.target.join(' ')} ${n.failureSummary?.split('\n')[1] ?? ''}`)
    }
    expect(bad).toEqual([])
  })
test('nothing is said about a solution in what the browser downloads', async ({ page, request }) => {
  await page.goto('/')
  const files = [...new Set((await (await request.get('/sw.js')).text()).match(/\/assets\/[\w.-]+\.js/g) ?? [])]
  expect(files.length).toBeGreaterThan(5)
  const text = (await Promise.all(files.map(async (f) => (await request.get(f)).text()))).join('')
  expect(text).not.toMatch(/shortcutMiss|NODE_CAP/)
  for (const id of levels.keys()) for (const s of solution(id)) if (s.length > 2) expect(text.includes(JSON.stringify(s)), id).toBe(false)
})
