// The rulebook, "ספר החוקים": every cooldown the referee's rulebooks fly out and circle Hagy. The
// level's `count` books, evenly spaced, turn round him at the level's `radius` for its `orbit` time,
// following him as he walks, and every body a book passes (centres closer than the book's radius
// plus the body's) takes the level's damage: bosses, guards and static things too. A body is hit
// at most once per `rehit` ms, whichever book passes it, so a shouter standing in the ring is hit
// every so often, not every frame. With no shouter within the target range it waits, ready, and
// starts the moment one comes near (like the flag). A use while the books still circle starts a
// fresh orbit with the new numbers; the books keep turning from where they were.
//
// With the "amount" passive one more book circles; with duration they circle longer.
//
// Evolved (with amount), it's "ספר החוקים המלא": twice the books on a wider orbit, hitting harder.
//
// The state is a few numbers on the run and one "last hit" time per crowd slot (on the rulebook's
// own clock), so a seeded run replays the same way.

import { forEachNear } from '../grid.ts'
import { weaponHit } from '../hits.ts'
import type { Run } from '../run.ts'
import { ENEMY_POOL_SIZE } from '../tuning.ts'
import type { Ms, RulebookLevel } from '../types.ts'
import type { RulebookDef } from '../weapons.ts'
import { nearestShouter } from './card.ts'

/** The books' orbit: the one going now (if `active`), and when each crowd slot was last hit. */
export interface RulebookOrbit {
  /** Books are circling. */
  active: boolean
  /** ms since this orbit began. */
  age: Ms
  /** ms it lasts in all. */
  life: Ms
  /** The first book's angle round Hagy now, in radians (0..2π; +x toward +y). */
  angle: number
  /** This orbit's books, radius (in metres) and damage per pass. */
  count: number
  radius: number
  damage: number
  /** Whether it is "ספר החוקים המלא"'s. */
  evolved: boolean
  /** ms the rulebook's turn has run so far (the clock `lastHit` is on). */
  clock: Ms
  /** The clock when the books last hit each crowd slot (-Infinity: never). */
  readonly lastHit: Float64Array
}

/** No orbit yet, with room for `slots` crowd slots. */
export function createRulebookOrbit(slots: number = ENEMY_POOL_SIZE): RulebookOrbit {
  return {
    active: false,
    age: 0,
    life: 0,
    angle: 0,
    count: 0,
    radius: 0,
    damage: 0,
    evolved: false,
    clock: 0,
    lastHit: new Float64Array(slots).fill(-Infinity),
  }
}

/** Starts an orbit of `count` books at `radius` for `life` ms (a new one replaces one still going). */
function startOrbit(run: Run, count: number, radius: number, life: Ms, damage: number, evolved: boolean): void {
  const o = run.rulebook
  o.active = life > 0 && count >= 1
  o.age = 0
  o.life = life
  o.count = Math.max(0, Math.floor(count))
  o.radius = radius
  o.damage = damage
  o.evolved = evolved
}

/**
 * The plain rulebook at `level`: if some shouter is within `def.targetRange`, the level's books
 * start circling. Returns whether they did.
 */
export function openRulebook(run: Run, def: RulebookDef, level: RulebookLevel): boolean {
  if (nearestShouter(run.enemies, run.hagy.x, run.hagy.y, def.targetRange) < 0) return false
  startOrbit(run, level.count, level.radius, level.orbit, level.damage, false)
  return true
}

/** "ספר החוקים המלא"'s orbit radius: `level`'s (the top level's) times the scale. */
export function fullRulebookRadius(def: RulebookDef, level: RulebookLevel): number {
  return level.radius * def.full.radiusScale
}

/**
 * "ספר החוקים המלא" at `level` (the top level's, with the passives): its own count of books on the
 * wider orbit, for the level's orbit time. Returns whether they started (a shouter within range).
 */
export function openFullRulebook(run: Run, def: RulebookDef, level: RulebookLevel): boolean {
  if (nearestShouter(run.enemies, run.hagy.x, run.hagy.y, def.targetRange) < 0) return false
  startOrbit(run, def.full.count, fullRulebookRadius(def, level), level.orbit, def.full.damage, true)
  return true
}

/** Where book `k` of `orbit` is, relative to Hagy's centre, in metres. */
export function bookOffsetX(orbit: RulebookOrbit, k: number): number {
  return orbit.radius * Math.cos(bookAngle(orbit, k))
}
export function bookOffsetY(orbit: RulebookOrbit, k: number): number {
  return orbit.radius * Math.sin(bookAngle(orbit, k))
}
/** Book `k`'s angle round Hagy (the books evenly spaced from the first). */
export function bookAngle(orbit: RulebookOrbit, k: number): number {
  return orbit.angle + (k / Math.max(1, orbit.count)) * Math.PI * 2
}

// The book being worked on, set before each `forEachNear`, so the callback is made once and a
// frame creates no closures.
let atRun: Run | null = null
let atX = 0
let atY = 0
let atReach = 0
let atRehit: Ms = 0

function passOver(e: number): void {
  const run = atRun!
  const { enemies } = run
  const o = run.rulebook
  if (o.clock - o.lastHit[e] < atRehit) return
  const reach = atReach + run.config.crowd.kinds[enemies.kind[e]].radius
  const dx = enemies.x[e] - atX
  const dy = enemies.y[e] - atY
  if (dx * dx + dy * dy >= reach * reach) return
  o.lastHit[e] = o.clock
  weaponHit(enemies, e, o.damage, run.stepKills, run.stepHits)
}

/**
 * The rulebook's turn (after the weapons are used): its clock runs, and while an orbit is on the
 * books turn by the spin, round Hagy where he stands now, and each hits every body it overlaps that
 * the books haven't hit in the last `rehit` ms. The orbit ends once its time is up. Reads the grid
 * as rebuilt this frame.
 */
export function stepRulebook(run: Run, ms: Ms): void {
  const o = run.rulebook
  o.clock += ms
  if (!o.active) return
  o.age += ms
  if (o.age >= o.life) {
    o.active = false
    return
  }
  const def = run.stats.weapons.rulebook
  const turn = 2 * Math.PI
  o.angle = (((o.angle + (def.spin * ms) / 1000) % turn) + turn) % turn
  let widest = 0
  for (const k of run.config.crowd.kinds) widest = Math.max(widest, k.radius)
  atRun = run
  atReach = def.bookRadius
  atRehit = def.rehit
  for (let k = 0; k < o.count; k++) {
    atX = run.hagy.x + bookOffsetX(o, k)
    atY = run.hagy.y + bookOffsetY(o, k)
    forEachNear(run.grid, run.enemies, atX, atY, def.bookRadius + widest, passOver)
  }
  atRun = null
}
