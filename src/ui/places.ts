// The places screen: where the next run goes. The start screen's button and the result screen's
// "עוד פעם" open it; each place is one big row in the order they open (game/places.ts): its
// drawing, name and line, and a gold "ניצחתם" badge once won. An open place is a button that
// starts the run there; a locked one is greyed, with a lock and what it needs ("נפתח אחרי ניצחון
// ברחוב"). Under a place already won, a slim "תוספת זמן" button starts its extra time (no Choir,
// played for time) and shows the place's best time there. Under the title, a button shows the
// character the run is played as (his face and name) and opens the character picker
// (ui/characters.ts), and beside it a button shows the weapon the run starts with ("יוצאים עם:
// כרטיס צהוב") and opens the starting-weapon picker (ui/start-weapon.ts). Once the street is won, a gold "המשחק של היום" button at the top opens the
// daily game's panel (ui/daily.ts). "חזרה" or Esc goes back to the screen it came from.
// A won place also shows its level marks (a star per level won above the base, out of
// MAX_PLACE_LEVEL) beside its name, and under its row a small level picker: "רמה" and a button per
// level open there (0, the base, up to one above the best won; progress/unlocks.ts `levelOpen`),
// with the extra pay of the one picked ("+40% מטבעות"). A level button only picks (local to the
// screen, starting from the level last played there); the place's own button starts the run at the
// level picked. The extra-time button ignores it (extra time is always the base).
// The secret stadium is not listed until it opens (progress/unlocks.ts `stadiumOpen`); then it is
// the last row, open, with no lock line, and the first time the screen shows it a gold banner over
// the rows says so ("מקום סודי נפתח: האצטדיון!"), with the list scrolled to that row. That it was
// shown is kept on this device only (`STADIUM_SEEN_KEY`, like the install chip's answer), so a save
// code brings it back once.
//
// The layer covers the play column over the screens (and under the rotate overlay), like the
// shop's, and takes every tap. `placesView` and `lockLine` are pure for tests; `createPlaces`
// touches the DOM and is checked in the dev server. Buttons only call back; main.ts starts the run.

import { CONTENT, type LevelWords, type PlaceText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { CharacterId } from '../game/characters.ts'
import { PLACES, PLACE_IDS } from '../game/places.ts'
import { LEVEL_PAY_PERCENT, MAX_PLACE_LEVEL } from '../game/tuning.ts'
import type { Ms, PlaceId, WeaponId } from '../game/types.ts'
import { characterFor } from '../progress/characters.ts'
import { bestExtra } from '../progress/records.ts'
import { DEFAULT_CHARACTER, EMPTY_STATS, SAVE_PREFIX, type Save } from '../progress/save.ts'
import { dailyOpen, extraOpen, levelOpen, placeNeeds, placeOpen, placeWon, stadiumOpen } from '../progress/unlocks.ts'
import type { KeyValueStorage } from '../storage.ts'
import { paintFace, type FacePhoto } from './characters.ts'
import { formatClock } from './hud.ts'
import { weaponIconHtml } from './start-weapon.ts'

/** One place's row. */
export interface PlaceRow {
  readonly id: PlaceId
  readonly name: string
  readonly text: string
  /** Whether a run can start there. */
  readonly open: boolean
  /** Whether it has been won (its Choir beaten). */
  readonly won: boolean
  /** For a locked place, what opens it ("נפתח אחרי ניצחון ברחוב"); `null` when open. */
  readonly lock: string | null
  /** Whether its extra time can be played (it has been won). */
  readonly extra: boolean
  /** Its longest extra-time run so far, in ms; 0 for none. */
  readonly best: Ms
  /** The best level won there, its marks: 1–MAX_PLACE_LEVEL, or 0 (not won, or won only at the base). */
  readonly bestLevel: number
  /** The highest level open there, the picker's top (0–MAX_PLACE_LEVEL); 0 when not won: no picker. */
  readonly levels: number
  /** The level the picker starts on: the one last played there while still open, else 0. */
  readonly pick: number
}

export interface PlacesView {
  readonly rows: readonly PlaceRow[]
  /** The place to put focus on (keys) and mark as the last one played, or `null`. */
  readonly current: PlaceId | null
  /** Whether the daily game's button shows (the street won). */
  readonly daily: boolean
  /** The character the next run is played as, on the button under the title. */
  readonly character: CharacterId
  /** Whether the one-time banner shows: the stadium is listed and its opening hasn't been shown yet. */
  readonly banner: boolean
}

/** Every place, the hidden stadium last: `placesView`'s default order (the stadium listed only once open). */
const EVERY_PLACE: readonly PlaceId[] = PLACES.map((p) => p.id)

/** What opens a place: winning the one before it, in that place's words. */
export function lockLine(needs: PlaceId, words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places): string {
  return `נפתח אחרי ניצחון ${words[needs].in}`
}

/** `{n}` in a level line, isolated left to right so "+60%" keeps its plus in front in a Hebrew line. */
const LTR = (text: string): string => `\u2066${text}\u2069`

/** Beside the level picker: what a level pays over the base ("+60% מטבעות"); '' for the base. */
export function levelPayLine(level: number, words: LevelWords = CONTENT.levels): string {
  return level > 0 ? words.pay.replaceAll('{n}', LTR(`+${level * LEVEL_PAY_PERCENT}%`)) : ''
}

/** The one-time banner's words: "מקום סודי נפתח: האצטדיון!". */
export function bannerLine(words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places, line: string = CONTENT.stadiumOpened): string {
  return line.replaceAll('{name}', words.stadium.name)
}

/** The extra-time button's words: "תוספת זמן", with the place's best once it has one. */
export function extraLabel(best: Ms): string {
  return best > 0 ? `תוספת זמן · שיא ${formatClock(best)}` : 'תוספת זמן'
}

/**
 * The places screen for a save: a row per place in order, each won one with its extra time and
 * best (a save without `bestExtra` has none) and its levels (the best won as marks, the picker up
 * to the highest open; a save without `placeLevels` has won only the base); `current` is the place
 * last played and `level` the level it was played at (the picker starts there while it is open);
 * `character` the one picked while open (a save without the pick: Hagy). A hidden place in `order`
 * (the stadium) is left out until it is open (`stadiumOpen`); then it is open, unlocked by no other
 * place, and the banner shows unless `seen` (its opening already shown on this device).
 */
export function placesView(
  save: Pick<Save, 'placesWon'> & Partial<Pick<Save, 'bestExtra' | 'characters' | 'character' | 'placeLevels' | 'achievements' | 'stats'>>,
  current: PlaceId | null = null,
  order: readonly PlaceId[] = EVERY_PLACE,
  words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
  level = 0,
  seen = true,
): PlacesView {
  const levelSave = { placesWon: save.placesWon, placeLevels: save.placeLevels ?? {} }
  const secret = stadiumOpen(levelSave)
  /** The places that open in order, each by the one before it (the hidden stadium is not one). */
  const chain = order.filter((id) => PLACE_IDS.includes(id))
  const shown = order.filter((id) => PLACE_IDS.includes(id) || secret)
  const rows = shown.map((id): PlaceRow => {
    const hidden = !chain.includes(id)
    const open = hidden || placeOpen(save, id, chain)
    const needs = hidden ? null : placeNeeds(id, chain)
    const won = placeWon(save, id)
    let levels = 0
    while (levels < MAX_PLACE_LEVEL && levelOpen(levelSave, id, levels + 1)) levels++
    const best = won ? Math.min(MAX_PLACE_LEVEL, Math.max(0, Math.floor(levelSave.placeLevels[id] ?? 0))) : 0
    return {
      id,
      name: words[id].name,
      text: words[id].text,
      open,
      won,
      lock: open || needs === null ? null : lockLine(needs, words),
      extra: extraOpen(save, id, shown),
      best: bestExtra({ bestExtra: save.bestExtra ?? {} }, id),
      bestLevel: Number.isFinite(best) ? best : 0,
      levels,
      pick: id === current && levelOpen(levelSave, id, level) ? level : 0,
    }
  })
  const known = current !== null && rows.some((r) => r.id === current && r.open)
  const character = characterFor({
    placesWon: save.placesWon,
    placeLevels: levelSave.placeLevels,
    achievements: save.achievements ?? [],
    stats: save.stats ?? EMPTY_STATS,
    characters: save.characters ?? [],
    character: save.character ?? DEFAULT_CHARACTER,
  })
  const banner = !seen && rows.some((r) => !chain.includes(r.id))
  return { rows, current: known ? current : null, daily: dailyOpen(save), character, banner }
}

/** Where the stadium's banner is marked as shown, on this device only (a save code doesn't carry it). */
export const STADIUM_SEEN_KEY = `${SAVE_PREFIX}stadium-seen`
const SEEN = 'seen'

/** Whether the stadium's opening was already shown on this device. Missing or throwing storage reads as no. */
export function readStadiumSeen(storage: KeyValueStorage | undefined): boolean {
  try {
    return storage?.getItem(STADIUM_SEEN_KEY) === SEEN
  } catch {
    return false
  }
}

/** Keep that the banner was shown, so it doesn't come back. Never throws (unsaved, it shows again next visit). */
export function writeStadiumSeen(storage: KeyValueStorage | undefined): void {
  try {
    storage?.setItem(STADIUM_SEEN_KEY, SEEN)
  } catch {
    // Nothing kept: shown again on the next visit.
  }
}

export interface PlacesHandlers {
  /** An open place was picked: start a run there at `level` (the one picked under its row; 0 for none). */
  onPick(id: PlaceId, level: number): void
  /** A won place's "תוספת זמן": start its extra time. */
  onExtra(id: PlaceId): void
  /** The character's button: open his picker. */
  onCharacter(): void
  /** The starting weapon's button: open the picker. */
  onWeapon(): void
  /** "המשחק של היום": open the daily game's panel. */
  onDaily(): void
  /** "חזרה": back to the screen it came from. */
  onClose(): void
}

export interface PlacesScreen {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: PlacesView | null): void
  /** The weapon the run starts with, on the button under the title. */
  setWeapon(id: WeaponId): void
  /** The character the run is played as, on the button beside the weapon's (`show` sets it too). */
  setCharacter(id: CharacterId): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const CLOCK_ICON = `<svg class="place-extra-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" stroke-width="2.6" /><path d="M12 9.5v4.4l2.8 1.8M9.5 3.5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" /></svg>`
/** The character button's face, in CSS px (style.css `.places-character-face`). */
const BUTTON_FACE = 34
const SWAP_ICON = `<svg class="places-weapon-swap" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5l-7 6.5 7 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const DAILY_ICON = `<svg class="places-daily-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2.4" /><path d="M3.5 10h17M8 2.8v4.4M16 2.8v4.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /><path d="M12 12.2l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="currentColor" /></svg>`
const STAR = `<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" />`
const STAR_ICON = `<svg class="places-banner-star" viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg>`
const LOCK_ICON = `<svg class="place-lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" /></svg>`
// A small picture of each place's floor: the street's road and kerbs, the hall's dance floor
// between stone, the base's parade ground between whitewashed stones, the beach's sand and
// boardwalk, with something standing on it; the hidden stadium's mowed pitch between its stands,
// with the halfway line, the centre circle and the ultras' drum.
const ART: Record<PlaceId, string> = {
  street: `<rect width="64" height="48" fill="#8f897e" /><rect x="12" width="40" height="48" fill="#3d3e46" /><rect x="10" width="3" height="48" fill="#a8423d" /><rect x="51" width="3" height="48" fill="#a8423d" /><path d="M32 3v8M32 19v8M32 35v8" stroke="#d8d5cb" stroke-width="2.4" /><rect x="3" y="20" width="6" height="10" rx="1.5" fill="#3b7d3f" stroke="#1d1d27" stroke-width="1.5" />`,
  hall: `<rect width="64" height="48" fill="#6b6670" /><rect x="12" width="40" height="48" fill="#7d5e43" /><path d="M18 0v48M24 0v48M30 0v48M36 0v48M42 0v48M48 0v48" stroke="#5c4431" stroke-width="0.8" /><rect x="11" width="1.6" height="48" fill="#a2864c" /><rect x="51.4" width="1.6" height="48" fill="#a2864c" /><ellipse cx="32" cy="27" rx="11" ry="4" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><path d="M21 27v8h22v-8" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><circle cx="29" cy="20" r="2.6" fill="#ff7aa8" /><circle cx="34" cy="19" r="2.6" fill="#ff7aa8" /><circle cx="6" cy="12" r="4" fill="#f2c14e" stroke="#1d1d27" stroke-width="1.2" /><circle cx="58" cy="14" r="4" fill="#8fd3ff" stroke="#1d1d27" stroke-width="1.2" />`,
  base: `<rect width="64" height="48" fill="#857556" /><rect x="14" width="36" height="48" fill="#7f8078" /><path d="M23 0v48M32 0v48M41 0v48M14 16h36M14 32h36" stroke="#66675f" stroke-width="0.8" /><g fill="#d9d5c9"><circle cx="12" cy="4" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="20" r="1.6" /><circle cx="12" cy="28" r="1.6" /><circle cx="12" cy="36" r="1.6" /><circle cx="12" cy="44" r="1.6" /><circle cx="52" cy="4" r="1.6" /><circle cx="52" cy="12" r="1.6" /><circle cx="52" cy="20" r="1.6" /><circle cx="52" cy="28" r="1.6" /><circle cx="52" cy="36" r="1.6" /><circle cx="52" cy="44" r="1.6" /></g><g fill="#a8946a" stroke="#1d1d27" stroke-width="1.2"><rect x="20" y="31" width="8" height="5" rx="2.2" /><rect x="28" y="31" width="8" height="5" rx="2.2" /><rect x="36" y="31" width="8" height="5" rx="2.2" /><rect x="24" y="26" width="8" height="5" rx="2.2" /><rect x="32" y="26" width="8" height="5" rx="2.2" /><rect x="28" y="21" width="8" height="5" rx="2.2" /></g>`,
  beach: `<rect width="64" height="48" fill="#b39d70" /><rect x="24" width="16" height="48" fill="#7a5a3c" /><path d="M24 6h16M24 12h16M24 18h16M24 24h16M24 30h16M24 36h16M24 42h16" stroke="#4f3a26" stroke-width="0.8" /><path d="M4 40q4 -2 8 0M48 8q4 -2 8 0" stroke="rgba(0,0,0,0.12)" stroke-width="1" fill="none" /><path d="M12 38l2 -24" stroke="#1d1d27" stroke-width="1.6" /><path d="M1 18q13 -14 26 0z" fill="#f7f3ea" stroke="#1d1d27" stroke-width="1.4" /><path d="M14 11.6L5 17.2h5zM14 11.6l4 5.6h5z" fill="#e0453a" /><rect x="45" y="28" width="12" height="9" rx="1.5" fill="#2f8fd8" stroke="#1d1d27" stroke-width="1.4" /><rect x="44" y="26" width="14" height="3" rx="1" fill="#f4f4f0" stroke="#1d1d27" stroke-width="1.2" />`,
  stadium: `<rect width="64" height="48" fill="#6c6c70" /><path d="M2.5 0v48M7.5 0v48M56.5 0v48M61.5 0v48" stroke="#4d6384" stroke-width="3" stroke-dasharray="3 1.6" /><rect x="10" width="2" height="48" fill="#3c3f48" /><rect x="52" width="2" height="48" fill="#3c3f48" /><rect x="12" width="40" height="48" fill="#4b7340" /><path d="M12 6h40v12H12zM12 30h40v12H12z" fill="#537b47" /><path d="M14 0v48M50 0v48M14 24h36" stroke="#e2e6d6" stroke-width="1.2" /><circle cx="32" cy="24" r="7" fill="none" stroke="#e2e6d6" stroke-width="1.2" /><circle cx="40" cy="37" r="5.5" fill="#b8312f" stroke="#1d1d27" stroke-width="1.3" /><circle cx="40.6" cy="37" r="4.2" fill="#efe6cf" /><path d="M36.4 37h8.4" stroke="#f77f00" stroke-width="1.6" />`,
}

/** A place's small picture, as the inside of a 64 × 48 `<svg>` (the daily panel shows it too). */
export function placeArtHtml(id: PlaceId): string {
  return ART[id]
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/** A won place's marks: a star per level, the ones won filled. */
function marksHtml(row: PlaceRow): string {
  let stars = ''
  for (let n = 1; n <= MAX_PLACE_LEVEL; n++) {
    stars += `<svg class="place-mark${n <= row.bestLevel ? ' on' : ''}" viewBox="0 0 24 24">${STAR}</svg>`
  }
  return `<span class="place-marks" aria-hidden="true">${stars}</span>`
}

/** A won place's level picker: "רמה", a button per open level (its `pick` pressed), and the pick's pay. */
function levelsHtml(row: PlaceRow, words: LevelWords): string {
  let buttons = ''
  for (let n = 0; n <= row.levels; n++) {
    const label = words.level.replaceAll('{n}', String(n))
    buttons += `<button type="button" class="place-level" data-id="${row.id}" data-level="${n}" aria-pressed="${n === row.pick}" aria-label="${escapeHtml(`${label}, ${row.name}`)}">${n}</button>`
  }
  return `<span class="place-levels" role="group" aria-label="${escapeHtml(`${words.label}, ${row.name}`)}"><span class="place-levels-label">${escapeHtml(words.label)}</span>${buttons}<span class="place-levels-pay">${escapeHtml(levelPayLine(row.pick, words))}</span></span>`
}

function rowHtml(row: PlaceRow, current: boolean, words: LevelWords = CONTENT.levels): string {
  const badge = row.won ? `<span class="place-won">ניצחתם</span>${marksHtml(row)}` : ''
  const lock = row.lock === null ? '' : `<span class="place-lock">${LOCK_ICON}<span>${escapeHtml(row.lock)}</span></span>`
  const marks = row.bestLevel > 0 ? ` ${words.marks.replaceAll('{n}', String(row.bestLevel))}.` : ''
  const label = row.open ? `${row.name}.${marks} ${row.text}` : `${row.name}, נעול. ${row.lock ?? ''}`
  const extra = row.extra
    ? `<button type="button" class="place-extra" data-id="${row.id}" aria-label="${escapeHtml(`${extraLabel(row.best)}, ${row.name}`)}">${CLOCK_ICON}<span>${escapeHtml(extraLabel(row.best))}</span></button>`
    : ''
  const levels = row.won && row.levels > 0 ? levelsHtml(row, words) : ''
  const under = levels === '' && extra === '' ? '' : `<div class="place-under">${levels}${extra}</div>`
  return `
    <li>
      <button type="button" class="place${row.open ? '' : ' locked'}${row.won ? ' won' : ''}${current ? ' current' : ''}" data-id="${row.id}"${row.open ? '' : ' disabled'} aria-label="${escapeHtml(label)}">
        <svg class="place-art" viewBox="0 0 64 48" aria-hidden="true">${ART[row.id]}</svg>
        <span class="place-body">
          <span class="place-name-row"><span class="place-name">${escapeHtml(row.name)}</span>${badge}</span>
          <span class="place-text">${escapeHtml(row.text)}</span>
          ${lock}
        </span>
      </button>
      ${under}
    </li>`
}

export function createPlaces(
  handlers: PlacesHandlers,
  touch: () => boolean = () => isTouchDevice(),
  photo: FacePhoto = () => null,
): PlacesScreen {
  const el = document.createElement('div')
  el.className = 'places'
  el.hidden = true
  el.innerHTML = `
    <section class="places-panel" role="dialog" aria-modal="true" aria-labelledby="places-title">
      <h2 id="places-title" class="places-title">לאן הולכים?</h2>
      <p class="places-banner" role="status" hidden>${STAR_ICON}<span>${escapeHtml(bannerLine())}</span>${STAR_ICON}</p>
      <button type="button" class="places-daily" hidden>${DAILY_ICON}<span>${escapeHtml(CONTENT.daily.title)}</span></button>
      <div class="places-picks">
        <button type="button" class="places-weapon places-character"><canvas class="places-weapon-icon places-character-face" aria-hidden="true"></canvas><span class="places-weapon-name places-character-name"></span>${SWAP_ICON}</button>
        <button type="button" class="places-weapon"></button>
      </div>
      <ul class="places-rows"></ul>
      <button type="button" class="screen-button places-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const list = el.querySelector<HTMLUListElement>('.places-rows')!
  const close = el.querySelector<HTMLButtonElement>('.places-close')!
  const weapon = el.querySelector<HTMLButtonElement>('.places-weapon:not(.places-character)')!
  const character = el.querySelector<HTMLButtonElement>('.places-character')!
  const face = character.querySelector<HTMLCanvasElement>('.places-character-face')!
  const characterName = character.querySelector<HTMLSpanElement>('.places-character-name')!
  const daily = el.querySelector<HTMLButtonElement>('.places-daily')!
  const banner = el.querySelector<HTMLParagraphElement>('.places-banner')!
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  daily.addEventListener('click', () => handlers.onDaily())
  close.addEventListener('click', () => handlers.onClose())
  weapon.addEventListener('click', () => handlers.onWeapon())
  character.addEventListener('click', () => handlers.onCharacter())

  function setCharacter(id: CharacterId): void {
    const name = CONTENT.characters[id].name
    character.setAttribute('aria-label', `משחקים בתור: ${name}. החלפת דמות`)
    characterName.textContent = name
    paintFace(face, id, BUTTON_FACE, photo(id))
  }
  /** The level picked under each won place's row, from `show` on (the place's button starts it). */
  const picks = new Map<PlaceId, number>()
  /** The places listed by the last `show`: a tap's place is looked up among them (the stadium too, once listed). */
  let listed: readonly PlaceId[] = []
  list.addEventListener('click', (e) => {
    const levelButton = (e.target as Element | null)?.closest<HTMLButtonElement>('.place-level')
    const levelId = listed.find((p) => p === levelButton?.dataset.id)
    if (levelButton !== null && levelButton !== undefined && levelId !== undefined) {
      const n = Number(levelButton.dataset.level)
      picks.set(levelId, n)
      const group = levelButton.closest('.place-levels')
      group?.querySelectorAll('.place-level').forEach((b) => b.setAttribute('aria-pressed', String(b === levelButton)))
      const pay = group?.querySelector('.place-levels-pay')
      if (pay) pay.textContent = levelPayLine(n)
      return
    }
    const extra = (e.target as Element | null)?.closest<HTMLButtonElement>('.place-extra')
    const extraId = listed.find((p) => p === extra?.dataset.id)
    if (extraId !== undefined) {
      handlers.onExtra(extraId)
      return
    }
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.place')
    const id = listed.find((p) => p === button?.dataset.id)
    if (button === null || button === undefined || button.disabled || id === undefined) return
    handlers.onPick(id, picks.get(id) ?? 0)
  })

  /** Where focus was when the layer opened, to give it back on close. */
  let returnFocus: HTMLElement | null = null

  return {
    el,
    show(view) {
      if (view === null) {
        if (el.hidden) return
        el.hidden = true
        returnFocus?.focus({ preventScroll: true })
        returnFocus = null
        return
      }
      if (el.hidden) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      list.innerHTML = view.rows.map((row) => rowHtml(row, row.id === view.current)).join('')
      listed = view.rows.map((row) => row.id)
      banner.hidden = !view.banner
      picks.clear()
      for (const row of view.rows) if (row.won) picks.set(row.id, row.pick)
      daily.hidden = !view.daily
      setCharacter(view.character)
      el.hidden = false
      // The banner's place is the last row: on a short phone the banner pushes it out of the list's
      // view, so the list starts scrolled to its end (the list alone scrolls, never the screen).
      if (view.banner) list.scrollTop = list.scrollHeight
      // Keys only: a focus ring on a phone looks like a bug. Enter plays the last place again.
      if (touch()) return
      const first = view.current ?? view.rows.find((r) => r.open)?.id
      const target = first === undefined ? null : list.querySelector<HTMLButtonElement>(`.place[data-id="${first}"]`)
      ;(target ?? close).focus({ preventScroll: true })
    },
    setWeapon(id) {
      const name = CONTENT.cards.weapons[id].name
      weapon.setAttribute('aria-label', `יוצאים עם: ${name}. החלפת נשק פתיחה`)
      weapon.innerHTML = `${weaponIconHtml(id, 'places-weapon-icon')}<span class="places-weapon-label">יוצאים עם:</span><span class="places-weapon-name">${escapeHtml(name)}</span>${SWAP_ICON}`
    },
    setCharacter,
    isOpen: () => !el.hidden,
  }
}
