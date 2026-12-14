import { describe, expect, it } from 'vitest'
import { CONTENT, type PlaceText } from '../src/content.ts'
import { bossTime } from '../src/game/bosses.ts'
import { createKillsEvent, damageEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { LOOT_CHEST, liveLoot } from '../src/game/loot.ts'
import { FILLER_IDS, offerKey, openChoice } from '../src/game/offers.ts'
import { PASSIVE_IDS, givePassive } from '../src/game/passives.ts'
import { PLACES, PLACE_IDS, extraConfig, placeConfig } from '../src/game/places.ts'
import { FULL_LIMITS, createRun, runResult, step, type Run, type RunConfig } from '../src/game/run.ts'
import {
  EXTRA_BOSS_REPEAT,
  EXTRA_HEALTH_STEP,
  EXTRA_RATE_GROWTH,
  EXTRA_RATE_MAX,
  EXTRA_WAVE_EVERY,
  OFFER_COUNT,
  PASSIVE_LEVELS,
  STREET_WAVES,
  WEAPON_LEVELS,
} from '../src/game/tuning.ts'
import type { GameEvent, Ms, PlaceId, RunResult } from '../src/game/types.ts'
import { EXTRA_GROWTH, createGrownWave, grownRow, waveAt } from '../src/game/waves.ts'
import { MERGES, WEAPON_IDS, giveWeapon } from '../src/game/weapons.ts'
import { recordRun, settleRun } from '../src/progress/economy.ts'
import { bestExtra, withExtraTime } from '../src/progress/records.ts'
import { emptySave, SAVE_KEY } from '../src/progress/save.ts'
import { extraOpen } from '../src/progress/unlocks.ts'
import type { KeyValueStorage } from '../src/storage.ts'
import { extraLabel, placesView } from '../src/ui/places.ts'
import { resultView } from '../src/ui/screens.ts'

/** The street's extra time with a Hagy who can't fall and holds nothing: only the clock, crowd and bosses happen. */
function quietExtra(place: PlaceId = 'street'): RunConfig {
  const config = extraConfig(place)
  return { ...config, hagy: { ...HAGY_TUNING, maxHealth: 1e9 }, startWeapons: [] }
}

/** Jumps `run` to `at` (its row and the bosses before arrival `next` already come) and steps on until `until`. */
function playFrom(run: Run, at: Ms, next: number, until: Ms, dt: Ms = 50): GameEvent[] {
  run.elapsed = at
  run.boss.next = next
  run.wave = waveAt(run.config.crowd.waves, at, run.config.crowd.growth)
  const events: GameEvent[] = []
  while (run.elapsed < until && run.result === null) {
    events.push(...step(run, dt, [], FULL_LIMITS))
    if (run.choice !== null) step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
  }
  return events
}

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const EXTRA_LOSS: RunResult = {
  won: false,
  place: 'hall',
  extra: true,
  elapsed: 600_000,
  level: 30,
  kills: 3000,
  hitsTaken: 40,
  evolutions: 3,
  bossesBeaten: 3,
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
  weapons: ['card'],
}

describe('the table keeps rising past its last row', () => {
  const last = STREET_WAVES.length - 1

  it('without growth the last row holds; with it a new row every minute from 7:00', () => {
    expect(waveAt(STREET_WAVES, 900_000)).toBe(last)
    expect(waveAt(STREET_WAVES, 419_999, EXTRA_GROWTH)).toBe(last)
    expect(waveAt(STREET_WAVES, 420_000, EXTRA_GROWTH)).toBe(last + 1)
    expect(waveAt(STREET_WAVES, 600_000, EXTRA_GROWTH)).toBe(last + 4)
    expect(waveAt(STREET_WAVES, 100_000, EXTRA_GROWTH)).toBe(waveAt(STREET_WAVES, 100_000))
    expect(waveAt([], 600_000, EXTRA_GROWTH)).toBe(-1)
  })

  it('each grown row has more of everyone (up to the cap) and more health', () => {
    const row = STREET_WAVES[last]
    const into = createGrownWave(row.rates.length)
    const first = grownRow(STREET_WAVES, last + 1, EXTRA_GROWTH, into)
    expect(first).toBe(into)
    expect(first.from).toBe(row.from + EXTRA_WAVE_EVERY)
    expect(first.health).toBeCloseTo(row.health + EXTRA_HEALTH_STEP, 10)
    expect(first.rates[0]).toBeCloseTo(row.rates[0] * EXTRA_RATE_GROWTH, 10)
    const far = grownRow(STREET_WAVES, last + 200, EXTRA_GROWTH, into)
    expect(far.rates[0]).toBeCloseTo(row.rates[0] * EXTRA_RATE_MAX, 10)
    expect(far.health).toBeCloseTo(row.health + 200 * EXTRA_HEALTH_STEP, 10)
    // Inside the table: the row itself.
    expect(grownRow(STREET_WAVES, 2, EXTRA_GROWTH, into)).toBe(STREET_WAVES[2])
  })
})

describe('the mini-bosses keep coming', () => {
  it('a repeating schedule comes round every EXTRA_BOSS_REPEAT; a plain one ends', () => {
    const tuning = extraConfig('street').bosses
    expect(tuning.schedule.map((b) => b.kind)).toEqual(['mini-boss', 'mini-boss-2'])
    const times = [0, 1, 2, 3, 4].map((n) => bossTime(tuning, n))
    expect(times).toEqual([150_000, 300_000, 150_000 + EXTRA_BOSS_REPEAT, 300_000 + EXTRA_BOSS_REPEAT, 150_000 + 2 * EXTRA_BOSS_REPEAT])
    for (let n = 1; n < times.length; n++) expect(times[n]).toBeGreaterThan(times[n - 1])
    const plain = placeConfig('street').bosses
    expect(bossTime(plain, 2)).toBe(420_000)
    expect(bossTime(plain, 3)).toBe(Infinity)
    expect(bossTime({ schedule: [], warning: 0, repeat: 1000 }, 0)).toBe(Infinity)
  })
})

describe('extraConfig', () => {
  it.each(PLACES.map((p) => [p.id] as const))('%s: no Choir, a rising table, its own mini-bosses repeating', (id) => {
    const config = extraConfig(id)
    const plain = placeConfig(id)
    expect(config.extra).toBe(true)
    expect(config.place).toBe(id)
    expect(config.crowd.growth).toBe(EXTRA_GROWTH)
    expect(config.crowd.waves).toBe(plain.crowd.waves)
    const final = plain.bosses.schedule.at(-1)!.kind
    expect(config.bosses.schedule.some((b) => b.kind === final)).toBe(false)
    expect(config.bosses.schedule).toEqual(plain.bosses.schedule.filter((b) => b.kind !== final))
    expect(config.bosses.repeat).toBe(EXTRA_BOSS_REPEAT)
    // The repeat comes after the place's last mini-boss.
    expect(config.bosses.schedule[0].at + EXTRA_BOSS_REPEAT).toBeGreaterThan(config.bosses.schedule.at(-1)!.at)
    expect(config.choir).toBe(plain.choir)
    expect(config.objects).toBe(plain.objects)
  })

  it('placeConfig over an extra-time base is a plain run again', () => {
    const back = placeConfig('hall', extraConfig('street'))
    expect(back.extra).toBe(false)
    expect(back.crowd.growth).toBeNull()
  })
})

describe('an extra-time run', () => {
  it('goes past 7:00 with no Choir, the crowd still coming and a wave every minute', () => {
    const run = createRun(3, quietExtra())
    const events = playFrom(run, 418_000, 2, 481_000)
    expect(run.result).toBeNull()
    expect(run.choir.since).toBe(-1)
    expect(events.some((e) => e.type === 'bossWarning' && e.boss === 'choir')).toBe(false)
    const waves = events.filter((e) => e.type === 'wave')
    expect(waves.map((e) => (e.type === 'wave' ? e.wave : -1))).toEqual([7, 8])
    expect(run.enemies.freeCount).toBeLessThan(run.enemies.capacity) // the crowd still spawns
  })

  it('the first mini-boss comes again at 7:30, warned, and leaves its chest', () => {
    const run = createRun(5, quietExtra())
    const events = playFrom(run, 446_000, 2, 450_100)
    expect(events.find((e) => e.type === 'bossWarning')).toMatchObject({ boss: 'mini-boss' })
    expect(run.boss.next).toBe(3)
    const slot = run.boss.slot
    expect(slot).toBeGreaterThanOrEqual(0)
    // Down far from Hagy, so the chest stays on the ground.
    run.enemies.x[slot] = run.hagy.x + 40
    run.enemies.y[slot] = run.hagy.y
    damageEnemy(run.enemies, slot, 1e9, createKillsEvent())
    const after = playFrom(run, run.elapsed, 3, run.elapsed + 100)
    expect(after.find((e) => e.type === 'bossDown')).toMatchObject({ boss: 'mini-boss' })
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(1)
  })

  it('its result is an extra-time loss in its place', () => {
    const run = createRun(1, quietExtra('beach'))
    run.elapsed = 512_000
    expect(runResult(run, false)).toMatchObject({ won: false, extra: true, place: 'beach', elapsed: 512_000 })
    expect(runResult(createRun(1, placeConfig('hall')), false)).toMatchObject({ extra: false, place: 'hall' })
  })

  it('a level-up with everything full shows 3 different fillers', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = createRun(seed, quietExtra())
      // Every weapon but each merge's second half (as if merged away), so no merge is ready.
      const merged = new Set(Object.values(MERGES).map((m) => m.second))
      for (const id of WEAPON_IDS) if (!merged.has(id)) giveWeapon(run.weapons, id)
      for (const w of run.weapons) {
        w.level = WEAPON_LEVELS
        w.evolved = true
      }
      for (const id of PASSIVE_IDS) givePassive(run.passives, id).level = PASSIVE_LEVELS
      run.xp = 1e6
      expect(openChoice(run)).toBe(true)
      const offers = run.choice!.offers
      expect(offers).toHaveLength(OFFER_COUNT)
      expect(offers.every((o) => o.kind === 'filler' && FILLER_IDS.includes(o.id))).toBe(true)
      expect(new Set(offers.map(offerKey)).size).toBe(OFFER_COUNT)
    }
  })
})

describe('extra time in the save', () => {
  it('opens for a place once that place is won', () => {
    expect(extraOpen(emptySave(), 'street')).toBe(false)
    expect(extraOpen({ placesWon: ['street'] }, 'street')).toBe(true)
    expect(extraOpen({ placesWon: ['street'] }, 'hall')).toBe(false)
    expect(extraOpen({ placesWon: ['street', 'hall'] }, 'hall')).toBe(true)
    expect(extraOpen({ placesWon: ['moon'] }, 'street')).toBe(false)
  })

  it('keeps the longest time per place and says when one is a record', () => {
    const save = emptySave()
    expect(bestExtra(save, 'street')).toBe(0)
    const first = withExtraTime(save, 'street', 500_000)
    expect(first.record).toEqual({ best: 500_000, record: true })
    const shorter = withExtraTime(first.save, 'street', 450_000)
    expect(shorter.record).toEqual({ best: 500_000, record: false })
    expect(shorter.save).toBe(first.save)
    const hall = withExtraTime(first.save, 'hall', 430_000)
    expect(hall.save.bestExtra).toEqual({ street: 500_000, hall: 430_000 })
    expect(withExtraTime(save, 'street', 0).record.record).toBe(false)
    expect(bestExtra({ bestExtra: { street: Number.NaN } }, 'street')).toBe(0)
  })

  it('a settled extra-time run records its best, wins nothing, and pays like a loss', () => {
    const storage = memoryStorage()
    const first = settleRun(storage, EXTRA_LOSS, 'hall')
    expect(first.record).toEqual({ best: 600_000, record: true })
    expect(first.save.bestExtra).toEqual({ hall: 600_000 })
    expect(first.save.placesWon).toEqual([])
    expect(first.save.stats.wins).toBe(0)
    expect(storage.data.has(SAVE_KEY)).toBe(true)
    const again = settleRun(storage, { ...EXTRA_LOSS, elapsed: 540_000 }, 'hall')
    expect(again.record).toEqual({ best: 600_000, record: false })
    expect(again.save.bestExtra).toEqual({ hall: 600_000 })
    // A plain run has no record and never touches the bests.
    const plain = settleRun(storage, { ...EXTRA_LOSS, extra: false, elapsed: 700_000 }, 'hall')
    expect(plain.record).toBeNull()
    expect(plain.save.bestExtra).toEqual({ hall: 600_000 })
    expect(recordRun(emptySave(), EXTRA_LOSS).bestExtra).toEqual({})
  })
})

describe('the places screen', () => {
  it('a won place has its extra time, with its best', () => {
    const view = placesView({ placesWon: ['street'], bestExtra: { street: 512_000 } })
    expect(view.rows.map((r) => [r.id, r.extra, r.best])).toEqual([
      ['street', true, 512_000],
      ['hall', false, 0],
      ['base', false, 0],
      ['beach', false, 0],
    ])
    expect(placesView({ placesWon: ['street'] }).rows[0]).toMatchObject({ extra: true, best: 0 })
  })

  it('the button says extra time, and the best once there is one', () => {
    expect(extraLabel(0)).toBe('תוספת זמן')
    expect(extraLabel(512_000)).toBe('תוספת זמן · שיא 8:32')
  })
})

describe('the result screen', () => {
  const WORDS = CONTENT.places as Readonly<Record<PlaceId, PlaceText>>

  it.each(PLACE_IDS.map((id) => [id] as const))('%s: its own words for a loss and a win, short enough', (id) => {
    const loss = resultView({ ...EXTRA_LOSS, extra: false, place: id })
    expect(loss).toMatchObject({ won: false, record: false, title: WORDS[id].beats })
    const win = resultView({ ...EXTRA_LOSS, extra: false, won: true, place: id })
    expect(win.tagline).toContain(WORDS[id].in)
    for (const view of [loss, win]) {
      expect(view.title.length).toBeLessThanOrEqual(12)
      expect(view.tagline.length).toBeLessThanOrEqual(40)
    }
  })

  it('extra time: a new record is marked, otherwise the place best is shown', () => {
    const record = resultView(EXTRA_LOSS, { best: 600_000, record: true })
    expect(record).toMatchObject({ won: false, record: true, title: 'שיא חדש!' })
    expect(record.tagline).toContain(WORDS.hall.in)
    const not = resultView(EXTRA_LOSS, { best: 720_000, record: false })
    expect(not).toMatchObject({ won: false, record: false, title: WORDS.hall.beats })
    expect(not.tagline).toContain('12:00')
    expect(resultView(EXTRA_LOSS).tagline).toBe('תוספת זמן.')
    for (const view of [record, not]) {
      expect(view.title.length).toBeLessThanOrEqual(12)
      expect(view.tagline.length).toBeLessThanOrEqual(40)
    }
  })
})
