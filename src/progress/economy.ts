// Coins and the lifetime stats, settled once when a run ends (win or lose), never during one: a
// run the browser drops in the background is gone with its coins (accepted for 7-minute runs).
//
// A run pays from its summary (`RunResult`): one coin per KILLS_PER_COIN shouters silenced, some
// per full minute survived and per boss beaten, a bonus for beating The Choir, plus the coins it
// found on the way (the coins filler, a chest with nothing else to give), and DAILY_FIRST_BONUS for
// the daily game's first try of the day, all of it LEVEL_PAY_PERCENT more per place level the run
// was played at. `recordRun` adds the pay, the run's counts, one more run,
// whether a chest has ever been opened, for a win the place won (which opens the next place:
// progress/unlocks.ts) and its level when higher than the best (which opens the next level), for extra time, the place's best time if it beat it
// (progress/records.ts) (a daily run does neither: it only pays and counts), the characters now
// opened (progress/characters.ts), and the achievements the run (or the new totals) earned, each opening a starting weapon (progress/achievements.ts),
// to a save (pure); `settleRun` loads the save, records the run and writes it back through
// `KeyValueStorage`, saying whether an extra-time run set a record and which achievements it
// earned.

import type { PlaceId, RunResult } from '../game/types.ts'
import {
  COINS_PER_BOSS,
  COINS_PER_MINUTE,
  COINS_WIN_BONUS,
  DAILY_FIRST_BONUS,
  KILLS_PER_COIN,
  LEVEL_PAY_PERCENT,
  MAX_PLACE_LEVEL,
} from '../game/tuning.ts'
import type { KeyValueStorage } from '../storage.ts'
import { withAchievements, type AchievementId } from './achievements.ts'
import { withCharacters } from './characters.ts'
import { withExtraTime, type ExtraRecord } from './records.ts'
import { loadSave, writeSave, type Save } from './save.ts'
import { withLevelWin, withWin } from './unlocks.ts'

/** What a run pays, so places (and tests) can pass changed copies. */
export interface EconomyTuning {
  /** One coin per this many shouters silenced (rounded down). */
  readonly killsPerCoin: number
  /** Coins per full minute survived. */
  readonly perMinute: number
  /** Coins per boss beaten. */
  readonly perBoss: number
  /** Added for a win. */
  readonly winBonus: number
}

export const ECONOMY: EconomyTuning = {
  killsPerCoin: KILLS_PER_COIN,
  perMinute: COINS_PER_MINUTE,
  perBoss: COINS_PER_BOSS,
  winBonus: COINS_WIN_BONUS,
}

/** A whole, non-negative count from a number that may be fractional, negative or not finite. */
function whole(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * The coins a run pays when it ends, found coins included, plus DAILY_FIRST_BONUS for a daily
 * game's first try, all times 1 + LEVEL_PAY_PERCENT% per place level (rounded down): a whole
 * number, 0 or more.
 */
export function coinsFor(result: RunResult, tuning: EconomyTuning = ECONOMY): number {
  const kills = tuning.killsPerCoin > 0 ? whole(result.kills / tuning.killsPerCoin) : 0
  const minutes = whole(result.elapsed / 60_000)
  const pay =
    kills +
    whole(minutes * tuning.perMinute) +
    whole(result.bossesBeaten * tuning.perBoss) +
    (result.won ? whole(tuning.winBonus) : 0) +
    (result.daily?.first === true ? DAILY_FIRST_BONUS : 0) +
    whole(result.coins)
  const level = Math.min(MAX_PLACE_LEVEL, whole(result.placeLevel))
  // Whole percents, so the scale is exact (a level-3 run pays exactly 1.6×, rounded down once).
  return Math.floor((pay * (100 + LEVEL_PAY_PERCENT * level)) / 100)
}

/**
 * `save` with a finished run added: its coins, its counts in the lifetime stats, one more run, and
 * in `place` (when given) for a win, that place won (and its level, when higher than the best
 * there), and for extra time, its time as the place's
 * best when it is longer; every character whose condition is now met (`withCharacters`); then the
 * achievements it earned (a total checked with the run counted).
 * A daily run (`result.daily`) opens nothing and sets no record: it never counts as the place won
 * nor as its extra time, only in the coins, stats, runs and achievements.
 */
export function recordRun(
  save: Save,
  result: RunResult,
  coins: number = coinsFor(result),
  place: PlaceId | null = null,
): Save {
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
  return withAchievements(withCharacters(counted), result).save
}

/** A run settled into the save. */
export interface Settled {
  /** What the run paid (found coins included). */
  readonly coins: number
  /** The save with the run in it (what was written, or would have been). */
  readonly save: Save
  /** False when nothing could be written (no storage, a full or blocked one, a newer game's save). */
  readonly saved: boolean
  /** For extra time in a place: how its time stands against the place's best; otherwise `null`. */
  readonly record: ExtraRecord | null
  /** Achievements this run earned (each opens a starting weapon), in order; usually none. */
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
    result.extra && result.daily === null && place !== null
      ? withExtraTime(before, place, result.elapsed).record
      : null
  const earned = save.achievements.filter((id): id is AchievementId => !before.achievements.includes(id))
  return { coins, save, saved: writeSave(storage, save), record, earned }
}
