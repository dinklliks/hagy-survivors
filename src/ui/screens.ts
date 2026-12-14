// The screens over the street: start, pause, the 3-2-1 countdown before a paused run goes on, and
// the result when a run is over. One layer holds them all and shows the one the loop's status (and
// the run's result) calls for (`screenFor`, pure for tests). Buttons only call back; main.ts wires
// them to the loop. `screenFor` also says when the level-up cards, a chest's reel or the seller's
// stall show, but they are their own layers (ui/level-up.ts, ui/chest-reel.ts, ui/seller.ts, under
// the HUD); here those screens show nothing. The result has two forms:
// a loss (a red card, the place's "הרחוב ניצח") and a win over the place's final boss (a golden card in a burst
// of rays, confetti, "חאגאי ניצח!" or the played character's name), with the same time / level /
// silenced tiles and "עוד פעם" (`resultView`, in the words of the place the run was in; the
// character from `setCharacter`). Extra time always ends in a loss; its
// time is its score: a new record for the place takes the golden form ("שיא חדש!"), otherwise the
// line under the title gives the place's best (`setRecord`, from the settled run).
// A daily run (game/daily.ts) swaps the tagline for its day and time: when the final boss fell on a
// win, how long he held on a loss (`dailyResultView`); a line under it gives the first try's bonus
// and the streak (`setStreak`, from the settled save), or "אימון" for a later try that day.
// A run at a place's level above 0 (game/levels.ts) says so in a gold line under the tagline,
// with the level's extra pay ("רמה 3 ברחוב · +60% מטבעות", `placeLevelLine`).
// Under the tiles, once main has settled the run (progress/economy.ts, `setPay`), a gold line shows
// the coins it paid and how many are in the bank now (`payView`).
// The start and result screens also have a smaller "חנות" button showing the coins in the bank
// (`setBank`); it opens the shop (ui/shop.ts, its own layer over this one). Beside it on the start
// screen, "אלבום" opens the album (ui/album.ts, its own layer too). On the result screen
// it waits out the same tap delay as "עוד פעם". Beside the mute button on those two screens, a gear
// chip opens the settings (ui/settings.ts: sound, the save code).
// Beside the result's "חנות", a "שתפו" button (laptops: "העתיקו את התוצאה", share.ts `shareLabel`)
// shares the run (main.ts: the score card through the share sheet, or the text line copied); it
// waits out the same tap delay, and a note under it says "הועתק" or that it failed (`setShareNote`).
// When a new version of the game waits (pwa/register.ts, `setUpdateReady`), the start and result
// screens show an "עדכון" chip at the top, across from the mute and gear chips; never the pause,
// the countdown or the cards (`offersUpdate`). Tapped (on the result screen, after the same delay),
// it says "מעדכן…" and main loads the new version.
// In the same spot, when no update waits, the install chip (ui/install.ts, `setInstallOffer`):
// "התקנה" after the second finished run in a browser that can install, or "שחזור" in the installed
// app before its first run. Tapped (on the result screen, after the same delay), main acts on it.
//
// The layer covers the play column only (style.css reads main's column variables) and itself lets
// taps through: only the start, pause and result panels take them, and with them their mute
// button (so sound can be turned off before it ever plays), in the very spot of the HUD's. The
// countdown takes none, so a thumb can land on the touch pad under it and be ready when the run
// goes on.

import { CONTENT, type CharactersContent, type LevelWords, type PlaceText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { CharacterId } from '../game/characters.ts'
import { DAILY_FIRST_BONUS, RESULT_TAP_DELAY } from '../game/tuning.ts'
import type { SellerState } from '../game/seller.ts'
import type { Choice, OpenChest, PlaceId, RunResult } from '../game/types.ts'
import type { LoopStatus } from '../loop.ts'
import { ACHIEVEMENTS, type AchievementId } from '../progress/achievements.ts'
import type { ExtraRecord } from '../progress/records.ts'
import { betweenRuns, offersUpdate } from '../pwa/register.ts'
import { dayLabel, shareLabel } from '../share.ts'
import { streakLine } from './daily.ts'
import { formatClock } from './hud.ts'
import { installChipView, type InstallOffer } from './install.ts'
import { createMuteButton } from './mute-button.ts'
import { levelPayLine } from './places.ts'

export type Screen =
  | { kind: 'start' }
  | { kind: 'pause' }
  | { kind: 'countdown'; count: number }
  | { kind: 'result'; result: RunResult }
  /** The level-up cards for the open choice (drawn by ui/level-up.ts, not by this layer). */
  | { kind: 'levelUp'; choice: Choice }
  /** The open chest's reel (drawn by ui/chest-reel.ts, not by this layer). */
  | { kind: 'chest'; chest: OpenChest }
  /** The wandering seller's open stall (drawn by ui/seller.ts, not by this layer). */
  | { kind: 'seller'; seller: SellerState }
  | { kind: 'none' }

/**
 * The screen to show for the loop's status, the run's result, its open choice, its open chest and
 * the seller (game/seller.ts): stopped → the result if the run is over, otherwise start (before
 * the first run); paused → pause (also when the pause came from the cards, the reel or the stall;
 * resuming brings them back); the countdown → its number; choosing → the open chest's reel, or else
 * the seller's stall while it is open, or else the level-up cards for the open choice (the run
 * never has two: the cards wait for the chest and the stall); running → nothing.
 */
export function screenFor(
  status: LoopStatus,
  result: RunResult | null = null,
  choice: Choice | null = null,
  chest: OpenChest | null = null,
  seller: SellerState | null = null,
): Screen {
  switch (status.kind) {
    case 'stopped':
      return result !== null ? { kind: 'result', result } : { kind: 'start' }
    case 'paused':
      return { kind: 'pause' }
    case 'countdown':
      return { kind: 'countdown', count: status.count }
    case 'choosing':
      if (chest !== null) return { kind: 'chest', chest }
      if (seller !== null && seller.phase === 'open') return { kind: 'seller', seller }
      return choice !== null ? { kind: 'levelUp', choice } : { kind: 'none' }
    case 'running':
      return { kind: 'none' }
  }
}

/** The result screen's words and form for a run's result. */
export interface ResultView {
  readonly won: boolean
  /** An extra-time run that set the place's record (shown in the golden form, like a win). */
  readonly record: boolean
  readonly title: string
  readonly tagline: string
}

/** What a run paid and the coins saved after it, for the result screen's coins line. */
export interface ResultPay {
  /** Coins the run paid (found coins included). */
  readonly coins: number
  /** Coins in the save once the run's are added. */
  readonly bank: number
}

/**
 * The result screen's line for each achievement the run just earned, in order: its name and what
 * it opened: a starting weapon ("הישג חדש: בלי שריטה · אפשר לצאת עם VAR"), a character ("· דמות
 * חדשה: הקוון"), a hat ("· כובע חדש: כתר") or coins ("· +100 מטבעות", the number kept left to right).
 * Unknown ids are skipped.
 */
export function unlockLines(
  earned: readonly AchievementId[],
  words: typeof CONTENT.achievements = CONTENT.achievements,
  weapons: typeof CONTENT.cards.weapons = CONTENT.cards.weapons,
  characters: CharactersContent = CONTENT.characters,
  hats: typeof CONTENT.hats = CONTENT.hats,
): string[] {
  const lines: string[] = []
  for (const id of earned) {
    const achievement = ACHIEVEMENTS.find((a) => a.id === id)
    const name = words[id]?.name
    if (achievement === undefined || name === undefined) continue
    const unlock = achievement.unlock
    const opened =
      'weapon' in unlock
        ? `אפשר לצאת עם ${weapons[unlock.weapon].name}`
        : 'character' in unlock
          ? `דמות חדשה: ${characters[unlock.character].name}`
          : 'hat' in unlock
            ? `כובע חדש: ${hats[unlock.hat]}`
            : `${LTR(`+${unlock.coins}`)} מטבעות`
    lines.push(`הישג חדש: ${name} · ${opened}`)
  }
  return lines
}

/** The coins line's words: "+85" (shown left to right) and "בקופה: 1240". */
export function payView(pay: ResultPay): { readonly earned: string; readonly bank: string } {
  return { earned: `+${pay.coins}`, bank: `בקופה: ${pay.bank}` }
}

/**
 * A loss: the place got him (this time). A win: the place's final boss is silenced (its
 * `silenced` words: The Choir on the street, the bride's mother in the hall...), quiet at last in
 * the place.
 * Extra time: a new record (`record`, from the settled run) says so; otherwise the place got him
 * and the line gives its best time (none yet: just "extra time"). The win's title and the loss's
 * line name the character played (`character`, Hagy when left out).
 */
export function resultView(
  result: Pick<RunResult, 'won' | 'place' | 'extra'> & { readonly character?: CharacterId },
  record: ExtraRecord | null = null,
  words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
  names: CharactersContent = CONTENT.characters,
): ResultView {
  const place = words[result.place] ?? words.street
  const name = names[result.character ?? 'hagy']?.name ?? names.hagy.name
  if (result.won) {
    const silenced = place.silenced ?? words.street.silenced ?? 'המקהלה השתתקה.'
    return { won: true, record: false, title: `${name} ניצח!`, tagline: `${silenced} סוף סוף שקט ${place.in}.` }
  }
  if (result.extra && record !== null && record.record) {
    return { won: false, record: true, title: 'שיא חדש!', tagline: `תוספת הזמן הכי ארוכה ${place.in}` }
  }
  if (result.extra) {
    const best = record !== null && record.best > 0 ? ` השיא ${place.in}: ${formatClock(record.best)}` : ''
    return { won: false, record: false, title: place.beats, tagline: `תוספת זמן.${best}` }
  }
  return { won: false, record: false, title: place.beats, tagline: `הפעם. ${name} עוד יחזור.` }
}

/**
 * The result screen's line for a run at a place's level above 0: the level, the place and its
 * extra pay ("רמה 3 ברחוב · +60% מטבעות"); '' at level 0, for extra time and for a daily run
 * (both always at level 0).
 */
export function placeLevelLine(
  result: Pick<RunResult, 'place' | 'extra' | 'daily' | 'placeLevel'>,
  words: Readonly<Record<PlaceId, PlaceText>> = CONTENT.places,
  levels: LevelWords = CONTENT.levels,
): string {
  const n = Math.floor(result.placeLevel)
  if (result.extra || result.daily !== null || !(n > 0)) return ''
  const place = words[result.place] ?? words.street
  return `${levels.level.replaceAll('{n}', String(n))} ${place.in} · ${levelPayLine(n, levels)}`
}

/** A daily run's lines on the result screen: its day and time, and the bonus and streak or practice. */
export interface DailyResultView {
  /** "המשחק של 13.12: הבוס נפל ב-6:12" on a win, "…: חאגאי החזיק 4:32" on a loss (the time isolated left to right). */
  readonly tagline: string
  /** The first try's bonus and the streak ("בונוס יומי +50 · רצף: 3 ימים"), or "אימון". */
  readonly tryLine: string
  readonly practice: boolean
}

/** Left to right inside a right-to-left line, so "+50" doesn't show as "50+". */
const LTR = (text: string): string => `\u2066${text}\u2069`

/**
 * The result screen's daily lines for `result`, `streak` the days in a row after it (the settled
 * save's); `null` for a run that isn't the daily game.
 */
export function dailyResultView(
  result: Pick<RunResult, 'won' | 'elapsed' | 'daily'>,
  streak: number,
  words: typeof CONTENT.daily = CONTENT.daily,
): DailyResultView | null {
  if (result.daily === null) return null
  const time = LTR(formatClock(result.elapsed))
  const day = `המשחק של ${dayLabel(result.daily.day)}`
  const tagline = result.won ? `${day}: הבוס נפל ב-${time}` : `${day}: חאגאי החזיק ${time}`
  if (!result.daily.first) return { tagline, tryLine: 'אימון', practice: true }
  return { tagline, tryLine: `בונוס יומי ${LTR(`+${DAILY_FIRST_BONUS}`)} · ${streakLine(streak, words)}`, practice: false }
}

export interface ScreenHandlers {
  /** The start screen's button and the result screen's "עוד פעם": a new run. */
  onStart(): void
  /** The pause screen's button: the 3-2-1 countdown, then the run goes on. */
  onResume(): void
  /** The mute button on the start, pause and result screens. Main wires it to the audio's mute. */
  onMute(): void
  /** The "חנות" button on the start and result screens: open the shop. */
  onShop(): void
  /** The gear chip on the start and result screens: open the settings. */
  onSettings(): void
  /** The start screen's "אלבום" button: open the album. */
  onAlbum(): void
  /** The result screen's share button: share the run (the card image or the text line; see share.ts). */
  onShare(): void
  /** The update chip on the start and result screens: load the new version that waits. */
  onUpdate(): void
  /** The install chip on the start and result screens: install the game, or restore a save code (ui/install.ts). */
  onInstall(): void
}

export interface Screens {
  readonly el: HTMLDivElement
  show(screen: Screen): void
  /** Show the mute button as on or off. */
  setMuted(muted: boolean): void
  /** What the run that just ended paid, for the result screen; `null` hides the coins line. */
  setPay(pay: ResultPay | null): void
  /** The coins in the bank, shown on the "חנות" buttons. */
  setBank(coins: number): void
  /** How the extra-time run that just ended stands against its place's best; `null` for any other run. */
  setRecord(record: ExtraRecord | null): void
  /** The daily streak after the run that just ended (shown only for a daily first try). */
  setStreak(streak: number): void
  /** Who played the run that just ended: the result's title and line name him. */
  setCharacter(character: CharacterId): void
  /** A note under the share button after a share ("הועתק"), `''` to hide it. Showing a result clears it. */
  setShareNote(note: string): void
  /** The achievements the run just earned (progress/economy.ts `Settled.earned`); none hides the lines. */
  setEarned(earned: readonly AchievementId[]): void
  /** Whether a new version waits: the update chip shows on the start and result screens only. */
  setUpdateReady(ready: boolean): void
  /** What the install chip offers (ui/install.ts `installOffer`); it shows on the start and result screens, unless an update waits. */
  setInstallOffer(offer: InstallOffer): void
}

// A yellow card, tilted, with a shine: the game's mark.
const CARD_ART = `
<svg class="start-card" viewBox="0 0 80 100" aria-hidden="true">
  <rect class="card-shadow" x="10" y="12" width="56" height="80" rx="8" />
  <rect class="card-face" x="6" y="6" width="56" height="80" rx="8" />
  <path class="card-shine" d="M16 16h12l-12 22z" />
</svg>`
const PLAY_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>`
const AGAIN_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5V10H9" /><path d="M4.3 14.5a8 8 0 1 0 1.9-8.3L3.5 10" /></g></svg>`
// A red card: the street sent him off.
const RED_CARD_ART = `
<svg class="result-card loss-card" viewBox="0 0 80 100" aria-hidden="true">
  <rect class="card-shadow" x="10" y="12" width="56" height="80" rx="8" />
  <rect class="card-face card-red" x="6" y="6" width="56" height="80" rx="8" />
  <path class="card-shine" d="M16 16h12l-12 22z" />
</svg>`
// A golden card held up in a burst of rays: he beat the whole street.
const WIN_ART = `
<div class="win-art" aria-hidden="true">
  <svg class="win-rays" viewBox="-50 -50 100 100">
    <g>${Array.from({ length: 12 }, (_, k) => `<path d="M0 0L-5 -48L5 -48Z" transform="rotate(${k * 30})" />`).join('')}</g>
  </svg>
  <svg class="result-card win-card" viewBox="0 0 80 100">
    <rect class="card-shadow" x="10" y="12" width="56" height="80" rx="8" />
    <rect class="card-face card-gold" x="6" y="6" width="56" height="80" rx="8" />
    <path class="card-star" d="M34 30l5.3 10.8 11.9 1.7-8.6 8.4 2 11.8L34 57.1l-10.6 5.6 2-11.8-8.6-8.4 11.9-1.7z" />
    <path class="card-shine" d="M16 16h12l-12 22z" />
  </svg>
</div>`
// Confetti over the win: a dozen pieces in the game's colours, each with its own lane and timing (style.css).
const CONFETTI = `<div class="confetti" aria-hidden="true">${'<i></i>'.repeat(14)}</div>`
/** The "חנות" button: a coin, the word and the bank. */
const SHOP_BUTTON_INNER = `<span class="coin-icon" aria-hidden="true"></span><span>חנות</span><span class="shop-button-bank" dir="ltr">0</span>`
/** An open album: two facing pages, a picture on each. */
const ALBUM_ICON = `<svg class="share-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M12 6.5C9.5 4.8 6.5 4.5 3 5v13.5c3.5-.5 6.5-.2 9 1.5 2.5-1.7 5.5-2 9-1.5V5c-3.5-.5-6.5-.2-9 1.5z" /><path d="M12 6.5V20" /></g><circle cx="7.5" cy="10.5" r="1.6" fill="currentColor" /><circle cx="16.5" cy="10.5" r="1.6" fill="currentColor" /></svg>`
const GEAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2.5h3.4l.5 2.6 1.7.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.7 2.6.5v3.4l-2.6.5-.8 1.7 1.5 2.2-2.4 2.4-2.2-1.5-1.7.8-.5 2.6h-3.4l-.5-2.6-1.7-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.7-2.6-.5v-3.4l2.6-.5.8-1.7-1.5-2.2 2.4-2.4 2.2 1.5 1.7-.8z" /><circle cx="12" cy="12" r="3.4" /></svg>`
const SHARE_ICON = `<svg class="share-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12" /><path d="M7.5 7.5 12 3l4.5 4.5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></g></svg>`
const UPDATE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 5v5h-5" /><path d="M19.4 10A8 8 0 1 0 20 14" /></g></svg>`
/** A phone with an arrow down into it: put the game on the home screen. */
const INSTALL_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M12 7v7" /><path d="M9 11.5 12 14.5l3-3" /></g></svg>`
const RESTORE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5V10H9" /><path d="M4.3 14.5a8 8 0 1 0 1.9-8.3L3.5 10" /></g></svg>`
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.4" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.4" /></svg>`

/** How to walk: a thumb on a phone, the keys on a laptop. */
function howTo(touch: boolean): string {
  return touch
    ? `<span class="howto-icon" aria-hidden="true"></span>גררו אגודל בכל מקום על המסך כדי ללכת`
    : `<kbd>WASD</kbd> או חיצים ללכת · <kbd>Esc</kbd> הפסקה`
}

export function createScreens(handlers: ScreenHandlers, touch: () => boolean = () => isTouchDevice()): Screens {
  const el = document.createElement('div')
  el.className = 'screens'
  el.innerHTML = `
    <section class="screen screen-start" aria-labelledby="start-title" hidden>
      ${CARD_ART}
      <h1 id="start-title" class="game-title"><span>חאגאי</span><span class="title-accent">נגד כולם</span></h1>
      <p class="screen-tagline">כל הרחוב צועק עליו. תחזיקו מעמד.</p>
      <button type="button" class="screen-button start-button">${PLAY_ICON}<span>יאללה, משחקים</span></button>
      <div class="result-actions start-actions">
        <button type="button" class="shop-button start-shop">${SHOP_BUTTON_INNER}</button>
        <button type="button" class="shop-button start-album">${ALBUM_ICON}<span>${CONTENT.album.title}</span></button>
      </div>
      <p class="screen-howto start-howto"></p>
    </section>
    <section class="screen screen-pause" aria-labelledby="pause-title" hidden>
      <div class="pause-badge" aria-hidden="true">${PAUSE_ICON}</div>
      <h2 id="pause-title">הפסקה</h2>
      <button type="button" class="screen-button resume-button">${PLAY_ICON}<span>ממשיכים</span></button>
      <p class="screen-howto pause-howto" hidden><kbd>Esc</kbd> להמשך</p>
    </section>
    <div class="screen-countdown" aria-live="assertive" hidden><span class="count-number"></span></div>
    <section class="screen screen-result" aria-labelledby="result-title" hidden>
      ${CONFETTI}
      ${RED_CARD_ART}
      ${WIN_ART}
      <h2 id="result-title">הרחוב ניצח</h2>
      <p class="screen-tagline result-tagline">הפעם. חאגאי עוד יחזור.</p>
      <p class="result-daily" hidden></p>
      <p class="result-place-level" hidden></p>
      <dl class="result-stats">
        <div class="result-stat"><dt>זמן</dt><dd class="result-time" dir="ltr">0:00</dd></div>
        <div class="result-stat"><dt>רמה</dt><dd class="result-level">1</dd></div>
        <div class="result-stat"><dt>הושתקו</dt><dd class="result-kills">0</dd></div>
      </dl>
      <p class="result-coins" hidden>
        <span class="coin-icon" aria-hidden="true"></span>
        <span class="result-earned" dir="ltr">+0</span>
        <span>מטבעות</span>
        <span class="result-bank"></span>
      </p>
      <div class="result-unlocks" hidden></div>
      <button type="button" class="screen-button again-button">${AGAIN_ICON}<span>עוד פעם</span></button>
      <div class="result-actions">
        <button type="button" class="shop-button result-shop">${SHOP_BUTTON_INNER}</button>
        <button type="button" class="shop-button result-share">${SHARE_ICON}<span class="result-share-label">שתפו</span></button>
      </div>
      <p class="result-share-note" role="status" hidden></p>
    </section>`
  const start = el.querySelector<HTMLElement>('.screen-start')!
  const pause = el.querySelector<HTMLElement>('.screen-pause')!
  const countdown = el.querySelector<HTMLDivElement>('.screen-countdown')!
  const countNumber = el.querySelector<HTMLSpanElement>('.count-number')!
  const startHowTo = el.querySelector<HTMLParagraphElement>('.start-howto')!
  const pauseHowTo = el.querySelector<HTMLParagraphElement>('.pause-howto')!
  const result = el.querySelector<HTMLElement>('.screen-result')!
  const resultTitle = el.querySelector<HTMLElement>('#result-title')!
  const resultTagline = el.querySelector<HTMLElement>('.result-tagline')!
  const resultDaily = el.querySelector<HTMLParagraphElement>('.result-daily')!
  const resultPlaceLevel = el.querySelector<HTMLParagraphElement>('.result-place-level')!
  const resultTime = el.querySelector<HTMLElement>('.result-time')!
  const resultLevel = el.querySelector<HTMLElement>('.result-level')!
  const resultKills = el.querySelector<HTMLElement>('.result-kills')!
  const resultCoins = el.querySelector<HTMLElement>('.result-coins')!
  const resultEarned = el.querySelector<HTMLElement>('.result-earned')!
  const resultBank = el.querySelector<HTMLElement>('.result-bank')!
  const resultUnlocks = el.querySelector<HTMLElement>('.result-unlocks')!
  const startButton = el.querySelector<HTMLButtonElement>('.start-button')!
  const resumeButton = el.querySelector<HTMLButtonElement>('.resume-button')!
  const againButton = el.querySelector<HTMLButtonElement>('.again-button')!
  const startShop = el.querySelector<HTMLButtonElement>('.start-shop')!
  const resultShop = el.querySelector<HTMLButtonElement>('.result-shop')!
  const resultShare = el.querySelector<HTMLButtonElement>('.result-share')!
  const resultShareLabel = el.querySelector<HTMLSpanElement>('.result-share-label')!
  const resultShareNote = el.querySelector<HTMLParagraphElement>('.result-share-note')!
  const shopBanks = el.querySelectorAll<HTMLSpanElement>('.shop-button-bank')
  startButton.addEventListener('click', () => handlers.onStart())
  resumeButton.addEventListener('click', () => handlers.onResume())
  // The button fades in over the same delay its presses are ignored for (style.css).
  againButton.style.setProperty('--tap-delay', `${RESULT_TAP_DELAY}ms`)
  resultShop.style.setProperty('--tap-delay', `${RESULT_TAP_DELAY}ms`)
  resultShare.style.setProperty('--tap-delay', `${RESULT_TAP_DELAY}ms`)
  let resultShownAt = -Infinity
  againButton.addEventListener('click', () => {
    if (performance.now() - resultShownAt < RESULT_TAP_DELAY) return
    handlers.onStart()
  })
  startShop.addEventListener('click', () => handlers.onShop())
  el.querySelector<HTMLButtonElement>('.start-album')!.addEventListener('click', () => handlers.onAlbum())
  resultShop.addEventListener('click', () => {
    if (performance.now() - resultShownAt < RESULT_TAP_DELAY) return
    handlers.onShop()
  })
  resultShare.addEventListener('click', () => {
    if (performance.now() - resultShownAt < RESULT_TAP_DELAY) return
    handlers.onShare()
  })
  const mute = createMuteButton(() => handlers.onMute(), 'screen-mute')
  mute.el.hidden = true
  el.append(mute.el)
  const gear = document.createElement('button')
  gear.type = 'button'
  gear.className = 'screen-settings'
  gear.setAttribute('aria-label', 'הגדרות')
  gear.innerHTML = GEAR_ICON
  gear.hidden = true
  gear.addEventListener('click', () => handlers.onSettings())
  el.append(gear)
  const update = document.createElement('button')
  update.type = 'button'
  update.className = 'screen-update'
  update.innerHTML = `${UPDATE_ICON}<span class="screen-update-label"></span>`
  update.style.setProperty('--tap-delay', `${RESULT_TAP_DELAY}ms`)
  update.hidden = true
  const updateLabel = update.querySelector<HTMLSpanElement>('.screen-update-label')!
  el.append(update)
  const install = document.createElement('button')
  install.type = 'button'
  install.className = 'screen-update screen-install'
  install.style.setProperty('--tap-delay', `${RESULT_TAP_DELAY}ms`)
  install.hidden = true
  el.append(install)
  let current: Screen['kind'] = 'none'
  let record: ExtraRecord | null = null
  let streak = 0
  let character: CharacterId = 'hagy'
  let updateReady = false
  let updating = false
  let installOffer: InstallOffer = null

  /** The chip's words: "עדכון" (a new version waits) or "מעדכן…" once tapped. */
  const showUpdate = (): void => {
    update.hidden = !offersUpdate(updateReady, current)
    update.disabled = updating
    updateLabel.textContent = updating ? 'מעדכן…' : 'עדכון'
    update.setAttribute('aria-label', updating ? 'מעדכן את המשחק' : 'יש גרסה חדשה של המשחק: לעדכן')
  }
  /** The install chip shows in the update chip's spot when that is empty. */
  const showInstall = (): void => {
    install.hidden = installOffer === null || !betweenRuns(current) || !update.hidden
    if (installOffer === null) return
    const view = installChipView(installOffer)
    install.innerHTML = `${installOffer === 'restore' ? RESTORE_ICON : INSTALL_ICON}<span class="screen-update-label">${view.label}</span>`
    install.setAttribute('aria-label', view.aria)
  }
  showUpdate()
  install.addEventListener('click', () => {
    if (current === 'result' && performance.now() - resultShownAt < RESULT_TAP_DELAY) return
    handlers.onInstall()
  })
  update.addEventListener('click', () => {
    if (updating) return
    if (current === 'result' && performance.now() - resultShownAt < RESULT_TAP_DELAY) return
    updating = true
    showUpdate()
    showInstall()
    handlers.onUpdate()
  })

  const setShareNote = (note: string): void => {
    resultShareNote.textContent = note
    resultShareNote.hidden = note === ''
  }

  return {
    el,
    show(screen) {
      if (screen.kind === 'result' && current !== 'result') {
        resultShownAt = performance.now()
        setShareNote('')
      }
      current = screen.kind
      start.hidden = screen.kind !== 'start'
      pause.hidden = screen.kind !== 'pause'
      countdown.hidden = screen.kind !== 'countdown'
      result.hidden = screen.kind !== 'result'
      mute.el.hidden = screen.kind !== 'start' && screen.kind !== 'pause' && screen.kind !== 'result'
      gear.hidden = screen.kind !== 'start' && screen.kind !== 'result'
      showUpdate()
      showInstall()
      if (screen.kind === 'result') {
        const view = resultView({ ...screen.result, character }, record)
        // The win form (and a new record's) swaps the red card for the golden one and lights the screen up (style.css).
        result.classList.toggle('won', view.won || view.record)
        resultTitle.textContent = view.title
        resultTagline.textContent = view.tagline
        const daily = dailyResultView(screen.result, streak)
        if (daily !== null) resultTagline.textContent = daily.tagline
        resultDaily.hidden = daily === null
        resultDaily.textContent = daily?.tryLine ?? ''
        resultDaily.classList.toggle('practice', daily?.practice === true)
        resultPlaceLevel.textContent = placeLevelLine(screen.result)
        resultPlaceLevel.hidden = resultPlaceLevel.textContent === ''
        resultTime.textContent = formatClock(screen.result.elapsed)
        resultLevel.textContent = String(screen.result.level)
        resultKills.textContent = String(screen.result.kills)
      }
      // Read each time: a laptop with a touch screen may switch.
      const isTouch = touch()
      if (screen.kind === 'start') startHowTo.innerHTML = howTo(isTouch)
      if (screen.kind === 'pause') pauseHowTo.hidden = isTouch
      if (screen.kind === 'result') resultShareLabel.textContent = shareLabel(isTouch)
      if (screen.kind === 'countdown' && countNumber.textContent !== String(screen.count)) {
        countNumber.textContent = String(screen.count)
        // Restart the pop for each new number.
        countNumber.classList.remove('pop')
        void countNumber.offsetWidth
        countNumber.classList.add('pop')
      }
      if (screen.kind !== 'countdown') countNumber.textContent = ''
      // Enter presses the screen's button. Keys only: a focus ring on a phone looks like a bug.
      if (!isTouch && screen.kind === 'start') startButton.focus({ preventScroll: true })
      if (!isTouch && screen.kind === 'pause') resumeButton.focus({ preventScroll: true })
      if (!isTouch && screen.kind === 'result') againButton.focus({ preventScroll: true })
    },
    setMuted: mute.setMuted,
    setPay(pay) {
      resultCoins.hidden = pay === null
      if (pay === null) return
      const view = payView(pay)
      resultEarned.textContent = view.earned
      resultBank.textContent = view.bank
    },
    setBank(coins) {
      for (const bank of shopBanks) bank.textContent = String(coins)
    },
    setRecord(next) {
      record = next
    },
    setStreak(next) {
      streak = next
    },
    setCharacter(next) {
      character = next
    },
    setShareNote,
    setEarned(earned) {
      const lines = unlockLines(earned)
      resultUnlocks.replaceChildren(
        ...lines.map((line) => {
          const p = document.createElement('p')
          p.className = 'result-unlock'
          p.textContent = line
          return p
        }),
      )
      resultUnlocks.hidden = lines.length === 0
    },
    setUpdateReady(ready) {
      updateReady = ready
      // Nothing waits any more (main couldn't send the update): the chip can be tapped again later.
      if (!ready) updating = false
      showUpdate()
      showInstall()
    },
    setInstallOffer(offer) {
      installOffer = offer
      showInstall()
    },
  }
}
