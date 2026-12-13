import { describe, expect, it } from 'vitest'
import { createEnemyPool, createKillsEvent, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import {
  PROJECTILE_CARD,
  PROJECTILE_SLIPPER,
  createProjectilePool,
  liveProjectiles,
  spawnProjectile,
  stepProjectiles,
} from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, SLIPPER_LEVELS, SLIPPER_MAX_FLIGHT, SLIPPER_RADIUS, SLIPPER_TARGET_RANGE } from '../src/game/tuning.ts'
import type { EnemyKindTuning, Vec } from '../src/game/types.ts'
import { WEAPONS, stepWeapons } from '../src/game/weapons.ts'
import { throwSlippers } from '../src/game/weapons/slipper.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/** A tough shouter that stands still, so hits can be counted. */
const TOUGH: readonly EnemyKindTuning[] = [{ id: 'kid', radius: 0.3, speed: 0, health: 1000, damage: 0, xp: 1, boss: false }]
/** The slipper alone, no spawns, a crowd that stands still. */
const SLIPPER_ONLY: RunConfig = {
  ...RUN_CONFIG,
  startWeapons: ['slipper'],
  crowd: { ...CROWD_TUNING, waves: [], kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0 })) },
}
const KID = kindIndex('kid')

function world() {
  return {
    shots: createProjectilePool(8),
    enemies: createEnemyPool(16),
    grid: createGrid(16),
    kills: createKillsEvent(),
    home: { x: 0, y: 0 } as { x: number; y: number },
  }
}

type World = ReturnType<typeof world>

function frame(w: World, dt: number, home: Vec = w.home): void {
  rebuildGrid(w.grid, w.enemies, 0, 0)
  stepProjectiles(w.shots, w.enemies, w.grid, TOUGH, dt, w.kills, NO_CRITS, home)
}

/** A slipper flying along +x from the origin: 10 m/s, 4 m out, 2 hits a leg. */
function slipper(w: World, pierce = 1, range = 4): number {
  return spawnProjectile(w.shots, PROJECTILE_SLIPPER, 0, 0, 10, 0, 0.3, 5, pierce, range)
}

describe('a slipper’s flight', () => {
  it('flies out its range, turns, and is gone once it’s back home', () => {
    const w = world()
    const i = slipper(w)
    let furthest = 0
    let frames = 0
    while (w.shots.alive[i] === 1 && frames < 200) {
      frame(w, 20)
      furthest = Math.max(furthest, w.shots.x[i])
      frames++
    }
    expect(furthest).toBeGreaterThan(3.9)
    expect(furthest).toBeLessThan(4.2)
    expect(w.shots.back[i]).toBe(1)
    // 4 m out and 4 m back at 10 m/s: about 0.8 s.
    expect(frames * 20).toBeGreaterThan(700)
    expect(frames * 20).toBeLessThan(900)
  })

  it('comes back to where Hagy is now, not where it was thrown', () => {
    const w = world()
    const i = slipper(w)
    for (let f = 0; f < 25; f++) frame(w, 20) // out and turned
    expect(w.shots.back[i]).toBe(1)
    const home = { x: 2, y: 3 }
    let last = { x: 0, y: 0 }
    for (let f = 0; f < 100 && w.shots.alive[i] === 1; f++) {
      last = { x: w.shots.x[i], y: w.shots.y[i] }
      frame(w, 20, home)
    }
    expect(w.shots.alive[i]).toBe(0)
    expect(Math.hypot(last.x - home.x, last.y - home.y)).toBeLessThan(0.6)
  })

  it('hits a shouter on its path twice: going and coming back', () => {
    const w = world()
    const e = spawnEnemy(w.enemies, 0, 2, 0, TOUGH)
    slipper(w)
    for (let f = 0; f < 100 && liveProjectiles(w.shots) > 0; f++) frame(w, 20)
    expect(w.enemies.health[e]).toBe(1000 - 2 * 5)
  })

  it('spent on the way out it turns there, without hitting the shouter it’s on again at once', () => {
    const w = world()
    const a = spawnEnemy(w.enemies, 0, 0.5, 0, TOUGH)
    const b = spawnEnemy(w.enemies, 0, 2, 0, TOUGH)
    const c = spawnEnemy(w.enemies, 0, 3, 0, TOUGH)
    const i = slipper(w, 1) // 2 hits a leg
    let turnedAt = -1
    for (let f = 0; f < 100 && liveProjectiles(w.shots) > 0; f++) {
      frame(w, 20)
      if (turnedAt < 0 && w.shots.back[i] === 1) turnedAt = w.shots.x[i]
    }
    // It turns on touching b (centres 0.6 m apart), so about 1.4 m out.
    expect(turnedAt).toBeGreaterThan(1.1)
    expect(turnedAt).toBeLessThan(1.7)
    // a: hit going and coming; b: hit once (the turn); c: never reached.
    expect(w.enemies.health[a]).toBe(990)
    expect(w.enemies.health[b]).toBe(995)
    expect(w.enemies.health[c]).toBe(1000)
  })

  it('never flies longer than its limit, even chasing a Hagy it can’t reach', () => {
    const w = world()
    const i = slipper(w)
    const away = { x: 0, y: 0 }
    for (let f = 0; f < 400 && w.shots.alive[i] === 1; f++) {
      away.x -= 0.5 // runs away at 25 m/s
      frame(w, 20, away)
    }
    expect(w.shots.alive[i]).toBe(0)
    expect(w.shots.age[i]).toBeLessThanOrEqual(SLIPPER_MAX_FLIGHT + 20)
  })

  it('a card still flies straight and is gone at its range', () => {
    const w = world()
    const i = spawnProjectile(w.shots, PROJECTILE_CARD, 0, 0, 10, 0, 0.3, 5, 0, 2)
    for (let f = 0; f < 30; f++) frame(w, 20)
    expect(w.shots.alive[i]).toBe(0)
    expect(w.shots.back[i]).toBe(0)
  })
})

describe('throwSlippers', () => {
  it('throws along his facing, with the level’s numbers', () => {
    const run = createRun(1, SLIPPER_ONLY)
    run.hagy.faceX = 0
    run.hagy.faceY = 1
    spawnEnemy(run.enemies, KID, 5, 0) // the aim is his facing, not the shouter
    const level = SLIPPER_LEVELS[0]
    expect(throwSlippers(run, WEAPONS.slipper, level)).toBe(true)
    const p = run.projectiles
    expect(liveProjectiles(p)).toBe(1)
    expect(p.kind[0]).toBe(PROJECTILE_SLIPPER)
    expect(p.vx[0]).toBeCloseTo(0, 12)
    expect(p.vy[0]).toBeCloseTo(level.speed, 12)
    expect(p.radius[0]).toBe(SLIPPER_RADIUS)
    expect(p.damage[0]).toBe(level.damage)
    expect(p.travel[0]).toBe(level.range)
    expect(p.hitsLeft[0]).toBe(level.pierce + 1)
  })

  it('two at once: the second straight behind him', () => {
    const run = createRun(1, SLIPPER_ONLY)
    run.hagy.faceX = 1
    run.hagy.faceY = 0
    spawnEnemy(run.enemies, KID, 3, 0)
    throwSlippers(run, WEAPONS.slipper, { ...SLIPPER_LEVELS[0], count: 2 })
    const p = run.projectiles
    expect(liveProjectiles(p)).toBe(2)
    expect(p.vx[0]).toBeCloseTo(SLIPPER_LEVELS[0].speed, 12)
    expect(p.vx[1]).toBeCloseTo(-SLIPPER_LEVELS[0].speed, 12)
    expect(p.vy[1]).toBeCloseTo(0, 12)
  })

  it('throws nothing with nobody within its target range', () => {
    const run = createRun(1, SLIPPER_ONLY)
    spawnEnemy(run.enemies, KID, SLIPPER_TARGET_RANGE + 1, 0)
    expect(throwSlippers(run, WEAPONS.slipper, SLIPPER_LEVELS[0])).toBe(false)
    expect(liveProjectiles(run.projectiles)).toBe(0)
  })
})

describe('the slipper in a run', () => {
  it('throws at once, then once per cooldown while someone is near', () => {
    const run = createRun(1, SLIPPER_ONLY)
    spawnEnemy(run.enemies, kindIndex('megaphone'), 0, -5)
    const cooldown = SLIPPER_LEVELS[0].cooldown
    let thrown = 0
    for (let t = 0; t < cooldown * 3; t += 20) {
      const before = liveProjectiles(run.projectiles)
      stepWeapons(run, 20)
      thrown += liveProjectiles(run.projectiles) - before
    }
    // One at once, then one per cooldown: the frames span 0..3 cooldowns, the last ending on the
    // third (it was ready at the start, so its first wait is one frame short, as with the card).
    expect(thrown).toBe(1 + 3)
  })

  it('a kid in front of him goes down to it through `step`, and the slipper comes home', () => {
    const run = createRun(1, SLIPPER_ONLY)
    // Hagy faces up the street (-y) at the start.
    spawnEnemy(run.enemies, KID, 0, -2.5)
    for (let f = 0; f < 30; f++) step(run, 20, [], FULL_LIMITS)
    expect(run.kills).toBe(1)
    for (let f = 0; f < 60; f++) step(run, 20, [], FULL_LIMITS)
    expect(liveProjectiles(run.projectiles)).toBe(0)
  })
})
