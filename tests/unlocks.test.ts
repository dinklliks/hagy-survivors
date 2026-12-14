import { describe, expect, it } from 'vitest'
import { PLACE_IDS } from '../src/game/places.ts'
import type { PlaceId, RunResult } from '../src/game/types.ts'
import { recordRun, settleRun } from '../src/progress/economy.ts'
import { emptySave, loadSave, type Save } from '../src/progress/save.ts'
import { openPlaces, placeNeeds, placeOpen, placeWon, withWin } from '../src/progress/unlocks.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

function saveWith(placesWon: string[]): Save {
  return { ...emptySave(), placesWon }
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
  weapons: ['red-card', 'final-whistle'],
}
const LOSS: RunResult = { ...WIN, won: false, elapsed: 200_000, bossesBeaten: 1 }

/** A longer pretend order (as task 37's four places will be), to check the chain's rule itself. */
const FOUR = ['street', 'hall', 'base', 'beach'] as unknown as readonly PlaceId[]

describe('the unlock chain', () => {
  it('a new save has the street open and nothing else', () => {
    const save = emptySave()
    expect(openPlaces(save)).toEqual(['street'])
    expect(placeOpen(save, 'street')).toBe(true)
    expect(placeOpen(save, 'hall')).toBe(false)
  })

  it('each place needs the one before it; the first needs nothing', () => {
    expect(placeNeeds('street')).toBeNull()
    expect(placeNeeds('hall')).toBe('street')
    for (let i = 1; i < PLACE_IDS.length; i++) expect(placeNeeds(PLACE_IDS[i])).toBe(PLACE_IDS[i - 1])
  })

  it('winning the street opens the wedding hall', () => {
    const save = saveWith(['street'])
    expect(openPlaces(save)).toEqual(['street', 'hall'])
    expect(placeWon(save, 'street')).toBe(true)
    expect(placeWon(save, 'hall')).toBe(false)
  })

  it('winning a place opens only the next one, in a longer order too', () => {
    expect(openPlaces(saveWith([]), FOUR)).toEqual(['street'])
    expect(openPlaces(saveWith(['street']), FOUR)).toEqual(['street', 'hall'])
    expect(openPlaces(saveWith(['street', 'hall']), FOUR)).toEqual(['street', 'hall', 'base'])
    expect(openPlaces(saveWith(['street', 'hall', 'base']), FOUR)).toEqual(FOUR)
    // A won place opens the next even if the save somehow skipped one (a hand-edited save).
    expect(openPlaces(saveWith(['hall']), FOUR)).toEqual(['street', 'base'])
  })

  it('ids it does not know open nothing and are never open', () => {
    const save = saveWith(['moon', 'beach'])
    expect(openPlaces(save)).toEqual(['street'])
    expect(placeOpen(save, 'moon' as PlaceId)).toBe(false)
  })
})

describe('withWin', () => {
  it('adds the place once and keeps the rest, without changing the save it was given', () => {
    const before = saveWith(['moon'])
    const after = withWin(before, 'street')
    expect(after.placesWon).toEqual(['moon', 'street'])
    expect(before.placesWon).toEqual(['moon'])
    expect(withWin(after, 'street')).toBe(after)
  })
})

describe('a run settled in a place', () => {
  it('a win records the place, and the next place opens', () => {
    const storage = memoryStorage()
    const settled = settleRun(storage, WIN, 'street')
    expect(settled.saved).toBe(true)
    expect(settled.save.placesWon).toEqual(['street'])
    expect(openPlaces(loadSave(storage))).toEqual(['street', 'hall'])
  })

  it('a loss records nothing, and a second win no second entry', () => {
    const storage = memoryStorage()
    expect(settleRun(storage, LOSS, 'street').save.placesWon).toEqual([])
    settleRun(storage, WIN, 'street')
    settleRun(storage, WIN, 'street')
    expect(loadSave(storage).placesWon).toEqual(['street'])
    settleRun(storage, WIN, 'hall')
    expect(loadSave(storage).placesWon).toEqual(['street', 'hall'])
  })

  it('without a place a win records none (the coins and stats still count)', () => {
    const save = recordRun(emptySave(), WIN)
    expect(save.placesWon).toEqual([])
    expect(save.stats.wins).toBe(1)
    expect(recordRun(emptySave(), WIN, 0, 'hall').placesWon).toEqual(['hall'])
  })
})
