// Everything a weapon throws: one fixed-capacity pool of typed arrays and a free list, like the
// crowd's, so a run allocates no projectiles. Projectiles are the only thing that moves in fixed
// 1/120 s sub-steps (`fixedSteps`): a card covers a few centimetres per sub-step, far less than the
// narrowest shouter it can hit, so even a 50 ms frame can't carry it through one. Hits are found
// through the grid (as rebuilt this frame) and go through `weaponHit` (hits.ts: a crit, the hits list). A projectile hits each
// shouter once, at most `pierce + 1` of them, and is gone after that or once it has flown its range.
//
// Mom's slipper (`PROJECTILE_SLIPPER`) is a boomerang: once it has flown its range, or used its hits
// on the way out, it turns and flies back at Hagy (wherever he is now), with its hits and its memory
// renewed, so it can hit the same shouters again coming back; it's gone once it reaches him.
//
// The red card (`PROJECTILE_RED_CARD`, the yellow card evolved) bounces: it flies out straight like
// a card, and after each hit that leaves it hits to spare it picks the nearest live shouter it
// hasn't hit within its `bounceRange` of where it is and homes on it (turning toward it every
// sub-step, so a walking shouter can't sidestep it). With nobody left in reach it flies on straight.
//
// The storm slipper (`PROJECTILE_STORM_SLIPPER`, the slipper evolved) is a boomerang like the
// slipper, and on its way out its flight curls (`turn` radians a second, set with `setTurn`), so a
// ring of them whirls out round Hagy; coming back it flies straight at him.
//
// Every kind, both ways, marks the street objects it passes over (objects.ts `markInCircle`) after
// each sub-step's move; they break later in the step. Passing over one uses no hit and leaves the
// projectile's memory and flight as they were.

import type { EnemyPool } from './enemies.ts'
import { forEachNear, type Grid } from './grid.ts'
import { weaponHit, type StepHits } from './hits.ts'
import { markInCircle, type StreetObjects } from './objects.ts'
import { fixedSteps } from './substeps.ts'
import { OBJECT_KINDS, PROJECTILE_HIT_MEMORY, PROJECTILE_POOL_SIZE, SLIPPER_MAX_FLIGHT, SUBSTEP } from './tuning.ts'
import type { EnemyKindTuning, KillsEvent, Ms, ObjectKindTuning, Vec } from './types.ts'

/** What a projectile is, for its flight and for drawing. Later weapons add theirs. */
export const PROJECTILE_CARD = 0
/** Flies out, then back to Hagy (see the top of this file). */
export const PROJECTILE_SLIPPER = 1
/** The red card: bounces from shouter to shouter (see the top of this file). */
export const PROJECTILE_RED_CARD = 2
/** The storm slipper: a slipper whose way out curls (see the top of this file). */
export const PROJECTILE_STORM_SLIPPER = 3

/** Whether projectiles of `kind` fly back to Hagy (the slippers). */
export function isBoomerang(kind: number): boolean {
  return kind === PROJECTILE_SLIPPER || kind === PROJECTILE_STORM_SLIPPER
}

/**
 * The projectiles, by slot. Slot `i` is in use while `alive[i]` is 1; a free slot's other entries
 * are stale. Loops go over `0..capacity` in slot order, so a seeded run replays the same way.
 */
export interface ProjectilePool {
  readonly capacity: number
  /** Centre on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** Velocity, in m/s. */
  readonly vx: Float64Array
  readonly vy: Float64Array
  /** Hit radius, in metres. */
  readonly radius: Float64Array
  /** Health one hit costs a shouter. */
  readonly damage: Float64Array
  /** Metres left to fly. */
  readonly travel: Float64Array
  /** ms since it was thrown (drawing spins it by this). */
  readonly age: Float64Array
  /** Shouters it may still hit. */
  readonly hitsLeft: Uint8Array
  /** How many shouters it has hit; their slots are `hits[i * memory .. i * memory + hitCount[i])`. */
  readonly hitCount: Uint8Array
  readonly hits: Int32Array
  /** Most shouters one projectile can hit (the row length in `hits`). */
  readonly memory: number
  /** What it is (`PROJECTILE_CARD`, ...). */
  readonly kind: Uint8Array
  /** Hits it gets on each leg (`pierce + 1`), so a slipper's renew when it turns. */
  readonly legHits: Uint8Array
  /** 1 once a slipper has turned and flies back to Hagy; always 0 for a card. */
  readonly back: Uint8Array
  /**
   * How far from a hit it looks for its next shouter, in metres; 0 (every kind but the red card)
   * means it never bounces. Set after `spawnProjectile` (`setBounce`).
   */
  readonly bounceRange: Float64Array
  /** The enemy slot a bouncing card homes on, or -1 while it flies straight. */
  readonly target: Int32Array
  /**
   * rad/s its flight turns by while it flies out (positive: +x toward +y); 0 (every kind but the
   * storm slipper) flies straight. Set after `spawnProjectile` (`setTurn`).
   */
  readonly turn: Float64Array
  readonly alive: Uint8Array
  /** Empty slots, as a stack: `free[0..freeCount)`; the top is the next slot handed out. */
  readonly free: Int32Array
  freeCount: number
  /** Time not yet moved, carried to the next frame: always under one sub-step. */
  carry: Ms
}

/** An empty pool with `capacity` slots. Slot 0 is handed out first. */
export function createProjectilePool(
  capacity: number = PROJECTILE_POOL_SIZE,
  memory: number = PROJECTILE_HIT_MEMORY,
): ProjectilePool {
  const pool: ProjectilePool = {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    vx: new Float64Array(capacity),
    vy: new Float64Array(capacity),
    radius: new Float64Array(capacity),
    damage: new Float64Array(capacity),
    travel: new Float64Array(capacity),
    age: new Float64Array(capacity),
    hitsLeft: new Uint8Array(capacity),
    hitCount: new Uint8Array(capacity),
    hits: new Int32Array(capacity * memory),
    memory,
    kind: new Uint8Array(capacity),
    legHits: new Uint8Array(capacity),
    back: new Uint8Array(capacity),
    bounceRange: new Float64Array(capacity),
    target: new Int32Array(capacity),
    turn: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    free: new Int32Array(capacity),
    freeCount: 0,
    carry: 0,
  }
  clearProjectiles(pool)
  return pool
}

/** Empties every slot and the carried time, keeping the arrays. */
export function clearProjectiles(pool: ProjectilePool): void {
  pool.alive.fill(0)
  for (let k = 0; k < pool.capacity; k++) pool.free[k] = pool.capacity - 1 - k
  pool.freeCount = pool.capacity
  pool.carry = 0
}

/** How many projectiles are in flight. */
export function liveProjectiles(pool: ProjectilePool): number {
  return pool.capacity - pool.freeCount
}

/** A new projectile's numbers. */
export interface ProjectileShot {
  readonly kind: number
  readonly x: number
  readonly y: number
  /** m/s. */
  readonly vx: number
  readonly vy: number
  readonly radius: number
  readonly damage: number
  /** Shouters it passes through after the first (held below the pool's memory). */
  readonly pierce: number
  /** Metres it flies before it's gone. */
  readonly range: number
}

/**
 * Puts a projectile in flight. Returns its slot, or -1 when the pool is full (the shot is dropped;
 * the pool never grows).
 */
export function spawnProjectile(
  pool: ProjectilePool,
  kind: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  damage: number,
  pierce: number,
  range: number,
): number {
  if (pool.freeCount === 0) return -1
  const i = pool.free[--pool.freeCount]
  pool.alive[i] = 1
  pool.kind[i] = kind
  pool.x[i] = x
  pool.y[i] = y
  pool.vx[i] = vx
  pool.vy[i] = vy
  pool.radius[i] = radius
  pool.damage[i] = damage
  pool.travel[i] = range
  pool.age[i] = 0
  pool.hitsLeft[i] = Math.max(1, Math.min(pool.memory, Math.floor(pierce) + 1))
  pool.legHits[i] = pool.hitsLeft[i]
  pool.back[i] = 0
  pool.bounceRange[i] = 0
  pool.target[i] = -1
  pool.turn[i] = 0
  pool.hitCount[i] = 0
  return i
}

/**
 * Makes projectile `i` (just spawned) bounce: after a hit with hits to spare, it homes on the
 * nearest shouter it hasn't hit within `range` metres. Does nothing for a free slot.
 */
export function setBounce(pool: ProjectilePool, i: number, range: number): void {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0) return
  pool.bounceRange[i] = Math.max(0, range)
}

/**
 * Makes projectile `i` (just spawned) curl `rate` radians a second while it flies out (a returning
 * one flies straight home). Does nothing for a free slot.
 */
export function setTurn(pool: ProjectilePool, i: number, rate: number): void {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0) return
  pool.turn[i] = rate
}

/** Frees slot `i` (a spent or flown-out projectile). False for a slot already free. */
export function removeProjectile(pool: ProjectilePool, i: number): boolean {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0) return false
  pool.alive[i] = 0
  pool.free[pool.freeCount++] = i
  return true
}

// The hit test's state, set before each `forEachNear`, so the callback is made once and a frame
// creates no closures.
let hitPool: ProjectilePool | null = null
let hitEnemies: EnemyPool | null = null
let hitKinds: readonly EnemyKindTuning[] = []
let hitKills: KillsEvent | null = null
let hitHits: StepHits | null = null
let hitSlot = 0

function hitOne(e: number): void {
  const pool = hitPool!
  const enemies = hitEnemies!
  const p = hitSlot
  if (pool.hitsLeft[p] === 0) return
  const reach = pool.radius[p] + hitKinds[enemies.kind[e]].radius
  const dx = enemies.x[e] - pool.x[p]
  const dy = enemies.y[e] - pool.y[p]
  if (dx * dx + dy * dy >= reach * reach) return
  const row = p * pool.memory
  const n = pool.hitCount[p]
  for (let k = 0; k < n; k++) if (pool.hits[row + k] === e) return
  pool.hits[row + n] = e
  pool.hitCount[p] = n + 1
  pool.hitsLeft[p]--
  weaponHit(enemies, e, pool.damage[p], hitKills!, hitHits!)
}

/**
 * Moves every projectile for `dt` ms in whole sub-steps of `substep` (the rest carries to the next
 * frame). After each sub-step's move, a projectile hits every shouter it now overlaps (closer than
 * the two radii) that it hasn't hit before, while it has hits left; a spent card, or one that has
 * flown its range, is removed. A slipper (either kind) turns back instead, flies at `home` (Hagy, as he stands
 * this frame) and is removed on reaching him or after SLIPPER_MAX_FLIGHT. A red card that hit
 * someone this sub-step and has hits left turns to its next shouter (`bounce`), and homes on it
 * while it lives. One with a `turn` curls its flight by it before each sub-step's move while it flies
 * out. Kills land in `kills`, the hits (and their crits) in `hits`. Reads `grid` as rebuilt this frame. With `objects` given
 * (of kinds `objectKinds`), every projectile also marks each object it overlaps after each
 * sub-step's move (its hits, memory and flight untouched).
 */
export function stepProjectiles(
  pool: ProjectilePool,
  enemies: EnemyPool,
  grid: Grid,
  kinds: readonly EnemyKindTuning[],
  dt: Ms,
  kills: KillsEvent,
  hits: StepHits,
  home: Vec,
  objects: StreetObjects | null = null,
  objectKinds: readonly ObjectKindTuning[] = OBJECT_KINDS,
  substep: Ms = SUBSTEP,
): void {
  const { steps, leftover } = fixedSteps(pool.carry, dt, substep)
  pool.carry = leftover
  if (steps === 0 || pool.freeCount === pool.capacity) return
  let widest = 0
  for (const k of kinds) widest = Math.max(widest, k.radius)
  const seconds = substep / 1000
  hitPool = pool
  hitEnemies = enemies
  hitKinds = kinds
  hitKills = kills
  hitHits = hits
  const { x, y, vx, vy, travel, age, alive, kind, back, target, hitsLeft, turn } = pool
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < pool.capacity; i++) {
      if (alive[i] === 0) continue
      if (back[i] === 1 && homeIn(pool, i, home, seconds)) {
        removeProjectile(pool, i)
        continue
      }
      if (target[i] >= 0) chase(pool, i, enemies, grid)
      if (turn[i] !== 0 && back[i] === 0) {
        const a = turn[i] * seconds
        const c = Math.cos(a)
        const sn = Math.sin(a)
        const nvx = vx[i] * c - vy[i] * sn
        vy[i] = vx[i] * sn + vy[i] * c
        vx[i] = nvx
      }
      x[i] += vx[i] * seconds
      y[i] += vy[i] * seconds
      travel[i] -= Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) * seconds
      age[i] += substep
      if (objects !== null) markInCircle(objects, objectKinds, x[i], y[i], pool.radius[i])
      hitSlot = i
      const before = hitsLeft[i]
      forEachNear(grid, enemies, x[i], y[i], pool.radius[i] + widest, hitOne)
      if (isBoomerang(kind[i])) {
        if (age[i] >= SLIPPER_MAX_FLIGHT) removeProjectile(pool, i)
        else if (back[i] === 0 && (hitsLeft[i] === 0 || travel[i] <= 0)) turnBack(pool, i, enemies, kinds)
      } else if (hitsLeft[i] === 0 || travel[i] <= 0) {
        removeProjectile(pool, i)
      } else if (hitsLeft[i] < before && pool.bounceRange[i] > 0) {
        bounce(pool, i, enemies, grid)
      }
    }
  }
  hitPool = null
  hitEnemies = null
  hitKills = null
  hitHits = null
}

// The bounce's search state, like the hit test's: one callback, no closures per frame.
let pickPool: ProjectilePool | null = null
let pickEnemies: EnemyPool | null = null
let pickSlot = 0
let pickBest = -1
let pickBestD2 = 0

function pickOne(e: number): void {
  const pool = pickPool!
  const enemies = pickEnemies!
  const p = pickSlot
  const row = p * pool.memory
  for (let k = 0; k < pool.hitCount[p]; k++) if (pool.hits[row + k] === e) return
  const dx = enemies.x[e] - pool.x[p]
  const dy = enemies.y[e] - pool.y[p]
  const d2 = dx * dx + dy * dy
  // The nearest; a tie goes to the lower slot, so it replays.
  if (pickBest < 0 || d2 < pickBestD2 || (d2 === pickBestD2 && e < pickBest)) {
    pickBest = e
    pickBestD2 = d2
  }
}

/**
 * Bouncing projectile `i` looks for the nearest live shouter it hasn't hit within its
 * `bounceRange`, homes on it and gets at least that range to fly again. With none in reach it flies
 * on straight (`target` -1) for what's left of its travel. Returns the new target or -1.
 */
export function bounce(pool: ProjectilePool, i: number, enemies: EnemyPool, grid: Grid): number {
  pickPool = pool
  pickEnemies = enemies
  pickSlot = i
  pickBest = -1
  pickBestD2 = 0
  forEachNear(grid, enemies, pool.x[i], pool.y[i], pool.bounceRange[i], pickOne)
  pickPool = null
  pickEnemies = null
  const e = pickBest
  pool.target[i] = e
  if (e >= 0) {
    pool.travel[i] = Math.max(pool.travel[i], pool.bounceRange[i] * 2)
    chase(pool, i, enemies, grid)
  }
  return e
}

/**
 * Points bouncing projectile `i` at its target at its own speed. A target that has gone down (to
 * anything), or is suddenly far off (its slot went to a new shouter on the street's edge), makes it
 * look for the next one; a target right on it leaves its heading alone.
 */
function chase(pool: ProjectilePool, i: number, enemies: EnemyPool, grid: Grid): void {
  const e = pool.target[i]
  const dx = enemies.x[e] - pool.x[i]
  const dy = enemies.y[e] - pool.y[i]
  const d = Math.sqrt(dx * dx + dy * dy)
  if (enemies.alive[e] === 0 || d > pool.bounceRange[i] * 2) {
    bounce(pool, i, enemies, grid)
    return
  }
  if (d < 1e-9) return
  const speed = Math.sqrt(pool.vx[i] * pool.vx[i] + pool.vy[i] * pool.vy[i])
  pool.vx[i] = (dx / d) * speed
  pool.vy[i] = (dy / d) * speed
}

/**
 * A slipper turns for home: its hits start again and it forgets whom it hit, so it can hit them
 * coming back, except the ones it still overlaps (where it turned), so nobody is hit twice in a row.
 */
function turnBack(pool: ProjectilePool, i: number, enemies: EnemyPool, kinds: readonly EnemyKindTuning[]): void {
  const row = i * pool.memory
  let kept = 0
  for (let k = 0; k < pool.hitCount[i]; k++) {
    const e = pool.hits[row + k]
    if (enemies.alive[e] === 0) continue
    const reach = pool.radius[i] + kinds[enemies.kind[e]].radius
    const dx = enemies.x[e] - pool.x[i]
    const dy = enemies.y[e] - pool.y[i]
    if (dx * dx + dy * dy < reach * reach) pool.hits[row + kept++] = e
  }
  pool.back[i] = 1
  pool.hitCount[i] = kept
  pool.hitsLeft[i] = Math.min(pool.legHits[i], pool.memory - kept)
}

/**
 * Points returning projectile `i` at `home` at its own speed. Returns true once it's home: within
 * its radius of him, or close enough to reach him in this sub-step.
 */
function homeIn(pool: ProjectilePool, i: number, home: Vec, seconds: number): boolean {
  const dx = home.x - pool.x[i]
  const dy = home.y - pool.y[i]
  const d = Math.sqrt(dx * dx + dy * dy)
  const speed = Math.sqrt(pool.vx[i] * pool.vx[i] + pool.vy[i] * pool.vy[i])
  if (d <= Math.max(pool.radius[i], speed * seconds)) return true
  pool.vx[i] = (dx / d) * speed
  pool.vy[i] = (dy / d) * speed
  return false
}
