// The daily game's panel, "המשחק של היום": opened from its button at the top of the places screen
// once the street is won. It shows the day's place (its drawing and name), the day's twist (its
// name and what it does), whether a play now is the day's first try (and the bonus it pays) or
// practice, the streak, and the open starting weapons as a row of icons to pick from (the saved
// starting weapon picked first; a pick here is for this game only and isn't saved). "משחקים"
// starts the daily run with the weapon picked; "חזרה" or Esc goes back to the places.
//
// The layer covers the play column over the places screen (and under the rotate overlay) and takes
// every tap. `dailyView` and `streakLine` are pure for tests; `createDaily` touches the DOM and is
// checked in the dev server. Buttons only call back; main.ts starts the run (`startDaily`).

import { CONTENT, type Content } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import { dailyOf } from '../game/daily.ts'
import { DAILY_FIRST_BONUS } from '../game/tuning.ts'
import type { DailyTwistId, PlaceId, WeaponId } from '../game/types.ts'
import { START_WEAPON_IDS } from '../game/weapons.ts'
import { openStartWeapons, startWeaponFor } from '../progress/achievements.ts'
import { dailyStreak, type Save } from '../progress/save.ts'
import { dailyOpen } from '../progress/unlocks.ts'
import { placeArtHtml } from './places.ts'
import { weaponIconHtml } from './start-weapon.ts'

/** One starting weapon on the panel's row. */
export interface DailyWeapon {
  readonly id: WeaponId
  readonly name: string
}

export interface DailyView {
  /** The day's key (`dayKey`) the panel was opened on. */
  readonly key: string
  /** Whether the daily game is open (the street won). */
  readonly open: boolean
  readonly place: PlaceId
  readonly placeName: string
  readonly twist: DailyTwistId
  readonly twistName: string
  readonly twistText: string
  /** Whether a play now is the day's first try (false: practice). */
  readonly first: boolean
  /** The first try's line with its bonus ("+50", isolated left to right), or the practice line. */
  readonly tryLine: string
  /** The streak still alive today (0 when broken or never started). */
  readonly streak: number
  readonly streakLine: string
  /** The open starting weapons, in the weapons' order. */
  readonly weapons: readonly DailyWeapon[]
  /** The weapon picked first: the saved starting weapon (always open). */
  readonly chosen: WeaponId
}

/** The streak's words: none, one day, or `{n}` days. */
export function streakLine(streak: number, words: Content['daily'] = CONTENT.daily): string {
  if (streak <= 0) return words.streakNone
  if (streak === 1) return words.streakOne
  return words.streak.replaceAll('{n}', String(streak))
}

/** The panel for a save on the day `key`. */
export function dailyView(
  save: Pick<Save, 'placesWon' | 'achievements' | 'stats' | 'startWeapon' | 'daily'>,
  key: string,
  words: Pick<Content, 'places' | 'cards' | 'daily'> = CONTENT,
): DailyView {
  const { place, twist } = dailyOf(key)
  const first = save.daily.tried !== key
  const streak = dailyStreak(save.daily, key)
  return {
    key,
    open: dailyOpen(save),
    place,
    placeName: words.places[place].name,
    twist,
    twistName: words.daily.twists[twist].name,
    twistText: words.daily.twists[twist].text,
    first,
    tryLine: first ? words.daily.first.replaceAll('{n}', `\u2066+${DAILY_FIRST_BONUS}\u2069`) : words.daily.practice,
    streak,
    streakLine: streakLine(streak, words.daily),
    weapons: openStartWeapons(save).map((id) => ({ id, name: words.cards.weapons[id].name })),
    chosen: startWeaponFor(save),
  }
}

export interface DailyHandlers {
  /** "משחקים": start the daily run with `weapon`. */
  onPlay(weapon: WeaponId): void
  /** "חזרה": back to the places. */
  onClose(): void
}

export interface DailyPanel {
  /** Add it over the places screen and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: DailyView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const PLAY_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>`
const FLAME_ICON = `<svg class="daily-streak-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.6 3.2 4.8 5.6 4.8 10.4a4.8 4.8 0 0 1-9.6 0c0-2 .9-3.4 2-4.5.2 1.6.9 2.6 1.9 3 .2-3.6.4-6.2.9-8.9z" fill="currentColor" /></svg>`

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

function weaponHtml(weapon: DailyWeapon, chosen: boolean): string {
  return `<button type="button" class="daily-weapon${chosen ? ' chosen' : ''}" data-id="${weapon.id}" aria-pressed="${chosen}" aria-label="${escapeHtml(weapon.name)}">${weaponIconHtml(weapon.id, 'daily-weapon-art')}</button>`
}

export function createDaily(handlers: DailyHandlers, touch: () => boolean = () => isTouchDevice()): DailyPanel {
  const words = CONTENT.daily
  const el = document.createElement('div')
  el.className = 'daily'
  el.hidden = true
  el.innerHTML = `
    <section class="daily-panel" role="dialog" aria-modal="true" aria-labelledby="daily-title">
      <h2 id="daily-title" class="daily-title">${escapeHtml(words.title)}</h2>
      <p class="daily-same">${escapeHtml(words.same)}</p>
      <div class="daily-place">
        <svg class="daily-place-art" viewBox="0 0 64 48" aria-hidden="true"></svg>
        <span class="daily-place-name"></span>
      </div>
      <div class="daily-twist">
        <span class="daily-twist-label">${escapeHtml(words.twist)}</span>
        <span class="daily-twist-name"></span>
        <span class="daily-twist-text"></span>
      </div>
      <p class="daily-try"></p>
      <p class="daily-streak">${FLAME_ICON}<span class="daily-streak-text"></span></p>
      <div class="daily-weapons-box">
        <span class="daily-weapons-label">${escapeHtml(words.weapon)}: <span class="daily-weapon-name"></span></span>
        <div class="daily-weapons" role="group"></div>
      </div>
      <button type="button" class="screen-button daily-play">${PLAY_ICON}<span>${escapeHtml(words.play)}</span></button>
      <button type="button" class="daily-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const art = el.querySelector<SVGSVGElement>('.daily-place-art')!
  const placeName = el.querySelector<HTMLSpanElement>('.daily-place-name')!
  const twistName = el.querySelector<HTMLSpanElement>('.daily-twist-name')!
  const twistText = el.querySelector<HTMLSpanElement>('.daily-twist-text')!
  const tryLine = el.querySelector<HTMLParagraphElement>('.daily-try')!
  const streak = el.querySelector<HTMLSpanElement>('.daily-streak-text')!
  const weaponName = el.querySelector<HTMLSpanElement>('.daily-weapon-name')!
  const row = el.querySelector<HTMLDivElement>('.daily-weapons')!
  const play = el.querySelector<HTMLButtonElement>('.daily-play')!
  const close = el.querySelector<HTMLButtonElement>('.daily-close')!

  /** The view on show, and the weapon picked on it. */
  let view: DailyView | null = null
  let chosen: WeaponId = 'card'
  /** Where focus was when the layer opened, to give it back on close. */
  let returnFocus: HTMLElement | null = null

  function choose(id: WeaponId): void {
    chosen = id
    for (const button of row.querySelectorAll<HTMLButtonElement>('.daily-weapon')) {
      const on = button.dataset.id === id
      button.classList.toggle('chosen', on)
      button.setAttribute('aria-pressed', String(on))
    }
    weaponName.textContent = view?.weapons.find((w) => w.id === id)?.name ?? ''
  }

  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())
  play.addEventListener('click', () => handlers.onPlay(chosen))
  row.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.daily-weapon')
    const id = START_WEAPON_IDS.find((w) => w === button?.dataset.id)
    if (id !== undefined) choose(id)
  })

  return {
    el,
    show(next) {
      if (next === null) {
        if (el.hidden) return
        el.hidden = true
        view = null
        returnFocus?.focus({ preventScroll: true })
        returnFocus = null
        return
      }
      if (el.hidden) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      view = next
      art.innerHTML = placeArtHtml(next.place)
      placeName.textContent = next.placeName
      twistName.textContent = next.twistName
      twistText.textContent = next.twistText
      tryLine.textContent = next.tryLine
      tryLine.classList.toggle('practice', !next.first)
      streak.textContent = next.streakLine
      row.innerHTML = next.weapons.map((w) => weaponHtml(w, w.id === next.chosen)).join('')
      choose(next.chosen)
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug. Enter plays.
      if (!touch()) play.focus({ preventScroll: true })
    },
    isOpen: () => !el.hidden,
  }
}
