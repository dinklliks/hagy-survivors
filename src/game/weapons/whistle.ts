// The whistle: a ring wave that grows from where Hagy blew it, on the ground, out to the level's
// radius, hitting each shouter it reaches once. The rings live in a small fixed pool on the run (no
// objects during a run); each one remembers whom it has hit with one flag per enemy slot. A ring
// stays where it was blown while Hagy walks on (a shockwave, not a halo). It's blown only while a
// shouter stands inside the radius, so it never shrieks at an empty street; with no shouter there,
// a street object whose body reaches inside the radius is reason enough (objects.ts).
//
// The hit: a shouter whose body overlaps the band from the ring's front back WHISTLE_BAND metres.
// The band is thicker than the front moves in a 50 ms frame plus a shouter's walk, so no shouter
// can slip through it, and the flags keep it to one hit per ring.
//
// Evolved (with the lungs), it's "שריקת סיום": a wider ring (the radius times a scale, a thicker
// band) that hits harder, and every shouter it hits is carried on its front, pushed out from where
// it was blown, up to a set distance per ring. Each ring carries its own band and push, so both
// kinds can grow at once. A pushed shouter keeps its grid cell until the next rebuild. A boss
// (its kind's `boss` flag) is hit but never pushed: a big shouter shoved about would look wrong,
// and the boss fight stays a fight; nor is a static thing a boss put down (`fixed`, the DJ's speakers).
//
// With the "amount" passive a blow starts more rings (`def.echoes`), each `def.echoGap` ms after the
// one before, from the same spot: an echo waits with its front behind the start (a negative
// radius), hitting and drawing nothing until it passes 0. Each ring hits a shouter once, so every
// echo is one more hit.
//
// A ring's band marks every street object it overlaps, by the same rule (objects.ts `markInBand`);
// they break later in the step.

import type { EnemyPool } from '../enemies.ts'
import { forEachNear, type Grid } from '../grid.ts'
import { weaponHit, type StepHits } from '../hits.ts'
import { markInBand, objectInCircle, type StreetObjects } from '../objects.ts'
import type { Run } from '../run.ts'
import { ENEMY_POOL_SIZE, OBJECT_KINDS, WHISTLE_BAND, WHISTLE_WAVE_POOL } from '../tuning.ts'
import type { EnemyKindTuning, KillsEvent, Ms, ObjectKindTuning, WhistleLevel } from '../types.ts'
import type { WhistleDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/**
 * The rings, by slot. Slot `w` is growing while `alive[w]` is 1; a free slot's entries are stale.
 * Loops go over the slots in order, so a seeded run replays the same way.
 */
export interface WhistleWaves {
  readonly capacity: number
  /** Where it was blown, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** The front's radius now (below 0 while an echo waits to start), and where it stops, in metres. */
  readonly radius: Float64Array
  readonly maxRadius: Float64Array
  /** m/s. */
  readonly speed: Float64Array
  readonly damage: Float64Array
  /** The ring's thickness as a hit, in metres (back from the front). */
  readonly band: Float64Array
  /** The most it pushes one shouter back, in metres; 0 for a plain whistle ring (no push). */
  readonly push: Float64Array
  readonly alive: Uint8Array
  /** Enemy slots each ring keeps a flag for (the enemy pool's capacity). */
  readonly enemySlots: number
  /** Ring `w` has hit enemy slot `e` when `hit[w * enemySlots + e]` is 1. */
  readonly hit: Uint8Array
  /** How far ring `w` has pushed enemy slot `e` so far, in metres, at `w * enemySlots + e`. */
  readonly pushed: Float64Array
}

/** An empty pool of `capacity` rings, for an enemy pool of `enemySlots` slots. */
export function createWhistleWaves(
  capacity: number = WHISTLE_WAVE_POOL,
  enemySlots: number = ENEMY_POOL_SIZE,
): WhistleWaves {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    radius: new Float64Array(capacity),
    maxRadius: new Float64Array(capacity),
    speed: new Float64Array(capacity),
    damage: new Float64Array(capacity),
    band: new Float64Array(capacity),
    push: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    enemySlots,
    hit: new Uint8Array(capacity * enemySlots),
    pushed: new Float64Array(capacity * enemySlots),
  }
}

/** How many rings are growing. */
export function liveWaves(waves: WhistleWaves): number {
  let n = 0
  for (let w = 0; w < waves.capacity; w++) n += waves.alive[w]
  return n
}

/**
 * Starts a ring at (`x`, `y`) with radius 0, hitting through a band `band` metres thick and pushing
 * each shouter it hits up to `push` metres (0: no push). With `delay` ms, its front starts that far
 * behind 0 (it grows out of it after `delay`). Returns its slot (the lowest free), or -1 when every
 * ring is in use.
 */
export function startWave(
  waves: WhistleWaves,
  x: number,
  y: number,
  maxRadius: number,
  speed: number,
  damage: number,
  band: number = WHISTLE_BAND,
  push: number = 0,
  delay: Ms = 0,
): number {
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 1) continue
    waves.alive[w] = 1
    waves.x[w] = x
    waves.y[w] = y
    waves.radius[w] = delay > 0 ? -(speed * delay) / 1000 : 0
    waves.maxRadius[w] = maxRadius
    waves.speed[w] = speed
    waves.damage[w] = damage
    waves.band[w] = band
    waves.push[w] = Math.max(0, push)
    waves.hit.fill(0, w * waves.enemySlots, (w + 1) * waves.enemySlots)
    waves.pushed.fill(0, w * waves.enemySlots, (w + 1) * waves.enemySlots)
    return w
  }
  return -1
}

/**
 * Whether the whistle has something to blow at within `radius` of Hagy: a shouter's centre, or,
 * with none, a street object's body (one already marked to break doesn't count).
 */
function somethingInReach(run: Run, radius: number): boolean {
  const { hagy } = run
  if (nearestShouter(run.enemies, hagy.x, hagy.y, radius) >= 0) return true
  return objectInCircle(run.objects, run.config.objects.kinds, hagy.x, hagy.y, radius)
}

/**
 * Blows the whistle from where Hagy stands, if a shouter's centre is within the level's radius of
 * him (or, with none, a street object's body reaches inside it) and a ring is free. With `echoes`
 * (the "amount" passive), that many more rings follow from the same spot, `gap` ms apart (one
 * with no ring free is dropped). Returns whether it blew (else it waits, ready).
 */
export function blowWhistle(
  run: Run,
  level: WhistleLevel,
  band: number = run.stats.weapons.whistle.band,
  echoes: number = run.stats.weapons.whistle.echoes,
  gap: Ms = run.stats.weapons.whistle.echoGap,
): boolean {
  const { hagy } = run
  if (!somethingInReach(run, level.radius)) return false
  if (startWave(run.waves, hagy.x, hagy.y, level.radius, level.speed, level.damage, band) < 0) return false
  for (let k = 1; k <= echoes; k++) {
    startWave(run.waves, hagy.x, hagy.y, level.radius, level.speed, level.damage, band, 0, k * gap)
  }
  return true
}

/** "שריקת סיום"'s reach: the whistle level's radius (lungs included) times its scale, in metres. */
export function finalWhistleRadius(def: WhistleDef, level: WhistleLevel): number {
  return level.radius * def.final.radiusScale
}

/**
 * Blows "שריקת סיום" from where Hagy stands: like `blowWhistle`, with the wider radius
 * (`finalWhistleRadius`), its speed, damage, band and push, and `def.echoes` more rings
 * `def.echoGap` apart. Returns whether it blew.
 */
export function blowFinalWhistle(run: Run, def: WhistleDef, level: WhistleLevel): boolean {
  const { hagy } = run
  const final = def.final
  const radius = finalWhistleRadius(def, level)
  if (!somethingInReach(run, radius)) return false
  if (startWave(run.waves, hagy.x, hagy.y, radius, final.speed, final.damage, final.band, final.push) < 0) return false
  for (let k = 1; k <= def.echoes; k++) {
    startWave(run.waves, hagy.x, hagy.y, radius, final.speed, final.damage, final.band, final.push, k * def.echoGap)
  }
  return true
}

// The hit test's state, set before each `forEachNear`, so the callback is made once and a frame
// creates no closures.
let hitWaves: WhistleWaves | null = null
let hitEnemies: EnemyPool | null = null
let hitKinds: readonly EnemyKindTuning[] = []
let hitKills: KillsEvent | null = null
let hitHits: StepHits | null = null
let hitRing = 0

function hitOne(e: number): void {
  const waves = hitWaves!
  const enemies = hitEnemies!
  const w = hitRing
  const flag = w * waves.enemySlots + e
  const push = waves.push[w]
  const hit = waves.hit[flag] === 1
  if (hit && push === 0) return
  const r = waves.radius[w]
  const stats = hitKinds[enemies.kind[e]]
  const body = stats.radius
  const dx = enemies.x[e] - waves.x[w]
  const dy = enemies.y[e] - waves.y[w]
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d - body > r || d + body < r - waves.band[w]) return
  if (!hit) {
    waves.hit[flag] = 1
    weaponHit(enemies, e, waves.damage[w], hitKills!, hitHits!)
    if (enemies.alive[e] === 0) return
  }
  // "שריקת סיום": carried on the front (its back edge on the ring's line), up to the ring's push.
  // A boss (or a static thing) stands its ground: it takes the hit, but a ring doesn't carry it off.
  if (push > 0 && d > 1e-9 && !stats.boss && stats.fixed !== true) {
    const move = Math.min(r + body - d, push - waves.pushed[flag])
    if (move > 0) {
      waves.pushed[flag] += move
      const k = (d + move) / d
      enemies.x[e] = waves.x[w] + dx * k
      enemies.y[e] = waves.y[w] + dy * k
    }
  }
}

/**
 * Grows every ring by its speed for `dt` ms (to its stop), then hits every shouter not yet hit by
 * that ring whose body overlaps its band (its `band` metres back from the front). A pushing ring
 * ("שריקת סיום") also carries each shouter it has hit that is still in its band out to its front,
 * until that shouter has been pushed the ring's `push` (never a boss). A ring that has reached its stop is gone
 * after that last hit. Kills land in `kills`, the hits (and their crits) in `hits`. Reads `grid` as rebuilt this frame. With `objects`
 * given (of kinds `objectKinds`), each ring also marks every object its band overlaps.
 */
export function stepWaves(
  waves: WhistleWaves,
  enemies: EnemyPool,
  grid: Grid,
  kinds: readonly EnemyKindTuning[],
  dt: Ms,
  kills: KillsEvent,
  hits: StepHits,
  objects: StreetObjects | null = null,
  objectKinds: readonly ObjectKindTuning[] = OBJECT_KINDS,
): void {
  if (!(dt > 0)) return
  let widest = 0
  for (const k of kinds) widest = Math.max(widest, k.radius)
  hitWaves = waves
  hitEnemies = enemies
  hitKinds = kinds
  hitKills = kills
  hitHits = hits
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0) continue
    waves.radius[w] = Math.min(waves.maxRadius[w], waves.radius[w] + (waves.speed[w] * dt) / 1000)
    if (waves.radius[w] <= 0) continue
    hitRing = w
    forEachNear(grid, enemies, waves.x[w], waves.y[w], waves.radius[w] + widest, hitOne)
    if (objects !== null) markInBand(objects, objectKinds, waves.x[w], waves.y[w], waves.radius[w], waves.band[w])
    if (waves.radius[w] >= waves.maxRadius[w]) waves.alive[w] = 0
  }
  hitWaves = null
  hitEnemies = null
  hitKills = null
  hitHits = null
}
