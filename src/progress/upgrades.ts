// The shop's permanent upgrades, bought between runs with coins: max health, speed and XP gain,
// each with 5 levels at rising prices (tuning.ts). A level bought stays for every run after.
//
// The save keeps the bought level by upgrade id (`Save.upgrades`); `upgradeLevels` reads it,
// ignoring ids this game doesn't know and clamping to each upgrade's top level. `applyUpgrades`
// turns a run's base config into the one a run is created with (pure, nothing else changes):
// - max health: `hagy.maxHealth` plus `step` per level (the run starts at that health; food still
//   heals FOOD_HEAL and the health filler FILLER_HEALTH, so healing isn't scaled with it);
// - speed: `hagy.maxSpeed` × (1 + `step` × level) (the legs passive multiplies on top in a run);
// - XP gain: every level of the curve costs (1 + `step` × level) times less XP, which is the same
//   as each token giving that much more, without touching the sim.
// `buyUpgrade` is the pure purchase; `purchase` loads the save, buys and writes it back, and
// changes nothing when it can't be written.

import type { RunConfig } from '../game/run.ts'
import {
  UPGRADE_HEALTH_PRICES,
  UPGRADE_HEALTH_STEP,
  UPGRADE_SPEED_PRICES,
  UPGRADE_SPEED_STEP,
  UPGRADE_XP_PRICES,
  UPGRADE_XP_STEP,
} from '../game/tuning.ts'
import type { KeyValueStorage } from '../storage.ts'
import { loadSave, writeSave, type Save } from './save.ts'

/** A stable key the save uses (never shown; don't rename once players have saves). */
export type UpgradeId = 'health' | 'speed' | 'xp'

/** In the shop's order. */
export const UPGRADE_IDS: readonly UpgradeId[] = ['health', 'speed', 'xp']

export interface UpgradeDef {
  /** The price of each level, from the first; its length is the top level. */
  readonly prices: readonly number[]
  /** What one level adds: health points (`health`), or a share (`speed`, `xp`). */
  readonly step: number
}

export type UpgradeTable = Readonly<Record<UpgradeId, UpgradeDef>>

export const UPGRADES: UpgradeTable = {
  health: { prices: UPGRADE_HEALTH_PRICES, step: UPGRADE_HEALTH_STEP },
  speed: { prices: UPGRADE_SPEED_PRICES, step: UPGRADE_SPEED_STEP },
  xp: { prices: UPGRADE_XP_PRICES, step: UPGRADE_XP_STEP },
}

/** Bought levels by upgrade, 0 for none. */
export type UpgradeLevels = Readonly<Record<UpgradeId, number>>

export const NO_UPGRADES: UpgradeLevels = { health: 0, speed: 0, xp: 0 }

/** An upgrade's top level. */
export function topUpgradeLevel(id: UpgradeId, table: UpgradeTable = UPGRADES): number {
  return table[id].prices.length
}

/** `level` as a whole number from 0 to the upgrade's top level. */
function clampLevel(id: UpgradeId, level: unknown, table: UpgradeTable): number {
  if (typeof level !== 'number' || !Number.isFinite(level) || level <= 0) return 0
  return Math.min(Math.floor(level), topUpgradeLevel(id, table))
}

/** The levels a save holds: unknown ids are ignored, a level past the top counts as the top. */
export function upgradeLevels(save: Pick<Save, 'upgrades'>, table: UpgradeTable = UPGRADES): UpgradeLevels {
  const saved = save.upgrades
  const has = (id: UpgradeId) => Object.prototype.hasOwnProperty.call(saved, id)
  return {
    health: clampLevel('health', has('health') ? saved.health : 0, table),
    speed: clampLevel('speed', has('speed') ? saved.speed : 0, table),
    xp: clampLevel('xp', has('xp') ? saved.xp : 0, table),
  }
}

/** The price of the level after `level`, or `null` at the top. */
export function nextPrice(id: UpgradeId, level: number, table: UpgradeTable = UPGRADES): number | null {
  const prices = table[id].prices
  const l = clampLevel(id, level, table)
  return l < prices.length ? prices[l] : null
}

/** What `level` levels of an upgrade add in all: health points, or a share (0.08 for 8%). */
export function upgradeBonus(id: UpgradeId, level: number, table: UpgradeTable = UPGRADES): number {
  return table[id].step * clampLevel(id, level, table)
}

/** `base` with the bought levels folded in (a new object; `base` is untouched). */
export function applyUpgrades(base: RunConfig, levels: UpgradeLevels, table: UpgradeTable = UPGRADES): RunConfig {
  const health = upgradeBonus('health', levels.health, table)
  const speed = 1 + upgradeBonus('speed', levels.speed, table)
  const gain = 1 + upgradeBonus('xp', levels.xp, table)
  if (health === 0 && speed === 1 && gain === 1) return base
  return {
    ...base,
    hagy: { ...base.hagy, maxHealth: base.hagy.maxHealth + health, maxSpeed: base.hagy.maxSpeed * speed },
    xp: {
      ...base.xp,
      first: base.xp.first / gain,
      earlyStep: base.xp.earlyStep / gain,
      lateStep: base.xp.lateStep / gain,
    },
  }
}

/** Why a purchase didn't happen. */
export type BuyRefusal = 'top' | 'coins' | 'unsaved'

export type BuyResult = { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: BuyRefusal }

/**
 * `save` with one more level of `id` bought and its price paid. Refused at the top level (`top`)
 * or without the coins (`coins`). Other fields, and unknown upgrade ids, are kept.
 */
export function buyUpgrade(save: Save, id: UpgradeId, table: UpgradeTable = UPGRADES): BuyResult {
  const level = upgradeLevels(save, table)[id]
  const price = nextPrice(id, level, table)
  if (price === null) return { ok: false, reason: 'top' }
  if (save.coins < price) return { ok: false, reason: 'coins' }
  return { ok: true, save: { ...save, coins: save.coins - price, upgrades: { ...save.upgrades, [id]: level + 1 } } }
}

/** A purchase through storage, with the save as it stands afterwards (unchanged when refused). */
export interface Purchase {
  readonly result: BuyResult
  readonly save: Save
}

/**
 * Loads the save, buys one level of `id` and writes it back. When the save can't be written (no
 * storage, a full or blocked one, a newer game's save) the purchase is refused as `unsaved` and
 * nothing changes: coins aren't taken for a level that wouldn't last.
 */
export function purchase(storage: KeyValueStorage | undefined, id: UpgradeId, table: UpgradeTable = UPGRADES): Purchase {
  const save = loadSave(storage)
  const result = buyUpgrade(save, id, table)
  if (!result.ok) return { result, save }
  if (!writeSave(storage, result.save)) return { result: { ok: false, reason: 'unsaved' }, save }
  return { result, save: result.save }
}
