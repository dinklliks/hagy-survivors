// Which places are open: the first (the street) always; every other once the one before it has
// been won (beating its Choir). A win is recorded in the save's `placesWon` when the run is
// settled (progress/economy.ts `settleRun`), never during the run. Ids the game doesn't know (a
// newer game's place in an old save, or a broken one) are kept in the save but open nothing.
// A place's extra time (game/places.ts `extraConfig`) opens once that place itself is won, and the
// daily game once the street is won.
// After a win a place can be played at harder levels (game/levels.ts): level 0, the base, is
// always open; level 1 once the place is won (at level 0, in `placesWon`), and level N once N−1 is
// won (the save's `placeLevels` holds the highest level won per place), up to MAX_PLACE_LEVEL.
// The secret stadium is not in that order (no place opens it, nothing says what does): it opens
// once every place that is has been won at STADIUM_LEVEL or higher (`stadiumOpen`), and only then
// is it listed (`shownPlaces`). Its extra time and levels then open like any place's.
// All pure.

import { PLACE_IDS } from '../game/places.ts'
import { MAX_PLACE_LEVEL, STADIUM_LEVEL } from '../game/tuning.ts'
import type { PlaceId } from '../game/types.ts'
import type { Save } from './save.ts'

/** The place that must be won to open `id` (the one before it), or `null` for the first place. */
export function placeNeeds(id: PlaceId, order: readonly PlaceId[] = PLACE_IDS): PlaceId | null {
  const i = order.indexOf(id)
  return i > 0 ? order[i - 1] : null
}

/** Whether `id` has been won (in the save's `placesWon`). */
export function placeWon(save: Pick<Save, 'placesWon'>, id: PlaceId): boolean {
  return save.placesWon.includes(id)
}

/** Whether `id` is open: the first place always, any other once the one before it is won. */
export function placeOpen(save: Pick<Save, 'placesWon'>, id: PlaceId, order: readonly PlaceId[] = PLACE_IDS): boolean {
  if (!order.includes(id)) return false
  const needs = placeNeeds(id, order)
  return needs === null || placeWon(save, needs)
}

/** Whether `id`'s extra time is open: once that place has been won (the first win opens the first). */
export function extraOpen(save: Pick<Save, 'placesWon'>, id: PlaceId, order: readonly PlaceId[] = PLACE_IDS): boolean {
  return order.includes(id) && placeWon(save, id)
}

/** Whether the daily game ("המשחק של היום") is open: once the street (the first place) is won. */
export function dailyOpen(save: Pick<Save, 'placesWon'>): boolean {
  return placeWon(save, 'street')
}

/** The open places, in order. */
export function openPlaces(save: Pick<Save, 'placesWon'>, order: readonly PlaceId[] = PLACE_IDS): PlaceId[] {
  return order.filter((id) => placeOpen(save, id, order))
}

/**
 * Whether the secret stadium is open: every place that opens in order (`PLACE_IDS`) won at
 * STADIUM_LEVEL or higher (the save's `placeLevels`). A save without `placeLevels`: closed.
 */
export function stadiumOpen(save: Partial<Pick<Save, 'placeLevels'>>): boolean {
  const levels = save.placeLevels ?? {}
  return PLACE_IDS.length > 0 && PLACE_IDS.every((id) => (levels[id] ?? 0) >= STADIUM_LEVEL)
}

/** The places listed on the places screen, in order: those that open in order, then the stadium once it is open. */
export function shownPlaces(save: Partial<Pick<Save, 'placeLevels'>>): PlaceId[] {
  return stadiumOpen(save) ? [...PLACE_IDS, 'stadium'] : [...PLACE_IDS]
}

/** `save` with `id` won: added to `placesWon` once (already there: the same list). */
export function withWin(save: Save, id: PlaceId): Save {
  return placeWon(save, id) ? save : { ...save, placesWon: [...save.placesWon, id] }
}

/**
 * Whether level `n` of `id` can be played: 0 always, 1 once the place is won, and any higher level
 * (up to MAX_PLACE_LEVEL) once the level below it is won. Not a whole level in 0–5: false.
 */
export function levelOpen(save: Pick<Save, 'placesWon' | 'placeLevels'>, id: PlaceId, n: number): boolean {
  if (!Number.isInteger(n) || n < 0 || n > MAX_PLACE_LEVEL) return false
  if (n === 0) return true
  if (n === 1) return placeWon(save, id)
  return (save.placeLevels[id] ?? 0) >= n - 1
}

/**
 * `save` with `id` won at `level`: recorded in `placeLevels` when higher than the best won there
 * (level 0 is `placesWon`'s, so it records nothing). Not higher: the same save.
 */
export function withLevelWin(save: Save, id: PlaceId, level: number): Save {
  const n = Number.isFinite(level) ? Math.min(MAX_PLACE_LEVEL, Math.floor(level)) : 0
  if (n <= (save.placeLevels[id] ?? 0)) return save
  return { ...save, placeLevels: { ...save.placeLevels, [id]: n } }
}
