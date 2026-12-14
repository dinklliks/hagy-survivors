// Achievements and what they open. Every run starts with one weapon (the yellow card until the
// player picks another); an achievement opens one thing (`unlock`): another weapon to start with, a
// character to play as, a hat to wear, or coins (paid once, when it is earned). An achievement is a
// rule over a run's summary (`RunResult`: "win without taking a hit", "evolve 3 weapons in one
// run", a jackpot, kills or elites in one run, a time in extra time, a win as a character, a merge),
// over the lifetime stats ("silence 3000 shouters") or over what the save holds (a place won at a
// level, the daily game's streak). They are checked when a run is settled into the save
// (progress/economy.ts `recordRun`), never during one, and earned ids go into the save's
// `achievements` in the order they were earned.
//
// A lasting one (a total, a place won) is also counted as had whenever the save reaches it,
// listed or not (a save from before it existed, or one restored from a code), so a weapon or a
// character never shows locked with its need already met. "Win without taking a hit" counts hits
// (`hitsTaken`), not health, so healing doesn't help it and a revive doesn't excuse the hit that
// needed it. Ids the game doesn't know (a newer game's achievement) are kept in the save and open
// nothing. The save's `startWeapon` is used only while its weapon is open; otherwise the run starts
// with the card. The weapons a run can start with are the card and those an achievement opens
// (`startWeaponIds`). All pure but `pickStartWeapon`.

import type { CharacterId } from '../game/characters.ts'
import { ACHIEVEMENT_RUN_EVOLUTIONS, ACHIEVEMENT_TOTAL_BOSSES, ACHIEVEMENT_TOTAL_KILLS } from '../game/tuning.ts'
import type { HatId, Ms, PlaceId, RunResult, WeaponId } from '../game/types.ts'
import { MERGED_IDS, WEAPON_IDS } from '../game/weapons.ts'
import type { RunConfig } from '../game/run.ts'
import type { KeyValueStorage } from '../storage.ts'
import { DEFAULT_START_WEAPON, loadSave, writeSave, type LifetimeStats, type Save } from './save.ts'

/** Stable keys the save uses (never rename once players have saves). */
export type AchievementId =
  | 'silencer'
  | 'boss-hunter'
  | 'triple-evolution'
  | 'untouched'
  | 'meet-linesman'
  | 'meet-fourth'
  | 'meet-var-ref'

/** A lifetime total that a `total` rule can ask for. */
export type TotalStat = 'kills' | 'bossesBeaten' | 'wins' | 'evolutions'

export type AchievementRule =
  /** Over every run: the lifetime `stat` at least `atLeast`. */
  | { readonly kind: 'total'; readonly stat: TotalStat; readonly atLeast: number }
  /** In one run, win or lose: at least `atLeast` weapons evolved (by cards or chests). */
  | { readonly kind: 'evolutions'; readonly atLeast: number }
  /** Beating The Choir without one hit taken. */
  | { readonly kind: 'untouched-win' }
  /**
   * In the save: `place` won (`null`: any place) at `level` or higher (0: won at all; a level won
   * is the save's `placeLevels`). Extra time and the daily game never count as a place won.
   */
  | { readonly kind: 'place-won'; readonly place: PlaceId | null; readonly level: number }
  /** In the save as the run is settled: the daily game's streak at least `atLeast` days. */
  | { readonly kind: 'daily-streak'; readonly atLeast: number }
  /** In one run, win or lose: at least `atLeast` shouters silenced. */
  | { readonly kind: 'run-kills'; readonly atLeast: number }
  /** In one run: a chest that landed on the jackpot. */
  | { readonly kind: 'jackpot' }
  /** In one run, win or lose: at least `atLeast` elite shouters down. */
  | { readonly kind: 'run-elites'; readonly atLeast: number }
  /** An extra-time run that lasted at least `atLeast`. */
  | { readonly kind: 'extra-time'; readonly atLeast: Ms }
  /** A run won as `character`. */
  | { readonly kind: 'character-win'; readonly character: CharacterId }
  /** In one run: two weapons merged into one (a combined evolution). */
  | { readonly kind: 'merge' }

/** What an achievement opens: a starting weapon, a character, a hat, or coins paid once. */
export type AchievementUnlock =
  | { readonly weapon: WeaponId }
  | { readonly character: CharacterId }
  | { readonly hat: HatId }
  | { readonly coins: number }

export interface Achievement {
  readonly id: AchievementId
  readonly unlock: AchievementUnlock
  readonly rule: AchievementRule
}

/**
 * The starting weapons first, in the weapons' order (the whistle, the steam, the slipper, the
 * VAR), easier first; then the characters, each opened by winning his place (in the picker's order).
 */
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'silencer', unlock: { weapon: 'whistle' }, rule: { kind: 'total', stat: 'kills', atLeast: ACHIEVEMENT_TOTAL_KILLS } },
  { id: 'boss-hunter', unlock: { weapon: 'steam' }, rule: { kind: 'total', stat: 'bossesBeaten', atLeast: ACHIEVEMENT_TOTAL_BOSSES } },
  { id: 'triple-evolution', unlock: { weapon: 'slipper' }, rule: { kind: 'evolutions', atLeast: ACHIEVEMENT_RUN_EVOLUTIONS } },
  { id: 'untouched', unlock: { weapon: 'var' }, rule: { kind: 'untouched-win' } },
  { id: 'meet-linesman', unlock: { character: 'linesman' }, rule: { kind: 'place-won', place: 'hall', level: 0 } },
  { id: 'meet-fourth', unlock: { character: 'fourth' }, rule: { kind: 'place-won', place: 'base', level: 0 } },
  { id: 'meet-var-ref', unlock: { character: 'var-ref' }, rule: { kind: 'place-won', place: 'beach', level: 0 } },
]

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id)

/** What of the save a rule can read besides the stats (left out: nothing won, no streak). */
export type AchievementState = Partial<Pick<Save, 'placesWon' | 'placeLevels' | 'daily'>>

/** What of the save says which achievements are had: those listed, and the state a lasting one reads. */
export type AchievementSave = Pick<Save, 'achievements' | 'stats'> & AchievementState

/**
 * The number a rule's words name ("{n}"), or `null` for a rule without one: a level for a place
 * won above the base, whole minutes for extra time.
 */
export function ruleCount(rule: AchievementRule): number | null {
  switch (rule.kind) {
    case 'untouched-win':
    case 'jackpot':
    case 'character-win':
    case 'merge':
      return null
    case 'place-won':
      return rule.level > 0 ? rule.level : null
    case 'extra-time':
      return Math.floor(rule.atLeast / 60_000)
    default:
      return rule.atLeast
  }
}

/**
 * Whether a finished run (with the lifetime stats once it is counted in them, and `save`'s places
 * and streak once it is recorded) meets `rule`.
 */
export function ruleMet(rule: AchievementRule, result: RunResult, stats: LifetimeStats, save: AchievementState = {}): boolean {
  switch (rule.kind) {
    case 'total':
      return totalMet(rule, stats)
    case 'evolutions':
      return result.evolutions >= rule.atLeast
    case 'untouched-win':
      return result.won && result.hitsTaken === 0
    case 'place-won':
      return placeWonMet(rule, save)
    case 'daily-streak':
      return (save.daily?.streak ?? 0) >= rule.atLeast
    case 'run-kills':
      return result.kills >= rule.atLeast
    case 'jackpot':
      return result.jackpots > 0
    case 'run-elites':
      return result.elites >= rule.atLeast
    case 'extra-time':
      return result.extra && result.elapsed >= rule.atLeast
    case 'character-win':
      return result.won && result.character === rule.character
    case 'merge':
      return result.weapons.some((id) => MERGED_IDS.some((merged) => merged === id))
  }
}

function totalMet(rule: Extract<AchievementRule, { kind: 'total' }>, stats: LifetimeStats): boolean {
  return stats[rule.stat] >= rule.atLeast
}

function placeWonMet(rule: Extract<AchievementRule, { kind: 'place-won' }>, save: AchievementState): boolean {
  const levels = save.placeLevels ?? {}
  return (save.placesWon ?? []).some(
    (place) => (rule.place === null || place === rule.place) && (rule.level <= 0 || (levels[place] ?? 0) >= rule.level),
  )
}

/** Whether a rule is about what lasts (a total, a place won), so the save alone says it is met. */
function lasting(rule: AchievementRule, save: AchievementSave): boolean {
  if (rule.kind === 'total') return totalMet(rule, save.stats)
  if (rule.kind === 'place-won') return placeWonMet(rule, save)
  return false
}

/** For a total: how far the stats are toward it (`have` capped at `need`); `null` for any other rule. */
export function totalProgress(rule: AchievementRule, stats: LifetimeStats): { readonly have: number; readonly need: number } | null {
  if (rule.kind !== 'total') return null
  return { have: Math.min(stats[rule.stat], rule.atLeast), need: rule.atLeast }
}

/** Whether `save` has `achievement`: listed as earned, or a lasting one its save already reaches. */
export function hasAchievement(save: AchievementSave, achievement: Achievement): boolean {
  return save.achievements.includes(achievement.id) || lasting(achievement.rule, save)
}

/** The coins the achievements `ids` pay between them (the coin ones; unknown ids pay nothing). */
export function achievementCoins(ids: readonly string[], list: readonly Achievement[] = ACHIEVEMENTS): number {
  let coins = 0
  for (const a of list) if ('coins' in a.unlock && ids.includes(a.id)) coins += a.unlock.coins
  return coins
}

/**
 * `save` (its stats, places and streak already counting the run) with the achievements `result`
 * earns added, in order after those it had, and which they were, plus the coins the coin ones pay
 * (each paid once: an achievement is earned once). Nothing new: the same save.
 */
export function withAchievements(
  save: Save,
  result: RunResult,
  list: readonly Achievement[] = ACHIEVEMENTS,
): { readonly save: Save; readonly earned: readonly AchievementId[] } {
  const earned = list
    .filter((a) => !save.achievements.includes(a.id) && ruleMet(a.rule, result, save.stats, save))
    .map((a) => a.id)
  if (earned.length === 0) return { save, earned }
  const coins = achievementCoins(earned, list)
  return { save: { ...save, coins: save.coins + coins, achievements: [...save.achievements, ...earned] }, earned }
}

/** The achievement that opens `weapon`, or `null` for one open from the start (the card) or opened by none. */
export function achievementFor(weapon: WeaponId, list: readonly Achievement[] = ACHIEVEMENTS): Achievement | null {
  return list.find((a) => 'weapon' in a.unlock && a.unlock.weapon === weapon) ?? null
}

/** The achievement that opens character `id`, or `null` for one no achievement opens (Hagy). */
export function achievementForCharacter(id: CharacterId, list: readonly Achievement[] = ACHIEVEMENTS): Achievement | null {
  return list.find((a) => 'character' in a.unlock && a.unlock.character === id) ?? null
}

/** The weapons a run can ever start with, in the weapons' order: the card and each one an achievement opens. */
export function startWeaponIds(list: readonly Achievement[] = ACHIEVEMENTS): WeaponId[] {
  return WEAPON_IDS.filter((id) => id === DEFAULT_START_WEAPON || achievementFor(id, list) !== null)
}

/** Whether a run can start with `weapon`: the card always, any other once its achievement is had. */
export function startWeaponOpen(
  save: AchievementSave,
  weapon: WeaponId,
  list: readonly Achievement[] = ACHIEVEMENTS,
): boolean {
  if (weapon === DEFAULT_START_WEAPON) return true
  const achievement = achievementFor(weapon, list)
  return achievement !== null && hasAchievement(save, achievement)
}

/** The weapons a run can start with now, in the weapons' order (of `startWeaponIds`). */
export function openStartWeapons(save: AchievementSave, list: readonly Achievement[] = ACHIEVEMENTS): WeaponId[] {
  return startWeaponIds(list).filter((id) => startWeaponOpen(save, id, list))
}

/** The weapon the next run starts with: the one picked while it is open, else the card. */
export function startWeaponFor(save: AchievementSave & Pick<Save, 'startWeapon'>, list: readonly Achievement[] = ACHIEVEMENTS): WeaponId {
  return startWeaponOpen(save, save.startWeapon, list) ? save.startWeapon : DEFAULT_START_WEAPON
}

/** `base` with Hagy starting with `weapon` alone (`base` itself when it already does). */
export function withStartWeapon(base: RunConfig, weapon: WeaponId): RunConfig {
  const same = base.startWeapons.length === 1 && base.startWeapons[0] === weapon
  return same ? base : { ...base, startWeapons: [weapon] }
}

/** Why a pick didn't happen. */
export type PickRefusal = 'locked' | 'unsaved'

/** `save` with `weapon` as the starting weapon, or `locked` when it isn't open. */
export function chooseStartWeapon(
  save: Save,
  weapon: WeaponId,
  list: readonly Achievement[] = ACHIEVEMENTS,
): { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: 'locked' } {
  if (!startWeaponOpen(save, weapon, list)) return { ok: false, reason: 'locked' }
  return { ok: true, save: save.startWeapon === weapon ? save : { ...save, startWeapon: weapon } }
}

/**
 * Loads the save, sets `weapon` as the starting weapon and writes it back. Refused (`locked`, or
 * `unsaved` when the save can't be written) changes nothing; `save` is what is stored then.
 */
export function pickStartWeapon(
  storage: KeyValueStorage | undefined,
  weapon: WeaponId,
): { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: PickRefusal; readonly save: Save } {
  const before = loadSave(storage)
  const chosen = chooseStartWeapon(before, weapon)
  if (!chosen.ok) return { ok: false, reason: chosen.reason, save: before }
  if (!writeSave(storage, chosen.save)) return { ok: false, reason: 'unsaved', save: before }
  return chosen
}
