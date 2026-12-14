// The playable characters: Hagy, and the three referees a player can walk the street as instead.
// Each changes a few of the run's numbers (`withCharacter` folds them into the config, as scales on
// top of the place's and the shop's) and has a weapon of his own (`weapon`: the save's pick sets the
// starting weapon to it when it is open, progress/characters.ts). Hagy is the base: his numbers
// change nothing. The crowd still shouts "חאגאי" whoever is played, and the daily game is always
// played as Hagy (daily.ts `dailyConfig` builds on RUN_CONFIG, whose character is `hagy`).

import type { RunConfig } from './run.ts'
import { FOURTH_PICKUP, LINESMAN_HEALTH, LINESMAN_SPEED, VAR_REF_START_RAGE } from './tuning.ts'
import type { HatId, WeaponId } from './types.ts'

/** Who is played: Hagy, the linesman, the fourth official or the VAR referee. */
export type CharacterId = 'hagy' | 'linesman' | 'fourth' | 'var-ref'

/** Every character, in the picker's order (Hagy first). */
export const CHARACTER_IDS: readonly CharacterId[] = ['hagy', 'linesman', 'fourth', 'var-ref']

/**
 * Every hat, in the hat picker's order. Any character can wear any hat once it is earned; a hat is
 * looks only and changes none of the numbers here (the run never sees it).
 */
export const HAT_IDS: readonly HatId[] = ['cap', 'crown', 'party-hat', 'beret', 'headphones']

/** One character's numbers: scales on the config's (1 changes nothing), and his own weapon. */
export interface Character {
  /** Hagy's top speed (`hagy.maxSpeed`) times this. */
  readonly speed: number
  /** His max health (`hagy.maxHealth`) times this. */
  readonly maxHealth: number
  /** The "שקט" tokens' pickup radius (`xp.pickupRadius`) times this. */
  readonly pickup: number
  /** The rage meter starts at least this full (0..1; the config's `startRage` when it is higher). */
  readonly startRage: number
  /** The weapon that is his own (the starting weapon his pick sets, when it is open). */
  readonly weapon: WeaponId
}

export const CHARACTERS: Readonly<Record<CharacterId, Character>> = {
  hagy: { speed: 1, maxHealth: 1, pickup: 1, startRage: 0, weapon: 'card' },
  linesman: { speed: LINESMAN_SPEED, maxHealth: LINESMAN_HEALTH, pickup: 1, startRage: 0, weapon: 'whistle' },
  fourth: { speed: 1, maxHealth: 1, pickup: FOURTH_PICKUP, startRage: 0, weapon: 'card' },
  'var-ref': { speed: 1, maxHealth: 1, pickup: 1, startRage: VAR_REF_START_RAGE, weapon: 'var' },
}

/**
 * `config` played as `id` (a new object; `config` is untouched): his speed, max health and pickup
 * scales folded in once, the rage meter starting at least at his, and `character` set. Meant for a
 * config still played as Hagy; `config` itself when it is already `id`'s (so Hagy on a base config
 * changes nothing, and folding twice doesn't double). The starting weapon is left alone.
 */
export function withCharacter(config: RunConfig, id: CharacterId): RunConfig {
  if (config.character === id) return config
  const c = CHARACTERS[id]
  return {
    ...config,
    character: id,
    hagy: { ...config.hagy, maxSpeed: config.hagy.maxSpeed * c.speed, maxHealth: config.hagy.maxHealth * c.maxHealth },
    xp: { ...config.xp, pickupRadius: config.xp.pickupRadius * c.pickup },
    startRage: Math.max(config.startRage, c.startRage),
  }
}
