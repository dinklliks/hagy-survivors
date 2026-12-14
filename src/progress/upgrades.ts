// The shop's permanent upgrades, bought between runs with coins: max health, speed and XP gain,
// each with 5 levels at rising prices (tuning.ts), and two one-time purchases with a single
// level, revive and reroll (`ONE_TIME_UPGRADES`). A level bought stays for every run after.
//
// The save keeps the bought level by upgrade id (`Save.upgrades`); `upgradeLevels` reads it,
// ignoring ids this game doesn't know and clamping to each upgrade's top level. `applyUpgrades`
// turns a run's base config into the one a run is created with (pure, nothing else changes):
// - max health: `hagy.maxHealth` plus `step` per level (the run starts at that health; food still
//   heals FOOD_HEAL and the health filler FILLER_HEALTH, so healing isn't scaled with it);
// - speed: `hagy.maxSpeed` × (1 + `step` × level) (the legs passive multiplies on top in a run);
// - XP gain: every level of the curve costs (1 + `step` × level) times less XP, which is the same
//   as each token giving that much more, without touching the sim;
// - revive: `revive.count`, the times a run may bring Hagy back at health 0 (game/revive.ts);
// - reroll: `offers.rerolls`, the times a run may roll the level-up's cards again (game/offers.ts).
// The second shop (`SECOND_SHOP_IDS`) opens once every first-shop item is at its top
// (`secondShopOpen`). Its levels are folded whether or not it is open: a first-shop sale that closes
// it keeps what was bought there working (and sellable, but nothing more is bought there until it
// opens again: `buyUpgrade`'s `closed`).
// - luck: `critChance` + UPGRADE_LUCK_CRIT and `chestLuck` + UPGRADE_LUCK_CHEST per level, the base
//   values the luck passive adds to (`statsFor`);
// - area: `areaScale` × (1 + `step` × level) (the whistle's and the steam's radius; lungs on top);
// - cooldown: `cooldownScale` × (1 − `step` × level) (every weapon's cooldown; hot blood on top);
// - magnet: `xp.pickupRadius` × (1 + `step` × level) (the quiet magnet on top);
// - cards (one-time): `offers.count` + 1, a 4th level-up card;
// - blocks, rerolls (levelled, apart from the one-time reroll): `offers.blocks` / `offers.rerolls`
//   + 1 per level.
// Both shops together are capped (`shopTotals`): `applyUpgrades` keeps the effective damage (the
// damage scale ÷ the cooldown scale; no item scales damage, so it is 1 ÷ the cooldown scale) within
// SHOP_DAMAGE_CAP and the max health within SHOP_HEALTH_CAP times the base's, by clamping the
// cooldown scale and the health added. The real tables stay inside both; the clamp guards retuning.
// `buyUpgrade` is the pure purchase; `purchase` loads the save, buys and writes it back, and
// changes nothing when it can't be written. Refunds are free: `sellUpgrade` takes off the top
// bought level and gives back its full price, and `refund` saves it the way `purchase` does.

import type { RunConfig } from '../game/run.ts'
import {
  HAGY_MAX_HEALTH,
  SHOP_DAMAGE_CAP,
  SHOP_HEALTH_CAP,
  UPGRADE_AREA_PRICES,
  UPGRADE_AREA_STEP,
  UPGRADE_BLOCKS_PRICES,
  UPGRADE_CARDS_PRICES,
  UPGRADE_COOLDOWN_PRICES,
  UPGRADE_COOLDOWN_STEP,
  UPGRADE_HEALTH_PRICES,
  UPGRADE_HEALTH_STEP,
  UPGRADE_LUCK_CHEST,
  UPGRADE_LUCK_CRIT,
  UPGRADE_LUCK_PRICES,
  UPGRADE_MAGNET_PRICES,
  UPGRADE_MAGNET_STEP,
  UPGRADE_REROLL_PRICES,
  UPGRADE_REROLLS_PRICES,
  UPGRADE_REVIVE_PRICES,
  UPGRADE_SPEED_PRICES,
  UPGRADE_SPEED_STEP,
  UPGRADE_XP_PRICES,
  UPGRADE_XP_STEP,
} from '../game/tuning.ts'
import type { KeyValueStorage } from '../storage.ts'
import { loadSave, writeSave, type Save } from './save.ts'

/** A stable key the save uses (never shown; don't rename once players have saves). */
export type UpgradeId =
  | 'health'
  | 'speed'
  | 'xp'
  | 'revive'
  | 'reroll'
  | 'luck'
  | 'area'
  | 'cooldown'
  | 'magnet'
  | 'cards'
  | 'blocks'
  | 'rerolls'

/** The first shop's items, in its order. */
export const FIRST_SHOP_IDS: readonly UpgradeId[] = ['health', 'speed', 'xp', 'revive', 'reroll']

/** The second shop's items, in its order (opened by `secondShopOpen`). */
export const SECOND_SHOP_IDS: readonly UpgradeId[] = ['luck', 'area', 'cooldown', 'magnet', 'cards', 'blocks', 'rerolls']

/** Every upgrade: the first shop's, then the second's. */
export const UPGRADE_IDS: readonly UpgradeId[] = [...FIRST_SHOP_IDS, ...SECOND_SHOP_IDS]

/** The one-time purchases: a single level, each giving a run that many uses (`step` 1 each). */
export const ONE_TIME_UPGRADES: readonly UpgradeId[] = ['revive', 'reroll', 'cards']

/** Whether `id` is a one-time purchase (revive, reroll, the 4th card) rather than a levelled upgrade. */
export function isOneTime(id: UpgradeId): boolean {
  return ONE_TIME_UPGRADES.includes(id)
}

export interface UpgradeDef {
  /** The price of each level, from the first; its length is the top level. */
  readonly prices: readonly number[]
  /**
   * What one level adds: health points (`health`), a share (`speed`, `xp`, `area`, `magnet`; taken
   * off for `cooldown`), luck levels (`luck`), or uses a run (`revive`, `reroll`, `blocks`,
   * `rerolls`; one more card for `cards`).
   */
  readonly step: number
}

export type UpgradeTable = Readonly<Record<UpgradeId, UpgradeDef>>

export const UPGRADES: UpgradeTable = {
  health: { prices: UPGRADE_HEALTH_PRICES, step: UPGRADE_HEALTH_STEP },
  speed: { prices: UPGRADE_SPEED_PRICES, step: UPGRADE_SPEED_STEP },
  xp: { prices: UPGRADE_XP_PRICES, step: UPGRADE_XP_STEP },
  revive: { prices: UPGRADE_REVIVE_PRICES, step: 1 },
  reroll: { prices: UPGRADE_REROLL_PRICES, step: 1 },
  luck: { prices: UPGRADE_LUCK_PRICES, step: 1 },
  area: { prices: UPGRADE_AREA_PRICES, step: UPGRADE_AREA_STEP },
  cooldown: { prices: UPGRADE_COOLDOWN_PRICES, step: UPGRADE_COOLDOWN_STEP },
  magnet: { prices: UPGRADE_MAGNET_PRICES, step: UPGRADE_MAGNET_STEP },
  cards: { prices: UPGRADE_CARDS_PRICES, step: 1 },
  blocks: { prices: UPGRADE_BLOCKS_PRICES, step: 1 },
  rerolls: { prices: UPGRADE_REROLLS_PRICES, step: 1 },
}

/** Bought levels by upgrade, 0 for none. */
export type UpgradeLevels = Readonly<Record<UpgradeId, number>>

export const NO_UPGRADES: UpgradeLevels = {
  health: 0,
  speed: 0,
  xp: 0,
  revive: 0,
  reroll: 0,
  luck: 0,
  area: 0,
  cooldown: 0,
  magnet: 0,
  cards: 0,
  blocks: 0,
  rerolls: 0,
}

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
  const level = (id: UpgradeId) => clampLevel(id, has(id) ? saved[id] : 0, table)
  return {
    health: level('health'),
    speed: level('speed'),
    xp: level('xp'),
    revive: level('revive'),
    reroll: level('reroll'),
    luck: level('luck'),
    area: level('area'),
    cooldown: level('cooldown'),
    magnet: level('magnet'),
    cards: level('cards'),
    blocks: level('blocks'),
    rerolls: level('rerolls'),
  }
}

/**
 * Whether the second shop is open: every first-shop item at its top level. Selling one below its
 * top closes it again (the second shop's levels already bought keep working: `applyUpgrades`).
 */
export function secondShopOpen(levels: UpgradeLevels, table: UpgradeTable = UPGRADES): boolean {
  return FIRST_SHOP_IDS.every((id) => levels[id] >= topUpgradeLevel(id, table))
}

/** The price of the level after `level`, or `null` at the top. */
export function nextPrice(id: UpgradeId, level: number, table: UpgradeTable = UPGRADES): number | null {
  const prices = table[id].prices
  const l = clampLevel(id, level, table)
  return l < prices.length ? prices[l] : null
}

/** What `level` levels of an upgrade add in all: health points, a share (0.08 for 8%), or uses a run. */
export function upgradeBonus(id: UpgradeId, level: number, table: UpgradeTable = UPGRADES): number {
  return table[id].step * clampLevel(id, level, table)
}

/** What both shops' levels give in all, before the cap (1 for none). */
export interface ShopTotals {
  /** Effective damage: the shops' damage scale (1: no item scales damage) ÷ their cooldown scale. */
  readonly damage: number
  /** Max health with the shops' health added, as a share of the health without it. */
  readonly health: number
}

/**
 * Both shops' damage and health totals for `levels`, uncapped (`applyUpgrades` clamps them to
 * SHOP_DAMAGE_CAP and SHOP_HEALTH_CAP). The health share is taken on `baseHealth`.
 */
export function shopTotals(
  levels: UpgradeLevels,
  table: UpgradeTable = UPGRADES,
  baseHealth: number = HAGY_MAX_HEALTH,
): ShopTotals {
  const cooldown = 1 - upgradeBonus('cooldown', levels.cooldown, table)
  return {
    damage: cooldown > 0 ? 1 / cooldown : Infinity,
    health: (baseHealth + upgradeBonus('health', levels.health, table)) / baseHealth,
  }
}

/**
 * `base` with the bought levels folded in (a new object; `base` is untouched), both shops' (the
 * second's whether or not it is open). `base` itself when nothing is bought. The cooldown scale is
 * clamped so the effective damage stays within SHOP_DAMAGE_CAP, and the health added so the max
 * health stays within SHOP_HEALTH_CAP times `base`'s (`shopTotals`).
 */
export function applyUpgrades(base: RunConfig, levels: UpgradeLevels, table: UpgradeTable = UPGRADES): RunConfig {
  if (UPGRADE_IDS.every((id) => upgradeBonus(id, levels[id], table) === 0)) return base
  const health = Math.min(upgradeBonus('health', levels.health, table), (SHOP_HEALTH_CAP - 1) * base.hagy.maxHealth)
  const speed = 1 + upgradeBonus('speed', levels.speed, table)
  const gain = 1 + upgradeBonus('xp', levels.xp, table)
  const revives = Math.round(upgradeBonus('revive', levels.revive, table))
  const luck = upgradeBonus('luck', levels.luck, table)
  const area = 1 + upgradeBonus('area', levels.area, table)
  const cooldown = Math.max(1 - upgradeBonus('cooldown', levels.cooldown, table), 1 / SHOP_DAMAGE_CAP)
  const magnet = 1 + upgradeBonus('magnet', levels.magnet, table)
  const cards = Math.round(upgradeBonus('cards', levels.cards, table))
  const blocks = Math.round(upgradeBonus('blocks', levels.blocks, table))
  const rerolls = Math.round(upgradeBonus('reroll', levels.reroll, table) + upgradeBonus('rerolls', levels.rerolls, table))
  return {
    ...base,
    revive: revives === 0 ? base.revive : { ...base.revive, count: base.revive.count + revives },
    offers:
      cards === 0 && rerolls === 0 && blocks === 0
        ? base.offers
        : {
            ...base.offers,
            count: base.offers.count + cards,
            rerolls: base.offers.rerolls + rerolls,
            blocks: base.offers.blocks + blocks,
          },
    hagy: { ...base.hagy, maxHealth: base.hagy.maxHealth + health, maxSpeed: base.hagy.maxSpeed * speed },
    xp: {
      ...base.xp,
      first: base.xp.first / gain,
      earlyStep: base.xp.earlyStep / gain,
      lateStep: base.xp.lateStep / gain,
      pickupRadius: base.xp.pickupRadius * magnet,
    },
    critChance: base.critChance + luck * UPGRADE_LUCK_CRIT,
    chestLuck: base.chestLuck + luck * UPGRADE_LUCK_CHEST,
    areaScale: base.areaScale * area,
    cooldownScale: base.cooldownScale * cooldown,
  }
}

/** Why a purchase didn't happen (`closed`: a second-shop item while `secondShopOpen` is false). */
export type BuyRefusal = 'top' | 'coins' | 'closed' | 'unsaved'

export type BuyResult = { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: BuyRefusal }

/**
 * `save` with one more level of `id` bought and its price paid. Refused at the top level (`top`),
 * for a second-shop item while the second shop is closed (`closed`: its levels can still be sold),
 * or without the coins (`coins`). Other fields, and unknown upgrade ids, are kept.
 */
export function buyUpgrade(save: Save, id: UpgradeId, table: UpgradeTable = UPGRADES): BuyResult {
  const levels = upgradeLevels(save, table)
  const level = levels[id]
  const price = nextPrice(id, level, table)
  if (price === null) return { ok: false, reason: 'top' }
  if (SECOND_SHOP_IDS.includes(id) && !secondShopOpen(levels, table)) return { ok: false, reason: 'closed' }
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

/** Why a sale didn't happen: nothing bought (`none`), or the save couldn't be written (`unsaved`). */
export type SellRefusal = 'none' | 'unsaved'

export type SellResult = { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: SellRefusal }

/** What selling back the top bought level of an upgrade gives: that level's full price, or `null` at 0. */
export function refundPrice(id: UpgradeId, level: number, table: UpgradeTable = UPGRADES): number | null {
  const l = clampLevel(id, level, table)
  return l > 0 ? table[id].prices[l - 1] : null
}

/**
 * `save` with the top bought level of `id` taken off and its full price given back. Refused with
 * nothing bought (`none`). A level saved past the top counts as the top (as `upgradeLevels` reads
 * it), so selling it leaves one below the top. Other fields, and unknown upgrade ids, are kept.
 */
export function sellUpgrade(save: Save, id: UpgradeId, table: UpgradeTable = UPGRADES): SellResult {
  const level = upgradeLevels(save, table)[id]
  const price = refundPrice(id, level, table)
  if (price === null) return { ok: false, reason: 'none' }
  return { ok: true, save: { ...save, coins: save.coins + price, upgrades: { ...save.upgrades, [id]: level - 1 } } }
}

/** A sale through storage, with the save as it stands afterwards (unchanged when refused). */
export interface Refund {
  readonly result: SellResult
  readonly save: Save
}

/**
 * Loads the save, sells back the top level of `id` and writes it back. When the save can't be
 * written the sale is refused as `unsaved` and nothing changes: no coins for a level kept.
 */
export function refund(storage: KeyValueStorage | undefined, id: UpgradeId, table: UpgradeTable = UPGRADES): Refund {
  const save = loadSave(storage)
  const result = sellUpgrade(save, id, table)
  if (!result.ok) return { result, save }
  if (!writeSave(storage, result.save)) return { result: { ok: false, reason: 'unsaved' }, save }
  return { result, save: result.save }
}
