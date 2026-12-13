// The penalty spot, "נקודת פנדל": every cooldown Hagy leaves a white spot with a ball on it where
// he stands, and walks on. A trap never moves. The crowd walks at Hagy, so the traps he leaves
// behind him are where it steps: the first shouter whose body overlaps one (centres closer than
// the trap's radius plus the body's) takes the trap's damage, and so do the level's `pierce` more
// after it (each shouter once: a trap remembers whom it hit); then it's gone. One nobody steps on
// is gone after the level's `life`. At most the level's `count` lie at once: a drop past that takes
// the oldest away. Bosses and their guards step on traps like anyone; a static thing never steps.
//
// With the "amount" passive more traps lie at once (`count`); with duration each lies longer.
//
// Evolved (with luck), it's "פנדל!": the first body to step on a trap sets it off, and it explodes
// in a ring, hitting every body within the blast once (bosses and static things too). The burst
// shows for a moment in its slot, setting nothing else off.
//
// The traps live in a small fixed pool on the run (no objects during a run); loops go over the
// slots in order, so a seeded run replays the same way.

import type { EnemyPool } from '../enemies.ts'
import { forEachNear, type Grid } from '../grid.ts'
import { weaponHit, type StepHits } from '../hits.ts'
import type { Run } from '../run.ts'
import { PENALTY_HIT_MEMORY, PENALTY_TRAP_POOL } from '../tuning.ts'
import type { EnemyKindTuning, KillsEvent, Ms, PenaltyLevel } from '../types.ts'
import type { PenaltyDef } from '../weapons.ts'

/**
 * The traps, by slot. Slot `k` is in use while `alive[k]` is 1: lying while `burst[k]` is 0, or a
 * "פנדל!" burst showing while it is above 0. A free slot's entries are stale.
 */
export interface PenaltyTraps {
  readonly capacity: number
  /** Shouters each trap remembers having hit. */
  readonly memory: number
  /** Where it lies, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** Its radius on the ground, in metres. */
  readonly radius: Float64Array
  /** ms it still lies. */
  readonly life: Float64Array
  /** ms it lay for when dropped (the drawing fades it in by it). */
  readonly full: Float64Array
  /** What a step on it costs a shouter (a "פנדל!" trap's: what its blast costs each body). */
  readonly damage: Float64Array
  /** Shouters it still hits before it's gone. */
  readonly hitsLeft: Uint8Array
  /** How many it has hit; their slots are `hits[k * memory .. k * memory + hitCount[k])`. */
  readonly hitCount: Uint8Array
  readonly hits: Int32Array
  /** The blast's radius for a "פנדל!" trap, in metres; 0 for a plain one. */
  readonly blast: Float64Array
  /** ms its "פנדל!" burst still shows; 0 while it lies. */
  readonly burst: Float64Array
  /** The drop's number (the oldest has the lowest), for the cap. */
  readonly order: Float64Array
  readonly alive: Uint8Array
  /** Drops so far, numbering the next one. */
  dropped: number
}

/** An empty pool of `capacity` traps, each remembering `memory` shouters. */
export function createPenaltyTraps(capacity: number = PENALTY_TRAP_POOL, memory: number = PENALTY_HIT_MEMORY): PenaltyTraps {
  return {
    capacity,
    memory,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    radius: new Float64Array(capacity),
    life: new Float64Array(capacity),
    full: new Float64Array(capacity),
    damage: new Float64Array(capacity),
    hitsLeft: new Uint8Array(capacity),
    hitCount: new Uint8Array(capacity),
    hits: new Int32Array(capacity * memory),
    blast: new Float64Array(capacity),
    burst: new Float64Array(capacity),
    order: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    dropped: 0,
  }
}

/** Whether slot `k` holds a trap lying on the ground (not free, not a burst). */
function lying(traps: PenaltyTraps, k: number): boolean {
  return traps.alive[k] === 1 && traps.burst[k] <= 0
}

/** How many traps lie on the ground (bursts not counted). */
export function liveTraps(traps: PenaltyTraps): number {
  let n = 0
  for (let k = 0; k < traps.capacity; k++) if (lying(traps, k)) n++
  return n
}

/** The slot of the oldest trap (of the lying ones with `onlyLying`, else of any in use), or -1. */
function oldest(traps: PenaltyTraps, onlyLying: boolean): number {
  let k = -1
  for (let s = 0; s < traps.capacity; s++) {
    if (traps.alive[s] === 0 || (onlyLying && !lying(traps, s))) continue
    if (k < 0 || traps.order[s] < traps.order[k]) k = s
  }
  return k
}

/**
 * Drops a trap at (`x`, `y`), `radius` metres wide, lying `life` ms, costing `damage` a step and
 * hitting `pierce` + 1 shouters (at most the pool's memory); `blast` above 0 makes it a "פנדל!"
 * trap. With `cap` or more already lying, the oldest lying ones are taken away first. It takes the
 * lowest free slot, or with none free the oldest in use. Returns its slot, or -1 for a pool of no
 * slots (or a cap below 1).
 */
export function dropTrap(
  traps: PenaltyTraps,
  x: number,
  y: number,
  cap: number,
  radius: number,
  life: Ms,
  damage: number,
  pierce: number,
  blast: number = 0,
): number {
  if (traps.capacity === 0 || !(cap >= 1)) return -1
  let lyingNow = liveTraps(traps)
  while (lyingNow >= cap) {
    traps.alive[oldest(traps, true)] = 0
    lyingNow--
  }
  let k = traps.alive.indexOf(0)
  if (k < 0) k = oldest(traps, false)
  traps.alive[k] = 1
  traps.x[k] = x
  traps.y[k] = y
  traps.radius[k] = radius
  traps.life[k] = life
  traps.full[k] = life
  traps.damage[k] = damage
  traps.hitsLeft[k] = Math.max(1, Math.min(traps.memory, Math.floor(pierce) + 1))
  traps.hitCount[k] = 0
  traps.blast[k] = blast
  traps.burst[k] = 0
  traps.order[k] = traps.dropped++
  return k
}

/** Drops the penalty spot's trap for `level` where Hagy stands (always: it never waits). Returns true. */
export function placeSpot(run: Run, def: PenaltyDef, level: PenaltyLevel): boolean {
  const { hagy } = run
  dropTrap(run.traps, hagy.x, hagy.y, level.count, def.radius, level.life, level.damage, level.pierce)
  return true
}

/**
 * Drops a "פנדל!" trap where Hagy stands: `level`'s count and life (the top level's, with the
 * passives), exploding with the kick's damage and blast when stepped on. Returns true.
 */
export function placeKick(run: Run, def: PenaltyDef, level: PenaltyLevel): boolean {
  const { hagy } = run
  const { kick } = def
  dropTrap(run.traps, hagy.x, hagy.y, level.count, def.radius, level.life, kick.damage, 0, kick.blast)
  return true
}

/** The widest body among `kinds`, in metres. */
function widest(kinds: readonly EnemyKindTuning[]): number {
  let w = 0
  for (const k of kinds) w = Math.max(w, k.radius)
  return w
}

// The trap being worked on, set before each `forEachNear`, so the callbacks are made once and a
// frame creates no closures.
let atTraps: PenaltyTraps | null = null
let atTrap = 0
let atPool: EnemyPool | null = null
let atKinds: readonly EnemyKindTuning[] = []
let atKills: KillsEvent | null = null
let atHits: StepHits | null = null
/** A "פנדל!" trap was stepped on during this search. */
let atSetOff = false

function stepOn(e: number): void {
  const traps = atTraps!
  const pool = atPool!
  const k = atTrap
  if (atSetOff || traps.hitsLeft[k] === 0 || pool.fixed[e] === 1) return
  const reach = traps.radius[k] + atKinds[pool.kind[e]].radius
  const dx = pool.x[e] - traps.x[k]
  const dy = pool.y[e] - traps.y[k]
  if (dx * dx + dy * dy >= reach * reach) return
  if (traps.blast[k] > 0) {
    atSetOff = true
    return
  }
  const row = k * traps.memory
  const n = traps.hitCount[k]
  for (let h = 0; h < n; h++) if (traps.hits[row + h] === e) return
  traps.hits[row + n] = e
  traps.hitCount[k] = n + 1
  traps.hitsLeft[k]--
  weaponHit(pool, e, traps.damage[k], atKills!, atHits!)
}

function blastOne(e: number): void {
  const traps = atTraps!
  const pool = atPool!
  const k = atTrap
  const reach = traps.blast[k] + atKinds[pool.kind[e]].radius
  const dx = pool.x[e] - traps.x[k]
  const dy = pool.y[e] - traps.y[k]
  if (dx * dx + dy * dy > reach * reach) return
  weaponHit(pool, e, traps.damage[k], atKills!, atHits!)
}

/**
 * The traps' turn (after the weapons dropped theirs): a burst's time counts down (gone at 0); a
 * lying trap's life counts down (gone at 0), then every body stepping on it (not a static thing)
 * that it hasn't hit takes its damage while it has hits left, and a spent trap is gone. A "פנדל!"
 * trap stepped on explodes instead: every body within its blast (static things too) takes its
 * damage once, and it shows its burst for `def.kick.burst` ms. Reads the grid as rebuilt this frame.
 */
export function stepTraps(
  traps: PenaltyTraps,
  pool: EnemyPool,
  grid: Grid,
  kinds: readonly EnemyKindTuning[],
  def: PenaltyDef,
  ms: Ms,
  kills: KillsEvent,
  hits: StepHits,
): void {
  let far = -1
  for (let k = 0; k < traps.capacity; k++) {
    if (traps.alive[k] === 0) continue
    if (traps.burst[k] > 0) {
      traps.burst[k] -= ms
      if (traps.burst[k] <= 0) traps.alive[k] = 0
      continue
    }
    traps.life[k] -= ms
    if (traps.life[k] <= 0) {
      traps.alive[k] = 0
      continue
    }
    if (far < 0) {
      far = widest(kinds)
      atTraps = traps
      atPool = pool
      atKinds = kinds
      atKills = kills
      atHits = hits
    }
    atTrap = k
    atSetOff = false
    forEachNear(grid, pool, traps.x[k], traps.y[k], traps.radius[k] + far, stepOn)
    if (atSetOff) {
      forEachNear(grid, pool, traps.x[k], traps.y[k], traps.blast[k] + far, blastOne)
      traps.hitsLeft[k] = 0
      traps.burst[k] = def.kick.burst
      if (!(def.kick.burst > 0)) traps.alive[k] = 0
    } else if (traps.hitsLeft[k] === 0) {
      traps.alive[k] = 0
    }
  }
  atTraps = null
  atPool = null
  atKills = null
  atHits = null
}
