// Which characters are open, and the pick. Hagy is always open; each referee opens once a place is
// won (`CHARACTER_UNLOCKS`: the linesman by the hall, the fourth official by the base, the VAR
// referee by the beach). A run settled into the save (progress/economy.ts `recordRun`) lists every
// character whose condition is met in the save's `characters`, and a listed one stays open even if
// what opens it changes later (Phase 8 moves these conditions into the achievements). A met
// condition also counts while not yet listed (a save from before this task, or one restored from a
// code), so a character never shows locked with his need already met. Ids the game doesn't know (a
// newer game's character) are kept in the list and open nothing.
//
// Picking a character saves him as the one the next run is played as, and sets the starting weapon
// to his own when that weapon is open (otherwise the pick keeps the starting weapon). The save's
// `character` is used only while he is open; otherwise the run is played as Hagy. All pure but
// `pickCharacter`.

import { CHARACTER_IDS, CHARACTERS, type CharacterId } from '../game/characters.ts'
import type { PlaceId } from '../game/types.ts'
import type { KeyValueStorage } from '../storage.ts'
import { startWeaponOpen, type PickRefusal } from './achievements.ts'
import { DEFAULT_CHARACTER, loadSave, writeSave, type Save } from './save.ts'
import { placeWon } from './unlocks.ts'

/** The place whose win opens each character (`null`: open from the start). */
export const CHARACTER_UNLOCKS: Readonly<Record<CharacterId, PlaceId | null>> = {
  hagy: null,
  linesman: 'hall',
  fourth: 'base',
  'var-ref': 'beach',
}

/** Whether what opens `id` is met in `save` (Hagy: always), listed or not. */
function unlockMet(save: Pick<Save, 'placesWon'>, id: CharacterId): boolean {
  const place = CHARACTER_UNLOCKS[id]
  return place === null || placeWon(save, place)
}

/** Whether `id` can be played: Hagy always, any other once listed in `characters` or his condition is met. */
export function characterOpen(save: Pick<Save, 'placesWon' | 'characters'>, id: CharacterId): boolean {
  return id === DEFAULT_CHARACTER || save.characters.includes(id) || unlockMet(save, id)
}

/** The characters that can be played, in the picker's order (Hagy first). */
export function openCharacters(save: Pick<Save, 'placesWon' | 'characters'>): CharacterId[] {
  return CHARACTER_IDS.filter((id) => characterOpen(save, id))
}

/** The character the next run is played as: the one picked while he is open, else Hagy. */
export function characterFor(save: Pick<Save, 'placesWon' | 'characters' | 'character'>): CharacterId {
  return characterOpen(save, save.character) ? save.character : DEFAULT_CHARACTER
}

/**
 * `save` with every character whose condition is now met added to `characters`, after those it
 * had, in the picker's order (Hagy never). Nothing new: the same save.
 */
export function withCharacters(save: Save): Save {
  const opened = CHARACTER_IDS.filter(
    (id) => id !== DEFAULT_CHARACTER && !save.characters.includes(id) && unlockMet(save, id),
  )
  return opened.length === 0 ? save : { ...save, characters: [...save.characters, ...opened] }
}

/**
 * `save` with `id` as the character, and his own weapon as the starting weapon when that weapon is
 * open (else the starting weapon is kept); `locked` when he isn't open.
 */
export function chooseCharacter(
  save: Save,
  id: CharacterId,
): { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: 'locked' } {
  if (!characterOpen(save, id)) return { ok: false, reason: 'locked' }
  const own = CHARACTERS[id].weapon
  const startWeapon = startWeaponOpen(save, own) ? own : save.startWeapon
  if (save.character === id && save.startWeapon === startWeapon) return { ok: true, save }
  return { ok: true, save: { ...save, character: id, startWeapon } }
}

/**
 * Loads the save, picks `id` (`chooseCharacter`) and writes it back. Refused (`locked`, or
 * `unsaved` when the save can't be written) changes nothing; `save` is what is stored then.
 */
export function pickCharacter(
  storage: KeyValueStorage | undefined,
  id: CharacterId,
): { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: PickRefusal; readonly save: Save } {
  const before = loadSave(storage)
  const chosen = chooseCharacter(before, id)
  if (!chosen.ok) return { ok: false, reason: chosen.reason, save: before }
  if (!writeSave(storage, chosen.save)) return { ok: false, reason: 'unsaved', save: before }
  return chosen
}
