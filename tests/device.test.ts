import { describe, expect, it } from 'vitest'
import { isTouchDevice } from '../src/device.ts'

describe('isTouchDevice', () => {
  it('is a laptop with a fine pointer that hovers, and touch otherwise', () => {
    const asked: string[] = []
    const media = (matches: boolean) => (query: string) => {
      asked.push(query)
      return { matches }
    }
    expect(isTouchDevice(media(true))).toBe(false)
    expect(isTouchDevice(media(false))).toBe(true)
    expect(asked[0]).toBe('(hover: hover) and (pointer: fine)')
  })

  it('counts no matchMedia as a laptop', () => {
    expect(isTouchDevice(undefined)).toBe(false)
  })
})
