// The weapons: a registry (each weapon's 5 levels of numbers from tuning.ts, its partner passive
// and its evolved form) and the list a run owns. Every frame each owned weapon counts its cooldown
// down; once it's ready the weapon is used, and the cooldown starts again only if it did something
// (a card with no shouter in range waits, ready, and goes the moment one comes near). A weapon is
// used at most once a frame. Each weapon's behaviour lives in `weapons/<id>.ts`. Two evolved
// weapons of a merge (`MERGES`) can become one merged weapon in the first one's slot: it uses both
// evolved forms, each at its own numbers and on its own cooldown. One evolved weapon has a hidden
// second evolution (`SECRET`): "VAR מכל הזוויות" with duration at its top level turns into
// "VAR אינסופי" (`OwnedWeapon.secret`), which merges no further.

import type { Run } from './run.ts'
import {
  ALL_ANGLES_ARC,
  ALL_ANGLES_DAMAGE,
  ALL_ANGLES_LENGTH,
  ALL_ANGLES_LINES,
  ALL_ANGLES_SWEEP,
  ALL_ANGLES_WIDTH,
  CARD_LEVELS,
  CARD_RADIUS,
  CARD_SPREAD,
  CARD_TARGET_RANGE,
  ENDLESS_VAR_DAMAGE,
  ENDLESS_VAR_LENGTH,
  ENDLESS_VAR_LINES,
  ENDLESS_VAR_TURN,
  ENDLESS_VAR_WIDTH,
  FINAL_WHISTLE_BAND,
  FINAL_WHISTLE_COOLDOWN,
  FINAL_WHISTLE_DAMAGE,
  FINAL_WHISTLE_PUSH,
  FINAL_WHISTLE_RADIUS_SCALE,
  FINAL_WHISTLE_SPEED,
  FLAG_AHEAD,
  FLAG_BAND,
  FLAG_LEVELS,
  FLAG_TARGET_RANGE,
  FLAG_TICK,
  FLAG_TOUCH,
  FULL_RULEBOOK_COUNT,
  FULL_RULEBOOK_DAMAGE,
  FULL_RULEBOOK_RADIUS_SCALE,
  INJURY_TIME_DAMAGE,
  INJURY_TIME_FREEZE_SCALE,
  INJURY_TIME_RADIUS_SCALE,
  OFFSIDE_ANGLE,
  OFFSIDE_DAMAGE,
  OFFSIDE_LENGTH_SCALE,
  PENALTY_KICK_BLAST,
  PENALTY_KICK_BURST,
  PENALTY_KICK_DAMAGE,
  PENALTY_LEVELS,
  PENALTY_RADIUS,
  RED_CARD_BOUNCES,
  RED_CARD_BOUNCE_RANGE,
  RED_CARD_DAMAGE,
  RED_CARD_SPEED,
  RULEBOOK_BOOK_RADIUS,
  RULEBOOK_LEVELS,
  RULEBOOK_REHIT,
  RULEBOOK_SPIN,
  RULEBOOK_TARGET_RANGE,
  SAUNA_COOLDOWN,
  SAUNA_DAMAGE,
  SAUNA_RADIUS_SCALE,
  SAUNA_SLOW,
  SLIPPER_LEVELS,
  SLIPPER_RADIUS,
  SLIPPER_STORM_COUNT,
  SLIPPER_STORM_DAMAGE,
  SLIPPER_STORM_RADIUS,
  SLIPPER_STORM_SPEED,
  SLIPPER_STORM_TURN,
  SLIPPER_TARGET_RANGE,
  STEAM_LEVELS,
  STOPWATCH_LEVELS,
  STOPWATCH_PULSE_GAP,
  VAR_BEAM_WIDTH,
  VAR_LEVELS,
  WEAPON_LEVELS,
  WHISTLE_BAND,
  WHISTLE_ECHO_GAP,
  WHISTLE_LEVELS,
} from './tuning.ts'
import type {
  CardLevel,
  EvolvedWeaponId,
  FlagLevel,
  MergedWeaponId,
  Ms,
  PassiveId,
  PenaltyLevel,
  RulebookLevel,
  SlipperLevel,
  SteamLevel,
  StopwatchLevel,
  VarLevel,
  WeaponId,
  WeaponLevel,
  WhistleLevel,
} from './types.ts'
import { throwCards, throwRedCards } from './weapons/card.ts'
import { plantFlag, plantOffside } from './weapons/flag.ts'
import { placeKick, placeSpot } from './weapons/penalty.ts'
import { openFullRulebook, openRulebook } from './weapons/rulebook.ts'
import { throwSlippers, throwStorm } from './weapons/slipper.ts'
import { saunaTick, steamTick } from './weapons/steam.ts'
import { injuryTime, stopClock } from './weapons/stopwatch.ts'
import { fireAllAngles, fireBeam, spinEndless } from './weapons/var.ts'
import { blowFinalWhistle, blowWhistle } from './weapons/whistle.ts'

/** What every weapon has in the registry. */
export interface WeaponDef<L extends WeaponLevel = WeaponLevel> {
  readonly id: WeaponId
  /** Level 1 first; WEAPON_LEVELS of them. */
  readonly levels: readonly L[]
  /**
   * The passive that, with this weapon at its top level, lets it evolve; `null` for a weapon with no
   * evolution (every weapon has one today; a place or a test may pass one without), so it's never
   * offered one.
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
  /** Extra rings each blow starts ("amount"; 0 here, `statsFor` adds the passive's), `echoGap` apart. */
  readonly echoes: number
  /** ms between one ring of a blow and the next. */
  readonly echoGap: Ms
}

/**
 * The sauna, steam's evolved form: a wider aura (the top steam level's radius, lungs included, times
 * `radiusScale`) that ticks harder and more often and slows whoever it reaches.
 */
export interface SaunaTuning {
  readonly damage: number
  /** ms between ticks. */
  readonly cooldown: Ms
  readonly radiusScale: number
  /** How long a shouter a tick reaches walks slowed, in ms (bosses never are). */
  readonly slow: Ms
}

/** The steam aura around Hagy, hurting on a tick (weapons/steam.ts). */
export interface SteamDef extends WeaponDef<SteamLevel> {
  /** The sauna, once evolved. */
  readonly sauna: SaunaTuning
}

/**
 * The slipper storm, the slipper's evolved form: what differs from the top slipper level (its
 * pierce, range and cooldown are that level's).
 */
export interface SlipperStormTuning {
  readonly damage: number
  /** Slippers per throw, evenly all round Hagy. */
  readonly count: number
  /** m/s, out and back. */
  readonly speed: number
  /** rad/s each one's flight turns by on the way out. */
  readonly turn: number
  /** A storm slipper's hit radius, in metres. */
  readonly radius: number
}

/** Mom's slipper: flies out along his facing and comes back (weapons/slipper.ts). */
export interface SlipperDef extends WeaponDef<SlipperLevel> {
  /** A slipper's hit radius, in metres. */
  readonly radius: number
  /** It's thrown only while a shouter is this close to Hagy, in metres. */
  readonly targetRange: number
  /** The slipper storm, once evolved. */
  readonly storm: SlipperStormTuning
}

/**
 * "VAR מכל הזוויות", the VAR's evolved form: `lines` beams evenly round Hagy sweeping `arc` each
 * (its cooldown is the top VAR level's).
 */
export interface AllAnglesTuning {
  readonly damage: number
  readonly lines: number
  /** The angle each beam turns through in one sweep, in radians. */
  readonly arc: number
  /** Each beam's reach from Hagy's centre, in metres (it fires only at something this close). */
  readonly length: number
  /** Each beam's width as a hit, in metres. */
  readonly width: number
  /** One sweep's time, in ms. */
  readonly sweep: Ms
}

/**
 * "VAR אינסופי", the secret evolution of "VAR מכל הזוויות" (`SECRET`): `lines` beams evenly round
 * Hagy turning `turn` rad/s without a stop, each hitting a shouter once each time it reaches it.
 */
export interface EndlessVarTuning {
  readonly damage: number
  readonly lines: number
  /** rad/s the beams turn at. */
  readonly turn: number
  /** Each beam's reach from Hagy's centre, in metres. */
  readonly length: number
  /** Each beam's width as a hit, in metres. */
  readonly width: number
}

/** The VAR beam: a line from Hagy sweeping an arc across the nearest shouter (weapons/var.ts). */
export interface VarDef extends WeaponDef<VarLevel> {
  /** The line's width as a hit, in metres. */
  readonly width: number
  /** Lines one sweep turns, evenly round Hagy (1 here; `statsFor` adds the "amount" passive's). */
  readonly lines: number
  /** "VAR מכל הזוויות", once evolved. */
  readonly allAngles: AllAnglesTuning
  /** "VAR אינסופי", once it evolved again (`SECRET`). */
  readonly endless: EndlessVarTuning
}

/**
 * "קו נבדל", the flag's evolved form: two lines crossing at the planted spot, `angle` apart, each the
 * top level's length times `lengthScale` (its life and cooldown are the top level's).
 */
export interface OffsideTuning {
  /** A touch tick's damage. */
  readonly damage: number
  readonly lengthScale: number
  /** The angle between the two lines, in radians. */
  readonly angle: number
}

/** The offside flag: a line planted across Hagy's facing that the crowd can't cross (weapons/flag.ts). */
export interface FlagDef extends WeaponDef<FlagLevel> {
  /** How far ahead of Hagy a line's middle is planted, in metres. */
  readonly ahead: number
  /** Half the line's thickness as a wall, in metres. */
  readonly band: number
  /** A body within this of the wall touches the line, in metres. */
  readonly touch: number
  /** ms between a line's touch ticks. */
  readonly tick: Ms
  /** It plants only while a shouter is this close to Hagy, in metres. */
  readonly targetRange: number
  /** Lines (spots) one plant makes, evenly round Hagy (1 here; `statsFor` adds the "amount" passive's). */
  readonly lines: number
  /** "קו נבדל", once evolved. */
  readonly offside: OffsideTuning
}

/**
 * "פנדל!", the penalty spot's evolved form: traps (the top level's count, life and cooldown) that
 * explode in a ring when stepped on.
 */
export interface PenaltyKickTuning {
  /** What the blast costs every body in it. */
  readonly damage: number
  /** The blast's radius round the trap, in metres. */
  readonly blast: number
  /** ms the burst shows. */
  readonly burst: Ms
}

/** The penalty spot: traps dropped where Hagy stands, hurting whoever steps on them (weapons/penalty.ts). */
export interface PenaltyDef extends WeaponDef<PenaltyLevel> {
  /** A trap's radius on the ground, in metres. */
  readonly radius: number
  /** "פנדל!", once evolved. */
  readonly kick: PenaltyKickTuning
}

/**
 * "זמן פציעות", the stopwatch's evolved form: the top level's pulse (its cooldown), wider and longer,
 * hurting every body it reaches.
 */
export interface InjuryTimeTuning {
  readonly damage: number
  readonly radiusScale: number
  /** Times the top level's freeze (duration included). */
  readonly freezeScale: number
}

/** The stopwatch: a pulse round Hagy that freezes the crowd near him (weapons/stopwatch.ts). */
export interface StopwatchDef extends WeaponDef<StopwatchLevel> {
  /** Extra pulses each use makes ("amount"; 0 here, `statsFor` adds the passive's), `pulseGap` apart. */
  readonly extraPulses: number
  /** ms between one pulse of a use and the next. */
  readonly pulseGap: Ms
  /** "זמן פציעות", once evolved. */
  readonly injury: InjuryTimeTuning
}

/**
 * "ספר החוקים המלא", the rulebook's evolved form: `count` books (twice the top level's; `statsFor`
 * adds the "amount" passive's) on an orbit `radiusScale` times the top level's, for the top level's
 * orbit time and cooldown.
 */
export interface FullRulebookTuning {
  readonly damage: number
  readonly count: number
  readonly radiusScale: number
}

/** The rulebook: books circling Hagy for a while each cooldown (weapons/rulebook.ts). */
export interface RulebookDef extends WeaponDef<RulebookLevel> {
  /** rad/s the books turn round him. */
  readonly spin: number
  /** A book's hit radius, in metres. */
  readonly bookRadius: number
  /** ms before the books can hit the same body again. */
  readonly rehit: Ms
  /** It starts an orbit only while a shouter is this close to Hagy, in metres. */
  readonly targetRange: number
  /** "ספר החוקים המלא", once evolved. */
  readonly full: FullRulebookTuning
}

/** Every weapon by id. */
export interface WeaponRegistry {
  readonly card: CardDef
  readonly whistle: WhistleDef
  readonly steam: SteamDef
  readonly slipper: SlipperDef
  readonly var: VarDef
  readonly flag: FlagDef
  readonly penalty: PenaltyDef
  readonly stopwatch: StopwatchDef
  readonly rulebook: RulebookDef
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
    echoes: 0,
    echoGap: WHISTLE_ECHO_GAP,
  },
  steam: {
    id: 'steam',
    levels: STEAM_LEVELS,
    partner: 'hot-blood',
    evolved: 'sauna',
    sauna: {
      damage: SAUNA_DAMAGE,
      cooldown: SAUNA_COOLDOWN,
      radiusScale: SAUNA_RADIUS_SCALE,
      slow: SAUNA_SLOW,
    },
  },
  slipper: {
    id: 'slipper',
    levels: SLIPPER_LEVELS,
    partner: 'legs',
    evolved: 'slipper-storm',
    radius: SLIPPER_RADIUS,
    targetRange: SLIPPER_TARGET_RANGE,
    storm: {
      damage: SLIPPER_STORM_DAMAGE,
      count: SLIPPER_STORM_COUNT,
      speed: SLIPPER_STORM_SPEED,
      turn: SLIPPER_STORM_TURN,
      radius: SLIPPER_STORM_RADIUS,
    },
  },
  var: {
    id: 'var',
    levels: VAR_LEVELS,
    partner: 'sharp-eye',
    evolved: 'all-angles',
    width: VAR_BEAM_WIDTH,
    lines: 1,
    allAngles: {
      damage: ALL_ANGLES_DAMAGE,
      lines: ALL_ANGLES_LINES,
      arc: ALL_ANGLES_ARC,
      length: ALL_ANGLES_LENGTH,
      width: ALL_ANGLES_WIDTH,
      sweep: ALL_ANGLES_SWEEP,
    },
    endless: {
      damage: ENDLESS_VAR_DAMAGE,
      lines: ENDLESS_VAR_LINES,
      turn: ENDLESS_VAR_TURN,
      length: ENDLESS_VAR_LENGTH,
      width: ENDLESS_VAR_WIDTH,
    },
  },
  flag: {
    id: 'flag',
    levels: FLAG_LEVELS,
    partner: 'armour',
    evolved: 'offside-line',
    ahead: FLAG_AHEAD,
    band: FLAG_BAND,
    touch: FLAG_TOUCH,
    tick: FLAG_TICK,
    targetRange: FLAG_TARGET_RANGE,
    lines: 1,
    offside: {
      damage: OFFSIDE_DAMAGE,
      lengthScale: OFFSIDE_LENGTH_SCALE,
      angle: OFFSIDE_ANGLE,
    },
  },
  penalty: {
    id: 'penalty',
    levels: PENALTY_LEVELS,
    partner: 'luck',
    evolved: 'penalty-kick',
    radius: PENALTY_RADIUS,
    kick: {
      damage: PENALTY_KICK_DAMAGE,
      blast: PENALTY_KICK_BLAST,
      burst: PENALTY_KICK_BURST,
    },
  },
  stopwatch: {
    id: 'stopwatch',
    levels: STOPWATCH_LEVELS,
    partner: 'duration',
    evolved: 'injury-time',
    extraPulses: 0,
    pulseGap: STOPWATCH_PULSE_GAP,
    injury: {
      damage: INJURY_TIME_DAMAGE,
      radiusScale: INJURY_TIME_RADIUS_SCALE,
      freezeScale: INJURY_TIME_FREEZE_SCALE,
    },
  },
  rulebook: {
    id: 'rulebook',
    levels: RULEBOOK_LEVELS,
    partner: 'amount',
    evolved: 'full-rulebook',
    spin: RULEBOOK_SPIN,
    bookRadius: RULEBOOK_BOOK_RADIUS,
    rehit: RULEBOOK_REHIT,
    targetRange: RULEBOOK_TARGET_RANGE,
    full: {
      damage: FULL_RULEBOOK_DAMAGE,
      count: FULL_RULEBOOK_COUNT,
      radiusScale: FULL_RULEBOOK_RADIUS_SCALE,
    },
  },
}

/** Every weapon id, in the registry's order (the level-up cards offer all of them). */
export const WEAPON_IDS: readonly WeaponId[] = ['card', 'whistle', 'steam', 'slipper', 'var', 'flag', 'penalty', 'stopwatch', 'rulebook']

/** What two evolved weapons merge into: the `first` keeps its slot, the `second` goes into it. */
export interface MergeDef {
  readonly first: WeaponId
  readonly second: WeaponId
}

/** The merges ("שיפוט מלא": red card + "VAR מכל הזוויות"; "סערה וסיום": slipper storm + "שריקת סיום"). */
export const MERGES: Readonly<Record<MergedWeaponId, MergeDef>> = {
  'full-judgement': { first: 'card', second: 'var' },
  'storm-finale': { first: 'slipper', second: 'whistle' },
}

/** Every merge id, in a fixed order (the cards and the chest look at them in it). */
export const MERGED_IDS: readonly MergedWeaponId[] = ['full-judgement', 'storm-finale']

/**
 * The secret evolution: `weapon`, already evolved (and not merged), with `partner` at its top
 * passive level turns into `evolved`. No card names it before it is made, no pair hint points at
 * it, and it merges no further.
 */
export interface SecretDef {
  readonly weapon: WeaponId
  readonly partner: PassiveId
  readonly evolved: EvolvedWeaponId
}

/** "VAR מכל הזוויות" + duration at its top level → "VAR אינסופי". */
export const SECRET: SecretDef = { weapon: 'var', partner: 'duration', evolved: 'endless-var' }

/** The second weapon merged into an owned weapon: its id, its level, and its own cooldown. */
export interface MergedPart {
  readonly id: MergedWeaponId
  /** The second weapon's level when it merged (its top level: only evolved weapons merge). */
  readonly level: number
  /** ms until the second form can be used again; 0 or less is ready. */
  cooldown: Ms
}

/** A weapon a run holds. */
export interface OwnedWeapon {
  readonly id: WeaponId
  /** 1..WEAPON_LEVELS. */
  level: number
  /** Turned into its evolved form (the red card, "שריקת סיום", ...); it keeps its slot and its level. */
  evolved: boolean
  /** ms until it can be used again; 0 or less is ready. */
  cooldown: Ms
  /**
   * Set once a merge turned it into a merged weapon (it is `MERGES[id].first`, evolved): the second
   * weapon, gone from the list, whose evolved form it now uses as well. Absent until then.
   */
  merged?: MergedPart
  /** Set once it turned into the secret form (`SECRET`; it is evolved). Absent until then. */
  secret?: true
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
 * Whether weapon `id` is held: owned itself, or merged into an owned weapon (so it is never offered
 * again as a new weapon).
 */
export function holdsWeapon(owned: readonly OwnedWeapon[], id: WeaponId): boolean {
  return owned.some((w) => w.id === id || (w.merged !== undefined && MERGES[w.merged.id].second === id))
}

/**
 * Counts every owned weapon's cooldown down by `dt` ms and uses each one that is ready. A use that
 * did something adds the level's cooldown (keeping what the frame overshot, so the pace doesn't
 * drift with the frame rate); one that found nothing to do waits at 0. A merged weapon does the same
 * for its second form, on that form's own cooldown, right after its first.
 */
export function stepWeapons(run: Run, dt: Ms): void {
  for (const weapon of run.weapons) {
    weapon.cooldown -= dt
    if (weapon.cooldown <= 0) {
      const cooldown = useWeapon(run, weapon.id, weapon.level, weapon.evolved, weapon.secret === true)
      weapon.cooldown = cooldown === null ? 0 : Math.max(0, weapon.cooldown + cooldown)
    }
    const part = weapon.merged
    if (part === undefined) continue
    part.cooldown -= dt
    if (part.cooldown > 0) continue
    const cooldown = useWeapon(run, MERGES[part.id].second, part.level, true)
    part.cooldown = cooldown === null ? 0 : Math.max(0, part.cooldown + cooldown)
  }
}

/**
 * Uses weapon `id` at `level` once, in its evolved form when `evolved` (its secret form when
 * `secret`), with its numbers from `run.stats` (the passives folded in); returns its cooldown when
 * it did something, else null.
 */
function useWeapon(run: Run, id: WeaponId, at: number, evolved: boolean, secret: boolean = false): Ms | null {
  switch (id) {
    case 'card': {
      const def = run.stats.weapons.card
      const level = levelOf(def, at)
      if (evolved) return throwRedCards(run, def, level) ? level.cooldown : null
      return throwCards(run, def, level) ? level.cooldown : null
    }
    case 'whistle': {
      const def = run.stats.weapons.whistle
      const level = levelOf(def, at)
      if (evolved) return blowFinalWhistle(run, def, level) ? def.final.cooldown : null
      return blowWhistle(run, level, def.band, def.echoes, def.echoGap) ? level.cooldown : null
    }
    case 'steam': {
      const def = run.stats.weapons.steam
      const level = levelOf(def, at)
      if (evolved) return saunaTick(run, def, level) ? def.sauna.cooldown : null
      return steamTick(run, level) ? level.cooldown : null
    }
    case 'slipper': {
      const def = run.stats.weapons.slipper
      const level = levelOf(def, at)
      if (evolved) return throwStorm(run, def, level) ? level.cooldown : null
      return throwSlippers(run, def, level) ? level.cooldown : null
    }
    case 'var': {
      const def = run.stats.weapons.var
      const level = levelOf(def, at)
      // The endless beams start once and keep turning; each use only checks they still do.
      if (secret) return spinEndless(run, def) ? level.cooldown : null
      if (evolved) return fireAllAngles(run, def) ? level.cooldown : null
      return fireBeam(run, def, level) ? level.cooldown : null
    }
    case 'flag': {
      const def = run.stats.weapons.flag
      const level = levelOf(def, at)
      if (evolved) return plantOffside(run, def, level) ? level.cooldown : null
      return plantFlag(run, def, level) ? level.cooldown : null
    }
    case 'penalty': {
      const def = run.stats.weapons.penalty
      const level = levelOf(def, at)
      if (evolved) return placeKick(run, def, level) ? level.cooldown : null
      return placeSpot(run, def, level) ? level.cooldown : null
    }
    case 'stopwatch': {
      const def = run.stats.weapons.stopwatch
      const level = levelOf(def, at)
      if (evolved) return injuryTime(run, def, level) ? level.cooldown : null
      return stopClock(run, def, level) ? level.cooldown : null
    }
    case 'rulebook': {
      const def = run.stats.weapons.rulebook
      const level = levelOf(def, at)
      if (evolved) return openFullRulebook(run, def, level) ? level.cooldown : null
      return openRulebook(run, def, level) ? level.cooldown : null
    }
  }
}

/**
 * The id a weapon shows as in results: its merged form's once merged, the secret form's once it
 * turned into it, its evolved form's once it has evolved (and has one).
 */
export function shownId(
  weapon: OwnedWeapon,
  registry: WeaponRegistry = WEAPONS,
): WeaponId | EvolvedWeaponId | MergedWeaponId {
  if (weapon.merged !== undefined) return weapon.merged.id
  if (weapon.secret === true && weapon.id === SECRET.weapon) return SECRET.evolved
  return weapon.evolved ? (registry[weapon.id].evolved ?? weapon.id) : weapon.id
}
