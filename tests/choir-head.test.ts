import { describe, expect, it } from 'vitest'
import { CHOIR_GATHER, CHOIR_LETTER_LIFE, ENEMY_POOL_SIZE } from '../src/game/tuning.ts'
import { chantOpen, choirGrowth, gatherFlight, letterAlpha } from '../src/render/choir-head.ts'

describe('chantOpen', () => {
  const PERIOD = 640
  const SHOUT = 450

  it('gapes wide for a moment after each ring', () => {
    expect(chantOpen(1234, 0, false, PERIOD, SHOUT)).toBe(1)
    expect(chantOpen(1234, SHOUT - 1, false, PERIOD, SHOUT)).toBe(1)
    expect(chantOpen(1234, SHOUT - 1, true, PERIOD, SHOUT)).toBe(1)
    expect(chantOpen(1234, SHOUT, false, PERIOD, SHOUT)).toBeLessThan(1)
  })

  it('otherwise opens and closes with the beat, never shut and never wide', () => {
    let low = 1
    let high = 0
    for (let t = 0; t < PERIOD * 2; t += 10) {
      const open = chantOpen(t, Infinity, false, PERIOD, SHOUT)
      low = Math.min(low, open)
      high = Math.max(high, open)
    }
    expect(low).toBeCloseTo(0.25, 2)
    expect(high).toBeCloseTo(0.75, 2)
    expect(chantOpen(0, Infinity, false, PERIOD, SHOUT)).toBeCloseTo(0.25, 9)
    expect(chantOpen(PERIOD / 2, Infinity, false, PERIOD, SHOUT)).toBeCloseTo(0.75, 9)
    expect(chantOpen(PERIOD, Infinity, false, PERIOD, SHOUT)).toBeCloseTo(0.25, 9)
  })

  it('calm: a steady half-open mouth', () => {
    for (let t = 0; t < PERIOD; t += 50) expect(chantOpen(t, Infinity, true, PERIOD, SHOUT)).toBe(0.5)
  })
})

describe('choirGrowth', () => {
  it('grows from small past full and back as it forms, then stays full', () => {
    expect(choirGrowth(0, CHOIR_GATHER, false)).toBeCloseTo(0.3, 9)
    let peak = 0
    let last = 0
    for (let t = 0; t < CHOIR_GATHER; t += 20) {
      const g = choirGrowth(t, CHOIR_GATHER, false)
      peak = Math.max(peak, g)
      last = g
    }
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThan(1.15)
    expect(last).toBeCloseTo(1, 1)
    expect(choirGrowth(CHOIR_GATHER, CHOIR_GATHER, false)).toBe(1)
    expect(choirGrowth(CHOIR_GATHER * 5, CHOIR_GATHER, false)).toBe(1)
  })

  it('full size before it came, and always when calm', () => {
    expect(choirGrowth(-1, CHOIR_GATHER, false)).toBe(1)
    for (let t = 0; t < CHOIR_GATHER; t += 100) expect(choirGrowth(t, CHOIR_GATHER, true)).toBe(1)
  })
})

describe('gatherFlight', () => {
  it('every gathered shouter is swallowed before the gather ends', () => {
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      expect(gatherFlight(0, CHOIR_GATHER, i)).toBe(0)
      expect(gatherFlight(CHOIR_GATHER * 0.96, CHOIR_GATHER, i)).toBe(1)
    }
  })

  it('moves on and only on, speeding up into the head', () => {
    for (const i of [0, 1, 7, 150]) {
      let last = 0
      let lastStep = 0
      for (let t = 0; t <= CHOIR_GATHER; t += 16) {
        const f = gatherFlight(t, CHOIR_GATHER, i)
        expect(f).toBeGreaterThanOrEqual(last)
        if (f > 0 && f < 1) {
          expect(f - last).toBeGreaterThanOrEqual(lastStep - 1e-9)
          lastStep = f - last
        }
        last = f
      }
    }
  })

  it('neighbours leave at different moments', () => {
    const t = CHOIR_GATHER * 0.2
    expect(gatherFlight(t, CHOIR_GATHER, 0)).not.toBe(gatherFlight(t, CHOIR_GATHER, 1))
    expect(gatherFlight(t, CHOIR_GATHER, 1)).not.toBe(gatherFlight(t, CHOIR_GATHER, 2))
  })
})

describe('letterAlpha', () => {
  it('fades in from its mouth, stays solid, fades out at its end', () => {
    expect(letterAlpha(CHOIR_LETTER_LIFE, CHOIR_LETTER_LIFE)).toBe(0)
    expect(letterAlpha(CHOIR_LETTER_LIFE - 60, CHOIR_LETTER_LIFE)).toBeCloseTo(0.5, 9)
    expect(letterAlpha(CHOIR_LETTER_LIFE / 2, CHOIR_LETTER_LIFE)).toBe(1)
    expect(letterAlpha(200, CHOIR_LETTER_LIFE)).toBeCloseTo(0.5, 9)
    expect(letterAlpha(0, CHOIR_LETTER_LIFE)).toBe(0)
  })
})
