// The daily game, "המשחק של היום": one game a day, the same for everyone who plays it that day.
// The day's key is the phone's local date (`dayKey`, `YYYY-MM-DD`). The key alone sets the run's
// seed (`daySeed`, an FNV-1a hash), so every daily run of a day spawns the same crowd whatever
// weapon is picked (the crowd has its own stream, run.ts `crowdRng`), and the day's place and
// twist (`dailyOf`: two draws from a stream seeded by the key; any of the 4 places, open or not).
//
// A daily run ignores the shop and the character picked: base health, speed and XP, no revive and
// no reroll, always played as Hagy (`dailyConfig` builds on RUN_CONFIG, not on the upgraded config,
// and never folds a character in), so everyone starts equal; the player picks only the starting weapon. The twist (`applyTwist`) changes a few of the config's numbers (tuning.ts
// `DAILY_*`). The config carries `daily` (the day and whether it is that day's first try), and the
// run's result carries it on, for settling and sharing. Whether a try is the first is the save's
// business (progress/save.ts); this file is pure.

import { withStartWeapon } from '../progress/achievements.ts'
import { PLACE_IDS, placeConfig } from './places.ts'
import { createRng } from './rng.ts'
import { NO_CHEATS, RUN_CONFIG, type RunConfig } from './run.ts'
import {
  DAILY_EARLY_BOSSES,
  DAILY_FAST_CROWD_SPEED,
  DAILY_FAST_CROWD_XP,
  DAILY_FEAST_HEAL,
  DAILY_FEAST_RESPAWN,
  DAILY_GLASS_HEALTH,
  DAILY_GLASS_XP,
  DAILY_HEAVY_DAMAGE,
  DAILY_HEAVY_SPEED,
  DAILY_LONE_WOLF_WEAPONS,
  DAILY_MAGNET_PICKUP,
  DAILY_RAGE_START,
  DAILY_SEED_MIX,
  DAILY_SWARM_HEALTH,
  DAILY_SWARM_SPAWNS,
} from './tuning.ts'
import type { DailyTwistId, PlaceId, WeaponId } from './types.ts'

/** Every twist, in the order the day's draw picks from (don't reorder: it would change past days). */
export const DAILY_TWISTS: readonly DailyTwistId[] = [
  'fast-crowd',
  'no-food',
  'rage-full',
  'glass',
  'swarm',
  'magnet',
  'heavy',
  'feast',
  'lone-wolf',
  'early-bosses',
]

/** A day's game: where it is played and its twist. */
export interface Daily {
  readonly place: PlaceId
  readonly twist: DailyTwistId
}

/** `n` as two digits. */
function two(n: number): string {
  return n < 10 ? `0${n}` : `${n}`
}

/** The day's key: `date`'s local date as `YYYY-MM-DD` (a new day starts at local midnight). */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** The day's seed: the 32-bit FNV-1a hash of its key's characters (the run's seed, the same everywhere). */
export function daySeed(key: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** The day's place and twist: two draws, in that order, from a stream seeded by the key's seed. */
export function dailyOf(key: string): Daily {
  const rng = createRng((daySeed(key) ^ DAILY_SEED_MIX) >>> 0)
  const place = rng.pick(PLACE_IDS)
  const twist = rng.pick(DAILY_TWISTS)
  return { place, twist }
}

/** Levels that need `gain` times less XP (as the shop's XP upgrade does it). */
function xpGain(config: RunConfig, gain: number): RunConfig['xp'] {
  const { xp } = config
  return { ...xp, first: xp.first / gain, earlyStep: xp.earlyStep / gain, lateStep: xp.lateStep / gain }
}

/** The crowd's kinds with every walking shouter's (not a boss's) speed times `scale`. */
function crowdSpeed(config: RunConfig, scale: number): RunConfig['crowd'] {
  const { crowd } = config
  return { ...crowd, kinds: crowd.kinds.map((k) => (k.boss ? k : { ...k, speed: k.speed * scale })) }
}

/**
 * `config` with `twist`'s numbers changed (a new object; `config` is untouched):
 * - `fast-crowd`: the crowd walks DAILY_FAST_CROWD_SPEED times faster, levels need DAILY_FAST_CROWD_XP times less XP;
 * - `no-food`: broken objects never leave food (its share of their drop goes to the XP piles and magnets);
 * - `rage-full`: the rage meter starts at DAILY_RAGE_START (just under full: the first few kills set off Hagy Mode);
 * - `glass`: DAILY_GLASS_HEALTH of the max health, levels need DAILY_GLASS_XP times less XP;
 * - `swarm`: every row's spawn rates times DAILY_SWARM_SPAWNS, its health times DAILY_SWARM_HEALTH;
 * - `magnet`: the "שקט" tokens' pickup radius times DAILY_MAGNET_PICKUP;
 * - `heavy`: Hagy's top speed times DAILY_HEAVY_SPEED, every weapon's damage times DAILY_HEAVY_DAMAGE;
 * - `feast`: food heals DAILY_FEAST_HEAL times more, objects come back DAILY_FEAST_RESPAWN times sooner;
 * - `lone-wolf`: at most DAILY_LONE_WOLF_WEAPONS weapons (the starting one);
 * - `early-bosses`: every boss, the final one too, DAILY_EARLY_BOSSES earlier (never before 0).
 */
export function applyTwist(config: RunConfig, twist: DailyTwistId): RunConfig {
  switch (twist) {
    case 'fast-crowd':
      return { ...config, crowd: crowdSpeed(config, DAILY_FAST_CROWD_SPEED), xp: xpGain(config, DAILY_FAST_CROWD_XP) }
    case 'no-food':
      return { ...config, objects: { ...config.objects, drops: { ...config.objects.drops, food: 0 } } }
    case 'rage-full':
      return { ...config, startRage: DAILY_RAGE_START }
    case 'glass':
      return {
        ...config,
        hagy: { ...config.hagy, maxHealth: config.hagy.maxHealth * DAILY_GLASS_HEALTH },
        xp: xpGain(config, DAILY_GLASS_XP),
      }
    case 'swarm': {
      const waves = config.crowd.waves.map((w) => ({
        ...w,
        rates: w.rates.map((r) => r * DAILY_SWARM_SPAWNS),
        health: w.health * DAILY_SWARM_HEALTH,
      }))
      return { ...config, crowd: { ...config.crowd, waves } }
    }
    case 'magnet':
      return { ...config, xp: { ...config.xp, pickupRadius: config.xp.pickupRadius * DAILY_MAGNET_PICKUP } }
    case 'heavy':
      return {
        ...config,
        hagy: { ...config.hagy, maxSpeed: config.hagy.maxSpeed * DAILY_HEAVY_SPEED },
        damageScale: config.damageScale * DAILY_HEAVY_DAMAGE,
      }
    case 'feast':
      return {
        ...config,
        loot: { ...config.loot, foodHeal: config.loot.foodHeal * DAILY_FEAST_HEAL },
        objects: { ...config.objects, respawn: config.objects.respawn / DAILY_FEAST_RESPAWN },
      }
    case 'lone-wolf':
      return { ...config, offers: { ...config.offers, maxWeapons: DAILY_LONE_WOLF_WEAPONS } }
    case 'early-bosses': {
      const schedule = config.bosses.schedule.map((b) => ({ ...b, at: Math.max(0, b.at - DAILY_EARLY_BOSSES) }))
      return { ...config, bosses: { ...config.bosses, schedule } }
    }
  }
}

/**
 * The daily run's config for the day `key`: the day's place on the base config (RUN_CONFIG: none of
 * the shop's upgrades, so base health, speed and XP, no revive and no reroll, and played as Hagy
 * whatever character is picked, at the place's base level: `placeLevel` 0), Hagy starting with
 * `weapon`, the day's twist, and `daily` (the day, and whether this is its first try). The daily
 * ignores the cheats: `NO_CHEATS`, whatever is switched on. Its seed is `daySeed(key)`.
 */
export function dailyConfig(key: string, weapon: WeaponId, first: boolean): RunConfig {
  const { place, twist } = dailyOf(key)
  const config = applyTwist(withStartWeapon(placeConfig(place, RUN_CONFIG), weapon), twist)
  return { ...config, daily: { day: key, first }, cheats: NO_CHEATS }
}
