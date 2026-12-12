// Mom's slipper: thrown along Hagy's facing (where he last walked), it flies its range out, turns
// and flies back to him, smacking shouters both ways (projectiles.ts flies it, `PROJECTILE_SLIPPER`).
// From the level with two, the second one flies straight behind him. It's thrown only while some
// shouter is within the def's target range, so it doesn't fly around an empty street. With no
// shouter that close, a street object that close is the target: the slipper is thrown at it rather
// than along his facing, so an empty street still breaks them (objects.ts).

import { nearestObject } from '../objects.ts'
import { PROJECTILE_SLIPPER, spawnProjectile } from '../projectiles.ts'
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
  const { hagy, enemies, objects } = run
  let aim = Math.atan2(hagy.faceY, hagy.faceX)
  if (nearestShouter(enemies, hagy.x, hagy.y, def.targetRange) < 0) {
    const object = nearestObject(objects, hagy.x, hagy.y, def.targetRange)
    if (object < 0) return false
    const dx = objects.x[object] - hagy.x
    const dy = objects.y[object] - hagy.y
    if (dx !== 0 || dy !== 0) aim = Math.atan2(dy, dx)
  }
  const count = Math.max(1, Math.floor(level.count))
  for (let j = 0; j < count; j++) {
    const angle = aim + (j * Math.PI * 2) / count
    spawnProjectile(
      run.projectiles,
      PROJECTILE_SLIPPER,
      hagy.x,
      hagy.y,
      Math.cos(angle) * level.speed,
      Math.sin(angle) * level.speed,
      def.radius,
      level.damage,
      level.pierce,
      level.range,
    )
  }
  return true
}
