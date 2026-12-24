/** Renders the PNG icons from icon.svg. Run once after changing the drawing. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const dir = join(import.meta.dirname, '../apps/web/public')
const svg = readFileSync(join(dir, 'icon.svg'), 'utf8')
const square = svg.replace('rx="112"', 'rx="0"').replace('a112 112 0 0 1-112 112H112A112 112 0 0 1 0 400z', 'v112H0z')
const browser = await chromium.launch()
for (const [name, size, art, pad] of [
  ['icon-192', 192, svg, 0],
  ['icon-512', 512, svg, 0],
  ['icon-maskable', 512, square, 0.1],
  ['apple-touch-icon', 180, square, 0],
] as const) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(
    `<style>*{margin:0}body{background:${pad ? '#10162A' : 'transparent'};display:grid;place-items:center;height:100vh}svg{width:${100 - pad * 200}%;display:block}</style>${art}`,
  )
  await page.screenshot({ path: join(dir, `${name}.png`), omitBackground: true })
}
await browser.close()
