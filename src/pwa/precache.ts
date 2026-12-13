// The service worker's pure parts, shared by the build (vite.config.ts's precache plugin) and the
// worker itself (pwa/sw.ts): which built files are cached for offline play, the cache's name, and
// which caches an activating worker deletes. No DOM and no Node here, so both sides and the tests
// can import it.

/**
 * Every cache this game makes starts with this. Other games on the same origin (the GitHub Pages
 * previews share `dinklliks.github.io`) keep their own caches, so cleanup never looks past it.
 */
export const CACHE_PREFIX = 'survivors-'

/** The worker's file, at the base path, so its scope (the base path) covers the whole game. */
export const WORKER_FILE = 'sw.js'

/** The page every navigation gets from the cache: the game is one page, whatever the query. */
export const APP_PAGE = 'index.html'

/**
 * The page's message that tells a waiting worker to take over now (the update offer between runs).
 * pwa/register.ts keeps its own copy, since the page mustn't import this file; the test ties them.
 */
export const SKIP_WAITING = 'survivors:skip-waiting'

/** The cache for one build: `survivors-<build hash>`. */
export function cacheName(buildHash: string): string {
  return `${CACHE_PREFIX}${buildHash}`
}

/**
 * Whether a built file (a path in `dist/`, `/`-separated, no leading slash) is precached. Yes for
 * everything the game loads: the page, its code and styles, the manifest and icons, the faces in
 * `img/`, the sounds and voices. No for the worker itself, source maps, notes (README, `*.md`, a
 * `.txt` licence), the domain's `CNAME` and dotfiles.
 */
export function isPrecached(file: string): boolean {
  const name = file.slice(file.lastIndexOf('/') + 1)
  if (file === WORKER_FILE) return false
  if (name === '' || name.startsWith('.')) return false
  if (file.split('/').some((part) => part.startsWith('.'))) return false
  if (name === 'CNAME') return false
  if (/^readme(\..*)?$/i.test(name)) return false
  if (/\.(map|md|txt)$/i.test(name)) return false
  return true
}

/**
 * The precache list from every file the build writes: the precached ones (`isPrecached`), with
 * Windows separators and leading `./` or `/` taken off, without repeats, sorted so the same build
 * always gives the same list. Paths stay relative: the worker reads them against its own URL (the
 * base path), so the list doesn't depend on BASE_PATH.
 */
export function precacheList(files: Iterable<string>): string[] {
  const list = new Set<string>()
  for (const raw of files) {
    const file = raw.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '')
    if (isPrecached(file)) list.add(file)
  }
  return [...list].sort()
}

/**
 * The caches an activating worker deletes: this game's caches (`survivors-…`) other than its own.
 * Anything else on the origin, another game's included, is left alone.
 */
export function staleCaches(keys: readonly string[], current: string): string[] {
  return keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== current)
}
