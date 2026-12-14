// Coins and the lifetime stats, settled once when a run ends (win or lose), never during one: a
// run the browser drops in the background is gone with its coins (accepted for 7-minute runs).
//
// A run pays from its summary (`RunResult`): one coin per KILLS_PER_COIN shouters silenced, some
// per full minute survived and per boss beaten, a bonus for beating The Choir, plus the coins it
// found on the way (the coins filler, a chest with nothing else to give), and DAILY_FIRST_BONUS for
// the daily game's first try of the day, all of it LEVEL_PAY_PERCENT more per place level the run
// was played at, less what it spent at the wandering seller (pay.ts `coinsFor`). `recordRun` adds the pay, the run's counts, one more run,
// whether a chest has ever been opened, for a win the place won (which opens the next place:
// progress/unlocks.ts) and its level when higher than the best (which opens the next level), for extra time, the place's best time if it beat it
// (progress/records.ts) (a daily run does neither: it only pays and counts), the achievements the
// run (or the new totals, places and streak) earned, each opening a starting weapon, a character, a
// hat or paying coins (progress/achievements.ts), the characters now opened (progress/characters.ts),
// and what the run met that the album hadn't seen (progress/album.ts), to a save (pure). A run
// with a cheat on (`result.cheated`, ui/settings.ts) adds its pay and nothing else;
// `settleRun` loads the save, records the run and writes it back through `KeyValueStorage`, saying
// whether an extra-time run set a record and which achievements it earned.

import type { PlaceId, RunResult } from '../game/types.ts'
import type { KeyValueStorage } from '../storage.ts'
import { withAchievements, type AchievementId } from './achievements.ts'
import { withSeen } from './album.ts'
import { withCharacters } from './characters.ts'
import { ECONOMY, coinsFor, whole, type EconomyTuning } from './pay.ts'
import { withExtraTime, type ExtraRecord } from './records.ts'
import { loadSave, writeSave, type Save } from './save.ts'
import { withLevelWin, withWin } from './unlocks.ts'

// What a run pays lives in pay.ts (the sim's seller reads it too); kept importable from here.
export { ECONOMY, coinsFor, type EconomyTuning } from './pay.ts'

/**
 * `save` with a finished run added: its coins, its counts in the lifetime stats, one more run, and
 * in `place` (when given) for a win, that place won (and its level, when higher than the best
 * there), and for extra time, its time as the place's
 * best when it is longer; then the achievements it earned (a total, a place or the streak checked
 * with the run counted), with the coins the coin ones pay; then every character whose achievement
 * is now had (`withCharacters`); and the ids the run met that the save hasn't seen (`withSeen`, the album).
 * A daily run (`result.daily`) opens nothing and sets no record: it never counts as the place won
 * nor as its extra time, only in the coins, stats, runs, achievements and the album. A cheat run
 * (`result.cheated`) adds only its coins: no stats, no run, no win or level, no record, no
 * achievement, no character and nothing for the album.
 */
export function recordRun(
  save: Save,
  result: RunResult,
  coins: number = coinsFor(result),
  place: PlaceId | null = null,
): Save {
  if (result.cheated) return { ...save, coins: save.coins + whole(coins) }
  const stats = save.stats
  // A daily run is played in a place but never counts for it.
  const inPlace = result.daily === null ? place : null
  const won = result.won && inPlace !== null ? withWin(save, inPlace) : save
  // Extra time is always the base level: it never moves the place's levels.
  const leveled = result.won && !result.extra && inPlace !== null ? withLevelWin(won, inPlace, result.placeLevel) : won
  const timed = result.extra && inPlace !== null ? withExtraTime(leveled, inPlace, result.elapsed).save : leveled
  const counted: Save = {
    ...timed,
    coins: save.coins + whole(coins),
    stats: {
      kills: stats.kills + whole(result.kills),
      hitsTaken: stats.hitsTaken + whole(result.hitsTaken),
      evolutions: stats.evolutions + whole(result.evolutions),
      bossesBeaten: stats.bossesBeaten + whole(result.bossesBeaten),
      wins: stats.wins + (result.won ? 1 : 0),
      timePlayed: stats.timePlayed + Math.max(0, result.elapsed),
      bestLevel: Math.max(stats.bestLevel, whole(result.level)),
    },
    runs: save.runs + 1,
    openedChest: save.openedChest || result.chests > 0,
  }
  return withCharacters(withAchievements(withSeen(counted, result.met), result).save)
}

/** A run settled into the save. */
export interface Settled {
  /** What the run paid (found coins included; the coins its achievements paid are in the save, not here). */
  readonly coins: number
  /** The save with the run in it (what was written, or would have been). */
  readonly save: Save
  /** False when nothing could be written (no storage, a full or blocked one, a newer game's save). */
  readonly saved: boolean
  /** For extra time in a place: how its time stands against the place's best; otherwise `null`. */
  readonly record: ExtraRecord | null
  /** Achievements this run earned (each opens a starting weapon, a character, a hat or pays coins), in order; usually none. */
  readonly earned: readonly AchievementId[]
}

/**
 * Loads the save, adds the run that just ended in `place` (`recordRun`) and writes it back. Call
 * once per run.
 */
export function settleRun(
  storage: KeyValueStorage | undefined,
  result: RunResult,
  place: PlaceId | null = null,
  tuning: EconomyTuning = ECONOMY,
): Settled {
  const coins = coinsFor(result, tuning)
  const before = loadSave(storage)
  const save = recordRun(before, result, coins, place)
  const record =
    result.extra && result.daily === null && !result.cheated && place !== null
      ? withExtraTime(before, place, result.elapsed).record
      : null
  const earned = save.achievements.filter((id): id is AchievementId => !before.achievements.includes(id))
  return { coins, save, saved: writeSave(storage, save), record, earned }
}
