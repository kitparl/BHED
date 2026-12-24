import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { levels, perform, solution, start, tile } from './kit.ts'

test('opens and plays without a connection after the first visit', async ({ page, context }) => {
  await start(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  const g01 = levels.get('G01')
  if (!g01) throw new Error('G01')
  await perform(page, g01, solution('G01').flat())
  await expect(page.locator('.won')).toBeVisible()
  await page.goto('/map/M')
  await expect(page.locator('h1')).toBeVisible()
  await page.goto('/daily')
  await expect(page.locator('.failed')).toBeVisible()
})
/** Stands in front of the real app and can start serving the next build. */
async function release(): Promise<{ url: string; next: () => void; close: () => void }> {
  let next = false
  const server = createServer((req, res) => {
    void fetch((process.env['APP_URL'] ?? '') + (req.url ?? '/')).then(
      async (r) => {
        const type = r.headers.get('content-type') ?? ''
        const body = Buffer.from(await r.arrayBuffer())
        res.writeHead(r.status, { 'content-type': type, 'cache-control': 'no-store' })
        res.end(next && req.url === '/sw.js' ? body.toString().replace('bhed-$', 'bhed-next-$') : body)
      },
      () => {
        res.destroy()
      },
    )
  })
  await new Promise<void>((ok) => {
    server.listen(0, 'localhost', ok)
  })
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    next: () => {
      next = true
    },
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
test('a new version waits for the player', async ({ page }) => {
  const app = await release()
  await start(page, `${app.url}/play/G01`)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await tile(page, '5').click()
  app.next()
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update()
  })
  await expect(page.locator('.notices')).toContainText('A new version is ready')
  await expect(page.locator('.trail li:not(.blank)')).toHaveCount(5)
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Update now' }).click()
  await reloaded
  await expect(page.locator('.trail li:not(.blank)')).toHaveCount(5)
  app.close()
})
test('still playable when the browser refuses storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      value: {
        open: () => {
          throw new Error('denied')
        },
      },
    })
  })
  await start(page)
  await expect(page.locator('.notices')).not.toBeEmpty()
  await tile(page, '1').click()
  await tile(page, '0').click()
  await page.getByRole('button', { name: 'Split' }).click()
  await expect(page.locator('.won')).toBeVisible()
})
