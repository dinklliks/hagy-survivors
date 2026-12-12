import { describe, expect, it } from 'vitest'
import { createPointers, stickAllowed, stickVector } from '../src/input/pointers.ts'
import type { EdgeStrips, PadLayout } from '../src/input/pointers.ts'
import { fitCamera } from '../src/render/camera.ts'
import { STICK_EDGE_BOTTOM, STICK_EDGE_SIDE, STICK_EDGE_TOP } from '../src/game/tuning.ts'
import type { InputAction, Vec } from '../src/game/types.ts'

/**
 * A 390 x 844 phone held upright with a notch (47 px) and a home indicator (34 px): the safe
 * area is x 0..390, y 47..810.
 */
const LAYOUT: PadLayout = { safe: { x: 0, y: 47, width: 390, height: 763 } }

const STRIPS: EdgeStrips = { top: 132, bottom: 32, side: 20 }
const OPTS = { deadZone: 8, maxRadius: 56 }

const p = (x: number, y: number): Vec => ({ x, y })

function moveVec(actions: InputAction[]): Vec {
  expect(actions).toHaveLength(1)
  expect(actions[0].type).toBe('move')
  return (actions[0] as Extract<InputAction, { type: 'move' }>).vector
}

describe('stickAllowed', () => {
  it('allows the middle of the screen', () => {
    expect(stickAllowed(p(195, 500), LAYOUT, STRIPS)).toBe(true)
    expect(stickAllowed(p(60, 700), LAYOUT, STRIPS)).toBe(true)
  })

  it('refuses the top status area, measured below the notch', () => {
    // The notch itself, and the HUD under it: its row, the level and the XP bar, the rage meter,
    // the boss's bar (47 + 132 = 179).
    expect(stickAllowed(p(195, 20), LAYOUT, STRIPS)).toBe(false)
    expect(stickAllowed(p(195, 47 + 74), LAYOUT, STRIPS)).toBe(false) // the XP bar's bottom edge
    expect(stickAllowed(p(195, 47 + 96), LAYOUT, STRIPS)).toBe(false) // the rage meter's bottom edge
    expect(stickAllowed(p(195, 47 + 120), LAYOUT, STRIPS)).toBe(false) // the boss bar's bottom edge
    expect(stickAllowed(p(195, 178), LAYOUT, STRIPS)).toBe(false)
    expect(stickAllowed(p(195, 179), LAYOUT, STRIPS)).toBe(true)
  })

  it('the tuned strips are the ones these tests use, and the top one holds the whole HUD', () => {
    expect({ top: STICK_EDGE_TOP, bottom: STICK_EDGE_BOTTOM, side: STICK_EDGE_SIDE }).toEqual(STRIPS)
    // style.css: the HUD starts 8 px below the safe top, a 44 px row, 4 px, an 18 px XP row, 4 px, an
    // 18 px rage row, 4 px, a 20 px boss row.
    expect(STICK_EDGE_TOP).toBeGreaterThanOrEqual(8 + 44 + 4 + 18 + 4 + 18 + 4 + 20 + 8)
  })

  it('refuses the bottom gesture strip, measured above the home indicator', () => {
    // 810 - 32 = 778.
    expect(stickAllowed(p(195, 778), LAYOUT, STRIPS)).toBe(true)
    expect(stickAllowed(p(195, 779), LAYOUT, STRIPS)).toBe(false)
    expect(stickAllowed(p(195, 830), LAYOUT, STRIPS)).toBe(false)
  })

  it('refuses a thin strip along each side edge', () => {
    expect(stickAllowed(p(19, 500), LAYOUT, STRIPS)).toBe(false)
    expect(stickAllowed(p(20, 500), LAYOUT, STRIPS)).toBe(true)
    expect(stickAllowed(p(370, 500), LAYOUT, STRIPS)).toBe(true)
    expect(stickAllowed(p(371, 500), LAYOUT, STRIPS)).toBe(false)
  })

  it('side insets push the side strips inward', () => {
    const inset: PadLayout = { safe: { x: 44, y: 0, width: 300, height: 800 } }
    expect(stickAllowed(p(60, 400), inset, STRIPS)).toBe(false)
    expect(stickAllowed(p(64, 400), inset, STRIPS)).toBe(true)
    expect(stickAllowed(p(325, 400), inset, STRIPS)).toBe(false)
  })

  it('takes the camera as its layout; outside a laptop column is never allowed', () => {
    // 1600 x 900 window: a 9:16 column 506.25 px wide, from x 546.875.
    const camera = fitCamera({ width: 1600, height: 900 }, { top: 0, right: 0, bottom: 0, left: 0 })
    expect(stickAllowed(p(800, 450), camera, STRIPS)).toBe(true)
    expect(stickAllowed(p(200, 450), camera, STRIPS)).toBe(false)
    expect(stickAllowed(p(1400, 450), camera, STRIPS)).toBe(false)
  })

  it('uses the tuning strips by default', () => {
    expect(stickAllowed(p(195, 500), LAYOUT)).toBe(true)
    expect(stickAllowed(p(195, 50), LAYOUT)).toBe(false)
    expect(stickAllowed(p(2, 500), LAYOUT)).toBe(false)
    expect(stickAllowed(p(195, 809), LAYOUT)).toBe(false)
  })
})

describe('stickVector', () => {
  it('is zero inside the dead zone', () => {
    expect(stickVector(p(0, 0), OPTS)).toEqual({ x: 0, y: 0 })
    expect(stickVector(p(5, -6), OPTS)).toEqual({ x: 0, y: 0 })
  })

  it('grows from the dead zone to length 1 at the max radius, and stays 1 beyond', () => {
    expect(stickVector(p(32, 0), OPTS).x).toBeCloseTo(0.5)
    expect(stickVector(p(56, 0), OPTS)).toEqual({ x: 1, y: 0 })
    const far = stickVector(p(-300, 400), OPTS)
    expect(far.x).toBeCloseTo(-0.6)
    expect(far.y).toBeCloseTo(0.8)
  })

  it('keeps the direction: screen down is +y, screen right is +x', () => {
    expect(stickVector(p(0, 100), OPTS)).toEqual({ x: 0, y: 1 })
  })
})

describe('createPointers', () => {
  it('the first finger is the stick, centred where it lands: nothing on landing, the direction as it changes, zero on lift', () => {
    const pad = createPointers(OPTS, STRIPS)
    expect(pad.down(1, p(150, 500), LAYOUT)).toEqual([])
    expect(pad.view().stick).toEqual({ centre: { x: 150, y: 500 }, knob: { x: 150, y: 500 } })
    expect(pad.move(1, p(154, 500))).toEqual([])
    expect(moveVec(pad.move(1, p(250, 500)))).toEqual({ x: 1, y: 0 })
    expect(pad.move(1, p(300, 500))).toEqual([])
    expect(moveVec(pad.move(1, p(150, 400)))).toEqual({ x: 0, y: -1 })
    expect(pad.up(1)).toEqual([{ type: 'move', vector: { x: 0, y: 0 } }])
    expect(pad.view().stick).toBeNull()
  })

  it('a stick lifted inside the dead zone sends nothing', () => {
    const pad = createPointers(OPTS, STRIPS)
    pad.down(1, p(150, 500), LAYOUT)
    pad.move(1, p(153, 502))
    expect(pad.up(1)).toEqual([])
  })

  it('the stick thumb keeps steering when it slides into a strip or off the screen', () => {
    const pad = createPointers(OPTS, STRIPS)
    pad.down(1, p(150, 500), LAYOUT)
    expect(moveVec(pad.move(1, p(150, 830)))).toEqual({ x: 0, y: 1 })
    expect(moveVec(pad.move(1, p(-40, 500)))).toEqual({ x: -1, y: 0 })
  })

  it('a finger that lands in a strip does nothing until it lifts, then a new finger works', () => {
    const pad = createPointers(OPTS, STRIPS)
    for (const [id, at] of [
      [1, p(195, 60)],
      [2, p(195, 800)],
      [3, p(5, 400)],
      [4, p(385, 400)],
    ] as const) {
      expect(pad.down(id, at, LAYOUT)).toEqual([])
      expect(pad.tracking(id)).toBe(true)
      // Sliding out of the strip into the open doesn't make it a stick.
      expect(pad.move(id, p(195, 500))).toEqual([])
      expect(pad.move(id, p(300, 600))).toEqual([])
      expect(pad.view()).toEqual({ stick: null, vector: { x: 0, y: 0 } })
    }
    // While they're still down, a finger in the open becomes the stick.
    pad.down(5, p(200, 500), LAYOUT)
    expect(moveVec(pad.move(5, p(200, 600)))).toEqual({ x: 0, y: 1 })
    for (const id of [1, 2, 3, 4]) expect(pad.up(id)).toEqual([])
    expect(pad.view().vector).toEqual({ x: 0, y: 1 })
  })

  it('a second finger does nothing while the stick is held, even after the stick lifts', () => {
    const pad = createPointers(OPTS, STRIPS)
    pad.down(1, p(150, 500), LAYOUT)
    expect(pad.down(2, p(250, 300), LAYOUT)).toEqual([])
    expect(pad.move(2, p(350, 300))).toEqual([])
    expect(pad.view().stick?.centre).toEqual({ x: 150, y: 500 })

    // The stick lifts; the second finger stays nothing until it lifts too.
    expect(pad.up(1)).toEqual([])
    expect(pad.move(2, p(250, 100))).toEqual([])
    expect(pad.view().stick).toBeNull()
    expect(pad.up(2)).toEqual([])

    // A third finger, after both, is the stick.
    pad.down(3, p(250, 300), LAYOUT)
    expect(moveVec(pad.move(3, p(150, 300)))).toEqual({ x: -1, y: 0 })
  })

  it('a second finger lifting leaves the stick steering', () => {
    const pad = createPointers(OPTS, STRIPS)
    pad.down(1, p(150, 500), LAYOUT)
    pad.move(1, p(150, 600))
    pad.down(2, p(250, 300), LAYOUT)
    expect(pad.up(2)).toEqual([])
    expect(pad.view().vector).toEqual({ x: 0, y: 1 })
  })

  it('after clear, fingers still down are locked until they lift; a new finger is the stick at once', () => {
    const pad = createPointers(OPTS, STRIPS)
    pad.down(1, p(150, 500), LAYOUT)
    pad.move(1, p(250, 500))
    pad.down(2, p(300, 300), LAYOUT)

    pad.clear()
    expect(pad.view()).toEqual({ stick: null, vector: { x: 0, y: 0 } })
    expect(pad.move(1, p(150, 400))).toEqual([])
    expect(pad.tracking(1)).toBe(true)

    // A new thumb works while the locked one is still down: the locked one doesn't hold the stick.
    pad.down(3, p(100, 300), LAYOUT)
    expect(moveVec(pad.move(3, p(100, 200)))).toEqual({ x: 0, y: -1 })

    // The locked fingers lift quietly; once lifted, an id works afresh.
    expect(pad.up(1)).toEqual([])
    expect(pad.up(2)).toEqual([])
    expect(pad.tracking(1)).toBe(false)
    expect(pad.view().vector).toEqual({ x: 0, y: -1 })
    pad.up(3)
    pad.down(1, p(200, 400), LAYOUT)
    expect(moveVec(pad.move(1, p(300, 400)))).toEqual({ x: 1, y: 0 })
  })

  it('a down it already follows, and moves or ups it never saw, send nothing', () => {
    const pad = createPointers(OPTS, STRIPS)
    expect(pad.move(9, p(10, 10))).toEqual([])
    expect(pad.up(9)).toEqual([])
    pad.down(1, p(150, 500), LAYOUT)
    expect(pad.down(1, p(250, 500), LAYOUT)).toEqual([])
    expect(pad.view().stick?.centre).toEqual({ x: 150, y: 500 })
  })

  it('view: the knob follows the thumb but stays on the ring', () => {
    const pad = createPointers(OPTS, STRIPS)
    expect(pad.view().stick).toBeNull()
    pad.down(1, p(150, 500), LAYOUT)
    pad.move(1, p(170, 500))
    expect(pad.view().stick).toEqual({ centre: { x: 150, y: 500 }, knob: { x: 170, y: 500 } })
    pad.move(1, p(150, 200))
    expect(pad.view().stick).toEqual({ centre: { x: 150, y: 500 }, knob: { x: 150, y: 444 } })
  })

  it('reads the layout at each landing, so a resize is current', () => {
    const pad = createPointers(OPTS, STRIPS)
    const landscape: PadLayout = { safe: { x: 0, y: 0, width: 844, height: 390 } }
    // y 500 is below the landscape screen's bottom strip.
    pad.down(1, p(150, 500), landscape)
    expect(pad.view().stick).toBeNull()
    pad.up(1)
    pad.down(2, p(150, 500), LAYOUT)
    expect(pad.view().stick).not.toBeNull()
  })
})
