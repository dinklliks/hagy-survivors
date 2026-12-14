// What a run pays (`coinsFor`), from its summary alone. Apart from economy.ts (which settles it
// into the save) so the sim can read it during a run (game/seller.ts: the wandering seller sells
// for the coins earned so far) without importing the save's modules, which import the places and
// so the run (a cycle). Imports only tuning from game/.

import type { RunResult } from '../game/types.ts'
import {
  COINS_PER_BOSS,
  COINS_PER_MINUTE,
  COINS_WIN_BONUS,
  DAILY_FIRST_BONUS,
  KILLS_PER_COIN,
  LEVEL_PAY_PERCENT,
  MAX_PLACE_LEVEL,
} from '../game/tuning.ts'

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

/**
 * The parts of a run's summary its pay reads: a `RunResult`, or the run's counts so far (the
 * seller, game/seller.ts, asks what the run would pay if it ended now).
 */
export type PaySummary = Pick<
  RunResult,
  'won' | 'elapsed' | 'kills' | 'bossesBeaten' | 'coins' | 'daily' | 'placeLevel' | 'spent'
>

/** A whole, non-negative count from a number that may be fractional, negative or not finite. */
export function whole(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * The coins a run pays when it ends, found coins included, plus DAILY_FIRST_BONUS for a daily
 * game's first try, all times 1 + LEVEL_PAY_PERCENT% per place level (rounded down), less what the
 * run spent at the wandering seller (`result.spent`): a whole number, 0 or more.
 */
export function coinsFor(result: PaySummary, tuning: EconomyTuning = ECONOMY): number {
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
  const scaled = Math.floor((pay * (100 + LEVEL_PAY_PERCENT * level)) / 100)
  return Math.max(0, scaled - whole(result.spent))
}
