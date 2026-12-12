// Hagy's body: walking toward the stick with quick acceleration and deceleration, a speed cap,
// a facing direction, his health and the moment of protection after a hit (run.ts applies the
// hits). Changed in place, with plain numbers and no new objects, since it runs every frame
// (vec.ts returns new objects, so it isn't used here).

import type { Ms } from './types.ts'
import {
  HAGY_ACCEL,
  HAGY_DECEL,
  HAGY_HURT_PROTECTION,
  HAGY_MAX_HEALTH,
  HAGY_MAX_SPEED,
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
  return { x: 0, y: 0, vx: 0, vy: 0, faceX: 0, faceY: -1, health: tuning.maxHealth, protection: 0 }
}

/**
 * Moves `hagy` in place by `dt` ms with the stick at (`moveX`, `moveY`) (length 0..1; longer is
 * treated as 1). The velocity moves toward stick × `maxSpeed`, at `accel` while speeding up and at
 * `decel` otherwise (stopping, slowing or turning), and never exceeds `maxSpeed`. He faces the
 * stick's direction while it's held and keeps his facing when it's let go. No borders: the street
 * repeats forever.
 */
export function stepHagy(
  hagy: Hagy,
  moveX: number,
  moveY: number,
  dt: Ms,
  tuning: HagyTuning = HAGY_TUNING,
): void {
  const seconds = Math.max(0, dt) / 1000

  const stick = Math.hypot(moveX, moveY)
  const k = stick > 1 ? 1 / stick : 1
  const targetX = moveX * k * tuning.maxSpeed
  const targetY = moveY * k * tuning.maxSpeed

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
  if (speed > tuning.maxSpeed) {
    hagy.vx *= tuning.maxSpeed / speed
    hagy.vy *= tuning.maxSpeed / speed
  }

  hagy.x += hagy.vx * seconds
  hagy.y += hagy.vy * seconds

  if (stick > 0) {
    hagy.faceX = moveX / stick
    hagy.faceY = moveY / stick
  }
}
