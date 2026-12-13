import { describe, expect, it } from 'vitest'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { rebuildGrid } from '../src/game/grid.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, STEAM_LEVELS } from '../src/game/tuning.ts'
import { stepWeapons } from '../src/game/weapons.ts'
import { steamTick } from '../src/game/weapons/steam.ts'

/** Steam alone, no spawns; shouters stand still and are too tough to fall, so ticks can be counted. */
const STEAM_ONLY: RunConfig = {
  ...RUN_CONFIG,
  critChance: 0, // no critical hits: each hit does exactly its damage
  startWeapons: ['steam'],
  crowd: {
    ...CROWD_TUNING,
    waves: [],
    kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 })),
  },
}
const KID = kindIndex('kid')
const KID_RADIUS = ENEMY_KINDS[KID].radius

function steamRun(): Run {
  return createRun(1, STEAM_ONLY)
}

/** A tick as a step makes it: on the grid rebuilt where the crowd stands. */
function tick(run: Run, level = STEAM_LEVELS[0]): boolean {
  rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
  return steamTick(run, level)
}

describe('steamTick', () => {
  it('hurts every shouter whose body reaches into the aura, all around him', () => {
    const run = steamRun()
    const level = STEAM_LEVELS[0]
    const inside = [
      spawnEnemy(run.enemies, KID, 0.5, 0, STEAM_ONLY.crowd.kinds),
      spawnEnemy(run.enemies, KID, -1, -0.8, STEAM_ONLY.crowd.kinds),
      // Its centre outside the aura, but its body reaching in.
      spawnEnemy(run.enemies, KID, 0, level.radius + KID_RADIUS - 0.05, STEAM_ONLY.crowd.kinds),
    ]
    const outside = spawnEnemy(run.enemies, KID, level.radius + KID_RADIUS + 0.05, 0, STEAM_ONLY.crowd.kinds)
    expect(tick(run)).toBe(true)
    for (const i of inside) expect(run.enemies.health[i]).toBe(1000 - level.damage)
    expect(run.enemies.health[outside]).toBe(1000)
  })

  it('follows Hagy', () => {
    const run = steamRun()
    run.hagy.x = 20
    run.hagy.y = -7
    const i = spawnEnemy(run.enemies, KID, 21, -7, STEAM_ONLY.crowd.kinds)
    expect(tick(run)).toBe(true)
    expect(run.enemies.health[i]).toBeLessThan(1000)
  })

  it('hits nobody with nobody in it, and says so', () => {
    const run = steamRun()
    spawnEnemy(run.enemies, KID, 5, 0, STEAM_ONLY.crowd.kinds)
    expect(tick(run)).toBe(false)
  })

  it('a bigger level reaches further', () => {
    const run = steamRun()
    const top = STEAM_LEVELS[STEAM_LEVELS.length - 1]
    const i = spawnEnemy(run.enemies, KID, STEAM_LEVELS[0].radius + KID_RADIUS + 0.2, 0, STEAM_ONLY.crowd.kinds)
    expect(tick(run, STEAM_LEVELS[0])).toBe(false)
    expect(tick(run, top)).toBe(true)
    expect(run.enemies.health[i]).toBe(1000 - top.damage)
  })
})

describe('steam in a run', () => {
  it('ticks at once, then once per cooldown, while someone is in it', () => {
    const run = steamRun()
    const i = spawnEnemy(run.enemies, KID, 1, 0, STEAM_ONLY.crowd.kinds)
    const level = STEAM_LEVELS[0]
    for (let t = 0; t < level.cooldown * 4; t += 20) {
      rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
      stepWeapons(run, 20)
    }
    // One at once, then one per cooldown: the frames span 0..4 cooldowns, the last ending on the
    // fourth (it was ready at the start, so its first wait is one frame short, as with the card).
    expect(run.enemies.health[i]).toBe(1000 - (1 + 4) * level.damage)
  })

  it('waits, ready, with nobody in it, and ticks the moment someone steps in', () => {
    const run = steamRun()
    for (let t = 0; t < 2000; t += 20) {
      rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
      stepWeapons(run, 20)
    }
    expect(run.weapons[0].cooldown).toBe(0)
    const i = spawnEnemy(run.enemies, KID, 1, 0, STEAM_ONLY.crowd.kinds)
    rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
    stepWeapons(run, 20)
    expect(run.enemies.health[i]).toBe(1000 - STEAM_LEVELS[0].damage)
  })

  it('kids pressing on him go down through `step`, counted as kills', () => {
    const config: RunConfig = { ...RUN_CONFIG, critChance: 0, startWeapons: ['steam'], crowd: { ...CROWD_TUNING, waves: [] } }
    const run = createRun(1, config)
    spawnEnemy(run.enemies, KID, 1, 0)
    spawnEnemy(run.enemies, KID, -1, 0)
    for (let f = 0; f < 200 && run.kills < 2; f++) step(run, 20, [], FULL_LIMITS)
    expect(run.kills).toBe(2)
  })
})
