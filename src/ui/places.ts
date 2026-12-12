// The places screen: where the next run goes. The start screen's button and the result screen's
// "עוד פעם" open it; each place is one big row in the order they open (game/places.ts): its
// drawing, name and line, and a gold "ניצחתם" badge once won. An open place is a button that
// starts the run there; a locked one is greyed, with a lock and what it needs ("נפתח אחרי ניצחון
// ברחוב"). "חזרה" or Esc goes back to the screen it came from.
//
// The layer covers the play column over the screens (and under the rotate overlay), like the
// shop's, and takes every tap. `placesView` and `lockLine` are pure for tests; `createPlaces`
// touches the DOM and is checked in the dev server. Buttons only call back; main.ts starts the run.

import { CONTENT, type PlaceText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import { PLACE_IDS } from '../game/places.ts'
import type { PlaceId } from '../game/types.ts'
import type { Save } from '../progress/save.ts'
import { placeNeeds, placeOpen, placeWon } from '../progress/unlocks.ts'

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
}

export interface PlacesView {
  readonly rows: readonly PlaceRow[]
  /** The place to put focus on (keys) and mark as the last one played, or `null`. */
  readonly current: PlaceId | null
}

/** What opens a place: winning the one before it, in that place's words. */
export function lockLine(needs: PlaceId, words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places): string {
  return `נפתח אחרי ניצחון ${words[needs].in}`
}

/** The places screen for a save: a row per place in order; `current` is the place last played. */
export function placesView(
  save: Pick<Save, 'placesWon'>,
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
    }
  })
  const known = current !== null && rows.some((r) => r.id === current && r.open)
  return { rows, current: known ? current : null }
}

export interface PlacesHandlers {
  /** An open place was picked: start a run there. */
  onPick(id: PlaceId): void
  /** "חזרה": back to the screen it came from. */
  onClose(): void
}

export interface PlacesScreen {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: PlacesView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const LOCK_ICON = `<svg class="place-lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" /></svg>`
// A small picture of each place's floor: the street's road and kerbs, the hall's dance floor
// between stone, with something standing on it.
const ART: Record<PlaceId, string> = {
  street: `<rect width="64" height="48" fill="#8f897e" /><rect x="12" width="40" height="48" fill="#3d3e46" /><rect x="10" width="3" height="48" fill="#a8423d" /><rect x="51" width="3" height="48" fill="#a8423d" /><path d="M32 3v8M32 19v8M32 35v8" stroke="#d8d5cb" stroke-width="2.4" /><rect x="3" y="20" width="6" height="10" rx="1.5" fill="#3b7d3f" stroke="#1d1d27" stroke-width="1.5" />`,
  hall: `<rect width="64" height="48" fill="#6b6670" /><rect x="12" width="40" height="48" fill="#7d5e43" /><path d="M18 0v48M24 0v48M30 0v48M36 0v48M42 0v48M48 0v48" stroke="#5c4431" stroke-width="0.8" /><rect x="11" width="1.6" height="48" fill="#a2864c" /><rect x="51.4" width="1.6" height="48" fill="#a2864c" /><ellipse cx="32" cy="27" rx="11" ry="4" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><path d="M21 27v8h22v-8" fill="#f3efe6" stroke="#1d1d27" stroke-width="1.5" /><circle cx="29" cy="20" r="2.6" fill="#ff7aa8" /><circle cx="34" cy="19" r="2.6" fill="#ff7aa8" /><circle cx="6" cy="12" r="4" fill="#f2c14e" stroke="#1d1d27" stroke-width="1.2" /><circle cx="58" cy="14" r="4" fill="#8fd3ff" stroke="#1d1d27" stroke-width="1.2" />`,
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
    </li>`
}

export function createPlaces(handlers: PlacesHandlers, touch: () => boolean = () => isTouchDevice()): PlacesScreen {
  const el = document.createElement('div')
  el.className = 'places'
  el.hidden = true
  el.innerHTML = `
    <section class="places-panel" role="dialog" aria-modal="true" aria-labelledby="places-title">
      <h2 id="places-title" class="places-title">לאן הולכים?</h2>
      <ul class="places-rows"></ul>
      <button type="button" class="screen-button places-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const list = el.querySelector<HTMLUListElement>('.places-rows')!
  const close = el.querySelector<HTMLButtonElement>('.places-close')!
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())
  list.addEventListener('click', (e) => {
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
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug. Enter plays the last place again.
      if (touch()) return
      const first = view.current ?? view.rows.find((r) => r.open)?.id
      const target = first === undefined ? null : list.querySelector<HTMLButtonElement>(`.place[data-id="${first}"]`)
      ;(target ?? close).focus({ preventScroll: true })
    },
    isOpen: () => !el.hidden,
  }
}
