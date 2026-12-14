// Events during the run, drawn from the run's own events stream (`run.eventRng`, `seed ^
// EVENT_SEED_MIX`), so they never shift the crowd's spawns, the cards or the chests: a seed replays
// the same events, and the daily game (one seed for everyone) has the same ones for everyone.
//
// Elite shouters: from `from` (1:00) on, every new shouter of the crowd (spawner.ts `spawnCrowd`)
// takes one draw from the stream, and with `chance` it is elite: its health is `health` times its
// row's, it is drawn with a gold outline, and where it goes down (through `damageEnemy`, which
// queues it) a small chest is laid (loot.ts `LOOT_SMALL_CHEST`: 1 reward, no reel, no hold). A boss
// or a static thing is never elite, and none is made while a boss is up (its draw is still taken,
// so the stream doesn't depend on the bosses). Nothing here allocates per frame.

import { LOOT_SMALL_CHEST, placeLoot } from './loot.ts'
import type { Run } from './run.ts'
import { ELITE_CHANCE, ELITE_FROM, ELITE_HEALTH } from './tuning.ts'
import type { Ms } from './types.ts'

/** The elites' numbers a run reads (`RunConfig.elites`), so tests and later tasks can pass changed copies. */
export interface EliteTuning {
  /** Run time from which a new shouter can be elite, in ms. */
  readonly from: Ms
  /** Each new shouter's chance to be elite (0: none ever; the draw is still taken). */
  readonly chance: number
  /** An elite's health is its row's times this. */
  readonly health: number
}

export const ELITE_TUNING: EliteTuning = { from: ELITE_FROM, chance: ELITE_CHANCE, health: ELITE_HEALTH }

/** No elites (the draws are still taken, so the stream is the same as with them). */
export const NO_ELITES: EliteTuning = { ...ELITE_TUNING, chance: 0 }

/**
 * Right after this step's `spawnCrowd`: from `from` on, one draw from `run.eventRng` per shouter it
 * spawned (in spawn order), each made elite (`makeElite`) on a draw below `chance`, unless it is a
 * boss or a static thing or a boss is up (`run.boss.tracked`).
 */
export function rollElites(run: Run): void {
  const tuning = run.config.elites
  const { spawner, enemies } = run
  if (spawner.spawnedCount === 0 || run.elapsed < tuning.from) return
  const kinds = run.config.crowd.kinds
  const fight = run.boss.tracked > 0
  for (let n = 0; n < spawner.spawnedCount; n++) {
    const i = spawner.spawned[n]
    const roll = run.eventRng.next()
    if (fight || roll >= tuning.chance || enemies.alive[i] === 0) continue
    const kind = kinds[enemies.kind[i]]
    if (kind.boss || kind.fixed === true) continue
    makeElite(run, i)
  }
}

/** Makes the shouter in slot `i` elite: marked, its health times the tuning's `health`. */
export function makeElite(run: Run, i: number): void {
  const pool = run.enemies
  pool.elite[i] = 1
  pool.health[i] *= run.config.elites.health
}

/**
 * Lays a small chest where each elite gone down since the last call fell (the pool's elite queue,
 * filled by `damageEnemy`), in the order they fell, and empties the queue. Before the loot's turn,
 * so one that fell under Hagy is opened this step.
 */
export function dropEliteChests(run: Run): void {
  const pool = run.enemies
  for (let n = 0; n < pool.eliteFalls; n++) {
    placeLoot(run.loot, pool.eliteX[n], pool.eliteY[n], LOOT_SMALL_CHEST, 0, run.config.loot)
  }
  pool.eliteFalls = 0
}
