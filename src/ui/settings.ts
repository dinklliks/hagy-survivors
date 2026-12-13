// Settings: sound on or off, the damage numbers on or off, and the save code (progress/savecode.ts). Reached from the start and
// result screens (the gear chip beside the mute button); "חזרה" or Esc goes back. The save code is
// shown in a box with "העתקה" (copied to the clipboard; where that's refused, the code is selected
// so a long press copies it). Under it, "שחזור" takes a pasted code and replaces the progress on
// this device with it: a code that is cut, mistyped or not this game's says so, one from a newer
// version says to update the game first, and either way nothing changes. The note at the bottom
// warns that the preview address and the final address each keep their own progress, so a code
// carries it from one to the other.
//
// The layer covers the play column over the screens (and under the rotate overlay), like the
// shop's, and takes every tap. `settingsView`, `restoreNote`, `copyNote` and `copyText` are pure
// (or take a fake clipboard) for tests; `createSettings` touches the DOM and is checked in the dev
// server. Buttons only call back; main.ts copies, restores, mutes and switches the numbers.

import { isTouchDevice } from '../device.ts'
import type { Save } from '../progress/save.ts'
import { encodeSave, type RestoreResult } from '../progress/savecode.ts'

/** A line under the save code: what copying or restoring did. */
export interface SettingsNote {
  readonly text: string
  readonly tone: 'ok' | 'error'
}

export interface SettingsView {
  /** The save code for the progress on this device now. */
  readonly code: string
  readonly muted: boolean
  /** Whether the damage numbers show (render/damage-numbers.ts). */
  readonly numbers: boolean
  readonly note: SettingsNote | null
}

/** The warning that the two addresses keep separate progress. */
export const ADDRESS_NOTE =
  'הכתובת של גרסת הניסיון והכתובת הסופית של המשחק שומרות כל אחת התקדמות משלה. כדי לעבור ביניהן, מעתיקים קוד שמירה באחת ומשחזרים אותו בשנייה.'

/** What a restore did, in words. */
export function restoreNote(result: RestoreResult): SettingsNote {
  if (result.ok) return { text: 'ההתקדמות שוחזרה', tone: 'ok' }
  switch (result.reason) {
    case 'broken':
      return { text: 'הקוד שבור או לא של המשחק הזה. שום דבר לא השתנה', tone: 'error' }
    case 'newer':
      return { text: 'הקוד מגרסה חדשה יותר. עדכנו קודם את המשחק. שום דבר לא השתנה', tone: 'error' }
    case 'unsaved':
      return { text: 'לא הצלחנו לשמור. שום דבר לא השתנה', tone: 'error' }
  }
}

/** What copying did, in words. */
export function copyNote(copied: boolean): SettingsNote {
  return copied
    ? { text: 'הקוד הועתק. שמרו אותו בצד, למשל בהודעה לעצמכם', tone: 'ok' }
    : { text: 'לא הצלחנו להעתיק. לחצו לחיצה ארוכה על הקוד והעתיקו', tone: 'error' }
}

/** The settings for a save, the mute setting and the damage-numbers switch. */
export function settingsView(
  save: Save,
  muted: boolean,
  note: SettingsNote | null = null,
  numbers: boolean = true,
): SettingsView {
  return { code: encodeSave(save), muted, numbers, note }
}

/** The part of the Clipboard API used here (lets tests pass a fake). */
export type TextClipboard = Pick<Clipboard, 'writeText'>

function defaultClipboard(): TextClipboard | undefined {
  try {
    return globalThis.navigator?.clipboard ?? undefined
  } catch {
    return undefined
  }
}

/** Copies `text`; true when the clipboard took it. Never throws. */
export async function copyText(text: string, clipboard: TextClipboard | undefined = defaultClipboard()): Promise<boolean> {
  if (clipboard === undefined) return false
  try {
    await clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export interface SettingsHandlers {
  /** "העתקה": copy the save code shown. */
  onCopy(): void
  /** "שחזור" with the text pasted in the box (maybe empty). */
  onRestore(code: string): void
  /** The sound button. */
  onMute(): void
  /** The damage numbers' button. */
  onNumbers(): void
  /** "חזרה": back to the screen it came from. */
  onClose(): void
}

export interface SettingsScreen {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: SettingsView | null): void
  /** Show the sound button as on or off. */
  setMuted(muted: boolean): void
  /** Show the damage numbers' button as on or off. */
  setNumbers(on: boolean): void
  /** Select the code in its box, for a long press to copy it when the clipboard refused. */
  selectCode(): void
  /** Empty the box a code is pasted into (after a restore went through). */
  clearRestore(): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
const COPY_ICON = `<svg class="settings-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="8" y="8" width="12" height="13" rx="2.5" /><path d="M5 16V5.5A2.5 2.5 0 0 1 7.5 3H15" stroke-linecap="round" /></g></svg>`
const RESTORE_ICON = `<svg class="settings-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5V10H9" /><path d="M4.3 14.5a8 8 0 1 0 1.9-8.3L3.5 10" /></g></svg>`

export function createSettings(handlers: SettingsHandlers, touch: () => boolean = () => isTouchDevice()): SettingsScreen {
  const el = document.createElement('div')
  el.className = 'settings'
  el.hidden = true
  el.innerHTML = `
    <section class="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <h2 id="settings-title" class="settings-title">הגדרות</h2>
      <div class="settings-row">
        <span class="settings-label">צלילים</span>
        <button type="button" class="settings-sound" aria-pressed="false">פועלים</button>
      </div>
      <div class="settings-row">
        <span class="settings-label">מספרי פגיעה</span>
        <button type="button" class="settings-sound settings-numbers" aria-pressed="true">מוצגים</button>
      </div>
      <div class="settings-block">
        <h3 class="settings-label">קוד שמירה</h3>
        <p class="settings-text">כל ההתקדמות בשורה אחת. שמרו אותה כדי להמשיך בטלפון אחר.</p>
        <textarea class="settings-code" dir="ltr" readonly rows="3" aria-label="קוד השמירה" spellcheck="false"></textarea>
        <button type="button" class="settings-button settings-copy">${COPY_ICON}<span>העתקה</span></button>
      </div>
      <div class="settings-block">
        <h3 class="settings-label">שחזור מקוד</h3>
        <p class="settings-text">מחליף את ההתקדמות במכשיר הזה בזו שבקוד.</p>
        <textarea class="settings-paste" dir="ltr" rows="2" placeholder="הדביקו כאן קוד שמירה" aria-label="קוד לשחזור" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
        <button type="button" class="settings-button settings-restore">${RESTORE_ICON}<span>שחזור</span></button>
      </div>
      <p class="settings-note" role="status" hidden></p>
      <p class="settings-address">${ADDRESS_NOTE}</p>
      <button type="button" class="screen-button settings-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const sound = el.querySelector<HTMLButtonElement>('.settings-sound:not(.settings-numbers)')!
  const numbers = el.querySelector<HTMLButtonElement>('.settings-numbers')!
  const code = el.querySelector<HTMLTextAreaElement>('.settings-code')!
  const paste = el.querySelector<HTMLTextAreaElement>('.settings-paste')!
  const note = el.querySelector<HTMLParagraphElement>('.settings-note')!
  const close = el.querySelector<HTMLButtonElement>('.settings-close')!
  el.addEventListener('contextmenu', (e) => {
    // The code boxes keep their menu (copy, paste); everything else is the game's.
    if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault()
  })
  sound.addEventListener('click', () => handlers.onMute())
  numbers.addEventListener('click', () => handlers.onNumbers())
  el.querySelector('.settings-copy')!.addEventListener('click', () => handlers.onCopy())
  el.querySelector('.settings-restore')!.addEventListener('click', () => handlers.onRestore(paste.value))
  close.addEventListener('click', () => handlers.onClose())

  const setMuted = (muted: boolean) => {
    sound.setAttribute('aria-pressed', String(!muted))
    sound.textContent = muted ? 'כבויים' : 'פועלים'
  }
  const setNumbers = (on: boolean) => {
    numbers.setAttribute('aria-pressed', String(on))
    numbers.textContent = on ? 'מוצגים' : 'כבויים'
  }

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
      const opening = el.hidden
      if (opening) {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
        paste.value = ''
      }
      code.value = view.code
      setMuted(view.muted)
      setNumbers(view.numbers)
      note.hidden = view.note === null
      note.textContent = view.note?.text ?? ''
      note.classList.toggle('error', view.note?.tone === 'error')
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug.
      if (opening && !touch()) close.focus({ preventScroll: true })
    },
    setMuted,
    setNumbers,
    selectCode() {
      code.focus({ preventScroll: true })
      code.select()
    },
    clearRestore() {
      paste.value = ''
    },
    isOpen: () => !el.hidden,
  }
}
