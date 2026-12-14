import { afterEach, describe, expect, it, vi } from 'vitest'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { NO_OBJECTS } from '../src/game/objects.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { COINS_PER_BOSS, COINS_PER_MINUTE, COINS_WIN_BONUS, KILLS_PER_COIN } from '../src/game/tuning.ts'
import type { RunResult } from '../src/game/types.ts'
import { ECONOMY, coinsFor, recordRun, settleRun, type EconomyTuning } from '../src/progress/economy.ts'
import { SAVE_KEY, emptySave, loadSave, type Save } from '../src/progress/save.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Map<string, string>
  writes: number
} {
  const data = new Map(Object.entries(initial))
  const store = {
    data,
    writes: 0,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.writes++
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
  return store
}

const LOSS: RunResult = {
  won: false,
  place: 'street',
  extra: false,
  elapsed: 185_000,
  level: 9,
  kills: 347,
  hitsTaken: 11,
  evolutions: 0,
  bossesBeaten: 1,
  coins: 0,
  chests: 0,
  daily: null,
  placeLevel: 0,
  spent: 0,
  jackpots: 0,
  elites: 0,
  character: 'hagy',
  met: [],
  cheated: false,
  weapons: ['card', 'whistle'],
}

const WIN: RunResult = {
  won: true,
  place: 'street',
  extra: false,
  elapsed: 430_000,
  level: 24,
  kills: 1520,
  hitsTaken: 7,
  evolutions: 2,
  bossesBeaten: 3,
  coins: 30,
  chests: 0,
  daily: null,
  placeLevel: 0,
  spent: 0,
  jackpots: 0,
  elites: 0,
  character: 'hagy',
  met: [],
  cheated: false,
  weapons: ['red-card', 'final-whistle', 'steam', 'slipper'],
}

const FLAT: EconomyTuning = { killsPerCoin: 10, perMinute: 10, perBoss: 25, winBonus: 150 }

describe('the economy numbers', () => {
  it('come from tuning.ts', () => {
    expect(ECONOMY).toEqual({
      killsPerCoin: KILLS_PER_COIN,
      perMinute: COINS_PER_MINUTE,
      perBoss: COINS_PER_BOSS,
      winBonus: COINS_WIN_BONUS,
    })
  })
})

describe('coinsFor', () => {
  it('a loss pays too: kills, whole minutes, bosses, nothing for winning', () => {
    // 347 / 10 → 34, 3 whole minutes → 30, 1 boss → 25.
    expect(coinsFor(LOSS, FLAT)).toBe(34 + 30 + 25)
  })

  it('a win adds its bonus, and the coins found on the way', () => {
    // 1520 / 10 → 152, 7 minutes → 70, 3 bosses → 75, the bonus 150, found 30.
    expect(coinsFor(WIN, FLAT)).toBe(152 + 70 + 75 + 150 + 30)
    expect(coinsFor({ ...WIN, won: false }, FLAT)).toBe(coinsFor(WIN, FLAT) - 150)
  })

  it('an empty run pays 0, never less', () => {
    const empty: RunResult = { ...LOSS, elapsed: 59_999, kills: 9, bossesBeaten: 0 }
    expect(coinsFor(empty, FLAT)).toBe(0)
  })

  it('is always a whole number, whatever the tuning', () => {
    const odd: EconomyTuning = { killsPerCoin: 7, perMinute: 2.5, perBoss: 12.5, winBonus: 99.9 }
    for (const r of [LOSS, WIN]) expect(Number.isInteger(coinsFor(r, odd))).toBe(true)
    expect(coinsFor(LOSS, { ...FLAT, killsPerCoin: 0 })).toBe(30 + 25)
  })

  it('more kills, more time or more bosses never pay less', () => {
    const base = coinsFor(LOSS)
    expect(coinsFor({ ...LOSS, kills: LOSS.kills + 100 })).toBeGreaterThanOrEqual(base)
    expect(coinsFor({ ...LOSS, elapsed: LOSS.elapsed + 60_000 })).toBeGreaterThan(base)
    expect(coinsFor({ ...LOSS, bossesBeaten: 2 })).toBeGreaterThan(base)
    expect(coinsFor({ ...LOSS, won: true })).toBeGreaterThan(base)
  })
})

describe('recordRun', () => {
  it('adds the coins, the run’s counts and one run', () => {
    const save = recordRun(emptySave(), LOSS, 89)
    expect(save.coins).toBe(89)
    expect(save.runs).toBe(1)
    expect(save.stats).toEqual({
      kills: 347,
      hitsTaken: 11,
      evolutions: 0,
      bossesBeaten: 1,
      wins: 0,
      timePlayed: 185_000,
      bestLevel: 9,
    })
  })

  it('adds up over runs; a win counts; the best level is kept', () => {
    const after = recordRun(recordRun(emptySave(), WIN), LOSS)
    expect(after.coins).toBe(coinsFor(WIN) + coinsFor(LOSS))
    expect(after.runs).toBe(2)
    expect(after.stats).toEqual({
      kills: 347 + 1520,
      hitsTaken: 18,
      evolutions: 2,
      bossesBeaten: 4,
      wins: 1,
      timePlayed: 615_000,
      bestLevel: 24,
    })
  })

  it('leaves everything else in the save as it was, and the save it was given untouched', () => {
    const before: Save = {
      ...emptySave(),
      coins: 40,
      upgrades: { health: 2 },
      placesWon: ['street'],
      achievements: ['first-win', 'won-street'],
      startWeapon: 'whistle',
    }
    const copy = JSON.stringify(before)
    const after = recordRun(before, LOSS, 10)
    expect(JSON.stringify(before)).toBe(copy)
    expect(after).toMatchObject({
      coins: 50,
      upgrades: { health: 2 },
      placesWon: ['street'],
      achievements: ['first-win', 'won-street'],
      startWeapon: 'whistle',
    })
  })
})

describe('settleRun', () => {
  it('loads the save, adds the run and writes it, once', () => {
    const storage = memoryStorage()
    const settled = settleRun(storage, LOSS)
    expect(settled.coins).toBe(coinsFor(LOSS))
    expect(settled.saved).toBe(true)
    expect(storage.writes).toBe(1)
    expect(loadSave(storage)).toEqual(settled.save)
    expect(settled.save.coins).toBe(coinsFor(LOSS))

    const again = settleRun(storage, WIN)
    expect(again.save.coins).toBe(coinsFor(LOSS) + coinsFor(WIN))
    expect(again.save.runs).toBe(2)
    expect(loadSave(storage).stats.wins).toBe(1)
  })

  it('with no storage it still says what the run paid, and that nothing was saved', () => {
    const settled = settleRun(undefined, WIN)
    expect(settled.saved).toBe(false)
    expect(settled.coins).toBe(coinsFor(WIN))
    expect(settled.save.coins).toBe(coinsFor(WIN))
  })

  it('never writes over a newer game’s save', () => {
    const newer = JSON.stringify({ ...emptySave(), version: 99, coins: 500 })
    const storage = memoryStorage({ [SAVE_KEY]: newer })
    const settled = settleRun(storage, LOSS)
    expect(settled.saved).toBe(false)
    expect(storage.data.get(SAVE_KEY)).toBe(newer)
  })
})

describe('a run’s summary', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** No crowd, bosses or objects by themselves, and no weapons. */
  const BARE: RunConfig = {
    ...RUN_CONFIG,
    crowd: { ...CROWD_TUNING, waves: [] },
    bosses: NO_BOSSES,
    objects: NO_OBJECTS,
    startWeapons: [],
  }

  it('starts at zero and keeps its counts until the end, which reports them', () => {
    const run = createRun(3, { ...BARE, hagy: { ...HAGY_TUNING, maxHealth: 25 } })
    expect([run.hitsTaken, run.evolutions, run.bossesBeaten, run.coins]).toEqual([0, 0, 0, 0])
    run.coins = 15
    spawnEnemy(run.enemies, kindIndex('kid'), run.hagy.x + 0.4, run.hagy.y, run.config.crowd.kinds)
    let hurts = 0
    for (let n = 0; n < 2000 && run.result === null; n++) {
      for (const e of step(run, 20, [], FULL_LIMITS)) if (e.type === 'hurt') hurts++
    }
    expect(run.result).not.toBeNull()
    expect(hurts).toBeGreaterThan(1)
    expect(run.result).toMatchObject({ won: false, hitsTaken: hurts, evolutions: 0, bossesBeaten: 0, coins: 15 })
  })

  it('nothing is saved during a run: the sim never touches storage, only the settling at its end does', () => {
    const storage = memoryStorage()
    const touched = vi.fn()
    vi.stubGlobal('localStorage', {
      getItem: touched,
      setItem: touched,
      removeItem: touched,
    })
    const run = createRun(4, { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 40 } })
    for (let n = 0; n < 20_000 && run.result === null; n++) {
      step(run, run.choice !== null ? 0 : 33, run.choice !== null ? [{ type: 'choose', index: 0 }] : [], FULL_LIMITS)
    }
    expect(run.result).not.toBeNull()
    expect(touched).not.toHaveBeenCalled()
    expect(storage.writes).toBe(0)
    settleRun(storage, run.result!)
    expect(storage.writes).toBe(1)
    expect(loadSave(storage).stats.kills).toBe(run.kills)
  })
})
