// The weapons: a registry (each weapon's 5 levels of numbers from tuning.ts, its partner passive
// and its evolved form) and the list a run owns. Every frame each owned weapon counts its cooldown
// down; once it's ready the weapon is used, and the cooldown starts again only if it did something
// (a card with no shouter in range waits, ready, and goes the moment one comes near). A weapon is
// used at most once a frame. Each weapon's behaviour lives in `weapons/<id>.ts`.

import type { Run } from './run.ts'
import {
  CARD_LEVELS,
  CARD_RADIUS,
  CARD_SPREAD,
  CARD_TARGET_RANGE,
  FINAL_WHISTLE_BAND,
  FINAL_WHISTLE_COOLDOWN,
  FINAL_WHISTLE_DAMAGE,
  FINAL_WHISTLE_PUSH,
  FINAL_WHISTLE_RADIUS_SCALE,
  FINAL_WHISTLE_SPEED,
  RED_CARD_BOUNCES,
  RED_CARD_BOUNCE_RANGE,
  RED_CARD_DAMAGE,
  RED_CARD_SPEED,
  SLIPPER_LEVELS,
  SLIPPER_RADIUS,
  SLIPPER_TARGET_RANGE,
  STEAM_LEVELS,
  VAR_BEAM_WIDTH,
  VAR_LEVELS,
  WEAPON_LEVELS,
  WHISTLE_BAND,
  WHISTLE_LEVELS,
} from './tuning.ts'
import type {
  CardLevel,
  EvolvedWeaponId,
  Ms,
  PassiveId,
  SlipperLevel,
  SteamLevel,
  VarLevel,
  WeaponId,
  WeaponLevel,
  WhistleLevel,
} from './types.ts'
import { throwCards, throwRedCards } from './weapons/card.ts'
import { throwSlippers } from './weapons/slipper.ts'
import { steamTick } from './weapons/steam.ts'
import { fireBeam } from './weapons/var.ts'
import { blowFinalWhistle, blowWhistle } from './weapons/whistle.ts'

/** What every weapon has in the registry. */
export interface WeaponDef<L extends WeaponLevel = WeaponLevel> {
  readonly id: WeaponId
  /** Level 1 first; WEAPON_LEVELS of them. */
  readonly levels: readonly L[]
  /**
   * The passive that, with this weapon at its top level, lets it evolve; `null` while it has no
   * evolution yet (steam, the slipper and the VAR until task 30, which pairs them with hot blood,
   * the legs and sharp eye), so it's never offered one.
   */
  readonly partner: PassiveId | null
  /** What it evolves into, or `null` while it has no evolution yet. */
  readonly evolved: EvolvedWeaponId | null
}

/**
 * The red card, the yellow card's evolved form: what differs from the top yellow card (the rest,
 * its count with the pocket's cards, its cooldown and range, comes from the card's top level).
 */
export interface RedCardTuning {
  readonly damage: number
  /** m/s. */
  readonly speed: number
  /** Times it turns to a new shouter after a hit (it hits `bounces + 1`). */
  readonly bounces: number
  /** How far from a hit it looks for the next shouter, in metres. */
  readonly bounceRange: number
}

/** The yellow card: thrown at the nearest shouter. */
export interface CardDef extends WeaponDef<CardLevel> {
  /** A card's hit radius, in metres. */
  readonly radius: number
  /** It's thrown only at a shouter this close, in metres. */
  readonly targetRange: number
  /** Radians between two cards of one throw. */
  readonly spread: number
  /** The red card, once evolved. */
  readonly red: RedCardTuning
}

/**
 * "שריקת סיום", the whistle's evolved form: a wider, harder ring that pushes back. Its radius is
 * the whistle's top level's (lungs included) times `radiusScale`.
 */
export interface FinalWhistleTuning {
  readonly damage: number
  readonly cooldown: Ms
  readonly radiusScale: number
  /** m/s the ring grows at. */
  readonly speed: number
  /** The ring's thickness as a hit, in metres. */
  readonly band: number
  /** The most it pushes one shouter back, in metres. */
  readonly push: number
}

/** The whistle: a ring wave that grows from where Hagy blew it (weapons/whistle.ts). */
export interface WhistleDef extends WeaponDef<WhistleLevel> {
  /** The ring's thickness as a hit, in metres (WHISTLE_BAND). */
  readonly band: number
  /** "שריקת סיום", once evolved. */
  readonly final: FinalWhistleTuning
}

/** The steam aura around Hagy, hurting on a tick (weapons/steam.ts). */
export type SteamDef = WeaponDef<SteamLevel>

/** Mom's slipper: flies out along his facing and comes back (weapons/slipper.ts). */
export interface SlipperDef extends WeaponDef<SlipperLevel> {
  /** A slipper's hit radius, in metres. */
  readonly radius: number
  /** It's thrown only while a shouter is this close to Hagy, in metres. */
  readonly targetRange: number
}

/** The VAR beam: a line from Hagy sweeping an arc across the nearest shouter (weapons/var.ts). */
export interface VarDef extends WeaponDef<VarLevel> {
  /** The line's width as a hit, in metres. */
  readonly width: number
}

/** Every weapon by id. */
export interface WeaponRegistry {
  readonly card: CardDef
  readonly whistle: WhistleDef
  readonly steam: SteamDef
  readonly slipper: SlipperDef
  readonly var: VarDef
}

export const WEAPONS: WeaponRegistry = {
  card: {
    id: 'card',
    levels: CARD_LEVELS,
    partner: 'pocket',
    evolved: 'red-card',
    radius: CARD_RADIUS,
    targetRange: CARD_TARGET_RANGE,
    spread: CARD_SPREAD,
    red: {
      damage: RED_CARD_DAMAGE,
      speed: RED_CARD_SPEED,
      bounces: RED_CARD_BOUNCES,
      bounceRange: RED_CARD_BOUNCE_RANGE,
    },
  },
  whistle: {
    id: 'whistle',
    levels: WHISTLE_LEVELS,
    partner: 'lungs',
    evolved: 'final-whistle',
    band: WHISTLE_BAND,
    final: {
      damage: FINAL_WHISTLE_DAMAGE,
      cooldown: FINAL_WHISTLE_COOLDOWN,
      radiusScale: FINAL_WHISTLE_RADIUS_SCALE,
      speed: FINAL_WHISTLE_SPEED,
      band: FINAL_WHISTLE_BAND,
      push: FINAL_WHISTLE_PUSH,
    },
  },
  steam: {
    id: 'steam',
    levels: STEAM_LEVELS,
    // Hot blood, with the evolved form (task 30).
    partner: null,
    evolved: null,
  },
  slipper: {
    id: 'slipper',
    levels: SLIPPER_LEVELS,
    // The legs, with the evolved form (task 30).
    partner: null,
    evolved: null,
    radius: SLIPPER_RADIUS,
    targetRange: SLIPPER_TARGET_RANGE,
  },
  var: {
    id: 'var',
    levels: VAR_LEVELS,
    // Sharp eye, with the evolved form (task 30).
    partner: null,
    evolved: null,
    width: VAR_BEAM_WIDTH,
  },
}

/** Every weapon id, in the registry's order. */
export const WEAPON_IDS: readonly WeaponId[] = ['card', 'whistle', 'steam', 'slipper', 'var']

/** A weapon a run holds. */
export interface OwnedWeapon {
  readonly id: WeaponId
  /** 1..WEAPON_LEVELS. */
  level: number
  /** Turned into its evolved form (the red card, "שריקת סיום"); it keeps its slot and its level. */
  evolved: boolean
  /** ms until it can be used again; 0 or less is ready. */
  cooldown: Ms
}

/**
 * Adds weapon `id` to `owned` at level 1, ready at once, and returns it. A weapon already owned is
 * returned unchanged (never twice in the list).
 */
export function giveWeapon(owned: OwnedWeapon[], id: WeaponId): OwnedWeapon {
  const had = owned.find((w) => w.id === id)
  if (had !== undefined) return had
  const weapon: OwnedWeapon = { id, level: 1, evolved: false, cooldown: 0 }
  owned.push(weapon)
  return weapon
}

/** The top level of `def` (WEAPON_LEVELS, or fewer if its table is shorter). */
export function topLevel(def: WeaponDef): number {
  return Math.min(WEAPON_LEVELS, def.levels.length)
}

/** The numbers of `def` at `level` (clamped to 1..its last level). */
export function levelOf<L extends WeaponLevel>(def: WeaponDef<L>, level: number): L {
  const k = Math.max(1, Math.min(topLevel(def), Math.floor(level)))
  return def.levels[k - 1]
}

/**
 * Counts every owned weapon's cooldown down by `dt` ms and uses each one that is ready. A use that
 * did something adds the level's cooldown (keeping what the frame overshot, so the pace doesn't
 * drift with the frame rate); one that found nothing to do waits at 0.
 */
export function stepWeapons(run: Run, dt: Ms): void {
  for (const weapon of run.weapons) {
    weapon.cooldown -= dt
    if (weapon.cooldown > 0) continue
    const cooldown = useWeapon(run, weapon)
    weapon.cooldown = cooldown === null ? 0 : Math.max(0, weapon.cooldown + cooldown)
  }
}

/**
 * Uses `weapon` once, in its evolved form once it has evolved, with its numbers from `run.stats`
 * (the passives folded in); returns its cooldown when it did something, else null.
 */
function useWeapon(run: Run, weapon: OwnedWeapon): Ms | null {
  switch (weapon.id) {
    case 'card': {
      const def = run.stats.weapons.card
      const level = levelOf(def, weapon.level)
      if (weapon.evolved) return throwRedCards(run, def, level) ? level.cooldown : null
      return throwCards(run, def, level) ? level.cooldown : null
    }
    case 'whistle': {
      const def = run.stats.weapons.whistle
      const level = levelOf(def, weapon.level)
      if (weapon.evolved) return blowFinalWhistle(run, def, level) ? def.final.cooldown : null
      return blowWhistle(run, level, def.band) ? level.cooldown : null
    }
    case 'steam': {
      const level = levelOf(run.stats.weapons.steam, weapon.level)
      return steamTick(run, level) ? level.cooldown : null
    }
    case 'slipper': {
      const def = run.stats.weapons.slipper
      const level = levelOf(def, weapon.level)
      return throwSlippers(run, def, level) ? level.cooldown : null
    }
    case 'var': {
      const def = run.stats.weapons.var
      const level = levelOf(def, weapon.level)
      return fireBeam(run, def, level) ? level.cooldown : null
    }
  }
}

/** The id a weapon shows as in results: its evolved form's once it has evolved (and has one). */
export function shownId(weapon: OwnedWeapon, registry: WeaponRegistry = WEAPONS): WeaponId | EvolvedWeaponId {
  return weapon.evolved ? (registry[weapon.id].evolved ?? weapon.id) : weapon.id
}
