// The "חגי" pickup: someone finally says his name right, and for a moment everyone calms down.
//
// A shouter silenced by a weapon now and then drops a "חגי" speech bubble where it fell (a rare,
// seeded drop: one draw per step with kills, from the pickups' own stream, so a drop never shifts
// the crowd's spawns or the cards). A bubble lies there for a while, then is gone. Hagy walking
// into one starts the calm (`hagiLeft` ms): every shouter stands still and can't hurt him, and
// every "שקט" token on the street (and any dropped meanwhile) flies to him. Bosses aren't frozen:
// each live boss loses Hagy Mode's fixed chunk and walks slowed instead (rage.ts `hitBoss`), so the
// calm never skips a boss fight. Another bubble picked up during the calm starts it over.
//
// The bubbles live in a tiny fixed pool of typed arrays; nothing here allocates per frame.

import { type EnemyPool } from './enemies.ts'
import { hitBoss } from './rage.ts'
import { createRng, type Rng } from './rng.ts'
import type { Run } from './run.ts'
import { HAGI_DROP_CHANCE, HAGI_DURATION, HAGI_LIFE, HAGI_POOL_SIZE, HAGI_RADIUS } from './tuning.ts'
import type { EnemyKindTuning, GameEvent, KillsEvent, Ms } from './types.ts'
import { vacuumXp } from './xp.ts'

/** The pickup's numbers a run reads (`RunConfig.pickups`), so upgrades and places can pass changed copies. */
export interface PickupTuning {
  /** Chance that one shouter silenced by a weapon drops a bubble. */
  readonly dropChance: number
  /** How long a bubble lies there, in ms. */
  readonly life: Ms
  /** Hagy picks one up once its centre is within his body's radius plus this, in metres. */
  readonly radius: number
  /** How long the calm lasts, in ms. */
  readonly duration: Ms
}

export const PICKUP_TUNING: PickupTuning = {
  dropChance: HAGI_DROP_CHANCE,
  life: HAGI_LIFE,
  radius: HAGI_RADIUS,
  duration: HAGI_DURATION,
}

/** Mixed into the run's seed for the pickups' own stream. */
const PICKUP_SEED_MIX = 0x9e3779b9

/**
 * The bubbles on the street, by slot. Slot `i` is in use while `alive[i]` is 1; a free slot's other
 * entries are stale. Loops go over `0..capacity` in slot order, so a seeded run replays the same way.
 */
export interface HagiPickups {
  readonly capacity: number
  /** Where it lies, on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** ms it still lies there. */
  readonly life: Float64Array
  readonly alive: Uint8Array
  /** The drops' own chance, from the run's seed (the run's `rng` stays the crowd's and the cards'). */
  readonly rng: Rng
}

/** An empty pool with `capacity` slots, its chance seeded from the run's `seed`. */
export function createHagiPickups(seed: number, capacity: number = HAGI_POOL_SIZE): HagiPickups {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    life: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    rng: createRng((seed ^ PICKUP_SEED_MIX) >>> 0),
  }
}

/** How many bubbles lie on the street. */
export function liveHagis(pickups: HagiPickups): number {
  let n = 0
  for (let i = 0; i < pickups.capacity; i++) n += pickups.alive[i]
  return n
}

/** Lays a bubble at (`x`, `y`) for `life` ms in the first free slot. Returns its slot, or -1 when the pool is full. */
export function placeHagi(pickups: HagiPickups, x: number, y: number, life: Ms = HAGI_LIFE): number {
  for (let i = 0; i < pickups.capacity; i++) {
    if (pickups.alive[i] === 1) continue
    pickups.alive[i] = 1
    pickups.x[i] = x
    pickups.y[i] = y
    pickups.life[i] = life
    return i
  }
  return -1
}

/** The chance that at least one of `count` kills drops a bubble, each with `chance`. */
export function dropChanceFor(count: number, chance: number): number {
  if (!(count > 0) || !(chance > 0)) return 0
  if (chance >= 1) return 1
  return 1 - Math.pow(1 - chance, count)
}

/**
 * The step's drop roll, over the kills in `kills` so far (call it before Hagy Mode adds its own):
 * one draw from the pickups' stream when any fell; a hit lays a bubble at one of the kills' places
 * (picked by the same draw), if the pool has room. Returns the bubble's slot, or -1.
 */
export function rollHagiDrop(pickups: HagiPickups, kills: KillsEvent, tuning: PickupTuning = PICKUP_TUNING): number {
  if (kills.count === 0) return -1
  const u = pickups.rng.next()
  const p = dropChanceFor(kills.count, tuning.dropChance)
  if (!(u < p) || kills.shown === 0) return -1
  // The draw below `p` is spread evenly over it: reuse it to pick the place.
  const k = Math.min(kills.shown - 1, Math.floor((u / p) * kills.shown))
  return placeHagi(pickups, kills.x[k], kills.y[k], tuning.life)
}

/** Whether the "חגי" calm is on. */
export function isHagiCalm(run: Pick<Run, 'hagiLeft'>): boolean {
  return run.hagiLeft > 0
}

const HAGI_START: GameEvent = { type: 'hagiStart' }
const HAGI_END: GameEvent = { type: 'hagiEnd' }

/**
 * The pickups' turn in a step, after the weapons and Hagy Mode hit (`kills` is this step's report),
 * before the tokens move:
 * 1. the calm counts down by `ms` (the crowd already stood still this step); out, `hagiEnd` is sent;
 * 2. each bubble ages by `ms` and is gone when its time is up; one Hagy touches is picked up and
 *    starts the calm (`startHagiCalm`), a later one the same step starts it over;
 * 3. while the calm is on, every resting token starts flying to him (drops of this step included).
 */
export function stepHagi(run: Run, ms: Ms, kills: KillsEvent): void {
  if (run.hagiLeft > 0) {
    run.hagiLeft = Math.max(0, run.hagiLeft - ms)
    if (run.hagiLeft === 0) run.events.push(HAGI_END)
  }
  const p = run.pickups
  const tuning = run.config.pickups
  const hx = run.hagy.x
  const hy = run.hagy.y
  const reach = run.stats.hagy.radius + tuning.radius
  for (let i = 0; i < p.capacity; i++) {
    if (p.alive[i] === 0) continue
    p.life[i] -= ms
    const dx = p.x[i] - hx
    const dy = p.y[i] - hy
    if (dx * dx + dy * dy <= reach * reach) {
      p.alive[i] = 0
      startHagiCalm(run, kills)
    } else if (p.life[i] <= 0) {
      p.alive[i] = 0
    }
  }
  if (run.hagiLeft > 0) vacuumXp(run.tokens, run.config.xp)
}

/**
 * Starts (or starts over) the calm: its time is set, `hagiStart` is sent, and every live boss
 * loses Hagy Mode's chunk and slows (`slowBosses`), into `kills`.
 */
export function startHagiCalm(run: Run, kills: KillsEvent): void {
  run.hagiLeft = run.config.pickups.duration
  run.events.push(HAGI_START)
  slowBosses(run.enemies, run.config.crowd.kinds, run.config.rage, kills)
}

/**
 * Every live boss, wherever it stands (the calm is street-wide), loses `bossShare` of its full
 * health and walks slowed for `bossSlow` (rage.ts `hitBoss`). Returns how many the chunk finished.
 */
export function slowBosses(
  pool: EnemyPool,
  kinds: readonly EnemyKindTuning[],
  tuning: { readonly bossShare: number; readonly bossSlow: Ms },
  kills: KillsEvent,
): number {
  let down = 0
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0) continue
    const stats = kinds[pool.kind[i]]
    if (stats.boss && hitBoss(pool, i, stats, tuning, kills)) down++
  }
  return down
}
