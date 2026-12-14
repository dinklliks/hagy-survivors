import { describe, expect, it } from 'vitest'
import { HAGY_TUNING, createHagy, stepHagy, type Hagy, type HagyTuning } from '../src/game/hagy.ts'
import { HAGY_MAX_HEALTH } from '../src/game/tuning.ts'

const T: HagyTuning = { maxSpeed: 5, accel: 40, decel: 60, radius: 0.45, maxHealth: 100, protection: 500 }

/** Steps `ms` of 10 ms frames with the stick held at (`x`, `y`). */
function walk(h: Hagy, x: number, y: number, ms: number, tuning = T): Hagy {
  for (let t = 0; t < ms - 1e-9; t += 10) stepHagy(h, x, y, 10, tuning)
  return h
}

const speedOf = (h: Hagy) => Math.hypot(h.vx, h.vy)

describe('createHagy', () => {
  it('stands on the origin, facing up the street, at full health, unprotected', () => {
    expect(createHagy()).toEqual({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      faceX: 0,
      faceY: -1,
      health: HAGY_MAX_HEALTH,
      protection: 0,
      pullX: 0,
      pullY: 0,
      pullLeft: 0,
      slow: 1,
      slowLeft: 0,
    })
  })

  it('takes his health from the tuning it is given', () => {
    expect(createHagy({ ...HAGY_TUNING, maxHealth: 150 }).health).toBe(150)
  })
})

describe('stepHagy', () => {
  it('speeds up at accel, not instantly', () => {
    const h = createHagy(T)
    stepHagy(h, 1, 0, 50, T)
    expect(h.vx).toBeCloseTo(2, 10) // 40 m/s² for 0.05 s
    expect(h.vy).toBe(0)
    expect(h.x).toBeCloseTo(2 * 0.05, 10)
  })

  it('reaches full speed quickly and never passes it', () => {
    const h = walk(createHagy(T), 1, 0, 200)
    expect(h.vx).toBeCloseTo(T.maxSpeed, 10)
    walk(h, 1, 0, 1000)
    expect(speedOf(h)).toBeLessThanOrEqual(T.maxSpeed + 1e-9)
  })

  it('treats a stick longer than 1 as full stick', () => {
    const h = walk(createHagy(T), 3, 4, 1000)
    expect(speedOf(h)).toBeCloseTo(T.maxSpeed, 10)
    expect(h.vx / h.vy).toBeCloseTo(3 / 4, 10)
  })

  it('a diagonal is no faster than straight', () => {
    const h = walk(createHagy(T), Math.SQRT1_2, Math.SQRT1_2, 1000)
    expect(speedOf(h)).toBeCloseTo(T.maxSpeed, 10)
  })

  it('half stick walks at half speed', () => {
    const h = walk(createHagy(T), 0, 0.5, 1000)
    expect(h.vy).toBeCloseTo(T.maxSpeed / 2, 10)
  })

  it('stops at decel once the stick is let go, and stays stopped', () => {
    const h = walk(createHagy(T), 1, 0, 1000)
    stepHagy(h, 0, 0, 50, T)
    expect(h.vx).toBeCloseTo(T.maxSpeed - 60 * 0.05, 10)
    walk(h, 0, 0, 200)
    expect(h.vx).toBe(0)
    const x = h.x
    walk(h, 0, 0, 500)
    expect(h.x).toBe(x)
  })

  it('turns around at decel', () => {
    const h = walk(createHagy(T), 1, 0, 1000)
    stepHagy(h, -1, 0, 50, T)
    expect(h.vx).toBeCloseTo(T.maxSpeed - 60 * 0.05, 10)
    walk(h, -1, 0, 1000)
    expect(h.vx).toBeCloseTo(-T.maxSpeed, 10)
  })

  it('walks forever: no borders', () => {
    const h = walk(createHagy(T), 0, -1, 60_000)
    expect(h.y).toBeLessThan(-250)
  })

  it('faces the stick while held and keeps facing when let go', () => {
    const h = createHagy(T)
    stepHagy(h, 0.3, 0.4, 10, T)
    expect(h.faceX).toBeCloseTo(0.6, 10)
    expect(h.faceY).toBeCloseTo(0.8, 10)
    stepHagy(h, 0, 0, 10, T)
    expect(h.faceX).toBeCloseTo(0.6, 10)
    expect(h.faceY).toBeCloseTo(0.8, 10)
  })

  it('a 0 ms step moves nothing', () => {
    const h = walk(createHagy(T), 1, 0, 100)
    const before = { ...h }
    stepHagy(h, 0, 1, 0, T)
    expect({ ...h, faceX: before.faceX, faceY: before.faceY }).toEqual(before)
  })

  it('a negative step counts as 0', () => {
    const h = createHagy(T)
    stepHagy(h, 1, 0, -50, T)
    expect(h.x).toBe(0)
    expect(h.vx).toBe(0)
  })

  it('a faster tuning walks faster', () => {
    const slow = walk(createHagy(T), 1, 0, 1000)
    const fast = walk(createHagy(T), 1, 0, 1000, { ...T, maxSpeed: 7 })
    expect(fast.x).toBeGreaterThan(slow.x)
  })

  it('does not touch health', () => {
    const h = walk(createHagy(T), 1, 1, 1000)
    expect(h.health).toBe(T.maxHealth)
  })
})
