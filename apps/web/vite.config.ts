import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, gzip } from 'node:zlib'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const here = import.meta.dirname
/** Emits the service worker with the exact file list of this build, then compresses text assets once. */
function offline(): Plugin {
  return {
    name: 'bhed-offline',
    apply: 'build',
    enforce: 'post',
    async writeBundle(options, bundle) {
      const dir = options.dir ?? ''
      const names = [...new Set([...Object.keys(bundle), ...readdirSync(join(here, 'public'))])].filter((f) => !f.endsWith('.map')).sort()
      const h = createHash('sha256')
      for (const n of names) h.update(n).update(await readFile(join(dir, n)))
      const files = ['/index.html', ...names.filter((n) => n !== 'index.html').map((n) => `/${n}`)]
      const sw = readFileSync(join(here, 'src/sw.js'), 'utf8')
        .replace('self.__FILES__', JSON.stringify(files))
        .replace('self.__BUILD__', JSON.stringify(h.digest('hex').slice(0, 16)))
      await writeFile(join(dir, 'sw.js'), sw)
      for (const n of [...names, 'sw.js'].filter((f) => /\.(js|css|html|svg|json|webmanifest)$/.test(f))) {
        const raw = await readFile(join(dir, n))
        await writeFile(join(dir, `${n}.br`), await promisify(brotliCompress)(raw))
        await writeFile(join(dir, `${n}.gz`), await promisify(gzip)(raw))
      }
    },
  }
}
/** Node needs the JSON marker on level imports. A browser rejects it, because Vite serves JSON as a script in development. */
function levels(): Plugin {
  return {
    name: 'bhed-levels',
    apply: 'serve',
    enforce: 'pre',
    transform: (code, id) => (id.includes('/packages/content/src/index.ts') ? code.replaceAll(", { with: { type: 'json' } }", '') : null),
  }
}
const web = Number(process.env['DEV_WEB'] ?? 5173)
const api = `127.0.0.1:${process.env['DEV_API'] ?? '4298'}`
export default defineConfig({
  root: here,
  ...(web === 5173 ? {} : { cacheDir: join(here, `../../node_modules/.vite-${web}`) }),
  plugins: [react(), offline(), levels()],
  build: { outDir: join(here, '../../dist/public'), emptyOutDir: true, target: 'es2023' },
  server: {
    // The server accepts writes only from this exact address, so it is also the one Vite prints.
    host: 'localhost',
    port: web,
    strictPort: true,
    proxy: { '/api': { target: `http://${api}`, ws: true }, '/health': `http://${api}` },
  },
})
