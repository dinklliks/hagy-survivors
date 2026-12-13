// The score card: a canvas picture of a finished run to send through the share sheet, with the
// played character's face (Hagy's, or a referee's) at his final anger level (his photo, or his drawn
// face, from hagy-face.ts), win or loss, the
// place (or the daily game's day), the run's time, the weapons that evolved and the site address. Ported from chagai2's
// `share-card.ts`: its pitch, stars and SVG face are gone, the face is the game's own canvas face,
// and the words are this game's (`resultView`'s titles, the place's name, the evolved forms' card
// names). It draws only what the site itself holds (its own photo, shapes and text, no other site's
// picture or font), so the canvas is never tainted and always exports.
//
// `cardView` and `cardAddress` are pure (result in, text out) so tests run in plain Node; `drawCard`
// paints a view on any 2D context, and `drawCardFile` turns it into a PNG file (both DOM, checked
// in the dev server). The photo is the one main.ts already loads for the character (`createPhoto(...).image()`).

import { CONTENT, type PlaceText } from '../content.ts'
import type { CharacterId } from '../game/characters.ts'
import type { DailyRun, EvolvedWeaponId, MergedWeaponId, PlaceId, RunResult } from '../game/types.ts'
import type { ExtraRecord } from '../progress/records.ts'
import { dayLabel } from '../share.ts'
import { formatClock } from '../ui/hud.ts'
import { resultView } from '../ui/screens.ts'
import { MOOD_EFFECTS, drawHagyFace, hagyHeadPath, moodFor, type Mood } from './hagy-face.ts'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350
export const CARD_FILE_NAME = 'hagy-result.png'
/** The game's name at the top: the working title, as in index.html, until a name is chosen. */
export const CARD_HEADING = 'חאגאי נגד כולם'
/** Evolved forms per line on the card. */
export const CARD_WEAPONS_PER_ROW = 3

/** What the card reads from a run's result (a `RunResult` will do). */
export type CardResult = Pick<RunResult, 'won' | 'place' | 'extra' | 'elapsed' | 'level' | 'weapons'> & {
  readonly daily?: DailyRun | null
  /** Who was played (the run's `config.character`); Hagy when left out. */
  readonly character?: CharacterId
}

/** The words the card takes from content.ts (passed in by tests). */
export interface CardWords {
  readonly places: Readonly<Record<PlaceId, PlaceText>>
  readonly evolved: Readonly<Record<EvolvedWeaponId, { readonly name: string }>>
  /** The merged weapons' names; without them a merged weapon isn't named. */
  readonly merged?: Readonly<Record<MergedWeaponId, { readonly name: string }>>
}

const WORDS: CardWords = { places: CONTENT.places, evolved: CONTENT.cards.evolved, merged: CONTENT.cards.merged }

/** An evolved or a merged weapon's id: the forms a result names. */
export type FormId = EvolvedWeaponId | MergedWeaponId

/** The name of `id`'s evolved or merged form in `words`, or `null` for any other id (a plain weapon). */
export function formName(id: string, words: CardWords): string | null {
  const has = (record: object) => Object.prototype.hasOwnProperty.call(record, id)
  if (has(words.evolved)) return words.evolved[id as EvolvedWeaponId].name
  const merged = words.merged
  if (merged !== undefined && has(merged)) return merged[id as MergedWeaponId].name
  return null
}

export interface CardView {
  /** The game's name, at the top. */
  heading: string
  /** The result screen's title: "חאגאי ניצח!", "שיא חדש!" or the place's "הרחוב ניצח". */
  title: string
  /** The place's name, "תוספת זמן" in it, or the daily game's day ("המשחק של 13.12", "(אימון)" after a practice try). */
  subtitle: string
  /** The big number: the run's time (`m:ss`, drawn left to right); on a win, when the final boss fell. */
  big: string
  /** The words under it, with his level. */
  bigLabel: string
  /** The evolved (and merged) forms' names, in the order they were held; empty when none evolved. */
  weapons: string[]
  /** His face's mood: by his level at the end (`moodFor`, no Hagy Mode). */
  mood: Mood
  /** Whose face: the character played. */
  face: CharacterId
  /** The golden form (a win, or an extra-time record), else the red one. */
  golden: boolean
  /** The site address without `https://`, drawn left to right. */
  address: string
}

/** `https://example.site/` → `example.site`; a path is kept (`dinklliks.github.io/hagy-survivors`). */
export function cardAddress(url: string): string {
  return url.replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '')
}

/**
 * What the card says for `result`, shared from `url`. `record` is the settled run's extra-time
 * record (as the result screen gets it), so a new best reads "שיא חדש!" in gold. Each number has a
 * line of its own or Hebrew words around it, so the right-to-left text can't run two together.
 */
export function cardView(
  result: CardResult,
  url: string,
  record: ExtraRecord | null = null,
  words: CardWords = WORDS,
): CardView {
  const place = words.places[result.place] ?? words.places.street
  const screen = resultView(result, record, words.places)
  const level = Math.max(1, Math.floor(result.level))
  const bigLabel = result.won
    ? `ניצח ${place.in} ברמה ${level}`
    : result.extra
      ? `החזיק בתוספת הזמן עד רמה ${level}`
      : `החזיק ${place.in} עד רמה ${level}`
  return {
    heading: CARD_HEADING,
    title: screen.title,
    subtitle: result.daily
      ? `המשחק של ${dayLabel(result.daily.day)}${result.daily.first ? '' : ' (אימון)'}`
      : result.extra
        ? `תוספת זמן ${place.in}`
        : place.name,
    big: formatClock(result.elapsed),
    bigLabel,
    weapons: result.weapons.map((id) => formName(id, words)).filter((name) => name !== null),
    mood: moodFor({ level, raging: false }),
    face: result.character ?? 'hagy',
    golden: screen.won || screen.record,
    address: cardAddress(url),
  }
}

/** `names` in lines of at most `perRow`, for the card's weapons. */
export function weaponRows(names: readonly string[], perRow = CARD_WEAPONS_PER_ROW): string[][] {
  const rows: string[][] = []
  const step = Math.max(1, Math.floor(perRow))
  for (let i = 0; i < names.length; i += step) rows.push(names.slice(i, i + step))
  return rows
}

// ---------- Canvas ----------

// The game's colours (style.css :root's yellow, the result screen's red).
const YELLOW = '#ffd23f'
const RED_TEXT = '#ff5a4f'
const ASPHALT = '#2a2d38'
const ASPHALT_DARK = '#22242e'
const FONT = "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  y: number,
  size: number,
  color: string,
  options: { weight?: number; direction?: CanvasDirection } = {},
): void {
  ctx.font = `${options.weight ?? 800} ${size}px ${FONT}`
  ctx.direction = options.direction ?? 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(value, CARD_WIDTH / 2, y, CARD_WIDTH - 160)
}

/** A street seen from above: asphalt in bands, a dashed yellow lane line down the middle. */
function drawStreet(ctx: CanvasRenderingContext2D): void {
  for (let y = 0, i = 0; y < CARD_HEIGHT; y += 150, i++) {
    ctx.fillStyle = i % 2 === 0 ? ASPHALT : ASPHALT_DARK
    ctx.fillRect(0, y, CARD_WIDTH, 150)
  }
  ctx.fillStyle = 'rgba(255, 210, 63, 0.35)'
  for (let y = 20; y < CARD_HEIGHT; y += 140) ctx.fillRect(CARD_WIDTH / 2 - 9, y, 18, 80)
}

/** A soft glow behind his head: gold for the golden form, red otherwise. */
function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, golden: boolean): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r)
  glow.addColorStop(0, golden ? 'rgba(255, 210, 63, 0.75)' : 'rgba(229, 51, 42, 0.7)')
  glow.addColorStop(1, golden ? 'rgba(255, 210, 63, 0)' : 'rgba(229, 51, 42, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/**
 * Paint the card on `ctx` (`CARD_WIDTH` by `CARD_HEIGHT`). `photo` is the played character's loaded
 * photo (`view.face`'s), or `null` for his drawn face.
 */
export function drawCard(ctx: CanvasRenderingContext2D, view: CardView, photo: HTMLImageElement | null): void {
  drawStreet(ctx)
  text(ctx, view.heading, 90, 64, YELLOW, { weight: 900 })

  // His head, with a light halo round its outline so it stands off the street.
  const head = { x: CARD_WIDTH / 2, y: 370 }
  const radius = 200
  drawGlow(ctx, head.x, head.y, 330, view.golden)
  ctx.save()
  ctx.beginPath()
  hagyHeadPath(ctx, head, radius, photo !== null)
  ctx.lineWidth = 26
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.stroke()
  ctx.restore()
  drawHagyFace(ctx, head, radius, { photo, effects: MOOD_EFFECTS[view.mood], time: 0, calm: true, face: view.face })

  // The result on a dark panel, edged in its form's colour.
  const panelTop = 620
  const panelBottom = 1225
  ctx.fillStyle = 'rgba(12, 14, 28, 0.82)'
  ctx.strokeStyle = view.golden ? YELLOW : RED_TEXT
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.roundRect(60, panelTop, CARD_WIDTH - 120, panelBottom - panelTop, 40)
  ctx.fill()
  ctx.stroke()

  const rows = weaponRows(view.weapons)
  // With no weapons to list, the rest moves down into the room they'd take.
  let y = panelTop + (rows.length > 0 ? 50 : 100)
  text(ctx, view.title, y, 84, view.golden ? YELLOW : RED_TEXT, { weight: 900 })
  y += 80
  text(ctx, view.subtitle, y, 46, '#fff')
  y += 125
  // The time reads left to right (4:32).
  text(ctx, view.big, y, 170, '#fff', { weight: 900, direction: 'ltr' })
  y += 110
  text(ctx, view.bigLabel, y, 46, '#fff')
  if (rows.length > 0) {
    y += 70
    text(ctx, 'אבולוציות', y, 34, 'rgba(255, 255, 255, 0.7)', { weight: 700 })
    for (const row of rows) {
      y += 50
      text(ctx, row.join(' · '), y, 40, YELLOW)
    }
  }

  text(ctx, view.address, CARD_HEIGHT - 65, 46, YELLOW, { weight: 800, direction: 'ltr' })
}

/** Draw the card on a new canvas and make it a PNG file for the share sheet; `null` if the browser can't. */
export async function drawCardFile(
  view: CardView,
  photo: HTMLImageElement | null,
  doc: Document = document,
): Promise<File | null> {
  try {
    const canvas = doc.createElement('canvas')
    canvas.width = CARD_WIDTH
    canvas.height = CARD_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    drawCard(ctx, view, photo)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    return blob ? new File([blob], CARD_FILE_NAME, { type: 'image/png' }) : null
  } catch {
    // An old browser without Path2D or roundRect.
    return null
  }
}
