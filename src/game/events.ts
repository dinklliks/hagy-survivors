// Events during the run (elite shouters, the VAR shrine), drawn from the run's own events stream
// (`run.eventRng`, `seed ^ EVENT_SEED_MIX`), so they never shift the crowd's spawns, the cards or
// the chests' draws: a seed replays the same events, and the daily game (one seed for everyone) has the same ones for everyone.
//
// Elite shouters: from `from` (1:00) on, every new shouter of the crowd (spawner.ts `spawnCrowd`)
// takes one draw from the stream, and with `chance` it is elite: its health is `health` times its
// row's, it is drawn with a gold outline, and where it goes down (through `damageEnemy`, which
// queues it) a small chest is laid (loot.ts `LOOT_SMALL_CHEST`: 1 reward, no reel, no hold). A boss
// or a static thing is never elite, and none is made while a boss is up (its draw is still taken,
// so the stream doesn't depend on the bosses). Nothing here allocates per frame.
//
// The VAR shrine (below): once a run, a VAR screen that doubles the crowd for a while when touched,
// and pays a chest with its reel for surviving it.

import { bossTime } from './bosses.ts'
import { openChest } from './chest.ts'
import { LOOT_SMALL_CHEST, placeLoot } from './loot.ts'
import type { Rng } from './rng.ts'
import type { Run } from './run.ts'
import {
  ELITE_CHANCE,
  ELITE_FROM,
  ELITE_HEALTH,
  SHRINE_DISTANCE,
  SHRINE_DURATION,
  SHRINE_FROM,
  SHRINE_REACH,
  SHRINE_SPAWN_SCALE,
  SHRINE_TO,
} from './tuning.ts'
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
 * filled by `damageEnemy`), in the order they fell, counts them (`run.elitesDown`) and empties the
 * queue. Before the loot's turn, so one that fell under Hagy is opened this step.
 */
export function dropEliteChests(run: Run): void {
  const pool = run.enemies
  for (let n = 0; n < pool.eliteFalls; n++) {
    placeLoot(run.loot, pool.eliteX[n], pool.eliteY[n], LOOT_SMALL_CHEST, 0, run.config.loot)
  }
  run.elitesDown += pool.eliteFalls
  pool.eliteFalls = 0
}

// ---------- The VAR shrine ----------
//
// Once a run, at a time drawn from the stream when the run is created (between `from` and `to`,
// 3:00 and 6:00, with the angle it will stand at round Hagy; the draws come before any elite's,
// so the crowd never moves them), a VAR screen on a stand appears `distance` metres from Hagy. It
// appears only while no boss is up or announced and its `duration` would end before the next
// boss's warning; otherwise it waits (and one standing untouched when that stops holding goes away
// and waits again, to come back next to Hagy when it holds). It never times out. Touching it starts
// `run.shrine.left` (`shrineStart`): the crowd's spawn rates are times `spawnScale` while it runs
// (`shrineSpawnScale`). When it runs out with Hagy still standing, `shrineEnd` and a chest opens
// with its reel where he stands (chest.ts `openChest`, a full chest: its size drawn, counted). A
// loss meanwhile ends the run, so it gives nothing. Run time only, so the cards and pauses hold it.

/** The shrine's numbers a run reads (`RunConfig.shrine`), so tests and later tasks can pass changed copies. */
export interface ShrineTuning {
  /** Its time is drawn between these run times, in ms (`to` ≤ `from`: exactly `from`; Infinity: never). */
  readonly from: Ms
  readonly to: Ms
  /** How long the doubled crowd lasts once touched, in ms. */
  readonly duration: Ms
  /** The crowd's spawn rates are times this while it runs. */
  readonly spawnScale: number
  /** It appears this far from Hagy, in metres. */
  readonly distance: number
  /** Hagy touches it within his body's radius plus this, in metres. */
  readonly reach: number
}

export const SHRINE_TUNING: ShrineTuning = {
  from: SHRINE_FROM,
  to: SHRINE_TO,
  duration: SHRINE_DURATION,
  spawnScale: SHRINE_SPAWN_SCALE,
  distance: SHRINE_DISTANCE,
  reach: SHRINE_REACH,
}

/** No shrine (its draws are still taken, so the stream is the same as with it). */
export const NO_SHRINE: ShrineTuning = { ...SHRINE_TUNING, from: Infinity, to: Infinity }

/** Where the run's shrine is: `waiting` for its time (or a fit), `standing` on the street, `running` (touched), `done`. */
export type ShrinePhase = 'waiting' | 'standing' | 'running' | 'done'

export interface ShrineState {
  phase: ShrinePhase
  /** The run time it may appear from (drawn at the run's start; Infinity: never). */
  readonly at: Ms
  /** The direction from Hagy it appears in, in radians (drawn at the run's start). */
  readonly angle: number
  /** Where it stands, on the ground, in metres (while `standing` or `running`, and where it last stood after). */
  x: number
  y: number
  /** ms of the doubled crowd left while `running` (0 otherwise). */
  left: Ms
}

/** The run's shrine: two draws from the events' stream (`rng`), its time and its angle, taken at once. */
export function createShrine(rng: Rng, tuning: ShrineTuning): ShrineState {
  const timeRoll = rng.next()
  const angleRoll = rng.next()
  const at = tuning.to > tuning.from ? tuning.from + (tuning.to - tuning.from) * timeRoll : tuning.from
  return { phase: 'waiting', at, angle: angleRoll * Math.PI * 2, x: 0, y: 0, left: 0 }
}

/**
 * Whether a shrine's run may start now: no boss up (`run.boss.tracked`) or announced
 * (`run.boss.warned`), and its `duration` from now ends by the next boss's warning.
 */
export function shrineFits(run: Run): boolean {
  if (run.boss.tracked > 0 || run.boss.warned) return false
  const bosses = run.config.bosses
  const warning = bossTime(bosses, run.boss.next) - bosses.warning
  return run.elapsed + run.config.shrine.duration <= warning
}

/** The crowd's spawn rates' scale now: the shrine's `spawnScale` while it runs, otherwise 1. */
export function shrineSpawnScale(run: Run): number {
  return run.shrine.left > 0 ? run.config.shrine.spawnScale : 1
}

/**
 * The shrine's turn, after the loot's (so a chest opened there this step comes first) and before
 * the tokens'. Running: counts down by `ms`; at 0 (and with no chest's reel open this step, else it
 * waits a step), `shrineEnd` and a chest with its reel where Hagy stands. Standing: gone back to
 * waiting once it no longer fits (`shrineFits`); touched, it starts (`shrineStart`). Waiting: from
 * its time on, it appears `distance` metres from Hagy at its angle as soon as it fits.
 */
export function stepShrine(run: Run, ms: Ms): void {
  const shrine = run.shrine
  const tuning = run.config.shrine
  const hagy = run.hagy
  if (shrine.phase === 'running') {
    shrine.left = Math.max(0, shrine.left - ms)
    if (shrine.left > 0 || run.chest !== null) return
    shrine.phase = 'done'
    run.events.push({ type: 'shrineEnd', x: hagy.x, y: hagy.y })
    openChest(run, hagy.x, hagy.y, true)
    return
  }
  if (shrine.phase === 'standing') {
    if (!shrineFits(run)) {
      shrine.phase = 'waiting'
      return
    }
    const reach = run.stats.hagy.radius + tuning.reach
    const dx = shrine.x - hagy.x
    const dy = shrine.y - hagy.y
    if (dx * dx + dy * dy > reach * reach) return
    shrine.phase = 'running'
    shrine.left = tuning.duration
    run.events.push({ type: 'shrineStart', x: shrine.x, y: shrine.y, duration: tuning.duration })
    return
  }
  if (shrine.phase === 'waiting' && run.elapsed >= shrine.at && shrineFits(run)) {
    shrine.phase = 'standing'
    shrine.x = hagy.x + Math.cos(shrine.angle) * tuning.distance
    shrine.y = hagy.y + Math.sin(shrine.angle) * tuning.distance
  }
}
