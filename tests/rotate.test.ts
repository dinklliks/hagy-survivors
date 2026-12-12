import { describe, expect, it } from 'vitest'
import { needsUpright } from '../src/ui/rotate.ts'

describe('needsUpright', () => {
  it('is false for a phone held upright', () => {
    expect(needsUpright(390, 844, true)).toBe(false)
  })

  it('is true for a phone held sideways', () => {
    expect(needsUpright(844, 390, true)).toBe(true)
  })

  it('is true for a tablet held sideways (a touch device)', () => {
    expect(needsUpright(1180, 820, true)).toBe(true)
  })

  it('is false for a laptop window, however wide', () => {
    expect(needsUpright(1440, 900, false)).toBe(false)
    expect(needsUpright(390, 844, false)).toBe(false)
  })

  it('counts a square as upright', () => {
    expect(needsUpright(600, 600, true)).toBe(false)
  })
})
