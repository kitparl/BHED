import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { trace, type Action, type Puzzle } from '@bhed/engine'
import { loadAll } from '@bhed/content/all'

export const levels = await loadAll()
/** The checked solution of a level. These files never ship to the browser. */
export const solution = (id: string): Action[][] => {
  const all = JSON.parse(readFileSync(new URL(`../../packages/content/private/${id.slice(0, 1)}.json`, import.meta.url), 'utf8')) as Record<
    string,
    { witness: Action[] }[]
  >
  return (all[id] ?? []).map((p) => p.witness)
}
export const PASSWORD = 'correct horse battery'
export const newName = (): string => `t_${randomBytes(6).toString('hex')}`
const invite = (): string =>
  /code: (\S+)/.exec(execFileSync(process.execPath, ['apps/server/src/admin.ts', 'invite'], { encoding: 'utf8' }))?.[1] ?? ''
export const start = async (page: Page, path = '/play/G01', locale: 'en' | 'hi-Latn' = 'en'): Promise<void> => {
  await page.addInitScript((l) => {
    if (!localStorage.getItem('bhed.locale')) localStorage.setItem('bhed.locale', l)
  }, locale)
  await page.goto(path)
}
export const signUp = async (page: Page, name = newName()): Promise<string> => {
  await start(page, '/profile')
  await page.getByRole('button', { name: 'I have an invitation code' }).click()
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByLabel('Invitation code').fill(invite())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  return name
}
export const signIn = async (page: Page, name: string): Promise<void> => {
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}
export const tile = (page: Page, text: string): ReturnType<Page['locator']> => page.locator(`.dock .tile[data-text="${text}"]`)
/** Plays engine actions by pressing whichever visible control offers them. */
export async function perform(page: Page, puzzle: Puzzle, actions: readonly Action[]): Promise<void> {
  // The engine's view says which control carries each action. The page must then have it enabled.
  let frames = trace(puzzle, [])
  const done: Action[] = []
  for (const a of actions) {
    const s = frames.at(-1)
    if (!s) return
    const v = s.board.view()
    const same = (x: Action | undefined): boolean => !!x && x.t === a.t && x.a === a.a && x.b === a.b
    const at = v.docks.findIndex((d) => d.tiles.some((t) => same(t.act)))
    if (v.go && same(v.go.act)) await page.locator('.buttons .go').click()
    else if (at >= 0)
      await page
        .locator('.dock section')
        .nth(at)
        .locator('.tile')
        .nth(v.docks[at]?.tiles.findIndex((t) => same(t.act)) ?? 0)
        .click()
    else throw new Error(`No dock control for ${JSON.stringify(a)}`)
    done.push(a)
    frames = trace(puzzle, done)
  }
}
/** Unlocks levels for looking at them. Only this browser's guest profile changes. */
export const unlock = async (page: Page): Promise<void> => {
  await start(page, '/profile')
  await expect(page.locator('h1')).toBeVisible()
  await page.evaluate(
    async (ids) => {
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const r = indexedDB.open('bhed')
        r.onsuccess = () => {
          ok(r.result)
        }
        r.onerror = () => {
          no(new Error('db'))
        }
      })
      const t = db.transaction('profile', 'readwrite')
      t.objectStore('profile').put(
        { progress: Object.fromEntries(ids.map((id) => [id, { stars: 2, attempts: 1 }])), xp: 900, last: 'G01' },
        'guest',
      )
      await new Promise((ok) => {
        t.oncomplete = ok
      })
      db.close()
    },
    [...levels.keys()],
  )
  await page.reload()
  await expect(page.locator('h1')).toBeVisible()
}
/** Moves inside the app without a full page load. */
export const visit = async (page: Page, path: string): Promise<void> => {
  await page.evaluate((p) => {
    history.pushState(null, '', p)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}
