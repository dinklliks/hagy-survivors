// What has been seen, for the album (ui/album.ts). Nothing records what a player saw before the
// album, so a run's result lists what it met (game/met.ts `RunResult.met`) and settling it
// (progress/economy.ts `recordRun`) adds the new ids to the save's `seen`, in the order first met.
// Every run counts (extra time and the daily too); ids the game doesn't know (a newer game's) are
// kept and show nothing.
//
// The album's pages, in order: the crowd's shouters, the weapons, their evolved and merged forms,
// the foods, the bosses (place by place) and the characters. A shouter kind looks the same in every
// place, so it has one entry, seen once it was met in any place (the ids keep the place, should a
// place ever dress its crowd differently). Everything else is one entry per id. The hidden
// stadium's bosses and foods are left out until it opens (progress/unlocks.ts `stadiumOpen`), so
// the album gives no hint of it before; then they join their pages (`albumFor`). The secret
// evolution (game/weapons.ts `SECRET`) is left out the same way until it has been made (seen): then
// it joins the evolutions, after the other evolved forms. All pure.

import { CHARACTER_IDS, type CharacterId } from '../game/characters.ts'
import { FOOD_LOOKS } from '../game/loot.ts'
import { bossMet, characterMet, evolutionMet, foodMet, mergeMet, weaponMet } from '../game/met.ts'
import { PLACES } from '../game/places.ts'
import { ENEMY_KINDS } from '../game/tuning.ts'
import type { BossKindId, EvolvedWeaponId, FoodLook, MergedWeaponId, ShouterKindId, WeaponId } from '../game/types.ts'
import { MERGED_IDS, SECRET, WEAPONS, WEAPON_IDS } from '../game/weapons.ts'
import type { Save } from './save.ts'
import { stadiumOpen } from './unlocks.ts'

/** The album's pages, in order. */
export type AlbumSectionId = 'shouters' | 'weapons' | 'evolutions' | 'foods' | 'bosses' | 'characters'

/** One thing in the album: its page and its id there (its picture and name come from that). */
export type AlbumEntry =
  | { readonly section: 'shouters'; readonly id: ShouterKindId }
  | { readonly section: 'weapons'; readonly id: WeaponId }
  | { readonly section: 'evolutions'; readonly id: EvolvedWeaponId | MergedWeaponId }
  | { readonly section: 'foods'; readonly id: FoodLook }
  | { readonly section: 'bosses'; readonly id: BossKindId }
  | { readonly section: 'characters'; readonly id: CharacterId }

export interface AlbumSection {
  readonly id: AlbumSectionId
  readonly entries: readonly AlbumEntry[]
}

const SHOUTERS = ENEMY_KINDS.filter((k) => !k.boss && k.fixed !== true).map((k) => k.id as ShouterKindId)
const EVOLVED = WEAPON_IDS.map((id) => WEAPONS[id].evolved).filter((id): id is EvolvedWeaponId => id !== null)
/**
 * Every page and its entries, in the album's order, with the hidden places' bosses and foods or
 * without (`stadium`), and with the secret evolution or without (`made`).
 */
function sections(stadium: boolean, made: boolean): readonly AlbumSection[] {
  /** The places the album shows: the hidden one only when `stadium`. */
  const shown = PLACES.filter((p) => stadium || p.hidden !== true)
  const evolved = made ? [...EVOLVED, SECRET.evolved] : EVOLVED
  /** Place by place, each one's bosses as they come (its final last), each once. */
  const bosses = [...new Set(shown.flatMap((p) => p.bosses.schedule.map((b) => b.kind)))]
  /** Every food look a shown place's objects leave, in FOOD_LOOKS order. */
  const foods = FOOD_LOOKS.filter((look) => shown.some((p) => p.objects.foods.includes(look)))
  return [
    { id: 'shouters', entries: SHOUTERS.map((id) => ({ section: 'shouters', id })) },
    { id: 'weapons', entries: WEAPON_IDS.map((id) => ({ section: 'weapons', id })) },
    { id: 'evolutions', entries: [...evolved, ...MERGED_IDS].map((id) => ({ section: 'evolutions', id })) },
    { id: 'foods', entries: foods.map((id) => ({ section: 'foods', id })) },
    { id: 'bosses', entries: bosses.map((id) => ({ section: 'bosses', id })) },
    { id: 'characters', entries: CHARACTER_IDS.map((id) => ({ section: 'characters', id })) },
  ]
}

/**
 * Every page and its entries, in the album's order: the stadium still closed (its bosses and foods
 * left out) and the secret evolution not yet made.
 */
export const ALBUM: readonly AlbumSection[] = sections(false, false)
/** The same with the open stadium's bosses and foods on their pages, with the secret evolution or without. */
const ALBUM_STADIUM: readonly AlbumSection[] = sections(true, false)
const ALBUM_MADE: readonly AlbumSection[] = sections(false, true)
const ALBUM_STADIUM_MADE: readonly AlbumSection[] = sections(true, true)

/**
 * The album for a save: with the stadium's bosses and foods once it is open, and with the secret
 * evolution once it has been made (in `seen`).
 */
export function albumFor(save: Partial<Pick<Save, 'placeLevels' | 'seen'>>): readonly AlbumSection[] {
  const made = save.seen?.includes(evolutionMet(SECRET.evolved)) === true
  if (stadiumOpen(save)) return made ? ALBUM_STADIUM_MADE : ALBUM_STADIUM
  return made ? ALBUM_MADE : ALBUM
}

const isMerged = (id: EvolvedWeaponId | MergedWeaponId): id is MergedWeaponId =>
  (MERGED_IDS as readonly string[]).includes(id)

/** Whether `entry` has been seen: its id is in `seen` (a shouter kind: met in any place). */
export function entrySeen(entry: AlbumEntry, seen: readonly string[]): boolean {
  switch (entry.section) {
    case 'shouters':
      return seen.some((id) => id.startsWith('shouter:') && id.endsWith(`:${entry.id}`))
    case 'weapons':
      return seen.includes(weaponMet(entry.id))
    case 'evolutions':
      return seen.includes(isMerged(entry.id) ? mergeMet(entry.id) : evolutionMet(entry.id))
    case 'foods':
      return seen.includes(foodMet(entry.id))
    case 'bosses':
      return seen.includes(bossMet(entry.id))
    case 'characters':
      return seen.includes(characterMet(entry.id))
  }
}

/** `save` with every id of `met` it hasn't seen added at the end, in `met`'s order (the same save when none is new). */
export function withSeen<S extends Pick<Save, 'seen'>>(save: S, met: readonly string[]): S {
  const known = new Set(save.seen)
  const added: string[] = []
  for (const id of met) {
    if (typeof id !== 'string' || id === '' || known.has(id)) continue
    known.add(id)
    added.push(id)
  }
  return added.length === 0 ? save : { ...save, seen: [...save.seen, ...added] }
}
