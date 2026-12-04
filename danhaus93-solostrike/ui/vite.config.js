import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// v3.7.7: give public/sw.js a cache name unique to this build: the app version
// plus a hash of the built index.html (which names every hashed asset). Each
// release's service worker then starts a fresh cache and deletes the old one.
function stampServiceWorker() {
  let root = process.cwd()
  let outDir = 'dist'
  return {
    name: 'lonestrike-stamp-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const sw = resolve(outDir, 'sw.js')
      const html = resolve(outDir, 'index.html')
      if (!existsSync(sw) || !existsSync(html)) return
      const src = readFileSync(sw, 'utf8')
      if (!src.includes('__LS_BUILD__')) throw new Error('public/sw.js lost its __LS_BUILD__ marker')
      const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version
      const hash = createHash('sha256').update(readFileSync(html)).digest('hex').slice(0, 10)
      writeFileSync(sw, src.replaceAll('__LS_BUILD__', `${version}-${hash}`))
    },
  }
}

export default defineConfig({
  plugins: [react(), stampServiceWorker()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
      '/ws': { target: 'ws://localhost:3001', ws: true },
    }
  }
})
