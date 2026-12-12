// The VAR beam: a line from Hagy that sweeps an arc across the nearest shouter, like the review
// camera panning over the play. It fires at the nearest shouter within the level's length; with no
// shouter that close, at the nearest street object that close (objects.ts), so an empty street
// still breaks them; with neither, it waits, ready. One sweep turns through the level's `arc`,
// centred on the target, in `sweep` ms; each sweep turns the other way from the last. The line
// starts at Hagy as he stands each step (it goes where he goes), and every shouter whose body its
// strip (`width` wide) passes over is hit once a sweep. Every street object it passes over is
// marked to break (objects.ts `markInSweep`).
//
// The hit test covers the whole slice of arc the line turned through this step, not only where it
// stopped, so a fast sweep on a long frame can't skip anyone. The beam lives on the run (one, as
// only one VAR is held); nothing here allocates per frame.

import { damageEnemy, type EnemyPool } from '../enemies.ts'
import { forEachNear } from '../grid.ts'
import { markInSweep, nearestObject } from '../objects.ts'
import type { Run } from '../run.ts'
import { ENEMY_POOL_SIZE } from '../tuning.ts'
import type { EnemyKindTuning, KillsEvent, Ms, VarLevel } from '../types.ts'
import type { VarDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/** The beam a run holds: its sweep while one is on, and which way the next one turns. */
export interface VarBeam {
  /** A sweep is on. */
  active: boolean
  /** The line's angle when the sweep began, in radians (atan2: +x is 0, +y, down the screen, π/2). */
  from: number
  /** The angle the whole sweep turns through, signed (its sign is the way it turns). */
  span: number
  /** The line's angle now. */
  angle: number
  /** ms since the sweep began, up to `sweep`. */
  age: Ms
  /** How long the whole sweep takes, in ms. */
  sweep: Ms
  /** The line's reach from Hagy's centre, in metres. */
  length: number
  /** Half the line's width as a hit, in metres. */
  half: number
  damage: number
  /** +1 or -1: the way the next sweep turns. */
  dir: number
  /** Enemy slots the beam keeps a flag for (the enemy pool's capacity). */
  readonly enemySlots: number
  /** Enemy slot `e` has been hit by this sweep when `hit[e]` is 1. */
  readonly hit: Uint8Array
}

/** A beam with no sweep on, for an enemy pool of `enemySlots` slots. */
export function createVarBeam(enemySlots: number = ENEMY_POOL_SIZE): VarBeam {
  return {
    active: false,
    from: 0,
    span: 0,
    angle: 0,
    age: 0,
    sweep: 0,
    length: 0,
    half: 0,
    damage: 0,
    dir: 1,
    enemySlots,
    hit: new Uint8Array(enemySlots),
  }
}

/**
 * Whether a body of radius `body` at (`dx`, `dy`) from the line's start is touched by a line
 * `length` long and `half` * 2 wide turning from angle `from` through `span` radians (signed). A body
 * on the start itself always is; one past the line's reach never is. The ends of the slice are
 * widened by the angle the body and the strip's half-width take up at that distance.
 */
export function sweepTouches(
  dx: number,
  dy: number,
  body: number,
  from: number,
  span: number,
  length: number,
  half: number,
): boolean {
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d - body > length) return false
  const reach = body + half
  if (d <= reach) return true
  const pad = Math.asin(reach / d)
  let rel = Math.atan2(dy, dx) - from
  rel -= Math.PI * 2 * Math.round(rel / (Math.PI * 2))
  if (span < 0) rel = -rel
  if (rel < -pad) rel += Math.PI * 2
  return rel <= Math.abs(span) + pad
}

/**
 * Starts a sweep centred on angle `aim`: `level.arc` radians, the way `beam.dir` says (the next one
 * turns the other way), over `level.sweep` ms, `width` wide, hitting for `level.damage`. A sweep
 * still on is replaced; the new one forgets whom the old one hit.
 */
export function startBeam(beam: VarBeam, aim: number, level: VarLevel, width: number): void {
  const dir = beam.dir < 0 ? -1 : 1
  beam.from = aim - (dir * level.arc) / 2
  beam.span = dir * level.arc
  beam.angle = beam.from
  beam.age = 0
  beam.sweep = Math.max(0, level.sweep)
  beam.length = level.length
  beam.half = width / 2
  beam.damage = level.damage
  beam.dir = -dir
  beam.active = true
  beam.hit.fill(0)
}

/**
 * Fires the beam from Hagy at the nearest shouter within `level.length`; with none that close, at
 * the nearest street object that close; else nothing. A target right on his centre is aimed at
 * along his facing. Returns whether it fired.
 */
export function fireBeam(run: Run, def: VarDef, level: VarLevel): boolean {
  const { hagy, enemies, objects } = run
  let dx: number
  let dy: number
  const target = nearestShouter(enemies, hagy.x, hagy.y, level.length)
  if (target >= 0) {
    dx = enemies.x[target] - hagy.x
    dy = enemies.y[target] - hagy.y
  } else {
    const object = nearestObject(objects, hagy.x, hagy.y, level.length)
    if (object < 0) return false
    dx = objects.x[object] - hagy.x
    dy = objects.y[object] - hagy.y
  }
  const aim = dx === 0 && dy === 0 ? Math.atan2(hagy.faceY, hagy.faceX) : Math.atan2(dy, dx)
  startBeam(run.beam, aim, level, def.width)
  return true
}

// The hit test's state, set before each `forEachNear`, so the callback is made once and a frame
// creates no closures.
let sweepBeam: VarBeam | null = null
let sweepEnemies: EnemyPool | null = null
let sweepKinds: readonly EnemyKindTuning[] = []
let sweepKills: KillsEvent | null = null
let sweepX = 0
let sweepY = 0
let sweepFrom = 0
let sweepSpan = 0

function sweepOne(e: number): void {
  const beam = sweepBeam!
  if (beam.hit[e] === 1) return
  const enemies = sweepEnemies!
  const body = sweepKinds[enemies.kind[e]].radius
  const dx = enemies.x[e] - sweepX
  const dy = enemies.y[e] - sweepY
  if (!sweepTouches(dx, dy, body, sweepFrom, sweepSpan, beam.length, beam.half)) return
  beam.hit[e] = 1
  damageEnemy(enemies, e, beam.damage, sweepKills!)
}

/**
 * Turns the sweep on for `dt` ms (to its end) from Hagy where he stands, then hits every shouter not
 * yet hit by this sweep whose body the line passed over this step, and marks every street object it
 * passed over. A sweep that has reached its end is over after that last hit. Kills land in `kills`.
 * Reads the grid as rebuilt this frame.
 */
export function stepBeam(run: Run, dt: Ms, kills: KillsEvent): void {
  const beam = run.beam
  if (!beam.active || !(dt > 0)) return
  const before = beam.angle
  beam.age = Math.min(beam.sweep, beam.age + dt)
  beam.angle = beam.from + beam.span * (beam.sweep > 0 ? beam.age / beam.sweep : 1)
  const kinds = run.config.crowd.kinds
  let widest = 0
  for (const k of kinds) widest = Math.max(widest, k.radius)
  sweepBeam = beam
  sweepEnemies = run.enemies
  sweepKinds = kinds
  sweepKills = kills
  sweepX = run.hagy.x
  sweepY = run.hagy.y
  sweepFrom = before
  sweepSpan = beam.angle - before
  forEachNear(run.grid, run.enemies, sweepX, sweepY, beam.length + widest, sweepOne)
  sweepBeam = null
  sweepEnemies = null
  sweepKills = null
  markInSweep(run.objects, run.config.objects.kinds, sweepX, sweepY, sweepFrom, sweepSpan, beam.length, beam.half)
  if (beam.age >= beam.sweep) beam.active = false
}
