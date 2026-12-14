// Hagy's body: walking toward the stick with quick acceleration and deceleration, a speed cap,
// a facing direction, his health and the moment of protection after a hit (run.ts applies the
// hits), a pull from outside (the lifeguard's rescue ring) added to his walk, and a slow from
// outside (the capo's chant) on his top speed. Changed in place, with plain numbers and no new objects, since it runs every frame
// (vec.ts returns new objects, so it isn't used here).

import type { Ms } from './types.ts'
import {
  HAGY_ACCEL,
  HAGY_DECEL,
  HAGY_HURT_PROTECTION,
  HAGY_MAX_HEALTH,
  HAGY_MAX_SPEED,
  HAGY_PULL_HOLD,
  HAGY_RADIUS,
} from './tuning.ts'

/**
 * Hagy during a run. It has `x` and `y`, so it can be passed as a `Vec` (the camera follows it).
 * World in metres, top-down, +y down the screen.
 */
export interface Hagy {
  /** Centre of his body on the ground. */
  x: number
  y: number
  /** Velocity, in m/s. */
  vx: number
  vy: number
  /** Where he looks (and the slipper flies), length 1. Kept while standing. */
  faceX: number
  faceY: number
  health: number
  /** ms left in which no touch hurts him (after a hit); he blinks while it's above 0. */
  protection: Ms
  /** A pull from outside (`pullHagy`), in m/s, added to his walk while `pullLeft` is above 0. */
  pullX: number
  pullY: number
  /** ms of the pull left; 0 for none. */
  pullLeft: Ms
  /** A slow from outside (`slowHagy`): his top speed's share while `slowLeft` is above 0 (1 for none). */
  slow: number
  /** ms of the slow left; 0 for none. */
  slowLeft: Ms
}

/** Hagy's numbers, so upgrades and passives can pass changed copies without touching `tuning.ts`. */
export interface HagyTuning {
  /** m/s at full stick. */
  readonly maxSpeed: number
  /** m/s² while speeding up toward the stick. */
  readonly accel: number
  /** m/s² while slowing down, stopping or turning. */
  readonly decel: number
  /** Body radius, in metres. */
  readonly radius: number
  /** Health at the start of a run. */
  readonly maxHealth: number
  /** ms of protection after a hit. */
  readonly protection: Ms
}

export const HAGY_TUNING: HagyTuning = {
  maxSpeed: HAGY_MAX_SPEED,
  accel: HAGY_ACCEL,
  decel: HAGY_DECEL,
  radius: HAGY_RADIUS,
  maxHealth: HAGY_MAX_HEALTH,
  protection: HAGY_HURT_PROTECTION,
}

/**
 * Hagy at the start of a run: standing on the origin (the road's centre line), facing up the
 * street, full health, unprotected.
 */
export function createHagy(tuning: HagyTuning = HAGY_TUNING): Hagy {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: 0,
    faceY: -1,
    health: tuning.maxHealth,
    protection: 0,
    pullX: 0,
    pullY: 0,
    pullLeft: 0,
    slow: 1,
    slowLeft: 0,
  }
}

/**
 * Pulls Hagy (`dx`, `dy`) metres over the next `ms` ms (the lifeguard's rescue ring), on top of
 * his walk (`stepHagy`); a new pull replaces one under way. Nothing for `ms` of 0 or less.
 */
export function pullHagy(hagy: Hagy, dx: number, dy: number, ms: Ms): void {
  if (!(ms > 0)) return
  hagy.pullX = (dx * 1000) / ms
  hagy.pullY = (dy * 1000) / ms
  hagy.pullLeft = ms
}

/**
 * Slows Hagy to `scale` of his top speed for the next `ms` ms (the capo's chant), in `stepHagy`.
 * With a slow already on, the stronger share and the longer time are kept. Nothing for `ms` of 0
 * or less, or a `scale` that isn't below 1.
 */
export function slowHagy(hagy: Hagy, scale: number, ms: Ms): void {
  if (!(ms > 0) || !(scale < 1)) return
  const share = Math.max(0, scale)
  hagy.slow = hagy.slowLeft > 0 ? Math.min(hagy.slow, share) : share
  hagy.slowLeft = Math.max(hagy.slowLeft, ms)
}

/**
 * Moves `hagy` in place by `dt` ms with the stick at (`moveX`, `moveY`) (length 0..1; longer is
 * treated as 1). The velocity moves toward stick × `maxSpeed`, at `accel` while speeding up and at
 * `decel` otherwise (stopping, slowing or turning), and never exceeds `maxSpeed`. He faces the
 * stick's direction while it's held and keeps his facing when it's let go. No borders: the street
 * repeats forever. While a slow is on (`slowHagy`), `maxSpeed` is cut to its share for the step,
 * then the slow counts down.
 *
 * While a pull is on (`pullHagy`), it moves him too, for as much of `dt` as it has left; his own
 * walk against it then counts only up to HAGY_PULL_HOLD of the pull's speed, so walking away
 * cancels at most that share of it (his velocity is kept: the stick still steers him).
 */
export function stepHagy(
  hagy: Hagy,
  moveX: number,
  moveY: number,
  dt: Ms,
  tuning: HagyTuning = HAGY_TUNING,
): void {
  const seconds = Math.max(0, dt) / 1000
  const top = hagy.slowLeft > 0 ? tuning.maxSpeed * hagy.slow : tuning.maxSpeed
  if (hagy.slowLeft > 0) {
    hagy.slowLeft = Math.max(0, hagy.slowLeft - Math.max(0, dt))
    if (hagy.slowLeft === 0) hagy.slow = 1
  }

  const stick = Math.hypot(moveX, moveY)
  const k = stick > 1 ? 1 / stick : 1
  const targetX = moveX * k * top
  const targetY = moveY * k * top

  const rate =
    Math.hypot(targetX, targetY) > Math.hypot(hagy.vx, hagy.vy) ? tuning.accel : tuning.decel
  let dx = targetX - hagy.vx
  let dy = targetY - hagy.vy
  const gap = Math.hypot(dx, dy)
  const most = rate * seconds
  if (gap > most) {
    dx *= most / gap
    dy *= most / gap
  }
  hagy.vx += dx
  hagy.vy += dy

  const speed = Math.hypot(hagy.vx, hagy.vy)
  if (speed > top) {
    hagy.vx *= top / speed
    hagy.vy *= top / speed
  }

  let stepX = hagy.vx * seconds
  let stepY = hagy.vy * seconds
  if (hagy.pullLeft > 0) {
    const t = Math.min(seconds, hagy.pullLeft / 1000)
    const pull = Math.hypot(hagy.pullX, hagy.pullY)
    if (pull > 0) {
      const ux = hagy.pullX / pull
      const uy = hagy.pullY / pull
      // His speed against the pull beyond what it lets him have is undone for the pull's time.
      const over = -(hagy.vx * ux + hagy.vy * uy) - HAGY_PULL_HOLD * pull
      const back = (over > 0 ? over : 0) * t
      stepX += hagy.pullX * t + ux * back
      stepY += hagy.pullY * t + uy * back
    }
    hagy.pullLeft = Math.max(0, hagy.pullLeft - Math.max(0, dt))
    if (hagy.pullLeft === 0) {
      hagy.pullX = 0
      hagy.pullY = 0
    }
  }
  hagy.x += stepX
  hagy.y += stepY

  if (stick > 0) {
    hagy.faceX = moveX / stick
    hagy.faceY = moveY / stick
  }
}
