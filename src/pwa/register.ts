// Registers the service worker (pwa/sw.ts, built to `sw.js`) with the base path as its scope, the
// same scope as the manifest's. Only in a build: the dev server has no `sw.js`. This file must not
// import pwa/precache.ts, which the worker imports: a module shared by the page and the worker
// would be split into a chunk the worker can't load (the test ties the two names together).

/** The part of `navigator.serviceWorker` used here. */
export interface WorkerContainer {
  register(url: string, options: { scope: string }): Promise<unknown>
}

/** The worker's address under the base path (`import.meta.env.BASE_URL`). */
export function workerUrl(base: string): string {
  return `${scopeOf(base)}sw.js`
}

/** The worker's scope: the base path, with its closing slash. */
export function scopeOf(base: string): string {
  return base.endsWith('/') ? base : `${base}/`
}

/**
 * Registers the worker, or does nothing where there is no container (an insecure address, an old
 * browser). Never throws: the game plays the same without it. Resolves to the registration, or
 * `null` when there's none.
 */
export async function registerWorker(container: WorkerContainer | undefined, base: string): Promise<unknown> {
  if (!container) return null
  try {
    return await container.register(workerUrl(base), { scope: scopeOf(base) })
  } catch {
    return null
  }
}
