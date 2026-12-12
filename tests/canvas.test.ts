import { describe, expect, it } from 'vitest'
import { MAX_DPR } from '../src/game/tuning.ts'
import { backingSize } from '../src/render/canvas.ts'

describe('backingSize', () => {
  it('scales the CSS size by the device pixel ratio', () => {
    expect(backingSize({ width: 390, height: 844 }, 2)).toEqual({ width: 780, height: 1688, dpr: 2 })
  })

  it('caps the ratio at MAX_DPR (a 3x phone draws at 2x)', () => {
    expect(MAX_DPR).toBe(2)
    expect(backingSize({ width: 390, height: 844 }, 3)).toEqual({ width: 780, height: 1688, dpr: 2 })
  })

  it('rounds fractional sizes and ratios to whole pixels', () => {
    expect(backingSize({ width: 801, height: 401 }, 1.5)).toEqual({ width: 1202, height: 602, dpr: 1.5 })
    expect(backingSize({ width: 393.5, height: 851.25 }, 2)).toEqual({ width: 787, height: 1703, dpr: 2 })
  })

  it('treats a missing or broken ratio as 1', () => {
    expect(backingSize({ width: 100, height: 50 }, 0).dpr).toBe(1)
    expect(backingSize({ width: 100, height: 50 }, NaN).dpr).toBe(1)
  })

  it('never gives a 0-pixel canvas', () => {
    expect(backingSize({ width: 0, height: 0 }, 2)).toEqual({ width: 1, height: 1, dpr: 2 })
  })
})
