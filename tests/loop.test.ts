import { describe, expect, it } from 'vitest'
import { countdownNumber, createLoop, frameStep } from '../src/loop.ts'
import type { Loop, LoopHost, LoopStatus, Tick } from '../src/loop.ts'
import { MAX_FRAME_STEP, RESUME_COUNTDOWN } from '../src/game/tuning.ts'
import type { InputAction, Ms, StepInput } from '../src/game/types.ts'

const RIGHT: InputAction = { type: 'move', vector: { x: 1, y: 0 } }
const DOWN: InputAction = { type: 'move', vector: { x: 0, y: 1 } }
const RELEASE: InputAction = { type: 'releaseAll' }
const PICK_1: InputAction = { type: 'choose', index: 1 }
const REROLL: InputAction = { type: 'reroll' }

// Plain Node, no DOM: a fake frame scheduler and fake event targets.
function fakeTarget() {
  const listeners = new Map<string, Set<() => void>>()
  return {
    addEventListener(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(fn)
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn)
    },
    fire(type: string) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn()
    },
    count: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
  }
}

/** `tick` defaults to recording each tick in `ticks`. `react` sees each status after it's recorded. */
function fakes(tick?: Tick, react?: (status: LoopStatus, loop: Loop) => void) {
  let pending: { id: number; callback: (now: Ms) => void } | null = null
  let nextId = 1
  let now = 1000
  const doc = Object.assign(fakeTarget(), { hidden: false })
  const win = fakeTarget()
  const host: LoopHost = {
    requestFrame(callback) {
      pending = { id: nextId++, callback }
      return pending.id
    },
    cancelFrame(id) {
      if (pending?.id === id) pending = null
    },
    document: doc,
    window: win,
  }
  const ticks: { dt: Ms; input: StepInput }[] = []
  const statuses: LoopStatus[] = []
  const loop = createLoop(tick ?? ((dt, input) => ticks.push({ dt, input })), {
    host,
    onStatus: (s) => {
      statuses.push(s)
      react?.(s, loop)
    },
  })
  /** Run the pending frame `gap` ms after the previous one. Returns false if none was scheduled. */
  const frame = (gap: Ms): boolean => {
    now += gap
    const p = pending
    if (p === null) return false
    pending = null
    p.callback(now)
    return true
  }
  /** Let `ms` of real time go by with no frame (the page in the background, or the cards up). */
  const wait = (ms: Ms) => {
    now += ms
  }
  return { loop, doc, win, ticks, statuses, frame, wait, scheduled: () => pending !== null }
}

const kinds = (statuses: LoopStatus[]) => statuses.map((s) => (s.kind === 'countdown' ? s.count : s.kind))
const runTime = (ticks: { dt: Ms }[]) => ticks.reduce((sum, t) => sum + t.dt, 0)

describe('frameStep', () => {
  it('passes a normal frame through', () => {
    expect(frameStep(1000, 1016)).toBe(16)
  })

  it('clamps a stall or a background gap', () => {
    expect(frameStep(1000, 1000 + 30_000)).toBe(MAX_FRAME_STEP)
  })

  it('never goes backwards', () => {
    expect(frameStep(1000, 990)).toBe(0)
  })
})

describe('countdownNumber', () => {
  it('counts 3, 2, 1', () => {
    expect(countdownNumber(RESUME_COUNTDOWN)).toBe(3)
    expect(countdownNumber(2001)).toBe(3)
    expect(countdownNumber(2000)).toBe(2)
    expect(countdownNumber(1)).toBe(1)
  })
})

describe('createLoop', () => {
  it('starts stopped and does nothing until start', () => {
    const { loop, scheduled } = fakes()
    expect(loop.status()).toEqual({ kind: 'stopped' })
    expect(scheduled()).toBe(false)
  })

  it('ticks once per frame, the first frame with 0, later ones clamped', () => {
    const { loop, ticks, frame } = fakes()
    loop.start()
    expect(loop.status()).toEqual({ kind: 'running' })
    frame(16)
    frame(16)
    frame(5_000)
    expect(ticks.map((t) => t.dt)).toEqual([0, 16, MAX_FRAME_STEP])
  })

  it('hands queued input to the next tick, in order, once', () => {
    const { loop, ticks, frame } = fakes()
    loop.start()
    loop.input(DOWN)
    loop.input(RIGHT)
    frame(16)
    frame(16)
    expect(ticks[0].input).toEqual([DOWN, RIGHT])
    expect(ticks[1].input).toEqual([])
  })

  it.each([
    ['blur', 'window'],
    ['pagehide', 'window'],
    ['visibilitychange', 'document'],
  ] as const)('pauses on %s, releasing everything with a 0 ms step', (type, target) => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.loop.input(RIGHT)
    if (target === 'document') f.doc.hidden = true
    ;(target === 'window' ? f.win : f.doc).fire(type)
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [RIGHT, RELEASE] })
    expect(f.scheduled()).toBe(false)
  })

  it('ignores visibilitychange back to visible', () => {
    const { loop, doc, ticks } = fakes()
    loop.start()
    doc.fire('visibilitychange')
    expect(loop.status()).toEqual({ kind: 'running' })
    expect(ticks).toEqual([])
  })

  it('background time never reaches the run, and coming back stays paused', () => {
    const { loop, doc, ticks, frame } = fakes()
    loop.start()
    frame(16)
    doc.hidden = true
    doc.fire('visibilitychange')
    expect(frame(60_000)).toBe(false)
    doc.hidden = false
    doc.fire('visibilitychange')
    expect(loop.status()).toEqual({ kind: 'paused' })
    expect(runTime(ticks)).toBe(0)
  })

  it('drops input while paused', () => {
    const { loop, ticks, frame } = fakes()
    loop.start()
    loop.pause()
    loop.input(RIGHT)
    loop.resume()
    for (let i = 0; i < 100; i++) frame(MAX_FRAME_STEP)
    expect(ticks.every((t) => t.input.every((a) => a.type === 'releaseAll'))).toBe(true)
  })

  it('resume counts down 3-2-1 before running, with no run time meanwhile', () => {
    const { loop, ticks, statuses, frame } = fakes()
    loop.start()
    loop.pause()
    const ticksAtPause = ticks.length
    loop.resume()
    expect(loop.status()).toEqual({ kind: 'countdown', count: 3 })
    // First frame after resume is 0 ms; then 3000 ms in 50 ms frames.
    frame(16)
    for (let i = 0; i < RESUME_COUNTDOWN / MAX_FRAME_STEP - 1; i++) frame(MAX_FRAME_STEP)
    expect(loop.status()).toEqual({ kind: 'countdown', count: 1 })
    expect(ticks.length).toBe(ticksAtPause)
    frame(MAX_FRAME_STEP)
    expect(loop.status()).toEqual({ kind: 'running' })
    expect(kinds(statuses)).toEqual(['running', 'paused', 3, 2, 1, 'running'])
    frame(16)
    expect(ticks.slice(ticksAtPause).map((t) => t.dt)).toEqual([16])
  })

  it('a clamped background gap does not skip the countdown', () => {
    const { loop, frame } = fakes()
    loop.start()
    loop.pause()
    loop.resume()
    frame(16)
    frame(60_000)
    expect(loop.status()).toEqual({ kind: 'countdown', count: 3 })
  })

  it('leaving during the countdown pauses again without a tick', () => {
    const { loop, win, ticks, frame, scheduled } = fakes()
    loop.start()
    loop.pause()
    const ticksAtPause = ticks.length
    loop.resume()
    frame(16)
    win.fire('blur')
    expect(loop.status()).toEqual({ kind: 'paused' })
    expect(ticks.length).toBe(ticksAtPause)
    expect(scheduled()).toBe(false)
    loop.resume()
    expect(loop.status()).toEqual({ kind: 'countdown', count: 3 })
  })

  it('resume does nothing unless paused', () => {
    const { loop, statuses } = fakes()
    loop.resume()
    loop.start()
    loop.resume()
    expect(statuses).toEqual([{ kind: 'running' }])
  })

  it('stop ends the frames and the listening', () => {
    const { loop, doc, win, ticks, scheduled } = fakes()
    loop.start()
    expect(doc.count() + win.count()).toBe(3)
    loop.stop()
    expect(loop.status()).toEqual({ kind: 'stopped' })
    expect(scheduled()).toBe(false)
    expect(doc.count() + win.count()).toBe(0)
    win.fire('blur')
    expect(ticks).toEqual([])
  })

  it('a tick that stops the loop schedules no more frames', () => {
    let stopNext = false
    let loop: Loop | null = null
    const f = fakes(() => {
      if (stopNext) loop?.stop()
    })
    loop = f.loop
    loop.start()
    f.frame(16)
    stopNext = true
    f.frame(16)
    expect(loop.status()).toEqual({ kind: 'stopped' })
    expect(f.frame(16)).toBe(false)
    expect(f.doc.count() + f.win.count()).toBe(0)
  })
})

describe('pause releases what is held', () => {
  it('releaseAll comes after everything still queued', () => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.loop.input(DOWN)
    f.loop.input(RIGHT)
    f.loop.pause()
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [DOWN, RIGHT, RELEASE] })
  })

  it('pausing during the countdown sends no second releaseAll', () => {
    const f = fakes()
    f.loop.start()
    f.loop.pause()
    f.loop.resume()
    f.loop.pause()
    expect(f.ticks.filter((t) => t.input.some((a) => a.type === 'releaseAll'))).toHaveLength(1)
  })
})

describe('the level-up cards (choosing)', () => {
  it('offer from running stops the frames and steps 0 ms with the queue and releaseAll', () => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.loop.input(RIGHT)
    f.loop.offer()
    expect(f.loop.status()).toEqual({ kind: 'choosing' })
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [RIGHT, RELEASE] })
    expect(f.scheduled()).toBe(false)
    expect(kinds(f.statuses)).toEqual(['running', 'choosing'])
  })

  it('offer does nothing unless running', () => {
    const f = fakes()
    f.loop.offer()
    expect(f.loop.status()).toEqual({ kind: 'stopped' })
    f.loop.start()
    f.loop.pause()
    f.loop.offer()
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    f.loop.resume()
    f.loop.offer()
    expect(f.loop.status()).toEqual({ kind: 'countdown', count: 3 })
    expect(f.ticks).toHaveLength(1) // only the pause's release step
  })

  it('offer from inside a tick runs its release step after that tick, never nested', () => {
    let depth = 0
    let offerNow = false
    let loop: Loop | null = null
    const seen: { dt: Ms; input: StepInput; depth: number }[] = []
    const f = fakes((dt, input) => {
      depth++
      seen.push({ dt, input, depth })
      if (offerNow) {
        offerNow = false
        loop?.input(DOWN) // sent during the tick, before the cards go up
        loop?.offer()
        expect(loop?.status()).toEqual({ kind: 'choosing' })
      }
      depth--
    })
    loop = f.loop
    loop.start()
    f.frame(16)
    offerNow = true
    f.frame(16)
    expect(seen.map((s) => s.depth)).toEqual([1, 1, 1])
    expect(seen.at(-1)).toEqual({ dt: 0, input: [DOWN, RELEASE], depth: 1 })
    expect(loop.status()).toEqual({ kind: 'choosing' })
    expect(f.scheduled()).toBe(false)
  })

  it('a release step that ends the run leaves the loop stopped, not choosing', () => {
    let loop: Loop | null = null
    const f = fakes((_dt, input) => {
      if (input.some((a) => a.type === 'releaseAll')) loop?.stop()
    })
    loop = f.loop
    loop.start()
    loop.offer()
    expect(loop.status()).toEqual({ kind: 'stopped' })
  })

  it('drops input while choosing', () => {
    const f = fakes()
    f.loop.start()
    f.loop.offer()
    f.loop.input(RIGHT)
    f.loop.choose(PICK_1)
    f.frame(16)
    expect(f.ticks.at(-1)!.input).toEqual([PICK_1])
  })

  it('choose runs at once, no countdown, with the pick first in the queue', () => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.loop.offer()
    f.loop.choose(PICK_1)
    expect(f.loop.status()).toEqual({ kind: 'running' })
    f.loop.input(RIGHT)
    f.frame(16)
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [PICK_1, RIGHT] })
    expect(kinds(f.statuses)).toEqual(['running', 'choosing', 'running'])
  })

  it('an action sent on the switch to running comes after the pick', () => {
    // Main re-sends the stick's direction on every switch to running.
    const f = fakes(undefined, (s, loop) => {
      if (s.kind === 'running') loop.input(DOWN)
    })
    f.loop.start()
    f.frame(16)
    f.loop.offer()
    f.loop.choose(PICK_1)
    f.frame(16)
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [PICK_1, DOWN] })
  })

  it('act steps 0 ms at once with just its action and stays on the cards', () => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.loop.offer()
    const before = f.ticks.length
    f.loop.act(REROLL)
    expect(f.ticks.slice(before)).toEqual([{ dt: 0, input: [REROLL] }])
    expect(f.loop.status()).toEqual({ kind: 'choosing' })
    // No frames start: the run still holds still until a pick.
    expect(f.scheduled()).toBe(false)
    expect(kinds(f.statuses)).toEqual(['running', 'choosing'])
    f.loop.choose(PICK_1)
    f.frame(16)
    expect(f.ticks.at(-1)).toEqual({ dt: 0, input: [PICK_1] })
  })

  it('act does nothing unless choosing', () => {
    const f = fakes()
    f.loop.act(REROLL)
    expect(f.ticks).toEqual([])
    f.loop.start()
    f.loop.act(REROLL)
    f.frame(16)
    expect(f.ticks.at(-1)!.input).toEqual([])
    f.loop.offer()
    f.loop.pause()
    const before = f.ticks.length
    f.loop.act(REROLL)
    expect(f.ticks.length).toBe(before)
    expect(f.loop.status()).toEqual({ kind: 'paused' })
  })

  it('choose does nothing unless choosing', () => {
    const f = fakes()
    f.loop.choose(PICK_1)
    expect(f.loop.status()).toEqual({ kind: 'stopped' })
    f.loop.start()
    f.loop.choose(PICK_1)
    f.frame(16)
    expect(f.ticks.at(-1)!.input).toEqual([])
    f.loop.offer()
    f.loop.pause()
    f.loop.choose(PICK_1)
    expect(f.loop.status()).toEqual({ kind: 'paused' })
  })

  it('time with the cards up never reaches the run', () => {
    const f = fakes()
    f.loop.start()
    f.frame(16)
    f.frame(16)
    const before = runTime(f.ticks)
    f.loop.offer()
    f.wait(60_000)
    expect(f.frame(16)).toBe(false)
    f.loop.choose(PICK_1)
    f.frame(16) // first frame after the pick: 0 ms
    expect(runTime(f.ticks)).toBe(before)
    f.frame(16)
    expect(runTime(f.ticks)).toBe(before + 16)
  })

  it('a second offer right after a pick (two level-ups) passes no time', () => {
    let offerNext = false
    let loop: Loop | null = null
    const seen: { dt: Ms; input: StepInput }[] = []
    const f = fakes((dt, input) => {
      seen.push({ dt, input })
      if (offerNext && input.some((a) => a.type === 'choose')) {
        offerNext = false
        loop?.offer()
      }
    })
    loop = f.loop
    loop.start()
    f.frame(16)
    loop.offer()
    offerNext = true
    loop.choose(PICK_1)
    f.frame(16)
    expect(loop.status()).toEqual({ kind: 'choosing' })
    expect(seen.slice(-2)).toEqual([
      { dt: 0, input: [PICK_1] },
      { dt: 0, input: [RELEASE] },
    ])
    expect(f.scheduled()).toBe(false)
  })

  it.each([
    ['blur', 'window'],
    ['pagehide', 'window'],
    ['visibilitychange', 'document'],
  ] as const)('leaving the page with the cards up (%s) pauses without a tick', (type, target) => {
    const f = fakes()
    f.loop.start()
    f.loop.offer()
    const ticksAtOffer = f.ticks.length
    if (target === 'document') f.doc.hidden = true
    ;(target === 'window' ? f.win : f.doc).fire(type)
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    expect(f.ticks.length).toBe(ticksAtOffer)
    expect(f.scheduled()).toBe(false)
  })

  it('resume after a pause from choosing goes straight back to the cards', () => {
    const f = fakes()
    f.loop.start()
    f.loop.offer()
    f.loop.pause()
    f.loop.resume()
    expect(f.loop.status()).toEqual({ kind: 'choosing' })
    expect(f.scheduled()).toBe(false)
    expect(kinds(f.statuses)).toEqual(['running', 'choosing', 'paused', 'choosing'])
  })

  it('a pause from running after a pick still resumes through the countdown', () => {
    const f = fakes()
    f.loop.start()
    f.loop.offer()
    f.loop.pause()
    f.loop.resume()
    f.loop.choose(PICK_1)
    f.frame(16)
    f.loop.pause()
    f.loop.resume()
    expect(f.loop.status()).toEqual({ kind: 'countdown', count: 3 })
  })

  it('background time never reaches the run in any status', () => {
    const f = fakes()
    const away = () => {
      f.doc.hidden = true
      f.doc.fire('visibilitychange')
      f.wait(60_000)
      expect(f.frame(16)).toBe(false)
      f.doc.hidden = false
      f.doc.fire('visibilitychange')
    }
    // Stopped.
    away()
    f.loop.start()
    f.frame(16)
    // Running.
    away()
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    // Paused.
    away()
    f.loop.resume()
    f.frame(16)
    // Countdown.
    away()
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    f.loop.resume()
    f.frame(16)
    for (let i = 0; i < RESUME_COUNTDOWN / MAX_FRAME_STEP; i++) f.frame(MAX_FRAME_STEP)
    expect(f.loop.status()).toEqual({ kind: 'running' })
    f.frame(16)
    f.loop.offer()
    // Choosing.
    away()
    expect(f.loop.status()).toEqual({ kind: 'paused' })
    f.loop.resume()
    expect(f.loop.status()).toEqual({ kind: 'choosing' })
    f.loop.choose(PICK_1)
    f.frame(16)
    // The only run time: one 16 ms frame after the countdown; every first frame back is 0 ms.
    expect(runTime(f.ticks)).toBe(16)
  })

  it('stop from choosing ends everything', () => {
    const f = fakes()
    f.loop.start()
    f.loop.offer()
    f.loop.stop()
    expect(f.loop.status()).toEqual({ kind: 'stopped' })
    expect(f.doc.count() + f.win.count()).toBe(0)
    f.loop.choose(PICK_1)
    expect(f.loop.status()).toEqual({ kind: 'stopped' })
  })
})
