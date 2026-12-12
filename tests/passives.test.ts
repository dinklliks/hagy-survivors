import { describe, expect, it } from 'vitest'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { rebuildGrid } from '../src/game/grid.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import {
  PASSIVE_IDS,
  PASSIVE_TUNING,
  givePassive,
  passiveValue,
  statsFor,
  type OwnedPassive,
} from '../src/game/passives.ts'
import { liveProjectiles } from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  CARD_LEVELS,
  ENEMY_KINDS,
  LEGS_SPEED,
  LUNGS_RADIUS,
  PASSIVE_LEVELS,
  POCKET_CARDS,
  SECOND_WIND_REGEN,
  SLIPPER_LEVELS,
  STEAM_LEVELS,
  WHISTLE_LEVELS,
} from '../src/game/tuning.ts'
import type { Offer, PassiveId } from '../src/game/types.ts'
import { stepWeapons } from '../src/game/weapons.ts'
import { liveWaves } from '../src/game/weapons/whistle.ts'

/** No spawns, and tough shouters that stand still, so each test places its own and counts hits. */
const STILL: RunConfig = {
  ...RUN_CONFIG,
  crowd: {
    ...CROWD_TUNING,
    waves: [],
    kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 })),
  },
}
const UNARMED: RunConfig = { ...STILL, startWeapons: [] }
const KID = kindIndex('kid')
const KID_RADIUS = ENEMY_KINDS[KID].radius

function held(...list: [PassiveId, number][]): OwnedPassive[] {
  return list.map(([id, level]) => ({ id, level }))
}

/** A run of `config` holding `passives`, its numbers recomputed as a pick would. */
function runWith(config: RunConfig, ...list: [PassiveId, number][]): Run {
  const run = createRun(1, config)
  for (const [id, level] of list) givePassive(run.passives, id).level = level
  run.stats = statsFor(run)
  return run
}

/** Opens a choice with `offers` and picks the first, as a 0 ms step. */
function pick(run: Run, ...offers: Offer[]): void {
  run.choice = { level: run.level, offers }
  step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
  expect(run.choice).toBeNull()
}

describe('the passive tables', () => {
  it('every passive has a value for each of its 5 levels, rising', () => {
    expect(PASSIVE_IDS).toEqual(['pocket', 'lungs', 'legs', 'second-wind'])
    expect(RUN_CONFIG.passives).toBe(PASSIVE_TUNING)
    for (const table of [POCKET_CARDS, LUNGS_RADIUS, LEGS_SPEED, SECOND_WIND_REGEN]) {
      expect(table.length).toBe(PASSIVE_LEVELS)
      for (let k = 1; k < table.length; k++) expect(table[k]).toBeGreaterThan(table[k - 1])
    }
    expect(POCKET_CARDS[0]).toBeGreaterThanOrEqual(1)
    for (const n of POCKET_CARDS) expect(Number.isInteger(n)).toBe(true)
    expect(LUNGS_RADIUS[0]).toBeGreaterThan(1)
    expect(LEGS_SPEED[0]).toBeGreaterThan(1)
  })

  it('second wind: 5 rising levels, 0.3 to 1.5 health a second', () => {
    expect(PASSIVE_TUNING.secondWindRegen).toBe(SECOND_WIND_REGEN)
    expect(SECOND_WIND_REGEN).toHaveLength(5)
    const expected = [0.3, 0.6, 0.9, 1.2, 1.5]
    SECOND_WIND_REGEN.forEach((v, k) => expect(v).toBeCloseTo(expected[k], 10))
  })

  it('passiveValue: none when not held, the level’s entry, the last one past the table', () => {
    expect(passiveValue([3, 5, 7], 0, -1)).toBe(-1)
    expect(passiveValue([3, 5, 7], 1, -1)).toBe(3)
    expect(passiveValue([3, 5, 7], 2.9, -1)).toBe(5)
    expect(passiveValue([3, 5, 7], 9, -1)).toBe(7)
    expect(passiveValue([], 2, -1)).toBe(-1)
  })
})

describe('statsFor', () => {
  it('with no passives, the config’s numbers as they are', () => {
    const stats = statsFor({ config: RUN_CONFIG, passives: [] })
    expect([stats.extraCards, stats.areaScale, stats.speedScale, stats.regen]).toEqual([0, 1, 1, 0])
    expect(stats.hagy).toEqual(HAGY_TUNING)
    expect(stats.weapons).toEqual(RUN_CONFIG.weapons)
  })

  it('pocket: more cards in every card level, nothing else changed', () => {
    for (let level = 1; level <= PASSIVE_LEVELS; level++) {
      const stats = statsFor({ config: RUN_CONFIG, passives: held(['pocket', level]) })
      expect(stats.extraCards).toBe(POCKET_CARDS[level - 1])
      const card = stats.weapons.card
      expect(card.levels.map((l) => l.count)).toEqual(CARD_LEVELS.map((l) => l.count + POCKET_CARDS[level - 1]))
      expect(card.levels.map((l) => ({ ...l, count: 0 }))).toEqual(CARD_LEVELS.map((l) => ({ ...l, count: 0 })))
      expect(card.spread).toBe(RUN_CONFIG.weapons.card.spread)
      expect(stats.weapons.whistle.levels).toEqual(WHISTLE_LEVELS)
      expect(stats.hagy).toEqual(HAGY_TUNING)
    }
  })

  it('lungs: a bigger whistle ring and steam aura; the slipper and the card untouched', () => {
    const stats = statsFor({ config: RUN_CONFIG, passives: held(['lungs', 3]) })
    const scale = LUNGS_RADIUS[2]
    expect(stats.areaScale).toBe(scale)
    stats.weapons.whistle.levels.forEach((l, k) => {
      expect(l.radius).toBeCloseTo(WHISTLE_LEVELS[k].radius * scale, 10)
      expect({ ...l, radius: 0 }).toEqual({ ...WHISTLE_LEVELS[k], radius: 0 })
    })
    stats.weapons.steam.levels.forEach((l, k) => {
      expect(l.radius).toBeCloseTo(STEAM_LEVELS[k].radius * scale, 10)
      expect({ ...l, radius: 0 }).toEqual({ ...STEAM_LEVELS[k], radius: 0 })
    })
    expect(stats.weapons.whistle.band).toBe(RUN_CONFIG.weapons.whistle.band)
    expect(stats.weapons.slipper.levels).toEqual(SLIPPER_LEVELS)
    expect(stats.weapons.card.levels).toEqual(CARD_LEVELS)
    expect(stats.hagy).toEqual(HAGY_TUNING)
  })

  it('legs: only Hagy’s top speed', () => {
    const stats = statsFor({ config: RUN_CONFIG, passives: held(['legs', 5]) })
    expect(stats.speedScale).toBe(LEGS_SPEED[4])
    expect(stats.hagy).toEqual({ ...HAGY_TUNING, maxSpeed: HAGY_TUNING.maxSpeed * LEGS_SPEED[4] })
    expect(stats.weapons).toEqual(RUN_CONFIG.weapons)
  })

  it('second wind: only the regen; every other number left alone', () => {
    const none = statsFor({ config: RUN_CONFIG, passives: [] })
    for (let level = 1; level <= PASSIVE_LEVELS; level++) {
      const stats = statsFor({ config: RUN_CONFIG, passives: held(['second-wind', level]) })
      expect(stats.regen).toBe(SECOND_WIND_REGEN[level - 1])
      expect({ ...stats, regen: 0 }).toEqual(none)
    }
    // Beside the others, each keeps its own numbers.
    const mixed = statsFor({ config: RUN_CONFIG, passives: held(['legs', 2], ['second-wind', 4]) })
    expect(mixed.speedScale).toBe(LEGS_SPEED[1])
    expect(mixed.regen).toBe(SECOND_WIND_REGEN[3])
  })

  it('folds into the config it is given (upgrades and places), and the passives’ tuning from it', () => {
    const config: RunConfig = {
      ...RUN_CONFIG,
      hagy: { ...HAGY_TUNING, maxSpeed: 5 },
      passives: { ...PASSIVE_TUNING, legsSpeed: [2, 3] },
    }
    expect(statsFor({ config, passives: held(['legs', 1]) }).hagy.maxSpeed).toBe(10)
    // A level past a shorter table keeps its last entry.
    expect(statsFor({ config, passives: held(['legs', 5]) }).hagy.maxSpeed).toBe(15)
  })

  it('all three at once, each on its own numbers', () => {
    const stats = statsFor({ config: RUN_CONFIG, passives: held(['legs', 2], ['pocket', 1], ['lungs', 4]) })
    expect(stats.extraCards).toBe(POCKET_CARDS[0])
    expect(stats.areaScale).toBe(LUNGS_RADIUS[3])
    expect(stats.speedScale).toBe(LEGS_SPEED[1])
  })

  it('changes neither the config nor the passives', () => {
    const passives = held(['pocket', 2], ['lungs', 2], ['legs', 2])
    const copy = structuredClone(passives)
    statsFor({ config: RUN_CONFIG, passives })
    expect(passives).toEqual(copy)
    expect(RUN_CONFIG.weapons.card.levels).toBe(CARD_LEVELS)
    expect(CARD_LEVELS[0].count).toBe(1)
    expect(RUN_CONFIG.weapons.steam.levels).toBe(STEAM_LEVELS)
    expect(RUN_CONFIG.hagy).toBe(HAGY_TUNING)
  })
})

describe('run.stats', () => {
  it('a new run starts with its config’s numbers', () => {
    const run = createRun(1)
    expect(run.stats).toEqual(statsFor({ config: RUN_CONFIG, passives: [] }))
  })

  it('a passive pick recomputes them at once', () => {
    const run = createRun(1, UNARMED)
    pick(run, { kind: 'passive', id: 'legs', level: 1 }, { kind: 'filler', id: 'health' }, { kind: 'filler', id: 'rage' })
    expect(run.stats.speedScale).toBe(LEGS_SPEED[0])
    pick(run, { kind: 'passive', id: 'legs', level: 2 }, { kind: 'filler', id: 'health' }, { kind: 'filler', id: 'rage' })
    expect(run.stats.speedScale).toBe(LEGS_SPEED[1])
    expect(run.stats.hagy.maxSpeed).toBeCloseTo(HAGY_TUNING.maxSpeed * LEGS_SPEED[1], 10)
  })

  it('are not recomputed per frame: a passive slipped in without a pick changes nothing', () => {
    const run = createRun(1, UNARMED)
    const stats = run.stats
    givePassive(run.passives, 'legs')
    for (let i = 0; i < 10; i++) step(run, 16, [], FULL_LIMITS)
    expect(run.stats).toBe(stats)
  })

  it('the digest covers them', () => {
    const a = createRun(1, UNARMED)
    const b = createRun(1, UNARMED)
    expect(runDigest(a)).toBe(runDigest(b))
    b.stats = statsFor({ config: UNARMED, passives: held(['lungs', 1]) })
    expect(runDigest(a)).not.toBe(runDigest(b))
  })
})

describe('what the passives do in a run', () => {
  it('legs: Hagy walks faster', () => {
    const fast = runWith(UNARMED, ['legs', 3])
    const normal = createRun(1, UNARMED)
    for (const run of [fast, normal]) {
      step(run, 0, [{ type: 'move', vector: { x: 1, y: 0 } }], FULL_LIMITS)
      for (let i = 0; i < 60; i++) step(run, 16, [], FULL_LIMITS)
    }
    expect(normal.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed, 10)
    expect(fast.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed * LEGS_SPEED[2], 10)
    expect(fast.hagy.x).toBeGreaterThan(normal.hagy.x)
  })

  it('pocket: each card throw has more cards', () => {
    for (const level of [0, 1, 5]) {
      const run = level === 0 ? createRun(1, STILL) : runWith(STILL, ['pocket', level])
      spawnEnemy(run.enemies, KID, 3, 0, STILL.crowd.kinds)
      stepWeapons(run, 16)
      const extra = level === 0 ? 0 : POCKET_CARDS[level - 1]
      expect(liveProjectiles(run.projectiles)).toBe(CARD_LEVELS[0].count + extra)
    }
  })

  it('lungs: steam reaches a shouter just past its own radius', () => {
    const base = STEAM_LEVELS[0].radius
    const at = base + KID_RADIUS + 0.05
    expect(base * LUNGS_RADIUS[0] + KID_RADIUS).toBeGreaterThan(at)
    const steamOnly: RunConfig = { ...STILL, startWeapons: ['steam'] }
    for (const [run, hit] of [
      [createRun(1, steamOnly), false],
      [runWith(steamOnly, ['lungs', 1]), true],
    ] as const) {
      const i = spawnEnemy(run.enemies, KID, at, 0, steamOnly.crowd.kinds)
      rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
      stepWeapons(run, 16)
      expect(run.enemies.health[i] < 1000).toBe(hit)
    }
  })

  it('lungs: the whistle is blown at a shouter past its own radius, and its ring grows further', () => {
    const base = WHISTLE_LEVELS[0].radius
    const whistleOnly: RunConfig = { ...STILL, startWeapons: ['whistle'] }
    const plain = createRun(1, whistleOnly)
    const strong = runWith(whistleOnly, ['lungs', 2])
    for (const run of [plain, strong]) {
      spawnEnemy(run.enemies, KID, base + 0.1, 0, whistleOnly.crowd.kinds)
      stepWeapons(run, 16)
    }
    expect(liveWaves(plain.waves)).toBe(0)
    expect(liveWaves(strong.waves)).toBe(1)
    expect(strong.waves.maxRadius[0]).toBeCloseTo(base * LUNGS_RADIUS[1], 10)
  })
})
