// Sharing a result: the score card image (render/share-card.ts) through the phone's share sheet, or
// the text line and the site link copied to the clipboard (laptops, and phones that can't share an
// image). Ported from chagai2's `share.ts`: `share()`, its outcomes and the route logic are
// unchanged; `ShareResult` and `shareText` are this game's (a win, a loss, extra time, the daily game).
// `isTouchDevice` lives in device.ts. `navigator` is injected so tests run in plain Node.

import { CONTENT } from './content.ts'
import type { CharacterId } from './game/characters.ts'
import type { DailyRun, Ms, PlaceId, RunResult } from './game/types.ts'
import type { ExtraRecord } from './progress/records.ts'
import { formName, type CardWords, type FormId } from './render/share-card.ts'
import { formatClock } from './ui/hud.ts'

/**
 * A finished run as the text line tells it: a win over the place's final boss, a loss, an
 * extra-time run, or the daily game (`day` its key, `practice` a later try that day). `character`
 * is who was played (Hagy when left out).
 */
export type ShareResult = (
  | { kind: 'win' | 'loss'; place: PlaceId; time: Ms; level: number; evolved: readonly FormId[] }
  | { kind: 'extra'; place: PlaceId; time: Ms; level: number; evolved: readonly FormId[]; record: boolean }
  | { kind: 'daily'; place: PlaceId; time: Ms; level: number; evolved: readonly FormId[]; day: string; won: boolean; practice: boolean }
) & { character?: CharacterId }

/** What the share button sends: the text line, and the card image once it has been drawn. */
export interface ShareContent {
  text: string
  file: File | null
}

/** The words the text line takes from content.ts: the card's (passed in by tests). */
export type ShareWords = CardWords

const WORDS: ShareWords = { places: CONTENT.places, evolved: CONTENT.cards.evolved, merged: CONTENT.cards.merged }

/** A day's key (`YYYY-MM-DD`) as the daily lines show it: "13.12" (day and month, no zero in front). */
export function dayLabel(key: string): string {
  const [, month, day] = key.split('-')
  return `${Number(day)}.${Number(month)}`
}

/**
 * The share line's view of a run's result. Extra time always ends in a loss; it is told by its
 * time, and `record` (the settled run's, as the result screen gets it) marks a new best. A daily
 * run is told by its day and its time (the final boss's fall on a win).
 */
export function shareResultOf(
  result: Pick<RunResult, 'won' | 'place' | 'extra' | 'elapsed' | 'level' | 'weapons'> & {
    readonly daily?: DailyRun | null
    readonly character?: CharacterId
  },
  record: ExtraRecord | null = null,
  words: ShareWords = WORDS,
): ShareResult {
  const base = {
    place: result.place,
    time: result.elapsed,
    level: Math.max(1, Math.floor(result.level)),
    evolved: result.weapons.filter((id): id is FormId => formName(id, words) !== null),
    ...(result.character === undefined ? {} : { character: result.character }),
  }
  if (result.daily) return { kind: 'daily', ...base, day: result.daily.day, won: result.won, practice: !result.daily.first }
  if (result.extra) return { kind: 'extra', ...base, record: record?.record === true }
  return { kind: result.won ? 'win' : 'loss', ...base }
}

/** "א", "א וב", "א, ב וג": the evolved (and merged) forms' names in a Hebrew list. */
function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} ו${names[names.length - 1]}`
}

/**
 * The result in one Hebrew line, then the site link on its own line. Every line starts with a
 * Hebrew word and no two numbers stand side by side with only spaces or signs between them, so
 * the right-to-left order can't swap them in a chat app.
 */
export function shareText(result: ShareResult, url: string, words: ShareWords = WORDS): string {
  const place = words.places[result.place] ?? words.places.street
  const time = formatClock(result.time)
  const names = nameList(result.evolved.map((id) => formName(id, words) ?? id))
  const evolved = names === '' ? '' : `, עם ${names}`
  const who = (CONTENT.characters[result.character ?? 'hagy'] ?? CONTENT.characters.hagy).name
  let line: string
  if (result.kind === 'daily') {
    line = `המשחק של ${dayLabel(result.day)} · ${result.won ? `ניצחתי ב-${time}` : `החזקתי ${time}`}${result.practice ? ' (אימון)' : ''}`
  } else if (result.kind === 'win') {
    line = `ניצחתי את כולם ${place.in} עם ${who}: החזקתי ${time} והגעתי לרמה ${result.level}${evolved}. מי עוד מצליח?`
  } else if (result.kind === 'extra') {
    line = `${result.record ? 'שיא חדש! ' : ''}החזקתי ${time} בתוספת הזמן ${place.in} עם ${who} והגעתי לרמה ${result.level}${evolved}`
  } else {
    line = `${place.beats} הפעם: החזקתי ${time} עם ${who} והגעתי לרמה ${result.level}${evolved}. מי יחזיק יותר?`
  }
  return `${line}\n${url}`
}

/** The site's own address: the page origin plus Vite's base ('/hagy-survivors/' on the preview; './' resolves too). */
export function siteUrl(origin: string, base: string): string {
  return new URL(base, origin + '/').href
}

/** The bits of `navigator` this module uses, so tests can pass a fake. */
export interface Sharer {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  clipboard?: { writeText(text: string): Promise<void> }
}

/**
 * - `shared`: the share sheet completed
 * - `cancelled`: the user closed the share sheet (no fallback, nothing to show)
 * - `copied`: the text line was written to the clipboard (show "הועתק")
 * - `failed`: neither worked
 */
export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'failed'

/** `image`: the card through the share sheet; `text`: the text line copied. */
export type ShareRoute = 'image' | 'text'

function defaultSharer(): Sharer | undefined {
  return typeof navigator === 'undefined' ? undefined : (navigator as Sharer)
}

const imageData = (content: ShareContent): ShareData => ({ files: content.file ? [content.file] : [], text: content.text })

/**
 * Touch devices share the card image when it is drawn and the share sheet accepts it
 * (`navigator.canShare` with the file); everything else copies the text line. A card still
 * being drawn takes the text route, so the tap never waits.
 */
export function shareRoute(content: ShareContent, touch: boolean, sharer: Sharer | undefined): ShareRoute {
  if (!touch || content.file === null) return 'text'
  if (typeof sharer?.share !== 'function' || typeof sharer.canShare !== 'function') return 'text'
  try {
    return sharer.canShare(imageData(content)) ? 'image' : 'text'
  } catch {
    return 'text'
  }
}

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

/**
 * Shares `content` by its route. On the image route a cancelled sheet (AbortError) stops there;
 * any other failure falls through to copying the text line. Never throws. The share sheet is
 * opened before anything is awaited, so it still counts as the tap's.
 */
export async function share(
  content: ShareContent,
  touch: boolean,
  sharer: Sharer | undefined = defaultSharer(),
): Promise<ShareOutcome> {
  if (shareRoute(content, touch, sharer) === 'image') {
    try {
      await sharer!.share!(imageData(content))
      return 'shared'
    } catch (error) {
      if (isAbort(error)) return 'cancelled'
    }
  }
  if (typeof sharer?.clipboard?.writeText === 'function') {
    try {
      await sharer.clipboard.writeText(content.text)
      return 'copied'
    } catch {
      // fall through
    }
  }
  return 'failed'
}

/** The share button's words: phones share, laptops copy. */
export function shareLabel(touch: boolean): string {
  return touch ? 'שתפו' : 'העתיקו את התוצאה'
}

/** The note shown under the button after a share, `''` for none. */
export function shareNote(outcome: ShareOutcome): string {
  switch (outcome) {
    case 'copied':
      return 'הועתק! אפשר להדביק לחברים'
    case 'failed':
      return 'לא הצלחנו לשתף. נסו שוב'
    case 'shared':
    case 'cancelled':
      return ''
  }
}
