import { describe, expect, it } from 'vitest'
import {
  EMPTY_STATS,
  MIGRATIONS,
  SAVE_KEY,
  SAVE_PREFIX,
  SAVE_VERSION,
  emptySave,
  loadSave,
  readSave,
  savedVersion,
  writeSave,
} from '../src/progress/save.ts'
import type { Migration, Save } from '../src/progress/save.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Map<string, string>
  keys: string[]
} {
  const data = new Map(Object.entries(initial))
  const keys: string[] = []
  return {
    data,
    keys,
    getItem: (key) => {
      keys.push(key)
      return data.get(key) ?? null
    },
    setItem: (key, value) => {
      keys.push(key)
      data.set(key, value)
    },
    removeItem: (key) => {
      keys.push(key)
      data.delete(key)
    },
  }
}

const brokenStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {
    throw new Error('blocked')
  },
}

const FULL: Save = {
  version: SAVE_VERSION,
  coins: 340,
  upgrades: { 'max-health': 2, speed: 1 },
  placesWon: ['street', 'wedding'],
  bestExtra: { street: 185_000 },
  achievements: ['no-hit-win'],
  startWeapon: 'whistle',
  stats: { kills: 5120, hitsTaken: 88, evolutions: 4, bossesBeaten: 6, wins: 2, timePlayed: 1_500_000, bestLevel: 31 },
  runs: 9,
  openedChest: true,
  daily: { tried: '2026-12-12', streak: 4, last: '2026-12-12' },
  character: 'linesman',
  characters: ['linesman'],
  placeLevels: { street: 2 },
  hat: 'crown',
  seen: ['shouter:street:kid', 'shouter:street:scooter', 'weapon:card', 'weapon:whistle', 'evolution:red-card', 'food:falafel', 'boss:mini-boss', 'character:hagy'],
}

function stored(value: unknown): KeyValueStorage & { data: Map<string, string>; keys: string[] } {
  return memoryStorage({ [SAVE_KEY]: JSON.stringify(value) })
}

describe('the save key', () => {
  it('is survivors:v1 at version 6 (migrations: openedChest, daily, characters, placeLevels, hat and seen)', () => {
    expect(SAVE_KEY).toBe('survivors:v1')
    expect(SAVE_KEY.startsWith(SAVE_PREFIX)).toBe(true)
    expect(SAVE_VERSION).toBe(MIGRATIONS.length + 1)
    expect(SAVE_VERSION).toBe(6)
  })
})

describe('a missing save', () => {
  it('reads as empty with no storage, an empty storage or a throwing one', () => {
    expect(loadSave(undefined)).toEqual(emptySave())
    expect(loadSave(memoryStorage())).toEqual(emptySave())
    expect(loadSave(brokenStorage)).toEqual(emptySave())
  })

  it('is empty: no coins, nothing bought or won, the yellow card to start with', () => {
    const save = emptySave()
    expect(save).toEqual({
      version: SAVE_VERSION,
      coins: 0,
      upgrades: {},
      placesWon: [],
      bestExtra: {},
      achievements: [],
      startWeapon: 'card',
      stats: EMPTY_STATS,
      runs: 0,
      openedChest: false,
      daily: { tried: '', streak: 0, last: '' },
      character: 'hagy',
      characters: [],
      placeLevels: {},
      hat: null,
      seen: [],
    })
    expect(Object.values(save.stats).every((value) => value === 0)).toBe(true)
  })

  it('ignores other games and the mute setting', () => {
    const storage = memoryStorage({ 'hagy:v1': JSON.stringify({ coins: 99 }), 'survivors:muted': 'true' })
    expect(loadSave(storage)).toEqual(emptySave())
  })
})

describe('saving', () => {
  it('writes the whole save as JSON and loads it back the same', () => {
    const storage = memoryStorage()
    expect(writeSave(storage, FULL)).toBe(true)
    expect(JSON.parse(storage.data.get(SAVE_KEY) ?? '')).toEqual(FULL)
    expect(loadSave(storage)).toEqual(FULL)
  })

  it('overwrites an earlier save', () => {
    const storage = stored({ ...FULL, coins: 10 })
    writeSave(storage, { ...FULL, coins: 25 })
    expect(loadSave(storage).coins).toBe(25)
  })

  it('always writes the current version', () => {
    const storage = memoryStorage()
    writeSave(storage, { ...FULL, version: 0 })
    expect(JSON.parse(storage.data.get(SAVE_KEY) ?? '').version).toBe(SAVE_VERSION)
  })

  it('reports false and does not throw with no storage or a throwing one', () => {
    expect(writeSave(undefined, FULL)).toBe(false)
    expect(() => writeSave(brokenStorage, FULL)).not.toThrow()
    expect(writeSave(brokenStorage, FULL)).toBe(false)
  })

  it('only ever touches survivors: keys', () => {
    const storage = stored(FULL)
    loadSave(storage)
    writeSave(storage, FULL)
    writeSave(memoryStorage(), FULL)
    expect(storage.keys.length).toBeGreaterThan(0)
    expect(storage.keys.every((key) => key.startsWith(SAVE_PREFIX))).toBe(true)
    expect(new Set(storage.keys)).toEqual(new Set([SAVE_KEY]))
  })
})

describe('a broken save', () => {
  it('reads as empty when the text is not JSON or not an object', () => {
    for (const raw of ['{not json', '', 'null', '42', '"coins"', '[1,2]', 'true']) {
      expect(loadSave(memoryStorage({ [SAVE_KEY]: raw }))).toEqual(emptySave())
    }
  })

  it('reads each bad field as its empty value and keeps the good ones', () => {
    const save = loadSave(
      stored({
        ...FULL,
        coins: -5,
        runs: 2.5,
        upgrades: { speed: 3, 'max-health': 'lots', xp: -1, luck: 1.5 },
        placesWon: ['street', 7, '', 'street', null, 'beach'],
        bestExtra: { street: 60_000, beach: -1, army: 'long', wedding: Infinity },
        achievements: 'no-hit-win',
        startWeapon: 'bazooka',
        stats: { ...FULL.stats, kills: '100', wins: null, timePlayed: -3 },
      }),
    )
    expect(save.coins).toBe(0)
    expect(save.runs).toBe(0)
    expect(save.upgrades).toEqual({ speed: 3 })
    expect(save.placesWon).toEqual(['street', 'beach'])
    expect(save.bestExtra).toEqual({ street: 60_000 })
    expect(save.achievements).toEqual([])
    expect(save.startWeapon).toBe('card')
    expect(save.stats).toEqual({ ...FULL.stats, kills: 0, wins: 0, timePlayed: 0 })
  })

  it('fills in missing fields and stats', () => {
    expect(loadSave(stored({ version: 1, coins: 12 }))).toEqual({ ...emptySave(), coins: 12 })
    expect(loadSave(stored({ ...FULL, stats: { kills: 3 } })).stats).toEqual({ ...EMPTY_STATS, kills: 3 })
    expect(loadSave(stored({ ...FULL, stats: [1, 2] })).stats).toEqual(EMPTY_STATS)
  })

  it('reads a missing or bad version as version 1', () => {
    expect(savedVersion({})).toBe(1)
    expect(savedVersion({ version: '2' })).toBe(1)
    expect(savedVersion({ version: 0 })).toBe(1)
    expect(savedVersion({ version: 1.5 })).toBe(1)
    expect(savedVersion(null)).toBe(1)
    const { version: _version, ...noVersion } = FULL
    expect(loadSave(stored(noVersion))).toEqual(FULL)
  })
})

describe('an old save', () => {
  // Pretend versions 2 and 3 exist: 1 → 2 renamed `gold` to `coins`, 2 → 3 made `bestTime` per place.
  const goldToCoins: Migration = ({ gold, ...rest }) => ({ ...rest, coins: gold })
  const bestPerPlace: Migration = ({ bestTime, ...rest }) => ({ ...rest, bestExtra: { street: bestTime } })
  const LATER = [goldToCoins, bestPerPlace]

  it('the current version loads as is through the real list', () => {
    expect(readSave({ ...FULL, version: 1 })).toEqual(FULL)
  })

  it('moves forward one version at a time to the latest', () => {
    const save = readSave({ version: 1, gold: 70, bestTime: 90_000, runs: 4 }, LATER)
    expect(save).toEqual({ ...emptySave(3), coins: 70, bestExtra: { street: 90_000 }, runs: 4 })
  })

  it('starts from its own version, skipping the steps it already took', () => {
    const save = readSave({ version: 2, coins: 15, bestTime: 30_000 }, LATER)
    expect(save).toEqual({ ...emptySave(3), coins: 15, bestExtra: { street: 30_000 } })
    expect(readSave({ ...FULL, version: 3 }, LATER)).toEqual({ ...FULL, version: 3 })
  })

  it('reads as empty if a step throws or returns no object', () => {
    const throws: Migration = () => {
      throw new Error('bad step')
    }
    const nothing = (() => null) as unknown as Migration
    expect(readSave({ version: 1, coins: 5 }, [throws])).toEqual(emptySave(2))
    expect(readSave({ version: 1, coins: 5 }, [nothing])).toEqual(emptySave(2))
  })

  it('is written back at the new version', () => {
    const storage = stored({ ...FULL, version: 1 })
    writeSave(storage, loadSave(storage))
    expect(JSON.parse(storage.data.get(SAVE_KEY) ?? '').version).toBe(SAVE_VERSION)
  })
})

describe('a newer save', () => {
  const NEWER = { ...FULL, version: SAVE_VERSION + 1, gems: 3 }

  it('reads the fields this version knows and keeps its version', () => {
    const save = loadSave(stored(NEWER))
    expect(save).toEqual({ ...FULL, version: SAVE_VERSION + 1 })
    expect('gems' in save).toBe(false)
  })

  it('is never written over', () => {
    const storage = stored(NEWER)
    const before = storage.data.get(SAVE_KEY)
    expect(writeSave(storage, { ...FULL, coins: 1 })).toBe(false)
    expect(storage.data.get(SAVE_KEY)).toBe(before)
  })
})
