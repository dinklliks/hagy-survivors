// A uniform grid over a window centred on Hagy, so hits and neighbour pushes look at a few cells
// instead of every shouter. Rebuilt once per frame by a counting sort into arrays made once: count
// the shouters per cell, turn the counts into start offsets, then drop each slot into its range.
// No objects are created per frame.

import type { EnemyPool } from './enemies.ts'
import { GRID_CELL, GRID_HEIGHT, GRID_WIDTH } from './tuning.ts'

/** The grid's size, in metres; `cell` must be at least the widest query a frame makes often. */
export interface GridTuning {
  readonly cell: number
  readonly width: number
  readonly height: number
}

export const GRID_TUNING: GridTuning = { cell: GRID_CELL, width: GRID_WIDTH, height: GRID_HEIGHT }

export interface Grid {
  readonly cell: number
  readonly cols: number
  readonly rows: number
  /** World position of cell (0, 0)'s top-left corner, snapped to whole cells by `rebuildGrid`. */
  originX: number
  originY: number
  /** Cell `c` holds `items[cellStart[c] .. cellStart[c + 1])`. Length `cols * rows + 1`. */
  readonly cellStart: Int32Array
  /** Enemy slots ordered by cell, ascending slot order within a cell. */
  readonly items: Int32Array
  /** Each slot's cell from the last rebuild (stale for dead slots). */
  readonly cellOf: Int32Array
  /** Scratch: the next free place in each cell while filling `items`. */
  readonly cursor: Int32Array
}

/** A grid for a pool of `capacity` slots. Empty until the first `rebuildGrid`. */
export function createGrid(capacity: number, tuning: GridTuning = GRID_TUNING): Grid {
  // One extra column and row: the window is snapped to whole cells, so it can straddle one more.
  const cols = Math.ceil(tuning.width / tuning.cell) + 1
  const rows = Math.ceil(tuning.height / tuning.cell) + 1
  const cells = cols * rows
  return {
    cell: tuning.cell,
    cols,
    rows,
    originX: 0,
    originY: 0,
    cellStart: new Int32Array(cells + 1),
    items: new Int32Array(capacity),
    cellOf: new Int32Array(capacity),
    cursor: new Int32Array(cells),
  }
}

/**
 * Sorts every live shouter in `pool` into the grid, with the window centred on (`cx`, `cy`)
 * (Hagy). The window's corner is snapped to whole cells, so a shouter's cell doesn't change as
 * Hagy walks. A shouter outside the window goes into the nearest edge cell.
 */
export function rebuildGrid(grid: Grid, pool: EnemyPool, cx: number, cy: number): void {
  const { cell, cols, rows, cellStart, items, cellOf, cursor } = grid
  const cells = cols * rows
  grid.originX = Math.floor((cx - ((cols - 1) * cell) / 2) / cell) * cell
  grid.originY = Math.floor((cy - ((rows - 1) * cell) / 2) / cell) * cell

  cellStart.fill(0)
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0) continue
    const c = cellIndex(grid, pool.x[i], pool.y[i])
    cellOf[i] = c
    cellStart[c + 1]++
  }
  for (let c = 0; c < cells; c++) {
    cellStart[c + 1] += cellStart[c]
    cursor[c] = cellStart[c]
  }
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0) continue
    items[cursor[cellOf[i]]++] = i
  }
}

/** The cell (`row * cols + col`) holding the point, clamped to the window's edge cells. */
export function cellIndex(grid: Grid, x: number, y: number): number {
  return cellRow(grid, y) * grid.cols + cellCol(grid, x)
}

function cellCol(grid: Grid, x: number): number {
  const col = Math.floor((x - grid.originX) / grid.cell)
  return col < 0 ? 0 : col >= grid.cols ? grid.cols - 1 : col
}

function cellRow(grid: Grid, y: number): number {
  const row = Math.floor((y - grid.originY) / grid.cell)
  return row < 0 ? 0 : row >= grid.rows ? grid.rows - 1 : row
}

/**
 * Calls `fn` with the slot of every shouter whose centre is within `radius` of (`x`, `y`), as of
 * the last `rebuildGrid`: cells are from the rebuild, positions are read from `pool` now, and a
 * shouter killed since is skipped, so `fn` may kill the slot it is given. A hit test adds the shouter's own
 * radius (and the widest kind's, for the query) itself. Order: by cell, then by slot.
 */
export function forEachNear(
  grid: Grid,
  pool: EnemyPool,
  x: number,
  y: number,
  radius: number,
  fn: (slot: number) => void,
): void {
  if (!(radius >= 0)) return
  const r2 = radius * radius
  const col0 = cellCol(grid, x - radius)
  const col1 = cellCol(grid, x + radius)
  const row0 = cellRow(grid, y - radius)
  const row1 = cellRow(grid, y + radius)
  const { cols, cellStart, items } = grid
  for (let row = row0; row <= row1; row++) {
    for (let col = col0; col <= col1; col++) {
      const c = row * cols + col
      for (let k = cellStart[c]; k < cellStart[c + 1]; k++) {
        const i = items[k]
        if (pool.alive[i] === 0) continue // killed since the rebuild
        const dx = pool.x[i] - x
        const dy = pool.y[i] - y
        if (dx * dx + dy * dy <= r2) fn(i)
      }
    }
  }
}
