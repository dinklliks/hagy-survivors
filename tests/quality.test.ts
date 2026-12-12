import { describe, expect, it } from 'vitest'
import {
  PARTICLE_LEVELS,
  QUALITY_TUNING,
  createQuality,
  effectsFor,
  lowerLevel,
  observeFrame,
  qualityLabel,
  type ParticleLevel,
  type Quality,
  type QualityTuning,
} from '../src/render/quality.ts'
import {
  ENEMY_CAP,
  ENEMY_CAP_STEPS,
  QUALITY_CAP_SLOW_FRAME,
  QUALITY_SLOW_FRAME,
  QUALITY_WARMUP,
  QUALITY_WINDOW,
} from '../src/game/tuning.ts'

const TUNING: QualityTuning = { window: 10, slowFrame: 22, capSlowFrame: 40, warmup: 5, caps: [300, 220, 150] }

/** `count` frames of `dt` each, into `q` (changed in place, and returned). */
function frames(q: Quality, count: number, dt: number, tuning: QualityTuning = TUNING): Quality {
  for (let i = 0; i < count; i++) observeFrame(q, dt, tuning)
  return q
}

/** Past the warm-up, at a fresh window. */
const warm = (level: ParticleLevel = 'high', capStep = 0) => frames(createQuality(level, capStep, TUNING), TUNING.warmup, 16)

/** A fresh page with the game's tuning, past the warm-up. */
const page = () => frames(createQuality(), QUALITY_WARMUP, 16, QUALITY_TUNING)

describe('the quality tuning', () => {
  it('comes from tuning.ts', () => {
    expect(QUALITY_TUNING).toEqual({
      window: QUALITY_WINDOW,
      slowFrame: QUALITY_SLOW_FRAME,
      capSlowFrame: QUALITY_CAP_SLOW_FRAME,
      warmup: QUALITY_WARMUP,
      caps: ENEMY_CAP_STEPS,
    })
  })

  it('the cap steps are 300, 220 and 150, the first the full cap', () => {
    expect(ENEMY_CAP_STEPS).toEqual([300, 220, 150])
    expect(ENEMY_CAP_STEPS[0]).toBe(ENEMY_CAP)
  })

  it('the cap has its own, lower bar: 25 frames a second', () => {
    expect(QUALITY_CAP_SLOW_FRAME).toBe(40)
    expect(QUALITY_CAP_SLOW_FRAME).toBeGreaterThan(QUALITY_SLOW_FRAME)
  })
})

describe('lowerLevel', () => {
  it('steps down one level and stays at the bottom', () => {
    expect(PARTICLE_LEVELS).toEqual(['high', 'medium', 'low', 'off'])
    expect(lowerLevel('high')).toBe('medium')
    expect(lowerLevel('medium')).toBe('low')
    expect(lowerLevel('low')).toBe('off')
    expect(lowerLevel('off')).toBe('off')
  })
})

describe('observeFrame: the particles', () => {
  it('starts at high with the full cap', () => {
    const q = createQuality()
    expect(q.level).toBe('high')
    expect(q.capStep).toBe(0)
    expect(q.limits).toEqual({ enemyCap: ENEMY_CAP })
  })

  it('keeps everything at 60 and at 120 frames a second', () => {
    for (const fps of [60, 120]) {
      const q = frames(warm(), 100, 1000 / fps)
      expect(q.level).toBe('high')
      expect(q.limits.enemyCap).toBe(300)
    }
  })

  it('drops one level after a slow window, and says so', () => {
    const q = frames(warm(), TUNING.window - 1, 30)
    expect(q.level).toBe('high')
    expect(observeFrame(q, 30, TUNING)).toBe(true)
    expect(q.level).toBe('medium')
    expect(observeFrame(q, 30, TUNING)).toBe(false)
  })

  it('judges the average, so one hitch in a fast window drops nothing', () => {
    const q = warm()
    observeFrame(q, 50, TUNING)
    frames(q, TUNING.window - 1, 1000 / 60)
    expect(q.level).toBe('high')
  })

  it('drops one level per slow window, down to off and no further', () => {
    expect(frames(warm(), 2 * TUNING.window, 30).level).toBe('low')
    expect(frames(warm(), 10 * TUNING.window, 30).level).toBe('off')
  })

  it('never climbs back once fast frames return', () => {
    const q = frames(warm(), TUNING.window, 30)
    expect(q.level).toBe('medium')
    expect(frames(q, 20 * TUNING.window, 1000 / 60).level).toBe('medium')
  })

  it('ignores the warm-up frames, however slow', () => {
    const q = frames(createQuality('high', 0, TUNING), TUNING.warmup, 50)
    expect(q.level).toBe('high')
    expect(q.frames).toBe(0)
    expect(frames(q, TUNING.window, 1000 / 60).level).toBe('high')
  })

  it('skips steps of 0 (a start, a resume, a pause), so they neither count nor drag the average down', () => {
    const q = warm()
    for (let i = 0; i < 100; i++) expect(observeFrame(q, 0, TUNING)).toBe(false)
    expect(q).toEqual(warm())
    // Half the window slow, then zero steps: the window still needs its other half before judging.
    frames(q, TUNING.window / 2, 40)
    frames(q, 50, 0)
    expect(q.frames).toBe(TUNING.window / 2)
    expect(frames(q, TUNING.window / 2, 40).level).toBe('medium')
  })

  it('treats a broken step as no frame', () => {
    const q = warm()
    observeFrame(q, NaN, TUNING)
    observeFrame(q, -5, TUNING)
    expect(q).toEqual(warm())
  })

  it('drops at about 45 frames a second with the game tuning, not at 50', () => {
    expect(frames(page(), QUALITY_WINDOW, 1000 / 50, QUALITY_TUNING).level).toBe('high')
    expect(frames(page(), QUALITY_WINDOW, 1000 / 40, QUALITY_TUNING).level).toBe('medium')
  })

  it('can start lower', () => {
    expect(createQuality('low').level).toBe('low')
    expect(frames(warm('low'), TUNING.window, 30).level).toBe('off')
  })
})

describe('observeFrame: the crowd’s cap', () => {
  it('a steady 30 frames a second loses the particles and keeps the full cap', () => {
    const q = frames(page(), 50 * QUALITY_WINDOW, 1000 / 30, QUALITY_TUNING)
    expect(q.level).toBe('off')
    expect(q.capStep).toBe(0)
    expect(q.limits.enemyCap).toBe(ENEMY_CAP)
  })

  it('a steady 20 frames a second ends at the lowest cap', () => {
    const q = frames(page(), 50 * QUALITY_WINDOW, 1000 / 20, QUALITY_TUNING)
    expect(q.level).toBe('off')
    expect(q.limits.enemyCap).toBe(ENEMY_CAP_STEPS[ENEMY_CAP_STEPS.length - 1])
    expect(q.limits.enemyCap).toBe(150)
  })

  it('cuts the particles first, however slow: the cap waits until they are off', () => {
    const q = warm()
    const caps: number[] = []
    const levels: ParticleLevel[] = []
    for (let w = 0; w < 6; w++) {
      frames(q, TUNING.window, 50)
      levels.push(q.level)
      caps.push(q.limits.enemyCap)
    }
    expect(levels).toEqual(['medium', 'low', 'off', 'off', 'off', 'off'])
    expect(caps).toEqual([300, 300, 300, 220, 150, 150])
  })

  it('with the particles off, a window between the two bars keeps the cap', () => {
    const q = frames(warm('off'), 10 * TUNING.window, 35)
    expect(q.capStep).toBe(0)
    expect(frames(q, TUNING.window, 45).capStep).toBe(1)
  })

  it('never climbs back once fast frames return', () => {
    const q = frames(warm('off'), TUNING.window, 50)
    expect(q.limits.enemyCap).toBe(220)
    expect(frames(q, 20 * TUNING.window, 1000 / 60).limits.enemyCap).toBe(220)
  })

  it('makes a new limits object only when the cap steps down', () => {
    const q = warm('off')
    const before = q.limits
    frames(q, 3 * TUNING.window, 1000 / 60)
    expect(q.limits).toBe(before)
    frames(q, TUNING.window, 50)
    expect(q.limits).not.toBe(before)
  })

  it('can start at a lower cap step, kept inside the table', () => {
    expect(createQuality('off', 1, TUNING).limits.enemyCap).toBe(220)
    expect(createQuality('off', 9, TUNING).limits.enemyCap).toBe(150)
  })
})

describe('qualityLabel', () => {
  it('names the particle level, and the cap once it has dropped', () => {
    expect(qualityLabel(createQuality())).toBe('high')
    expect(qualityLabel(createQuality('off', 1))).toBe('off · cap 220')
  })
})

describe('effectsFor', () => {
  it('scales the particles by level', () => {
    expect(PARTICLE_LEVELS.map((l) => effectsFor(l, false).particles)).toEqual([1, 0.5, 0.25, 0])
  })

  it('keeps full motion, the tint and the shake without reduced motion, at every level', () => {
    for (const level of PARTICLE_LEVELS) {
      const e = effectsFor(level, false)
      expect(e.speed).toBe(1)
      expect(e.flash).toBe(1)
      expect(e.shake).toBe(1)
    }
  })

  it('is calmer under reduced motion: fewer, slower particles, a softer tint, no shake', () => {
    for (const level of PARTICLE_LEVELS) {
      const full = effectsFor(level, false)
      const calm = effectsFor(level, true)
      expect(calm.particles).toBeLessThanOrEqual(full.particles)
      expect(calm.speed).toBeLessThan(full.speed)
      expect(calm.flash).toBeLessThan(full.flash)
      expect(calm.flash).toBeGreaterThan(0)
      expect(calm.shake).toBe(0)
    }
    expect(effectsFor('high', true).particles).toBeLessThan(effectsFor('high', false).particles)
  })

  it('never brings particles back under reduced motion when the level is off', () => {
    expect(effectsFor('off', true).particles).toBe(0)
  })

  it('hands out the same object every frame (no allocation)', () => {
    expect(effectsFor('medium', true)).toBe(effectsFor('medium', true))
    expect(effectsFor('high', false)).toBe(effectsFor('high', false))
  })
})
