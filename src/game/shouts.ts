// The megaphone people's shout (a kind's `shout`, MEGAPHONE_SHOUT): once its shout is ready
// (`shoutIn` down to 0) and Hagy is within its range but not pressing on it, a shouter stops, aims
// at him and winds up (`shoutLeft`), its cone drawn on the ground (scene.ts) along the aim it keeps
// (`shoutDir`), so a step aside gets him out. Then it shouts: if any part of Hagy is inside the
// cone, the shout's damage counts toward his hurt this step (run.ts `hurtHagy`: the hardest hit,
// his usual protection, nothing in Hagy Mode). Its next shout is `every` away.
// During the "חגי" calm the crowd stands still mid-shout: nothing counts down and nobody shouts.
// A shouter frozen by the stopwatch (`stun`) holds its shout the same way until it thaws.
// The shout touches no street object. Nothing here allocates.

import type { Run } from './run.ts'

/**
 * Whether a circle of radius `r` at (`px`, `py`) reaches into the cone from (`ox`, `oy`) along
 * angle `dir`, `half` radians to either side, `range` long: its centre within `range + r` of the
 * cone's point and within `half` (widened by the circle's own size seen from there) of its aim. A
 * circle over the cone's point is always in.
 */
export function inCone(
  px: number,
  py: number,
  r: number,
  ox: number,
  oy: number,
  dir: number,
  half: number,
  range: number,
): boolean {
  const dx = px - ox
  const dy = py - oy
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d <= r) return true
  if (d > range + r) return false
  let off = Math.atan2(dy, dx) - dir
  off -= 2 * Math.PI * Math.round(off / (2 * Math.PI))
  return Math.abs(off) <= half + Math.asin(Math.min(1, r / d))
}

/**
 * The shouters' turn for `ms`: timers count down, ready shouters with Hagy in range aim and wind
 * up, and wind-ups that end shout. Returns the most damage a shout that caught Hagy deals this
 * step, or 0. Nothing happens during the "חגי" calm, nor for a frozen (stunned) shouter.
 */
export function stepShouts(run: Run, ms: number): number {
  if (run.hagiLeft > 0 || !(ms > 0)) return 0
  const pool = run.enemies
  const { kinds } = run.config.crowd
  const { x, y, alive, kind, stun, shoutIn, shoutLeft, shoutDir } = pool
  const hx = run.hagy.x
  const hy = run.hagy.y
  const hr = run.stats.hagy.radius
  let most = 0
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0 || stun[i] > 0) continue
    const stats = kinds[kind[i]]
    const shout = stats.shout
    if (shout === undefined) continue
    if (shoutLeft[i] > 0) {
      shoutLeft[i] -= ms
      if (shoutLeft[i] > 0) continue
      // The shout goes off.
      shoutLeft[i] = 0
      shoutIn[i] = shout.every
      if (inCone(hx, hy, hr, x[i], y[i], shoutDir[i], shout.arc / 2, shout.range) && shout.damage > most) {
        most = shout.damage
      }
      continue
    }
    if (shoutIn[i] > 0) {
      shoutIn[i] = Math.max(0, shoutIn[i] - ms)
      if (shoutIn[i] > 0) continue
    }
    const dx = hx - x[i]
    const dy = hy - y[i]
    const d2 = dx * dx + dy * dy
    const touch = hr + stats.radius
    if (d2 > shout.range * shout.range || d2 < touch * touch) continue
    shoutDir[i] = Math.atan2(dy, dx)
    shoutLeft[i] = shout.windup
  }
  return most
}
