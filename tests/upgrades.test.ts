import { describe, expect, it } from 'vitest'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { PASSIVE_TUNING, statsFor } from '../src/game/passives.ts'
import { RUN_CONFIG, createRun } from '../src/game/run.ts'
import {
  FILLER_HEALTH,
  FOOD_HEAL,
  UPGRADE_HEALTH_PRICES,
  UPGRADE_HEALTH_STEP,
  UPGRADE_REROLL_PRICES,
  UPGRADE_REVIVE_PRICES,
  UPGRADE_SPEED_PRICES,
  UPGRADE_SPEED_STEP,
  UPGRADE_XP_PRICES,
  UPGRADE_XP_STEP,
} from '../src/game/tuning.ts'
import { XP_TUNING, xpToNext } from '../src/game/xp.ts'
import { SAVE_KEY, SAVE_VERSION, emptySave, loadSave, type Save } from '../src/progress/save.ts'
import {
  FIRST_SHOP_IDS,
  NO_UPGRADES,
  ONE_TIME_UPGRADES,
  SECOND_SHOP_IDS,
  UPGRADES,
  UPGRADE_IDS,
  applyUpgrades,
  buyUpgrade,
  isOneTime,
  nextPrice,
  purchase,
  topUpgradeLevel,
  upgradeBonus,
  upgradeLevels,
  type UpgradeLevels,
} from '../src/progress/upgrades.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
}

function stored(save: Partial<Save>): Record<string, string> {
  return { [SAVE_KEY]: JSON.stringify({ ...emptySave(), ...save }) }
}

/** The first shop at its top (the second shop's items at 0). */
const ALL_TOP: UpgradeLevels = { ...NO_UPGRADES, health: 5, speed: 5, xp: 5, revive: 1, reroll: 1 }
/** The first shop's levelled upgrades (not the one-time purchases). */
const LEVELLED = FIRST_SHOP_IDS.filter((id) => !isOneTime(id))

describe('the upgrade table', () => {
  it('is max health, speed and XP gain, then revive and reroll, in that order, numbers from tuning.ts', () => {
    expect(FIRST_SHOP_IDS).toEqual(['health', 'speed', 'xp', 'revive', 'reroll'])
    expect(UPGRADE_IDS).toEqual([...FIRST_SHOP_IDS, ...SECOND_SHOP_IDS])
    expect(ONE_TIME_UPGRADES).toEqual(['revive', 'reroll', 'cards'])
    expect(LEVELLED).toEqual(['health', 'speed', 'xp'])
    expect(UPGRADES).toMatchObject({
      health: { prices: UPGRADE_HEALTH_PRICES, step: UPGRADE_HEALTH_STEP },
      speed: { prices: UPGRADE_SPEED_PRICES, step: UPGRADE_SPEED_STEP },
      xp: { prices: UPGRADE_XP_PRICES, step: UPGRADE_XP_STEP },
      revive: { prices: UPGRADE_REVIVE_PRICES, step: 1 },
      reroll: { prices: UPGRADE_REROLL_PRICES, step: 1 },
    })
  })

  it('the one-time purchases have one level each, one use a run, a whole price', () => {
    for (const id of ONE_TIME_UPGRADES) {
      expect(topUpgradeLevel(id)).toBe(1)
      expect(UPGRADES[id].step).toBe(1)
      expect(Number.isInteger(UPGRADES[id].prices[0]) && UPGRADES[id].prices[0] > 0).toBe(true)
      expect(nextPrice(id, 1)).toBeNull()
    }
  })

  it('the levelled ones have 5 levels each, with prices that rise level by level', () => {
    for (const id of LEVELLED) {
      const { prices, step } = UPGRADES[id]
      expect(topUpgradeLevel(id)).toBe(5)
      expect(step).toBeGreaterThan(0)
      for (const price of prices) expect(Number.isInteger(price) && price > 0).toBe(true)
      for (let l = 1; l < prices.length; l++) expect(prices[l]).toBeGreaterThan(prices[l - 1])
    }
  })

  it('nextPrice is the next level’s price, null at the top', () => {
    expect(nextPrice('health', 0)).toBe(UPGRADE_HEALTH_PRICES[0])
    expect(nextPrice('speed', 3)).toBe(UPGRADE_SPEED_PRICES[3])
    expect(nextPrice('xp', 5)).toBeNull()
    expect(nextPrice('xp', 9)).toBeNull()
  })

  it('upgradeBonus adds one step per level, capped at the top', () => {
    expect(upgradeBonus('health', 0)).toBe(0)
    expect(upgradeBonus('health', 2)).toBe(2 * UPGRADE_HEALTH_STEP)
    expect(upgradeBonus('speed', 5)).toBeCloseTo(5 * UPGRADE_SPEED_STEP)
    expect(upgradeBonus('xp', 7)).toBeCloseTo(5 * UPGRADE_XP_STEP)
  })
})

describe('upgradeLevels', () => {
  it('an empty save has none', () => {
    expect(upgradeLevels(emptySave())).toEqual(NO_UPGRADES)
  })

  it('reads the bought levels, ignores unknown ids and caps at the top', () => {
    const save = { ...emptySave(), upgrades: { health: 2, xp: 9, revive: 1, reroll: 4, magnet: 2, toString: 3 } }
    expect(upgradeLevels(save)).toEqual({ ...NO_UPGRADES, health: 2, speed: 0, xp: 5, revive: 1, reroll: 1, magnet: 2 })
  })

  it('a bad level reads as 0, a fractional one rounds down', () => {
    const upgrades = { health: -1, speed: Number.NaN, xp: 2.7, revive: 0.5 } as Record<string, number>
    expect(upgradeLevels({ upgrades })).toEqual({ ...NO_UPGRADES, health: 0, speed: 0, xp: 2, revive: 0, reroll: 0 })
  })

  it('reads a save as loaded (a broken field is no levels)', () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ version: 1, upgrades: { speed: 3, health: 'lots' } }) })
    expect(upgradeLevels(loadSave(storage))).toEqual({ ...NO_UPGRADES, speed: 3 })
  })
})

describe('applyUpgrades', () => {
  it('no levels: the base config itself', () => {
    expect(applyUpgrades(RUN_CONFIG, NO_UPGRADES)).toBe(RUN_CONFIG)
  })

  it('max health: more health from the start of a run, healing unchanged', () => {
    const config = applyUpgrades(RUN_CONFIG, { ...NO_UPGRADES, health: 3 })
    expect(config.hagy.maxHealth).toBe(HAGY_TUNING.maxHealth + 3 * UPGRADE_HEALTH_STEP)
    const run = createRun(1, config)
    expect(run.hagy.health).toBe(config.hagy.maxHealth)
    expect(run.stats.hagy.maxHealth).toBe(config.hagy.maxHealth)
    // Food heals the same 25 and the filler the same 30, whatever the max.
    expect(config.loot.foodHeal).toBe(FOOD_HEAL)
    expect(config.loot).toBe(RUN_CONFIG.loot)
    expect(config.offers).toBe(RUN_CONFIG.offers)
    expect(config.offers.fillerHealth).toBe(FILLER_HEALTH)
  })

  it('speed: top speed scaled, and the legs passive multiplies on top', () => {
    const config = applyUpgrades(RUN_CONFIG, { ...NO_UPGRADES, speed: 5 })
    const scale = 1 + 5 * UPGRADE_SPEED_STEP
    expect(config.hagy.maxSpeed).toBeCloseTo(HAGY_TUNING.maxSpeed * scale)
    expect(config.hagy.accel).toBe(HAGY_TUNING.accel)
    expect(createRun(1, config).stats.hagy.maxSpeed).toBeCloseTo(HAGY_TUNING.maxSpeed * scale)
    const legs = statsFor({ config, passives: [{ id: 'legs', level: 1 }] })
    expect(legs.hagy.maxSpeed).toBeCloseTo(HAGY_TUNING.maxSpeed * scale * PASSIVE_TUNING.legsSpeed[0])
  })

  it('XP gain: every level costs that much less XP; pickup and flight unchanged', () => {
    const config = applyUpgrades(RUN_CONFIG, { ...NO_UPGRADES, xp: 2 })
    const gain = 1 + 2 * UPGRADE_XP_STEP
    for (const level of [1, 2, 5, 12, 30]) {
      expect(xpToNext(level, config.xp)).toBeCloseTo(xpToNext(level, XP_TUNING) / gain)
    }
    expect(config.xp.pickupRadius).toBe(XP_TUNING.pickupRadius)
    expect(config.xp.flySpeed).toBe(XP_TUNING.flySpeed)
    expect(config.xp.earlyLevels).toBe(XP_TUNING.earlyLevels)
  })

  it('revive and reroll: one of each a run, nothing else changed', () => {
    expect(RUN_CONFIG.revive.count).toBe(0)
    expect(RUN_CONFIG.offers.rerolls).toBe(0)
    const revive = applyUpgrades(RUN_CONFIG, { ...NO_UPGRADES, revive: 1 })
    expect(revive.revive).toEqual({ ...RUN_CONFIG.revive, count: 1 })
    expect(revive.offers).toBe(RUN_CONFIG.offers)
    expect(revive.hagy).toEqual(RUN_CONFIG.hagy)
    expect(createRun(1, revive).revives).toBe(1)
    const reroll = applyUpgrades(RUN_CONFIG, { ...NO_UPGRADES, reroll: 1 })
    expect(reroll.offers).toEqual({ ...RUN_CONFIG.offers, rerolls: 1 })
    expect(reroll.revive).toBe(RUN_CONFIG.revive)
    expect(createRun(1, reroll).rerolls).toBe(1)
    const none = createRun(1, RUN_CONFIG)
    expect(none.revives).toBe(0)
    expect(none.rerolls).toBe(0)
  })

  it('stacks them all and leaves the base untouched', () => {
    const before = JSON.stringify(RUN_CONFIG)
    const config = applyUpgrades(RUN_CONFIG, ALL_TOP)
    expect(config.hagy.maxHealth).toBe(HAGY_TUNING.maxHealth + 5 * UPGRADE_HEALTH_STEP)
    expect(config.hagy.maxSpeed).toBeGreaterThan(HAGY_TUNING.maxSpeed)
    expect(xpToNext(1, config.xp)).toBeLessThan(xpToNext(1, XP_TUNING))
    expect(config.revive.count).toBe(1)
    expect(config.offers.rerolls).toBe(1)
    expect(config.crowd).toBe(RUN_CONFIG.crowd)
    expect(config.weapons).toBe(RUN_CONFIG.weapons)
    expect(JSON.stringify(RUN_CONFIG)).toBe(before)
  })
})

describe('buyUpgrade', () => {
  it('pays the next level’s price and adds the level, keeping everything else', () => {
    const save: Save = { ...emptySave(), coins: 500, runs: 4, upgrades: { speed: 1, future: 1 } }
    const result = buyUpgrade(save, 'speed')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.save.coins).toBe(500 - UPGRADE_SPEED_PRICES[1])
    expect(result.save.upgrades).toEqual({ speed: 2, future: 1 })
    expect(result.save.runs).toBe(4)
    expect(save.upgrades).toEqual({ speed: 1, future: 1 })
  })

  it('a one-time purchase is bought once, then refused as at the top', () => {
    const save: Save = { ...emptySave(), coins: 2000 }
    const revive = buyUpgrade(save, 'revive')
    if (!revive.ok) throw new Error(revive.reason)
    expect(revive.save.coins).toBe(2000 - UPGRADE_REVIVE_PRICES[0])
    expect(upgradeLevels(revive.save).revive).toBe(1)
    expect(buyUpgrade(revive.save, 'revive')).toEqual({ ok: false, reason: 'top' })
    const reroll = buyUpgrade(revive.save, 'reroll')
    if (!reroll.ok) throw new Error(reroll.reason)
    expect(reroll.save.coins).toBe(2000 - UPGRADE_REVIVE_PRICES[0] - UPGRADE_REROLL_PRICES[0])
    expect(reroll.save.upgrades).toEqual({ revive: 1, reroll: 1 })
    expect(buyUpgrade({ ...emptySave(), coins: UPGRADE_REROLL_PRICES[0] - 1 }, 'reroll')).toEqual({ ok: false, reason: 'coins' })
  })

  it('exactly the price is enough; one coin short is refused', () => {
    const price = UPGRADE_HEALTH_PRICES[0]
    expect(buyUpgrade({ ...emptySave(), coins: price }, 'health')).toMatchObject({ ok: true })
    expect(buyUpgrade({ ...emptySave(), coins: price - 1 }, 'health')).toEqual({ ok: false, reason: 'coins' })
  })

  it('the top level is refused, whatever the coins', () => {
    const save: Save = { ...emptySave(), coins: 1_000_000, upgrades: { xp: 5 } }
    expect(buyUpgrade(save, 'xp')).toEqual({ ok: false, reason: 'top' })
  })

  it('five purchases reach the top at the sum of the prices', () => {
    let save: Save = { ...emptySave(), coins: 10_000 }
    for (let k = 0; k < 5; k++) {
      const result = buyUpgrade(save, 'health')
      if (!result.ok) throw new Error(result.reason)
      save = result.save
    }
    expect(upgradeLevels(save).health).toBe(5)
    expect(save.coins).toBe(10_000 - UPGRADE_HEALTH_PRICES.reduce((a, b) => a + b, 0))
    expect(buyUpgrade(save, 'health')).toEqual({ ok: false, reason: 'top' })
  })
})

describe('purchase', () => {
  it('writes the bought level and the coins left', () => {
    const storage = memoryStorage(stored({ coins: 300 }))
    const bought = purchase(storage, 'health')
    expect(bought.result.ok).toBe(true)
    expect(bought.save.coins).toBe(300 - UPGRADE_HEALTH_PRICES[0])
    const saved = loadSave(storage)
    expect(saved.coins).toBe(300 - UPGRADE_HEALTH_PRICES[0])
    expect(upgradeLevels(saved).health).toBe(1)
  })

  it('without the coins nothing is written', () => {
    const storage = memoryStorage(stored({ coins: 5 }))
    const before = storage.data.get(SAVE_KEY)
    const bought = purchase(storage, 'xp')
    expect(bought.result).toEqual({ ok: false, reason: 'coins' })
    expect(bought.save.coins).toBe(5)
    expect(storage.data.get(SAVE_KEY)).toBe(before)
  })

  it('no storage: refused as unsaved, no coins taken', () => {
    const bought = purchase(undefined, 'speed')
    // An empty save has no coins, so it never gets as far as writing.
    expect(bought.result).toEqual({ ok: false, reason: 'coins' })
    const throwing: KeyValueStorage = {
      getItem: () => JSON.stringify({ ...emptySave(), coins: 999 }),
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    }
    const failed = purchase(throwing, 'speed')
    expect(failed.result).toEqual({ ok: false, reason: 'unsaved' })
    expect(failed.save.coins).toBe(999)
    expect(upgradeLevels(failed.save).speed).toBe(0)
  })

  it('a newer game’s save is never written over', () => {
    const newer = JSON.stringify({ ...emptySave(), version: SAVE_VERSION + 1, coins: 999 })
    const storage = memoryStorage({ [SAVE_KEY]: newer })
    const bought = purchase(storage, 'health')
    expect(bought.result).toEqual({ ok: false, reason: 'unsaved' })
    expect(storage.data.get(SAVE_KEY)).toBe(newer)
  })

  it('only ever touches the save’s own key', () => {
    const storage = memoryStorage({ ...stored({ coins: 1000 }), 'other:key': 'x' })
    purchase(storage, 'speed')
    expect([...storage.data.keys()].sort()).toEqual(['other:key', SAVE_KEY].sort())
    expect(storage.data.get('other:key')).toBe('x')
  })
})
