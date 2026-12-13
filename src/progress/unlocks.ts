// Which places are open: the first (the street) always; every other once the one before it has
// been won (beating its Choir). A win is recorded in the save's `placesWon` when the run is
// settled (progress/economy.ts `settleRun`), never during the run. Ids the game doesn't know (a
// newer game's place in an old save, or a broken one) are kept in the save but open nothing.
// A place's extra time (game/places.ts `extraConfig`) opens once that place itself is won, and the
// daily game once the street is won.
// All pure.

import { PLACE_IDS } from '../game/places.ts'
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

/** `save` with `id` won: added to `placesWon` once (already there: the same list). */
export function withWin(save: Save, id: PlaceId): Save {
  return placeWon(save, id) ? save : { ...save, placesWon: [...save.placesWon, id] }
}
