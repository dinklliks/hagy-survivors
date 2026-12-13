// The passives a run holds (which ones, at what level) and what they do. A passive changes no
// behaviour itself: `statsFor` folds the run's config and its passives into the numbers the weapons
// and Hagy read (`run.stats`), and the run recomputes them on every pick, never per frame.
//
// - Bigger card pocket: more cards per yellow-card throw.
// - Stronger lungs: a bigger whistle ring and steam aura.
// - Faster legs: a higher top speed for Hagy (and the slipper's partner: the slipper storm).
// - "נשימה שנייה" (second wind): health creeps back while run time advances (run.ts applies it). It
//   is no weapon's partner, so it never evolves anything.
// - Sharp eye (the VAR's partner: "VAR מכל הזוויות"): every weapon hits harder, the evolved
//   forms included.
// - Hot blood (steam's partner: the sauna): every weapon comes back sooner (a shorter cooldown, a
//   steam tick's, the sauna's and "שריקת סיום"'s too).
// - The quiet magnet (`quiet-reach`): resting "שקט" tokens start flying to Hagy from further away.
//   Only the tokens: food, magnets and chests never fly. Its id and its card's name keep it apart
//   from the `magnet` drop.
//
// Permanent upgrades (task 34) and places come in through the config, so they fold in here too.

import type { HagyTuning } from './hagy.ts'
import type { RunConfig } from './run.ts'
import {
  HOT_BLOOD_COOLDOWN,
  LEGS_SPEED,
  LUNGS_RADIUS,
  POCKET_CARDS,
  QUIET_REACH_PICKUP,
  SECOND_WIND_REGEN,
  SHARP_EYE_DAMAGE,
} from './tuning.ts'
import type { PassiveId, WeaponLevel } from './types.ts'
import type { WeaponRegistry } from './weapons.ts'
import type { XpTuning } from './xp.ts'

/** Every passive id, in the order offers list them. */
export const PASSIVE_IDS: readonly PassiveId[] = [
  'pocket',
  'lungs',
  'legs',
  'second-wind',
  'sharp-eye',
  'hot-blood',
  'quiet-reach',
]

/** A passive a run holds. */
export interface OwnedPassive {
  readonly id: PassiveId
  /** 1..PASSIVE_LEVELS. */
  level: number
}

/**
 * Adds passive `id` to `owned` at level 1 and returns it. One already held is returned unchanged
 * (never twice in the list).
 */
export function givePassive(owned: OwnedPassive[], id: PassiveId): OwnedPassive {
  const had = owned.find((p) => p.id === id)
  if (had !== undefined) return had
  const passive: OwnedPassive = { id, level: 1 }
  owned.push(passive)
  return passive
}

/** The level of passive `id` in `owned`, or 0 when it isn't held. */
export function passiveLevel(owned: readonly OwnedPassive[], id: PassiveId): number {
  return owned.find((p) => p.id === id)?.level ?? 0
}

/**
 * What each passive level gives (`RunConfig.passives`), level 1 first, so places and upgrades can
 * pass changed copies without touching `tuning.ts`.
 */
export interface PassiveTuning {
  /** Pocket: extra cards per yellow-card throw. */
  readonly pocketCards: readonly number[]
  /** Lungs: the whistle's and the steam's radius times this. */
  readonly lungsRadius: readonly number[]
  /** Legs: Hagy's top speed times this. */
  readonly legsSpeed: readonly number[]
  /** Second wind: health back per second of run time. */
  readonly secondWindRegen: readonly number[]
  /** Sharp eye: every weapon's damage times this. */
  readonly sharpEyeDamage: readonly number[]
  /** Hot blood: every weapon's cooldown times this. */
  readonly hotBloodCooldown: readonly number[]
  /** The quiet magnet: the "שקט" tokens' pickup radius times this. */
  readonly quietReachPickup: readonly number[]
}

export const PASSIVE_TUNING: PassiveTuning = {
  pocketCards: POCKET_CARDS,
  lungsRadius: LUNGS_RADIUS,
  legsSpeed: LEGS_SPEED,
  secondWindRegen: SECOND_WIND_REGEN,
  sharpEyeDamage: SHARP_EYE_DAMAGE,
  hotBloodCooldown: HOT_BLOOD_COOLDOWN,
  quietReachPickup: QUIET_REACH_PICKUP,
}

/**
 * The entry of `table` for passive level `level` (clamped to the table's last entry), or `none`
 * when the passive isn't held (level 0) or the table is empty.
 */
export function passiveValue(table: readonly number[], level: number, none: number): number {
  const k = Math.min(table.length, Math.floor(level))
  return k >= 1 ? table[k - 1] : none
}

/**
 * The numbers a run plays with: its config with the passives (and, later, the permanent upgrades)
 * folded in. Weapons and Hagy read these, never the config's tables directly. Made by `statsFor`
 * when the run starts and after every pick; never changed in place.
 */
export interface RunStats {
  /** Extra cards per yellow-card throw (pocket), 0 without it. */
  readonly extraCards: number
  /** The whistle's and the steam's radius scale (lungs), 1 without it. */
  readonly areaScale: number
  /** Hagy's top-speed scale (legs), 1 without it. */
  readonly speedScale: number
  /** Health back per second of run time (second wind), 0 without it. */
  readonly regen: number
  /** Every weapon's damage scale (sharp eye, on top of the config's `damageScale`), 1 without either. */
  readonly damageScale: number
  /** Every weapon's cooldown scale (hot blood), 1 without it. */
  readonly cooldownScale: number
  /** The "שקט" tokens' pickup-radius scale (the quiet magnet), 1 without it. */
  readonly pickupScale: number
  /** The chance a weapon hit is critical (hits.ts): the config's, for now. */
  readonly critChance: number
  /** Hagy's numbers, top speed included. */
  readonly hagy: HagyTuning
  /**
   * Every weapon's numbers: the config's registry with each level's count, radii, damage and
   * cooldown folded in (the evolved forms' damage and cooldown too).
   */
  readonly weapons: WeaponRegistry
  /** The XP numbers, the pickup radius folded in. */
  readonly xp: XpTuning
}

/** `level` with its damage times `damage` and its cooldown times `cooldown`. */
function scaled<L extends WeaponLevel>(level: L, damage: number, cooldown: number): L {
  return { ...level, damage: level.damage * damage, cooldown: level.cooldown * cooldown }
}

/**
 * Folds `run.config` and `run.passives` into the numbers the weapons and Hagy read. Pure: makes new
 * tables (only on a pick, so a frame creates nothing) and changes neither argument.
 */
export function statsFor(run: {
  readonly config: RunConfig
  readonly passives: readonly OwnedPassive[]
}): RunStats {
  const { config, passives } = run
  const tuning = config.passives
  const extraCards = passiveValue(tuning.pocketCards, passiveLevel(passives, 'pocket'), 0)
  const areaScale = passiveValue(tuning.lungsRadius, passiveLevel(passives, 'lungs'), 1)
  const speedScale = passiveValue(tuning.legsSpeed, passiveLevel(passives, 'legs'), 1)
  const regen = passiveValue(tuning.secondWindRegen, passiveLevel(passives, 'second-wind'), 0)
  const ds = config.damageScale * passiveValue(tuning.sharpEyeDamage, passiveLevel(passives, 'sharp-eye'), 1)
  const cs = passiveValue(tuning.hotBloodCooldown, passiveLevel(passives, 'hot-blood'), 1)
  const pickupScale = passiveValue(tuning.quietReachPickup, passiveLevel(passives, 'quiet-reach'), 1)
  const { card, whistle, steam, slipper } = config.weapons
  const beam = config.weapons.var
  return {
    extraCards,
    areaScale,
    speedScale,
    regen,
    damageScale: ds,
    cooldownScale: cs,
    pickupScale,
    critChance: config.critChance,
    hagy: { ...config.hagy, maxSpeed: config.hagy.maxSpeed * speedScale },
    weapons: {
      ...config.weapons,
      card: {
        ...card,
        levels: card.levels.map((l) => ({ ...scaled(l, ds, cs), count: l.count + extraCards })),
        red: { ...card.red, damage: card.red.damage * ds },
      },
      whistle: {
        ...whistle,
        levels: whistle.levels.map((l) => ({ ...scaled(l, ds, cs), radius: l.radius * areaScale })),
        final: { ...whistle.final, damage: whistle.final.damage * ds, cooldown: whistle.final.cooldown * cs },
      },
      steam: {
        ...steam,
        levels: steam.levels.map((l) => ({ ...scaled(l, ds, cs), radius: l.radius * areaScale })),
        sauna: { ...steam.sauna, damage: steam.sauna.damage * ds, cooldown: steam.sauna.cooldown * cs },
      },
      slipper: {
        ...slipper,
        levels: slipper.levels.map((l) => scaled(l, ds, cs)),
        storm: { ...slipper.storm, damage: slipper.storm.damage * ds },
      },
      var: {
        ...beam,
        levels: beam.levels.map((l) => scaled(l, ds, cs)),
        allAngles: { ...beam.allAngles, damage: beam.allAngles.damage * ds },
      },
    },
    xp: { ...config.xp, pickupRadius: config.xp.pickupRadius * pickupScale },
  }
}
