import { describe, expect, it } from 'vitest'
import { createEnemyPool, createKillsEvent, spawnEnemy, type EnemyPool } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid, type Grid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import {
  PROJECTILE_CARD,
  clearProjectiles,
  createProjectilePool,
  liveProjectiles,
  removeProjectile,
  spawnProjectile,
  stepProjectiles,
  type ProjectilePool,
} from '../src/game/projectiles.ts'
import {
  CARD_LEVELS,
  CARD_RADIUS,
  ENEMY_KINDS,
  MAX_FRAME_STEP,
  PROJECTILE_HIT_MEMORY,
  PROJECTILE_POOL_SIZE,
  SUBSTEP,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, KillsEvent } from '../src/game/types.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/** A thin shouter and a tough one, both standing still. */
const KINDS: readonly EnemyKindTuning[] = [
  { id: 'kid', radius: 0.1, speed: 0, health: 10, damage: 5, xp: 1, boss: false },
  { id: 'megaphone', radius: 0.4, speed: 0, health: 1000, damage: 10, xp: 3, boss: false },
]
const THIN = 0
const TOUGH = 1

interface World {
  readonly shots: ProjectilePool
  readonly enemies: EnemyPool
  readonly grid: Grid
  readonly kills: KillsEvent
}

function world(): World {
  const enemies = createEnemyPool(32)
  return { shots: createProjectilePool(16), enemies, grid: createGrid(32), kills: createKillsEvent() }
}

/** Where returning slippers fly to (Hagy); cards ignore it. */
const HOME = { x: 0, y: 0 }

/** One frame: the grid rebuilt where the crowd stands, then the projectiles' sub-steps. */
function frame(w: World, dt: number, kinds: readonly EnemyKindTuning[] = KINDS): void {
  rebuildGrid(w.grid, w.enemies, 0, 0)
  stepProjectiles(w.shots, w.enemies, w.grid, kinds, dt, w.kills, NO_CRITS, HOME)
}

/** A card flying along +x from the origin. */
function card(w: World, speed: number, radius: number, damage: number, pierce: number, range: number): number {
  return spawnProjectile(w.shots, PROJECTILE_CARD, 0, 0, speed, 0, radius, damage, pierce, range)
}

describe('the projectile pool', () => {
  it('starts empty, with the default size', () => {
    const pool = createProjectilePool()
    expect(pool.capacity).toBe(PROJECTILE_POOL_SIZE)
    expect(pool.memory).toBe(PROJECTILE_HIT_MEMORY)
    expect(liveProjectiles(pool)).toBe(0)
    expect(pool.carry).toBe(0)
  })

  it('hands out slot 0 first, refuses when full, and reuses a freed slot', () => {
    const pool = createProjectilePool(2)
    expect(spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)).toBe(0)
    expect(spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)).toBe(1)
    expect(spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)).toBe(-1)
    expect(liveProjectiles(pool)).toBe(2)
    expect(removeProjectile(pool, 0)).toBe(true)
    expect(removeProjectile(pool, 0)).toBe(false)
    expect(spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)).toBe(0)
  })

  it('a shot hits pierce + 1 shouters, held to the pool’s memory', () => {
    const pool = createProjectilePool(4, 3)
    expect(pool.hitsLeft[spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)]).toBe(1)
    expect(pool.hitsLeft[spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 2, 5)]).toBe(3)
    expect(pool.hitsLeft[spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 9, 5)]).toBe(3)
    expect(pool.hitsLeft[spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, -4, 5)]).toBe(1)
  })

  it('clearProjectiles empties it and the carried time', () => {
    const pool = createProjectilePool(3)
    spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)
    pool.carry = 4
    clearProjectiles(pool)
    expect(liveProjectiles(pool)).toBe(0)
    expect(pool.carry).toBe(0)
    expect(spawnProjectile(pool, 0, 0, 0, 1, 0, 0.1, 1, 0, 5)).toBe(0)
  })

  it('every card level’s pierce fits the memory', () => {
    for (const level of CARD_LEVELS) expect(level.pierce + 1).toBeLessThanOrEqual(PROJECTILE_HIT_MEMORY)
  })
})

describe('stepProjectiles: flight', () => {
  it('moves in whole sub-steps and carries the rest', () => {
    const w = world()
    const i = card(w, 12, 0.1, 1, 0, 100)
    frame(w, MAX_FRAME_STEP) // 6 sub-steps
    expect(w.shots.x[i]).toBeCloseTo(12 * 6 * (SUBSTEP / 1000), 12)
    expect(w.shots.carry).toBeCloseTo(0, 9)
    frame(w, 10) // 1 sub-step, 1.67 ms carried
    expect(w.shots.x[i]).toBeCloseTo(12 * 7 * (SUBSTEP / 1000), 12)
    expect(w.shots.carry).toBeCloseTo(10 - SUBSTEP, 9)
    expect(w.shots.age[i]).toBeCloseTo(7 * SUBSTEP, 9)
  })

  it('a frame shorter than a sub-step moves nothing yet', () => {
    const w = world()
    const i = card(w, 12, 0.1, 1, 0, 100)
    frame(w, 5)
    expect(w.shots.x[i]).toBe(0)
    expect(w.shots.carry).toBe(5)
  })

  it('is gone once it has flown its range', () => {
    const w = world()
    const i = card(w, 10, 0.1, 1, 0, 1) // 1 m at 10 m/s: 100 ms
    for (let f = 0; f < 4; f++) frame(w, 20)
    expect(w.shots.alive[i]).toBe(1)
    for (let f = 0; f < 3; f++) frame(w, 20)
    expect(w.shots.alive[i]).toBe(0)
    expect(liveProjectiles(w.shots)).toBe(0)
  })
})

describe('stepProjectiles: hits', () => {
  it('a card on one 50 ms frame can’t pass through a shouter', () => {
    // 40 m/s covers 2 m in the frame; the hit zone is only 0.2 m wide (0.1 + 0.1). Checked once at
    // the frame's end the card would be past the shouter; in 1/120 s sub-steps it can't skip it.
    for (let at = 0.3; at < 1.95; at += 0.05) {
      const w = world()
      const target = spawnEnemy(w.enemies, THIN, at, 0, KINDS)
      card(w, 40, 0.1, 99, 0, 10)
      frame(w, MAX_FRAME_STEP)
      expect(w.enemies.alive[target], `shouter at ${at.toFixed(2)} m`).toBe(0)
      expect(w.kills.count).toBe(1)
    }
  })

  it('no real card level can skip the narrowest shouter in one sub-step', () => {
    let narrowest = Infinity
    for (const k of ENEMY_KINDS) narrowest = Math.min(narrowest, k.radius)
    for (const level of CARD_LEVELS) {
      expect(level.speed * (SUBSTEP / 1000)).toBeLessThan(2 * (CARD_RADIUS + narrowest))
    }
  })

  it('a top-level card hits a scooter rider anywhere along its path in a 50 ms frame', () => {
    const top = CARD_LEVELS[CARD_LEVELS.length - 1]
    const scooter = ENEMY_KINDS.findIndex((k) => k.id === 'scooter')
    const reach = top.speed * (MAX_FRAME_STEP / 1000)
    for (let at = 0.1; at < reach; at += 0.03) {
      const w = world()
      const target = spawnEnemy(w.enemies, scooter, at, 0)
      card(w, top.speed, CARD_RADIUS, 1, 0, 20)
      frame(w, MAX_FRAME_STEP, ENEMY_KINDS)
      expect(w.enemies.flash[target], `shouter at ${at.toFixed(2)} m`).toBeGreaterThan(0)
    }
  })

  it('without pierce it stops at the first shouter it hits', () => {
    const w = world()
    const a = spawnEnemy(w.enemies, TOUGH, 2, 0, KINDS)
    const b = spawnEnemy(w.enemies, TOUGH, 4, 0, KINDS)
    const i = card(w, 10, 0.2, 7, 0, 10)
    for (let f = 0; f < 40; f++) frame(w, 20)
    expect(w.enemies.health[a]).toBe(1000 - 7)
    expect(w.enemies.health[b]).toBe(1000)
    expect(w.shots.alive[i]).toBe(0)
  })

  it('with pierce it goes through that many more, then it’s spent', () => {
    const w = world()
    const line = [1.5, 3, 4.5, 6].map((x) => spawnEnemy(w.enemies, TOUGH, x, 0, KINDS))
    const i = card(w, 10, 0.2, 7, 2, 10)
    for (let f = 0; f < 60; f++) frame(w, 20)
    expect(line.map((e) => w.enemies.health[e])).toEqual([993, 993, 993, 1000])
    expect(w.shots.alive[i]).toBe(0)
  })

  it('hits each shouter once, however long it overlaps it', () => {
    const w = world()
    const e = spawnEnemy(w.enemies, TOUGH, 1, 0, KINDS)
    card(w, 1, 0.3, 5, 3, 10) // slow: overlaps the shouter for over a second
    for (let f = 0; f < 150; f++) frame(w, 20)
    expect(w.enemies.health[e]).toBe(995)
  })

  it('kills go into the step’s report, with where the shouter fell', () => {
    const w = world()
    spawnEnemy(w.enemies, THIN, 1, 0.05, KINDS)
    card(w, 12, 0.2, 10, 0, 10)
    for (let f = 0; f < 10; f++) frame(w, 20)
    expect(w.kills).toMatchObject({ count: 1, shown: 1 })
    expect([w.kills.x[0], w.kills.y[0]]).toEqual([1, 0.05])
  })

  it('a pierce isn’t spent on a shouter killed earlier in the frame', () => {
    const w = world()
    const target = spawnEnemy(w.enemies, THIN, 1, 0, KINDS)
    const behind = spawnEnemy(w.enemies, TOUGH, 2, 0, KINDS)
    // Two cards: the first kills the thin one; the second, without pierce, flies on to the tough one.
    card(w, 10, 0.2, 10, 0, 10)
    spawnProjectile(w.shots, PROJECTILE_CARD, -0.5, 0, 10, 0, 0.2, 10, 0, 10)
    for (let f = 0; f < 30; f++) frame(w, 20)
    expect(w.enemies.alive[target]).toBe(0)
    expect(w.enemies.health[behind]).toBe(990)
    expect(w.kills.count).toBe(1)
  })

  it('misses a shouter off its line', () => {
    const w = world()
    const e = spawnEnemy(w.enemies, TOUGH, 3, 1, KINDS) // 1 m off the line: 0.4 + 0.2 < 1
    card(w, 10, 0.2, 10, 0, 10)
    for (let f = 0; f < 60; f++) frame(w, 20)
    expect(w.enemies.health[e]).toBe(1000)
    expect(w.enemies.flash[e]).toBe(0)
  })
})
