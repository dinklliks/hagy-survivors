// The service worker, built to `sw.js` at the base path by the precache plugin in vite.config.ts,
// which also puts this build's cache name and file list in front of it as `__SURVIVORS_BUILD__`.
// It is a classic script: it must import nothing the game's own code imports (a shared module
// would become a chunk it can't load), and the plugin fails the build if it does.
//
// Install: every file of the build into `survivors-<build hash>`, fetched past the HTTP cache.
// It doesn't take over by itself while an older worker runs a page: it waits until the page,
// offered the update between runs (pwa/register.ts), sends `SKIP_WAITING`. Activate: delete this
// game's older caches only (pwa/precache.ts `staleCaches`), then control the open pages. Fetch: a
// GET inside the scope is answered from this build's cache, a page load with the game's one page,
// anything missing from the network.

import { APP_PAGE, SKIP_WAITING, staleCaches } from './precache.ts'

/** Written by the build: this build's cache and the files in it (paths relative to the worker). */
declare const __SURVIVORS_BUILD__: { cache: string; files: string[] }

// The few worker types used here. The project's `lib` is DOM, and adding WebWorker beside it
// clashes, so they're spelled out.
interface ExtendableEventLike extends Event {
  waitUntil(promise: Promise<unknown>): void
}
interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request
  respondWith(response: Promise<Response>): void
}
interface MessageEventLike extends Event {
  readonly data: unknown
}
interface WorkerScope {
  readonly registration: { readonly scope: string }
  readonly clients: { claim(): Promise<void> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEventLike) => void): void
  addEventListener(type: 'fetch', listener: (event: FetchEventLike) => void): void
  addEventListener(type: 'message', listener: (event: MessageEventLike) => void): void
}

const worker = self as unknown as WorkerScope
const BUILD = __SURVIVORS_BUILD__

worker.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(BUILD.cache)
      .then((cache) => cache.addAll(BUILD.files.map((file) => new Request(file, { cache: 'reload' })))),
  )
})

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(staleCaches(keys, BUILD.cache).map((key) => caches.delete(key))))
      .then(() => worker.clients.claim()),
  )
})

// The page accepted the update between runs: take over now (activate, then `clients.claim()`), and
// the page reloads into this build once it's in control.
worker.addEventListener('message', (event) => {
  if (event.data === SKIP_WAITING) void worker.skipWaiting()
})

worker.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(worker.registration.scope)) return
  event.respondWith(fromCache(request))
})

async function fromCache(request: Request): Promise<Response> {
  const cache = await caches.open(BUILD.cache)
  const hit = await cache.match(request.mode === 'navigate' ? APP_PAGE : request, { ignoreVary: true })
  return hit ?? fetch(request)
}
