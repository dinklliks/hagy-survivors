// The VAR beam: a line from Hagy that sweeps an arc across the nearest shouter, like the review
// camera panning over the play. It fires at the nearest shouter within the level's length; with no
// shouter that close, at the nearest street object that close (objects.ts), so an empty street
// still breaks them; with neither, it waits, ready. One sweep turns through the level's `arc`,
// centred on the target, in `sweep` ms; each sweep turns the other way from the last. The line
// starts at Hagy as he stands each step (it goes where he goes), and every shouter whose body its
// strip (`width` wide) passes over is hit once a sweep. Every street object it passes over is
// marked to break (objects.ts `markInSweep`).
//
// Evolved (with sharp eye), it's "VAR מכל הזוויות": the same sweep from several lines at once,
// evenly round Hagy (`lines`, 2: one straight behind him), each turning `arc` (half a turn), so one
// sweep passes over the whole circle; longer, wider and harder. It fires by the same rule (the
// nearest shouter within its length, else an object that close), and each shouter is still hit
// once a sweep, whichever line reaches it first.
//
// Its secret evolution (weapons.ts `SECRET`), "VAR אינסופי", never stops: started once (at the
// nearest shouter, else along Hagy's facing: it never waits), its lines turn one way at a steady
// `turn` rad/s. It runs as back-to-back sweeps of one gap between lines each (2π / `lines`), so a
// shouter in reach is hit once each time a line reaches it; each sweep takes the numbers as they
// are then (a pick of "amount" adds a line at the next one).
//
// The hit test covers the whole slice of arc the line turned through this step, not only where it
// stopped, so a fast sweep on a long frame can't skip anyone. The beam lives on the run (one, as
// only one VAR is held); nothing here allocates per frame.

import type { EnemyPool } from '../enemies.ts'
import { forEachNear } from '../grid.ts'
import { weaponHit, type StepHits } from '../hits.ts'
import { markInSweep, nearestObject } from '../objects.ts'
import type { Run } from '../run.ts'
import { ENEMY_POOL_SIZE } from '../tuning.ts'
import type { EnemyKindTuning, KillsEvent, Ms, VarLevel } from '../types.ts'
import type { AllAnglesTuning, EndlessVarTuning, VarDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/** The beam a run holds: its sweep while one is on, and which way the next one turns. */
export interface VarBeam {
  /** A sweep is on. */
  active: boolean
  /**
   * The first line's angle when the sweep began, in radians (atan2: +x is 0, +y, down the screen,
   * π/2). Line `k` is always `k` × 2π / `lines` ahead of it.
   */
  from: number
  /** The angle the whole sweep turns through, signed (its sign is the way it turns). */
  span: number
  /** The first line's angle now. */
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
  /** How many lines sweep, evenly round Hagy: 1, or "VAR מכל הזוויות"'s (more with the "amount" passive). */
  lines: number
  /** +1 or -1: the way the next sweep turns. */
  dir: number
  /** "VAR אינסופי": the sweep never ends, the next one goes on from where it stopped, the same way. */
  endless: boolean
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
    lines: 1,
    dir: 1,
    endless: false,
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
 * turns the other way), over `level.sweep` ms, `width` wide, hitting for `level.damage`, from
 * `lines` lines evenly round Hagy (more than 1 with the "amount" passive). A sweep still on is
 * replaced; the new one forgets whom the old one hit.
 */
export function startBeam(beam: VarBeam, aim: number, level: VarLevel, width: number, lines: number = 1): void {
  startSweep(beam, aim, level.arc, level.sweep, level.length, width, level.damage, lines)
}

/**
 * Starts a sweep of "VAR מכל הזוויות" centred on angle `aim` (its first line): `all.lines` lines
 * evenly round Hagy, each turning `all.arc`, the way `beam.dir` says, with its length, width, damage
 * and sweep time. A sweep still on is replaced.
 */
export function startAllAngles(beam: VarBeam, aim: number, all: AllAnglesTuning): void {
  startSweep(beam, aim, all.arc, all.sweep, all.length, all.width, all.damage, all.lines)
}

function startSweep(
  beam: VarBeam,
  aim: number,
  arc: number,
  sweep: Ms,
  length: number,
  width: number,
  damage: number,
  lines: number,
): void {
  const dir = beam.dir < 0 ? -1 : 1
  beam.from = aim - (dir * arc) / 2
  beam.span = dir * arc
  beam.angle = beam.from
  beam.age = 0
  beam.sweep = Math.max(0, sweep)
  beam.length = length
  beam.half = width / 2
  beam.damage = damage
  beam.lines = Math.max(1, Math.floor(lines))
  beam.dir = -dir
  beam.active = true
  beam.endless = false
  beam.hit.fill(0)
}

/**
 * Starts "VAR אינסופי" centred on angle `aim` (its first line), turning the way `beam.dir` says:
 * the first of its back-to-back sweeps (`nextEndless`).
 */
export function startEndless(beam: VarBeam, aim: number, endless: EndlessVarTuning): void {
  const dir = beam.dir < 0 ? -1 : 1
  beam.angle = aim
  beam.span = dir
  nextEndless(beam, endless)
  beam.active = true
  beam.endless = true
}

/**
 * The next sweep of "VAR אינסופי": from the first line's angle now, the same way, through one gap
 * between lines (2π / `lines`) at `turn` rad/s, with `endless`' numbers; it forgets whom the last
 * one hit. A turn of 0 or less stands still (a sweep with no end).
 */
function nextEndless(beam: VarBeam, endless: EndlessVarTuning): void {
  const lines = Math.max(1, Math.floor(endless.lines))
  const arc = (Math.PI * 2) / lines
  const dir = beam.span < 0 ? -1 : 1
  beam.from = beam.angle
  beam.span = dir * arc
  beam.age = 0
  beam.sweep = endless.turn > 0 ? (arc / endless.turn) * 1000 : Infinity
  beam.length = endless.length
  beam.half = endless.width / 2
  beam.damage = endless.damage
  beam.lines = lines
  beam.hit.fill(0)
}

/**
 * Fires the beam from Hagy at the nearest shouter within `level.length`; with none that close, at
 * the nearest street object that close; else nothing. A target right on his centre is aimed at
 * along his facing. Returns whether it fired.
 */
export function fireBeam(run: Run, def: VarDef, level: VarLevel): boolean {
  const aim = beamAim(run, level.length)
  if (aim === null) return false
  startBeam(run.beam, aim, level, def.width, def.lines)
  return true
}

/**
 * Fires "VAR מכל הזוויות" from Hagy, its first line centred on the nearest shouter within
 * `def.allAngles.length` (with none, the nearest street object that close; else nothing). Returns
 * whether it fired.
 */
export function fireAllAngles(run: Run, def: VarDef): boolean {
  const aim = beamAim(run, def.allAngles.length)
  if (aim === null) return false
  startAllAngles(run.beam, aim, def.allAngles)
  return true
}

/**
 * Keeps "VAR אינסופי" turning: starts it if it isn't (its first line at the nearest shouter within
 * its length, else the nearest street object that close, else along Hagy's facing). Always true:
 * it never waits.
 */
export function spinEndless(run: Run, def: VarDef): boolean {
  const beam = run.beam
  if (beam.active && beam.endless) return true
  const aim = beamAim(run, def.endless.length) ?? Math.atan2(run.hagy.faceY, run.hagy.faceX)
  startEndless(beam, aim, def.endless)
  return true
}

/**
 * The angle from Hagy to the nearest shouter within `range`, else to the nearest street object
 * that close, else null; a target right on his centre gives his facing.
 */
function beamAim(run: Run, range: number): number | null {
  const { hagy, enemies, objects } = run
  let dx: number
  let dy: number
  const target = nearestShouter(enemies, hagy.x, hagy.y, range)
  if (target >= 0) {
    dx = enemies.x[target] - hagy.x
    dy = enemies.y[target] - hagy.y
  } else {
    const object = nearestObject(objects, hagy.x, hagy.y, range)
    if (object < 0) return null
    dx = objects.x[object] - hagy.x
    dy = objects.y[object] - hagy.y
  }
  return dx === 0 && dy === 0 ? Math.atan2(hagy.faceY, hagy.faceX) : Math.atan2(dy, dx)
}

// The hit test's state, set before each `forEachNear`, so the callback is made once and a frame
// creates no closures.
let sweepBeam: VarBeam | null = null
let sweepEnemies: EnemyPool | null = null
let sweepKinds: readonly EnemyKindTuning[] = []
let sweepKills: KillsEvent | null = null
let sweepHits: StepHits | null = null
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
  let touched = false
  for (let k = 0; k < beam.lines && !touched; k++) {
    const from = sweepFrom + (k * Math.PI * 2) / beam.lines
    touched = sweepTouches(dx, dy, body, from, sweepSpan, beam.length, beam.half)
  }
  if (!touched) return
  beam.hit[e] = 1
  weaponHit(enemies, e, beam.damage, sweepKills!, sweepHits!)
}

/**
 * Turns the sweep on for `dt` ms (to its end) from Hagy where he stands, then hits every shouter not
 * yet hit by this sweep whose body a line passed over this step, and marks every street object a
 * line passed over. A sweep that has reached its end is over after that last hit. Kills land in `kills`,
 * the hits (and their crits) in `hits` (the run's own unless given).
 * Reads the grid as rebuilt this frame.
 */
export function stepBeam(run: Run, dt: Ms, kills: KillsEvent, hits: StepHits = run.stepHits): void {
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
  sweepHits = hits
  sweepX = run.hagy.x
  sweepY = run.hagy.y
  sweepFrom = before
  sweepSpan = beam.angle - before
  forEachNear(run.grid, run.enemies, sweepX, sweepY, beam.length + widest, sweepOne)
  sweepBeam = null
  sweepEnemies = null
  sweepKills = null
  sweepHits = null
  for (let k = 0; k < beam.lines; k++) {
    const from = sweepFrom + (k * Math.PI * 2) / beam.lines
    markInSweep(run.objects, run.config.objects.kinds, sweepX, sweepY, from, sweepSpan, beam.length, beam.half)
  }
  if (beam.age < beam.sweep) return
  // "VAR אינסופי" goes straight on; any other sweep is over.
  if (beam.endless) nextEndless(beam, run.stats.weapons.var.endless)
  else beam.active = false
}
