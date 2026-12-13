// The offside flag, "דגל נבדל": the linesman's flag goes up and a white line is drawn across the
// street. Every cooldown, while a shouter is within the flag's range, it plants a line across
// Hagy's facing, its middle `ahead` metres in front of him, the level's `length` long, standing for
// the level's `life`. With nothing that close it waits, ready.
//
// A line is a wall to the crowd: `moveCrowd` (spawner.ts) calls `holdAtLines` after its walk and
// pushes, and every shouter whose body overlaps a standing line (its centre closer to the segment
// than its radius plus `band`) is put back on the side its centre is on, at that distance. A
// shouter walking at Hagy from beyond the line stops against it (or slides along it and round an
// end); one already on Hagy's side when it was planted is never trapped, it is held on his side.
// Nothing moves a body's width in one sub-step, so no one steps over. Bosses walk through (a boss
// fight stays a fight), and so do a boss's guards (held on their ring) and the static things.
//
// Touching it hurts: every `tick` ms (the first as it is planted) every shouter whose body is
// within `touch` of the wall, bosses and static things included, takes the line's damage. The
// lines live in a small fixed pool on the run (no objects during a run); a plant with none free
// takes the place of the line closest to its end.
//
// With the "amount" passive a plant makes more lines (`def.lines`), evenly round Hagy (the first
// ahead, a second straight behind him, ...). With duration each line stands longer.
//
// Evolved (with armour), it's "קו נבדל": at each spot two longer, harder lines crossing square (an
// X across his facing), so a shouter walking at him meets an arm and slides out along it.

import type { EnemyPool } from '../enemies.ts'
import { forEachNear, type Grid } from '../grid.ts'
import { weaponHit, type StepHits } from '../hits.ts'
import type { Run } from '../run.ts'
import { FLAG_LINE_POOL } from '../tuning.ts'
import type { EnemyKindTuning, FlagLevel, KillsEvent, Ms } from '../types.ts'
import type { FlagDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/**
 * The lines, by slot. Slot `k` stands while `alive[k]` is 1; a free slot's entries are stale. Loops
 * go over the slots in order, so a seeded run replays the same way.
 */
export interface FlagLines {
  readonly capacity: number
  /** The line's middle, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** The unit vector along the line (from its middle toward the end with the flag). */
  readonly ux: Float64Array
  readonly uy: Float64Array
  /** Half its length, in metres. */
  readonly half: Float64Array
  /** Half its thickness as a wall, in metres (a body is held its radius plus this off the line). */
  readonly band: Float64Array
  /** ms it still stands. */
  readonly life: Float64Array
  /** ms it stood for when planted (the drawing fades it in and out by it). */
  readonly full: Float64Array
  /** ms to its next touch tick (0 or less: due). */
  readonly tick: Float64Array
  /** A touch tick's damage. */
  readonly damage: Float64Array
  /** 1 for "קו נבדל"'s crossing lines (drawn in its colours). */
  readonly crossed: Uint8Array
  readonly alive: Uint8Array
}

/** An empty pool of `capacity` lines. */
export function createFlagLines(capacity: number = FLAG_LINE_POOL): FlagLines {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    ux: new Float64Array(capacity),
    uy: new Float64Array(capacity),
    half: new Float64Array(capacity),
    band: new Float64Array(capacity),
    life: new Float64Array(capacity),
    full: new Float64Array(capacity),
    tick: new Float64Array(capacity),
    damage: new Float64Array(capacity),
    crossed: new Uint8Array(capacity),
    alive: new Uint8Array(capacity),
  }
}

/** How many lines stand. */
export function liveLines(lines: FlagLines): number {
  let n = 0
  for (let k = 0; k < lines.capacity; k++) n += lines.alive[k]
  return n
}

/**
 * Plants a line with its middle at (`x`, `y`), along the angle `angle` (radians), `length` metres
 * long, a wall `band` metres either side, standing `life` ms, hurting `damage` a touch tick (the
 * first one due at once). It takes the
 * lowest free slot, or with none free the line closest to its end (the lowest slot of equals).
 * Returns its slot, or -1 for a pool of no slots.
 */
export function startLine(
  lines: FlagLines,
  x: number,
  y: number,
  angle: number,
  length: number,
  band: number,
  life: Ms,
  damage: number,
  crossed: boolean = false,
): number {
  let k = -1
  for (let s = 0; s < lines.capacity; s++) {
    if (lines.alive[s] === 0) {
      k = s
      break
    }
    if (k < 0 || lines.life[s] < lines.life[k]) k = s
  }
  if (k < 0) return -1
  lines.alive[k] = 1
  lines.x[k] = x
  lines.y[k] = y
  lines.ux[k] = Math.cos(angle)
  lines.uy[k] = Math.sin(angle)
  lines.half[k] = length / 2
  lines.band[k] = band
  lines.life[k] = life
  lines.full[k] = life
  lines.tick[k] = 0
  lines.damage[k] = damage
  lines.crossed[k] = crossed ? 1 : 0
  return k
}

/**
 * The spots one plant uses: `def.lines` of them evenly round Hagy, the first `def.ahead` metres
 * along his facing. Calls `at(x, y, facing)` for each, `facing` the spot's angle from him.
 */
function forEachSpot(run: Run, def: FlagDef, at: (x: number, y: number, facing: number) => void): void {
  const { hagy } = run
  const base = Math.atan2(hagy.faceY, hagy.faceX)
  const n = Math.max(1, Math.floor(def.lines))
  for (let s = 0; s < n; s++) {
    const facing = base + (s * Math.PI * 2) / n
    at(hagy.x + Math.cos(facing) * def.ahead, hagy.y + Math.sin(facing) * def.ahead, facing)
  }
}

/**
 * Plants the flag's lines for `level` (one across Hagy's facing, `def.ahead` in front of him, and
 * one more per "amount" round him), if some shouter is within `def.targetRange`. Returns whether it
 * planted.
 */
export function plantFlag(run: Run, def: FlagDef, level: FlagLevel): boolean {
  if (nearestShouter(run.enemies, run.hagy.x, run.hagy.y, def.targetRange) < 0) return false
  forEachSpot(run, def, (x, y, facing) => {
    startLine(run.flags, x, y, facing + Math.PI / 2, level.length, def.band, level.life, level.damage)
  })
  return true
}

/**
 * Plants "קו נבדל" at the same spots: two lines crossing at each, `def.offside.angle` apart and
 * evenly either side of the plain line, each the top level's length times its scale, standing the
 * level's life and hurting its damage. Returns whether it planted (a shouter within range).
 */
export function plantOffside(run: Run, def: FlagDef, level: FlagLevel): boolean {
  if (nearestShouter(run.enemies, run.hagy.x, run.hagy.y, def.targetRange) < 0) return false
  const { offside } = def
  const length = level.length * offside.lengthScale
  forEachSpot(run, def, (x, y, facing) => {
    const across = facing + Math.PI / 2
    startLine(run.flags, x, y, across - offside.angle / 2, length, def.band, level.life, offside.damage, true)
    startLine(run.flags, x, y, across + offside.angle / 2, length, def.band, level.life, offside.damage, true)
  })
  return true
}

/** The widest body among `kinds`, in metres. */
function widest(kinds: readonly EnemyKindTuning[]): number {
  let w = 0
  for (const k of kinds) w = Math.max(w, k.radius)
  return w
}

/**
 * Extra metres on every grid search round a line: the grid is the one last rebuilt, and a shouter
 * may have walked a little out of the cell it is listed in since.
 */
const GRID_SLACK = 0.5

// The line being worked on, set before each `forEachNear`, so the callbacks are made once and a
// frame creates no closures.
let atLines: FlagLines | null = null
let atLine = 0
let atPool: EnemyPool | null = null
let atKinds: readonly EnemyKindTuning[] = []
/** Added to the line's band: 0 for the wall, the touch slack for a tick. */
let atSlack = 0
let atKills: KillsEvent | null = null
let atHits: StepHits | null = null

// `nearest`'s answer, kept here so it returns three numbers without making an object.
let nearT = 0
let nearDx = 0
let nearDy = 0

/**
 * From line `k`'s nearest point to (`px`, `py`): sets `nearT` (how far along it, from its middle)
 * and `nearDx`, `nearDy` (from that point to the body).
 */
function nearest(lines: FlagLines, k: number, px: number, py: number): void {
  const rx = px - lines.x[k]
  const ry = py - lines.y[k]
  const half = lines.half[k]
  const t = Math.max(-half, Math.min(half, rx * lines.ux[k] + ry * lines.uy[k]))
  nearT = t
  nearDx = rx - lines.ux[k] * t
  nearDy = ry - lines.uy[k] * t
}

function hold(e: number): void {
  const pool = atPool!
  const lines = atLines!
  const k = atLine
  const kind = atKinds[pool.kind[e]]
  if (kind.boss || pool.fixed[e] === 1 || pool.guard[e] > 0) return
  nearest(lines, k, pool.x[e], pool.y[e])
  const reach = kind.radius + lines.band[k]
  const d2 = nearDx * nearDx + nearDy * nearDy
  if (d2 >= reach * reach) return
  const d = Math.sqrt(d2)
  let nx: number
  let ny: number
  if (d > 1e-9) {
    nx = nearDx / d
    ny = nearDy / d
  } else {
    // Right on the line: off it to one fixed side, so it replays.
    nx = -lines.uy[k]
    ny = lines.ux[k]
  }
  pool.x[e] = lines.x[k] + lines.ux[k] * nearT + nx * reach
  pool.y[e] = lines.y[k] + lines.uy[k] * nearT + ny * reach
}

/**
 * Keeps the crowd off every standing line (`moveCrowd` calls it after the walk and the pushes):
 * each shouter, not a boss, a boss's guard or a static thing, whose body overlaps a line (centre
 * closer to the segment than its radius plus the line's `band`) is put back at that distance on
 * the side its centre is on (round the end, past an end). Uses `grid` as last rebuilt.
 */
export function holdAtLines(lines: FlagLines, pool: EnemyPool, grid: Grid, kinds: readonly EnemyKindTuning[]): void {
  if (liveLines(lines) === 0) return
  const far = widest(kinds) + GRID_SLACK
  atLines = lines
  atPool = pool
  atKinds = kinds
  for (let k = 0; k < lines.capacity; k++) {
    if (lines.alive[k] === 0) continue
    atLine = k
    forEachNear(grid, pool, lines.x[k], lines.y[k], lines.half[k] + lines.band[k] + far, hold)
  }
  atLines = null
  atPool = null
}

function touch(e: number): void {
  const pool = atPool!
  const lines = atLines!
  const k = atLine
  const reach = atKinds[pool.kind[e]].radius + lines.band[k] + atSlack
  nearest(lines, k, pool.x[e], pool.y[e])
  if (nearDx * nearDx + nearDy * nearDy > reach * reach) return
  weaponHit(pool, e, lines.damage[k], atKills!, atHits!)
}

/**
 * The lines' turn (after the weapons planted): each one's life counts down by `ms` (one at 0 is
 * gone), and on each line's tick (every `def.tick` ms) every body within its band plus `def.touch`
 * of it (bosses and static things too) takes its damage. Reads the grid as rebuilt this frame.
 */
export function stepFlagLines(
  lines: FlagLines,
  pool: EnemyPool,
  grid: Grid,
  kinds: readonly EnemyKindTuning[],
  def: FlagDef,
  ms: Ms,
  kills: KillsEvent,
  hits: StepHits,
): void {
  let far = -1
  for (let k = 0; k < lines.capacity; k++) {
    if (lines.alive[k] === 0) continue
    lines.life[k] -= ms
    if (lines.life[k] <= 0) {
      lines.alive[k] = 0
      continue
    }
    lines.tick[k] -= ms
    if (lines.tick[k] > 0) continue
    lines.tick[k] = Math.max(0, lines.tick[k] + def.tick)
    if (far < 0) {
      far = widest(kinds) + def.touch
      atLines = lines
      atPool = pool
      atKinds = kinds
      atSlack = def.touch
      atKills = kills
      atHits = hits
    }
    atLine = k
    forEachNear(grid, pool, lines.x[k], lines.y[k], lines.half[k] + lines.band[k] + far, touch)
  }
  atLines = null
  atPool = null
  atKills = null
  atHits = null
}
