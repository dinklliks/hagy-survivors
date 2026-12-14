// The shared kit of props worn and held by the bobbleheads (bobblehead.ts): the bosses' looks, the
// playable characters' (`CHARACTER_LOOKS`), and the hats any character can wear (`HAT_PROPS`). Each prop is drawn in the
// bobblehead's own metres (bobblehead.ts sizes, before any figure scale) around one anchor of
// `bobbleLayout`: the head's centre, the neck (the torso's top), the right hand, or the hips (the
// torso's bottom). It is painted once per sheet scale into its own small canvas (like sprites.ts'
// sheets) and stamped with `drawImage`; nothing is painted per frame.
//
// A prop is drawn under the head (the body's overlays, a scarf, a whistle on its cord: the head
// sits on them) or over it (hats, glasses, the held props, the DJ's deck in front of him). Every
// prop has a dark outline of its own, like the sprites, since the figure's outline and halo go
// around the body only.
//
// The props: a scarf, a giant megaphone, a flag, a tie tied round the head, headphones, a DJ's
// turntable, a beret, a clipboard, sunglasses, a whistle, a rescue ring, a cap, a matkot paddle,
// a big hairdo, a handkerchief raised for the hora, a general's cap, a general's ribbons, a crown,
// a striped party hat with a pompom, and the body's overlays: a team shirt (a white band and a badge), a uniform (a belt, pockets, a
// badge), a suit (a white shirt's V, lapels and a pocket square), red swim shorts, royal swim
// shorts and an evening dress (a sequinned gown to the floor). Overlays are painted in their own
// colours over the body's shirt colour, so the same uniform fits any shirt. The referees' kit: the
// linesman's red-and-yellow flag, the fourth official's board with its red and green numbers, and
// the VAR referee's headset (a band, one ear cup and a mic at his mouth) and tablet (a replay with
// its offside line).
//
// The stadium's kit: the ultras' bucket hat, a steward's hi-vis vest, a burning flare and a gold
// cup.
//
// `BOSS_LOOKS` dresses the eight mini-bosses (the master plan's table): ראש הצועקים a scarf and a
// giant megaphone; יו"ר האוהדים a team shirt and a flag; הדוד a suit and a tie on his head; הדי-ג׳יי
// headphones and his turntable in front of him; הרס״ר a beret and a clipboard; המג״ד a uniform and
// sunglasses; המציל red shorts, a whistle and a rescue ring (his tower is a thing on the street,
// task 2.9); אלוף המטקות a cap and a paddle. It dresses the three new finals too: אמא של הכלה in an
// evening dress with a big hairdo, a handkerchief raised for the hora; הרמטכ״ל in a uniform with a
// general's cap and ribbons; מלך החוף bare-chested in royal swim shorts, a crown and sunglasses.
// The hidden stadium's: הקאפו in black with an orange bucket hat, a scarf and a megaphone; הסדרן in
// a hi-vis vest and a cap with a burning flare; הבעלים in a suit, sunglasses and a scarf, holding a
// gold cup.
//
// `CHARACTER_LOOKS` dresses the playable characters (game/characters.ts) in the player's yellow
// shirt: Hagy bare, the linesman with his flag, the fourth official with his board, the VAR referee
// in his headset with his tablet. A hat earned and picked (`HatId`) is worn by whoever is played:
// `characterLook` puts its prop (`HAT_PROPS`: four of the bosses' own, and the party hat) in the
// look's `hat` slot, stamped over everything else, so the VAR referee keeps his headset under it.
//
// `propAnchor`, `propRect`, `figureRect`, `propMetrics`, `PROP_ART`'s boxes, `BOSS_LOOKS`,
// `HAT_PROPS` and `characterLook` are pure and tested; painting touches the DOM and is checked in
// the dev server.

import { CHARACTER_IDS, HAT_IDS, type CharacterId } from '../game/characters.ts'
import type { BossKindId, HatId } from '../game/types.ts'
import { bobbleLayout, type BobbleEdge, type BobbleLayout, type DrawHead, type ScreenRect, drawBobblehead } from './bobblehead.ts'
import type { ScreenPoint } from './camera.ts'
import { spritePpm, type SpriteBox } from './sprites.ts'

// ---------- The kit's layout (pure) ----------

export type PropId =
  | 'scarf'
  | 'megaphone'
  | 'flag'
  | 'head-tie'
  | 'headphones'
  | 'turntable'
  | 'beret'
  | 'clipboard'
  | 'sunglasses'
  | 'whistle'
  | 'rescue-ring'
  | 'cap'
  | 'paddle'
  | 'hairdo'
  | 'handkerchief'
  | 'general-cap'
  | 'ribbons'
  | 'crown'
  | 'party-hat'
  | 'team-shirt'
  | 'uniform'
  | 'suit'
  | 'shorts'
  | 'swim-shorts'
  | 'evening-dress'
  | 'offside-flag'
  | 'number-board'
  | 'headset'
  | 'tablet'
  | 'bucket-hat'
  | 'hi-vis'
  | 'flare'
  | 'trophy'

/** Where on the bobblehead a prop is held: the head's centre, the torso's top, the right hand, the torso's bottom. */
export type PropAnchor = 'head' | 'neck' | 'hand' | 'hips'

/** A prop's reach around its anchor, in the bobblehead's metres (each side's extent, never negative). */
export interface PropBox {
  readonly left: number
  readonly right: number
  readonly up: number
  readonly down: number
}

/**
 * Everything the bobblehead and any prop of the kit can reach around its feet, in the bobblehead's
 * metres: the flag is the widest, the bride's mother's hairdo the tallest and her gown's hem the
 * lowest. Bigger than the bare figure (0.66 m to either side, 1.9 m tall).
 */
export const FIGURE_BOX: SpriteBox = { halfWidth: 1.55, top: 2.45, bottom: 0.05 }

/** Where `anchor` is on a figure laid out by `bobbleLayout` (screen px). */
export function propAnchor(layout: BobbleLayout, anchor: PropAnchor): ScreenPoint {
  switch (anchor) {
    case 'head':
      return layout.head
    case 'neck':
      return { x: layout.head.x, y: layout.torso.y }
    case 'hand':
      return layout.hands[1]
    case 'hips':
      return { x: layout.head.x, y: layout.torso.y + layout.torso.h }
  }
}

/** The screen box prop `id` covers on a figure laid out at `scale` CSS px per bobblehead metre. */
export function propRect(id: PropId, layout: BobbleLayout, scale: number): ScreenRect {
  const art = PROP_ART[id]
  const a = propAnchor(layout, art.anchor)
  const s = Math.max(0, scale)
  const b = art.box
  return { x: a.x - b.left * s, y: a.y - b.up * s, w: (b.left + b.right) * s, h: (b.up + b.down) * s }
}

/** The screen box of `FIGURE_BOX` for a figure standing at `feet`, at `scale`. */
export function figureRect(feet: ScreenPoint, scale: number): ScreenRect {
  const s = Math.max(0, scale)
  const f = FIGURE_BOX
  return { x: feet.x - f.halfWidth * s, y: feet.y - f.top * s, w: 2 * f.halfWidth * s, h: (f.top + f.bottom) * s }
}

/** A prop sheet's size and its anchor inside it, in whole sheet pixels, at `ppm` pixels per metre. */
export interface PropMetrics {
  readonly width: number
  readonly height: number
  readonly anchorX: number
  readonly anchorY: number
}

export function propMetrics(box: PropBox, ppm: number): PropMetrics {
  const p = ppm > 0 ? ppm : 1
  const anchorX = Math.ceil(box.left * p)
  const anchorY = Math.ceil(box.up * p)
  return {
    width: Math.max(1, anchorX + Math.ceil(box.right * p)),
    height: Math.max(1, anchorY + Math.ceil(box.down * p)),
    anchorX,
    anchorY,
  }
}

// ---------- The looks ----------

/** A bobblehead's clothes and props: a boss's, or a playable character's (`CHARACTER_LOOKS`). */
export interface BossLook {
  /** The torso's colour under any overlay: a boss's is a dark one, reading as trouble against the floor. */
  readonly shirt: string
  /** An overlay on the body (shirt, uniform, suit, shorts), or none. */
  readonly body: PropId | null
  /** Worn on the head or round the neck, or none. */
  readonly head: PropId | null
  /** Held in the right hand, or none. */
  readonly hand: PropId | null
  /** Anything else on him: the DJ's deck in front of him, the general's ribbons, the king's sunglasses. */
  readonly extra: PropId | null
  /** A playable character's hat (`characterLook`), stamped last, over his head prop; bosses have none. */
  readonly hat?: PropId | null
}

/** The bride's mother's gown: its bodice is her shirt colour, its skirt an overlay (`evening-dress`). */
const DRESS = '#6b1240'

/** Every bobblehead boss's look (The Choir is no bobblehead: render/choir-head.ts). */
export const BOSS_LOOKS: Readonly<Record<Exclude<BossKindId, 'choir'>, BossLook>> = {
  // The street's: crimson and deep purple, worn by no shouter.
  'mini-boss': { shirt: '#7a1526', body: null, head: 'scarf', hand: 'megaphone', extra: null },
  'mini-boss-2': { shirt: '#4b1d6e', body: 'team-shirt', head: null, hand: 'flag', extra: null },
  // The wedding hall's: the uncle's bottle-green suit, the DJ's midnight blue; neither a guest's colour.
  uncle: { shirt: '#1f5a3a', body: 'suit', head: 'head-tie', hand: null, extra: null },
  dj: { shirt: '#1b2a6b', body: null, head: 'headphones', hand: null, extra: 'turntable' },
  // The army base's: dark olive and dark khaki brown, both darker than its earth and concrete.
  sergeant: { shirt: '#3d4719', body: null, head: 'beret', hand: 'clipboard', extra: null },
  commander: { shirt: '#5a3c12', body: 'uniform', head: 'sunglasses', hand: null, extra: null },
  // The beach's: brick red over red shorts, and deep teal; dark against the sand.
  lifeguard: { shirt: '#9e2f17', body: 'shorts', head: 'whistle', hand: 'rescue-ring', extra: null },
  matkot: { shirt: '#0e4f5a', body: null, head: 'cap', hand: 'paddle', extra: null },
  // The other places' finals: the bride's mother's plum gown (the shirt is its bodice), the
  // general's dark olive, and the beach king's bare bronzed chest, darker than the sand.
  'bride-mother': { shirt: DRESS, body: 'evening-dress', head: 'hairdo', hand: 'handkerchief', extra: null },
  chief: { shirt: '#2c3a1a', body: 'uniform', head: 'general-cap', hand: null, extra: 'ribbons' },
  'beach-king': { shirt: '#a8613a', body: 'swim-shorts', head: 'crown', hand: null, extra: 'sunglasses' },
  // The hidden stadium's: the capo in the ultras' black under their orange bucket hat, a scarf and
  // the chant's megaphone; the steward in a hi-vis vest over navy, his cap and a burning flare;
  // the club's owner in a midnight suit and sunglasses, the club's scarf and a gold cup held up.
  capo: { shirt: '#1f1d26', body: null, head: 'bucket-hat', hand: 'megaphone', extra: 'scarf' },
  steward: { shirt: '#1f2a3d', body: 'hi-vis', head: 'cap', hand: 'flare', extra: null },
  'stadium-boss': { shirt: '#1c1f3a', body: 'suit', head: 'sunglasses', hand: 'trophy', extra: 'scarf' },
}

/** The players' shirt: yellow, the colour no shouter wears (Hagy's and every referee's alike). */
export const PLAYER_SHIRT = '#ffd23f'

/** Every playable character's look: the player's shirt, and each referee's own kit. */
export const CHARACTER_LOOKS: Readonly<Record<CharacterId, BossLook>> = {
  hagy: { shirt: PLAYER_SHIRT, body: null, head: null, hand: null, extra: null },
  linesman: { shirt: PLAYER_SHIRT, body: null, head: null, hand: 'offside-flag', extra: null },
  fourth: { shirt: PLAYER_SHIRT, body: null, head: null, hand: 'number-board', extra: null },
  'var-ref': { shirt: PLAYER_SHIRT, body: null, head: 'headset', hand: 'tablet', extra: null },
}

/** Each hat's prop in the kit: the matkot champion's cap, the beach king's crown, the sergeant's beret, the DJ's headphones. */
export const HAT_PROPS: Readonly<Record<HatId, PropId>> = {
  cap: 'cap',
  crown: 'crown',
  'party-hat': 'party-hat',
  beret: 'beret',
  headphones: 'headphones',
}

/** Every character's look with every hat, made once (the scene picks one per frame). */
const HATTED_LOOKS: ReadonlyMap<CharacterId, ReadonlyMap<HatId, BossLook>> = new Map(
  CHARACTER_IDS.map((id) => [
    id,
    new Map(HAT_IDS.map((hat) => [hat, { ...CHARACTER_LOOKS[id], hat: HAT_PROPS[hat] }])),
  ]),
)

/** Character `id`'s look wearing `hat` (`null`: his own look, bare-headed but for his kit). */
export function characterLook(id: CharacterId, hat: HatId | null): BossLook {
  return (hat === null ? undefined : HATTED_LOOKS.get(id)?.get(hat)) ?? CHARACTER_LOOKS[id]
}

// ---------- The art ----------

type Ctx = CanvasRenderingContext2D

interface PropArt {
  readonly anchor: PropAnchor
  /** Drawn before the head (the head sits on it) or after it. */
  readonly under: boolean
  readonly box: PropBox
  /** Paints the prop around its anchor, in the bobblehead's metres, +y down. */
  readonly paint: (ctx: Ctx) => void
}

const INK = '#1d1d27'
/** Outline width in the bobblehead's metres: about 3 CSS px on a boss on a phone. */
const OUT = 0.045
/** The body as laid out in metres (feet at 0, 0), for overlays that follow its shape. */
const BODY = bobbleLayout({ x: 0, y: 0 }, 1)
const TORSO_W = BODY.torso.w
const TORSO_H = BODY.torso.h

function finish(ctx: Ctx, fill: string, outline = true): void {
  ctx.fillStyle = fill
  ctx.fill()
  if (outline) {
    ctx.strokeStyle = INK
    ctx.lineWidth = OUT
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, outline = true): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  finish(ctx, fill, outline)
}

function roundedPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, outline = true): void {
  roundedPath(ctx, x, y, w, h, r)
  finish(ctx, fill, outline)
}

function polygon(ctx: Ctx, points: readonly number[], fill: string, outline = true): void {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  finish(ctx, fill, outline)
}

/** A round-capped thick line with an outline (a pole, a cord, a band). */
function capsule(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, width: number, fill: string): void {
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.strokeStyle = INK
  ctx.lineWidth = width + OUT
  ctx.stroke()
  ctx.strokeStyle = fill
  ctx.lineWidth = Math.max(0.01, width - OUT)
  ctx.stroke()
}

/** Clips to the torso's rounded shape, with the hips anchor at 0, 0 (the overlays stay on the shirt). */
function clipTorso(ctx: Ctx): void {
  roundedPath(ctx, -TORSO_W / 2, -TORSO_H, TORSO_W, TORSO_H, TORSO_W * 0.3)
  ctx.clip()
}

// Head props: around the head's centre (its radius is 0.66 m).

const BERET = '#7a1f2b'
const BADGE_GOLD = '#e8b923'

function paintBeret(ctx: Ctx): void {
  ctx.beginPath()
  ctx.ellipse(0.12, -0.58, 0.56, 0.2, -0.12, 0, Math.PI * 2)
  finish(ctx, BERET)
  disc(ctx, 0.1, -0.8, 0.06, BERET)
  disc(ctx, -0.22, -0.55, 0.08, BADGE_GOLD)
}

const CAP = '#ff8c1a'
const CAP_BRIM = '#f1faee'

function paintCap(ctx: Ctx): void {
  ctx.beginPath()
  ctx.ellipse(0, -0.42, 0.6, 0.42, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
  finish(ctx, CAP)
  ctx.beginPath()
  ctx.moveTo(0, -0.84)
  ctx.lineTo(0, -0.44)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.lineWidth = 0.03
  ctx.stroke()
  disc(ctx, 0, -0.84, 0.05, CAP)
  ctx.beginPath()
  ctx.ellipse(0.32, -0.42, 0.5, 0.1, 0, 0, Math.PI * 2)
  finish(ctx, CAP_BRIM)
}

const PHONES_BAND = '#26262e'
const PHONES_CUP = '#ff2e88'

function paintHeadphones(ctx: Ctx): void {
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 0, 0.76, Math.PI + 0.35, -0.35)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.12 + OUT
  ctx.stroke()
  ctx.strokeStyle = PHONES_BAND
  ctx.lineWidth = 0.12 - OUT
  ctx.stroke()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(side * 0.66, -0.05, 0.15, 0.26, 0, 0, Math.PI * 2)
    finish(ctx, PHONES_CUP)
    ctx.beginPath()
    ctx.ellipse(side * 0.66, -0.05, 0.07, 0.15, 0, 0, Math.PI * 2)
    finish(ctx, PHONES_BAND, false)
  }
}

const TIE = '#d62839'
const TIE_STRIPE = '#ffd23f'

function paintHeadTie(ctx: Ctx): void {
  // Tied round the forehead, the knot over his right temple, the rest flung out and down.
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.55, -0.36)
  ctx.quadraticCurveTo(0, -0.22, 0.55, -0.36)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.13 + OUT
  ctx.stroke()
  ctx.strokeStyle = TIE
  ctx.lineWidth = 0.13 - OUT
  ctx.stroke()
  polygon(ctx, [0.61, -0.41, 0.95, -0.13, 0.99, 0.06, 0.8, 0.01, 0.55, -0.35], TIE)
  ctx.beginPath()
  ctx.moveTo(0.72, -0.2)
  ctx.lineTo(0.83, -0.32)
  ctx.moveTo(0.82, -0.08)
  ctx.lineTo(0.92, -0.19)
  ctx.strokeStyle = TIE_STRIPE
  ctx.lineWidth = 0.035
  ctx.stroke()
  disc(ctx, 0.57, -0.38, 0.08, TIE)
}

const LENS = '#14141c'
const LENS_SHINE = 'rgba(255, 255, 255, 0.55)'

function paintSunglasses(ctx: Ctx): void {
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.6, -0.16)
  ctx.lineTo(-0.42, -0.12)
  ctx.moveTo(0.6, -0.16)
  ctx.lineTo(0.42, -0.12)
  ctx.moveTo(-0.07, -0.11)
  ctx.lineTo(0.07, -0.11)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.05
  ctx.stroke()
  for (const side of [-1, 1]) {
    box(ctx, side * 0.24 - 0.18, -0.19, 0.36, 0.22, 0.08, LENS)
    ctx.beginPath()
    ctx.moveTo(side * 0.24 - 0.1, -0.05)
    ctx.lineTo(side * 0.24 + 0.02, -0.15)
    ctx.strokeStyle = LENS_SHINE
    ctx.lineWidth = 0.03
    ctx.stroke()
  }
}

const WHITE_SPARK = '#ffffff'
const HAIR = '#5a2a12'
const HAIR_SHINE = '#8a4a22'
const HAIR_PIN = '#f6d365'

function paintHairdo(ctx: Ctx): void {
  // Behind the head (drawn under it): a towering beehive and two big side curls round the face.
  for (const side of [-1, 1]) {
    disc(ctx, side * 0.6, -0.05, 0.26, HAIR)
    disc(ctx, side * 0.66, 0.2, 0.2, HAIR)
  }
  ctx.beginPath()
  ctx.ellipse(0, -0.62, 0.66, 0.52, 0, 0, Math.PI * 2)
  finish(ctx, HAIR)
  ctx.beginPath()
  ctx.ellipse(0.04, -0.98, 0.44, 0.17, 0, 0, Math.PI * 2)
  finish(ctx, HAIR)
  // Its swirl and shine, and a sparkling pin on top.
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(-0.12, -0.78, 0.26, Math.PI * 1.05, Math.PI * 1.85)
  ctx.moveTo(0.38, -0.8)
  ctx.quadraticCurveTo(0.5, -0.66, 0.5, -0.5)
  ctx.strokeStyle = HAIR_SHINE
  ctx.lineWidth = 0.06
  ctx.stroke()
  disc(ctx, 0.28, -1.0, 0.07, HAIR_PIN)
  disc(ctx, 0.28, -1.0, 0.025, WHITE_SPARK, false)
}

const CAP_OLIVE = '#3b4a22'
const CAP_BAND = '#26301a'
const VISOR = '#15151b'

function paintGeneralCap(ctx: Ctx): void {
  // A peaked officer's cap: its wide top, a dark band, a gold badge, a black visor with gold braid.
  ctx.beginPath()
  ctx.moveTo(-0.5, -0.5)
  ctx.lineTo(-0.66, -0.8)
  ctx.quadraticCurveTo(0, -1.0, 0.66, -0.8)
  ctx.lineTo(0.5, -0.5)
  ctx.closePath()
  finish(ctx, CAP_OLIVE)
  box(ctx, -0.52, -0.66, 1.04, 0.17, 0.04, CAP_BAND)
  ctx.beginPath()
  ctx.ellipse(0.06, -0.48, 0.52, 0.1, 0, 0, Math.PI)
  ctx.closePath()
  finish(ctx, VISOR)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.3, -0.47)
  ctx.quadraticCurveTo(0.06, -0.41, 0.42, -0.47)
  ctx.strokeStyle = BADGE_GOLD
  ctx.lineWidth = 0.035
  ctx.stroke()
  // The badge: a wreath's two leaves round a gold disc.
  polygon(ctx, [-0.08, -0.6, -0.2, -0.7, -0.1, -0.78], BADGE_GOLD)
  polygon(ctx, [0.08, -0.6, 0.2, -0.7, 0.1, -0.78], BADGE_GOLD)
  disc(ctx, 0, -0.69, 0.08, BADGE_GOLD)
}

const CROWN = '#f2c230'
const CROWN_DARK = '#c99412'
const GEM_RED = '#e63946'
const GEM_BLUE = '#3a86ff'

function paintCrown(ctx: Ctx): void {
  // Five points on a band, a little tilted, with a gem on the band and a ball on each point.
  ctx.save()
  ctx.rotate(0.12)
  polygon(
    ctx,
    [-0.46, -0.55, -0.52, -0.98, -0.28, -0.78, -0.14, -1.06, 0, -0.8, 0.14, -1.06, 0.28, -0.78, 0.52, -0.98, 0.46, -0.55],
    CROWN,
  )
  box(ctx, -0.48, -0.66, 0.96, 0.14, 0.03, CROWN_DARK)
  for (const [x, y] of [[-0.52, -0.98], [-0.14, -1.06], [0.14, -1.06], [0.52, -0.98]] as const) disc(ctx, x, y, 0.05, CROWN)
  disc(ctx, 0, -0.59, 0.055, GEM_RED)
  disc(ctx, -0.28, -0.59, 0.04, GEM_BLUE)
  disc(ctx, 0.28, -0.59, 0.04, GEM_BLUE)
  ctx.restore()
}

const PARTY = '#3a86ff'
const PARTY_STRIPE = '#ffd23f'
const POMPOM = '#ff2e88'
/** The party hat's tilt, to his right (radians). */
const PARTY_TILT = 0.15

function paintPartyHat(ctx: Ctx): void {
  // A cone on the crown of his head, tipped to one side, with two stripes, a band and a pompom.
  ctx.save()
  ctx.rotate(PARTY_TILT)
  ctx.beginPath()
  ctx.moveTo(-0.34, -0.5)
  ctx.lineTo(0, -1.08)
  ctx.lineTo(0.34, -0.5)
  ctx.closePath()
  finish(ctx, PARTY)
  ctx.save()
  ctx.clip()
  ctx.fillStyle = PARTY_STRIPE
  ctx.fillRect(-0.4, -0.66, 0.8, 0.07)
  ctx.fillRect(-0.4, -0.86, 0.8, 0.06)
  ctx.restore()
  ctx.beginPath()
  ctx.ellipse(0, -0.5, 0.36, 0.07, 0, 0, Math.PI * 2)
  finish(ctx, PARTY_STRIPE)
  disc(ctx, 0, -1.08, 0.08, POMPOM)
  ctx.restore()
}

// Neck props: around the torso's top; the head (sunk into the torso) covers its middle.

const SCARF = '#f1faee'
const SCARF_STRIPE = '#e63946'

function paintScarf(ctx: Ctx): void {
  capsule(ctx, -0.32, 0.12, 0.32, 0.12, 0.16, SCARF)
  capsule(ctx, 0.08, 0.16, 0.12, 0.5, 0.13, SCARF)
  capsule(ctx, 0.2, 0.14, 0.28, 0.46, 0.12, SCARF)
  ctx.lineCap = 'butt'
  ctx.strokeStyle = SCARF_STRIPE
  ctx.lineWidth = 0.05
  ctx.beginPath()
  for (const x of [-0.26, -0.14, 0.26]) {
    ctx.moveTo(x, 0.06)
    ctx.lineTo(x, 0.18)
  }
  ctx.moveTo(0.04, 0.3)
  ctx.lineTo(0.16, 0.29)
  ctx.moveTo(0.05, 0.42)
  ctx.lineTo(0.17, 0.41)
  ctx.moveTo(0.18, 0.27)
  ctx.lineTo(0.29, 0.25)
  ctx.moveTo(0.21, 0.38)
  ctx.lineTo(0.32, 0.36)
  ctx.stroke()
}

const CORD = '#f1faee'
const WHISTLE = '#dfe3ea'

function paintWhistle(ctx: Ctx): void {
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.14, 0.04)
  ctx.lineTo(0.04, 0.3)
  ctx.lineTo(0.14, 0.04)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.03 + OUT
  ctx.stroke()
  ctx.strokeStyle = CORD
  ctx.lineWidth = 0.03
  ctx.stroke()
  box(ctx, 0.2, 0.29, 0.12, 0.07, 0.02, WHISTLE)
  box(ctx, 0.0, 0.26, 0.24, 0.14, 0.07, WHISTLE)
  disc(ctx, 0.09, 0.33, 0.03, INK, false)
}

// Hand props: around the right hand, held out and up.

const HORN = '#f1faee'
const HORN_BAND = '#e63946'
const HORN_MOUTH = '#2b2d42'

function paintMegaphone(ctx: Ctx): void {
  ctx.save()
  ctx.rotate(-0.55)
  polygon(ctx, [0.02, -0.08, 0.72, -0.32, 0.72, 0.32, 0.02, 0.08], HORN)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0.02, -0.08)
  ctx.lineTo(0.72, -0.32)
  ctx.lineTo(0.72, 0.32)
  ctx.lineTo(0.02, 0.08)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle = HORN_BAND
  ctx.fillRect(0.3, -0.4, 0.1, 0.8)
  ctx.restore()
  ctx.beginPath()
  ctx.ellipse(0.72, 0, 0.08, 0.32, 0, 0, Math.PI * 2)
  finish(ctx, HORN)
  ctx.beginPath()
  ctx.ellipse(0.73, 0, 0.05, 0.24, 0, 0, Math.PI * 2)
  finish(ctx, HORN_MOUTH, false)
  ctx.restore()
}

const POLE = '#6b4a2b'
const FLAG = '#7b3fb0'
const FLAG_STRIPE = '#f1faee'

function paintFlag(ctx: Ctx): void {
  const cloth = (c: Ctx) => {
    c.beginPath()
    c.moveTo(0.6, -1.5)
    c.quadraticCurveTo(0.83, -1.62, 1.05, -1.46)
    c.lineTo(1.02, -1.12)
    c.quadraticCurveTo(0.75, -1.28, 0.47, -1.16)
    c.closePath()
  }
  cloth(ctx)
  finish(ctx, FLAG)
  ctx.save()
  cloth(ctx)
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(0.5, -1.38)
  ctx.quadraticCurveTo(0.78, -1.46, 1.06, -1.32)
  ctx.lineTo(1.06, -1.24)
  ctx.quadraticCurveTo(0.78, -1.38, 0.5, -1.3)
  ctx.closePath()
  ctx.fillStyle = FLAG_STRIPE
  ctx.fill()
  ctx.restore()
  capsule(ctx, 0, 0.08, 0.6, -1.5, 0.06, POLE)
  disc(ctx, 0.6, -1.53, 0.05, BADGE_GOLD)
}

const BOARD = '#a0703a'
const PAPER = '#fbfbf7'
const CLIP = '#c9ced8'
const WRITING = 'rgba(29, 29, 39, 0.45)'

function paintClipboard(ctx: Ctx): void {
  box(ctx, -0.02, -0.5, 0.36, 0.46, 0.04, BOARD)
  box(ctx, 0.02, -0.44, 0.28, 0.36, 0.02, PAPER, false)
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const y of [-0.36, -0.28, -0.2]) {
    ctx.moveTo(0.07, y)
    ctx.lineTo(0.25, y)
  }
  ctx.strokeStyle = WRITING
  ctx.lineWidth = 0.025
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0.08, -0.14)
  ctx.lineTo(0.11, -0.11)
  ctx.lineTo(0.17, -0.17)
  ctx.strokeStyle = SCARF_STRIPE
  ctx.lineWidth = 0.03
  ctx.stroke()
  box(ctx, 0.08, -0.54, 0.16, 0.08, 0.02, CLIP)
}

const RING = '#e63946'
const RING_BAND = '#f1faee'

function paintRescueRing(ctx: Ctx): void {
  const cx = 0.26
  const cy = -0.06
  const ring = (c: Ctx) => {
    c.beginPath()
    c.arc(cx, cy, 0.3, 0, Math.PI * 2)
    c.moveTo(cx + 0.15, cy)
    c.arc(cx, cy, 0.15, 0, Math.PI * 2, true)
  }
  ring(ctx)
  ctx.fillStyle = RING
  ctx.fill()
  ctx.save()
  ring(ctx)
  ctx.clip()
  ctx.fillStyle = RING_BAND
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, 0.32, a - 0.22, a + 0.22)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  ring(ctx)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.stroke()
}

const WOOD = '#d08a45'
const WOOD_LIGHT = '#e8a865'
const GRIP = '#5c3a21'

function paintPaddle(ctx: Ctx): void {
  capsule(ctx, 0, 0, 0.13, -0.24, 0.09, GRIP)
  disc(ctx, 0.22, -0.44, 0.24, WOOD)
  disc(ctx, 0.22, -0.44, 0.16, WOOD_LIGHT, false)
}

const SKIN = '#f0c38e'
const KERCHIEF = '#fbfbf7'
const KERCHIEF_LACE = '#ff8fb8'

function paintHandkerchief(ctx: Ctx): void {
  // The forearm raised from the hand, and a white handkerchief waving over it for the hora.
  capsule(ctx, 0, 0, 0.1, -0.36, 0.1, SKIN)
  disc(ctx, 0.1, -0.38, 0.065, SKIN)
  const cloth = (c: Ctx) => {
    c.beginPath()
    c.moveTo(0.08, -0.42)
    c.quadraticCurveTo(0.2, -0.72, 0.16, -0.86)
    c.quadraticCurveTo(0.34, -0.8, 0.44, -0.84)
    c.quadraticCurveTo(0.56, -0.7, 0.5, -0.56)
    c.quadraticCurveTo(0.34, -0.56, 0.14, -0.4)
    c.closePath()
  }
  cloth(ctx)
  finish(ctx, KERCHIEF)
  ctx.save()
  cloth(ctx)
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(0.16, -0.78)
  ctx.quadraticCurveTo(0.32, -0.72, 0.46, -0.76)
  ctx.moveTo(0.44, -0.7)
  ctx.quadraticCurveTo(0.44, -0.62, 0.48, -0.58)
  ctx.strokeStyle = KERCHIEF_LACE
  ctx.lineWidth = 0.04
  ctx.stroke()
  ctx.restore()
}

// The deck in front of the DJ: around the hips, over his hands.

const DECK = '#26262e'
const DECK_EDGE = '#3c3c47'
const VINYL = '#0e0e12'
const LABEL = '#ff2e88'
const DECK_LIGHTS = ['#3a86ff', '#9be564', '#ff2e88'] as const

function paintTurntable(ctx: Ctx): void {
  capsule(ctx, -0.4, 0.02, -0.46, 0.28, 0.05, DECK_EDGE)
  capsule(ctx, 0.4, 0.02, 0.46, 0.28, 0.05, DECK_EDGE)
  box(ctx, -0.56, -0.16, 1.12, 0.2, 0.04, DECK)
  for (const x of [-0.28, 0.28]) {
    ctx.beginPath()
    ctx.ellipse(x, -0.16, 0.2, 0.07, 0, 0, Math.PI * 2)
    finish(ctx, VINYL)
    ctx.beginPath()
    ctx.ellipse(x, -0.16, 0.06, 0.025, 0, 0, Math.PI * 2)
    finish(ctx, LABEL, false)
  }
  capsule(ctx, 0.5, -0.22, 0.36, -0.15, 0.03, DECK_EDGE)
  DECK_LIGHTS.forEach((colour, k) => disc(ctx, -0.12 + k * 0.12, -0.05, 0.035, colour, false))
}

// The body's overlays: around the hips (the torso's bottom), the torso above (to -0.42).

const WHITE = '#f1faee'

function paintTeamShirt(ctx: Ctx): void {
  ctx.save()
  clipTorso(ctx)
  ctx.fillStyle = WHITE
  ctx.fillRect(-TORSO_W / 2, -0.11, TORSO_W, 0.07)
  ctx.restore()
  disc(ctx, 0.13, -0.2, 0.05, WHITE)
  disc(ctx, 0.13, -0.2, 0.025, BADGE_GOLD, false)
}

const BELT = '#2b2418'
const POCKET = 'rgba(0, 0, 0, 0.28)'

function paintUniform(ctx: Ctx): void {
  ctx.save()
  clipTorso(ctx)
  ctx.fillStyle = POCKET
  ctx.fillRect(-0.19, -0.2, 0.12, 0.05)
  ctx.fillRect(0.07, -0.2, 0.12, 0.05)
  ctx.fillStyle = BELT
  ctx.fillRect(-TORSO_W / 2, -0.07, TORSO_W, 0.07)
  ctx.restore()
  box(ctx, -0.045, -0.08, 0.09, 0.08, 0.01, BADGE_GOLD)
  disc(ctx, -0.13, -0.26, 0.04, BADGE_GOLD)
  box(ctx, 0.07, -0.27, 0.12, 0.04, 0.01, SCARF_STRIPE)
}

const POCKET_SQUARE = '#d62839'

function paintSuit(ctx: Ctx): void {
  ctx.save()
  clipTorso(ctx)
  polygon(ctx, [-0.1, -0.42, 0.1, -0.42, 0, -0.08], WHITE, false)
  ctx.beginPath()
  ctx.moveTo(-0.11, -0.42)
  ctx.lineTo(0, -0.08)
  ctx.lineTo(0.11, -0.42)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.stroke()
  ctx.restore()
  disc(ctx, 0, -0.04, 0.025, INK, false)
  polygon(ctx, [-0.21, -0.22, -0.13, -0.22, -0.17, -0.28], POCKET_SQUARE)
}

const SHORTS = '#e5262b'

function paintShorts(ctx: Ctx): void {
  polygon(ctx, [-0.18, -0.02, 0.18, -0.02, 0.18, 0.17, 0.03, 0.17, 0, 0.07, -0.03, 0.17, -0.18, 0.17], SHORTS)
  ctx.fillStyle = WHITE
  ctx.fillRect(0.13, 0.0, 0.03, 0.15)
  ctx.fillRect(-0.16, 0.0, 0.03, 0.15)
}

const RIBBON_COLOURS = [
  ['#e63946', '#3a86ff', '#f2c230'],
  ['#2a9d8f', '#f1faee', '#e63946'],
  ['#f2c230', '#7b3fb0', '#3a86ff'],
] as const

function paintRibbons(ctx: Ctx): void {
  // The general's ribbons: three rows of bright bars on a dark plate on his chest, below where his
  // head sits (the bars are too small for outlines of their own).
  box(ctx, 0.02, -0.255, 0.215, 0.16, 0.012, INK, false)
  RIBBON_COLOURS.forEach((row, r) => {
    row.forEach((colour, k) => box(ctx, 0.03 + k * 0.067, -0.245 + r * 0.047, 0.061, 0.04, 0.006, colour, false))
  })
}

const ROYAL = '#4b2a9e'
const ROYAL_STRIPE = '#f2c230'

function paintSwimShorts(ctx: Ctx): void {
  polygon(ctx, [-0.19, -0.03, 0.19, -0.03, 0.2, 0.19, 0.03, 0.19, 0, 0.08, -0.03, 0.19, -0.2, 0.19], ROYAL)
  ctx.fillStyle = ROYAL_STRIPE
  ctx.fillRect(-0.19, -0.03, 0.38, 0.04)
  ctx.fillRect(0.14, 0.01, 0.035, 0.16)
  ctx.fillRect(-0.175, 0.01, 0.035, 0.16)
}

const SEQUIN = '#f6d365'

function paintEveningDress(ctx: Ctx): void {
  // A gown from the waist to the floor, over the legs, with a gold sash and sequins.
  polygon(ctx, [-0.24, -0.06, 0.24, -0.06, 0.42, 0.31, 0.14, 0.33, 0, 0.31, -0.14, 0.33, -0.42, 0.31], DRESS)
  ctx.beginPath()
  ctx.moveTo(0.04, 0.0)
  ctx.quadraticCurveTo(0.12, 0.18, 0.1, 0.32)
  ctx.moveTo(-0.08, 0.02)
  ctx.quadraticCurveTo(-0.16, 0.18, -0.22, 0.32)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.lineWidth = 0.03
  ctx.stroke()
  box(ctx, -0.25, -0.1, 0.5, 0.07, 0.02, SEQUIN)
  for (const [x, y] of [[-0.25, 0.22], [0.22, 0.12], [-0.05, 0.14], [0.3, 0.26], [-0.14, 0.06], [0.1, 0.26]] as const) {
    disc(ctx, x, y, 0.025, SEQUIN, false)
  }
  ctx.save()
  clipTorso(ctx)
  for (const [x, y] of [[-0.16, -0.2], [0.14, -0.24], [0.0, -0.16]] as const) disc(ctx, x, y, 0.025, SEQUIN, false)
  ctx.restore()
}

// The referees' kit.

const OFFSIDE_RED = '#e5262b'
const OFFSIDE_YELLOW = '#ffd23f'

function paintOffsideFlag(ctx: Ctx): void {
  // Held up and out: the pole from the hand, the cloth off its top, red and yellow in quarters.
  const cloth = (c: Ctx) => {
    c.beginPath()
    c.moveTo(0.36, -0.86)
    c.lineTo(0.8, -0.9)
    c.lineTo(0.78, -0.56)
    c.lineTo(0.24, -0.54)
    c.closePath()
  }
  cloth(ctx)
  finish(ctx, OFFSIDE_RED)
  ctx.save()
  cloth(ctx)
  ctx.clip()
  ctx.fillStyle = OFFSIDE_YELLOW
  ctx.fillRect(0.2, -0.95, 0.32, 0.23)
  ctx.fillRect(0.52, -0.72, 0.32, 0.23)
  ctx.restore()
  cloth(ctx)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.stroke()
  capsule(ctx, 0.02, 0.06, 0.36, -0.86, 0.05, POLE)
}

const BOARD_CASE = '#2a2b33'
const BOARD_SCREEN = '#0b0b10'
const DIGIT_RED = '#ff3b3b'
const DIGIT_GREEN = '#3bff6e'

/** A seven-segment digit's lit segments (a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle). */
const SEGMENTS: Readonly<Record<number, string>> = { 7: 'abc', 9: 'abcdfg' }

function paintDigit(ctx: Ctx, digit: number, x: number, y: number, w: number, h: number, colour: string): void {
  const t = 0.05
  const half = h / 2
  const rects: Record<string, readonly [number, number, number, number]> = {
    a: [x, y, w, t],
    b: [x + w - t, y, t, half],
    c: [x + w - t, y + half, t, half],
    d: [x, y + h - t, w, t],
    e: [x, y + half, t, half],
    f: [x, y, t, half],
    g: [x, y + half - t / 2, w, t],
  }
  ctx.fillStyle = colour
  for (const s of SEGMENTS[digit] ?? '') {
    const [rx, ry, rw, rh] = rects[s]
    ctx.fillRect(rx, ry, rw, rh)
  }
}

function paintNumberBoard(ctx: Ctx): void {
  // The fourth official's board held up by its handle: a player off in red, one on in green.
  capsule(ctx, 0, 0.03, 0.18, -0.24, 0.07, BOARD_CASE)
  box(ctx, 0.08, -0.66, 0.74, 0.44, 0.06, BOARD_CASE)
  box(ctx, 0.12, -0.62, 0.66, 0.36, 0.03, BOARD_SCREEN, false)
  paintDigit(ctx, 9, 0.17, -0.58, 0.2, 0.28, DIGIT_RED)
  paintDigit(ctx, 7, 0.53, -0.58, 0.2, 0.28, DIGIT_GREEN)
  ctx.fillStyle = BOARD_CASE
  ctx.fillRect(0.44, -0.6, 0.02, 0.32)
}

const HEADSET = '#2b2d38'
const HEADSET_CUP = '#3a3d4a'
const HEADSET_LIGHT = '#3ad1ff'

function paintHeadset(ctx: Ctx): void {
  // A thin band over the head, a cup on the left ear, a pad on the right, the mic by his mouth.
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 0, 0.72, Math.PI + 0.45, -0.45)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.06 + OUT
  ctx.stroke()
  ctx.strokeStyle = HEADSET
  ctx.lineWidth = 0.06 - OUT
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-0.62, 0.12)
  ctx.quadraticCurveTo(-0.55, 0.42, -0.26, 0.38)
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.035 + OUT
  ctx.stroke()
  ctx.strokeStyle = HEADSET
  ctx.lineWidth = 0.035
  ctx.stroke()
  disc(ctx, -0.26, 0.38, 0.055, HEADSET)
  ctx.beginPath()
  ctx.ellipse(0.64, -0.02, 0.07, 0.15, 0, 0, Math.PI * 2)
  finish(ctx, HEADSET_CUP)
  ctx.beginPath()
  ctx.ellipse(-0.64, -0.02, 0.11, 0.2, 0, 0, Math.PI * 2)
  finish(ctx, HEADSET_CUP)
  box(ctx, -0.67, -0.1, 0.06, 0.16, 0.03, HEADSET_LIGHT, false)
}

const TABLET = '#22232c'
const PITCH = '#3f9e4d'
const PITCH_LINE = 'rgba(255, 255, 255, 0.85)'
const VAR_LINE = '#ff3b3b'
const KIT_BLUE = '#3a86ff'

function paintTablet(ctx: Ctx): void {
  // Held by its bottom edge: a replay on a green pitch, two players and the red offside line.
  box(ctx, 0.06, -0.46, 0.6, 0.42, 0.05, TABLET)
  box(ctx, 0.11, -0.41, 0.5, 0.32, 0.02, PITCH, false)
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.moveTo(0.11, -0.25)
  ctx.lineTo(0.61, -0.25)
  ctx.strokeStyle = PITCH_LINE
  ctx.lineWidth = 0.02
  ctx.stroke()
  disc(ctx, 0.3, -0.31, 0.04, '#ffffff', false)
  disc(ctx, 0.46, -0.19, 0.04, KIT_BLUE, false)
  ctx.fillStyle = VAR_LINE
  ctx.fillRect(0.4, -0.41, 0.025, 0.32)
}

// The stadium's kit.

const BUCKET = '#f77f00'
const BUCKET_BAND = '#1f1d26'

function paintBucketHat(ctx: Ctx): void {
  // A soft crown, a black band and a wide brim sloping down.
  ctx.beginPath()
  ctx.moveTo(-0.5, -0.5)
  ctx.quadraticCurveTo(-0.48, -0.92, 0, -0.92)
  ctx.quadraticCurveTo(0.48, -0.92, 0.5, -0.5)
  ctx.closePath()
  finish(ctx, BUCKET)
  box(ctx, -0.5, -0.62, 1.0, 0.12, 0.02, BUCKET_BAND, false)
  ctx.beginPath()
  ctx.moveTo(-0.5, -0.52)
  ctx.lineTo(0.5, -0.52)
  ctx.quadraticCurveTo(0.74, -0.48, 0.78, -0.36)
  ctx.quadraticCurveTo(0, -0.46, -0.78, -0.36)
  ctx.quadraticCurveTo(-0.74, -0.48, -0.5, -0.52)
  ctx.closePath()
  finish(ctx, BUCKET)
}

const HI_VIS = '#ff7a1a'
const REFLECTOR = '#dfe3ea'

function paintHiVis(ctx: Ctx): void {
  // A vest over the shirt: open down the middle, two silver reflective bands across.
  ctx.save()
  clipTorso(ctx)
  ctx.fillStyle = HI_VIS
  ctx.fillRect(-TORSO_W / 2, -TORSO_H, TORSO_W / 2 - 0.035, TORSO_H)
  ctx.fillRect(0.035, -TORSO_H, TORSO_W / 2 - 0.035, TORSO_H)
  ctx.fillStyle = REFLECTOR
  ctx.fillRect(-TORSO_W / 2, -0.25, TORSO_W / 2 - 0.035, 0.05)
  ctx.fillRect(0.035, -0.25, TORSO_W / 2 - 0.035, 0.05)
  ctx.fillRect(-TORSO_W / 2, -0.13, TORSO_W / 2 - 0.035, 0.05)
  ctx.fillRect(0.035, -0.13, TORSO_W / 2 - 0.035, 0.05)
  ctx.restore()
}

const FLARE_STICK = '#d62839'
const FLARE_GRIP = '#26262e'
const FLARE_GLOW = 'rgba(255, 70, 50, 0.4)'
const FLARE_FIRE = '#ff5a2a'
const FLARE_CORE = '#fff1c2'
const FLARE_SMOKE = 'rgba(214, 214, 222, 0.85)'

function paintFlare(ctx: Ctx): void {
  // A red stick held up and out (past his head), burning bright at its tip, smoke rising from it.
  capsule(ctx, 0, 0.04, 0.3, -0.52, 0.1, FLARE_STICK)
  capsule(ctx, 0, 0.04, 0.06, -0.12, 0.11, FLARE_GRIP)
  disc(ctx, 0.42, -0.96, 0.1, FLARE_SMOKE, false)
  disc(ctx, 0.52, -0.86, 0.08, FLARE_SMOKE, false)
  disc(ctx, 0.32, -1.02, 0.07, FLARE_SMOKE, false)
  disc(ctx, 0.33, -0.64, 0.24, FLARE_GLOW, false)
  ctx.beginPath()
  ctx.moveTo(0.24, -0.54)
  ctx.quadraticCurveTo(0.22, -0.7, 0.37, -0.86)
  ctx.quadraticCurveTo(0.46, -0.68, 0.4, -0.54)
  ctx.closePath()
  finish(ctx, FLARE_FIRE)
  ctx.beginPath()
  ctx.moveTo(0.28, -0.56)
  ctx.quadraticCurveTo(0.28, -0.66, 0.35, -0.75)
  ctx.quadraticCurveTo(0.39, -0.65, 0.36, -0.56)
  ctx.closePath()
  finish(ctx, FLARE_CORE, false)
}

const CUP_GOLD = '#f2c230'
const CUP_GOLD_DARK = '#c99412'
const CUP_PLINTH = '#3a2a1c'

function paintTrophy(ctx: Ctx): void {
  // Held up by its plinth: a black-wood plinth, a gold stem and a deep cup with two handles.
  box(ctx, 0.06, -0.14, 0.32, 0.14, 0.02, CUP_PLINTH)
  capsule(ctx, 0.22, -0.16, 0.22, -0.36, 0.08, CUP_GOLD_DARK)
  ctx.lineCap = 'round'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(0.22 + side * 0.2, -0.6, 0.1, side > 0 ? -Math.PI / 2 : Math.PI / 2, side > 0 ? Math.PI / 2 : (Math.PI * 3) / 2)
    ctx.strokeStyle = INK
    ctx.lineWidth = 0.05 + OUT
    ctx.stroke()
    ctx.strokeStyle = CUP_GOLD
    ctx.lineWidth = 0.05
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(-0.02, -0.76)
  ctx.lineTo(0.46, -0.76)
  ctx.quadraticCurveTo(0.44, -0.4, 0.22, -0.36)
  ctx.quadraticCurveTo(0.0, -0.4, -0.02, -0.76)
  ctx.closePath()
  finish(ctx, CUP_GOLD)
  ctx.beginPath()
  ctx.moveTo(0.06, -0.7)
  ctx.quadraticCurveTo(0.08, -0.5, 0.16, -0.45)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.lineWidth = 0.035
  ctx.stroke()
  box(ctx, 0.12, -0.2, 0.2, 0.05, 0.01, CUP_GOLD_DARK, false)
}

/** Each prop's anchor, layer, reach (its art plus its outline) and painter. */
export const PROP_ART: Readonly<Record<PropId, PropArt>> = {
  beret: { anchor: 'head', under: false, box: { left: 0.5, right: 0.74, up: 0.92, down: 0 }, paint: paintBeret },
  cap: { anchor: 'head', under: false, box: { left: 0.65, right: 0.87, up: 0.94, down: 0 }, paint: paintCap },
  headphones: { anchor: 'head', under: false, box: { left: 0.86, right: 0.86, up: 0.88, down: 0.26 }, paint: paintHeadphones },
  'head-tie': { anchor: 'head', under: false, box: { left: 0.65, right: 1.06, up: 0.52, down: 0.12 }, paint: paintHeadTie },
  sunglasses: { anchor: 'head', under: false, box: { left: 0.66, right: 0.66, up: 0.25, down: 0.08 }, paint: paintSunglasses },
  scarf: { anchor: 'neck', under: true, box: { left: 0.45, right: 0.45, up: 0.05, down: 0.6 }, paint: paintScarf },
  whistle: { anchor: 'neck', under: true, box: { left: 0.2, right: 0.38, up: 0.05, down: 0.46 }, paint: paintWhistle },
  megaphone: { anchor: 'hand', under: false, box: { left: 0.1, right: 0.92, up: 0.76, down: 0.15 }, paint: paintMegaphone },
  flag: { anchor: 'hand', under: false, box: { left: 0.08, right: 1.12, up: 1.68, down: 0.14 }, paint: paintFlag },
  clipboard: { anchor: 'hand', under: false, box: { left: 0.07, right: 0.39, up: 0.6, down: 0.02 }, paint: paintClipboard },
  'rescue-ring': { anchor: 'hand', under: false, box: { left: 0.09, right: 0.61, up: 0.41, down: 0.29 }, paint: paintRescueRing },
  paddle: { anchor: 'hand', under: false, box: { left: 0.07, right: 0.51, up: 0.73, down: 0.07 }, paint: paintPaddle },
  hairdo: { anchor: 'head', under: true, box: { left: 0.89, right: 0.89, up: 1.2, down: 0.43 }, paint: paintHairdo },
  handkerchief: { anchor: 'hand', under: false, box: { left: 0.08, right: 0.6, up: 0.92, down: 0.08 }, paint: paintHandkerchief },
  'general-cap': { anchor: 'head', under: false, box: { left: 0.71, right: 0.71, up: 0.98, down: 0 }, paint: paintGeneralCap },
  crown: { anchor: 'head', under: false, box: { left: 0.68, right: 0.7, up: 1.19, down: 0 }, paint: paintCrown },
  'party-hat': { anchor: 'head', under: false, box: { left: 0.4, right: 0.55, up: 1.2, down: 0 }, paint: paintPartyHat },
  ribbons: { anchor: 'hips', under: true, box: { left: 0, right: 0.24, up: 0.26, down: 0 }, paint: paintRibbons },
  turntable: { anchor: 'hips', under: false, box: { left: 0.62, right: 0.62, up: 0.3, down: 0.36 }, paint: paintTurntable },
  'team-shirt': { anchor: 'hips', under: true, box: { left: 0.27, right: 0.27, up: 0.45, down: 0.04 }, paint: paintTeamShirt },
  uniform: { anchor: 'hips', under: true, box: { left: 0.27, right: 0.27, up: 0.45, down: 0.04 }, paint: paintUniform },
  suit: { anchor: 'hips', under: true, box: { left: 0.27, right: 0.27, up: 0.45, down: 0.04 }, paint: paintSuit },
  shorts: { anchor: 'hips', under: true, box: { left: 0.21, right: 0.21, up: 0.05, down: 0.2 }, paint: paintShorts },
  'swim-shorts': { anchor: 'hips', under: true, box: { left: 0.23, right: 0.23, up: 0.06, down: 0.22 }, paint: paintSwimShorts },
  'evening-dress': { anchor: 'hips', under: true, box: { left: 0.45, right: 0.45, up: 0.45, down: 0.36 }, paint: paintEveningDress },
  'offside-flag': { anchor: 'hand', under: false, box: { left: 0.08, right: 0.86, up: 0.96, down: 0.12 }, paint: paintOffsideFlag },
  'number-board': { anchor: 'hand', under: false, box: { left: 0.08, right: 0.86, up: 0.7, down: 0.1 }, paint: paintNumberBoard },
  headset: { anchor: 'head', under: false, box: { left: 0.8, right: 0.76, up: 0.8, down: 0.48 }, paint: paintHeadset },
  tablet: { anchor: 'hand', under: false, box: { left: 0.02, right: 0.7, up: 0.5, down: 0.02 }, paint: paintTablet },
  'bucket-hat': { anchor: 'head', under: false, box: { left: 0.81, right: 0.81, up: 0.95, down: 0 }, paint: paintBucketHat },
  'hi-vis': { anchor: 'hips', under: true, box: { left: 0.27, right: 0.27, up: 0.45, down: 0.04 }, paint: paintHiVis },
  flare: { anchor: 'hand', under: false, box: { left: 0.09, right: 0.62, up: 1.14, down: 0.13 }, paint: paintFlare },
  trophy: { anchor: 'hand', under: false, box: { left: 0.13, right: 0.58, up: 0.8, down: 0.03 }, paint: paintTrophy },
}

// ---------- Painting and stamping ----------

interface PropSheet {
  readonly canvas: HTMLCanvasElement
  readonly metrics: PropMetrics
}

/** How many sheet scales are kept (a boss's and a character's, with room to spare). */
const KEPT_SCALES = 3

function paintProp(art: PropArt, ppm: number): PropSheet {
  const m = propMetrics(art.box, ppm)
  const canvas = document.createElement('canvas')
  canvas.width = m.width
  canvas.height = m.height
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ppm, 0, 0, ppm, m.anchorX, m.anchorY)
  art.paint(ctx)
  return { canvas, metrics: m }
}

/**
 * Draws bobbleheads dressed from the kit. Each prop is painted the first time it's needed at a
 * sheet scale and kept (for the last few scales), so a frame only stamps.
 */
export interface LookDrawer {
  /**
   * The bobblehead at `feet` and `scale` (CSS px per bobblehead metre) in `look`'s shirt, with its
   * overlays and neck props under the head, and its hat, glasses, held prop and extra over it.
   */
  draw(
    ctx: Ctx,
    feet: ScreenPoint,
    scale: number,
    dpr: number,
    look: BossLook,
    drawHead: DrawHead,
    edge?: BobbleEdge,
    /** The head (and what is worn on it) this many times its usual size: the `bobble` cheat. */
    headScale?: number,
  ): void
}

export function createLookDrawer(): LookDrawer {
  const scales = new Map<number, Map<PropId, PropSheet>>()
  // The figure being drawn, for `dressedHead` (one closure, reused every frame).
  let layout: BobbleLayout = BODY
  let figureScale = 1
  let headK = 1
  let ppm = 1
  let px = 1
  let snap = 1
  let current: BossLook = BOSS_LOOKS['mini-boss']
  let head: DrawHead = () => {}

  function sheet(id: PropId): PropSheet {
    let sheets = scales.get(ppm)
    if (sheets === undefined) {
      if (scales.size >= KEPT_SCALES) scales.delete(scales.keys().next().value!)
      sheets = new Map()
      scales.set(ppm, sheets)
    }
    let s = sheets.get(id)
    if (s === undefined) {
      s = paintProp(PROP_ART[id], ppm)
      sheets.set(id, s)
    }
    return s
  }

  function stamp(ctx: Ctx, id: PropId | null, under: boolean): void {
    if (id === null || PROP_ART[id].under !== under) return
    const s = sheet(id)
    const m = s.metrics
    const a = propAnchor(layout, PROP_ART[id].anchor)
    // What is worn on the head grows with it (a bigger head: the sheet stretched, it's a cheat).
    const k = PROP_ART[id].anchor === 'head' ? px * headK : px
    // The anchor snapped to a device pixel; the sheet's anchor is a whole sheet pixel.
    const x = Math.round(a.x * snap) / snap - m.anchorX * k
    const y = Math.round(a.y * snap) / snap - m.anchorY * k
    ctx.drawImage(s.canvas, x, y, m.width * k, m.height * k)
  }

  const dressedHead: DrawHead = (ctx, at, radius) => {
    stamp(ctx, current.body, true)
    stamp(ctx, current.head, true)
    stamp(ctx, current.hand, true)
    stamp(ctx, current.extra, true)
    head(ctx, at, radius)
    stamp(ctx, current.body, false)
    stamp(ctx, current.head, false)
    stamp(ctx, current.hand, false)
    stamp(ctx, current.extra, false)
    stamp(ctx, current.hat ?? null, false)
  }

  return {
    draw(ctx, feet, scale, dpr, look, drawHead, edge, headScale = 1) {
      figureScale = Math.max(0, scale)
      if (figureScale <= 0) return
      headK = Math.max(0, headScale)
      layout = bobbleLayout(feet, figureScale, headK)
      ppm = spritePpm(figureScale, dpr)
      px = figureScale / ppm
      snap = dpr > 0 ? dpr : 1
      current = look
      head = drawHead
      drawBobblehead(ctx, feet, figureScale, look.shirt, dressedHead, edge, headK)
    },
  }
}

/**
 * Paints hat `id` on its own (a picker's swatch), centred on `x`, `y` and fitted into a square of
 * `size` px of `ctx`'s current space. Painted afresh each call: for a few still buttons only.
 */
export function paintHat(ctx: Ctx, id: HatId, x: number, y: number, size: number): void {
  const art = PROP_ART[HAT_PROPS[id]]
  const b = art.box
  const span = Math.max(b.left + b.right, b.up + b.down)
  if (!(span > 0) || !(size > 0)) return
  const s = size / span
  ctx.save()
  ctx.translate(x - ((b.right - b.left) / 2) * s, y - ((b.down - b.up) / 2) * s)
  ctx.scale(s, s)
  art.paint(ctx)
  ctx.restore()
}
