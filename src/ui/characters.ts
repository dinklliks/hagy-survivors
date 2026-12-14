// The character picker: who the next run is played as. The places screen shows the character
// picked (his face and name) on a button beside the starting weapon's, which opens this list. One
// row per character (`CHARACTER_IDS`) in order: his drawn face (or his photo once loaded), his name,
// what he changes ("מהירות +20% · חיים -25%") and his own weapon. An open one is a button that picks
// him (the picked one has a gold rim and "נבחר"); a locked one is greyed, with a lock and what
// opens him (his achievement: "נפתח אחרי ניצחון באולם" for a place won, else its words). Picking closes the list; "חזרה" or Esc goes back to
// the places.
//
// Under the rows, the hat picker: one small swatch per hat (`HAT_IDS`, drawn from the props' kit)
// after "no hat", and a line under them naming the hat worn. An earned hat's swatch puts it on
// (whoever is played wears it; the list stays open); a locked one is greyed with a lock, and a tap
// on it shows what earns it in that line ("כתר: להשתיק 20000 צועקים בסך הכל"). Looks only.
//
// The layer covers the play column over the places screen (and under the rotate overlay) and
// takes every tap. `charactersView`, `hatsView`, `hatLine`, `traitsLine`, `unlockLine` and
// `lockLine` are pure for tests; `createCharacters`, `paintFace` and `paintHatSwatch` touch the DOM
// and are checked in the dev server. Buttons only call back; main.ts saves the pick
// (progress/characters.ts `pickCharacter`, which may also change the starting weapon, and `pickHat`).

import { CONTENT, type AchievementText, type CardText, type CharactersContent, type PlaceText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import { CHARACTER_IDS, CHARACTERS, HAT_IDS, type Character, type CharacterId } from '../game/characters.ts'
import type { HatId, PlaceId, WeaponId } from '../game/types.ts'
import { paintHat } from '../render/boss-props.ts'
import { drawHagyFace } from '../render/hagy-face.ts'
import { achievementForCharacter, achievementForHat, type Achievement, type AchievementId } from '../progress/achievements.ts'
import { characterFor, characterOpen, hatFor, hatOpen, type CharacterSave } from '../progress/characters.ts'
import type { Save } from '../progress/save.ts'
import { needsLine } from './start-weapon.ts'

/** One character's row. */
export interface CharacterRow {
  readonly id: CharacterId
  readonly name: string
  /** What he changes and his own weapon ("מהירות +20% · חיים -25% · הנשק שלו: משרוקית"). */
  readonly text: string
  /** Whether a run can be played as him. */
  readonly open: boolean
  /** Whether he is the one the next run is played as. */
  readonly chosen: boolean
  /** For a locked character, what opens him ("נפתח אחרי ניצחון באולם"); `null` when open (or nothing opens him). */
  readonly lock: string | null
}

export interface CharactersView {
  readonly rows: readonly CharacterRow[]
  /** The character the next run is played as. */
  readonly chosen: CharacterId
  /** The hat picker under the rows. */
  readonly hats: HatsView
}

/** One swatch of the hat picker: a hat, or none (`id` `null`, always open). */
export interface HatSwatch {
  readonly id: HatId | null
  /** The hat's name, or "בלי כובע". */
  readonly name: string
  /** Whether it can be put on. */
  readonly open: boolean
  /** Whether it is the one worn. */
  readonly worn: boolean
  /** For a locked hat, what earns it (its achievement's words); `null` when open. */
  readonly lock: string | null
}

export interface HatsView {
  /** "No hat" first, then every hat in `HAT_IDS` order. */
  readonly swatches: readonly HatSwatch[]
  /** The hat worn, or `null`. */
  readonly worn: HatId | null
}

/** The "no hat" swatch's name. */
export const NO_HAT = 'בלי כובע'

/** Kept left-to-right inside the Hebrew line, so "+20%" doesn't show as "20%+". */
const LTR = (text: string): string => `⁦${text}⁩`

/** A scale as a signed percent ("+20%", "-25%"). */
function percent(scale: number): string {
  const p = Math.round((scale - 1) * 100)
  return LTR(`${p > 0 ? '+' : '-'}${Math.abs(p)}%`)
}

/**
 * What a character changes, from his numbers (so it follows `tuning.ts`), then his own weapon:
 * "מהירות +20% · חיים -25% · הנשק שלו: משרוקית". Hagy (nothing changed) is "המקורי".
 */
export function traitsLine(character: Character, cards: Readonly<Record<WeaponId, CardText>> = CONTENT.cards.weapons): string {
  const parts: string[] = []
  if (character.speed !== 1) parts.push(`מהירות ${percent(character.speed)}`)
  if (character.maxHealth !== 1) parts.push(`חיים ${percent(character.maxHealth)}`)
  if (character.pickup !== 1) parts.push(`טווח איסוף ${percent(character.pickup)}`)
  // Not isolated: plain, "ב-50%" reads right in RTL (isolated, the hyphen sticks to the number as a minus).
  if (character.startRage > 0) parts.push(`הזעם מתחיל ב-${Math.round(character.startRage * 100)}%`)
  if (parts.length === 0) parts.push('המקורי')
  parts.push(`הנשק שלו: ${cards[character.weapon].name}`)
  return parts.join(' · ')
}

/** What opens a character: winning a place, in that place's words (as the places screen's lock line). */
export function unlockLine(place: PlaceId, words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places): string {
  return `נפתח אחרי ניצחון ${words[place].in}`
}

/**
 * A locked character's lock line from the achievement that opens him: a place won at the base
 * level as `unlockLine`, any other rule in the achievement's own words (`needsLine`).
 */
export function lockLine(
  achievement: Achievement,
  places: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
  words: Readonly<Record<AchievementId, AchievementText>> = CONTENT.achievements,
): string {
  const rule = achievement.rule
  if (rule.kind === 'place-won' && rule.place !== null && rule.level <= 0) return unlockLine(rule.place, places)
  return needsLine(achievement, words)
}

/** The hat picker for a save: "no hat", then each hat, earned ones wearable, locked ones with what earns them. */
export function hatsView(
  save: CharacterSave & Pick<Save, 'hat'>,
  names: Readonly<Record<HatId, string>> = CONTENT.hats,
  words: Readonly<Record<AchievementId, AchievementText>> = CONTENT.achievements,
): HatsView {
  const worn = hatFor(save)
  const swatches: HatSwatch[] = [{ id: null, name: NO_HAT, open: true, worn: worn === null, lock: null }]
  for (const id of HAT_IDS) {
    const open = hatOpen(save, id)
    const achievement = open ? null : achievementForHat(id)
    swatches.push({
      id,
      name: names[id],
      open,
      worn: id === worn,
      lock: open ? null : achievement === null ? null : needsLine(achievement, words),
    })
  }
  return { swatches, worn }
}

/**
 * The line under the hat swatches: the hat worn ("על הראש: כתר", or "בלי כובע"), or for a locked
 * swatch tapped, its name and what earns it ("כתר: להשתיק 20000 צועקים בסך הכל").
 */
export function hatLine(view: HatsView, shown: HatSwatch | null = null): string {
  if (shown !== null && !shown.open) return shown.lock === null ? shown.name : `${shown.name}: ${shown.lock}`
  const worn = view.swatches.find((s) => s.worn)
  return worn === undefined || worn.id === null ? NO_HAT : `על הראש: ${worn.name}`
}

/** The picker for a save: a row per character, open ones pickable, locked ones with what opens them; the hats under them. */
export function charactersView(
  save: CharacterSave & Pick<Save, 'character' | 'hat'>,
  names: CharactersContent = CONTENT.characters,
  places: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
  cards: Readonly<Record<WeaponId, CardText>> = CONTENT.cards.weapons,
): CharactersView {
  const chosen = characterFor(save)
  const rows = CHARACTER_IDS.map((id): CharacterRow => {
    const open = characterOpen(save, id)
    const achievement = open ? null : achievementForCharacter(id)
    return {
      id,
      name: names[id].name,
      text: traitsLine(CHARACTERS[id], cards),
      open,
      chosen: id === chosen,
      lock: achievement === null ? null : lockLine(achievement, places),
    }
  })
  return { rows, chosen, hats: hatsView(save) }
}

/** A loaded face photo for a character, or `null` for his drawn face. */
export type FacePhoto = (id: CharacterId) => HTMLImageElement | null

/**
 * Paints `id`'s face (his photo when `photo` is given, else his drawn face, calm) to fill a square
 * canvas of `size` CSS px, sharp at the screen's pixel ratio.
 */
export function paintFace(canvas: HTMLCanvasElement, id: CharacterId, size: number, photo: HTMLImageElement | null): void {
  const dpr = Math.min(3, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1)
  const px = Math.round(size * dpr)
  if (canvas.width !== px) canvas.width = px
  if (canvas.height !== px) canvas.height = px
  const ctx = canvas.getContext('2d')
  if (ctx === null) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, px, px)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // A little inside the box, so the ears' and the oval's outline aren't cut at the edge.
  drawHagyFace(ctx, { x: size / 2, y: size / 2 }, size * 0.47, { photo, effects: [], time: 0, calm: true, face: id })
}

/** Paints hat `id`'s swatch (the hat alone, fitted) to fill a square canvas of `size` CSS px. */
export function paintHatSwatch(canvas: HTMLCanvasElement, id: HatId, size: number): void {
  const dpr = Math.min(3, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1)
  const px = Math.round(size * dpr)
  if (canvas.width !== px) canvas.width = px
  if (canvas.height !== px) canvas.height = px
  const ctx = canvas.getContext('2d')
  if (ctx === null) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, px, px)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  paintHat(ctx, id, size / 2, size / 2, size * 0.9)
}

export interface CharactersHandlers {
  /** An open character was picked: save him as the one played. */
  onPick(id: CharacterId): void
  /** An earned hat (or none) was picked: save it as the one worn. */
  onHat(id: HatId | null): void
  /** "חזרה": back to the places. */
  onClose(): void
}

export interface Characters {
  /** Add it over the places screen and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: CharactersView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const LOCK_ICON = `<svg class="sw-lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" /></svg>`
/** The row's face, in CSS px (style.css `.ch-face`). */
const ROW_FACE = 44
/** A hat swatch's drawing, in CSS px (style.css `.ch-hat-art`). */
const HAT_ART = 34
const NO_HAT_ICON = `<svg class="ch-hat-none" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.6" /><path d="M6.5 17.5l11-11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" /></svg>`

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/** For a screen reader: the line without its direction marks. */
const plain = (text: string): string => text.replace(/[⁦⁩]/g, '')

function rowHtml(row: CharacterRow): string {
  const badge = row.chosen ? `<span class="sw-chosen">נבחר</span>` : ''
  const lock = row.lock === null ? '' : `<span class="sw-lock">${LOCK_ICON}<span>${escapeHtml(row.lock)}</span></span>`
  const label = row.open
    ? `${row.name}${row.chosen ? ', נבחר' : ''}. ${plain(row.text)}`
    : `${row.name}, נעול. ${row.lock ?? ''}. ${plain(row.text)}`
  return `
    <li>
      <button type="button" class="sw-row ch-row${row.open ? '' : ' locked'}${row.chosen ? ' chosen' : ''}" data-id="${row.id}"${row.open ? '' : ' disabled'} aria-label="${escapeHtml(label)}">
        <span class="sw-icon"><canvas class="ch-face" data-id="${row.id}" aria-hidden="true"></canvas></span>
        <span class="sw-body">
          <span class="sw-name-row"><span class="sw-name">${escapeHtml(row.name)}</span>${badge}</span>
          <span class="sw-text">${escapeHtml(row.text)}</span>
          ${lock}
        </span>
      </button>
    </li>`
}

function hatHtml(swatch: HatSwatch): string {
  const key = swatch.id ?? 'none'
  const art = swatch.id === null ? NO_HAT_ICON : `<canvas class="ch-hat-art" data-hat="${key}" aria-hidden="true"></canvas>`
  const lock = swatch.open ? '' : LOCK_ICON.replace('sw-lock-icon', 'ch-hat-lock')
  const label = swatch.open ? swatch.name : `${swatch.name}, נעול. ${swatch.lock ?? ''}`
  return `<button type="button" class="ch-hat${swatch.open ? '' : ' locked'}${swatch.worn ? ' worn' : ''}" data-hat="${key}" aria-pressed="${swatch.worn}"${swatch.open ? '' : ' aria-disabled="true"'} aria-label="${escapeHtml(label)}">${art}${lock}</button>`
}

export function createCharacters(
  handlers: CharactersHandlers,
  photo: FacePhoto = () => null,
  touch: () => boolean = () => isTouchDevice(),
): Characters {
  const el = document.createElement('div')
  el.className = 'start-weapons characters'
  el.hidden = true
  el.innerHTML = `
    <section class="sw-panel" role="dialog" aria-modal="true" aria-labelledby="ch-title">
      <h2 id="ch-title" class="sw-title">משחקים בתור</h2>
      <ul class="sw-rows"></ul>
      <div class="ch-hats" role="group" aria-label="כובע">
        <div class="ch-hat-row"></div>
        <p class="ch-hat-line" aria-live="polite"></p>
      </div>
      <button type="button" class="screen-button sw-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const list = el.querySelector<HTMLUListElement>('.sw-rows')!
  const close = el.querySelector<HTMLButtonElement>('.sw-close')!
  const hatRow = el.querySelector<HTMLDivElement>('.ch-hat-row')!
  const hatText = el.querySelector<HTMLParagraphElement>('.ch-hat-line')!
  /** The hats shown, for the line under them. */
  let hats: HatsView | null = null
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())
  list.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.ch-row')
    const id = CHARACTER_IDS.find((c) => c === button?.dataset.id)
    if (button === null || button === undefined || button.disabled || id === undefined) return
    handlers.onPick(id)
  })
  hatRow.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.ch-hat')
    const swatch = hats?.swatches.find((s) => (s.id ?? 'none') === button?.dataset.hat)
    if (hats === null || swatch === undefined) return
    if (swatch.open) handlers.onHat(swatch.id)
    else hatText.textContent = hatLine(hats, swatch)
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
      // A hat put on redraws the list under the key that picked it: focus goes back to the hats.
      const onHats = !el.hidden && hatRow.contains(document.activeElement)
      list.innerHTML = view.rows.map(rowHtml).join('')
      for (const face of list.querySelectorAll<HTMLCanvasElement>('canvas.ch-face')) {
        const id = CHARACTER_IDS.find((c) => c === face.dataset.id)
        if (id !== undefined) paintFace(face, id, ROW_FACE, photo(id))
      }
      hats = view.hats
      hatRow.innerHTML = view.hats.swatches.map(hatHtml).join('')
      for (const art of hatRow.querySelectorAll<HTMLCanvasElement>('canvas.ch-hat-art')) {
        const id = HAT_IDS.find((h) => h === art.dataset.hat)
        if (id !== undefined) paintHatSwatch(art, id, HAT_ART)
      }
      hatText.textContent = hatLine(view.hats)
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug. Enter keeps the character picked.
      if (touch()) return
      const target = onHats
        ? hatRow.querySelector<HTMLButtonElement>(`.ch-hat[data-hat="${view.hats.worn ?? 'none'}"]`)
        : list.querySelector<HTMLButtonElement>(`.ch-row[data-id="${view.chosen}"]`)
      ;(target ?? close).focus({ preventScroll: true })
    },
    isOpen: () => !el.hidden,
  }
}
