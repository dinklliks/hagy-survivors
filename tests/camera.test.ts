import { describe, expect, it } from 'vitest'
import { COLUMN_ASPECT, VIEW_WIDTH } from '../src/game/tuning.ts'
import type { Vec } from '../src/game/types.ts'
import {
  NO_INSETS,
  fitCamera,
  follow,
  screenToWorld,
  viewRect,
  worldToScreen,
  type Insets,
  type Size,
} from '../src/render/camera.ts'

const PHONE: Size = { width: 390, height: 844 }
const NOTCH: Insets = { top: 47, right: 0, bottom: 34, left: 0 }
const LAPTOP: Size = { width: 1440, height: 900 }

const POINTS: Vec[] = [
  { x: 0, y: 0 },
  { x: 3.7, y: -8.25 },
  { x: -19.9, y: 12.1 },
  { x: 1234.5, y: -987.25 },
]

describe('fitCamera', () => {
  it('a phone: the column is the whole screen and shows VIEW_WIDTH metres across', () => {
    const cam = fitCamera(PHONE, NOTCH)
    expect(cam.column).toEqual({ x: 0, y: 0, width: PHONE.width, height: PHONE.height })
    expect(cam.scale).toBeCloseTo(PHONE.width / VIEW_WIDTH, 9)
    const v = viewRect(cam)
    expect(v.maxX - v.minX).toBeCloseTo(VIEW_WIDTH, 9)
    expect(v.maxY - v.minY).toBeCloseTo(PHONE.height / cam.scale, 9)
  })

  it('a wide window gets a centred 9:16 column of full height', () => {
    const cam = fitCamera(LAPTOP, NO_INSETS)
    const c = cam.column
    expect(c.width / c.height).toBeCloseTo(COLUMN_ASPECT, 9)
    expect(c.height).toBe(LAPTOP.height)
    expect(c.y).toBe(0)
    expect(c.x).toBeCloseTo(LAPTOP.width - (c.x + c.width), 9)
    expect(cam.scale).toBeCloseTo(c.width / VIEW_WIDTH, 9)
  })

  it('a square window is not wider than tall: the whole screen', () => {
    const cam = fitCamera({ width: 600, height: 600 }, NO_INSETS)
    expect(cam.column.width).toBe(600)
  })

  it('safe is the column minus the notch and the home indicator', () => {
    const cam = fitCamera(PHONE, NOTCH)
    expect(cam.safe).toEqual({
      x: 0,
      y: NOTCH.top,
      width: PHONE.width,
      height: PHONE.height - NOTCH.top - NOTCH.bottom,
    })
  })

  it('side insets only count where they reach into a narrow column', () => {
    const cam = fitCamera(LAPTOP, { top: 0, right: 40, bottom: 0, left: 40 })
    expect(cam.safe.x).toBeCloseTo(cam.column.x, 9)
    expect(cam.safe.width).toBeCloseTo(cam.column.width, 9)
  })

  it('stays finite on an empty viewport', () => {
    const cam = fitCamera({ width: 0, height: 0 }, NO_INSETS)
    const p = screenToWorld(cam, { x: 10, y: 10 })
    expect(Number.isFinite(p.x)).toBe(true)
    expect(Number.isFinite(p.y)).toBe(true)
  })
})

describe('follow', () => {
  for (const [name, viewport, insets] of [
    ['a phone', PHONE, NOTCH],
    ['a laptop', LAPTOP, NO_INSETS],
  ] as const) {
    it(`${name}: Hagy maps to the column's centre`, () => {
      const base = fitCamera(viewport, insets)
      const c = base.column
      for (const hagy of POINTS) {
        const s = worldToScreen(follow(base, hagy), hagy)
        expect(s.x).toBeCloseTo(c.x + c.width / 2, 6)
        expect(s.y).toBeCloseTo(c.y + c.height / 2, 6)
      }
    })
  }

  it('leaves the camera it was given alone', () => {
    const base = fitCamera(PHONE, NO_INSETS)
    follow(base, { x: 5, y: 5 })
    expect(base.centre).toEqual({ x: 0, y: 0 })
  })

  it('a point 1 m right of Hagy is one scale to the right on screen; +y is down', () => {
    const cam = follow(fitCamera(PHONE, NO_INSETS), { x: 10, y: 20 })
    const centre = worldToScreen(cam, { x: 10, y: 20 })
    const right = worldToScreen(cam, { x: 11, y: 20 })
    const below = worldToScreen(cam, { x: 10, y: 21 })
    expect(right.x - centre.x).toBeCloseTo(cam.scale, 9)
    expect(below.y - centre.y).toBeCloseTo(cam.scale, 9)
  })
})

describe('worldToScreen and screenToWorld', () => {
  it('round-trips world → screen → world', () => {
    const cam = follow(fitCamera(PHONE, NOTCH), { x: 42.5, y: -17 })
    for (const p of POINTS) {
      const back = screenToWorld(cam, worldToScreen(cam, p))
      expect(back.x).toBeCloseTo(p.x, 6)
      expect(back.y).toBeCloseTo(p.y, 6)
    }
  })

  it('round-trips screen → world → screen on a laptop column', () => {
    const cam = follow(fitCamera(LAPTOP, NO_INSETS), { x: -3, y: 8 })
    const s = { x: 723.5, y: 456.25 }
    const back = worldToScreen(cam, screenToWorld(cam, s))
    expect(back.x).toBeCloseTo(s.x, 6)
    expect(back.y).toBeCloseTo(s.y, 6)
  })
})

describe('viewRect', () => {
  it("is the world under the column's corners, around Hagy", () => {
    const cam = follow(fitCamera(LAPTOP, NO_INSETS), { x: 100, y: -50 })
    const c = cam.column
    const v = viewRect(cam)
    const topLeft = screenToWorld(cam, { x: c.x, y: c.y })
    const bottomRight = screenToWorld(cam, { x: c.x + c.width, y: c.y + c.height })
    expect(v.minX).toBeCloseTo(topLeft.x, 9)
    expect(v.minY).toBeCloseTo(topLeft.y, 9)
    expect(v.maxX).toBeCloseTo(bottomRight.x, 9)
    expect(v.maxY).toBeCloseTo(bottomRight.y, 9)
    expect((v.minX + v.maxX) / 2).toBeCloseTo(100, 9)
    expect((v.minY + v.maxY) / 2).toBeCloseTo(-50, 9)
  })
})
