import { describe, expect, it } from 'vitest'
import { HEAD_RADIUS, bobbleLayout } from '../src/render/bobblehead.ts'

describe('bobbleLayout', () => {
  const feet = { x: 200, y: 400 }
  const scale = 32

  it('stands on its feet: legs end there, the torso sits on the legs, the head on top', () => {
    const l = bobbleLayout(feet, scale)
    for (const leg of l.legs) expect(leg.y + leg.h).toBeCloseTo(feet.y)
    expect(l.torso.y + l.torso.h).toBeCloseTo(l.legs[0].y)
    expect(l.head.y).toBeLessThan(l.torso.y)
    // The head sinks a little into the torso.
    expect(l.head.y + l.headRadius).toBeGreaterThan(l.torso.y)
  })

  it('is centred on the feet, left leg then right', () => {
    const l = bobbleLayout(feet, scale)
    expect(l.head.x).toBe(feet.x)
    expect(l.torso.x + l.torso.w / 2).toBeCloseTo(feet.x)
    expect(l.legs[0].x + l.legs[0].w).toBeLessThan(feet.x)
    expect(l.legs[1].x).toBeGreaterThan(feet.x)
  })

  it('makes the head big: wider than the torso, about 40 CSS px across on a phone', () => {
    const l = bobbleLayout(feet, scale)
    expect(l.headRadius).toBe(HEAD_RADIUS * scale)
    expect(2 * l.headRadius).toBeGreaterThan(l.torso.w)
    expect(2 * l.headRadius).toBeGreaterThanOrEqual(40)
  })

  it('grows with the scale', () => {
    const small = bobbleLayout(feet, 20)
    const big = bobbleLayout(feet, 40)
    expect(big.headRadius).toBeCloseTo(2 * small.headRadius)
    expect(feet.y - big.head.y).toBeCloseTo(2 * (feet.y - small.head.y))
  })

  it('collapses to the feet at a zero or negative scale', () => {
    for (const s of [0, -5]) {
      const l = bobbleLayout(feet, s)
      expect(l.headRadius).toBe(0)
      expect(l.head).toEqual(feet)
      expect(l.torso.w).toBe(0)
    }
  })
})
