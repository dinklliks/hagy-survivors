// The crowd by the minute: a place's table of rows (`Wave`, the street's is STREET_WAVES), each
// from a run time on, with a spawn rate per kind and a health scale. The spawner reads the row the
// run is in (spawner.ts `spawnCrowd`); moving on to the next row sends a `wave` event once, which
// drives a short banner (naming a kind that shows up for the first time).
// Nothing here allocates per frame: the row is found by walking forward from the run's current one.

import type { Run } from './run.ts'
import type { EnemyKindTuning, GameEvent, Ms, ShouterKindId, Wave } from './types.ts'

/** No row at all (an empty table): nobody spawns. */
export const NO_WAVE: Wave = { from: 0, rates: [], health: 1 }

/**
 * The row of `table` that run time `elapsed` falls in: the last one whose `from` it has reached
 * (0 before the first row's start, and for a time before 0). -1 for an empty table.
 */
export function waveAt(table: readonly Wave[], elapsed: Ms): number {
  if (table.length === 0) return -1
  let index = 0
  while (index + 1 < table.length && table[index + 1].from <= elapsed) index++
  return index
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
 * on to (a long step could pass two; the table never goes back), a `wave` event is sent.
 */
export function stepWave(run: Run): Wave {
  const table = run.config.crowd.waves
  const now = waveAt(table, run.elapsed)
  while (run.wave < now) {
    run.wave++
    const event: GameEvent = {
      type: 'wave',
      wave: run.wave,
      arrives: arrivingKind(table, run.wave, run.config.crowd.kinds),
    }
    run.events.push(event)
  }
  return waveRow(table, run.wave)
}
