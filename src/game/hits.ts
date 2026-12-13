// The weapons' hits in one step, for the damage numbers, and the critical hits. Every weapon hit on
// a shouter goes through `weaponHit`: one draw from the critical hits' own stream (`seed ^
// CRIT_SEED_MIX`, so a crit never shifts the crowd, the cards, the objects or the bubbles), a crit
// doing CRIT_SCALE times the damage (on top of a boss's weak moment, VULNERABLE_SCALE, or its guard
// ring's cover, GUARDED_SCALE), then the hit is listed and dealt through `damageEnemy`. Hagy
// Mode's clear, its touch carding and the bosses' chunks stay on plain `damageEnemy`: no crit and
// no number.
//
// The list is a fixed set of typed arrays (HIT_LOG_SIZE long) that a run makes once and refills
// every step, sent as one `hits` event, like the kills. When it is full, a new hit takes the place
// of the smallest one listed if it is bigger, so a crowded step keeps its biggest hits.

import { damageEnemy, type EnemyPool } from './enemies.ts'
import type { Rng } from './rng.ts'
import { CRIT_SCALE, GUARDED_SCALE, HIT_LOG_SIZE, VULNERABLE_SCALE } from './tuning.ts'
import type { HitsEvent, KillsEvent } from './types.ts'

export type { HitsEvent }

/** The run's hits list, with the stream and the chance its critical hits are rolled from. */
export interface StepHits extends HitsEvent {
  /** The critical hits' own stream: one draw per weapon hit on a live shouter. */
  readonly rng: Rng
  /** The chance a weapon hit is critical (the run keeps it at `run.stats.critChance`). */
  critChance: number
  /** While the list is full: the slot of its smallest hit (the next to be replaced); -1 before. */
  smallest: number
}

/** An empty hits list with room for `size` hits, rolling crits from `rng` at `critChance`. */
export function createHitsEvent(rng: Rng, critChance: number, size: number = HIT_LOG_SIZE): StepHits {
  return {
    type: 'hits',
    count: 0,
    x: new Float64Array(size),
    y: new Float64Array(size),
    amount: new Float64Array(size),
    crit: new Uint8Array(size),
    rng,
    critChance,
    smallest: -1,
  }
}

/** Empties the list for a new step, keeping its arrays, its stream and its chance. */
export function clearHits(hits: StepHits): void {
  hits.count = 0
  hits.smallest = -1
}

/** The slot of the smallest hit in a full list (the first of equals). */
function smallestSlot(hits: StepHits): number {
  const { amount } = hits
  let s = 0
  for (let k = 1; k < hits.count; k++) if (amount[k] < amount[s]) s = k
  return s
}

/**
 * Lists a hit of `amount` at (`x`, `y`). While there is room it is added; once the list is full it
 * takes the place of the smallest hit listed only if it is bigger.
 */
export function recordHit(hits: StepHits, x: number, y: number, amount: number, crit: boolean): void {
  const size = hits.amount.length
  let k: number
  if (hits.count < size) {
    k = hits.count++
  } else {
    if (size === 0 || !(amount > hits.amount[hits.smallest])) return
    k = hits.smallest
  }
  hits.x[k] = x
  hits.y[k] = y
  hits.amount[k] = amount
  hits.crit[k] = crit ? 1 : 0
  if (hits.count === size) hits.smallest = smallestSlot(hits)
}

/**
 * A weapon hits slot `i` for `amount`: in its weak moment (`pool.vulnerable`, a boss's twist) the
 * hit does VULNERABLE_SCALE times the damage, and while its guard ring stands (`pool.guardedBy`)
 * GUARDED_SCALE times it, then one draw from `hits.rng` decides a critical hit
 * (CRIT_SCALE times that), the hit is listed in `hits` and dealt through `damageEnemy` into `kills`.
 * A free slot or a hit of 0 or less takes no draw, lists nothing and returns false. Returns true
 * only for the hit that killed it.
 */
export function weaponHit(pool: EnemyPool, i: number, amount: number, kills: KillsEvent, hits: StepHits): boolean {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0 || !(amount > 0)) return false
  const crit = hits.rng.chance(hits.critChance)
  let base = pool.vulnerable[i] > 0 ? amount * VULNERABLE_SCALE : amount
  if (pool.guardedBy[i] > 0) base *= GUARDED_SCALE
  const dealt = crit ? base * CRIT_SCALE : base
  recordHit(hits, pool.x[i], pool.y[i], dealt, crit)
  return damageEnemy(pool, i, dealt, kills)
}
