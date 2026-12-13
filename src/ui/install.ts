// The install prompt. After the second finished run (`INSTALL_AFTER_RUNS`), the start and result
// screens show a gentle "התקנה" chip in the top corner across from the mute and gear chips (the
// update chip's spot; a waiting update takes it first, screens.ts). Where the browser offers an
// install (`beforeinstallprompt`: Android's Chrome, a laptop's Chrome or Edge) the chip opens its
// own install dialog. On an iPhone or iPad there's no such dialog, so the chip copies the save code
// first (the app on the home screen keeps its own storage, apart from Safari's) and opens a short
// instructions screen: Share, "הוספה למסך הבית", then "שחזור" in the app with the code pasted.
// Either answer ends the offer on this device: the dialog's "no" (or "yes") or the instructions
// once shown; the "no" is kept under `INSTALL_KEY`, not in the save, as the mute setting is.
// Already installed, there's nothing to offer; but the installed app with no finished run on it
// (its first launch, on an iPhone where nothing carried over) offers "שחזור" in the same spot,
// which opens the settings' restore box (ui/settings.ts).
//
// `installOffer` (the rule), `isStandalone`, `isIos`, the stored "no" and `promptInstall` are pure
// or take fakes, for tests. `createIosInstall` touches the DOM and is checked in the dev server.

import { isTouchDevice, type MediaQuery } from '../device.ts'
import { INSTALL_AFTER_RUNS } from '../game/tuning.ts'
import { SAVE_PREFIX } from '../progress/save.ts'
import type { KeyValueStorage } from '../storage.ts'
import type { SettingsNote } from './settings.ts'

/**
 * What the chip offers: the browser's install dialog (`prompt`), the iPhone instructions (`ios`),
 * restoring a save code in the installed app (`restore`), or nothing.
 */
export type InstallOffer = 'prompt' | 'ios' | 'restore' | null

export interface InstallState {
  /** Finished runs in this device's save. */
  readonly runs: number
  /** The page runs as the installed app (from the home screen). */
  readonly standalone: boolean
  /** An iPhone or iPad, where installing is by hand from the share menu. */
  readonly ios: boolean
  /** The browser's install dialog is held, ready to show (`beforeinstallprompt` came). */
  readonly canPrompt: boolean
  /** The offer was answered on this device (the dialog, or the instructions shown). */
  readonly answered: boolean
}

/**
 * The when-to-prompt rule. Installed: "restore" while no run has finished on it, else nothing.
 * In the browser: nothing before the second finished run or once answered; then the browser's
 * dialog where it has one, else the iPhone instructions; any other browser gets nothing.
 */
export function installOffer(state: InstallState, afterRuns: number = INSTALL_AFTER_RUNS): InstallOffer {
  if (state.standalone) return state.runs === 0 ? 'restore' : null
  if (state.answered || state.runs < afterRuns) return null
  if (state.canPrompt) return 'prompt'
  if (state.ios) return 'ios'
  return null
}

/** The part of `navigator` read here (lets tests pass a fake). */
export interface NavigatorLike {
  readonly userAgent: string
  readonly maxTouchPoints?: number
  /** iOS Safari's own flag for a page opened from the home screen. */
  readonly standalone?: boolean
}

function defaultMedia(): MediaQuery | undefined {
  return typeof matchMedia === 'function' ? (query) => matchMedia(query) : undefined
}

function defaultNavigator(): NavigatorLike | undefined {
  return typeof navigator === 'object' ? (navigator as NavigatorLike) : undefined
}

/** Opened as the installed app: the manifest's standalone display, or iOS Safari's own flag. */
export function isStandalone(
  media: MediaQuery | undefined = defaultMedia(),
  nav: NavigatorLike | undefined = defaultNavigator(),
): boolean {
  return nav?.standalone === true || (media !== undefined && media('(display-mode: standalone)').matches)
}

/** An iPhone, iPod or iPad (an iPad asks for the desktop site, so it reads as a Mac with touch). */
export function isIos(nav: NavigatorLike | undefined = defaultNavigator()): boolean {
  if (nav === undefined) return false
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1)
}

/** Where the answer to the offer is kept, on this device only (a save code doesn't carry it). */
export const INSTALL_KEY = `${SAVE_PREFIX}install`
const ANSWERED = 'answered'

/** Whether the offer was answered on this device. Missing or throwing storage reads as no. */
export function readAnswered(storage: KeyValueStorage | undefined): boolean {
  try {
    return storage?.getItem(INSTALL_KEY) === ANSWERED
  } catch {
    return false
  }
}

/** Keep the answer, so the chip doesn't come back. Never throws (unsaved, it comes back next visit). */
export function writeAnswered(storage: KeyValueStorage | undefined): void {
  try {
    storage?.setItem(INSTALL_KEY, ANSWERED)
  } catch {
    // Nothing kept: asked again on the next visit.
  }
}

/** The part of Chrome's `BeforeInstallPromptEvent` used here (not in the DOM types). */
export interface InstallPromptEvent {
  prompt(): Promise<unknown>
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>
}

/**
 * Shows the browser's install dialog held in `event` and says how it was answered; `unavailable`
 * when the browser refused to show it (it can be shown only once). Never throws.
 */
export async function promptInstall(event: InstallPromptEvent): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  try {
    await event.prompt()
    return (await event.userChoice).outcome === 'accepted' ? 'accepted' : 'dismissed'
  } catch {
    return 'unavailable'
  }
}

/** The chip's words and spoken label for an offer. */
export function installChipView(offer: Exclude<InstallOffer, null>): { readonly label: string; readonly aria: string } {
  return offer === 'restore'
    ? { label: 'שחזור', aria: 'שחזור התקדמות מקוד שמירה' }
    : { label: 'התקנה', aria: 'התקנת המשחק במסך הבית' }
}

/** The iPhone instructions: the save code copied (or not) first, then the steps. */
export interface IosInstallView {
  readonly code: string
  /** What copying the code did; `null` while the clipboard hasn't answered yet. */
  readonly note: SettingsNote | null
}

export interface IosInstallScreen {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: IosInstallView | null): void
  /** Select the code in its box, for a long press to copy it when the clipboard refused. */
  selectCode(): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
/** iOS's share mark: a box with an arrow up out of it. */
const SHARE_MARK = `<svg class="install-mark" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11" /><path d="M8 6.5 12 3l4 3.5" /><path d="M8.5 10H6.5a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5h-2" /></g></svg>`
/** "הוספה למסך הבית": a rounded square with a plus. */
const ADD_MARK = `<svg class="install-mark" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></g></svg>`

export function createIosInstall(handlers: { onClose(): void }, touch: () => boolean = () => isTouchDevice()): IosInstallScreen {
  const el = document.createElement('div')
  el.className = 'settings install'
  el.hidden = true
  el.innerHTML = `
    <section class="settings-panel" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <h2 id="install-title" class="settings-title">התקנה במסך הבית</h2>
      <p class="settings-text install-lead">המשחק נפתח במסך מלא ועובד גם בלי אינטרנט. לאפליקציה יש זיכרון משלה, נפרד מהדפדפן, אז קודם העתקנו את קוד השמירה שלכם.</p>
      <p class="settings-note" role="status" hidden></p>
      <textarea class="settings-code" dir="ltr" readonly rows="2" aria-label="קוד השמירה" spellcheck="false"></textarea>
      <ol class="install-steps">
        <li>לוחצים על כפתור השיתוף ${SHARE_MARK}</li>
        <li>בוחרים "הוספה למסך הבית" ${ADD_MARK}</li>
        <li>פותחים את המשחק ממסך הבית, לוחצים "שחזור" למעלה ומדביקים את הקוד</li>
      </ol>
      <button type="button" class="screen-button settings-close">${BACK_ICON}<span>הבנתי</span></button>
    </section>`
  const code = el.querySelector<HTMLTextAreaElement>('.settings-code')!
  const note = el.querySelector<HTMLParagraphElement>('.settings-note')!
  const close = el.querySelector<HTMLButtonElement>('.settings-close')!
  el.addEventListener('contextmenu', (e) => {
    // The code box keeps its menu (copy); everything else is the game's.
    if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault()
  })
  close.addEventListener('click', () => handlers.onClose())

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
      if (opening) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      code.value = view.code
      note.hidden = view.note === null
      note.textContent = view.note?.text ?? ''
      note.classList.toggle('error', view.note?.tone === 'error')
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug.
      if (opening && !touch()) close.focus({ preventScroll: true })
    },
    selectCode() {
      code.focus({ preventScroll: true })
      code.select()
    },
    isOpen: () => !el.hidden,
  }
}
