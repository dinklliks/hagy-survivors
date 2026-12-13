import { describe, expect, it } from 'vitest'
import { createEnemyPool, liveCount, spawnEnemy, type EnemyPool } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { createRng } from '../src/game/rng.ts'
import { RUN_CONFIG, createRun, runDigest, step, type Run, type RunLimits } from '../src/game/run.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { CROWD_TUNING, createSpawner, moveCrowd, spawnCrowd, type CrowdTuning } from '../src/game/spawner.ts'
import {
  CROWD_PUSH_NEIGHBOURS,
  CROWD_PUSH_RATE,
  ENEMY_KINDS,
  ENEMY_TOUCH_OVERLAP,
  GRID_HEIGHT,
  GRID_WIDTH,
  SLOWED_SPEED,
  SPAWN_HEIGHT,
  SPAWN_WIDTH,
  STRAGGLER_MARGIN,
  STREET_WAVES,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, InputAction, Ms, Wave } from '../src/game/types.ts'

const HAGY_R = 0.45
const move = (x: number, y: number): InputAction => ({ type: 'move', vector: { x, y } })
const cap = (enemyCap: number): RunLimits => ({ enemyCap })

/** Kinds that stand still, for tests of spawning and pushing alone. */
const STILL: readonly EnemyKindTuning[] = ENEMY_KINDS.map((k) => ({ ...k, speed: 0 }))

/** One row of the crowd's table, from the start, with the given rates (and health scale). */
function flat(rates: readonly number[], health: number = 1): Wave {
  return { from: 0, rates, health }
}

function tuning(changes: Partial<CrowdTuning>): CrowdTuning {
  return { ...CROWD_TUNING, ...changes }
}

/**
 * A run with the given crowd changes and no weapons, so nobody in the crowd is carded. Hagy can't
 * fall (with nothing to fight back he would in under half a minute, and a run that is over stops
 * advancing), so these runs go on as long as a test steps them.
 */
function runWith(seed: number, crowd: Partial<CrowdTuning> = {}): Run {
  return createRun(seed, {
    ...RUN_CONFIG,
    hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
    crowd: tuning(crowd),
    startWeapons: [],
  })
}

function frames(run: Run, count: number, dt: Ms, limits: RunLimits): void {
  for (let i = 0; i < count; i++) step(run, dt, [], limits)
}

function liveSlots(pool: EnemyPool): number[] {
  const out: number[] = []
  for (let i = 0; i < pool.capacity; i++) if (pool.alive[i] === 1) out.push(i)
  return out
}

describe('the crowd tuning', () => {
  it('reads tuning.ts', () => {
    expect(CROWD_TUNING).toEqual({
      kinds: ENEMY_KINDS,
      waves: STREET_WAVES,
      growth: null,
      spawnWidth: SPAWN_WIDTH,
      spawnHeight: SPAWN_HEIGHT,
      stragglerMargin: STRAGGLER_MARGIN,
      pushRate: CROWD_PUSH_RATE,
      pushNeighbours: CROWD_PUSH_NEIGHBOURS,
      touchOverlap: ENEMY_TOUCH_OVERLAP,
      slowedSpeed: SLOWED_SPEED,
    })
    for (const row of STREET_WAVES) expect(row.rates.length).toBeLessThanOrEqual(ENEMY_KINDS.length)
  })

  it('a straggler is moved before it leaves the grid’s window', () => {
    expect(SPAWN_WIDTH / 2 + STRAGGLER_MARGIN).toBeLessThan(GRID_WIDTH / 2)
    expect(SPAWN_HEIGHT / 2 + STRAGGLER_MARGIN).toBeLessThan(GRID_HEIGHT / 2)
  })
})

describe('spawnCrowd', () => {
  it('spawns each kind at its rate', () => {
    const pool = createEnemyPool(100)
    const spawner = createSpawner(3)
    const rng = createRng(1)
    const t = tuning({ kinds: STILL })
    for (let i = 0; i < 500; i++) spawnCrowd(spawner, pool, rng, 0, 0, 20, 1000, flat([2, 0.5, 0]), t) // 10 s
    const byKind = [0, 0, 0]
    for (const i of liveSlots(pool)) byKind[pool.kind[i]]++
    expect(byKind[0]).toBeGreaterThanOrEqual(19)
    expect(byKind[0]).toBeLessThanOrEqual(20)
    expect(byKind[1]).toBeGreaterThanOrEqual(4)
    expect(byKind[1]).toBeLessThanOrEqual(5)
    expect(byKind[2]).toBe(0)
  })

  it('puts every shouter on the rectangle’s rim around Hagy', () => {
    const pool = createEnemyPool(200)
    const spawner = createSpawner(3)
    const rng = createRng(9)
    const hx = 3.7
    const hy = -12.2
    for (let i = 0; i < 100; i++) spawnCrowd(spawner, pool, rng, hx, hy, 50, 1000, flat([20, 10, 5]))
    const halfW = SPAWN_WIDTH / 2
    const halfH = SPAWN_HEIGHT / 2
    const sides = new Set<string>()
    for (const i of liveSlots(pool)) {
      const dx = pool.x[i] - hx
      const dy = pool.y[i] - hy
      expect(Math.abs(dx)).toBeLessThanOrEqual(halfW + 1e-9)
      expect(Math.abs(dy)).toBeLessThanOrEqual(halfH + 1e-9)
      const onSide = Math.abs(Math.abs(dx) - halfW) < 1e-9
      const onEnd = Math.abs(Math.abs(dy) - halfH) < 1e-9
      expect(onSide || onEnd).toBe(true)
      sides.add(onSide ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top')
    }
    expect(sides.size).toBe(4)
  })

  it('never goes above the cap, and doesn’t bank spawns while at it', () => {
    const pool = createEnemyPool(100)
    const spawner = createSpawner(3)
    const rng = createRng(2)
    const t = tuning({ kinds: STILL })
    const row = flat([5, 5, 5])
    for (let i = 0; i < 1000; i++) {
      spawnCrowd(spawner, pool, rng, 0, 0, 50, 30, row, t)
      expect(liveCount(pool)).toBeLessThanOrEqual(30)
    }
    expect(liveCount(pool)).toBe(30)
    // 50 s at the cap, then room for everyone: at most one of each kind arrives at once.
    spawnCrowd(spawner, pool, rng, 0, 0, 1, 1000, row, t)
    expect(liveCount(pool)).toBeLessThanOrEqual(33)
  })

  it('a cap above the pool’s size stops at the pool’s size', () => {
    const pool = createEnemyPool(10)
    const spawner = createSpawner(3)
    const rng = createRng(3)
    for (let i = 0; i < 100; i++) spawnCrowd(spawner, pool, rng, 0, 0, 50, 1000, flat([10, 10, 10]))
    expect(liveCount(pool)).toBe(10)
  })

  it('starts each shouter with its kind’s health times the row’s', () => {
    const pool = createEnemyPool(100)
    const spawner = createSpawner(3)
    const rng = createRng(4)
    for (let i = 0; i < 100; i++) spawnCrowd(spawner, pool, rng, 0, 0, 50, 1000, flat([2, 2, 2], 1.5))
    const live = liveSlots(pool)
    expect(live.length).toBeGreaterThan(20)
    for (const i of live) expect(pool.health[i]).toBeCloseTo(ENEMY_KINDS[pool.kind[i]].health * 1.5, 9)
  })

  it('an empty row spawns nobody, and a boss never comes from the table', () => {
    const pool = createEnemyPool(100)
    const spawner = createSpawner(ENEMY_KINDS.length)
    const rng = createRng(5)
    for (let i = 0; i < 200; i++) spawnCrowd(spawner, pool, rng, 0, 0, 50, 1000, flat([]))
    expect(liveCount(pool)).toBe(0)
    for (let i = 0; i < 200; i++) spawnCrowd(spawner, pool, rng, 0, 0, 50, 1000, STREET_WAVES[STREET_WAVES.length - 1])
    expect(liveCount(pool)).toBeGreaterThan(0)
    for (const i of liveSlots(pool)) expect(ENEMY_KINDS[pool.kind[i]].boss).toBe(false)
  })
})

describe('moveCrowd: walking at Hagy', () => {
  it('walks straight at him at the kind’s speed', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const i = spawnEnemy(pool, 0, 6, 8) // 10 m away
    moveCrowd(pool, grid, 0, 0, HAGY_R, 1000)
    const d = Math.hypot(pool.x[i], pool.y[i])
    expect(d).toBeCloseTo(10 - ENEMY_KINDS[0].speed, 10)
    expect(pool.x[i] / pool.y[i]).toBeCloseTo(6 / 8, 10)
  })

  it('stops pressing into him, never walking through', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const i = spawnEnemy(pool, 0, 1.5, 0)
    for (let f = 0; f < 50; f++) moveCrowd(pool, grid, 0, 0, HAGY_R, 50)
    const touch = HAGY_R + ENEMY_KINDS[0].radius
    expect(pool.x[i]).toBeCloseTo(touch - ENEMY_TOUCH_OVERLAP, 10)
    expect(pool.x[i]).toBeLessThan(touch)
    expect(pool.y[i]).toBe(0)
  })

  it('does nothing on a 0 ms frame', () => {
    const pool = createEnemyPool(4)
    const i = spawnEnemy(pool, 0, 3, 3)
    moveCrowd(pool, createGrid(4), 0, 0, HAGY_R, 0)
    expect([pool.x[i], pool.y[i]]).toEqual([3, 3])
  })
})

describe('moveCrowd: the push apart', () => {
  it('pulls apart two shouters on the very same point in the same cell', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const t = tuning({ kinds: STILL })
    const a = spawnEnemy(pool, 0, 5.1, 5.1, STILL)
    const b = spawnEnemy(pool, 0, 5.1, 5.1, STILL)
    rebuildGrid(grid, pool, 0, 0)
    expect(grid.cellOf[a]).toBe(grid.cellOf[b])
    for (let f = 0; f < 120; f++) {
      moveCrowd(pool, grid, 0, 0, HAGY_R, 16, t)
      rebuildGrid(grid, pool, 0, 0)
    }
    const d = Math.hypot(pool.x[a] - pool.x[b], pool.y[a] - pool.y[b])
    expect(d).toBeGreaterThan(2 * STILL[0].radius * 0.9)
    // Each moved half the way: the middle stays put.
    expect((pool.x[a] + pool.x[b]) / 2).toBeCloseTo(5.1, 10)
    expect((pool.y[a] + pool.y[b]) / 2).toBeCloseTo(5.1, 10)
  })

  it('is soft: one frame undoes only part of an overlap', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const t = tuning({ kinds: STILL })
    const a = spawnEnemy(pool, 0, 5.1, 5.1, STILL)
    const b = spawnEnemy(pool, 0, 5.3, 5.1, STILL)
    rebuildGrid(grid, pool, 0, 0)
    moveCrowd(pool, grid, 0, 0, HAGY_R, 16, t)
    const d = pool.x[b] - pool.x[a]
    expect(d).toBeGreaterThan(0.2)
    expect(d).toBeLessThan(2 * STILL[0].radius)
  })

  it('leaves alone shouters that don’t overlap', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const a = spawnEnemy(pool, 0, 4.1, 4.1, STILL)
    const b = spawnEnemy(pool, 0, 5.9, 4.1, STILL)
    rebuildGrid(grid, pool, 0, 0)
    moveCrowd(pool, grid, 0, 0, HAGY_R, 16, tuning({ kinds: STILL }))
    expect([pool.x[a], pool.x[b]]).toEqual([4.1, 5.9])
  })

  it('a crowd walking at Hagy doesn’t stack into one point', () => {
    /** Distances from Hagy after 90 s of kids walking at him (the cap is reached at 50 s). */
    function crowd(pushRate: number): number[] {
      const run = runWith(4, { waves: [flat([6, 0, 0])], pushRate })
      frames(run, 90 * 30, 1000 / 30, cap(300)) // Hagy standing
      const e = run.enemies
      return liveSlots(e).map((i) => Math.hypot(e.x[i] - run.hagy.x, e.y[i] - run.hagy.y))
    }
    const touch = HAGY_R + ENEMY_KINDS[0].radius - ENEMY_TOUCH_OVERLAP

    // Without the push, everyone ends pressed on the same thin ring around him.
    const packed = crowd(0)
    expect(packed.length).toBe(300)
    for (const d of packed) expect(d).toBeLessThanOrEqual(touch + 1e-9)

    // With it, the crowd spreads out off that ring: most of it stands clear of him, and its outer
    // part reaches past twice the ring. The push is soft and only within a grid cell, so a crowd
    // that keeps walking in squeezes (bodies overlap); it doesn't pack like hard discs would.
    const spread = crowd(CROWD_PUSH_RATE).sort((p, q) => p - q)
    expect(spread.length).toBe(300)
    expect(spread[150]).toBeGreaterThan(touch + 0.15)
    expect(spread[270]).toBeGreaterThan(2 * touch)
  })
})

describe('moveCrowd: stragglers', () => {
  const halfW = SPAWN_WIDTH / 2
  const halfH = SPAWN_HEIGHT / 2

  it('moves one left far behind to the far side, keeping its place along it', () => {
    const pool = createEnemyPool(4)
    const grid = createGrid(4)
    const t = tuning({ kinds: STILL })
    const hx = 10
    const hy = -4
    const right = spawnEnemy(pool, 0, hx + halfW + STRAGGLER_MARGIN + 1, hy + 2, STILL)
    const below = spawnEnemy(pool, 0, hx - 3, hy + halfH + STRAGGLER_MARGIN + 0.5, STILL)
    const corner = spawnEnemy(pool, 0, hx - 40, hy - 40, STILL)
    const near = spawnEnemy(pool, 0, hx + halfW + STRAGGLER_MARGIN - 0.5, hy, STILL)
    moveCrowd(pool, grid, hx, hy, HAGY_R, 16, t)
    expect([pool.x[right], pool.y[right]]).toEqual([hx - halfW, hy + 2])
    expect([pool.x[below], pool.y[below]]).toEqual([hx - 3, hy - halfH])
    expect([pool.x[corner], pool.y[corner]]).toEqual([hx + halfW, hy + halfH])
    expect(pool.x[near]).toBe(hx + halfW + STRAGGLER_MARGIN - 0.5) // not far enough yet
  })

  it('a shouter walking Hagy can outrun stays near him', () => {
    const run = runWith(5, { waves: [flat([0, 0, 2])] }) // megaphone people, slower than Hagy
    step(run, 16, [move(1, 0)], cap(300))
    for (let f = 0; f < 60 * 60; f++) {
      step(run, 1000 / 60, [], cap(300))
      const e = run.enemies
      for (let i = 0; i < e.capacity; i++) {
        if (e.alive[i] === 0) continue
        expect(Math.abs(e.x[i] - run.hagy.x)).toBeLessThanOrEqual(halfW + STRAGGLER_MARGIN + 1e-9)
        expect(Math.abs(e.y[i] - run.hagy.y)).toBeLessThanOrEqual(halfH + STRAGGLER_MARGIN + 1e-9)
      }
    }
    expect(run.hagy.x).toBeGreaterThan(200)
    expect(liveCount(run.enemies)).toBeGreaterThan(100)
  })
})

describe('the crowd in a run', () => {
  it('starts empty and arrives over time', () => {
    const run = runWith(1)
    expect(liveCount(run.enemies)).toBe(0)
    frames(run, 300, 20, cap(300)) // 6 s
    expect(liveCount(run.enemies)).toBeGreaterThan(5)
  })

  it('the cap holds every frame', () => {
    const run = runWith(2, { waves: [flat([10, 5, 3])] })
    for (let f = 0; f < 3000; f++) {
      step(run, 20, [], cap(120))
      expect(liveCount(run.enemies)).toBeLessThanOrEqual(120)
    }
    expect(liveCount(run.enemies)).toBe(120)
  })

  it('a lower cap mid-run removes nobody, and only stops new spawns', () => {
    const run = runWith(3, { waves: [flat([10, 5, 3])] })
    frames(run, 500, 20, cap(300)) // 10 s: well over 100
    const before = liveCount(run.enemies)
    expect(before).toBeGreaterThan(100)
    const slots = liveSlots(run.enemies)

    frames(run, 500, 20, cap(50))
    expect(liveCount(run.enemies)).toBe(before)
    expect(liveSlots(run.enemies)).toEqual(slots)

    frames(run, 50, 20, cap(300))
    expect(liveCount(run.enemies)).toBeGreaterThan(before)
  })

  it('a seeded minute repeats exactly', () => {
    /** A minute of uneven frames and a turning stick, both from their own seed. */
    function minute(seed: number): Run {
      const run = runWith(seed)
      const script = createRng(77)
      // A run that is over never advances again: stop there rather than loop forever.
      while (run.elapsed < 60_000 && run.result === null) {
        const input: InputAction[] = []
        if (script.chance(0.05)) input.push(move(script.range(-1, 1), script.range(-1, 1)))
        step(run, script.range(8, 55), input, cap(300))
      }
      expect(run.result).toBeNull()
      return run
    }
    const a = minute(11)
    const b = minute(11)
    expect(liveCount(a.enemies)).toBeGreaterThan(50)
    expect(runDigest(a)).toBe(runDigest(b))
    expect(runDigest(minute(12))).not.toBe(runDigest(a))
  })

  it('the grid is rebuilt after the crowd moves, so it matches where they stand', () => {
    const run = runWith(6)
    frames(run, 500, 20, cap(300))
    const e = run.enemies
    const g = run.grid
    for (const i of liveSlots(e)) {
      const col = Math.min(g.cols - 1, Math.max(0, Math.floor((e.x[i] - g.originX) / g.cell)))
      const row = Math.min(g.rows - 1, Math.max(0, Math.floor((e.y[i] - g.originY) / g.cell)))
      expect(g.cellOf[i]).toBe(row * g.cols + col)
    }
  })
})
