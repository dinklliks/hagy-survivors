// The stopwatch, "שעון עצר": every cooldown the referee stops the clock. A pulse round Hagy
// freezes every shouter whose body reaches into the level's radius for the level's freeze time:
// it stands still (the pool's `stun`, counted down as the crowd moves; a longer one it already has
// is kept) and holds its shout (shouts.ts), but its touch still hurts. A boss is never frozen, only
// slowed for the same time (the pool's `slow`), and a boss's guard keeps its place on the ring (it
// is frozen with its boss, so it isn't stunned). A static thing is never touched. The plain
// stopwatch hurts nobody. With nobody in reach it waits, ready, and pulses the moment someone steps
// in (like steam).
//
// With the "amount" passive each use pulses more than once, STOPWATCH_PULSE_GAP apart, each round
// Hagy where he is then; with duration the freeze lasts longer.
//
// Evolved (with duration), it's "זמן פציעות": a wider pulse with a longer freeze, and every body it
// reaches (bosses and guards too) also takes its damage.
//
// The state is a few numbers on the run (the pulses still to come, and the last pulse for the
// drawing), so a seeded run replays the same way.

import { forEachNear } from '../grid.ts'
import { weaponHit } from '../hits.ts'
import type { Run } from '../run.ts'
import type { Ms, StopwatchLevel } from '../types.ts'
import type { StopwatchDef } from '../weapons.ts'

/** The stopwatch's pulses: the ones a use still has to come, and the last one (for the drawing). */
export interface StopwatchState {
  /** Pulses of the last use still to come. */
  pending: number
  /** ms until the next of them. */
  next: Ms
  /** The pending pulses' numbers (the use's). */
  radius: number
  freeze: Ms
  damage: number
  /** ms since the last pulse (Infinity before the first). */
  since: Ms
  /** The last pulse's radius, in metres, and whether it was "זמן פציעות"'s. */
  lastRadius: number
  lastEvolved: boolean
}

export function createStopwatchState(): StopwatchState {
  return { pending: 0, next: 0, radius: 0, freeze: 0, damage: 0, since: Infinity, lastRadius: 0, lastEvolved: false }
}

// The pulse being worked on, set before each `forEachNear`, so the callbacks are made once and a
// frame creates no closures.
let atRun: Run | null = null
let atRadius = 0
let atFreeze: Ms = 0
let atDamage = 0
let atReached = 0

function reaches(e: number): boolean {
  const run = atRun!
  const { enemies, hagy } = run
  if (enemies.fixed[e] === 1) return false
  const reach = atRadius + run.config.crowd.kinds[enemies.kind[e]].radius
  const dx = enemies.x[e] - hagy.x
  const dy = enemies.y[e] - hagy.y
  return dx * dx + dy * dy < reach * reach
}

function count(e: number): void {
  if (reaches(e)) atReached++
}

function freezeOne(e: number): void {
  if (!reaches(e)) return
  const run = atRun!
  const { enemies } = run
  atReached++
  if (run.config.crowd.kinds[enemies.kind[e]].boss) enemies.slow[e] = Math.max(enemies.slow[e], atFreeze)
  else if (enemies.guard[e] === 0) enemies.stun[e] = Math.max(enemies.stun[e], atFreeze)
  if (atDamage > 0) weaponHit(enemies, e, atDamage, run.stepKills, run.stepHits)
}

/** The widest body in the run's crowd, in metres. */
function widest(run: Run): number {
  let w = 0
  for (const k of run.config.crowd.kinds) w = Math.max(w, k.radius)
  return w
}

/** How many bodies a pulse of `radius` round Hagy would reach now (static things aside). */
export function inReach(run: Run, radius: number): number {
  atRun = run
  atRadius = radius
  atReached = 0
  forEachNear(run.grid, run.enemies, run.hagy.x, run.hagy.y, radius + widest(run), count)
  atRun = null
  return atReached
}

/**
 * One pulse of `radius` round Hagy: every shouter reaching in stands frozen for `freeze` ms (a boss
 * walks slowed instead; a guard is left be), and with `damage` above 0 every one of them, bosses and
 * guards included, takes it. Returns how many it reached. Reads the grid as rebuilt this frame.
 */
export function pulse(run: Run, radius: number, freeze: Ms, damage: number, evolved: boolean): number {
  atRun = run
  atRadius = radius
  atFreeze = freeze
  atDamage = damage
  atReached = 0
  forEachNear(run.grid, run.enemies, run.hagy.x, run.hagy.y, radius + widest(run), freezeOne)
  atRun = null
  const sw = run.stopwatch
  sw.since = 0
  sw.lastRadius = radius
  sw.lastEvolved = evolved
  return atReached
}

/** Pulses now (with nobody in reach: nothing, returns false), then queues `def.extraPulses` more. */
function use(run: Run, def: StopwatchDef, radius: number, freeze: Ms, damage: number, evolved: boolean): boolean {
  if (inReach(run, radius) === 0) return false
  pulse(run, radius, freeze, damage, evolved)
  const sw = run.stopwatch
  sw.pending = Math.max(0, Math.floor(def.extraPulses))
  sw.next = def.pulseGap
  sw.radius = radius
  sw.freeze = freeze
  sw.damage = damage
  return true
}

/** The plain stopwatch at `level`: a freeze of the level's radius and time. Returns whether it reached anyone. */
export function stopClock(run: Run, def: StopwatchDef, level: StopwatchLevel): boolean {
  return use(run, def, level.radius, level.freeze, 0, false)
}

/** "זמן פציעות"'s radius: `level`'s times the scale. */
export function injuryRadius(def: StopwatchDef, level: StopwatchLevel): number {
  return level.radius * def.injury.radiusScale
}

/**
 * "זמן פציעות" at `level` (the top level's, with the passives): a wider, longer freeze that also
 * hurts. Returns whether it reached anyone.
 */
export function injuryTime(run: Run, def: StopwatchDef, level: StopwatchLevel): boolean {
  return use(run, def, injuryRadius(def, level), level.freeze * def.injury.freezeScale, def.injury.damage, true)
}

/**
 * The stopwatch's turn (before the weapons are used): the time since the last pulse grows, and a
 * use's pending pulses go off every `gap` ms, round Hagy where he stands then (reaching nobody is
 * fine: they don't wait).
 */
export function stepStopwatch(run: Run, ms: Ms): void {
  const sw = run.stopwatch
  sw.since += ms
  while (sw.pending > 0) {
    sw.next -= ms
    if (sw.next > 0) return
    sw.pending--
    pulse(run, sw.radius, sw.freeze, sw.damage, sw.lastEvolved)
    sw.next += run.stats.weapons.stopwatch.pulseGap
    ms = 0
  }
}
