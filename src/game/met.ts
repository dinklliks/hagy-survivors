// What a run met, for the album (progress/album.ts, ui/album.ts): the crowd's kinds that came out in
// its place, the weapons it held, their evolved and merged forms, the foods Hagy ate, the bosses
// that came and who played. The run keeps only small fixed sets as it goes (the enemy pool's
// `spawned` by kind, `run.foodsEaten` by look); the weapons are read off the held list at the end
// (a merged weapon counts both its weapons and both their evolved forms). `runMet` turns them into
// ids for `RunResult.met`, once, when the run ends:
//   `shouter:<place>:<kind>`, `weapon:<id>`, `evolution:<id>`, `merge:<id>`, `food:<look>`,
//   `boss:<id>`, `character:<id>`.
// The ids go into the save as they are (`Save.seen`), so their form must never change.

import type { CharacterId } from './characters.ts'
import { FOOD_LOOKS } from './loot.ts'
import type { Run } from './run.ts'
import type {
  BossKindId,
  EvolvedWeaponId,
  FoodLook,
  MergedWeaponId,
  PlaceId,
  ShouterKindId,
  WeaponId,
} from './types.ts'
import { MERGED_IDS, MERGES, SECRET, WEAPON_IDS } from './weapons.ts'

export const shouterMet = (place: PlaceId, kind: ShouterKindId): string => `shouter:${place}:${kind}`
export const weaponMet = (id: WeaponId): string => `weapon:${id}`
export const evolutionMet = (id: EvolvedWeaponId): string => `evolution:${id}`
export const mergeMet = (id: MergedWeaponId): string => `merge:${id}`
export const foodMet = (look: FoodLook): string => `food:${look}`
export const bossMet = (id: BossKindId): string => `boss:${id}`
export const characterMet = (id: CharacterId): string => `character:${id}`

/**
 * What `run` met, as ids, in a fixed order: the crowd's kinds spawned (in the kinds table's order),
 * the weapons held (`WEAPON_IDS` order), their evolved forms (by their weapon's order), the secret
 * form (weapons.ts `SECRET`; its evolved form is met too, as it was made from it), the merges
 * (`MERGED_IDS` order), the foods eaten (`FOOD_LOOKS` order), the bosses that came (the kinds
 * table's order; a boss's static things are neither), then the character. Each id once.
 */
export function runMet(run: Pick<Run, 'config' | 'enemies' | 'weapons' | 'foodsEaten'>): string[] {
  const { config, enemies, weapons, foodsEaten } = run
  const kinds = config.crowd.kinds
  const met: string[] = []
  for (let k = 0; k < kinds.length; k++) {
    const kind = kinds[k]
    if (enemies.spawned[k] === 1 && !kind.boss && kind.fixed !== true) {
      met.push(shouterMet(config.place, kind.id as ShouterKindId))
    }
  }

  // A merged weapon holds its second weapon too (gone from the list), both evolved.
  const held = new Set<WeaponId>()
  const evolved = new Set<WeaponId>()
  const merged = new Set<MergedWeaponId>()
  let secret = false
  for (const w of weapons) {
    held.add(w.id)
    if (w.evolved) evolved.add(w.id)
    if (w.secret === true && w.id === SECRET.weapon) secret = true
    if (w.merged !== undefined) {
      const second = MERGES[w.merged.id].second
      held.add(second)
      evolved.add(second)
      merged.add(w.merged.id)
    }
  }
  for (const id of WEAPON_IDS) if (held.has(id)) met.push(weaponMet(id))
  for (const id of WEAPON_IDS) {
    const form = config.weapons[id].evolved
    if (evolved.has(id) && form !== null) met.push(evolutionMet(form))
  }
  if (secret) met.push(evolutionMet(SECRET.evolved))
  for (const id of MERGED_IDS) if (merged.has(id)) met.push(mergeMet(id))

  for (let f = 0; f < FOOD_LOOKS.length; f++) if (foodsEaten[f] === 1) met.push(foodMet(FOOD_LOOKS[f]))
  for (let k = 0; k < kinds.length; k++) {
    if (enemies.spawned[k] === 1 && kinds[k].boss) met.push(bossMet(kinds[k].id as BossKindId))
  }
  met.push(characterMet(config.character))
  return met
}
