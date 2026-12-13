// Extra time's records: the longest extra-time run per place, kept in the save's `bestExtra` (by
// place id) when a run is settled (progress/economy.ts), never during one. A run longer than the
// place's best so far (any run with time, for the first) is a new record. All pure.

import type { Ms, PlaceId } from '../game/types.ts'
import type { Save } from './save.ts'

/** How an extra-time run stands against the place's best, for the result screen. */
export interface ExtraRecord {
  /** The place's best time once this run is counted, in ms. */
  readonly best: Ms
  /** Whether this run set it (longer than the best before it). */
  readonly record: boolean
}

/** The longest extra-time run in `id` so far, in ms; 0 for none. */
export function bestExtra(save: Pick<Save, 'bestExtra'>, id: PlaceId): Ms {
  const best = save.bestExtra[id]
  return typeof best === 'number' && Number.isFinite(best) && best > 0 ? best : 0
}

/**
 * `save` with an extra-time run of `elapsed` ms in `id` counted: a longer one than the place's
 * best becomes its best (other places' bests kept), with how it stands.
 */
export function withExtraTime(save: Save, id: PlaceId, elapsed: Ms): { readonly save: Save; readonly record: ExtraRecord } {
  const before = bestExtra(save, id)
  const time = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0
  if (time <= before) return { save, record: { best: before, record: false } }
  return { save: { ...save, bestExtra: { ...save.bestExtra, [id]: time } }, record: { best: time, record: true } }
}
