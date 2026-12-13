// Steam: an aura of angry steam around Hagy. Every tick (the level's cooldown) every shouter whose
// body reaches into the aura loses the level's damage. A tick with nobody in the aura does nothing,
// so the aura waits, ready, and ticks the moment someone steps in. Every tick also marks each street
// object whose body reaches into the aura (objects.ts), and marking one counts as doing something,
// so an empty street's steam still breaks what Hagy walks up to. No state of its own: the aura
// is always on Hagy, and the drawing reads the weapon's cooldown for the swell after a tick.
//
// Evolved (with hot blood), it's the sauna: the same aura, wider (the level's radius, lungs
// included, times a scale), ticking harder and more often on its own cooldown, and every shouter a
// tick reaches walks slowed for a moment (the pool's `slow`, counted down as the crowd moves; a
// longer slow it already has is kept). A boss is scalded but never slowed. It marks street objects
// by the same rule, over its own wider radius.

import { forEachNear } from '../grid.ts'
import { weaponHit } from '../hits.ts'
import { markInCircle } from '../objects.ts'
import type { Run } from '../run.ts'
import type { Ms, SteamLevel } from '../types.ts'
import type { SteamDef } from '../weapons.ts'

// The tick's state, set before each `forEachNear`, so the callback is made once and a frame creates
// no closures.
let tickRun: Run | null = null
let tickRadius = 0
let tickDamage = 0
let tickSlow: Ms = 0
let tickHits = 0

function scald(e: number): void {
  const run = tickRun!
  const { enemies, hagy } = run
  const kind = run.config.crowd.kinds[enemies.kind[e]]
  const reach = tickRadius + kind.radius
  const dx = enemies.x[e] - hagy.x
  const dy = enemies.y[e] - hagy.y
  if (dx * dx + dy * dy >= reach * reach) return
  tickHits++
  if (tickSlow > 0 && !kind.boss) enemies.slow[e] = Math.max(enemies.slow[e], tickSlow)
  weaponHit(enemies, e, tickDamage, run.stepKills, run.stepHits)
}

/**
 * One tick over `radius` around Hagy: `damage` to every shouter whose body reaches in (and, with
 * `slow` > 0, that long slowed, bosses aside), and every street object reaching in is marked.
 * Returns whether it hit anyone or marked anything.
 */
function tick(run: Run, radius: number, damage: number, slow: Ms): boolean {
  let widest = 0
  for (const k of run.config.crowd.kinds) widest = Math.max(widest, k.radius)
  tickRun = run
  tickRadius = radius
  tickDamage = damage
  tickSlow = slow
  tickHits = 0
  forEachNear(run.grid, run.enemies, run.hagy.x, run.hagy.y, radius + widest, scald)
  tickRun = null
  const marked = markInCircle(run.objects, run.config.objects.kinds, run.hagy.x, run.hagy.y, radius)
  return tickHits > 0 || marked > 0
}

/**
 * One tick of the aura: every shouter whose body reaches into `level.radius` around Hagy (centres
 * closer than the aura's radius plus the shouter's) takes `level.damage`, and every street object
 * whose body reaches into it is marked to break. Returns whether it hit anyone or marked anything.
 * Reads the grid as rebuilt this frame.
 */
export function steamTick(run: Run, level: SteamLevel): boolean {
  return tick(run, level.radius, level.damage, 0)
}

/** The sauna's radius: `level`'s (lungs included, from `run.stats`) times the sauna's scale. */
export function saunaRadius(def: SteamDef, level: SteamLevel): number {
  return level.radius * def.sauna.radiusScale
}

/**
 * One tick of the sauna: like `steamTick` over `saunaRadius`, for the sauna's damage, and every
 * shouter it reaches (not a boss) walks slowed for `def.sauna.slow`. Returns whether it hit anyone
 * or marked anything.
 */
export function saunaTick(run: Run, def: SteamDef, level: SteamLevel): boolean {
  return tick(run, saunaRadius(def, level), def.sauna.damage, def.sauna.slow)
}
