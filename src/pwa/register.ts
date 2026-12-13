// Registers the service worker (pwa/sw.ts, built to `sw.js`) with the base path as its scope, the
// same scope as the manifest's. Only in a build: the dev server has no `sw.js`. This file must not
// import pwa/precache.ts, which the worker imports: a module shared by the page and the worker
// would be split into a chunk the worker can't load (the test ties the two names together).
//
// Updates between runs: a new build's worker installs beside the running one and waits (it never
// takes over by itself). `watchUpdates` tells main when one waits; the start and result screens
// offer it (`offersUpdate`: never during a run, the pause, the countdown or the cards). Accepted,
// the waiting worker is told to take over (`SKIP_WAITING`), and once it controls the page the page
// reloads into the new build.

import type { Screen } from '../ui/screens.ts'

/**
 * The message that tells a waiting worker to take over now. pwa/sw.ts listens for precache.ts's
 * copy of it (the worker can't import this file); the test checks the two are the same.
 */
export const SKIP_WAITING = 'survivors:skip-waiting'

/** The part of `navigator.serviceWorker` used here. */
export interface WorkerContainer<R = unknown> {
  register(url: string, options: { scope: string }): Promise<R>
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
export async function registerWorker<R>(container: WorkerContainer<R> | undefined, base: string): Promise<R | null> {
  if (!container) return null
  try {
    return await container.register(workerUrl(base), { scope: scopeOf(base) })
  } catch {
    return null
  }
}

// ---------- Updates ----------

/** Between runs: the start screen, or a run's result. Nothing is lost by reloading there. */
export function betweenRuns(screen: Screen['kind']): boolean {
  return screen === 'start' || screen === 'result'
}

/**
 * Whether to offer the new version: one waits, and the screen up is between runs. Never during a
 * run, its pause or countdown, or with the level-up cards up.
 */
export function offersUpdate(waiting: boolean, screen: Screen['kind']): boolean {
  return waiting && betweenRuns(screen)
}

/** The part of a `ServiceWorker` used here. */
export interface WorkerLike {
  readonly state: string
  postMessage(message: unknown): void
  addEventListener(type: 'statechange', listener: () => void): void
}

/** The part of a `ServiceWorkerRegistration` used here. */
export interface RegistrationLike {
  readonly installing: WorkerLike | null
  readonly waiting: WorkerLike | null
  addEventListener(type: 'updatefound', listener: () => void): void
}

/** The part of `navigator.serviceWorker` the updates use. */
export interface ControllerContainer {
  /** The worker running this page, `null` on its first visit (or a hard reload). */
  readonly controller: unknown
  addEventListener(type: 'controllerchange', listener: () => void): void
}

export interface UpdateHooks {
  /** Whether a new version waits, called at once and whenever that may have changed. */
  onReady(ready: boolean): void
  /** The new version controls the page after `accept`: load it (main holds this until between runs). */
  reload(): void
}

export interface Updates {
  /** Whether a new version waits to take over this page. */
  ready(): boolean
  /** Tells the waiting worker to take over; `false` (nothing sent) when none waits. */
  accept(): boolean
}

/**
 * Watches `registration` for a new version that waits behind the worker running this page: one
 * already waiting, or one that finishes installing later. A worker that installs on the first
 * visit (no worker runs the page) takes over by itself and is no update. After `accept`, the
 * controller's change reloads the page, once; a change this page didn't ask for (another tab
 * accepted) only updates the offer.
 */
export function watchUpdates(registration: RegistrationLike, container: ControllerContainer, hooks: UpdateHooks): Updates {
  let accepted = false
  let reloading = false
  const ready = (): boolean => registration.waiting !== null && container.controller != null
  const notify = (): void => hooks.onReady(ready())
  const follow = (worker: WorkerLike | null): void => {
    worker?.addEventListener('statechange', notify)
  }

  follow(registration.installing)
  registration.addEventListener('updatefound', () => follow(registration.installing))
  container.addEventListener('controllerchange', () => {
    if (accepted && !reloading) {
      reloading = true
      hooks.reload()
    } else if (!accepted) notify()
  })
  notify()

  return {
    ready,
    accept() {
      const next = registration.waiting
      if (next === null) return false
      accepted = true
      next.postMessage(SKIP_WAITING)
      return true
    },
  }
}
