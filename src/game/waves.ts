// The crowd by the minute: a place's table of rows (`Wave`, the street's is STREET_WAVES), each
// from a run time on, with a spawn rate per kind and a health scale. The spawner reads the row the
// run is in (spawner.ts `spawnCrowd`); moving on to the next row sends a `wave` event once, which
// drives a short banner (naming a kind that shows up for the first time).
// In extra time (places.ts `extraConfig`) the table keeps rising past its last row (`WaveGrowth`):
// a new row every so often, made from the last one with more of everyone, all tougher. Those rows
// are filled into one object the run keeps (`GrownWave`), never made anew.
// Nothing here allocates per frame: the row is found by walking forward from the run's current one.

import type { Run } from './run.ts'
import { EXTRA_HEALTH_STEP, EXTRA_RATE_GROWTH, EXTRA_RATE_MAX, EXTRA_WAVE_EVERY } from './tuning.ts'
import type { EnemyKindTuning, GameEvent, Ms, ShouterKindId, Wave } from './types.ts'

/** How a table keeps rising past its last row (extra time); a run's is `null` when it doesn't. */
export interface WaveGrowth {
  /** A new row this often after the last row's start, in ms. */
  readonly every: Ms
  /** Each new row's rates are the last row's times this once more per row... */
  readonly rateGrowth: number
  /** ... but never above the last row's times this. */
  readonly rateMax: number
  /** Each new row's health scale is this much above the one before. */
  readonly healthStep: number
}

export const EXTRA_GROWTH: WaveGrowth = {
  every: EXTRA_WAVE_EVERY,
  rateGrowth: EXTRA_RATE_GROWTH,
  rateMax: EXTRA_RATE_MAX,
  healthStep: EXTRA_HEALTH_STEP,
}

/** A row past the table, refilled in place by `grownRow` (one per run). */
export interface GrownWave {
  from: Ms
  /** One entry per kind in the kinds table. */
  readonly rates: number[]
  health: number
}

/** An empty grown row for a kinds table of `kindCount` kinds. */
export function createGrownWave(kindCount: number): GrownWave {
  return { from: 0, rates: new Array<number>(kindCount).fill(0), health: 1 }
}

/** No row at all (an empty table): nobody spawns. */
export const NO_WAVE: Wave = { from: 0, rates: [], health: 1 }

/**
 * The row of `table` that run time `elapsed` falls in: the last one whose `from` it has reached
 * (0 before the first row's start, and for a time before 0). -1 for an empty table. With a
 * `growth`, a time past the last row's start by a whole `every` or more is in a grown row: the
 * last row's index plus how many `every`s have passed since it started.
 */
export function waveAt(table: readonly Wave[], elapsed: Ms, growth: WaveGrowth | null = null): number {
  if (table.length === 0) return -1
  let index = 0
  while (index + 1 < table.length && table[index + 1].from <= elapsed) index++
  if (growth !== null && growth.every > 0 && index === table.length - 1) {
    const past = elapsed - table[index].from
    if (past >= growth.every) index += Math.floor(past / growth.every)
  }
  return index
}

/**
 * Grown row `index` (past the end of a non-empty `table`), filled into `into` and returned: it
 * starts `every` × n after the last row's start, its rates are the last row's times
 * `rateGrowth`^n (at most `rateMax` times them) and its health scale is the last row's plus
 * `healthStep` × n, n being how far past the last row it is. An index inside the table (or an empty
 * table) gives that row as it is (`waveRow`), `into` untouched.
 */
export function grownRow(table: readonly Wave[], index: number, growth: WaveGrowth, into: GrownWave): Wave {
  const lastIndex = table.length - 1
  if (lastIndex < 0 || index <= lastIndex) return waveRow(table, index)
  const last = table[lastIndex]
  const n = index - lastIndex
  const scale = Math.min(Math.max(1, growth.rateMax), Math.pow(Math.max(1, growth.rateGrowth), n))
  into.from = last.from + growth.every * n
  for (let k = 0; k < into.rates.length; k++) into.rates[k] = (last.rates[k] ?? 0) * scale
  into.health = (last.health > 0 ? last.health : 1) + growth.healthStep * n
  return into
}

/** Row `index` of `table`, or NO_WAVE for an index it doesn't have (an empty table). */
export function waveRow(table: readonly Wave[], index: number): Wave {
  return table[index] ?? NO_WAVE
}

/**
 * An ordinary kind showing up for the first time in row `index`: its rate is above 0 there and
 * in no earlier row. The first such kind in table order, or `null`. Bosses never count.
 */
export function arrivingKind(
  table: readonly Wave[],
  index: number,
  kinds: readonly EnemyKindTuning[],
): ShouterKindId | null {
  const row = table[index]
  if (row === undefined) return null
  for (let k = 0; k < kinds.length; k++) {
    const kind = kinds[k]
    if (kind.boss || !((row.rates[k] ?? 0) > 0)) continue
    let before = false
    for (let w = 0; w < index && !before; w++) before = (table[w].rates[k] ?? 0) > 0
    if (!before) return kind.id as ShouterKindId
  }
  return null
}

/**
 * Moves `run.wave` on to the row its clock is in now and returns that row. For each row it moves
 * on to (a long step could pass two; the table never goes back), a `wave` event is sent. A grown
 * row (extra time) is `run.grown`, refilled.
 */
export function stepWave(run: Run): Wave {
  const { waves: table, growth } = run.config.crowd
  const now = waveAt(table, run.elapsed, growth)
  while (run.wave < now) {
    run.wave++
    const event: GameEvent = {
      type: 'wave',
      wave: run.wave,
      arrives: arrivingKind(table, run.wave, run.config.crowd.kinds),
    }
    run.events.push(event)
  }
  return growth !== null ? grownRow(table, run.wave, growth, run.grown) : waveRow(table, run.wave)
}
