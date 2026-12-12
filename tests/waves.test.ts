import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, STREET_WAVES } from '../src/game/tuning.ts'
import type { GameEvent, Ms, Wave } from '../src/game/types.ts'
import { NO_WAVE, arrivingKind, waveAt, waveRow } from '../src/game/waves.ts'

/** Nobody hurts him and no boss comes; no weapons, so the crowd stays as it spawned. */
function config(waves: readonly Wave[]): RunConfig {
  return {
    ...RUN_CONFIG,
    hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
    crowd: { ...CROWD_TUNING, waves },
    bosses: NO_BOSSES,
    startWeapons: [],
  }
}

/** The street's rows with nobody spawning, for long runs that only watch the table move on. */
const EMPTY_STREET: readonly Wave[] = STREET_WAVES.map((w) => ({ ...w, rates: [] }))

/** Steps until run time `until`, in `dt` frames, gathering the `wave` events. */
function playTo(run: Run, until: Ms, dt: Ms = 50): Extract<GameEvent, { type: 'wave' }>[] {
  const out: Extract<GameEvent, { type: 'wave' }>[] = []
  while (run.elapsed < until) {
    for (const e of step(run, dt, [], FULL_LIMITS)) if (e.type === 'wave') out.push({ ...e })
  }
  return out
}

describe('the street’s table', () => {
  it('starts at 0 and goes forward a row at a time, a minute apart, up to the Choir at 7:00', () => {
    expect(STREET_WAVES[0].from).toBe(0)
    for (let w = 1; w < STREET_WAVES.length; w++) {
      expect(STREET_WAVES[w].from).toBe(STREET_WAVES[w - 1].from + 60_000)
    }
    expect(STREET_WAVES[STREET_WAVES.length - 1].from).toBeLessThan(420_000)
  })

  it('kids first, then scooter riders, then megaphone people, then the fans\u2019 bus', () => {
    expect(arrivingKind(STREET_WAVES, 0, ENEMY_KINDS)).toBe('kid')
    expect(arrivingKind(STREET_WAVES, 1, ENEMY_KINDS)).toBe('scooter')
    expect(arrivingKind(STREET_WAVES, 2, ENEMY_KINDS)).toBe('megaphone')
    expect(arrivingKind(STREET_WAVES, 3, ENEMY_KINDS)).toBe('bus')
    for (let w = 4; w < STREET_WAVES.length; w++) expect(arrivingKind(STREET_WAVES, w, ENEMY_KINDS)).toBeNull()
  })

  it('never spawns a fan: fans only come out of a bus', () => {
    const fan = ENEMY_KINDS.findIndex((k) => k.id === 'fan')
    for (const w of STREET_WAVES) expect(w.rates[fan] ?? 0).toBe(0)
  })

  it('spawns more and tougher shouters as it goes, and never a boss', () => {
    const total = (w: Wave) => w.rates.reduce((a, b) => a + b, 0)
    for (let w = 1; w < STREET_WAVES.length; w++) {
      expect(STREET_WAVES[w].health).toBeGreaterThanOrEqual(STREET_WAVES[w - 1].health)
      expect(total(STREET_WAVES[w])).toBeGreaterThan(total(STREET_WAVES[w - 1]))
    }
    expect(STREET_WAVES[STREET_WAVES.length - 1].health).toBeGreaterThan(STREET_WAVES[0].health)
    for (const w of STREET_WAVES) {
      expect(w.health).toBeGreaterThan(0)
      ENEMY_KINDS.forEach((k, i) => {
        if (k.boss) expect(w.rates[i] ?? 0).toBe(0)
        else expect(w.rates[i] ?? 0).toBeGreaterThanOrEqual(0)
      })
    }
  })
})

describe('waveAt', () => {
  const table: Wave[] = [
    { from: 0, rates: [1], health: 1 },
    { from: 1000, rates: [2], health: 1 },
    { from: 3000, rates: [3], health: 1 },
  ]

  it('is the last row whose start has been reached', () => {
    expect(waveAt(table, 0)).toBe(0)
    expect(waveAt(table, 999)).toBe(0)
    expect(waveAt(table, 1000)).toBe(1)
    expect(waveAt(table, 2999)).toBe(1)
    expect(waveAt(table, 3000)).toBe(2)
    expect(waveAt(table, 1e9)).toBe(2)
  })

  it('a time before 0 is the first row; an empty table has none', () => {
    expect(waveAt(table, -50)).toBe(0)
    expect(waveAt([], 5000)).toBe(-1)
    expect(waveRow([], -1)).toBe(NO_WAVE)
    expect(waveRow(table, 1)).toBe(table[1])
  })
})

describe('the table in a run', () => {
  it('starts in the first row with no event, and sends one `wave` per row as the clock reaches it', () => {
    const run = createRun(1, config(EMPTY_STREET))
    expect(run.wave).toBe(0)
    const events = playTo(run, 365_000)
    expect(events.map((e) => e.wave)).toEqual([1, 2, 3, 4, 5, 6])
    expect(run.wave).toBe(6)
  })

  it('the event names a kind showing up for the first time', () => {
    const run = createRun(2, config(STREET_WAVES))
    const first = playTo(run, 61_000)
    expect(first).toEqual([{ type: 'wave', wave: 1, arrives: 'scooter' }])
  })

  it('the row changes on the step whose end reaches it', () => {
    const run = createRun(3, config(EMPTY_STREET))
    expect(playTo(run, 59_950)).toEqual([])
    const events = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'wave')
    expect(run.elapsed).toBe(60_000)
    expect(events).toHaveLength(1)
  })

  it('one step past two rows sends both, in order', () => {
    const table: Wave[] = [
      { from: 0, rates: [], health: 1 },
      { from: 10, rates: [], health: 1 },
      { from: 20, rates: [], health: 1 },
    ]
    const run = createRun(4, config(table))
    const events = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'wave')
    expect(events.map((e) => (e.type === 'wave' ? e.wave : -1))).toEqual([1, 2])
  })

  it('spawns from the row it is in, with that row’s health', () => {
    const table: Wave[] = [
      { from: 0, rates: [], health: 1 },
      { from: 1000, rates: [20], health: 2 },
    ]
    const run = createRun(5, config(table))
    // Every step that ends before 1000 is in the empty first row; the one ending on 1000 is
    // already in the second (a step spawns from the row its end falls in).
    playTo(run, 950)
    expect(run.wave).toBe(0)
    expect(run.enemies.freeCount).toBe(run.enemies.capacity) // nobody in the empty first row
    playTo(run, 2000)
    let live = 0
    for (let i = 0; i < run.enemies.capacity; i++) {
      if (run.enemies.alive[i] === 0) continue
      live++
      expect(run.enemies.health[i]).toBe(ENEMY_KINDS[0].health * 2)
    }
    expect(live).toBeGreaterThan(10)
  })

  it('an empty table spawns nobody and sends no wave', () => {
    const run = createRun(6, config([]))
    expect(run.wave).toBe(-1)
    expect(playTo(run, 5000)).toEqual([])
    expect(run.enemies.freeCount).toBe(run.enemies.capacity)
  })
})
