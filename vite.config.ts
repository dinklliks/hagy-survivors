import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { defineConfig } from 'vitest/config'
import { WORKER_FILE, cacheName, precacheList } from './src/pwa/precache.ts'

/** Every file under `dir`, as `/`-separated paths relative to it. */
function filesUnder(dir: string): string[] {
  const out: string[] = []
  const walk = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) out.push(relative(dir, path).split('\\').join('/'))
    }
  }
  walk(dir)
  return out
}

/**
 * Builds the service worker (src/pwa/sw.ts) to `sw.js` at the base path, and writes in front of it
 * this build's precache list (the page, code, styles, manifest, icons, faces, voices and sounds:
 * pwa/precache.ts `precacheList` over everything the build writes, public/ included) and its cache,
 * `survivors-<hash of every listed file and the worker>`. Build only; dev and tests have no worker.
 */
function precacheWorker(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'survivors-precache',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    buildStart() {
      this.emitFile({ type: 'chunk', id: resolve(config.root, 'src/pwa/sw.ts'), fileName: WORKER_FILE })
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const worker = bundle[WORKER_FILE]
        if (!worker || worker.type !== 'chunk') this.error(`${WORKER_FILE} was not built`)
        if (worker.imports.length > 0 || worker.dynamicImports.length > 0) {
          this.error(`${WORKER_FILE} imports ${worker.imports.join(', ')}: it must share no module with the game`)
        }
        const contents = new Map<string, string | Uint8Array>()
        for (const [file, out] of Object.entries(bundle)) {
          if (file !== WORKER_FILE) contents.set(file, out.type === 'chunk' ? out.code : out.source)
        }
        if (config.publicDir && config.build.copyPublicDir) {
          for (const file of filesUnder(config.publicDir)) {
            if (!contents.has(file)) contents.set(file, readFileSync(join(config.publicDir, file)))
          }
        }
        const files = precacheList(contents.keys())
        const hash = createHash('sha256').update(worker.code)
        for (const file of files) hash.update(`\0${file}\0`).update(contents.get(file)!)
        const build = { cache: cacheName(hash.digest('hex').slice(0, 12)), files }
        worker.code = `const __SURVIVORS_BUILD__ = ${JSON.stringify(build)};\n${worker.code}`
      },
    },
  }
}

export default defineConfig({
  // BASE_PATH sets where the site is served: the GitHub Pages preview path
  // (/hagy-survivors/) for now, the custom domain root (/) at takeover.
  base: process.env.BASE_PATH || '/',
  plugins: [precacheWorker()],
  test: {
    include: ['tests/**/*.test.ts'],
    passWithNoTests: true,
  },
})
