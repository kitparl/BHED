/** Bundles the server entry points into dist/. Only the native password library stays outside the bundle. */
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const entries = ['main', 'migrate', 'admin', 'board-worker']
const result = await build({
  entryPoints: entries.map((n) => `apps/server/src/${n}.ts`),
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['@node-rs/argon2', 'pg-native'],
  define: { __VERSION__: JSON.stringify(version) },
  // Bundled CommonJS packages still call require for Node's own modules.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  metafile: true,
  logLevel: 'warning',
})
for (const [file, o] of Object.entries(result.metafile.outputs)) console.log(`${file} ${Math.round(o.bytes / 1024)} KiB`)
