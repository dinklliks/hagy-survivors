import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { BOSS_TUNING, shownBoss } from '../src/game/bosses.ts'
import { CHOIR_TUNING, liveLetters } from '../src/game/choir.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { FOOD_LOOKS, LOOT_FOOD } from '../src/game/loot.ts'
import { OBJECT_TUNING, leaveDrop } from '../src/game/objects.ts'
import { BASE, BEACH, HALL, PLACES, PLACE_IDS, STADIUM, STREET, placeById, placeConfig, type Place } from '../src/game/places.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  BASE_FOODS,
  BEACH_FOODS,
  CHOIR_AT,
  CHOIR_CHANT,
  CHOIR_LETTER_POOL,
  ENEMY_KINDS,
  HALL_FOODS,
  OBJECT_MAX_HEIGHT,
  OBJECT_MAX_WIDTH,
  OBJECT_POOL_SIZE,
  STREET_FOODS,
} from '../src/game/tuning.ts'
import type { Ms } from '../src/game/types.ts'
import { waveAt } from '../src/game/waves.ts'
import { XP_TUNING, xpToNext } from '../src/game/xp.ts'
import { applyUpgrades, NO_UPGRADES } from '../src/progress/upgrades.ts'
import { OBJECT_BOXES } from '../src/render/sprites.ts'

const KINDS = RUN_CONFIG.crowd.kinds

/** XP a second in each row of `place`'s table if Hagy silences what arrives. */
function xpPerSecond(place: Place): number[] {
  return place.waves.map((row) => {
    let sum = 0
    for (let k = 0; k < KINDS.length; k++) sum += (row.rates[k] ?? 0) * KINDS[k].xp
    return sum
  })
}

/** Seconds from run time `from` (s) until `xp` more has arrived in `place`, row by row. */
function secondsToGather(place: Place, xp: number, from: number): number {
  const table = place.waves
  const rates = xpPerSecond(place)
  let t = from
  let left = xp
  for (;;) {
    const row = waveAt(table, t * 1000)
    const rate = rates[row]
    const end = row + 1 < table.length ? table[row + 1].from / 1000 : Infinity
    if (rate > 0 && t + left / rate <= end) return t + left / rate - from
    left -= rate * (end - t)
    t = end
  }
}

describe('the places', () => {
  it('are the street, the wedding hall, the army base, then the beach, each with its words', () => {
    expect(PLACE_IDS).toEqual(['street', 'hall', 'base', 'beach'])
    expect(PLACES).toEqual([STREET, HALL, BASE, BEACH, STADIUM])
    expect(Object.keys(CONTENT.places)).toEqual(PLACES.map((p) => p.id))
    for (const { id } of PLACES) {
      const words = CONTENT.places[id]
      expect(words.name.trim()).toBeTruthy()
      expect(words.in.trim()).toBeTruthy()
      expect(words.text.trim()).toBeTruthy()
      expect([...words.text].length).toBeLessThanOrEqual(40)
    }
  })

  it('each has its own floor', () => {
    expect(new Set(PLACES.map((p) => p.floor)).size).toBe(PLACES.length)
  })

  it('each has its own mini-bosses, Choir, objects and food', () => {
    const minis = PLACES.flatMap((p) => p.bosses.schedule.slice(0, -1).map((b) => b.kind))
    expect(new Set(minis).size).toBe(minis.length)
    expect(new Set(PLACES.map((p) => JSON.stringify(p.choir))).size).toBe(PLACES.length)
    expect(new Set(PLACES.map((p) => JSON.stringify(p.waves))).size).toBe(PLACES.length)
    const kinds = PLACES.flatMap((p) => p.objects.kinds.map((k) => k.id))
    expect(new Set(kinds).size).toBe(kinds.length)
    const foods = PLACES.flatMap((p) => p.objects.foods)
    expect(new Set(foods).size).toBe(foods.length)
    // Every food look belongs to a place.
    expect([...foods].sort()).toEqual([...FOOD_LOOKS].sort())
  })

  it('finds a place by id, the street for one it does not know', () => {
    expect(placeById('hall')).toBe(HALL)
    expect(placeById('base')).toBe(BASE)
    expect(placeById('beach')).toBe(BEACH)
    expect(placeById('street')).toBe(STREET)
    expect(placeById('the-moon')).toBe(STREET)
  })
})

describe.each(PLACES.map((p) => [p.id, p] as const))('%s: its table is valid', (_, place) => {
  it('rows start at 0 and come in order, with sane rates and a rising health', () => {
    const table = place.waves
    expect(table.length).toBeGreaterThan(0)
    expect(table[0].from).toBe(0)
    for (let w = 0; w < table.length; w++) {
      const row = table[w]
      if (w > 0) {
        expect(row.from).toBeGreaterThan(table[w - 1].from)
        expect(row.health).toBeGreaterThanOrEqual(table[w - 1].health)
      }
      expect(row.from).toBeLessThan(CHOIR_AT)
      expect(row.health).toBeGreaterThanOrEqual(1)
      expect(row.rates.length).toBeLessThanOrEqual(KINDS.length)
      expect(row.rates.some((r) => r > 0)).toBe(true)
      row.rates.forEach((rate, k) => {
        expect(Number.isFinite(rate)).toBe(true)
        expect(rate).toBeGreaterThanOrEqual(0)
        // Bosses come by the schedule, never from the table.
        if (KINDS[k].boss) expect(rate).toBe(0)
      })
    }
  })

  it('lands the first levels 20–25 s apart, and brings more XP a second every row', () => {
    let at = 0
    for (let level = 1; level < XP_TUNING.earlyLevels + 1; level++) {
      const seconds = secondsToGather(place, xpToNext(level), at)
      expect(seconds).toBeGreaterThanOrEqual(20)
      expect(seconds).toBeLessThanOrEqual(25)
      at += seconds
    }
    const xp = xpPerSecond(place)
    for (let w = 1; w < xp.length; w++) expect(xp[w]).toBeGreaterThan(xp[w - 1])
  })

  it('has its own two mini-bosses in order, then The Choir at 7:00, each named', () => {
    const schedule = place.bosses.schedule
    expect(KINDS.find((k) => k.id === schedule[schedule.length - 1].kind)?.final).toBe(true)
    expect(schedule[schedule.length - 1].at).toBe(CHOIR_AT)
    expect(schedule).toHaveLength(3)
    for (let i = 0; i < schedule.length; i++) {
      const kind = KINDS.find((k) => k.id === schedule[i].kind)
      expect(kind?.boss).toBe(true)
      if (i > 0) expect(schedule[i].at).toBeGreaterThan(schedule[i - 1].at)
      // The first warning goes out after the run starts.
      expect(schedule[i].at).toBeGreaterThan(place.bosses.warning)
      expect(CONTENT.bosses.find((b) => b.id === schedule[i].kind)?.name.trim()).toBeTruthy()
    }
  })

  it('its Choir spits kinds of its crowd and its rings fit the letter pool, with gaps Hagy can pass', () => {
    const choir = place.choir
    expect(choir.spitKinds.length).toBeGreaterThan(0)
    for (const id of choir.spitKinds) expect(KINDS.find((k) => k.id === id)?.boss).toBe(false)
    expect(choir.spitGroup).toBeGreaterThan(0)
    expect(choir.letterSpeed).toBeGreaterThan(0)
    expect(choir.ringEvery).toBeGreaterThan(0)
    // Every ring alive at once fits the pool.
    expect(Math.ceil(choir.letterLife / choir.ringEvery) * choir.ringLetters).toBeLessThanOrEqual(CHOIR_LETTER_POOL)
    // A ring spells the chant whole, over and over.
    expect(choir.ringLetters % CHOIR_CHANT.length).toBe(0)
    // Two letters' centres are more than 1.6 m apart (two letter radii and Hagy's body) by 4 m out.
    expect(2 * Math.PI * 4 / choir.ringLetters).toBeGreaterThan(1.6)
  })

  it('its objects are drawn, fit the size limits and the pool, and leave food with names', () => {
    const objects = place.objects
    expect(objects.kinds.length).toBeGreaterThan(0)
    expect(new Set(objects.kinds.map((k) => k.id)).size).toBe(objects.kinds.length)
    expect(objects.count).toBeLessThanOrEqual(OBJECT_POOL_SIZE)
    for (const kind of objects.kinds) {
      const box = OBJECT_BOXES[kind.id]
      expect(box.halfWidth).toBeGreaterThanOrEqual(kind.radius)
      expect(2 * box.halfWidth).toBeLessThanOrEqual(OBJECT_MAX_WIDTH)
      expect(box.top).toBeLessThanOrEqual(OBJECT_MAX_HEIGHT)
    }
    expect(objects.foods.length).toBeGreaterThan(0)
    for (const look of objects.foods) {
      expect(FOOD_LOOKS).toContain(look)
      expect(CONTENT.foods[look].trim()).toBeTruthy()
    }
  })
})

describe('the wedding hall', () => {
  it('has its own crowd, bosses, Choir and objects, not the street’s', () => {
    expect(HALL.waves).not.toEqual(STREET.waves)
    expect(HALL.bosses.schedule.slice(0, 2).map((b) => b.kind)).toEqual(['uncle', 'dj'])
    expect(HALL.choir).not.toEqual(STREET.choir)
    expect(HALL.objects.kinds.map((k) => k.id)).toEqual(['round-table', 'speaker', 'balloons'])
    expect(HALL.objects.foods).toEqual(HALL_FOODS)
    expect(STREET.objects.foods).toEqual(STREET_FOODS)
    // No fans' bus in a hall.
    const bus = ENEMY_KINDS.findIndex((k) => k.id === 'bus')
    for (const row of HALL.waves) expect(row.rates[bus] ?? 0).toBe(0)
  })
})

describe('the army base', () => {
  it('has its own crowd, bosses, Choir and objects', () => {
    expect(BASE.floor).toBe('base')
    expect(BASE.bosses.schedule.slice(0, 2).map((b) => b.kind)).toEqual(['sergeant', 'commander'])
    expect(BASE.objects.kinds.map((k) => k.id)).toEqual(['sandbags', 'crate', 'jerrycans'])
    expect(BASE.objects.foods).toEqual(BASE_FOODS)
    // The drill: full rings, faster and further apart than the street's.
    expect(BASE.choir.ringLetters).toBe(STREET.choir.ringLetters)
    expect(BASE.choir.letterSpeed).toBeGreaterThan(STREET.choir.letterSpeed)
    expect(BASE.choir.ringEvery).toBeGreaterThan(STREET.choir.ringEvery)
    // Megaphone officers from the first minute, the army bus a minute before the street's.
    const megaphone = ENEMY_KINDS.findIndex((k) => k.id === 'megaphone')
    const bus = ENEMY_KINDS.findIndex((k) => k.id === 'bus')
    expect(BASE.waves[0].rates[megaphone]).toBeGreaterThan(0)
    const firstBus = (place: Place) => place.waves.find((row) => (row.rates[bus] ?? 0) > 0)?.from ?? Infinity
    expect(firstBus(BASE)).toBeLessThan(firstBus(STREET))
  })
})

describe('the beach', () => {
  it('has its own crowd, bosses, Choir and objects', () => {
    expect(BEACH.floor).toBe('beach')
    expect(BEACH.bosses.schedule.slice(0, 2).map((b) => b.kind)).toEqual(['lifeguard', 'matkot'])
    expect(BEACH.objects.kinds.map((k) => k.id)).toEqual(['umbrella', 'cooler', 'deckchair'])
    expect(BEACH.objects.foods).toEqual(BEACH_FOODS)
    // The waves: thin, slow rings, one after another.
    expect(BEACH.choir.ringLetters).toBeLessThan(HALL.choir.ringLetters)
    expect(BEACH.choir.letterSpeed).toBeLessThan(STREET.choir.letterSpeed)
    expect(BEACH.choir.ringEvery).toBeLessThan(HALL.choir.ringEvery)
    // Bike riders from the start, no bus.
    const scooter = ENEMY_KINDS.findIndex((k) => k.id === 'scooter')
    const bus = ENEMY_KINDS.findIndex((k) => k.id === 'bus')
    expect(BEACH.waves[0].rates[scooter]).toBeGreaterThan(0)
    for (const row of BEACH.waves) expect(row.rates[bus] ?? 0).toBe(0)
  })

  it('is the toughest crowd, row by row', () => {
    for (let w = 0; w < STREET.waves.length; w++) {
      expect(HALL.waves[w].health).toBeGreaterThan(STREET.waves[w].health)
      expect(BASE.waves[w].health).toBeGreaterThan(HALL.waves[w].health)
      expect(BEACH.waves[w].health).toBeGreaterThan(BASE.waves[w].health)
    }
  })
})

describe('placeConfig', () => {
  it('the street’s is the base config', () => {
    expect(placeConfig('street')).toEqual(RUN_CONFIG)
    expect(RUN_CONFIG.place).toBe('street')
    expect(STREET.bosses).toBe(BOSS_TUNING)
    expect(STREET.choir).toBe(CHOIR_TUNING)
    expect(STREET.objects).toBe(OBJECT_TUNING)
  })

  it('puts in the place’s crowd table, bosses, Choir and objects and keeps everything else', () => {
    const config = placeConfig(HALL)
    expect(config.place).toBe('hall')
    expect(config.crowd.waves).toBe(HALL.waves)
    expect(config.bosses).toBe(HALL.bosses)
    expect(config.choir).toBe(HALL.choir)
    expect(config.objects).toBe(HALL.objects)
    expect({ ...config.crowd, waves: null }).toEqual({ ...RUN_CONFIG.crowd, waves: null })
    for (const key of ['hagy', 'weapons', 'startWeapons', 'xp', 'offers', 'passives', 'rage', 'pickups', 'loot', 'revive'] as const) {
      expect(config[key]).toBe(RUN_CONFIG[key])
    }
  })

  it('keeps what the shop’s upgrades changed, whichever is applied first', () => {
    const levels = { ...NO_UPGRADES, health: 2, speed: 1, revive: 1, reroll: 1 }
    const upgraded = applyUpgrades(RUN_CONFIG, levels)
    const a = placeConfig('hall', upgraded)
    const b = applyUpgrades(placeConfig('hall'), levels)
    for (const config of [a, b]) {
      expect(config.place).toBe('hall')
      expect(config.crowd.waves).toBe(HALL.waves)
      expect(config.hagy).toEqual(upgraded.hagy)
      expect(config.revive).toEqual(upgraded.revive)
      expect(config.offers).toEqual(upgraded.offers)
      expect(config.xp).toEqual(upgraded.xp)
    }
  })
})

/** Steps until run time `until` in 50 ms frames. */
function playTo(run: Run, until: Ms): void {
  while (run.elapsed < until) step(run, 50, [], FULL_LIMITS)
}

describe.each([HALL, BASE, BEACH].map((p) => [p.id, p] as const))('a run in %s', (_, place) => {
  it('spawns only its own crowd and puts up its own objects', () => {
    const run = createRun(7, { ...placeConfig(place), hagy: { ...HAGY_TUNING, maxHealth: 1e9 }, startWeapons: [] })
    playTo(run, 20_000)
    const row = place.waves[0]
    let live = 0
    for (let i = 0; i < run.enemies.capacity; i++) {
      if (run.enemies.alive[i] === 0) continue
      live++
      expect(row.rates[run.enemies.kind[i]] ?? 0).toBeGreaterThan(0)
    }
    expect(live).toBeGreaterThan(0)
    let standing = 0
    for (let i = 0; i < run.objects.capacity; i++) {
      if (run.objects.alive[i] === 0) continue
      standing++
      expect(place.objects.kinds[run.objects.kind[i]]).toBeDefined()
    }
    expect(standing).toBeGreaterThan(0)
  })

  it('its objects leave only its own food', () => {
    for (const p of [place, STREET]) {
      const run = createRun(11, placeConfig(p))
      const seen = new Set<string>()
      for (let k = 0; k < 200; k++) {
        if (leaveDrop(run, 0, 0) !== 'food') continue
        for (let i = 0; i < run.loot.capacity; i++) {
          if (run.loot.alive[i] === 1 && run.loot.kind[i] === LOOT_FOOD) seen.add(FOOD_LOOKS[run.loot.look[i]])
        }
      }
      expect([...seen].sort()).toEqual([...p.objects.foods].sort())
    }
    expect(STREET.objects.foods).toEqual(STREET_FOODS)
  })

  it('brings its own mini-boss, named in the HUD', () => {
    const first = place.bosses.schedule[0].kind
    const config: RunConfig = {
      ...placeConfig(place),
      hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
      crowd: { ...CROWD_TUNING, waves: [] },
      bosses: { ...place.bosses, schedule: [{ kind: first, at: 4000 }] },
      startWeapons: [],
    }
    const run = createRun(3, config)
    playTo(run, 4100)
    expect(shownBoss(run)).toBe(first)
    expect(first).not.toBe(STREET.bosses.schedule[0].kind)
  })

  it('its Choir chants its own rings and spits its own groups', () => {
    const config: RunConfig = {
      ...placeConfig(place),
      hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
      crowd: { ...CROWD_TUNING, waves: [] },
      bosses: { ...place.bosses, schedule: [{ kind: 'choir', at: 1000, ahead: 6 }] },
      startWeapons: [],
    }
    const run = createRun(5, config)
    playTo(run, 1000 + place.choir.gather + 100)
    expect(liveLetters(run.choir.letters)).toBe(place.choir.ringLetters)
    playTo(run, 1000 + place.choir.gather + place.choir.spitEvery * 1.5)
    expect(run.choir.spits).toBeGreaterThan(0)
    const first = ENEMY_KINDS.findIndex((k) => k.id === place.choir.spitKinds[0])
    let spat = 0
    for (let i = 0; i < run.enemies.capacity; i++) if (run.enemies.alive[i] === 1 && run.enemies.kind[i] === first) spat++
    expect(spat).toBeGreaterThan(0)
  })
})
