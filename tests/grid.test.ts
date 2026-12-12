import { describe, expect, it } from 'vitest'
import { createEnemyPool, killEnemy, spawnEnemy, type EnemyPool } from '../src/game/enemies.ts'
import { GRID_TUNING, cellIndex, createGrid, forEachNear, rebuildGrid, type Grid } from '../src/game/grid.ts'
import { createRng } from '../src/game/rng.ts'
import { GRID_CELL, GRID_HEIGHT, GRID_WIDTH } from '../src/game/tuning.ts'

/** The slots `forEachNear` reports, in its order. */
function near(grid: Grid, pool: EnemyPool, x: number, y: number, r: number): number[] {
  const out: number[] = []
  forEachNear(grid, pool, x, y, r, (i) => out.push(i))
  return out
}

/** Every live slot whose centre is within `r` of (`x`, `y`), by checking them all. */
function bruteNear(pool: EnemyPool, x: number, y: number, r: number): number[] {
  const out: number[] = []
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0) continue
    const dx = pool.x[i] - x
    const dy = pool.y[i] - y
    if (dx * dx + dy * dy <= r * r) out.push(i)
  }
  return out
}

const sorted = (list: number[]) => [...list].sort((a, b) => a - b)

/** A pool of `count` shouters scattered by `seed` around (`cx`, `cy`), some well outside the window. */
function scatter(seed: number, count: number, cx = 0, cy = 0, spread = 30): EnemyPool {
  const pool = createEnemyPool(count)
  const rng = createRng(seed)
  for (let k = 0; k < count; k++) {
    spawnEnemy(pool, rng.int(0, 2), cx + rng.range(-spread, spread), cy + rng.range(-spread, spread))
  }
  return pool
}

describe('createGrid', () => {
  it('covers the tuned window, with a spare column and row for snapping', () => {
    const grid = createGrid(10)
    expect(GRID_TUNING).toEqual({ cell: GRID_CELL, width: GRID_WIDTH, height: GRID_HEIGHT })
    expect(grid.cols).toBe(Math.ceil(GRID_WIDTH / GRID_CELL) + 1)
    expect(grid.rows).toBe(Math.ceil(GRID_HEIGHT / GRID_CELL) + 1)
    expect(grid.cellStart.length).toBe(grid.cols * grid.rows + 1)
    expect(grid.items.length).toBe(10)
  })
})

describe('rebuildGrid', () => {
  it('snaps the window to whole cells around the centre', () => {
    const grid = createGrid(4, { cell: 2, width: 10, height: 20 })
    rebuildGrid(grid, createEnemyPool(4), 3.3, -7.1)
    expect(grid.originX % 2).toBeCloseTo(0, 10)
    expect(grid.originY % 2).toBeCloseTo(0, 10)
    expect(grid.originX).toBeLessThanOrEqual(3.3 - 5)
    expect(grid.originX + grid.cols * 2).toBeGreaterThanOrEqual(3.3 + 5)
    expect(grid.originY).toBeLessThanOrEqual(-7.1 - 10)
    expect(grid.originY + grid.rows * 2).toBeGreaterThanOrEqual(-7.1 + 10)
  })

  it('keeps a shouter in the same cell while Hagy walks a little', () => {
    const pool = createEnemyPool(1)
    spawnEnemy(pool, 0, 1.5, 1.5)
    const grid = createGrid(1)
    rebuildGrid(grid, pool, 0, 0)
    /** The world corner of the shouter's cell. */
    const corner = () => [
      grid.originX + grid.cell * (grid.cellOf[0] % grid.cols),
      grid.originY + grid.cell * Math.floor(grid.cellOf[0] / grid.cols),
    ]
    const before = corner()
    rebuildGrid(grid, pool, 0.3, 0.2)
    expect(corner()).toEqual(before)
  })

  it('places every live shouter exactly once, sorted by cell, and skips the dead', () => {
    const pool = scatter(3, 200)
    for (let i = 0; i < 200; i += 3) killEnemy(pool, i)
    const grid = createGrid(pool.capacity)
    rebuildGrid(grid, pool, 0, 0)
    const cells = grid.cols * grid.rows
    const total = grid.cellStart[cells]
    const listed = Array.from(grid.items.subarray(0, total))
    expect(sorted(listed)).toEqual(bruteNear(pool, 0, 0, Infinity))
    for (let c = 0; c < cells; c++) {
      for (let k = grid.cellStart[c]; k < grid.cellStart[c + 1]; k++) {
        const i = grid.items[k]
        expect(cellIndex(grid, pool.x[i], pool.y[i])).toBe(c)
      }
    }
  })

  it('creates no new arrays when rebuilt', () => {
    const pool = scatter(4, 50)
    const grid = createGrid(pool.capacity)
    const arrays = [grid.cellStart, grid.items, grid.cellOf, grid.cursor]
    rebuildGrid(grid, pool, 0, 0)
    rebuildGrid(grid, pool, 5, -5)
    const after = [grid.cellStart, grid.items, grid.cellOf, grid.cursor]
    for (let k = 0; k < arrays.length; k++) expect(after[k]).toBe(arrays[k])
  })
})

describe('forEachNear', () => {
  it('matches a brute-force check on seeded positions', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const rng = createRng(seed * 101)
      const hx = rng.range(-50, 50)
      const hy = rng.range(-50, 50)
      const pool = scatter(seed, 300, hx, hy, 35) // reaches past the 32 x 48 m window
      for (let i = 0; i < 300; i += 7) killEnemy(pool, i)
      const grid = createGrid(pool.capacity)
      rebuildGrid(grid, pool, hx, hy)
      for (let q = 0; q < 60; q++) {
        const x = hx + rng.range(-45, 45)
        const y = hy + rng.range(-45, 45)
        const r = rng.chance(0.2) ? rng.range(5, 20) : rng.range(0, 3)
        expect(sorted(near(grid, pool, x, y, r))).toEqual(bruteNear(pool, x, y, r))
      }
    }
  })

  it('reports each shouter once and includes the edge of the radius', () => {
    const pool = createEnemyPool(3)
    spawnEnemy(pool, 0, 2, 0) // exactly 2 m away
    spawnEnemy(pool, 0, 2.0001, 0.5)
    spawnEnemy(pool, 0, 0, 0)
    const grid = createGrid(3)
    rebuildGrid(grid, pool, 0, 0)
    expect(sorted(near(grid, pool, 0, 0, 2))).toEqual([0, 2])
    expect(near(grid, pool, 0, 0, 0)).toEqual([2])
  })

  it('finds shouters beyond the window through its edge cells', () => {
    const pool = createEnemyPool(2)
    spawnEnemy(pool, 0, 500, 0)
    spawnEnemy(pool, 0, -300, -400)
    const grid = createGrid(2)
    rebuildGrid(grid, pool, 0, 0)
    expect(near(grid, pool, 499, 0, 2)).toEqual([0])
    expect(near(grid, pool, -300, -400, 0.5)).toEqual([1])
    expect(near(grid, pool, 0, 0, 10)).toEqual([])
  })

  it('skips a shouter killed since the rebuild, so a hit may kill as it goes', () => {
    const pool = createEnemyPool(4)
    for (let k = 0; k < 4; k++) spawnEnemy(pool, 0, k * 0.1, 0)
    const grid = createGrid(4)
    rebuildGrid(grid, pool, 0, 0)
    killEnemy(pool, 1)
    const seen: number[] = []
    forEachNear(grid, pool, 0, 0, 1, (i) => {
      seen.push(i)
      killEnemy(pool, i)
    })
    expect(sorted(seen)).toEqual([0, 2, 3])
    expect(near(grid, pool, 0, 0, 1)).toEqual([])
  })

  it('finds nothing with an empty pool or a negative radius', () => {
    const pool = scatter(9, 20)
    const grid = createGrid(pool.capacity)
    rebuildGrid(grid, createEnemyPool(20), 0, 0)
    expect(near(grid, createEnemyPool(20), 0, 0, 100)).toEqual([])
    rebuildGrid(grid, pool, 0, 0)
    expect(near(grid, pool, 0, 0, -1)).toEqual([])
  })
})
