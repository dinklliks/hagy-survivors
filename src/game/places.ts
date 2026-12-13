// The places a run can be in, in the order they open: the street, the wedding hall, the army base,
// the beach. A place is its crowd's table by minute, its bosses (its own
// two mini-bosses, then its final boss at 7:00: The Choir on the street, its own elsewhere), its
// twist on the final's fight (its own `ChoirTuning`), the
// floor it's drawn on and its objects (their kinds and the food they leave; same rules as the
// street's). Everything else (Hagy, the weapons, the XP curve, the upgrades bought) is the same
// in every place.
//
// `placeConfig` builds a run's config for a place on top of a base config (RUN_CONFIG, or one the
// shop's upgrades changed), spreading the base so every other field comes along untouched.
// `extraConfig` builds the same place's extra time: no Choir, its table rising past its last row
// and its two mini-bosses coming round again and again. Which places are open, and which have
// extra time (a place already won), is the save's business (progress/unlocks.ts); this file is
// pure data.

import { BOSS_TUNING, type BossTuning } from './bosses.ts'
import { CHOIR_TUNING, type ChoirTuning } from './choir.ts'
import { isFinal } from './enemies.ts'
import { OBJECT_TUNING, type ObjectTuning } from './objects.ts'
import { RUN_CONFIG, type RunConfig } from './run.ts'
import { EXTRA_GROWTH } from './waves.ts'
import {
  BASE_BOSSES,
  BASE_CHOIR_LETTER_LIFE,
  BASE_CHOIR_LETTER_SPEED,
  BASE_CHOIR_RING_EVERY,
  BASE_CHOIR_RING_LETTERS,
  BASE_CHOIR_SPIT_EVERY,
  BASE_CHOIR_SPIT_GROUP,
  BASE_CHOIR_SPIT_KINDS,
  BASE_CHOIR_SPIT_SPREAD,
  BASE_FOODS,
  BASE_OBJECT_KINDS,
  BASE_WAVES,
  BEACH_BOSSES,
  BEACH_CHOIR_LETTER_LIFE,
  BEACH_CHOIR_LETTER_SPEED,
  BEACH_CHOIR_RING_EVERY,
  BEACH_CHOIR_RING_LETTERS,
  BEACH_CHOIR_SPIT_EVERY,
  BEACH_CHOIR_SPIT_GROUP,
  BEACH_CHOIR_SPIT_KINDS,
  BEACH_FOODS,
  BEACH_OBJECT_KINDS,
  BEACH_WAVES,
  BOSS_MOVES,
  BOSS_WARNING,
  EXTRA_BOSS_REPEAT,
  HALL_BOSSES,
  HALL_CHOIR_LETTER_SPEED,
  HALL_CHOIR_RING_EVERY,
  HALL_CHOIR_RING_LETTERS,
  HALL_CHOIR_SPIT_EVERY,
  HALL_CHOIR_SPIT_GROUP,
  HALL_CHOIR_SPIT_KINDS,
  HALL_FOODS,
  HALL_OBJECT_KINDS,
  HALL_WAVES,
  STREET_WAVES,
} from './tuning.ts'
import type { FloorId, PlaceId, Wave } from './types.ts'

export interface Place {
  /** Its key in content.ts `places` and in the save. */
  readonly id: PlaceId
  /** The floor it's drawn on (render/floor.ts). */
  readonly floor: FloorId
  /** The crowd by the minute, rates by place in the kinds table (`RunConfig.crowd.kinds`). */
  readonly waves: readonly Wave[]
  /** Its mini-bosses, then its final boss, and how long ahead each is announced. */
  readonly bosses: BossTuning
  /** Its twist on The Choir: the rings and the groups it spits. */
  readonly choir: ChoirTuning
  /** Its objects: their kinds, how many, and the food they leave. */
  readonly objects: ObjectTuning
}

/** The street: everything as the base config has it. */
export const STREET: Place = {
  id: 'street',
  floor: 'street',
  waves: STREET_WAVES,
  bosses: BOSS_TUNING,
  choir: CHOIR_TUNING,
  objects: OBJECT_TUNING,
}

/**
 * The wedding hall: guests and kids from the start and no bus (HALL_WAVES), the dancing uncle and
 * the DJ, The Choir's hora (quicker, thinner rings and bigger groups of guests), a dance floor,
 * and tables, speakers and balloons that leave skewers, cake and bourekas.
 */
export const HALL: Place = {
  id: 'hall',
  floor: 'hall',
  waves: HALL_WAVES,
  bosses: { schedule: HALL_BOSSES, warning: BOSS_WARNING, moves: BOSS_MOVES },
  choir: {
    ...CHOIR_TUNING,
    ringEvery: HALL_CHOIR_RING_EVERY,
    ringLetters: HALL_CHOIR_RING_LETTERS,
    letterSpeed: HALL_CHOIR_LETTER_SPEED,
    spitEvery: HALL_CHOIR_SPIT_EVERY,
    spitGroup: HALL_CHOIR_SPIT_GROUP,
    spitKinds: HALL_CHOIR_SPIT_KINDS,
  },
  objects: { ...OBJECT_TUNING, kinds: HALL_OBJECT_KINDS, foods: HALL_FOODS },
}

/**
 * The army base: recruits and megaphone officers from the start, the army bus from 2:00 (BASE_WAVES),
 * the sergeant major and the commander, The Choir's drill (full rings marching out fast, at a
 * steady beat, and tight squads led by officers), a parade ground between whitewashed stones, and
 * sandbags, crates and jerrycans that leave schnitzel, loof and wafers.
 */
export const BASE: Place = {
  id: 'base',
  floor: 'base',
  waves: BASE_WAVES,
  bosses: { schedule: BASE_BOSSES, warning: BOSS_WARNING, moves: BOSS_MOVES },
  choir: {
    ...CHOIR_TUNING,
    ringEvery: BASE_CHOIR_RING_EVERY,
    ringLetters: BASE_CHOIR_RING_LETTERS,
    letterSpeed: BASE_CHOIR_LETTER_SPEED,
    letterLife: BASE_CHOIR_LETTER_LIFE,
    spitEvery: BASE_CHOIR_SPIT_EVERY,
    spitGroup: BASE_CHOIR_SPIT_GROUP,
    spitSpread: BASE_CHOIR_SPIT_SPREAD,
    spitKinds: BASE_CHOIR_SPIT_KINDS,
  },
  objects: { ...OBJECT_TUNING, kinds: BASE_OBJECT_KINDS, foods: BASE_FOODS },
}

/**
 * The beach: kids and quick bike riders from the start, sunbathers and lifeguards' megaphones
 * later, no bus (BEACH_WAVES), the lifeguard and the matkot champion, The Choir's waves (a steady
 * stream of thin, slow rings and groups of riders and sunbathers), sand with a boardwalk, and
 * umbrellas, coolers and deckchairs that leave corn, beigele and limonana.
 */
export const BEACH: Place = {
  id: 'beach',
  floor: 'beach',
  waves: BEACH_WAVES,
  bosses: { schedule: BEACH_BOSSES, warning: BOSS_WARNING, moves: BOSS_MOVES },
  choir: {
    ...CHOIR_TUNING,
    ringEvery: BEACH_CHOIR_RING_EVERY,
    ringLetters: BEACH_CHOIR_RING_LETTERS,
    letterSpeed: BEACH_CHOIR_LETTER_SPEED,
    letterLife: BEACH_CHOIR_LETTER_LIFE,
    spitEvery: BEACH_CHOIR_SPIT_EVERY,
    spitGroup: BEACH_CHOIR_SPIT_GROUP,
    spitKinds: BEACH_CHOIR_SPIT_KINDS,
  },
  objects: { ...OBJECT_TUNING, kinds: BEACH_OBJECT_KINDS, foods: BEACH_FOODS },
}

/** Every place, in the order they open: each is opened by winning the one before. */
export const PLACES: readonly Place[] = [STREET, HALL, BASE, BEACH]

/** The places' ids, in the order they open. */
export const PLACE_IDS: readonly PlaceId[] = PLACES.map((p) => p.id)

/** The place with `id`, or the street for an id it doesn't know (an old or foreign save). */
export function placeById(id: string): Place {
  return PLACES.find((p) => p.id === id) ?? STREET
}

/**
 * A run's config for `place` on top of `base`: the place's id, crowd table (not rising: a run of
 * 7 minutes and The Choir), bosses, Choir and objects; everything else (the crowd's kinds and walk, Hagy, the weapons, the upgrades' changes,
 * the revive, the rerolls, the loot) as `base` has it.
 */
export function placeConfig(place: Place | PlaceId, base: RunConfig = RUN_CONFIG): RunConfig {
  const p = typeof place === 'string' ? placeById(place) : place
  return {
    ...base,
    place: p.id,
    extra: false,
    crowd: { ...base.crowd, waves: p.waves, growth: null },
    bosses: p.bosses,
    choir: p.choir,
    objects: p.objects,
  }
}

/**
 * A run's config for `place`'s extra time on top of `base`: as `placeConfig`, with `extra` set,
 * no final boss (its bosses are the place's mini-bosses only, coming round again every
 * EXTRA_BOSS_REPEAT, each leaving its chest as usual) and the crowd's table rising past its last
 * row (`EXTRA_GROWTH`). Extra time is always played at the base level (`placeLevel` 0; `base`
 * should be a config no level was folded into). Whether the place has extra time open is unlocks.ts `extraOpen`.
 */
export function extraConfig(place: Place | PlaceId, base: RunConfig = RUN_CONFIG): RunConfig {
  const config = placeConfig(place, base)
  const { schedule, warning, moves } = config.bosses
  return {
    ...config,
    extra: true,
    placeLevel: 0,
    crowd: { ...config.crowd, growth: EXTRA_GROWTH },
    bosses: { schedule: schedule.filter((b) => !isFinal(config.crowd.kinds, b.kind)), warning, repeat: EXTRA_BOSS_REPEAT, moves },
  }
}
