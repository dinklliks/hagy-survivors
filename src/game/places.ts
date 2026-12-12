// The places a run can be in, in the order they open: the street, then the wedding hall (task 37
// adds the army base and the beach). A place is its crowd's table by minute, its bosses (its own
// two mini-bosses, then The Choir at 7:00), its twist on The Choir (its own `ChoirTuning`), the
// floor it's drawn on and its objects (their kinds and the food they leave; same rules as the
// street's). Everything else (Hagy, the weapons, the XP curve, the upgrades bought) is the same
// in every place.
//
// `placeConfig` builds a run's config for a place on top of a base config (RUN_CONFIG, or one the
// shop's upgrades changed), spreading the base so every other field comes along untouched. Which
// places are open is the save's business (progress/unlocks.ts); this file is pure data.

import { BOSS_TUNING, type BossTuning } from './bosses.ts'
import { CHOIR_TUNING, type ChoirTuning } from './choir.ts'
import { OBJECT_TUNING, type ObjectTuning } from './objects.ts'
import { RUN_CONFIG, type RunConfig } from './run.ts'
import {
  BOSS_WARNING,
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
  /** Its mini-bosses, then The Choir, and how long ahead each is announced. */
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
  bosses: { schedule: HALL_BOSSES, warning: BOSS_WARNING },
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

/** Every place, in the order they open: each is opened by winning the one before. */
export const PLACES: readonly Place[] = [STREET, HALL]

/** The places' ids, in the order they open. */
export const PLACE_IDS: readonly PlaceId[] = PLACES.map((p) => p.id)

/** The place with `id`, or the street for an id it doesn't know (an old or foreign save). */
export function placeById(id: string): Place {
  return PLACES.find((p) => p.id === id) ?? STREET
}

/**
 * A run's config for `place` on top of `base`: the place's id, crowd table, bosses, Choir and
 * objects; everything else (the crowd's kinds and walk, Hagy, the weapons, the upgrades' changes,
 * the revive, the rerolls, the loot) as `base` has it.
 */
export function placeConfig(place: Place | PlaceId, base: RunConfig = RUN_CONFIG): RunConfig {
  const p = typeof place === 'string' ? placeById(place) : place
  return {
    ...base,
    place: p.id,
    crowd: { ...base.crowd, waves: p.waves },
    bosses: p.bosses,
    choir: p.choir,
    objects: p.objects,
  }
}
