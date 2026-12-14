// The starting-weapon picker: what Hagy holds when the next run starts. The places screen (the
// step before every run) shows the weapon picked ("יוצאים עם: כרטיס צהוב") on a button that opens
// this list. One row per weapon a run can start with (achievements.ts `startWeaponIds`: the card
// and each one an achievement opens) in order: its drawing, name and line. An open one is a button
// that picks it (the picked one has a gold rim and "נבחר"); a locked one is greyed, with a lock,
// the achievement that opens it and what that takes ("לנצח בלי לחטוף אף מכה"), with how far along a
// total is ("1240 / 3000"). Picking closes the list; "חזרה" or Esc goes back to the places.
//
// The layer covers the play column over the places screen (and under the rotate overlay) and
// takes every tap. `startWeaponsView` and `needsLine` are pure for tests; `createStartWeapons`
// touches the DOM and is checked in the dev server. Buttons only call back; main.ts saves the pick
// (progress/achievements.ts `pickStartWeapon`).

import { CONTENT, type AchievementText, type CardText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { WeaponId } from '../game/types.ts'
import {
  ACHIEVEMENTS,
  achievementFor,
  ruleCount,
  startWeaponFor,
  startWeaponIds,
  startWeaponOpen,
  totalProgress,
  type Achievement,
  type AchievementId,
  type AchievementSave,
} from '../progress/achievements.ts'
import type { Save } from '../progress/save.ts'
import { cardIconSvg } from './level-up.ts'

/** One weapon's row. */
export interface StartWeaponRow {
  readonly id: WeaponId
  readonly name: string
  readonly text: string
  /** Whether a run can start with it. */
  readonly open: boolean
  /** Whether it is the one the next run starts with. */
  readonly chosen: boolean
  /** For a locked weapon, the name of the achievement that opens it; `null` when open. */
  readonly achievement: string | null
  /** For a locked weapon, what that achievement takes; `null` when open. */
  readonly needs: string | null
  /** For a locked weapon opened by a total, how far along it is ("1240 / 3000"); otherwise `null`. */
  readonly progress: string | null
}

export interface StartWeaponsView {
  readonly rows: readonly StartWeaponRow[]
  /** The weapon the next run starts with. */
  readonly chosen: WeaponId
}

/** What an achievement takes, in its words with the rule's number in place of `{n}`. */
export function needsLine(achievement: Achievement, words: Readonly<Record<AchievementId, AchievementText>> = CONTENT.achievements): string {
  const n = ruleCount(achievement.rule)
  const text = words[achievement.id].needs
  return n === null ? text : text.replaceAll('{n}', String(n))
}

/** The picker for a save: a row per weapon, open ones pickable, locked ones with what opens them. */
export function startWeaponsView(
  save: AchievementSave & Pick<Save, 'startWeapon'>,
  cards: Readonly<Record<WeaponId, CardText>> = CONTENT.cards.weapons,
  words: Readonly<Record<AchievementId, AchievementText>> = CONTENT.achievements,
  list: readonly Achievement[] = ACHIEVEMENTS,
): StartWeaponsView {
  const chosen = startWeaponFor(save, list)
  const rows = startWeaponIds(list).map((id): StartWeaponRow => {
    const open = startWeaponOpen(save, id, list)
    const achievement = open ? null : achievementFor(id, list)
    const progress = achievement === null ? null : totalProgress(achievement.rule, save.stats)
    return {
      id,
      name: cards[id].name,
      text: cards[id].text,
      open,
      chosen: id === chosen,
      achievement: achievement === null ? null : words[achievement.id].name,
      needs: achievement === null ? null : needsLine(achievement, words),
      progress: progress === null ? null : `${progress.have} / ${progress.need}`,
    }
  })
  return { rows, chosen }
}

export interface StartWeaponsHandlers {
  /** An open weapon was picked: save it as the starting weapon. */
  onPick(id: WeaponId): void
  /** "חזרה": back to the places. */
  onClose(): void
}

export interface StartWeapons {
  /** Add it over the places screen and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: StartWeaponsView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const LOCK_ICON = `<svg class="sw-lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" /></svg>`

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/** The weapon's drawing, as on its level-up card. */
export function weaponIconHtml(id: WeaponId, className: string): string {
  return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true">${cardIconSvg(id)}</svg>`
}

function rowHtml(row: StartWeaponRow): string {
  const badge = row.chosen ? `<span class="sw-chosen">נבחר</span>` : ''
  const progress = row.progress === null ? '' : ` <span class="sw-progress" dir="ltr">${escapeHtml(row.progress)}</span>`
  const lock =
    row.open || row.achievement === null
      ? ''
      : `<span class="sw-lock">${LOCK_ICON}<span>${escapeHtml(row.achievement)}</span></span><span class="sw-needs">${escapeHtml(row.needs ?? '')}${progress}</span>`
  const label = row.open
    ? `${row.name}${row.chosen ? ', נבחר' : ''}. ${row.text}`
    : `${row.name}, נעול. ${row.achievement ?? ''}: ${row.needs ?? ''}${row.progress === null ? '' : ` (${row.progress})`}`
  return `
    <li>
      <button type="button" class="sw-row${row.open ? '' : ' locked'}${row.chosen ? ' chosen' : ''}" data-id="${row.id}"${row.open ? '' : ' disabled'} aria-label="${escapeHtml(label)}">
        <span class="sw-icon">${weaponIconHtml(row.id, 'sw-icon-art')}</span>
        <span class="sw-body">
          <span class="sw-name-row"><span class="sw-name">${escapeHtml(row.name)}</span>${badge}</span>
          ${row.open ? `<span class="sw-text">${escapeHtml(row.text)}</span>` : lock}
        </span>
      </button>
    </li>`
}

export function createStartWeapons(handlers: StartWeaponsHandlers, touch: () => boolean = () => isTouchDevice()): StartWeapons {
  const el = document.createElement('div')
  el.className = 'start-weapons'
  el.hidden = true
  el.innerHTML = `
    <section class="sw-panel" role="dialog" aria-modal="true" aria-labelledby="sw-title">
      <h2 id="sw-title" class="sw-title">יוצאים עם</h2>
      <ul class="sw-rows"></ul>
      <button type="button" class="screen-button sw-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const list = el.querySelector<HTMLUListElement>('.sw-rows')!
  const close = el.querySelector<HTMLButtonElement>('.sw-close')!
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())
  list.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.sw-row')
    const id = startWeaponIds().find((w) => w === button?.dataset.id)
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
      list.innerHTML = view.rows.map(rowHtml).join('')
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug. Enter keeps the weapon picked.
      if (touch()) return
      const target = list.querySelector<HTMLButtonElement>(`.sw-row[data-id="${view.chosen}"]`)
      ;(target ?? close).focus({ preventScroll: true })
    },
    isOpen: () => !el.hidden,
  }
}
