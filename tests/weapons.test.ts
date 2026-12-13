import { describe, expect, it } from 'vitest'
import { createEnemyPool, kindIndex, killEnemy, spawnEnemy } from '../src/game/enemies.ts'
import { liveProjectiles } from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runResult, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  CARD_LEVELS,
  CARD_RADIUS,
  CARD_SPREAD,
  CARD_TARGET_RANGE,
  ENEMY_KINDS,
  PROJECTILE_HIT_MEMORY,
  SLIPPER_LEVELS,
  STEAM_LEVELS,
  VAR_BEAM_WIDTH,
  VAR_LEVELS,
  WEAPON_LEVELS,
  WHISTLE_LEVELS,
} from '../src/game/tuning.ts'
import type { GameEvent, KillsEvent } from '../src/game/types.ts'
import { nearestShouter, throwCards } from '../src/game/weapons/card.ts'
import {
  WEAPONS,
  WEAPON_IDS,
  giveWeapon,
  levelOf,
  shownId,
  stepWeapons,
  type OwnedWeapon,
} from '../src/game/weapons.ts'

/** No spawns and a crowd that stands still: each test places its own shouters. */
const STILL: RunConfig = {
  ...RUN_CONFIG,
  critChance: 0, // no critical hits: each hit does exactly its damage
  crowd: { ...CROWD_TUNING, waves: [], kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0 })) },
}
const KID = kindIndex('kid')
const MEGAPHONE = kindIndex('megaphone')

/** Calls `stepWeapons` for `ms` in frames of `dt`, returning how many cards were thrown. */
function throwsOver(run: Run, ms: number, dt: number): number {
  const before = liveProjectiles(run.projectiles)
  for (let t = 0; t < ms; t += dt) stepWeapons(run, dt)
  return liveProjectiles(run.projectiles) - before
}

describe('the registry', () => {
  it('lists every weapon, each with 5 levels; a partner passive only with an evolved form', () => {
    expect(WEAPON_IDS).toEqual(['card', 'whistle', 'steam', 'slipper', 'var', 'flag', 'penalty', 'stopwatch', 'rulebook'])
    expect(WEAPON_IDS).toEqual(Object.keys(WEAPONS))
    for (const id of WEAPON_IDS) {
      const def = WEAPONS[id]
      expect(def.id).toBe(id)
      expect(def.levels.length).toBe(WEAPON_LEVELS)
      for (const level of def.levels) {
        // The plain stopwatch only freezes; its evolution is what hurts.
        if (id === 'stopwatch') expect(level.damage).toBe(0)
        else expect(level.damage).toBeGreaterThan(0)
        expect(level.cooldown).toBeGreaterThan(0)
      }
      expect(def.partner === null).toBe(def.evolved === null)
    }
  })

  it('the whistle pairs with the lungs, steam with hot blood, the slipper with the legs, the VAR with sharp eye', () => {
    expect(WEAPONS.whistle).toMatchObject({ partner: 'lungs', evolved: 'final-whistle', levels: WHISTLE_LEVELS })
    expect(WEAPONS.steam).toMatchObject({ partner: 'hot-blood', evolved: 'sauna', levels: STEAM_LEVELS })
    expect(WEAPONS.slipper).toMatchObject({ partner: 'legs', evolved: 'slipper-storm', levels: SLIPPER_LEVELS })
    expect(WEAPONS.var).toMatchObject({
      partner: 'sharp-eye',
      evolved: 'all-angles',
      levels: VAR_LEVELS,
      width: VAR_BEAM_WIDTH,
    })
  })

  it('every weapon has an evolution, each with its own partner and its own evolved form', () => {
    const partners = WEAPON_IDS.map((id) => WEAPONS[id].partner)
    const evolved = WEAPON_IDS.map((id) => WEAPONS[id].evolved)
    expect(partners.every((p) => p !== null)).toBe(true)
    expect(new Set(partners).size).toBe(WEAPON_IDS.length)
    expect(new Set(evolved).size).toBe(WEAPON_IDS.length)
  })

  it('no new weapon gets worse with a level', () => {
    for (const table of [WHISTLE_LEVELS, STEAM_LEVELS, SLIPPER_LEVELS] as const) {
      for (let k = 1; k < table.length; k++) {
        expect(table[k].damage).toBeGreaterThanOrEqual(table[k - 1].damage)
        expect(table[k].cooldown).toBeLessThanOrEqual(table[k - 1].cooldown)
      }
    }
    for (let k = 1; k < WHISTLE_LEVELS.length; k++) {
      expect(WHISTLE_LEVELS[k].radius).toBeGreaterThanOrEqual(WHISTLE_LEVELS[k - 1].radius)
      expect(STEAM_LEVELS[k].radius).toBeGreaterThanOrEqual(STEAM_LEVELS[k - 1].radius)
      expect(SLIPPER_LEVELS[k].count).toBeGreaterThanOrEqual(SLIPPER_LEVELS[k - 1].count)
      expect(SLIPPER_LEVELS[k].range).toBeGreaterThanOrEqual(SLIPPER_LEVELS[k - 1].range)
    }
  })

  it('a slipper’s hits on one leg fit in a projectile’s memory', () => {
    for (const level of SLIPPER_LEVELS) expect(level.pierce + 1).toBeLessThanOrEqual(PROJECTILE_HIT_MEMORY)
  })

  it('the yellow card pairs with the pocket and evolves into the red card', () => {
    expect(WEAPONS.card).toMatchObject({
      partner: 'pocket',
      evolved: 'red-card',
      levels: CARD_LEVELS,
      radius: CARD_RADIUS,
      targetRange: CARD_TARGET_RANGE,
      spread: CARD_SPREAD,
    })
  })

  it('the card never gets worse with a level', () => {
    for (let k = 1; k < CARD_LEVELS.length; k++) {
      const a = CARD_LEVELS[k - 1]
      const b = CARD_LEVELS[k]
      expect(b.damage).toBeGreaterThanOrEqual(a.damage)
      expect(b.cooldown).toBeLessThanOrEqual(a.cooldown)
      expect(b.count).toBeGreaterThanOrEqual(a.count)
      expect(b.pierce).toBeGreaterThanOrEqual(a.pierce)
      expect(b.speed).toBeGreaterThanOrEqual(a.speed)
      expect(b.range).toBeGreaterThanOrEqual(a.range)
    }
  })

  it('a cooldown is longer than the longest frame, so a weapon is used at most once a frame', () => {
    for (const id of WEAPON_IDS) for (const level of WEAPONS[id].levels) expect(level.cooldown).toBeGreaterThan(50)
  })

  it('levelOf clamps to the levels there are', () => {
    expect(levelOf(WEAPONS.card, 1)).toBe(CARD_LEVELS[0])
    expect(levelOf(WEAPONS.card, 3)).toBe(CARD_LEVELS[2])
    expect(levelOf(WEAPONS.card, 0)).toBe(CARD_LEVELS[0])
    expect(levelOf(WEAPONS.card, 99)).toBe(CARD_LEVELS[4])
  })
})

describe('the owned list', () => {
  it('a run starts with the config’s weapons, at level 1, ready', () => {
    const run = createRun(1)
    expect(run.weapons).toEqual([{ id: 'card', level: 1, evolved: false, cooldown: 0 }])
    expect(createRun(1, { ...RUN_CONFIG, startWeapons: [] }).weapons).toEqual([])
  })

  it('giveWeapon never adds one twice', () => {
    const owned: OwnedWeapon[] = []
    const a = giveWeapon(owned, 'card')
    a.level = 3
    expect(giveWeapon(owned, 'card')).toBe(a)
    expect(owned).toEqual([{ id: 'card', level: 3, evolved: false, cooldown: 0 }])
  })

  it('an evolved weapon shows its evolved id', () => {
    const w: OwnedWeapon = { id: 'card', level: 5, evolved: false, cooldown: 0 }
    expect(shownId(w)).toBe('card')
    w.evolved = true
    expect(shownId(w)).toBe('red-card')
    expect(shownId({ id: 'whistle', level: 5, evolved: true, cooldown: 0 })).toBe('final-whistle')
  })

  it('the new evolved forms show their ids; one with no evolved form keeps its own id', () => {
    expect(shownId({ id: 'steam', level: 5, evolved: true, cooldown: 0 })).toBe('sauna')
    expect(shownId({ id: 'slipper', level: 5, evolved: true, cooldown: 0 })).toBe('slipper-storm')
    expect(shownId({ id: 'var', level: 5, evolved: true, cooldown: 0 })).toBe('all-angles')
    const bare = { ...WEAPONS, steam: { ...WEAPONS.steam, partner: null, evolved: null } }
    expect(shownId({ id: 'steam', level: 5, evolved: true, cooldown: 0 }, bare)).toBe('steam')
  })
})

describe('the cooldown', () => {
  it('throws at once, then once per cooldown', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, MEGAPHONE, 4, 0)
    const cooldown = CARD_LEVELS[0].cooldown
    expect(throwsOver(run, 10, 10)).toBe(1)
    expect(run.weapons[0].cooldown).toBe(cooldown - 10)
    expect(throwsOver(run, cooldown - 20, 10)).toBe(0)
    expect(throwsOver(run, 10, 10)).toBe(1)
  })

  it('keeps its pace whatever the frame rate', () => {
    for (const dt of [10, 16, 20, 25, 50]) {
      const run = createRun(1, STILL)
      spawnEnemy(run.enemies, MEGAPHONE, 4, 0)
      // 8 s at 800 ms: one at the start and one every 800 ms after.
      expect(throwsOver(run, 8000, dt), `${dt} ms frames`).toBe(11)
    }
  })

  it('a higher level throws sooner again', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, MEGAPHONE, 4, 0)
    run.weapons[0].level = 5
    const top = CARD_LEVELS[4]
    expect(throwsOver(run, 10_000, 10)).toBe(top.count * (1 + Math.floor(10_000 / top.cooldown)))
  })

  it('with nobody in range it waits, ready, and throws the moment someone comes near', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, MEGAPHONE, CARD_TARGET_RANGE + 0.5, 0)
    expect(throwsOver(run, 3000, 20)).toBe(0)
    expect(run.weapons[0].cooldown).toBe(0)
    spawnEnemy(run.enemies, KID, 0, -3)
    expect(throwsOver(run, 20, 20)).toBe(1)
  })
})

describe('nearestShouter', () => {
  it('picks the nearest live shouter in range', () => {
    const pool = createEnemyPool(8)
    spawnEnemy(pool, KID, 5, 0)
    const near = spawnEnemy(pool, KID, 0, -2)
    spawnEnemy(pool, KID, -3, 3)
    expect(nearestShouter(pool, 0, 0, 9)).toBe(near)
    expect(nearestShouter(pool, 5, 1, 9)).toBe(0)
  })

  it('skips the dead and anyone out of range; none gives -1', () => {
    const pool = createEnemyPool(8)
    expect(nearestShouter(pool, 0, 0, 9)).toBe(-1)
    const a = spawnEnemy(pool, KID, 1, 0)
    spawnEnemy(pool, KID, 10, 0)
    killEnemy(pool, a)
    expect(nearestShouter(pool, 0, 0, 9)).toBe(-1)
    expect(nearestShouter(pool, 0, 0, 10)).toBe(1) // exactly at the range counts
  })

  it('a tie goes to the lower slot', () => {
    const pool = createEnemyPool(8)
    spawnEnemy(pool, KID, 0, 3)
    spawnEnemy(pool, KID, 3, 0)
    spawnEnemy(pool, KID, -3, 0)
    expect(nearestShouter(pool, 0, 0, 9)).toBe(0)
  })
})

describe('throwCards', () => {
  it('throws one card from Hagy straight at the nearest shouter', () => {
    const run = createRun(1, STILL)
    run.hagy.x = 1
    run.hagy.y = 1
    spawnEnemy(run.enemies, KID, 1, 7) // 6 m below him
    spawnEnemy(run.enemies, KID, 9, 1) // 8 m to the right
    expect(throwCards(run, WEAPONS.card, CARD_LEVELS[0])).toBe(true)
    const p = run.projectiles
    expect(liveProjectiles(p)).toBe(1)
    expect([p.x[0], p.y[0]]).toEqual([1, 1])
    expect(p.vx[0]).toBeCloseTo(0, 12)
    expect(p.vy[0]).toBeCloseTo(CARD_LEVELS[0].speed, 12)
    expect(p.damage[0]).toBe(CARD_LEVELS[0].damage)
    expect(p.radius[0]).toBe(CARD_RADIUS)
    expect(p.travel[0]).toBe(CARD_LEVELS[0].range)
    expect(p.hitsLeft[0]).toBe(CARD_LEVELS[0].pierce + 1)
  })

  it('fans a volley around the aim', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, KID, 4, 0)
    const level = { ...CARD_LEVELS[0], count: 3 }
    throwCards(run, WEAPONS.card, level)
    const p = run.projectiles
    const angles = [0, 1, 2].map((i) => Math.atan2(p.vy[i], p.vx[i]))
    expect(angles[0]).toBeCloseTo(-CARD_SPREAD, 12)
    expect(angles[1]).toBeCloseTo(0, 12)
    expect(angles[2]).toBeCloseTo(CARD_SPREAD, 12)
  })

  it('throws nothing with nobody in range', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, KID, 0, CARD_TARGET_RANGE + 1)
    expect(throwCards(run, WEAPONS.card, CARD_LEVELS[0])).toBe(false)
    expect(liveProjectiles(run.projectiles)).toBe(0)
  })

  it('a shouter on his very centre is aimed at along his facing', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, KID, 0, 0)
    run.hagy.faceX = 1
    run.hagy.faceY = 0
    throwCards(run, WEAPONS.card, CARD_LEVELS[0])
    expect(run.projectiles.vx[0]).toBeCloseTo(CARD_LEVELS[0].speed, 12)
    expect(run.projectiles.vy[0]).toBeCloseTo(0, 12)
  })
})

describe('cards in a run', () => {
  function stepUntil(run: Run, done: () => boolean, limit = 1000): GameEvent[] {
    const all: GameEvent[] = []
    for (let f = 0; f < limit && !done(); f++) {
      for (const e of step(run, 20, [], FULL_LIMITS)) all.push(e.type === 'kills' ? { ...e } : e)
    }
    return all
  }

  it('a kid in range goes down to the first card: one `kills` event, the total and the result', () => {
    const run = createRun(1, STILL)
    const kid = spawnEnemy(run.enemies, KID, 3, 0)
    const events = stepUntil(run, () => run.enemies.alive[kid] === 0)
    const kills = events.filter((e): e is KillsEvent => e.type === 'kills')
    expect(kills.length).toBe(1)
    expect(kills[0]).toMatchObject({ count: 1, shown: 1 })
    expect(kills[0].x[0]).toBe(3)
    expect(run.kills).toBe(1)
    expect(runResult(run, false)).toMatchObject({ kills: 1, weapons: ['card'] })
    // Within the first frames: thrown at once, 3 m at 12 m/s.
    expect(run.elapsed).toBeLessThanOrEqual(400)
  })

  it('a megaphone person takes several cards, flashing white on each', () => {
    const run = createRun(1, STILL)
    const m = spawnEnemy(run.enemies, MEGAPHONE, 3, 0)
    let flashes = 0
    let was = 0
    for (let f = 0; f < 2000; f++) {
      step(run, 20, [], FULL_LIMITS)
      if (run.enemies.alive[m] === 0) break // a free slot's flash isn't read
      const now = run.enemies.flash[m]
      if (now > was) flashes++
      was = now
    }
    const hits = Math.ceil(ENEMY_KINDS[MEGAPHONE].health / CARD_LEVELS[0].damage)
    expect(flashes).toBe(hits - 1) // the last hit kills it
    expect(run.kills).toBe(1)
  })

  it('no `kills` event in a step where nobody fell', () => {
    const run = createRun(1, STILL)
    spawnEnemy(run.enemies, MEGAPHONE, 3, 0)
    const events = step(run, 20, [], FULL_LIMITS)
    expect(events.some((e) => e.type === 'kills')).toBe(false)
  })

  it('a shouter carded down before it reaches him never hurts him', () => {
    const config: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [] } }
    const run = createRun(1, config)
    spawnEnemy(run.enemies, KID, 4, 0) // walks at him at 1.6 m/s; the card meets it at once
    const events = stepUntil(run, () => run.kills === 1)
    expect(events.some((e) => e.type === 'hurt')).toBe(false)
    expect(run.hagy.health).toBe(config.hagy.maxHealth)
  })
})
