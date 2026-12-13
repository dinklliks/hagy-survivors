// The frame loop: one requestAnimationFrame loop that steps the run, with the time step
// clamped per frame, an automatic pause when the page goes to the background, and a
// `choosing` status that holds the run still while the level-up cards (or a chest's reel) are up.
// The browser is injected (`LoopHost`), so tests run in plain Node with fakes.

import { MAX_FRAME_STEP, RESUME_COUNTDOWN } from './game/tuning.ts'
import type { InputAction, Ms, StepInput } from './game/types.ts'

/**
 * Where the loop is. `count` is the number showing in the resume countdown (3, 2, 1).
 * `choosing` is the level-up cards or a chest's reel: no frames, no run time, until a card is
 * picked or the reel is closed.
 */
export type LoopStatus =
  | { kind: 'stopped' }
  | { kind: 'running' }
  | { kind: 'choosing' }
  | { kind: 'paused' }
  | { kind: 'countdown'; count: number }

/** Advances the run by `dt` with the actions since the last call, in order. */
export type Tick = (dt: Ms, input: StepInput) => void

interface Listenable {
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

/** The parts of the browser the loop uses. */
export interface LoopHost {
  requestFrame(callback: (now: Ms) => void): number
  cancelFrame(id: number): void
  /** Fires `visibilitychange`; `hidden` is true while the page is in the background. */
  document: Listenable & { readonly hidden: boolean }
  /** Fires `blur` and `pagehide`. */
  window: Listenable
}

export function browserHost(): LoopHost {
  return {
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (id) => cancelAnimationFrame(id),
    document,
    window,
  }
}

export interface Loop {
  /** Kick-off: starts running and listening for the page going to the background. */
  start(): void
  /** Run over or leaving the screen: no more frames, no more listening. */
  stop(): void
  /**
   * Pause (the pause button; the page going to the background calls it too). From running it
   * releases everything held. A pause from `choosing` remembers it, so `resume` goes back to the cards.
   */
  pause(): void
  /**
   * The tap that resumes a pause: back to `choosing` at once if the pause came from the cards,
   * otherwise the 3-2-1 countdown, then running.
   */
  resume(): void
  /** The level-up cards are up: from running, stops the frames and releases everything held. */
  offer(): void
  /** A card was picked: from `choosing`, runs at once (no countdown) with `action` first in the queue. */
  choose(action: InputAction): void
  /**
   * An action the cards take without closing (the reroll): from `choosing`, one 0 ms step with
   * just `action`, right away; the loop stays `choosing`. Dropped otherwise.
   */
  act(action: InputAction): void
  /** Queue an action for the next step. Dropped unless running. */
  input(action: InputAction): void
  status(): LoopStatus
}

export interface LoopOptions {
  host?: LoopHost
  /** Runs on every status change, and each time the countdown number changes. */
  onStatus?: (status: LoopStatus) => void
}

/** Time one frame may advance the run: the real gap, clamped to 0..MAX_FRAME_STEP. */
export function frameStep(last: Ms, now: Ms): Ms {
  return Math.min(MAX_FRAME_STEP, Math.max(0, now - last))
}

/** The number to show with `remaining` countdown time left. */
export function countdownNumber(remaining: Ms): number {
  return Math.ceil(remaining / 1000)
}

const PAUSE_EVENTS = [
  ['window', 'blur'],
  ['window', 'pagehide'],
  ['document', 'visibilitychange'],
] as const

/**
 * Drives `tick` once per frame while running. Background time never reaches the run: each
 * frame's step is clamped, no frames run while paused or choosing, and leaving the page
 * (`visibilitychange` to hidden, `blur`, `pagehide`) pauses at once. Pausing from running, and
 * `offer`, step 0 ms with a `releaseAll` (after any actions still queued), so the player stops.
 * Coming back stays paused until `resume()`, which counts down 3-2-1 before the run goes on, or
 * goes straight back to the cards if they were up. After `choose`, the first frame is 0 ms.
 *
 * `offer` is usually called from inside `tick` (main sees the `levelUp` event). The 0 ms release
 * step then runs right after that tick returns, never nested inside it.
 */
export function createLoop(tick: Tick, options: LoopOptions = {}): Loop {
  const host = options.host ?? browserHost()
  const onStatus = options.onStatus ?? (() => {})

  let status: LoopStatus = { kind: 'stopped' }
  let queue: InputAction[] = []
  let frameId: number | null = null
  /** Time of the last frame, or `null` if the next frame is the first since (re)starting. */
  let last: Ms | null = null
  let countdownLeft: Ms = 0
  /** Where `resume` goes: the countdown and then running, or straight back to the cards. */
  let resumeTo: 'running' | 'choosing' = 'running'
  /** True while `tick` runs, so a release asked for from inside it waits until it returns. */
  let ticking = false
  let releaseAfterTick = false

  function setStatus(next: LoopStatus): void {
    status = next
    onStatus(next)
  }

  function schedule(): void {
    if (frameId === null) frameId = host.requestFrame(frame)
  }

  function halt(): void {
    if (frameId !== null) host.cancelFrame(frameId)
    frameId = null
    last = null
  }

  function runTick(dt: Ms, input: StepInput): void {
    ticking = true
    try {
      tick(dt, input)
    } finally {
      ticking = false
    }
    if (releaseAfterTick) {
      releaseAfterTick = false
      // The tick may have stopped the loop (the run ended in the same step).
      if (status.kind !== 'stopped') release()
    }
  }

  /** Steps 0 ms with what's still queued and then `releaseAll`. */
  function release(): void {
    if (ticking) {
      releaseAfterTick = true
      return
    }
    const input = [...queue, { type: 'releaseAll' } as const]
    queue = []
    runTick(0, input)
  }

  function frame(now: Ms): void {
    frameId = null
    const dt = last === null ? 0 : frameStep(last, now)
    last = now

    if (status.kind === 'running') {
      const input = queue
      queue = []
      runTick(dt, input)
    } else if (status.kind === 'countdown') {
      countdownLeft -= dt
      if (countdownLeft <= 0) setStatus({ kind: 'running' })
      else if (countdownNumber(countdownLeft) !== status.count) {
        setStatus({ kind: 'countdown', count: countdownNumber(countdownLeft) })
      }
    }

    // `tick` may have stopped, paused or offered.
    if (status.kind === 'running' || status.kind === 'countdown') schedule()
  }

  const onVisibility = () => {
    if (host.document.hidden) loop.pause()
  }
  const onLeave = () => loop.pause()
  const listener = (type: string) => (type === 'visibilitychange' ? onVisibility : onLeave)

  const loop: Loop = {
    start() {
      if (status.kind !== 'stopped') return
      queue = []
      resumeTo = 'running'
      for (const [target, type] of PAUSE_EVENTS) host[target].addEventListener(type, listener(type))
      setStatus({ kind: 'running' })
      schedule()
    },

    stop() {
      if (status.kind === 'stopped') return
      halt()
      queue = []
      releaseAfterTick = false
      for (const [target, type] of PAUSE_EVENTS) host[target].removeEventListener(type, listener(type))
      setStatus({ kind: 'stopped' })
    },

    pause() {
      const from = status.kind
      if (from !== 'running' && from !== 'countdown' && from !== 'choosing') return
      halt()
      resumeTo = from === 'choosing' ? 'choosing' : 'running'
      if (from === 'running') release()
      // The release step may have stopped the loop (the pending actions ended the run).
      if (loop.status().kind !== 'stopped') setStatus({ kind: 'paused' })
    },

    resume() {
      if (status.kind !== 'paused') return
      if (resumeTo === 'choosing') {
        setStatus({ kind: 'choosing' })
        return
      }
      countdownLeft = RESUME_COUNTDOWN
      setStatus({ kind: 'countdown', count: countdownNumber(countdownLeft) })
      schedule()
    },

    offer() {
      if (status.kind !== 'running') return
      halt()
      release()
      if (loop.status().kind !== 'stopped') setStatus({ kind: 'choosing' })
    },

    choose(action) {
      if (status.kind !== 'choosing') return
      // Anything sent on the switch to running (main re-sends the stick's direction) comes after.
      queue = [action]
      resumeTo = 'running'
      setStatus({ kind: 'running' })
      schedule()
    },

    act(action) {
      if (status.kind !== 'choosing' || ticking) return
      runTick(0, [action])
    },

    input(action) {
      if (status.kind === 'running') queue.push(action)
    },

    status: () => status,
  }
  return loop
}
