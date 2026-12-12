// Steam: an aura of angry steam around Hagy. Every tick (the level's cooldown) every shouter whose
// body reaches into the aura loses the level's damage. A tick with nobody in the aura does nothing,
// so the aura waits, ready, and ticks the moment someone steps in. Every tick also marks each street
// object whose body reaches into the aura (objects.ts), and marking one counts as doing something,
// so an empty street's steam still breaks what Hagy walks up to. No state of its own: the aura
// is always on Hagy, and the drawing reads the weapon's cooldown for the swell after a tick.

import { damageEnemy } from '../enemies.ts'
import { forEachNear } from '../grid.ts'
import { markInCircle } from '../objects.ts'
import type { Run } from '../run.ts'
import type { SteamLevel } from '../types.ts'

// The tick's state, set before each `forEachNear`, so the callback is made once and a frame creates
// no closures.
let tickRun: Run | null = null
let tickLevel: SteamLevel | null = null
let tickHits = 0

function scald(e: number): void {
  const run = tickRun!
  const level = tickLevel!
  const { enemies, hagy } = run
  const reach = level.radius + run.config.crowd.kinds[enemies.kind[e]].radius
  const dx = enemies.x[e] - hagy.x
  const dy = enemies.y[e] - hagy.y
  if (dx * dx + dy * dy >= reach * reach) return
  tickHits++
  damageEnemy(enemies, e, level.damage, run.stepKills)
}

/**
 * One tick of the aura: every shouter whose body reaches into `level.radius` around Hagy (centres
 * closer than the aura's radius plus the shouter's) takes `level.damage`, and every street object
 * whose body reaches into it is marked to break. Returns whether it hit anyone or marked anything.
 * Reads the grid as rebuilt this frame.
 */
export function steamTick(run: Run, level: SteamLevel): boolean {
  let widest = 0
  for (const k of run.config.crowd.kinds) widest = Math.max(widest, k.radius)
  tickRun = run
  tickLevel = level
  tickHits = 0
  forEachNear(run.grid, run.enemies, run.hagy.x, run.hagy.y, level.radius + widest, scald)
  tickRun = null
  tickLevel = null
  const marked = markInCircle(run.objects, run.config.objects.kinds, run.hagy.x, run.hagy.y, level.radius)
  return tickHits > 0 || marked > 0
}
