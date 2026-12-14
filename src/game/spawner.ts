// Where the crowd comes from and how it closes in. New shouters appear on a fixed rectangle around
// Hagy (seeded, at a rate per kind from the row of the crowd's table by minute the run is in, with
// that row's health, never above the cap), walk straight at him once per frame, and
// are pushed softly apart from neighbours in the same grid cell so they don't stack into one point.
// One left far behind is moved to the far side of the rectangle, ahead of him. Everything works in
// place on the pool's typed arrays; nothing is allocated per frame.

import { killEnemy, liveCount, spawnEnemy, type EnemyPool } from './enemies.ts'
import type { Grid } from './grid.ts'
import type { Rng } from './rng.ts'
import {
  CROWD_PUSH_NEIGHBOURS,
  CROWD_PUSH_RATE,
  ENEMY_KINDS,
  ENEMY_POOL_SIZE,
  ENEMY_TOUCH_OVERLAP,
  SPAWN_HEIGHT,
  SLOWED_SPEED,
  SPAWN_WIDTH,
  STRAGGLER_MARGIN,
  STREET_WAVES,
} from './tuning.ts'
import type { EnemyKindTuning, Ms, Wave } from './types.ts'
import type { WaveGrowth } from './waves.ts'
import { holdAtLines, type FlagLines } from './weapons/flag.ts'

/** The crowd's numbers, so places and later tasks can pass changed copies without touching `tuning.ts`. */
export interface CrowdTuning {
  /** The kinds table; a kind's place in it is the number the pool stores. */
  readonly kinds: readonly EnemyKindTuning[]
  /**
   * The crowd by the minute (waves.ts): each row's spawns per second of each kind, by place in
   * `kinds`, and its health scale. An empty table spawns nobody.
   */
  readonly waves: readonly Wave[]
  /** How the table keeps rising past its last row (extra time, waves.ts); `null`: it doesn't. */
  readonly growth: WaveGrowth | null
  /** The spawn rectangle around Hagy, in metres. */
  readonly spawnWidth: number
  readonly spawnHeight: number
  /** How far outside the rectangle a shouter must fall before it is moved to the far side. */
  readonly stragglerMargin: number
  /** Share of an overlap undone per second. */
  readonly pushRate: number
  /** Most later neighbours in its cell each shouter is pushed against per frame. */
  readonly pushNeighbours: number
  /** How far a shouter presses into Hagy before it stops walking. */
  readonly touchOverlap: number
  /** A slowed shouter (its `slow` ms left above 0) walks at this share of its speed. */
  readonly slowedSpeed: number
}

export const CROWD_TUNING: CrowdTuning = {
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
}

export interface Spawner {
  /**
   * Spawns owed per kind: each frame adds rate × time, and every whole one is a spawn. While the
   * crowd is at the cap it stops at 1, so a full crowd doesn't bank a flood for when room opens.
   */
  readonly owed: Float64Array
  /**
   * The slots the last `spawnCrowd` filled, in spawn order: `spawned[0..spawnedCount)` (events.ts
   * makes some of them elite). Refilled by every call.
   */
  readonly spawned: Int32Array
  spawnedCount: number
}

/** `capacity`: the enemy pool's slot count (no call can spawn more). */
export function createSpawner(kindCount: number, capacity: number = ENEMY_POOL_SIZE): Spawner {
  return { owed: new Float64Array(kindCount), spawned: new Int32Array(capacity), spawnedCount: 0 }
}

/**
 * Spawns what `dt` ms of row `wave` (its rates) owes on the rectangle around (`hx`, `hy`), kinds
 * in table order, while fewer than `cap` shouters are alive and the pool has room; each starts
 * with its kind's health times the row's `health`. Draws one number from `rng` per spawn (where on
 * the rectangle), so a seed and the same frame times replay exactly. Never kills anyone: a cap
 * lower than the live count only stops new spawns. Bosses don't come from here (bosses.ts). The
 * slots it filled are listed in `spawner.spawned` (in order, `spawnedCount` of them). The row's
 * rates are times `scale` (the VAR shrine's doubled crowd, events.ts; 1 otherwise).
 */
export function spawnCrowd(
  spawner: Spawner,
  pool: EnemyPool,
  rng: Rng,
  hx: number,
  hy: number,
  dt: Ms,
  cap: number,
  wave: Wave,
  tuning: CrowdTuning = CROWD_TUNING,
  scale: number = 1,
): void {
  const seconds = (Math.max(0, dt) / 1000) * Math.max(0, scale)
  const { owed, spawned } = spawner
  spawner.spawnedCount = 0
  const health = wave.health > 0 ? wave.health : 1
  for (let k = 0; k < owed.length; k++) {
    owed[k] += Math.max(0, wave.rates[k] ?? 0) * seconds
    while (owed[k] >= 1) {
      if (liveCount(pool) >= cap || pool.freeCount === 0) {
        owed[k] = 1
        break
      }
      const t = rng.next()
      const i = spawnEnemy(pool, k, hx + rimX(t, tuning), hy + rimY(t, tuning), tuning.kinds)
      pool.health[i] *= health
      if (spawner.spawnedCount < spawned.length) spawned[spawner.spawnedCount++] = i
      owed[k] -= 1
    }
  }
}

/**
 * A point on the rectangle's rim, relative to its centre, by `t` in [0, 1) going once around it at
 * an even pace: the top edge left to right, the right edge down, the bottom edge right to left, the
 * left edge up. (The street objects appear on it too, objects.ts.)
 */
export function rimX(t: number, tuning: CrowdTuning): number {
  const w = tuning.spawnWidth
  const h = tuning.spawnHeight
  const d = t * 2 * (w + h)
  if (d < w) return d - w / 2
  if (d < w + h) return w / 2
  if (d < 2 * w + h) return w / 2 - (d - w - h)
  return -w / 2
}

export function rimY(t: number, tuning: CrowdTuning): number {
  const w = tuning.spawnWidth
  const h = tuning.spawnHeight
  const d = t * 2 * (w + h)
  if (d < w) return -h / 2
  if (d < w + h) return d - w - h / 2
  if (d < 2 * w + h) return h / 2
  return h / 2 - (d - 2 * w - h)
}

/** The angle step for pulling apart two shouters on the very same point (the golden angle). */
const SPLIT_ANGLE = 2.399963229728653

/**
 * Moves the crowd for `dt` ms around Hagy at (`hx`, `hy`) with body radius `hagyRadius`:
 * 1. each shouter walks straight at him at its kind's speed (a share of it while slowed, the slow
 *    counting down), stopping once it presses into him; while `frozen` (the "חגי" calm) only bosses
 *    walk, everyone else stands still; one winding up a shout (shouts.ts) stands still too, and so
 *    does a stunned one (`stun`, a boss's twist); `stun` and `vulnerable` count down here; a
 *    guard (`guard`, a boss's guard ring) stands on its ring spot round its boss instead (also
 *    during the calm, so the ring keeps its shape), or walks as usual once its boss is gone; a
 *    static thing (`fixed`: the DJ's speakers) never moves at all; a marcher (`marchX`, `marchY`:
 *    a boss's marching line) walks straight along its march instead, through Hagy (slowed, stunned
 *    and frozen like anyone); one with a spot of its own (`goX`, `goY`: the lifeguard going back
 *    to his tower) walks there instead of at Hagy, stopping on it;
 * 2. shouters overlapping a neighbour in the same grid cell are pushed apart, softly (a static
 *    thing or a marcher doesn't give: its neighbour takes the whole push, so a line stays in step);
 *    then the offside flag's standing `lines` (weapons/flag.ts `holdAtLines`) put back every
 *    shouter but a boss that overlaps one, on its own side, so none crosses;
 * 3. one left far behind is moved to the far side of the spawn rectangle (never a guard or a
 *    static thing); a marcher instead leaves the pool (no token, no kill) once it is outside the
 *    rectangle heading away from Hagy, or as far out as a straggler (outrun).
 * The pushes use `grid` as last rebuilt (the frame before), so the caller rebuilds it after this,
 * and hits that frame see the crowd where it now stands.
 */
export function moveCrowd(
  pool: EnemyPool,
  grid: Grid,
  hx: number,
  hy: number,
  hagyRadius: number,
  dt: Ms,
  tuning: CrowdTuning = CROWD_TUNING,
  frozen: boolean = false,
  lines: FlagLines | null = null,
): void {
  const seconds = Math.max(0, dt) / 1000
  if (seconds === 0) return
  const { x, y, alive, kind, slow, shoutLeft, stun, vulnerable, guard, fixed, marchX, marchY, goX, goY } = pool
  const kinds = tuning.kinds

  // 1. Walk at Hagy (a twist's weak moment and stun count down whatever else holds it).
  let guarding = false
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0 || fixed[i] === 1) continue
    const stats = kinds[kind[i]]
    if (vulnerable[i] > 0) vulnerable[i] = Math.max(0, vulnerable[i] - dt)
    if (guard[i] > 0) {
      // Placed once every boss has walked (below).
      if (alive[guard[i] - 1] === 1) {
        guarding = true
        continue
      }
      guard[i] = 0
    }
    if (stun[i] > 0) {
      stun[i] = Math.max(0, stun[i] - dt)
      continue
    }
    if ((frozen && !stats.boss) || shoutLeft[i] > 0) continue
    let pace = 1
    if (slow[i] > 0) {
      pace = tuning.slowedSpeed
      slow[i] = Math.max(0, slow[i] - dt)
    }
    if (marchX[i] !== 0 || marchY[i] !== 0) {
      // A marcher: straight on, at its march's own speed.
      x[i] += marchX[i] * pace * seconds
      y[i] += marchY[i] * pace * seconds
      continue
    }
    const speed = stats.speed * pace
    // Walking to a spot of its own (a boss's twist), or at Hagy until it touches him.
    const going = goX[i] === goX[i]
    const dx = (going ? goX[i] : hx) - x[i]
    const dy = (going ? goY[i] : hy) - y[i]
    const d = Math.sqrt(dx * dx + dy * dy)
    const gap = going ? d : d - (hagyRadius + stats.radius - tuning.touchOverlap)
    if (gap <= 0) continue
    const s = Math.min(speed * seconds, gap) / d
    x[i] += dx * s
    y[i] += dy * s
  }

  // Guards onto their ring spots round their bosses, where those now stand.
  if (guarding) {
    const { guardAngle, guardRadius } = pool
    for (let i = 0; i < pool.capacity; i++) {
      if (alive[i] === 0 || guard[i] === 0 || fixed[i] === 1) continue
      const g = guard[i] - 1
      x[i] = x[g] + Math.cos(guardAngle[i]) * guardRadius[i]
      y[i] = y[g] + Math.sin(guardAngle[i]) * guardRadius[i]
    }
  }

  // 2. Push apart neighbours in the same cell: each of a pair takes half of the share undone.
  const share = 0.5 * Math.min(1, tuning.pushRate * seconds)
  const { cellStart, items } = grid
  const cells = grid.cols * grid.rows
  for (let c = 0; c < cells; c++) {
    const end = cellStart[c + 1]
    for (let a = cellStart[c]; a < end; a++) {
      const i = items[a]
      if (alive[i] === 0) continue
      const ri = kinds[kind[i]].radius
      const last = Math.min(end, a + 1 + tuning.pushNeighbours)
      for (let b = a + 1; b < last; b++) {
        const j = items[b]
        if (alive[j] === 0) continue
        const reach = ri + kinds[kind[j]].radius
        let dx = x[j] - x[i]
        let dy = y[j] - y[i]
        const d2 = dx * dx + dy * dy
        if (d2 >= reach * reach) continue
        const d = Math.sqrt(d2)
        if (d > 1e-9) {
          dx /= d
          dy /= d
        } else {
          // On the very same point: split along an angle fixed by the slots, so it replays.
          const angle = (i * 7 + j) * SPLIT_ANGLE
          dx = Math.cos(angle)
          dy = Math.sin(angle)
        }
        // A static thing or a marcher stays put: the other takes both halves.
        const firmI = fixed[i] === 1 || marchX[i] !== 0 || marchY[i] !== 0
        const firmJ = fixed[j] === 1 || marchX[j] !== 0 || marchY[j] !== 0
        if (firmI && firmJ) continue
        const push = (reach - d) * share * (firmI || firmJ ? 2 : 1)
        if (!firmI) {
          x[i] -= dx * push
          y[i] -= dy * push
        }
        if (!firmJ) {
          x[j] += dx * push
          y[j] += dy * push
        }
      }
    }
  }

  // The offside flag's lines hold whoever reached one (after the pushes, so no push carries one over).
  if (lines !== null) holdAtLines(lines, pool, grid, kinds)

  // 3. Stragglers to the far side, keeping their place along that side.
  const halfW = tuning.spawnWidth / 2
  const halfH = tuning.spawnHeight / 2
  const farX = halfW + tuning.stragglerMargin
  const farY = halfH + tuning.stragglerMargin
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0 || guard[i] > 0 || fixed[i] === 1) continue
    const dx = x[i] - hx
    const dy = y[i] - hy
    const outX = dx > farX || dx < -farX
    const outY = dy > farY || dy < -farY
    if (marchX[i] !== 0 || marchY[i] !== 0) {
      // A marcher past the rectangle on its way out (or left far behind) is gone.
      const outside = dx > halfW || dx < -halfW || dy > halfH || dy < -halfH
      if (outX || outY || (outside && dx * marchX[i] + dy * marchY[i] > 0)) killEnemy(pool, i)
      continue
    }
    if (!outX && !outY) continue
    x[i] = hx + (outX ? (dx > 0 ? -halfW : halfW) : dx < -halfW ? -halfW : dx > halfW ? halfW : dx)
    y[i] = hy + (outY ? (dy > 0 ? -halfH : halfH) : dy < -halfH ? -halfH : dy > halfH ? halfH : dy)
  }
}
