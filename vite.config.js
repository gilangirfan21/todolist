import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Files from public/ that the service worker should precache alongside the
// bundle output (public files are not part of the Rollup bundle).
const PUBLIC_PRECACHE = [
  'manifest.webmanifest',
  'favicon.svg',
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'maskable-512x512.png',
]

// Emits dist/sw.js from src/pwa/sw.js, filling in the list of built files to
// precache and a build id (hash of that list) used as the cache name, so each
// deploy gets a fresh cache and old ones are deleted on activate.
function pwa() {
  return {
    name: 'todolist-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = [
        './',
        ...Object.keys(bundle)
          .filter((f) => !f.endsWith('.map'))
          .map((f) => './' + f),
        ...PUBLIC_PRECACHE.map((f) => './' + f),
      ]
      const buildId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 10)
      const source = readFileSync(new URL('./src/pwa/sw.js', import.meta.url), 'utf8')
        .replace('__BUILD_ID__', buildId)
        .replace('__PRECACHE__', JSON.stringify(files, null, 2))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/todolist/',
  plugins: [vue(), tailwindcss(), pwa()],
})
