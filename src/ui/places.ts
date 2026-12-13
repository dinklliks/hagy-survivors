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
//
// The layer covers the play column over the screens (and under the rotate overlay), like the
// shop's, and takes every tap. `placesView` and `lockLine` are pure for tests; `createPlaces`
// touches the DOM and is checked in the dev server. Buttons only call back; main.ts starts the run.

import { CONTENT, type PlaceText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { CharacterId } from '../game/characters.ts'
import { PLACE_IDS } from '../game/places.ts'
import type { Ms, PlaceId, WeaponId } from '../game/types.ts'
import { characterFor } from '../progress/characters.ts'
import { bestExtra } from '../progress/records.ts'
import { DEFAULT_CHARACTER, type Save } from '../progress/save.ts'
import { dailyOpen, extraOpen, placeNeeds, placeOpen, placeWon } from '../progress/unlocks.ts'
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
}

export interface PlacesView {
  readonly rows: readonly PlaceRow[]
  /** The place to put focus on (keys) and mark as the last one played, or `null`. */
  readonly current: PlaceId | null
  /** Whether the daily game's button shows (the street won). */
  readonly daily: boolean
  /** The character the next run is played as, on the button under the title. */
  readonly character: CharacterId
}

/** What opens a place: winning the one before it, in that place's words. */
export function lockLine(needs: PlaceId, words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places): string {
  return `נפתח אחרי ניצחון ${words[needs].in}`
}

/** The extra-time button's words: "תוספת זמן", with the place's best once it has one. */
export function extraLabel(best: Ms): string {
  return best > 0 ? `תוספת זמן · שיא ${formatClock(best)}` : 'תוספת זמן'
}

/**
 * The places screen for a save: a row per place in order, each won one with its extra time and
 * best (a save without `bestExtra` has none); `current` is the place last played; `character` the
 * one picked while open (a save without the pick: Hagy).
 */
export function placesView(
  save: Pick<Save, 'placesWon'> & Partial<Pick<Save, 'bestExtra' | 'characters' | 'character'>>,
  current: PlaceId | null = null,
  order: readonly PlaceId[] = PLACE_IDS,
  words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
): PlacesView {
  const rows = order.map((id): PlaceRow => {
    const open = placeOpen(save, id, order)
    const needs = placeNeeds(id, order)
    return {
      id,
      name: words[id].name,
      text: words[id].text,
      open,
      won: placeWon(save, id),
      lock: open || needs === null ? null : lockLine(needs, words),
      extra: extraOpen(save, id, order),
      best: bestExtra({ bestExtra: save.bestExtra ?? {} }, id),
    }
  })
  const known = current !== null && rows.some((r) => r.id === current && r.open)
  const character = characterFor({
    placesWon: save.placesWon,
    characters: save.characters ?? [],
    character: save.character ?? DEFAULT_CHARACTER,
  })
  return { rows, current: known ? current : null, daily: dailyOpen(save), character }
}

export interface PlacesHandlers {
  /** An open place was picked: start a run there. */
  onPick(id: PlaceId): void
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
const LOCK_ICON = `<svg class="place-lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" /></svg>`
// A small picture of each place's floor: the street's road and kerbs, the hall's dance floor
// between stone, the base's parade ground between whitewashed stones, the beach's sand and
// boardwalk, with something standing on it.
const ART: Record<PlaceId, string> = {
  street: `<rect width="64" height="48" fill="#8f897e" /><rect x="12" width="40" height="48" fill="#3d3e46" /><rect x="10" width="3" height="48" fill="#a8423d" /><rect x="51" width="3" height="48" fill="#a8423d" /><path d="M32 3v8M32 19v8M32 35v8" stroke="#d8d5cb" stroke-width="2.4" /><rect x="3" y="20" width="6" height="10" rx="1.5" fill="#3b7d3f" stroke="#1d1d27" stroke-width="1.5" />`,
  hall: `<rect width="64" height="48" fill="#6b6670" /><rect x="12" width="40" height="48" fill="#7d5e43" /><path d="M18 0v48M24 0v48M30 0v48M36 0v48M42 0v48M48 0v48" stroke="#5c4431" stroke-width="0.8" /><rect x="11" width="1.6" height="48" fill="#a2864c" /><rect x="51.4" width="1.6" height="48" fill="#a2864c" /><ellipse cx="32" cy="27" rx="11" ry="4" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><path d="M21 27v8h22v-8" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><circle cx="29" cy="20" r="2.6" fill="#ff7aa8" /><circle cx="34" cy="19" r="2.6" fill="#ff7aa8" /><circle cx="6" cy="12" r="4" fill="#f2c14e" stroke="#1d1d27" stroke-width="1.2" /><circle cx="58" cy="14" r="4" fill="#8fd3ff" stroke="#1d1d27" stroke-width="1.2" />`,
  base: `<rect width="64" height="48" fill="#857556" /><rect x="14" width="36" height="48" fill="#7f8078" /><path d="M23 0v48M32 0v48M41 0v48M14 16h36M14 32h36" stroke="#66675f" stroke-width="0.8" /><g fill="#d9d5c9"><circle cx="12" cy="4" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="20" r="1.6" /><circle cx="12" cy="28" r="1.6" /><circle cx="12" cy="36" r="1.6" /><circle cx="12" cy="44" r="1.6" /><circle cx="52" cy="4" r="1.6" /><circle cx="52" cy="12" r="1.6" /><circle cx="52" cy="20" r="1.6" /><circle cx="52" cy="28" r="1.6" /><circle cx="52" cy="36" r="1.6" /><circle cx="52" cy="44" r="1.6" /></g><g fill="#a8946a" stroke="#1d1d27" stroke-width="1.2"><rect x="20" y="31" width="8" height="5" rx="2.2" /><rect x="28" y="31" width="8" height="5" rx="2.2" /><rect x="36" y="31" width="8" height="5" rx="2.2" /><rect x="24" y="26" width="8" height="5" rx="2.2" /><rect x="32" y="26" width="8" height="5" rx="2.2" /><rect x="28" y="21" width="8" height="5" rx="2.2" /></g>`,
  beach: `<rect width="64" height="48" fill="#b39d70" /><rect x="24" width="16" height="48" fill="#7a5a3c" /><path d="M24 6h16M24 12h16M24 18h16M24 24h16M24 30h16M24 36h16M24 42h16" stroke="#4f3a26" stroke-width="0.8" /><path d="M4 40q4 -2 8 0M48 8q4 -2 8 0" stroke="rgba(0,0,0,0.12)" stroke-width="1" fill="none" /><path d="M12 38l2 -24" stroke="#1d1d27" stroke-width="1.6" /><path d="M1 18q13 -14 26 0z" fill="#f7f3ea" stroke="#1d1d27" stroke-width="1.4" /><path d="M14 11.6L5 17.2h5zM14 11.6l4 5.6h5z" fill="#e0453a" /><rect x="45" y="28" width="12" height="9" rx="1.5" fill="#2f8fd8" stroke="#1d1d27" stroke-width="1.4" /><rect x="44" y="26" width="14" height="3" rx="1" fill="#f4f4f0" stroke="#1d1d27" stroke-width="1.2" />`,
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

function rowHtml(row: PlaceRow, current: boolean): string {
  const badge = row.won ? `<span class="place-won">ניצחתם</span>` : ''
  const lock = row.lock === null ? '' : `<span class="place-lock">${LOCK_ICON}<span>${escapeHtml(row.lock)}</span></span>`
  const label = row.open ? `${row.name}. ${row.text}` : `${row.name}, נעול. ${row.lock ?? ''}`
  const extra = row.extra
    ? `<button type="button" class="place-extra" data-id="${row.id}" aria-label="${escapeHtml(`${extraLabel(row.best)}, ${row.name}`)}">${CLOCK_ICON}<span>${escapeHtml(extraLabel(row.best))}</span></button>`
    : ''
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
      ${extra}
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
  list.addEventListener('click', (e) => {
    const extra = (e.target as Element | null)?.closest<HTMLButtonElement>('.place-extra')
    const extraId = PLACE_IDS.find((p) => p === extra?.dataset.id)
    if (extraId !== undefined) {
      handlers.onExtra(extraId)
      return
    }
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.place')
    const id = PLACE_IDS.find((p) => p === button?.dataset.id)
    if (button === null || button === undefined || button.disabled || id === undefined) return
    handlers.onPick(id)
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
      daily.hidden = !view.daily
      setCharacter(view.character)
      el.hidden = false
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
