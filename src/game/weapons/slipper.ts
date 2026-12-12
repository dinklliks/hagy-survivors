// Mom's slipper: thrown along Hagy's facing (where he last walked), it flies its range out, turns
// and flies back to him, smacking shouters both ways (projectiles.ts flies it, `PROJECTILE_SLIPPER`).
// From the level with two, the second one flies straight behind him. It's thrown only while some
// shouter is within the def's target range, so it doesn't fly around an empty street. With no
// shouter that close, a street object that close is the target: the slipper is thrown at it rather
// than along his facing, so an empty street still breaks them (objects.ts).
//
// Evolved (with the legs), it's the slipper storm: by the same rule and aim, a ring of big storm
// slippers evenly all round him (`PROJECTILE_STORM_SLIPPER`), harder and faster, each one's way out
// curling the same way so the ring whirls, with the top slipper level's pierce and range.

import { nearestObject } from '../objects.ts'
import { PROJECTILE_SLIPPER, PROJECTILE_STORM_SLIPPER, setTurn, spawnProjectile } from '../projectiles.ts'
import type { Run } from '../run.ts'
import type { SlipperLevel } from '../types.ts'
import type { SlipperDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/**
 * Throws one volley of slippers from Hagy: `count` of them spread evenly around the circle, the
 * first along his facing while a shouter is within `def.targetRange`; with none, the first at the
 * nearest street object that close (along his facing if it stands right on him). Returns whether
 * it threw (nothing when neither is that close).
 */
export function throwSlippers(run: Run, def: SlipperDef, level: SlipperLevel): boolean {
  const aim = slipperAim(run, def)
  if (aim === null) return false
  ring(run, PROJECTILE_SLIPPER, aim, level.count, level.speed, def.radius, level.damage, level, 0)
  return true
}

/**
 * Throws one slipper storm: `def.storm.count` storm slippers evenly all round Hagy, aimed like
 * `throwSlippers` (the first along his facing, or at the object it falls back on), with the storm's
 * damage, speed, radius and turn and `level`'s pierce and range. Returns whether it threw.
 */
export function throwStorm(run: Run, def: SlipperDef, level: SlipperLevel): boolean {
  const aim = slipperAim(run, def)
  if (aim === null) return false
  const storm = def.storm
  ring(run, PROJECTILE_STORM_SLIPPER, aim, storm.count, storm.speed, storm.radius, storm.damage, level, storm.turn)
  return true
}

/**
 * The first slipper's heading: his facing while a shouter is within `def.targetRange`; with none,
 * toward the nearest street object that close (his facing if it stands right on him); with
 * neither, null (nothing to throw at).
 */
function slipperAim(run: Run, def: SlipperDef): number | null {
  const { hagy, enemies, objects } = run
  const facing = Math.atan2(hagy.faceY, hagy.faceX)
  if (nearestShouter(enemies, hagy.x, hagy.y, def.targetRange) >= 0) return facing
  const object = nearestObject(objects, hagy.x, hagy.y, def.targetRange)
  if (object < 0) return null
  const dx = objects.x[object] - hagy.x
  const dy = objects.y[object] - hagy.y
  return dx !== 0 || dy !== 0 ? Math.atan2(dy, dx) : facing
}

function ring(
  run: Run,
  kind: number,
  aim: number,
  count: number,
  speed: number,
  radius: number,
  damage: number,
  level: SlipperLevel,
  turn: number,
): void {
  const { hagy } = run
  const n = Math.max(1, Math.floor(count))
  for (let j = 0; j < n; j++) {
    const angle = aim + (j * Math.PI * 2) / n
    const slot = spawnProjectile(
      run.projectiles,
      kind,
      hagy.x,
      hagy.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      radius,
      damage,
      level.pierce,
      level.range,
    )
    if (turn !== 0) setTurn(run.projectiles, slot, turn)
  }
}
