// Short freezes on big moments: after a boss goes down, an evolution (or a merge) or Hagy Mode
// starting, the run stands still for a few dozen ms (FREEZE_* in tuning.ts) while particles, damage numbers and the
// drawing go on, so the moment lands. Ordinary kills never freeze, and nothing freezes under reduced
// motion. Pure: main keeps the counter (`freezeLeft`) and steps the run by `frozenStep` each frame,
// so input still applies during a freeze but no run time passes.

import { FREEZE_BOSS_DOWN, FREEZE_EVOLVE, FREEZE_RAGE } from './game/tuning.ts'
import type { GameEvent, Ms } from './game/types.ts'

/** How long a step's events freeze the run: the longest of its big moments (not the sum), 0 for none. */
export function freezeFor(events: readonly GameEvent[], reducedMotion: boolean): Ms {
  if (reducedMotion) return 0
  let longest = 0
  for (const event of events) {
    const ms =
      event.type === 'bossDown'
        ? FREEZE_BOSS_DOWN
        : event.type === 'evolve' || event.type === 'merge'
          ? FREEZE_EVOLVE
          : event.type === 'rageStart'
            ? FREEZE_RAGE
            : 0
    if (ms > longest) longest = ms
  }
  return longest
}

/**
 * The run's step for a frame of `dt` with `freezeLeft` still to stand: 0 while the freeze covers the
 * whole frame, and only the part after it once it ends mid-frame, so a freeze takes exactly its own
 * length off the run's time.
 */
export function frozenStep(freezeLeft: Ms, dt: Ms): Ms {
  return Math.max(0, dt - Math.max(0, freezeLeft))
}

/** What is left of a freeze after a frame of `dt`, never below 0. */
export function thaw(freezeLeft: Ms, dt: Ms): Ms {
  return Math.max(0, freezeLeft - dt)
}
