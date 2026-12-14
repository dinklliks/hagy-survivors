// Which characters are open, and the pick. Hagy is always open; each referee is opened by an
// achievement (progress/achievements.ts, an unlock `{ character }`: the linesman by winning the
// hall, the fourth official by the base, the VAR referee by the beach). A run settled into the save
// (progress/economy.ts `recordRun`) lists every character whose achievement is had in the save's
// `characters`, and a listed one stays open whatever opens him later (Phase 5 opened them by a
// place won; the achievements took that over, and a place won still counts for a save that never
// listed him, since a place won is a lasting achievement). Ids the game doesn't know (a newer game's
// character) are kept in the list and open nothing.
//
// Picking a character saves him as the one the next run is played as, and sets the starting weapon
// to his own when that weapon is open (otherwise the pick keeps the starting weapon). The save's
// `character` is used only while he is open; otherwise the run is played as Hagy. All pure but
// `pickCharacter`.

import { CHARACTER_IDS, CHARACTERS, type CharacterId } from '../game/characters.ts'
import type { KeyValueStorage } from '../storage.ts'
import {
  ACHIEVEMENTS,
  achievementForCharacter,
  hasAchievement,
  startWeaponOpen,
  type Achievement,
  type AchievementSave,
  type PickRefusal,
} from './achievements.ts'
import { DEFAULT_CHARACTER, loadSave, writeSave, type Save } from './save.ts'

/** What of the save says which characters are open: those listed, and the achievements had. */
export type CharacterSave = Pick<Save, 'characters'> & AchievementSave

/** Whether the achievement that opens `id` is had in `save` (Hagy: always), listed or not. */
function unlockMet(save: AchievementSave, id: CharacterId, list: readonly Achievement[]): boolean {
  if (id === DEFAULT_CHARACTER) return true
  const achievement = achievementForCharacter(id, list)
  return achievement !== null && hasAchievement(save, achievement)
}

/** Whether `id` can be played: Hagy always, any other once listed in `characters` or his achievement is had. */
export function characterOpen(save: CharacterSave, id: CharacterId, list: readonly Achievement[] = ACHIEVEMENTS): boolean {
  return id === DEFAULT_CHARACTER || save.characters.includes(id) || unlockMet(save, id, list)
}

/** The characters that can be played, in the picker's order (Hagy first). */
export function openCharacters(save: CharacterSave, list: readonly Achievement[] = ACHIEVEMENTS): CharacterId[] {
  return CHARACTER_IDS.filter((id) => characterOpen(save, id, list))
}

/** The character the next run is played as: the one picked while he is open, else Hagy. */
export function characterFor(save: CharacterSave & Pick<Save, 'character'>, list: readonly Achievement[] = ACHIEVEMENTS): CharacterId {
  return characterOpen(save, save.character, list) ? save.character : DEFAULT_CHARACTER
}

/**
 * `save` with every character whose achievement is now had added to `characters`, after those it
 * had, in the picker's order (Hagy never). Nothing new: the same save.
 */
export function withCharacters(save: Save, list: readonly Achievement[] = ACHIEVEMENTS): Save {
  const opened = CHARACTER_IDS.filter(
    (id) => id !== DEFAULT_CHARACTER && !save.characters.includes(id) && unlockMet(save, id, list),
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
