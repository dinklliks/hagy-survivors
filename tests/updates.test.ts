import { describe, expect, it } from 'vitest'
import { SKIP_WAITING as WORKER_SKIP_WAITING } from '../src/pwa/precache.ts'
import {
  SKIP_WAITING,
  betweenRuns,
  offersUpdate,
  watchUpdates,
  type ControllerContainer,
  type RegistrationLike,
  type WorkerLike,
} from '../src/pwa/register.ts'
import { screenFor, type Screen } from '../src/ui/screens.ts'
import type { Choice, RunResult } from '../src/game/types.ts'

const RESULT: RunResult = {
  won: false,
  place: 'street',
  extra: false,
  elapsed: 90_000,
  level: 3,
  kills: 40,
  hitsTaken: 5,
  evolutions: 0,
  bossesBeaten: 0,
  coins: 12,
  chests: 0,
  daily: null,
  placeLevel: 0,
  spent: 0,
  jackpots: 0,
  elites: 0,
  character: 'hagy',
  met: [],
  cheated: false,
  weapons: [],
}
const CHOICE: Choice = {
  level: 2,
  offers: [
    { kind: 'weapon', id: 'card', level: 2 },
    { kind: 'passive', id: 'legs', level: 1 },
    { kind: 'filler', id: 'health' },
  ],
}

describe('offersUpdate', () => {
  it('offers a waiting version on the start and result screens', () => {
    expect(offersUpdate(true, 'start')).toBe(true)
    expect(offersUpdate(true, 'result')).toBe(true)
  })

  it('never during a run, its pause or countdown, or with the cards up', () => {
    for (const kind of ['none', 'pause', 'countdown', 'levelUp'] satisfies Screen['kind'][]) {
      expect(offersUpdate(true, kind)).toBe(false)
      expect(betweenRuns(kind)).toBe(false)
    }
  })

  it('offers nothing when no new version waits', () => {
    for (const kind of ['start', 'result', 'none', 'pause', 'countdown', 'levelUp'] satisfies Screen['kind'][]) {
      expect(offersUpdate(false, kind)).toBe(false)
    }
  })

  it('follows the loop: only a stopped loop is between runs', () => {
    const offered = (screen: Screen) => offersUpdate(true, screen.kind)
    expect(offered(screenFor({ kind: 'stopped' }))).toBe(true)
    expect(offered(screenFor({ kind: 'stopped' }, RESULT))).toBe(true)
    expect(offered(screenFor({ kind: 'running' }))).toBe(false)
    expect(offered(screenFor({ kind: 'paused' }))).toBe(false)
    expect(offered(screenFor({ kind: 'paused' }, RESULT))).toBe(false)
    expect(offered(screenFor({ kind: 'countdown', count: 2 }))).toBe(false)
    expect(offered(screenFor({ kind: 'choosing' }, null, CHOICE))).toBe(false)
    expect(offered(screenFor({ kind: 'choosing' }))).toBe(false)
  })
})

describe('SKIP_WAITING', () => {
  it('is the message the worker listens for', () => {
    expect(SKIP_WAITING).toBe(WORKER_SKIP_WAITING)
  })
})

// ---------- watchUpdates, with fake workers ----------

type Listener = () => void

function fakeWorker(state = 'installing') {
  const listeners: Listener[] = []
  const sent: unknown[] = []
  const worker: WorkerLike & { state: string } = {
    state,
    postMessage: (message) => void sent.push(message),
    addEventListener: (_type, listener) => void listeners.push(listener),
  }
  const setState = (next: string) => {
    worker.state = next
    for (const listener of listeners) listener()
  }
  return { worker, sent, setState }
}

function fakeSetup(controlled = true) {
  const found: Listener[] = []
  const changed: Listener[] = []
  const registration: { -readonly [K in keyof RegistrationLike]: RegistrationLike[K] } = {
    installing: null,
    waiting: null,
    addEventListener: (_type, listener) => void found.push(listener),
  }
  const container: { controller: unknown } & ControllerContainer = {
    controller: controlled ? {} : null,
    addEventListener: (_type, listener) => void changed.push(listener),
  }
  const ready: boolean[] = []
  let reloads = 0
  const hooks = { onReady: (r: boolean) => void ready.push(r), reload: () => void reloads++ }
  /** The browser found a new version and starts installing it. */
  const install = () => {
    const fake = fakeWorker()
    registration.installing = fake.worker
    for (const listener of found) listener()
    /** It finished installing: it waits behind the running worker, or (first visit) takes over. */
    const installed = () => {
      registration.installing = null
      if (container.controller != null) registration.waiting = fake.worker
      fake.setState('installed')
    }
    return { ...fake, installed }
  }
  const controllerChange = () => {
    for (const listener of changed) listener()
  }
  return { registration, container, hooks, ready, reloads: () => reloads, install, controllerChange }
}

describe('watchUpdates', () => {
  it('says at once whether a version already waits', () => {
    const none = fakeSetup()
    expect(watchUpdates(none.registration, none.container, none.hooks).ready()).toBe(false)
    expect(none.ready).toEqual([false])

    const waiting = fakeSetup()
    waiting.registration.waiting = fakeWorker('installed').worker
    expect(watchUpdates(waiting.registration, waiting.container, waiting.hooks).ready()).toBe(true)
    expect(waiting.ready).toEqual([true])
  })

  it('reports a new version once it has installed and waits', () => {
    const setup = fakeSetup()
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    const next = setup.install()
    expect(updates.ready()).toBe(false)
    next.installed()
    expect(updates.ready()).toBe(true)
    expect(setup.ready.at(-1)).toBe(true)
  })

  it('follows an install already under way when it starts watching', () => {
    const setup = fakeSetup()
    const fake = fakeWorker()
    setup.registration.installing = fake.worker
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    setup.registration.installing = null
    setup.registration.waiting = fake.worker
    fake.setState('installed')
    expect(updates.ready()).toBe(true)
    expect(setup.ready).toEqual([false, true])
  })

  it('offers nothing on the first visit: that worker takes over by itself', () => {
    const setup = fakeSetup(false)
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    setup.install().installed()
    expect(updates.ready()).toBe(false)
    expect(setup.ready.every((r) => !r)).toBe(true)
  })

  it('accepted, tells the waiting worker to take over and reloads once it controls the page', () => {
    const setup = fakeSetup()
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    const next = setup.install()
    next.installed()
    expect(setup.reloads()).toBe(0)
    expect(updates.accept()).toBe(true)
    expect(next.sent).toEqual([SKIP_WAITING])
    expect(setup.reloads()).toBe(0)
    setup.controllerChange()
    expect(setup.reloads()).toBe(1)
    setup.controllerChange()
    expect(setup.reloads()).toBe(1)
  })

  it('sends the update to the newest waiting version', () => {
    const setup = fakeSetup()
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    const first = setup.install()
    first.installed()
    const second = setup.install()
    second.installed()
    updates.accept()
    expect(first.sent).toEqual([])
    expect(second.sent).toEqual([SKIP_WAITING])
  })

  it('accepts nothing when no version waits', () => {
    const setup = fakeSetup()
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    expect(updates.accept()).toBe(false)
    setup.controllerChange()
    expect(setup.reloads()).toBe(0)
  })

  it('a takeover this page did not ask for (another tab) only updates the offer', () => {
    const setup = fakeSetup()
    const updates = watchUpdates(setup.registration, setup.container, setup.hooks)
    setup.install().installed()
    expect(updates.ready()).toBe(true)
    // Another tab accepted: the waiting worker is now the one in charge.
    setup.registration.waiting = null
    setup.controllerChange()
    expect(setup.reloads()).toBe(0)
    expect(updates.ready()).toBe(false)
    expect(setup.ready.at(-1)).toBe(false)
  })
})
