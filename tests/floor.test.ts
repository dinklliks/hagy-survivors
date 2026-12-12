import { describe, expect, it } from 'vitest'
import { FLOOR_TILE_HEIGHT, FLOOR_TILE_WIDTH } from '../src/game/tuning.ts'
import type { Vec } from '../src/game/types.ts'
import { NO_INSETS, fitCamera, follow, viewRect, type WorldRect } from '../src/render/camera.ts'
import { tileOrigins, type TileSize } from '../src/render/floor.ts'

const TILE: TileSize = { width: 4, height: 2 }

/** Whole tiles at `anchor + k · size`, up to floating-point noise. */
function onGrid(o: Vec, size: TileSize, anchor: Vec = { x: 0, y: 0 }): boolean {
  const kx = (o.x - anchor.x) / size.width
  const ky = (o.y - anchor.y) / size.height
  return Math.abs(kx - Math.round(kx)) < 1e-9 && Math.abs(ky - Math.round(ky)) < 1e-9
}

const overlaps = (o: Vec, size: TileSize, view: WorldRect): boolean =>
  o.x < view.maxX && o.x + size.width > view.minX && o.y < view.maxY && o.y + size.height > view.minY

/** Every sample point of the view lies in some tile. */
function covers(origins: Vec[], size: TileSize, view: WorldRect): boolean {
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 20; j++) {
      const x = view.minX + ((view.maxX - view.minX) * i) / 20
      const y = view.minY + ((view.maxY - view.minY) * j) / 20
      const inside = origins.some(
        (o) => x >= o.x && x <= o.x + size.width && y >= o.y && y <= o.y + size.height,
      )
      if (!inside) return false
    }
  }
  return true
}

describe('tileOrigins', () => {
  it('covers the view with tiles on the grid, each overlapping it', () => {
    const views: WorldRect[] = [
      { minX: 0.5, minY: 0.5, maxX: 9.5, maxY: 5.5 },
      { minX: -7.3, minY: -13.1, maxX: 4.7, maxY: 12.9 },
      { minX: 1228.5, minY: -1000.25, maxX: 1240.5, maxY: -974.25 },
    ]
    for (const view of views) {
      const origins = tileOrigins(view, TILE)
      expect(origins.length).toBeGreaterThan(0)
      for (const o of origins) {
        expect(onGrid(o, TILE)).toBe(true)
        expect(overlaps(o, TILE, view)).toBe(true)
      }
      expect(covers(origins, TILE, view)).toBe(true)
    }
  })

  it('gives exactly the tiles a view on the grid lines needs', () => {
    const origins = tileOrigins({ minX: 0, minY: 0, maxX: 8, maxY: 4 }, TILE)
    expect(origins).toEqual([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 2 },
      { x: 4, y: 2 },
    ])
  })

  it('lists rows top to bottom, each left to right, with no repeats', () => {
    const origins = tileOrigins({ minX: -5, minY: -3, maxX: 5, maxY: 3 }, TILE)
    const keys = origins.map((o) => `${o.x},${o.y}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (let i = 1; i < origins.length; i++) {
      const a = origins[i - 1]
      const b = origins[i]
      expect(b.y > a.y || (b.y === a.y && b.x > a.x)).toBe(true)
    }
    expect(origins[0]).toEqual({ x: -8, y: -4 })
  })

  it('handles negative coordinates (floor, not truncation)', () => {
    const origins = tileOrigins({ minX: -1, minY: -1, maxX: -0.5, maxY: -0.5 }, TILE)
    expect(origins).toEqual([{ x: -4, y: -2 }])
  })

  it('shifts the grid by the anchor', () => {
    const anchor = { x: -2, y: 0.5 }
    const view = { minX: -1, minY: 0, maxX: 1, maxY: 1 }
    const origins = tileOrigins(view, TILE, anchor)
    expect(origins).toEqual([
      { x: -2, y: -1.5 },
      { x: -2, y: 0.5 },
    ])
    for (const o of origins) expect(onGrid(o, TILE, anchor)).toBe(true)
    expect(covers(origins, TILE, view)).toBe(true)
  })

  it('gives nothing for an empty view or a tile with no size', () => {
    expect(tileOrigins({ minX: 0, minY: 0, maxX: 0, maxY: 0 }, TILE)).toEqual([])
    expect(tileOrigins({ minX: 0, minY: 0, maxX: 8, maxY: 8 }, { width: 0, height: 2 })).toEqual([])
    expect(tileOrigins({ minX: 0, minY: 0, maxX: 8, maxY: 8 }, { width: 4, height: -1 })).toEqual([])
  })

  it('needs only a handful of street tiles for a phone, wherever Hagy walks', () => {
    const size = { width: FLOOR_TILE_WIDTH, height: FLOOR_TILE_HEIGHT }
    const anchor = { x: -FLOOR_TILE_WIDTH / 2, y: 0 }
    const phone = fitCamera({ width: 390, height: 844 }, NO_INSETS)
    for (const pos of [
      { x: 0, y: 0 },
      { x: 7.99, y: -3.2 },
      { x: -123.4, y: 567.8 },
    ]) {
      const view = viewRect(follow(phone, pos))
      const origins = tileOrigins(view, size, anchor)
      expect(covers(origins, size, view)).toBe(true)
      // 12 m across fits in 2 tiles of 16 m; 26 m down in at most 5 of 8 m.
      expect(origins.length).toBeLessThanOrEqual(10)
    }
  })
})
