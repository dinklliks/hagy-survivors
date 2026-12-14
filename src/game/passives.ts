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
// - Luck: more critical hits, and a chest's size draw leans toward the bigger sizes (chest.ts)
//   (and the penalty spot's partner: "פנדל!").
// - Armour: every hit on Hagy costs a little less (run.ts `hurtHagy`), never below 1 (and the
//   offside flag's partner: "קו נבדל").
// - "Amount": one more of every weapon's things: a card, a slipper, a VAR line, a whistle ring
//   (a moment after the first), a steam tick per cooldown, a flag line, a penalty trap lying at
//   once, a stopwatch pulse and a rulebook book, the evolved forms included (and the rulebook's
//   partner: "ספר החוקים המלא").
// - Duration: the weapons' own effects last longer (the sauna's slow, the flag's lines, the
//   penalty traps, the stopwatch's freeze and the rulebook's orbit) (and the stopwatch's partner:
//   "זמן פציעות").
//
// Permanent upgrades (task 34) and places come in through the config, so they fold in here too:
// the second shop's luck, area and cooldown are the config's `critChance`/`chestLuck`,
// `areaScale` and `cooldownScale`, the base values the passives add to or multiply.

import type { HagyTuning } from './hagy.ts'
import type { RunConfig } from './run.ts'
import {
  AMOUNT_EXTRA,
  ARMOUR_BLOCK,
  DURATION_SCALE,
  HOT_BLOOD_COOLDOWN,
  LEGS_SPEED,
  LUCK_CHEST,
  LUCK_CRIT,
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
  'luck',
  'armour',
  'amount',
  'duration',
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
  /** Luck: added to the chance a weapon hit is critical. */
  readonly luckCrit: readonly number[]
  /** Luck: steps the chest's size weights move (`ChestTuning.luckShift` each). */
  readonly luckChest: readonly number[]
  /** Armour: taken off every hit on Hagy, never below 1. */
  readonly armour: readonly number[]
  /** "Amount": more of every weapon's things (cards, slippers, lines, rings, ticks). */
  readonly amountExtra: readonly number[]
  /** Duration: the weapons' own effects last this many times longer. */
  readonly durationScale: readonly number[]
}

export const PASSIVE_TUNING: PassiveTuning = {
  pocketCards: POCKET_CARDS,
  lungsRadius: LUNGS_RADIUS,
  legsSpeed: LEGS_SPEED,
  secondWindRegen: SECOND_WIND_REGEN,
  sharpEyeDamage: SHARP_EYE_DAMAGE,
  hotBloodCooldown: HOT_BLOOD_COOLDOWN,
  quietReachPickup: QUIET_REACH_PICKUP,
  luckCrit: LUCK_CRIT,
  luckChest: LUCK_CHEST,
  armour: ARMOUR_BLOCK,
  amountExtra: AMOUNT_EXTRA,
  durationScale: DURATION_SCALE,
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
  /** The whistle's and the steam's radius scale (lungs, on top of the config's `areaScale`), 1 without either. */
  readonly areaScale: number
  /** Hagy's top-speed scale (legs), 1 without it. */
  readonly speedScale: number
  /** Health back per second of run time (second wind), 0 without it. */
  readonly regen: number
  /** Every weapon's damage scale (sharp eye, on top of the config's `damageScale`), 1 without either. */
  readonly damageScale: number
  /** Every weapon's cooldown scale (hot blood, on top of the config's `cooldownScale`), 1 without either. */
  readonly cooldownScale: number
  /** The "שקט" tokens' pickup-radius scale (the quiet magnet), 1 without it. */
  readonly pickupScale: number
  /** The chance a weapon hit is critical (hits.ts): the config's plus luck's. */
  readonly critChance: number
  /** Steps the chest's size weights move toward the bigger sizes (the config's `chestLuck` plus luck's) (chest.ts). */
  readonly chestLuck: number
  /** Taken off every hit on Hagy (armour), 0 without it; a hit never goes below 1 (run.ts `hurtHagy`). */
  readonly armour: number
  /**
   * More of every weapon's things ("amount"), 0 without it. Already folded into `weapons` (counts,
   * lines, whistle rings, steam's cooldown); kept here for what reads it directly.
   */
  readonly extraAmount: number
  /** The weapons' own effects' length scale (duration), 1 without it; folded into `weapons` too. */
  readonly durationScale: number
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
  const areaScale = config.areaScale * passiveValue(tuning.lungsRadius, passiveLevel(passives, 'lungs'), 1)
  const speedScale = passiveValue(tuning.legsSpeed, passiveLevel(passives, 'legs'), 1)
  const regen = passiveValue(tuning.secondWindRegen, passiveLevel(passives, 'second-wind'), 0)
  const ds = config.damageScale * passiveValue(tuning.sharpEyeDamage, passiveLevel(passives, 'sharp-eye'), 1)
  const cs = config.cooldownScale * passiveValue(tuning.hotBloodCooldown, passiveLevel(passives, 'hot-blood'), 1)
  const pickupScale = passiveValue(tuning.quietReachPickup, passiveLevel(passives, 'quiet-reach'), 1)
  const luck = passiveLevel(passives, 'luck')
  const critChance = config.critChance + passiveValue(tuning.luckCrit, luck, 0)
  const chestLuck = config.chestLuck + passiveValue(tuning.luckChest, luck, 0)
  const armour = passiveValue(tuning.armour, passiveLevel(passives, 'armour'), 0)
  const extra = passiveValue(tuning.amountExtra, passiveLevel(passives, 'amount'), 0)
  const durationScale = passiveValue(tuning.durationScale, passiveLevel(passives, 'duration'), 1)
  // Steam's "one more tick per cooldown": the same ticks, closer together.
  const tickScale = cs / (1 + extra)
  const { card, whistle, steam, slipper, flag, penalty, stopwatch, rulebook } = config.weapons
  const beam = config.weapons.var
  return {
    extraCards,
    areaScale,
    speedScale,
    regen,
    damageScale: ds,
    cooldownScale: cs,
    pickupScale,
    critChance,
    chestLuck,
    armour,
    extraAmount: extra,
    durationScale,
    hagy: { ...config.hagy, maxSpeed: config.hagy.maxSpeed * speedScale },
    weapons: {
      ...config.weapons,
      card: {
        ...card,
        levels: card.levels.map((l) => ({ ...scaled(l, ds, cs), count: l.count + extraCards + extra })),
        red: { ...card.red, damage: card.red.damage * ds },
      },
      whistle: {
        ...whistle,
        levels: whistle.levels.map((l) => ({ ...scaled(l, ds, cs), radius: l.radius * areaScale })),
        final: { ...whistle.final, damage: whistle.final.damage * ds, cooldown: whistle.final.cooldown * cs },
        echoes: whistle.echoes + extra,
      },
      steam: {
        ...steam,
        levels: steam.levels.map((l) => ({ ...scaled(l, ds, tickScale), radius: l.radius * areaScale })),
        sauna: {
          ...steam.sauna,
          damage: steam.sauna.damage * ds,
          cooldown: steam.sauna.cooldown * tickScale,
          slow: steam.sauna.slow * durationScale,
        },
      },
      slipper: {
        ...slipper,
        levels: slipper.levels.map((l) => ({ ...scaled(l, ds, cs), count: l.count + extra })),
        storm: { ...slipper.storm, damage: slipper.storm.damage * ds, count: slipper.storm.count + extra },
      },
      var: {
        ...beam,
        levels: beam.levels.map((l) => scaled(l, ds, cs)),
        lines: beam.lines + extra,
        allAngles: { ...beam.allAngles, damage: beam.allAngles.damage * ds, lines: beam.allAngles.lines + extra },
        // A shorter cooldown turns the endless beams faster (they have no cooldown to shorten).
        endless: { ...beam.endless, damage: beam.endless.damage * ds, lines: beam.endless.lines + extra, turn: beam.endless.turn / cs },
      },
      flag: {
        ...flag,
        levels: flag.levels.map((l) => ({ ...scaled(l, ds, cs), life: l.life * durationScale })),
        lines: flag.lines + extra,
        offside: { ...flag.offside, damage: flag.offside.damage * ds },
      },
      penalty: {
        ...penalty,
        levels: penalty.levels.map((l) => ({ ...scaled(l, ds, cs), count: l.count + extra, life: l.life * durationScale })),
        kick: { ...penalty.kick, damage: penalty.kick.damage * ds },
      },
      stopwatch: {
        ...stopwatch,
        levels: stopwatch.levels.map((l) => ({ ...scaled(l, ds, cs), freeze: l.freeze * durationScale })),
        extraPulses: stopwatch.extraPulses + extra,
        injury: { ...stopwatch.injury, damage: stopwatch.injury.damage * ds },
      },
      rulebook: {
        ...rulebook,
        levels: rulebook.levels.map((l) => ({ ...scaled(l, ds, cs), count: l.count + extra, orbit: l.orbit * durationScale })),
        full: { ...rulebook.full, damage: rulebook.full.damage * ds, count: rulebook.full.count + extra },
      },
    },
    xp: { ...config.xp, pickupRadius: config.xp.pickupRadius * pickupScale },
  }
}
