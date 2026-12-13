// Achievements and the starting weapons they open. Every run starts with one weapon (the yellow
// card until the player picks another); each achievement opens one more to start with. An
// achievement is a rule over a run's summary (`RunResult`: "win without taking a hit", "evolve 3
// weapons in one run") or over the lifetime stats ("silence 3000 shouters"). They are checked when
// a run is settled into the save (progress/economy.ts `recordRun`), never during one, and earned
// ids go into the save's `achievements` in the order they were earned.
//
// A total is also counted as had whenever the stats reach it, listed or not (a save from before
// this task, or one restored from a code), so a weapon never shows locked with its need already
// met. "Win without taking a hit" counts hits (`hitsTaken`), not health, so healing doesn't help
// it and a revive doesn't excuse the hit that needed it. Ids the game doesn't know (a newer game's
// achievement) are kept in the save and open nothing. The save's `startWeapon` is used only while
// its weapon is open; otherwise the run starts with the card. All pure but `pickStartWeapon`.

import { ACHIEVEMENT_RUN_EVOLUTIONS, ACHIEVEMENT_TOTAL_BOSSES, ACHIEVEMENT_TOTAL_KILLS } from '../game/tuning.ts'
import type { RunResult, WeaponId } from '../game/types.ts'
import { START_WEAPON_IDS } from '../game/weapons.ts'
import type { RunConfig } from '../game/run.ts'
import type { KeyValueStorage } from '../storage.ts'
import { DEFAULT_START_WEAPON, loadSave, writeSave, type LifetimeStats, type Save } from './save.ts'

/** Stable keys the save uses (never rename once players have saves). */
export type AchievementId = 'silencer' | 'boss-hunter' | 'triple-evolution' | 'untouched'

/** A lifetime total that a `total` rule can ask for. */
export type TotalStat = 'kills' | 'bossesBeaten' | 'wins' | 'evolutions'

export type AchievementRule =
  /** Over every run: the lifetime `stat` at least `atLeast`. */
  | { readonly kind: 'total'; readonly stat: TotalStat; readonly atLeast: number }
  /** In one run, win or lose: at least `atLeast` weapons evolved (by cards or chests). */
  | { readonly kind: 'evolutions'; readonly atLeast: number }
  /** Beating The Choir without one hit taken. */
  | { readonly kind: 'untouched-win' }

export interface Achievement {
  readonly id: AchievementId
  /** The starting weapon it opens. */
  readonly weapon: WeaponId
  readonly rule: AchievementRule
}

/** In the weapons' order (the whistle, the steam, the slipper, the VAR), easier first. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'silencer', weapon: 'whistle', rule: { kind: 'total', stat: 'kills', atLeast: ACHIEVEMENT_TOTAL_KILLS } },
  { id: 'boss-hunter', weapon: 'steam', rule: { kind: 'total', stat: 'bossesBeaten', atLeast: ACHIEVEMENT_TOTAL_BOSSES } },
  { id: 'triple-evolution', weapon: 'slipper', rule: { kind: 'evolutions', atLeast: ACHIEVEMENT_RUN_EVOLUTIONS } },
  { id: 'untouched', weapon: 'var', rule: { kind: 'untouched-win' } },
]

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id)

/** The number a rule's words name ("{n}"), or `null` for a rule without one. */
export function ruleCount(rule: AchievementRule): number | null {
  return rule.kind === 'untouched-win' ? null : rule.atLeast
}

/** Whether a finished run (with the lifetime stats once it is counted in them) meets `rule`. */
export function ruleMet(rule: AchievementRule, result: RunResult, stats: LifetimeStats): boolean {
  switch (rule.kind) {
    case 'total':
      return totalMet(rule, stats)
    case 'evolutions':
      return result.evolutions >= rule.atLeast
    case 'untouched-win':
      return result.won && result.hitsTaken === 0
  }
}

function totalMet(rule: Extract<AchievementRule, { kind: 'total' }>, stats: LifetimeStats): boolean {
  return stats[rule.stat] >= rule.atLeast
}

/** For a total: how far the stats are toward it (`have` capped at `need`); `null` for a one-run feat. */
export function totalProgress(rule: AchievementRule, stats: LifetimeStats): { readonly have: number; readonly need: number } | null {
  if (rule.kind !== 'total') return null
  return { have: Math.min(stats[rule.stat], rule.atLeast), need: rule.atLeast }
}

/** Whether `save` has `achievement`: listed as earned, or a total its stats already reach. */
export function hasAchievement(save: Pick<Save, 'achievements' | 'stats'>, achievement: Achievement): boolean {
  if (save.achievements.includes(achievement.id)) return true
  return achievement.rule.kind === 'total' && totalMet(achievement.rule, save.stats)
}

/**
 * `save` (its stats already counting the run) with the achievements `result` earns added, in
 * order after those it had, and which they were. Nothing new: the same save.
 */
export function withAchievements(
  save: Save,
  result: RunResult,
  list: readonly Achievement[] = ACHIEVEMENTS,
): { readonly save: Save; readonly earned: readonly AchievementId[] } {
  const earned = list
    .filter((a) => !save.achievements.includes(a.id) && ruleMet(a.rule, result, save.stats))
    .map((a) => a.id)
  if (earned.length === 0) return { save, earned }
  return { save: { ...save, achievements: [...save.achievements, ...earned] }, earned }
}

/** The achievement that opens `weapon`, or `null` for one open from the start (the card). */
export function achievementFor(weapon: WeaponId, list: readonly Achievement[] = ACHIEVEMENTS): Achievement | null {
  return list.find((a) => a.weapon === weapon) ?? null
}

/** Whether a run can start with `weapon`: the card always, any other once its achievement is had. */
export function startWeaponOpen(
  save: Pick<Save, 'achievements' | 'stats'>,
  weapon: WeaponId,
  list: readonly Achievement[] = ACHIEVEMENTS,
): boolean {
  if (weapon === DEFAULT_START_WEAPON) return true
  const achievement = achievementFor(weapon, list)
  return achievement !== null && hasAchievement(save, achievement)
}

/** The weapons a run can start with, in the weapons' order (of `START_WEAPON_IDS`: never the flag yet). */
export function openStartWeapons(
  save: Pick<Save, 'achievements' | 'stats'>,
  list: readonly Achievement[] = ACHIEVEMENTS,
): WeaponId[] {
  return START_WEAPON_IDS.filter((id) => startWeaponOpen(save, id, list))
}

/** The weapon the next run starts with: the one picked while it is open, else the card. */
export function startWeaponFor(save: Pick<Save, 'achievements' | 'stats' | 'startWeapon'>, list: readonly Achievement[] = ACHIEVEMENTS): WeaponId {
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
