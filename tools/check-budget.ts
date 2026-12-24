/** The first screen may download at most 250 KiB of compressed JavaScript. */
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const LIMIT = 250
const html = readFileSync('dist/public/index.html', 'utf8')
const files = [...html.matchAll(/\/assets\/[\w.-]+\.js/g)].map((m) => m[0])
const size = [...new Set(files)].reduce((n, f) => n + gzipSync(readFileSync(`dist/public${f}`)).length, 0) / 1024
console.log(`Initial JavaScript ${size.toFixed(1)} KiB of ${LIMIT} KiB`)
if (!files.length || size > LIMIT) process.exitCode = 1
