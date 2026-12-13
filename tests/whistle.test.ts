import { describe, expect, it } from 'vitest'
import { createEnemyPool, createKillsEvent, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, ENEMY_POOL_SIZE, WHISTLE_LEVELS, WHISTLE_WAVE_POOL } from '../src/game/tuning.ts'
import type { EnemyKindTuning } from '../src/game/types.ts'
import { stepWeapons } from '../src/game/weapons.ts'
import { blowWhistle, createWhistleWaves, liveWaves, startWave, stepWaves } from '../src/game/weapons/whistle.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/** A tough kid that stands still, so hits can be counted without anyone going down. */
const TOUGH: readonly EnemyKindTuning[] = [{ id: 'kid', radius: 0.35, speed: 0, health: 1000, damage: 0, xp: 1, boss: false }]
/** The whistle alone, no spawns, a crowd that stands still. */
const WHISTLE_ONLY: RunConfig = {
  ...RUN_CONFIG,
  startWeapons: ['whistle'],
  crowd: { ...CROWD_TUNING, waves: [], kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0 })) },
}
const KID = kindIndex('kid')

function world(kinds: readonly EnemyKindTuning[] = TOUGH) {
  const enemies = createEnemyPool(32)
  return { enemies, grid: createGrid(32), kills: createKillsEvent(), waves: createWhistleWaves(4, 32), kinds }
}

type World = ReturnType<typeof world>

function frame(w: World, dt: number): void {
  rebuildGrid(w.grid, w.enemies, 0, 0)
  stepWaves(w.waves, w.enemies, w.grid, w.kinds, dt, w.kills, NO_CRITS)
}

describe('the ring pool', () => {
  it('starts empty, sized by the tuning', () => {
    const waves = createWhistleWaves()
    expect(waves.capacity).toBe(WHISTLE_WAVE_POOL)
    expect(waves.enemySlots).toBe(ENEMY_POOL_SIZE)
    expect(liveWaves(waves)).toBe(0)
  })

  it('a ring starts at radius 0 in the lowest free slot; none free gives -1', () => {
    const waves = createWhistleWaves(2, 8)
    expect(startWave(waves, 1, 2, 3, 8, 10)).toBe(0)
    expect(waves.radius[0]).toBe(0)
    expect([waves.x[0], waves.y[0], waves.maxRadius[0]]).toEqual([1, 2, 3])
    expect(startWave(waves, 0, 0, 3, 8, 10)).toBe(1)
    expect(startWave(waves, 0, 0, 3, 8, 10)).toBe(-1)
  })

  it('a new ring forgets whom the slot’s last ring hit', () => {
    const waves = createWhistleWaves(1, 8)
    startWave(waves, 0, 0, 3, 8, 10)
    waves.hit[5] = 1
    waves.alive[0] = 0
    startWave(waves, 0, 0, 3, 8, 10)
    expect(waves.hit[5]).toBe(0)
  })
})

describe('stepWaves', () => {
  it('grows at its speed and is gone once it reaches its stop', () => {
    const w = world()
    startWave(w.waves, 0, 0, 3, 10, 5)
    frame(w, 100)
    expect(w.waves.radius[0]).toBeCloseTo(1, 12)
    frame(w, 150)
    expect(w.waves.radius[0]).toBeCloseTo(2.5, 12)
    frame(w, 100)
    expect(w.waves.alive[0]).toBe(0)
  })

  it('hits every shouter it reaches, all around, once each', () => {
    const w = world()
    const slots = [
      spawnEnemy(w.enemies, 0, 2, 0, w.kinds),
      spawnEnemy(w.enemies, 0, -1, -1, w.kinds),
      spawnEnemy(w.enemies, 0, 0, 2.5, w.kinds),
    ]
    const far = spawnEnemy(w.enemies, 0, 5, 0, w.kinds)
    startWave(w.waves, 0, 0, 3, 8, 7)
    for (let f = 0; f < 40; f++) frame(w, 20)
    for (const i of slots) expect(w.enemies.health[i]).toBe(1000 - 7)
    expect(w.enemies.health[far]).toBe(1000)
  })

  it('no shouter slips through on 50 ms frames, even walking in against it', () => {
    for (const start of [0.6, 1.1, 1.7, 2.2, 2.9]) {
      const w = world()
      const i = spawnEnemy(w.enemies, 0, start, 0, w.kinds)
      startWave(w.waves, 0, 0, 4.5, 10, 1)
      for (let f = 0; f < 12; f++) {
        // The shouter walks in at a scooter's pace (3.4 m/s) before the ring moves.
        w.enemies.x[i] -= 3.4 * 0.05
        frame(w, 50)
      }
      expect(w.enemies.health[i], `from ${start} m`).toBe(999)
    }
  })

  it('a shouter it already passed isn’t hit by it', () => {
    const w = world()
    startWave(w.waves, 0, 0, 4, 8, 3)
    frame(w, 250) // radius 2
    const i = spawnEnemy(w.enemies, 0, 0.5, 0, w.kinds)
    for (let f = 0; f < 10; f++) frame(w, 20)
    expect(w.enemies.health[i]).toBe(1000)
  })

  it('kills go through the one damage path', () => {
    const w = world(ENEMY_KINDS)
    spawnEnemy(w.enemies, KID, 1, 0)
    startWave(w.waves, 0, 0, 3, 8, 50)
    frame(w, 200)
    expect(w.kills.count).toBe(1)
    expect(w.enemies.alive[0]).toBe(0)
  })

  it('two rings hit the same shouter once each', () => {
    const w = world()
    const i = spawnEnemy(w.enemies, 0, 2, 0, w.kinds)
    startWave(w.waves, 0, 0, 3, 8, 2)
    frame(w, 100)
    startWave(w.waves, 0, 0, 3, 8, 2)
    for (let f = 0; f < 30; f++) frame(w, 20)
    expect(w.enemies.health[i]).toBe(996)
  })
})

describe('blowWhistle', () => {
  it('blows only with a shouter inside the level’s radius', () => {
    const run = createRun(1, WHISTLE_ONLY)
    const level = WHISTLE_LEVELS[0]
    spawnEnemy(run.enemies, KID, level.radius + 0.5, 0)
    expect(blowWhistle(run, level)).toBe(false)
    expect(liveWaves(run.waves)).toBe(0)
    spawnEnemy(run.enemies, KID, 0, level.radius - 0.5)
    expect(blowWhistle(run, level)).toBe(true)
    expect(liveWaves(run.waves)).toBe(1)
    expect([run.waves.x[0], run.waves.y[0], run.waves.maxRadius[0]]).toEqual([0, 0, level.radius])
  })

  it('from where Hagy stands; the ring stays there as he walks on', () => {
    const run = createRun(1, WHISTLE_ONLY)
    run.hagy.x = 3
    run.hagy.y = -2
    spawnEnemy(run.enemies, KID, 4, -2)
    blowWhistle(run, WHISTLE_LEVELS[0])
    run.hagy.x = 10
    expect([run.waves.x[0], run.waves.y[0]]).toEqual([3, -2])
  })
})

describe('the whistle in a run', () => {
  it('blows at once, then once per cooldown while someone is near', () => {
    const run = createRun(1, WHISTLE_ONLY)
    spawnEnemy(run.enemies, kindIndex('megaphone'), 2, 0)
    let blows = 0
    const cooldown = WHISTLE_LEVELS[0].cooldown
    for (let t = 0; t < cooldown * 3; t += 20) {
      const before = run.waves.alive.slice()
      stepWeapons(run, 20)
      for (let k = 0; k < run.waves.capacity; k++) if (before[k] === 0 && run.waves.alive[k] === 1) blows++
      // Rings run their course between blows.
      run.waves.alive.fill(0)
    }
    // One at once, then one per cooldown: the frames span 0..3 cooldowns, the last ending on the
    // third (it was ready at the start, so its first wait is one frame short, as with the card).
    expect(blows).toBe(1 + 3)
  })

  it('waits, ready, with nobody near', () => {
    const run = createRun(1, WHISTLE_ONLY)
    for (let t = 0; t < 3000; t += 20) stepWeapons(run, 20)
    expect(run.weapons[0].cooldown).toBe(0)
    expect(liveWaves(run.waves)).toBe(0)
  })

  it('a kid near him goes down to the ring through `step`', () => {
    const run = createRun(1, WHISTLE_ONLY)
    run.weapons[0].level = 2 // 10 damage: a kid
    spawnEnemy(run.enemies, KID, 1.5, 0)
    let kills = 0
    for (let f = 0; f < 20; f++) {
      for (const e of step(run, 20, [], FULL_LIMITS)) if (e.type === 'kills') kills += e.count
    }
    expect(kills).toBe(1)
    expect(run.kills).toBe(1)
  })
})
