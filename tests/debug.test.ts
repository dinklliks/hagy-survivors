import { describe, expect, it } from 'vitest'
import { createFpsMeter, debugFlags, debugText, fillCrowd } from '../src/debug.ts'
import { createEnemyPool, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { STRESS_CLEAR_RADIUS } from '../src/game/tuning.ts'

describe('debugFlags', () => {
  it('reads both flags, with or without a value', () => {
    expect(debugFlags('?debug')).toEqual({ debug: true, stress: false })
    expect(debugFlags('?stress=1')).toEqual({ debug: false, stress: true })
    expect(debugFlags('?debug&stress')).toEqual({ debug: true, stress: true })
  })

  it('is off for an empty or unrelated query', () => {
    expect(debugFlags('')).toEqual({ debug: false, stress: false })
    expect(debugFlags('?utm_source=x')).toEqual({ debug: false, stress: false })
  })
})

describe('createFpsMeter', () => {
  it('reports the average once a window closes', () => {
    const meter = createFpsMeter(500)
    const readings: number[] = []
    for (let t = 0; t <= 1000; t += 20) {
      const fps = meter.frame(t)
      if (fps !== null) readings.push(fps)
    }
    expect(readings.length).toBe(2)
    for (const fps of readings) expect(fps).toBeCloseTo(50, 5)
  })

  it('stays quiet inside a window', () => {
    const meter = createFpsMeter(500)
    expect(meter.frame(0)).toBeNull()
    expect(meter.frame(16)).toBeNull()
    expect(meter.frame(400)).toBeNull()
  })

  it('starts over after a long gap (a pause) instead of reading it as a slow frame', () => {
    const meter = createFpsMeter(500)
    for (let t = 0; t < 300; t += 10) meter.frame(t)
    expect(meter.frame(5000)).toBeNull()
    let fps: number | null = null
    for (let t = 5010; fps === null; t += 10) fps = meter.frame(t)
    expect(fps).toBeCloseTo(100, 5)
  })
})

describe('debugText', () => {
  it('rounds the fps and shows the crowd against the cap and the objects standing', () => {
    expect(debugText(59.6, 287, 300, 'full', 2)).toBe('60 fps · 287/300 · full · obj 2')
  })
})

describe('fillCrowd', () => {
  it('fills to the cap and no further', () => {
    const pool = createEnemyPool(320)
    expect(fillCrowd(pool, 300, 0, 0, 1)).toBe(300)
    expect(liveCount(pool)).toBe(300)
    expect(fillCrowd(pool, 300, 0, 0, 2)).toBe(0)
  })

  it('counts the shouters already there', () => {
    const pool = createEnemyPool(320)
    for (let i = 0; i < 40; i++) spawnEnemy(pool, 0, 20, 20)
    expect(fillCrowd(pool, 300, 0, 0, 1)).toBe(260)
    expect(liveCount(pool)).toBe(300)
  })

  it('stops when the pool is full', () => {
    const pool = createEnemyPool(50)
    expect(fillCrowd(pool, 300, 0, 0, 1)).toBe(50)
  })

  it('places them on the spawn rectangle around Hagy, clear of him', () => {
    const pool = createEnemyPool(320)
    fillCrowd(pool, 300, 3, -4, 7)
    for (let i = 0; i < pool.capacity; i++) {
      if (pool.alive[i] === 0) continue
      const dx = pool.x[i] - 3
      const dy = pool.y[i] + 4
      expect(Math.abs(dx)).toBeLessThanOrEqual(CROWD_TUNING.spawnWidth / 2)
      expect(Math.abs(dy)).toBeLessThanOrEqual(CROWD_TUNING.spawnHeight / 2)
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(STRESS_CLEAR_RADIUS)
    }
  })

  it('mixes every kind the thickest row of the table spawns, and never a boss', () => {
    const pool = createEnemyPool(320)
    fillCrowd(pool, 300, 0, 0, 3)
    const counts = new Array<number>(CROWD_TUNING.kinds.length).fill(0)
    for (let i = 0; i < pool.capacity; i++) if (pool.alive[i] === 1) counts[pool.kind[i]]++
    const rates = CROWD_TUNING.waves[CROWD_TUNING.waves.length - 1].rates
    CROWD_TUNING.kinds.forEach((kind, k) => {
      if ((rates[k] ?? 0) > 0) expect(counts[k]).toBeGreaterThan(0)
      if (kind.boss) expect(counts[k]).toBe(0)
    })
  })

  it('is the same for the same seed', () => {
    const a = createEnemyPool(320)
    const b = createEnemyPool(320)
    fillCrowd(a, 300, 0, 0, 42)
    fillCrowd(b, 300, 0, 0, 42)
    expect(Array.from(a.x)).toEqual(Array.from(b.x))
    expect(Array.from(a.kind)).toEqual(Array.from(b.kind))
  })
})
