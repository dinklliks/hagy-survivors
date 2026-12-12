// The yellow card: thrown from Hagy at the nearest shouter in range, a fan of `count` cards around
// that aim, each flying straight until it has hit `pierce + 1` shouters or flown its range
// (projectiles.ts moves them and finds the hits). With no shouter in range, the nearest street
// object in range is the target instead (objects.ts), so an empty street still breaks them.
//
// Evolved (with the pocket), it's the red card: the same fan at the same target, as many cards as
// the top yellow card (the pocket's extra ones included), harder and faster, and each card bounces
// from shouter to shouter (projectiles.ts `bounce`).

import type { EnemyPool } from '../enemies.ts'
import { nearestObject } from '../objects.ts'
import { PROJECTILE_CARD, PROJECTILE_RED_CARD, setBounce, spawnProjectile } from '../projectiles.ts'
import type { Run } from '../run.ts'
import type { CardLevel } from '../types.ts'
import type { CardDef } from '../weapons.ts'

/**
 * The slot of the live shouter whose centre is nearest (`x`, `y`) and no further than `range`, or
 * -1 when there is none. A tie goes to the lower slot, so it replays.
 */
export function nearestShouter(pool: EnemyPool, x: number, y: number, range: number): number {
  let best = -1
  let bestD2 = range * range
  const { alive } = pool
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0) continue
    const dx = pool.x[i] - x
    const dy = pool.y[i] - y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2 || (best < 0 && d2 === bestD2)) {
      best = i
      bestD2 = d2
    }
  }
  return best
}

/**
 * Throws one volley of cards at the nearest shouter in `def.targetRange`; with none that close, at
 * the nearest street object that close; else nothing. Returns whether it threw. A target right on
 * Hagy's centre is aimed at along his facing.
 */
export function throwCards(run: Run, def: CardDef, level: CardLevel): boolean {
  return throwFan(run, def, level, PROJECTILE_CARD, level.speed, level.damage, level.pierce, 0)
}

/**
 * The red card's volley: like `throwCards` (same aim, `level.count` cards, `level.range`), with the
 * red card's damage and speed, each card bouncing `def.red.bounces` times. Returns whether it threw.
 */
export function throwRedCards(run: Run, def: CardDef, level: CardLevel): boolean {
  const red = def.red
  return throwFan(run, def, level, PROJECTILE_RED_CARD, red.speed, red.damage, red.bounces, red.bounceRange)
}

function throwFan(
  run: Run,
  def: CardDef,
  level: CardLevel,
  kind: number,
  speed: number,
  damage: number,
  pierce: number,
  bounceRange: number,
): boolean {
  const { hagy, enemies, objects } = run
  let dx: number
  let dy: number
  const target = nearestShouter(enemies, hagy.x, hagy.y, def.targetRange)
  if (target >= 0) {
    dx = enemies.x[target] - hagy.x
    dy = enemies.y[target] - hagy.y
  } else {
    const object = nearestObject(objects, hagy.x, hagy.y, def.targetRange)
    if (object < 0) return false
    dx = objects.x[object] - hagy.x
    dy = objects.y[object] - hagy.y
  }
  const aim = dx === 0 && dy === 0 ? Math.atan2(hagy.faceY, hagy.faceX) : Math.atan2(dy, dx)
  const count = Math.max(1, Math.floor(level.count))
  for (let j = 0; j < count; j++) {
    const angle = aim + (j - (count - 1) / 2) * def.spread
    const slot = spawnProjectile(
      run.projectiles,
      kind,
      hagy.x,
      hagy.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      def.radius,
      damage,
      pierce,
      level.range,
    )
    if (bounceRange > 0) setBounce(run.projectiles, slot, bounceRange)
  }
  return true
}
