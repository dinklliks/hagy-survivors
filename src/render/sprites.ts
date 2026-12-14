// The shouters' looks: each kind is painted once into a small sprite sheet (two walk frames and a
// white hit-flash frame, facing right, then the same three mirrored to face left) at the screen's
// device pixels per metre, then stamped with `drawImage`. A sheet is repainted only when the scale
// or the pixel ratio changes (a rotation, a laptop window resized), never per frame.
//
// Each kind has its own silhouette and colours, so they read apart at a glance on a phone:
// - kid: small, a big round head in a blue cap, a pink shirt, both arms up shouting;
// - scooter rider: low and wide on a cyan kick scooter, a lime helmet, a violet hoodie, speed lines;
// - megaphone person: big and tall, a green shirt, a raised fist, a white-and-red megaphone with
//   shout rings;
// - fan: a tangerine jersey with a white stripe, face paint, a striped scarf held up over the head
//   (a fan on יו"ר האוהדים's guard ring wears his colours: a purple jersey, a white stripe and gold
//   face paint; its own sheet, `guardFan`);
// - the fans' bus: a tangerine minibus in the same colours, fans' heads in its windows, a scarf
//   flying from its roof (so its fans read as having come out of it);
// - an elite (events.ts): any walking kind's frames with a gold rim outside its outline (`elite`);
// - the DJ's speaker stack (a static thing he puts down, no shouter): a wide black bass cabinet
//   under a smaller one, grey cones, magenta lights in the beat waves' colour (`SPEAKER_STACK_GLOW`);
//   wider and lower than the hall's breakable speaker on its tripod, and both frames the same (it
//   doesn't walk);
// - the lifeguard's tower (a static thing he puts down): a white hut under a red roof on four
//   wooden stilts with a ladder, a red flag on top; taller than anyone in the crowd, so it reads as
//   his place to go back to, and still like the speakers.
// Every shape has a dark outline, so they stand off the grey street. Nobody is yellow: that's
// Hagy's colour.
// Bosses have no sheet: they are big bobbleheads with a face (render/scene.ts).
//
// The art is drawn in metres around the shouter's ground point (its position in the pool), facing
// right with +y down.
//
// The "שקט" XP tokens are stamped the same way (`createTokenSprites`): a rounded sign with the
// word on it, in three sizes by what it's worth (mint, then sky blue, then a big white one for XP
// folded together), each sheet holding its ground shadow and its body as two frames, so the body
// can bob over a still shadow. The word is painted in device pixels (not scaled from metres), so
// it's crisp; on a 390 px phone the smallest sign is about 32 x 18 CSS px with 13 px bold letters
// (27 x 14 px with 11 px letters on a 320 px one).
//
// The street objects are stamped the same way (`createObjectSprites`), one sheet per kind with its
// shadow and its body as two frames: a forest-green wheelie bin, a wooden kiosk under a red-and-sand
// awning, a stack of off-white plastic chairs. Each has a dark outline, and none wears the crowd's
// colours (pink, blue, cyan, lime, violet) or the tokens' (mint, sky blue, pure white). `OBJECT_BOXES`
// keeps each within OBJECT_MAX_WIDTH x OBJECT_MAX_HEIGHT, so one on the spawn rectangle never shows.
//
// The loot on the street (`createLootSprites`): the three foods (a falafel in a pita, a watermelon
// slice, an orange ice pop) and the magnet (a red horseshoe with silver tips), each a sheet with a
// soft glow and its shadow as one frame (stamped under the crowd) and its body as another (stamped
// over it, bobbing). Food is warm (sand, brown, red, orange) and every body wears a white rim
// outside its dark outline, so none reads as a "שקט" token (a rounded sign in mint, sky blue or
// white) or a shouter. All share `LOOT_BOX`, a little smaller than the "חגי" bubble. The chest a
// mini-boss leaves is bigger than any food (`CHEST_BOX`): a plain golden box with a domed lid,
// darker gold bands and a pale lock plate, a wide golden glow under it, and a slow shine (a soft
// white band sweeping across it, `chestShine`, painted once as CHEST_SHINE_STEPS frames clipped to
// its shape; none under reduced motion). It sits on the ground: no bob. An elite's small chest
// (`SMALL_CHEST_BOX`) is the same chest at 0.62 its size, with a smaller glow.
//
// `spriteMetrics`, `spritePpm`, `frameColumn`, `walkStep`, `faceRight`, `tokenTier`, `tokenBob`
// and `chestShine` are pure and tested; painting touches the DOM and is checked in the dev server.

import { CHEST_SHINE_PERIOD, MAX_SPRITE_PPM, XP_TOKEN_BIG, XP_TOKEN_BOB_PERIOD, XP_TOKEN_MID } from '../game/tuning.ts'
import type { FixedKindId, FoodLook, Ms, ObjectKindId, ShouterKindId } from '../game/types.ts'

// ---------- Pure helpers ----------

/** A sprite's extent around the ground point, in metres (left and right are the same, so it mirrors in place). */
export interface SpriteBox {
  readonly halfWidth: number
  /** How far it reaches above the ground point. */
  readonly top: number
  /** How far it reaches below it (feet, the shadow). */
  readonly bottom: number
}

/** One frame's size and the ground point inside it, in whole sheet (device) pixels. */
export interface SpriteMetrics {
  readonly width: number
  readonly height: number
  readonly anchorX: number
  readonly anchorY: number
}

/**
 * A frame's pixel size at `ppm` pixels per metre, rounded up so nothing is cut off. The width is
 * even and the anchor sits exactly in its middle, so a mirrored frame keeps the same anchor; the
 * anchor is a whole pixel, so a snapped stamp lands on whole device pixels.
 */
export function spriteMetrics(box: SpriteBox, ppm: number): SpriteMetrics {
  const p = ppm > 0 ? ppm : 1
  const half = Math.max(1, Math.ceil(box.halfWidth * p))
  const above = Math.max(1, Math.ceil(box.top * p))
  const below = Math.max(0, Math.ceil(box.bottom * p))
  return { width: 2 * half, height: above + below, anchorX: half, anchorY: above }
}

/** Sheet pixels per metre for a camera scale (CSS px per metre) at a pixel ratio, capped at MAX_SPRITE_PPM. */
export function spritePpm(scale: number, dpr: number): number {
  return Math.min(MAX_SPRITE_PPM, Math.max(1, scale * (dpr > 0 ? dpr : 1)))
}

/**
 * The frames of a sheet, per facing: two walk frames, the white hit flash, then the frost (frame 0
 * tinted ice blue: a shouter the stopwatch froze).
 */
export type SpriteFrame = 0 | 1 | 2 | 3
export const FLASH_FRAME = 2 satisfies SpriteFrame
export const FROST_FRAME = 3 satisfies SpriteFrame
/** Frames per facing; a sheet holds both facings, right first. */
export const FRAMES_PER_FACING = 4

/** A frame's column in its sheet: right-facing frames first, then the mirrored left-facing ones. */
export function frameColumn(frame: SpriteFrame, right: boolean): number {
  return (right ? 0 : FRAMES_PER_FACING) + frame
}

/** Spreads neighbours' steps apart (the golden ratio), so a crowd doesn't march in step. */
const STEP_SPREAD = 0.618034

/**
 * Which walk frame (0 or 1) shouter `slot` shows at run time `elapsed`, each frame lasting
 * `period` ms. Driven by the run clock, so the crowd freezes on pause and once the run is over.
 */
export function walkStep(elapsed: Ms, slot: number, period: Ms): 0 | 1 {
  if (!(period > 0)) return 0
  return (Math.floor(Math.max(0, elapsed) / period + slot * STEP_SPREAD) & 1) as 0 | 1
}

/**
 * Whether a shouter faces right, given its last facing and how far Hagy is to its right (`dx`,
 * metres; negative is to its left). It turns only once he is past `deadBand` on the other side.
 */
export function faceRight(wasRight: boolean, dx: number, deadBand: number): boolean {
  if (dx > deadBand) return true
  if (dx < -deadBand) return false
  return wasRight
}

// ---------- The art ----------

type Ctx = CanvasRenderingContext2D
type Step = 0 | 1

interface KindArt {
  readonly box: SpriteBox
  /** The shadow on the ground under it (radii in metres), painted under the body. */
  readonly shadowX: number
  readonly shadowY: number
  /** Paints the body facing right, around the ground point, in metres. */
  readonly body: (ctx: Ctx, step: Step) => void
}

const INK = '#1d1d27'
/** Outline width, in metres: about 1.5 CSS px on a phone. */
const OUT = 0.045
const SHADOW = 'rgba(0, 0, 0, 0.32)'
const FLASH = 'rgba(255, 255, 255, 0.92)'
/** The frost frame's tint over the body: the body shows through, ice blue. */
const FROST = 'rgba(140, 210, 255, 0.55)'

/** A limb or a torso: a round-capped thick line with an outline. */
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

/** Fills the current path, then outlines it (or not). */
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

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, outline = true): void {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  finish(ctx, fill, outline)
}

/** A rounded rectangle (by hand: `roundRect` is missing on older iPhones). */
function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, outline = true): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
  finish(ctx, fill, outline)
}

/** The top half of a circle (a cap, a helmet, hair), closed along its flat side. */
function dome(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath()
  ctx.arc(x, y, r, Math.PI, 0)
  ctx.closePath()
  finish(ctx, fill)
}

/** An outlined line (speed lines, shout rings, brows' partners). */
function stroke(ctx: Ctx, width: number, colour: string, path: () => void): void {
  ctx.lineCap = 'round'
  ctx.beginPath()
  path()
  ctx.strokeStyle = INK
  ctx.lineWidth = width + OUT
  ctx.stroke()
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.stroke()
}

// The kid: small and round-headed, both arms up shouting, waving in turn.
const KID_SKIN = '#f5c7a0'
const KID_SHIRT = '#ff5d8f'
const KID_STRIPE = '#fff3f6'
const KID_SHORTS = '#1d3557'
const KID_CAP = '#3a86ff'
const SHOE = '#2b2d42'
const MOUTH = '#7a1f2b'

function paintKid(ctx: Ctx, step: Step): void {
  const b = step === 1 ? -0.03 : 0
  const backLift = step === 0 ? 0 : -0.07
  const frontLift = step === 0 ? -0.07 : 0
  // Legs and shoes.
  capsule(ctx, -0.08, -0.36 + b, -0.08, -0.07 + backLift, 0.1, KID_SKIN)
  capsule(ctx, 0.08, -0.36 + b, 0.08, -0.07 + frontLift, 0.1, KID_SKIN)
  oval(ctx, -0.06, -0.04 + backLift, 0.085, 0.05, SHOE)
  oval(ctx, 0.11, -0.04 + frontLift, 0.085, 0.05, SHOE)
  // Arms up, one higher than the other, swapping each step.
  const frontHand = step === 0 ? [0.31, -1.0] : [0.33, -0.84]
  const backHand = step === 0 ? [-0.31, -0.84] : [-0.29, -1.0]
  capsule(ctx, -0.14, -0.62 + b, backHand[0], backHand[1] + b, 0.09, KID_SKIN)
  capsule(ctx, 0.14, -0.62 + b, frontHand[0], frontHand[1] + b, 0.09, KID_SKIN)
  disc(ctx, backHand[0], backHand[1] + b, 0.06, KID_SKIN)
  disc(ctx, frontHand[0], frontHand[1] + b, 0.06, KID_SKIN)
  // Shorts, then the striped shirt.
  box(ctx, -0.17, -0.45 + b, 0.34, 0.15, 0.05, KID_SHORTS)
  box(ctx, -0.19, -0.7 + b, 0.38, 0.31, 0.1, KID_SHIRT)
  ctx.fillStyle = KID_STRIPE
  ctx.fillRect(-0.165, -0.575 + b, 0.33, 0.055)
  // Head, cap with its brim toward Hagy, eyes, a big shouting mouth.
  const hy = -0.92 + b
  disc(ctx, 0.03, hy, 0.235, KID_SKIN)
  dome(ctx, 0.03, hy - 0.025, 0.24, KID_CAP)
  oval(ctx, 0.25, hy - 0.035, 0.14, 0.045, KID_CAP)
  disc(ctx, 0.04, hy + 0.045, 0.032, INK, false)
  disc(ctx, 0.15, hy + 0.045, 0.032, INK, false)
  oval(ctx, 0.13, hy + 0.15, 0.06, 0.055, MOUTH)
}

// The scooter rider: low and wide, one foot on the deck, the other kicking.
const SCOOT_SKIN = '#d9a07a'
const SCOOT_HOODIE = '#8e5cf7'
const SCOOT_JEANS = '#3d5a80'
const SCOOT_HELMET = '#9be564'
const SCOOT_DECK = '#2ec4b6'
const SCOOT_STEM = '#c9ced8'
const WHEEL = '#22223b'
const HUB = '#e6e8ef'
const SPEED = '#f1f3f8'

function paintScooter(ctx: Ctx, step: Step): void {
  // Speed lines behind, sliding back each step.
  const o = step === 0 ? 0 : -0.07
  stroke(ctx, 0.035, SPEED, () => {
    ctx.moveTo(-0.36 + o, -0.52)
    ctx.lineTo(-0.48 + o, -0.52)
    ctx.moveTo(-0.3 + o, -0.74)
    ctx.lineTo(-0.44 + o, -0.74)
  })
  // The kicking leg: on the ground pushing, then lifted behind.
  const foot = step === 0 ? [-0.24, -0.05] : [-0.34, -0.24]
  capsule(ctx, -0.02, -0.48, foot[0], foot[1], 0.11, SCOOT_JEANS)
  oval(ctx, foot[0] - 0.02, foot[1] + 0.01, 0.085, 0.05, SHOE)
  // The scooter: deck, wheels, stem.
  box(ctx, -0.4, -0.17, 0.75, 0.075, 0.035, SCOOT_DECK)
  for (const wx of [-0.33, 0.34]) {
    disc(ctx, wx, -0.075, 0.075, WHEEL)
    disc(ctx, wx, -0.075, 0.028, HUB, false)
  }
  capsule(ctx, 0.33, -0.13, 0.25, -0.98, 0.055, SCOOT_STEM)
  // The standing leg, on the deck.
  capsule(ctx, 0.01, -0.48, 0.04, -0.2, 0.11, SCOOT_JEANS)
  oval(ctx, 0.08, -0.2, 0.085, 0.05, SHOE)
  // Leaning forward: torso, the arm to the handlebar.
  capsule(ctx, -0.02, -0.5, 0.09, -0.8, 0.28, SCOOT_HOODIE)
  capsule(ctx, 0.1, -0.78, 0.24, -0.93, 0.085, SCOOT_HOODIE)
  disc(ctx, 0.25, -0.95, 0.05, SCOOT_SKIN)
  // Head in a helmet with a stripe, an eye toward Hagy, an open "wheee".
  const hy = -1.04
  disc(ctx, 0.14, hy, 0.2, SCOOT_SKIN)
  dome(ctx, 0.13, hy - 0.03, 0.215, SCOOT_HELMET)
  ctx.fillStyle = INK
  ctx.fillRect(0.11, hy - 0.24, 0.045, 0.2)
  disc(ctx, 0.25, hy + 0.04, 0.03, INK, false)
  oval(ctx, 0.27, hy + 0.12, 0.045, 0.04, MOUTH)
}

// The megaphone person: big, a fist up, the megaphone at the mouth, shout rings pulsing out.
const MEGA_SKIN = '#c68a62'
const MEGA_SHIRT = '#2a9d8f'
const MEGA_BELLY = '#3fb8a8'
const MEGA_TROUSERS = '#33415c'
const MEGA_HAIR = '#3b2a20'
const MEGA_HORN = '#f1faee'
const MEGA_BAND = '#e63946'
const SHOUT = '#ffffff'

function paintMegaphone(ctx: Ctx, step: Step): void {
  const b = step === 1 ? -0.025 : 0
  const backLift = step === 0 ? 0 : -0.06
  const frontLift = step === 0 ? -0.06 : 0
  // Legs and shoes.
  capsule(ctx, -0.12, -0.5 + b, -0.12, -0.09 + backLift, 0.15, MEGA_TROUSERS)
  capsule(ctx, 0.12, -0.5 + b, 0.12, -0.09 + frontLift, 0.15, MEGA_TROUSERS)
  oval(ctx, -0.09, -0.05 + backLift, 0.115, 0.06, SHOE)
  oval(ctx, 0.16, -0.05 + frontLift, 0.115, 0.06, SHOE)
  // The fist up, pumping.
  const fist = step === 0 ? [-0.4, -1.32] : [-0.43, -1.18]
  capsule(ctx, -0.22, -0.98 + b, fist[0], fist[1] + b, 0.13, MEGA_SHIRT)
  disc(ctx, fist[0], fist[1] + b, 0.075, MEGA_SKIN)
  // Torso and belly, trousers' top.
  box(ctx, -0.29, -0.58 + b, 0.58, 0.12, 0.05, MEGA_TROUSERS)
  box(ctx, -0.31, -1.1 + b, 0.62, 0.6, 0.18, MEGA_SHIRT)
  oval(ctx, 0.05, -0.74 + b, 0.19, 0.14, MEGA_BELLY, false)
  // Head, hair, angry brows and eyes toward Hagy.
  const hy = -1.33 + b
  disc(ctx, 0.02, hy, 0.25, MEGA_SKIN)
  dome(ctx, -0.01, hy - 0.06, 0.25, MEGA_HAIR)
  disc(ctx, 0.07, hy + 0.02, 0.032, INK, false)
  disc(ctx, 0.18, hy + 0.02, 0.032, INK, false)
  stroke(ctx, 0.035, INK, () => {
    ctx.moveTo(0.02, hy - 0.08)
    ctx.lineTo(0.11, hy - 0.04)
    ctx.moveTo(0.14, hy - 0.04)
    ctx.lineTo(0.23, hy - 0.08)
  })
  // The arm holding the megaphone to the mouth.
  capsule(ctx, 0.2, -0.98 + b, 0.3, hy + 0.17, 0.13, MEGA_SHIRT)
  disc(ctx, 0.3, hy + 0.15, 0.07, MEGA_SKIN)
  // The megaphone: a cone widening toward Hagy, a red band near the bell.
  const my = hy + 0.08
  ctx.beginPath()
  ctx.moveTo(0.17, my - 0.045)
  ctx.lineTo(0.6, my - 0.15)
  ctx.lineTo(0.6, my + 0.15)
  ctx.lineTo(0.17, my + 0.045)
  ctx.closePath()
  finish(ctx, MEGA_HORN)
  ctx.beginPath()
  ctx.moveTo(0.47, my - 0.118)
  ctx.lineTo(0.55, my - 0.138)
  ctx.lineTo(0.55, my + 0.138)
  ctx.lineTo(0.47, my + 0.118)
  ctx.closePath()
  finish(ctx, MEGA_BAND)
  // Shout rings out of the bell, moving out each step.
  const r0 = step === 0 ? 0.1 : 0.15
  stroke(ctx, 0.04, SHOUT, () => {
    for (const r of [r0, r0 + 0.1]) {
      ctx.moveTo(0.6 + r * Math.cos(-0.7), my + r * Math.sin(-0.7))
      ctx.arc(0.6, my, r, -0.7, 0.7)
    }
  })
}

// The fan: a tangerine jersey with a white stripe, face paint, a striped scarf held up over the
// head with both hands, swinging side to side each step.
const FAN_SKIN = '#e0a47c'
const FAN_JERSEY = '#f77f00'
const FAN_STRIPE = '#fff8ef'
const FAN_SHORTS = '#14213d'
const FAN_HAIR = '#2b1d14'
const FAN_PAINT = '#f77f00'
/** A guard-ring fan: the fans' chairman's colours (his flag's purple, white, his badge's gold). */
const GUARD_JERSEY = '#7b3fb0'
const GUARD_STRIPE = '#f1faee'
const GUARD_PAINT = '#e8b923'

/** The fan's colours: jersey (and scarf), stripe, face paint. */
interface FanColours {
  readonly jersey: string
  readonly stripe: string
  readonly paint: string
}

const FAN_COLOURS: FanColours = { jersey: FAN_JERSEY, stripe: FAN_STRIPE, paint: FAN_PAINT }
const GUARD_FAN_COLOURS: FanColours = { jersey: GUARD_JERSEY, stripe: GUARD_STRIPE, paint: GUARD_PAINT }

function paintFan(ctx: Ctx, step: Step): void {
  paintFanIn(ctx, step, FAN_COLOURS)
}

function paintGuardFan(ctx: Ctx, step: Step): void {
  paintFanIn(ctx, step, GUARD_FAN_COLOURS)
}

function paintFanIn(ctx: Ctx, step: Step, colours: FanColours): void {
  const b = step === 1 ? -0.035 : 0
  const backLift = step === 0 ? 0 : -0.07
  const frontLift = step === 0 ? -0.07 : 0
  // Legs and shoes.
  capsule(ctx, -0.1, -0.42 + b, -0.1, -0.08 + backLift, 0.12, FAN_SKIN)
  capsule(ctx, 0.1, -0.42 + b, 0.1, -0.08 + frontLift, 0.12, FAN_SKIN)
  oval(ctx, -0.07, -0.045 + backLift, 0.095, 0.055, SHOE)
  oval(ctx, 0.13, -0.045 + frontLift, 0.095, 0.055, SHOE)
  // The scarf held up over the head, tilting one way then the other.
  const tilt = step === 0 ? 0.08 : -0.08
  const sl = [-0.36, -1.47 + b - tilt]
  const sr = [0.38, -1.47 + b + tilt]
  capsule(ctx, -0.17, -0.92 + b, sl[0], sl[1], 0.1, colours.jersey)
  capsule(ctx, 0.17, -0.92 + b, sr[0], sr[1], 0.1, colours.jersey)
  capsule(ctx, sl[0], sl[1] - 0.02, sr[0], sr[1] - 0.02, 0.12, colours.stripe)
  stroke(ctx, 0.05, colours.jersey, () => {
    for (const t of [0.2, 0.5, 0.8]) {
      const cx = sl[0] + (sr[0] - sl[0]) * t
      const cy = sl[1] + (sr[1] - sl[1]) * t - 0.02
      ctx.moveTo(cx, cy - 0.035)
      ctx.lineTo(cx, cy + 0.035)
    }
  })
  disc(ctx, sl[0], sl[1], 0.065, FAN_SKIN)
  disc(ctx, sr[0], sr[1], 0.065, FAN_SKIN)
  // Shorts, then the jersey with its stripe.
  box(ctx, -0.21, -0.52 + b, 0.42, 0.16, 0.05, FAN_SHORTS)
  box(ctx, -0.24, -0.96 + b, 0.48, 0.5, 0.12, colours.jersey)
  ctx.fillStyle = colours.stripe
  ctx.fillRect(-0.04, -0.94 + b, 0.08, 0.46)
  // Head, hair, painted cheeks, a wide-open chant.
  const hy = -1.13 + b
  disc(ctx, 0.03, hy, 0.21, FAN_SKIN)
  dome(ctx, 0.01, hy - 0.04, 0.21, FAN_HAIR)
  disc(ctx, 0.06, hy + 0.03, 0.03, INK, false)
  disc(ctx, 0.16, hy + 0.03, 0.03, INK, false)
  ctx.fillStyle = colours.paint
  ctx.fillRect(-0.04, hy + 0.06, 0.06, 0.04)
  ctx.fillRect(0.17, hy + 0.06, 0.06, 0.04)
  oval(ctx, 0.13, hy + 0.13, 0.055, 0.05, MOUTH)
}

// The fans' bus: a tangerine minibus in the fans' colours, its front toward Hagy, fans' heads in
// the windows, a scarf flying from the roof; it rocks on its wheels each step.
const BUS_BODY = '#f77f00'
const BUS_ROOF = '#fff8ef'
const BUS_SKIRT = '#b85c00'
const BUS_GLASS = '#9fd3f0'
const BUS_LIGHT = '#fff3b0'

function paintBus(ctx: Ctx, step: Step): void {
  const b = step === 1 ? -0.04 : 0
  // Wheels (still), then the body rocking over them.
  for (const wx of [-0.82, 0.78]) {
    disc(ctx, wx, -0.2, 0.2, WHEEL)
    disc(ctx, wx, -0.2, 0.075, HUB, false)
  }
  box(ctx, -1.25, -1.72 + b, 2.48, 1.42, 0.22, BUS_BODY)
  box(ctx, -1.25, -0.56 + b, 2.48, 0.22, 0.08, BUS_SKIRT)
  box(ctx, -1.18, -1.86 + b, 2.2, 0.2, 0.08, BUS_ROOF)
  // The side windows, a fan in each, then the windshield at the front.
  for (let w = 0; w < 4; w++) {
    const wx = -1.12 + w * 0.5
    box(ctx, wx, -1.5 + b, 0.42, 0.44, 0.06, BUS_GLASS)
    const fx = wx + 0.21
    const fy = -1.2 + b + (w % 2 === step ? -0.04 : 0)
    disc(ctx, fx, fy, 0.13, FAN_SKIN, false)
    dome(ctx, fx, fy - 0.025, 0.13, FAN_HAIR)
    oval(ctx, fx + 0.04, fy + 0.06, 0.035, 0.03, MOUTH, false)
  }
  ctx.beginPath()
  ctx.moveTo(0.9, -1.5 + b)
  ctx.lineTo(1.14, -1.5 + b)
  ctx.lineTo(1.2, -1.0 + b)
  ctx.lineTo(0.9, -1.0 + b)
  ctx.closePath()
  finish(ctx, BUS_GLASS)
  // A white stripe along the side, a headlight, a door.
  ctx.fillStyle = BUS_ROOF
  ctx.fillRect(-1.2, -0.9 + b, 2.38, 0.1)
  box(ctx, 0.55, -0.98 + b, 0.28, 0.5, 0.04, BUS_SKIRT)
  disc(ctx, 1.14, -0.72 + b, 0.07, BUS_LIGHT)
  // The scarf flying back from the roof.
  const flap = step === 0 ? 0 : 0.08
  stroke(ctx, 0.11, FAN_STRIPE, () => {
    ctx.moveTo(0.6, -1.88 + b)
    ctx.quadraticCurveTo(0.1, -2.0 + b - flap, -0.4, -1.92 + b + flap)
  })
  stroke(ctx, 0.05, FAN_JERSEY, () => {
    ctx.moveTo(0.3, -1.97 + b - flap / 2)
    ctx.lineTo(0.3, -1.89 + b - flap / 2)
    ctx.moveTo(-0.1, -1.98 + b)
    ctx.lineTo(-0.1, -1.9 + b)
  })
}

// The DJ's speaker stack: a wide bass cabinet, a smaller one on it, magenta lights.
const STACK = '#22222b'
const STACK_TRIM = '#3a3a48'
const STACK_CONE = '#80828f'
const STACK_CONE_DARK = '#454652'
/** The stack's lights, and the beat waves' colour on the ground (scene.ts), as `r, g, b`. */
export const SPEAKER_STACK_GLOW = '255, 61, 214'

function paintSpeakerStack(ctx: Ctx): void {
  // The bass cabinet, its two big cones and its light strip.
  box(ctx, -0.6, -0.8, 1.2, 0.78, 0.06, STACK)
  for (const cx of [-0.29, 0.29]) {
    disc(ctx, cx, -0.4, 0.24, STACK_CONE_DARK)
    disc(ctx, cx, -0.4, 0.15, STACK_CONE, false)
    disc(ctx, cx, -0.4, 0.05, STACK_CONE_DARK, false)
  }
  box(ctx, -0.5, -0.76, 1.0, 0.06, 0.03, `rgb(${SPEAKER_STACK_GLOW})`, false)
  // The top cabinet: a mid cone and a horn.
  box(ctx, -0.44, -1.45, 0.88, 0.67, 0.06, STACK_TRIM)
  disc(ctx, -0.14, -1.1, 0.19, STACK_CONE_DARK)
  disc(ctx, -0.14, -1.1, 0.11, STACK_CONE, false)
  box(ctx, 0.12, -1.3, 0.24, 0.36, 0.05, STACK_CONE_DARK)
  box(ctx, 0.17, -1.22, 0.14, 0.2, 0.03, STACK_CONE, false)
  disc(ctx, 0.33, -1.38, 0.035, `rgb(${SPEAKER_STACK_GLOW})`, false)
}

// The lifeguard's tower: wooden stilts and a ladder, a white hut with a red band, a red roof and flag.
const TOWER_WOOD = '#b98a52'
const TOWER_WOOD_DARK = '#7d5a32'
const TOWER_HUT = '#f2f0e6'
const TOWER_RED = '#d6362b'
const TOWER_WINDOW = '#2b3a4a'

function paintLifeguardTower(ctx: Ctx): void {
  // The back stilts, then the front ones and their cross brace.
  capsule(ctx, -0.42, -0.05, -0.34, -1.7, 0.1, TOWER_WOOD_DARK)
  capsule(ctx, 0.42, -0.05, 0.34, -1.7, 0.1, TOWER_WOOD_DARK)
  capsule(ctx, -0.7, 0.05, -0.56, -1.7, 0.12, TOWER_WOOD)
  capsule(ctx, 0.7, 0.05, 0.56, -1.7, 0.12, TOWER_WOOD)
  stroke(ctx, 0.06, TOWER_WOOD, () => {
    ctx.moveTo(-0.64, -0.3)
    ctx.lineTo(0.6, -1.35)
    ctx.moveTo(0.64, -0.3)
    ctx.lineTo(-0.6, -1.35)
  })
  // The ladder up the front.
  stroke(ctx, 0.05, TOWER_WOOD_DARK, () => {
    ctx.moveTo(-0.16, 0.02)
    ctx.lineTo(-0.12, -1.7)
    ctx.moveTo(0.16, 0.02)
    ctx.lineTo(0.12, -1.7)
  })
  for (let r = 0; r < 5; r++) {
    const y = -0.2 - r * 0.32
    stroke(ctx, 0.04, TOWER_WOOD, () => {
      ctx.moveTo(-0.15, y)
      ctx.lineTo(0.15, y)
    })
  }
  // The platform, the hut with its band and window, the roof and the flag.
  box(ctx, -0.82, -1.86, 1.64, 0.16, 0.03, TOWER_WOOD)
  box(ctx, -0.62, -2.62, 1.24, 0.78, 0.05, TOWER_HUT)
  box(ctx, -0.62, -2.04, 1.24, 0.14, 0.02, TOWER_RED)
  box(ctx, -0.36, -2.5, 0.72, 0.34, 0.04, TOWER_WINDOW)
  ctx.beginPath()
  ctx.moveTo(-0.86, -2.56)
  ctx.lineTo(0, -2.86)
  ctx.lineTo(0.86, -2.56)
  ctx.closePath()
  finish(ctx, TOWER_RED)
  capsule(ctx, 0.5, -2.62, 0.5, -3.12, 0.04, TOWER_WOOD_DARK)
  ctx.beginPath()
  ctx.moveTo(0.52, -3.12)
  ctx.lineTo(0.9, -3.02)
  ctx.lineTo(0.52, -2.92)
  ctx.closePath()
  finish(ctx, TOWER_RED)
}

const ART: Readonly<Record<ShouterKindId | FixedKindId, KindArt>> = {
  kid: { box: { halfWidth: 0.44, top: 1.26, bottom: 0.14 }, shadowX: 0.34, shadowY: 0.12, body: paintKid },
  scooter: { box: { halfWidth: 0.62, top: 1.34, bottom: 0.14 }, shadowX: 0.48, shadowY: 0.12, body: paintScooter },
  megaphone: { box: { halfWidth: 0.93, top: 1.72, bottom: 0.18 }, shadowX: 0.44, shadowY: 0.15, body: paintMegaphone },
  fan: { box: { halfWidth: 0.5, top: 1.6, bottom: 0.14 }, shadowX: 0.36, shadowY: 0.12, body: paintFan },
  bus: { box: { halfWidth: 1.32, top: 2.2, bottom: 0.26 }, shadowX: 1.25, shadowY: 0.24, body: paintBus },
  'speaker-stack': {
    box: { halfWidth: 0.66, top: 1.52, bottom: 0.18 },
    shadowX: 0.64,
    shadowY: 0.16,
    body: paintSpeakerStack,
  },
  'lifeguard-tower': {
    box: { halfWidth: 0.96, top: 3.2, bottom: 0.2 },
    shadowX: 0.95,
    shadowY: 0.22,
    body: paintLifeguardTower,
  },
}

/** Each kind's extent around its ground point, in metres (for culling); a boss has none. */
export const SPRITE_BOXES: Readonly<Record<ShouterKindId | FixedKindId, SpriteBox>> = {
  kid: ART.kid.box,
  scooter: ART.scooter.box,
  megaphone: ART.megaphone.box,
  fan: ART.fan.box,
  bus: ART.bus.box,
  'speaker-stack': ART['speaker-stack'].box,
  'lifeguard-tower': ART['lifeguard-tower'].box,
}

// ---------- The sheets ----------

/** One kind's frames side by side, `frameColumn` picking the column. */
export interface SpriteSheet {
  readonly canvas: HTMLCanvasElement
  readonly metrics: SpriteMetrics
  /** Sheet pixels per metre it was painted at. */
  readonly ppm: number
}

/**
 * Every non-boss kind's sheet (the static ones' too), and the guard-ring fan's (a fan in the fans'
 * chairman's colours).
 */
export type ShouterSheets = Readonly<Record<ShouterKindId | FixedKindId, SpriteSheet>> & {
  readonly guardFan: SpriteSheet
  /** Each walking kind's elite (events.ts): its frames with a gold rim round the body. */
  readonly elite: Readonly<Record<ShouterKindId, SpriteSheet>>
}

/** An elite's rim round its body (outside the dark outline), in metres, and its colour. */
export const ELITE_RIM = 0.08
const ELITE_RIM_COLOUR = '#ffc21a'
/** The rim is the body stamped this many times round a circle, then coloured (as the loot's). */
const ELITE_RIM_STEPS = 12

export interface Sprites {
  /** The sheets painted at `ppm` (from `spritePpm`), repainted only when `ppm` changes. */
  at(ppm: number): ShouterSheets
}

/** The guard-ring fan: the fan's shape and box in the chairman's colours. */
const GUARD_FAN_ART: KindArt = { ...ART.fan, body: paintGuardFan }

export function createSprites(): Sprites {
  let sheets: ShouterSheets | null = null
  let painted = 0
  return {
    at(ppm) {
      if (sheets === null || ppm !== painted) {
        sheets = {
          kid: paintSheet(ART.kid, ppm),
          scooter: paintSheet(ART.scooter, ppm),
          megaphone: paintSheet(ART.megaphone, ppm),
          fan: paintSheet(ART.fan, ppm),
          bus: paintSheet(ART.bus, ppm),
          'speaker-stack': paintSheet(ART['speaker-stack'], ppm),
          'lifeguard-tower': paintSheet(ART['lifeguard-tower'], ppm),
          guardFan: paintSheet(GUARD_FAN_ART, ppm),
          elite: {
            kid: paintSheet(ART.kid, ppm, true),
            scooter: paintSheet(ART.scooter, ppm, true),
            megaphone: paintSheet(ART.megaphone, ppm, true),
            fan: paintSheet(ART.fan, ppm, true),
            bus: paintSheet(ART.bus, ppm, true),
          },
        }
        painted = ppm
      }
      return sheets
    },
  }
}

/**
 * A kind's sheet. With `elite`, its box grows by ELITE_RIM every way and every frame's body (the
 * flash and frost too) gets a gold rim outside its outline; the shadow stays plain.
 */
function paintSheet(art: KindArt, ppm: number, elite: boolean = false): SpriteSheet {
  const box = elite
    ? { halfWidth: art.box.halfWidth + ELITE_RIM, top: art.box.top + ELITE_RIM, bottom: art.box.bottom + ELITE_RIM }
    : art.box
  const m = spriteMetrics(box, ppm)
  const canvas = document.createElement('canvas')
  canvas.width = m.width * FRAMES_PER_FACING * 2
  canvas.height = m.height
  const ctx = canvas.getContext('2d')!
  // The flash and frost frames' bodies (and every elite body) are painted on their own canvas, so
  // the shadow stays a shadow.
  const scratch = document.createElement('canvas')
  scratch.width = m.width
  scratch.height = m.height
  const sctx = scratch.getContext('2d')!
  const rimmed = elite ? document.createElement('canvas') : null
  if (rimmed !== null) {
    rimmed.width = m.width
    rimmed.height = m.height
  }
  const rim = Math.max(1, ELITE_RIM * ppm)

  for (const right of [true, false]) {
    for (const frame of [0, 1, FLASH_FRAME, FROST_FRAME] as const) {
      const left = frameColumn(frame, right) * m.width
      // Metres around the ground point; mirrored for the left-facing frames.
      const place = (c: Ctx, x: number) => c.setTransform(right ? ppm : -ppm, 0, 0, ppm, x + m.anchorX, m.anchorY)

      place(ctx, left)
      oval(ctx, 0, 0, art.shadowX, art.shadowY, SHADOW, false)
      if ((frame === 0 || frame === 1) && rimmed === null) {
        art.body(ctx, frame)
        continue
      }
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      sctx.clearRect(0, 0, m.width, m.height)
      sctx.globalCompositeOperation = 'source-over'
      place(sctx, 0)
      art.body(sctx, frame === 1 ? 1 : 0)
      if (frame === FLASH_FRAME || frame === FROST_FRAME) {
        sctx.setTransform(1, 0, 0, 1, 0, 0)
        sctx.globalCompositeOperation = 'source-atop'
        sctx.fillStyle = frame === FLASH_FRAME ? FLASH : FROST
        sctx.fillRect(0, 0, m.width, m.height)
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (rimmed !== null) {
        // The gold rim: the body stamped round a circle, coloured, under the body itself.
        const rctx = rimmed.getContext('2d')!
        rctx.globalCompositeOperation = 'source-over'
        rctx.clearRect(0, 0, m.width, m.height)
        for (let k = 0; k < ELITE_RIM_STEPS; k++) {
          const a = (k / ELITE_RIM_STEPS) * Math.PI * 2
          rctx.drawImage(scratch, Math.cos(a) * rim, Math.sin(a) * rim)
        }
        rctx.globalCompositeOperation = 'source-in'
        rctx.fillStyle = ELITE_RIM_COLOUR
        rctx.fillRect(0, 0, m.width, m.height)
        ctx.drawImage(rimmed, left, 0)
      }
      ctx.drawImage(scratch, left, 0)
    }
  }
  return { canvas, metrics: m, ppm }
}

// ---------- "שקט" tokens ----------

/** A token's size: 0 small (one shouter), 1 bigger (a megaphone person), 2 biggest (folded XP). */
export type TokenTier = 0 | 1 | 2

/** The size a token worth `value` XP is drawn at. */
export function tokenTier(value: number, mid: number = XP_TOKEN_MID, big: number = XP_TOKEN_BIG): TokenTier {
  return value >= big ? 2 : value >= mid ? 1 : 0
}

/** How high a resting token's body bobs at most, in metres. */
export const TOKEN_BOB = 0.06

/**
 * How far above its rest height token `slot`'s body is at run time `elapsed`, in metres (0 to
 * `TOKEN_BOB`). Neighbours bob out of step. A flying token and reduced motion (`calm`) don't bob.
 */
export function tokenBob(
  elapsed: Ms,
  slot: number,
  flying: boolean,
  calm: boolean,
  period: Ms = XP_TOKEN_BOB_PERIOD,
): number {
  if (flying || calm || !(period > 0)) return 0
  const phase = Math.max(0, elapsed) / period + slot * STEP_SPREAD
  return (TOKEN_BOB * (1 - Math.cos(phase * Math.PI * 2))) / 2
}

/** A chest's shine is painted as this many frames, the band a little further across in each. */
export const CHEST_SHINE_STEPS = 8
/** The share of each CHEST_SHINE_PERIOD the band takes to cross the chest; it rests the rest. */
const CHEST_SHINE_SWEEP = 0.4

/**
 * Which of a chest's shine frames (0 to `steps - 1`, the band crossing it from left to right) loot
 * `slot` shows at run time `elapsed`, or -1 for none (between sweeps). Neighbours shine out of
 * step. None at all under reduced motion (`calm`).
 */
export function chestShine(
  elapsed: Ms,
  slot: number,
  calm: boolean,
  period: Ms = CHEST_SHINE_PERIOD,
  steps: number = CHEST_SHINE_STEPS,
): number {
  if (calm || !(period > 0) || !(steps >= 1)) return -1
  const t = Math.max(0, elapsed) / period + slot * STEP_SPREAD
  const phase = t - Math.floor(t)
  if (phase >= CHEST_SHINE_SWEEP) return -1
  return Math.min(steps - 1, Math.floor((phase / CHEST_SHINE_SWEEP) * steps))
}

/** The shadow's frame and the body's, side by side in a token sheet. */
export const TOKEN_SHADOW_FRAME = 0
export const TOKEN_BODY_FRAME = 1

interface TokenArt {
  /** The sign's size, in metres. */
  readonly width: number
  readonly height: number
  readonly fill: string
  readonly text: string
}

/** The sign's centre sits this far above its ground point, in metres (it hovers a little). */
const TOKEN_LIFT = 0.32
/** Outline width, in metres: about 1.5–1.8 CSS px on a phone, a touch bolder than the shouters'. */
const TOKEN_OUT = 0.055
const TOKEN_FONT = "800 {px}px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
const TOKEN_WORD = 'שקט'
const TOKEN_SHINE = 'rgba(255, 255, 255, 0.5)'

const TOKEN_ART: readonly TokenArt[] = [
  { width: 1.0, height: 0.54, fill: '#8ff5d2', text: '#0d3a31' },
  { width: 1.16, height: 0.62, fill: '#8fd3ff', text: '#0b2846' },
  { width: 1.34, height: 0.72, fill: '#ffffff', text: INK },
]

/** Each tier's extent around its ground point at rest, in metres (the bob adds TOKEN_BOB on top). */
export const TOKEN_BOXES: readonly SpriteBox[] = TOKEN_ART.map((a) => ({
  halfWidth: a.width / 2 + TOKEN_OUT,
  top: TOKEN_LIFT + a.height / 2 + TOKEN_OUT,
  bottom: 0.1,
}))

export interface TokenSprites {
  /** One sheet per tier painted at `ppm` (from `spritePpm`), repainted only when `ppm` changes. */
  at(ppm: number): readonly SpriteSheet[]
}

export function createTokenSprites(): TokenSprites {
  let sheets: SpriteSheet[] | null = null
  let painted = 0
  return {
    at(ppm) {
      if (sheets === null || ppm !== painted) {
        sheets = TOKEN_ART.map((art, k) => paintToken(art, TOKEN_BOXES[k], ppm))
        painted = ppm
      }
      return sheets
    },
  }
}

function paintToken(art: TokenArt, tokenBox: SpriteBox, ppm: number): SpriteSheet {
  const m = spriteMetrics(tokenBox, ppm)
  const canvas = document.createElement('canvas')
  canvas.width = m.width * 2
  canvas.height = m.height
  const ctx = canvas.getContext('2d')!

  // The shadow, flat on the ground.
  ctx.setTransform(ppm, 0, 0, ppm, TOKEN_SHADOW_FRAME * m.width + m.anchorX, m.anchorY)
  oval(ctx, 0, 0, art.width * 0.36, 0.08, SHADOW, false)

  // The sign: a rounded plate with a dark outline and a shine on its top half.
  const left = TOKEN_BODY_FRAME * m.width + m.anchorX
  ctx.setTransform(ppm, 0, 0, ppm, left, m.anchorY)
  const w = art.width
  const h = art.height
  const cy = -TOKEN_LIFT
  box(ctx, -w / 2, cy - h / 2, w, h, h / 2, art.fill, false)
  ctx.strokeStyle = INK
  ctx.lineWidth = TOKEN_OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
  box(ctx, -w / 2 + 0.07, cy - h / 2 + 0.06, w - 0.14, h * 0.32, h * 0.16, TOKEN_SHINE, false)

  // The word, in device pixels, shrunk if it would touch the rim.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  let px = Math.max(6, h * 0.74 * ppm)
  ctx.font = TOKEN_FONT.replace('{px}', px.toFixed(1))
  const room = (w - 0.2) * ppm
  const wide = ctx.measureText(TOKEN_WORD).width
  if (wide > room && wide > 0) {
    px = Math.max(6, (px * room) / wide)
    ctx.font = TOKEN_FONT.replace('{px}', px.toFixed(1))
  }
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = art.text
  ctx.fillText(TOKEN_WORD, left, m.anchorY + cy * ppm + px * 0.04)
  return { canvas, metrics: m, ppm }
}

// ---------- Street objects ----------

/** The shadow's frame and the body's, side by side in an object's sheet (as in a token's). */
export const OBJECT_SHADOW_FRAME = 0
export const OBJECT_BODY_FRAME = 1

interface ObjectArt {
  readonly box: SpriteBox
  /** The shadow on the ground under it (radii in metres). */
  readonly shadowX: number
  readonly shadowY: number
  /** Paints the body around the ground point, in metres. */
  readonly body: (ctx: Ctx) => void
}

// The wheelie bin: forest green (darker and bluer than the lime helmet, greener than the
// megaphone person's teal shirt), a darker lid with a handle, two black wheels.
const BIN_BODY = '#3b7d3f'
const BIN_LID = '#25562a'
const BIN_PANEL = '#4f9a52'

function paintBin(ctx: Ctx): void {
  // The handle bar behind the lid, then the wheels at the back.
  capsule(ctx, -0.38, -1.08, -0.3, -1.08, 0.06, BIN_LID)
  disc(ctx, -0.27, -0.09, 0.09, WHEEL)
  disc(ctx, 0.27, -0.09, 0.09, WHEEL)
  // The body, a little wider at the top.
  ctx.beginPath()
  ctx.moveTo(-0.36, -0.98)
  ctx.lineTo(0.36, -0.98)
  ctx.lineTo(0.31, -0.1)
  ctx.lineTo(-0.31, -0.1)
  ctx.closePath()
  finish(ctx, BIN_BODY)
  // A lighter panel on its front and two ribs, so it reads as a bin and not a box.
  box(ctx, -0.2, -0.78, 0.4, 0.42, 0.05, BIN_PANEL, false)
  stroke(ctx, 0.02, BIN_LID, () => {
    ctx.moveTo(-0.29, -0.28)
    ctx.lineTo(0.29, -0.28)
  })
  // The lid, overhanging, and its front lip.
  box(ctx, -0.42, -1.1, 0.84, 0.14, 0.05, BIN_LID)
  disc(ctx, 0, -0.96, 0.04, BIN_LID)
  disc(ctx, -0.27, -0.09, 0.035, HUB, false)
  disc(ctx, 0.27, -0.09, 0.035, HUB, false)
}

// The kiosk: a wooden booth with a red-and-sand striped awning and a dark window with a few goods.
const KIOSK_WOOD = '#a0522d'
const KIOSK_PLANK = '#7a3b1e'
const KIOSK_POST = '#5c3a21'
const KIOSK_WINDOW = '#2b2024'
const AWNING_RED = '#c1272d'
const AWNING_SAND = '#e9c891'
const GOODS = ['#ff7f11', '#e63946', '#f4a259'] as const

function paintKiosk(ctx: Ctx): void {
  // The back wall's window, between the posts, with goods on its shelf.
  box(ctx, -0.7, -1.62, 1.4, 0.72, 0.03, KIOSK_WINDOW)
  for (let g = 0; g < 5; g++) {
    box(ctx, -0.55 + g * 0.23, -1.12, 0.14, 0.18, 0.03, GOODS[g % GOODS.length], false)
  }
  // The posts up to the awning.
  capsule(ctx, -0.72, -0.95, -0.72, -1.72, 0.08, KIOSK_POST)
  capsule(ctx, 0.72, -0.95, 0.72, -1.72, 0.08, KIOSK_POST)
  // The counter: planks, a darker top.
  box(ctx, -0.8, -0.95, 1.6, 0.9, 0.04, KIOSK_WOOD)
  stroke(ctx, 0.02, KIOSK_PLANK, () => {
    for (const py of [-0.66, -0.37]) {
      ctx.moveTo(-0.74, py)
      ctx.lineTo(0.74, py)
    }
  })
  box(ctx, -0.88, -1.02, 1.76, 0.1, 0.03, KIOSK_PLANK)
  // The awning: a trapezoid with a scalloped lower edge, striped inside, outlined as one shape.
  const top = -1.98
  const low = -1.74
  const half = 0.98
  const stripes = 7
  const sw = (2 * half) / stripes
  const awning = (): void => {
    ctx.beginPath()
    ctx.moveTo(-half + 0.05, top)
    ctx.lineTo(half - 0.05, top)
    ctx.lineTo(half, low)
    for (let s = stripes - 1; s >= 0; s--) ctx.arc(-half + s * sw + sw / 2, low, sw / 2, 0, Math.PI)
    ctx.closePath()
  }
  ctx.save()
  awning()
  ctx.clip()
  for (let s = 0; s < stripes; s++) {
    ctx.fillStyle = s % 2 === 0 ? AWNING_RED : AWNING_SAND
    ctx.fillRect(-half + s * sw - 0.01, top - 0.01, sw + 0.02, low - top + sw)
  }
  ctx.restore()
  awning()
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
}

// The stack of plastic chairs: off-white (a warm grey, so it isn't the big token's pure white),
// four seats stacked, the backs fanned a little, splayed legs.
const CHAIR = '#e4e0d6'
const CHAIR_SHADE = '#bdb7a9'

function paintChairs(ctx: Ctx): void {
  const n = 4
  const lift = 0.07
  // The backs, the bottom chair's first, each one a little higher and further back.
  for (let c = 0; c < n; c++) {
    const dx = -c * 0.03
    const dy = -c * lift
    ctx.beginPath()
    ctx.moveTo(-0.34 + dx, -0.56 + dy)
    ctx.lineTo(-0.46 + dx, -1.12 + dy)
    ctx.quadraticCurveTo(-0.33 + dx, -1.2 + dy, -0.18 + dx, -1.14 + dy)
    ctx.lineTo(-0.12 + dx, -0.58 + dy)
    ctx.closePath()
    finish(ctx, c === n - 1 ? CHAIR : CHAIR_SHADE)
  }
  // The slots in the top chair's back.
  const ty = -(n - 1) * lift
  const tx = -(n - 1) * 0.03
  stroke(ctx, 0.025, CHAIR_SHADE, () => {
    ctx.moveTo(-0.37 + tx, -1.03 + ty)
    ctx.lineTo(-0.21 + tx, -1.03 + ty)
    ctx.moveTo(-0.35 + tx, -0.93 + ty)
    ctx.lineTo(-0.2 + tx, -0.93 + ty)
  })
  // The legs, splayed out from under the bottom seat.
  capsule(ctx, -0.26, -0.5, -0.42, -0.04, 0.07, CHAIR_SHADE)
  capsule(ctx, 0.28, -0.5, 0.44, -0.04, 0.07, CHAIR_SHADE)
  capsule(ctx, -0.18, -0.5, -0.27, -0.06, 0.06, CHAIR)
  capsule(ctx, 0.2, -0.5, 0.3, -0.06, 0.06, CHAIR)
  // The seats, stacked: each one's front lip shows under the next.
  for (let c = 0; c < n; c++) {
    box(ctx, -0.38 - c * 0.02, -0.6 - c * lift, 0.78, 0.1, 0.04, c === n - 1 ? CHAIR : CHAIR_SHADE)
  }
}

// The wedding hall's round table: a white cloth falling to the floor in soft folds, a gold
// runner round its top, a small vase of pink flowers in the middle.
const CLOTH = '#f3efe6'
const CLOTH_FOLD = '#d6cfc0'
const TABLE_GOLD = '#d8a93b'
const VASE = '#9fd3e6'
const FLOWER = '#ff7aa8'
const FLOWER_LEAF = '#4f9a52'

function paintRoundTable(ctx: Ctx): void {
  // The cloth's skirt: straight down from the top's edge, a wavy hem.
  ctx.beginPath()
  ctx.moveTo(-0.82, -0.78)
  ctx.lineTo(-0.86, -0.12)
  for (let k = 0; k < 6; k++) ctx.quadraticCurveTo(-0.86 + (k + 0.5) * 0.287, -0.02, -0.86 + (k + 1) * 0.287, -0.12)
  ctx.lineTo(0.82, -0.78)
  ctx.closePath()
  finish(ctx, CLOTH)
  stroke(ctx, 0.025, CLOTH_FOLD, () => {
    for (const fx of [-0.5, -0.17, 0.17, 0.5]) {
      ctx.moveTo(fx, -0.7)
      ctx.lineTo(fx * 1.05, -0.14)
    }
  })
  // The top, seen a little from above, with its gold runner.
  oval(ctx, 0, -0.8, 0.84, 0.26, CLOTH)
  oval(ctx, 0, -0.8, 0.7, 0.19, TABLE_GOLD, false)
  oval(ctx, 0, -0.8, 0.6, 0.15, CLOTH, false)
  // The vase and its flowers.
  box(ctx, -0.08, -1.12, 0.16, 0.3, 0.06, VASE)
  for (const [fx, fy] of [[-0.14, -1.24], [0.13, -1.26], [0, -1.36], [-0.04, -1.18], [0.08, -1.16]] as const) {
    disc(ctx, fx, fy, 0.075, FLOWER)
  }
  disc(ctx, -0.22, -1.12, 0.05, FLOWER_LEAF)
  disc(ctx, 0.22, -1.13, 0.05, FLOWER_LEAF)
}

// The DJ's speaker: a tall black box on a tripod, two grey cones and a small blue light.
const SPEAKER = '#26262e'
const SPEAKER_EDGE = '#3c3c47'
const CONE = '#7d7f8c'
const CONE_DARK = '#4a4b55'
const SPEAKER_LIGHT = '#5ad1ff'

function paintSpeaker(ctx: Ctx): void {
  // The tripod.
  capsule(ctx, 0, -0.5, -0.36, -0.04, 0.06, SPEAKER_EDGE)
  capsule(ctx, 0, -0.5, 0.36, -0.04, 0.06, SPEAKER_EDGE)
  capsule(ctx, 0, -0.75, 0, -0.08, 0.07, SPEAKER_EDGE)
  // The box and its cones.
  box(ctx, -0.36, -1.9, 0.72, 1.2, 0.07, SPEAKER)
  disc(ctx, 0, -1.08, 0.25, CONE_DARK)
  disc(ctx, 0, -1.08, 0.16, CONE, false)
  disc(ctx, 0, -1.08, 0.05, CONE_DARK, false)
  disc(ctx, 0, -1.58, 0.14, CONE_DARK)
  disc(ctx, 0, -1.58, 0.08, CONE, false)
  disc(ctx, 0.25, -1.81, 0.035, SPEAKER_LIGHT, false)
}

// The balloons: five on strings (white, gold, pink, sky blue, white) over a small gold weight.
const BALLOONS = ['#fbfaf5', '#f2c14e', '#ff8fb1', '#8fd3ff', '#fbfaf5'] as const
const BALLOON_STRING = '#8a8478'
const BALLOON_SHINE = 'rgba(255, 255, 255, 0.7)'
const WEIGHT = '#c99a2e'
/** Each balloon's centre, in metres from the ground point. */
const BALLOON_AT = [[-0.3, -1.55], [0.28, -1.6], [0, -1.8], [-0.12, -1.32], [0.18, -1.3]] as const

function paintBalloons(ctx: Ctx): void {
  stroke(ctx, 0.012, BALLOON_STRING, () => {
    for (const [bx, by] of BALLOON_AT) {
      ctx.moveTo(0, -0.22)
      ctx.quadraticCurveTo(bx * 0.4, (by - 0.22) / 2, bx, by + 0.2)
    }
  })
  BALLOON_AT.forEach(([bx, by], k) => {
    oval(ctx, bx, by, 0.17, 0.21, BALLOONS[k])
    oval(ctx, bx - 0.06, by - 0.08, 0.035, 0.055, BALLOON_SHINE, false)
  })
  // The weight they're tied to.
  ctx.beginPath()
  ctx.moveTo(-0.15, -0.04)
  ctx.lineTo(-0.1, -0.24)
  ctx.lineTo(0.1, -0.24)
  ctx.lineTo(0.15, -0.04)
  ctx.closePath()
  finish(ctx, WEIGHT)
}

// The army base's sandbags: khaki bags piled three high (three, two, one), each tied at one end.
const SANDBAG = '#a8946a'
const SANDBAG_SHADE = '#8a774f'
const SANDBAG_TIE = '#5e5034'

function paintSandbags(ctx: Ctx): void {
  const bag = (cx: number, top: number): void => {
    box(ctx, cx - 0.3, top, 0.6, 0.3, 0.13, SANDBAG)
    // A crease along its belly and the tied end.
    stroke(ctx, 0.018, SANDBAG_SHADE, () => {
      ctx.moveTo(cx - 0.18, top + 0.2)
      ctx.quadraticCurveTo(cx, top + 0.24, cx + 0.16, top + 0.2)
    })
    stroke(ctx, 0.03, SANDBAG_TIE, () => {
      ctx.moveTo(cx + 0.22, top + 0.08)
      ctx.lineTo(cx + 0.22, top + 0.22)
    })
  }
  for (const cx of [-0.58, 0, 0.58]) bag(cx, -0.32)
  for (const cx of [-0.29, 0.29]) bag(cx, -0.6)
  bag(0, -0.88)
}

// The supply crate: plain pine planks between darker battens, a black stencil on its side, a
// smaller crate on top, set back a little to the left.
const PINE = '#b58a4c'
const PINE_DARK = '#8a6534'
const STENCIL = '#2a2620'

function paintCrate(ctx: Ctx): void {
  const crate = (x: number, top: number, w: number, h: number): void => {
    box(ctx, x, top, w, h, 0.04, PINE)
    stroke(ctx, 0.016, PINE_DARK, () => {
      for (let k = 1; k < 3; k++) {
        ctx.moveTo(x + 0.08, top + (h * k) / 3)
        ctx.lineTo(x + w - 0.08, top + (h * k) / 3)
      }
    })
    box(ctx, x, top, 0.09, h, 0.02, PINE_DARK)
    box(ctx, x + w - 0.09, top, 0.09, h, 0.02, PINE_DARK)
  }
  crate(-0.55, -0.72, 1.1, 0.7)
  // The stencil: a ring and three bars, like a unit's mark and a number.
  ctx.strokeStyle = STENCIL
  ctx.lineWidth = 0.04
  ctx.beginPath()
  ctx.arc(-0.22, -0.37, 0.1, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = STENCIL
  for (let k = 0; k < 3; k++) ctx.fillRect(0.0 + k * 0.11, -0.46, 0.06, 0.18)
  crate(-0.36, -1.18, 0.6, 0.46)
}

// The jerrycans: three olive cans side by side, each with the X pressed into its side, a handle
// and a spout on top.
const JERRYCAN = '#5b6b2e'
const JERRYCAN_DARK = '#3f4b1f'
const JERRYCAN_CAP = '#c9b98a'

function paintJerrycans(ctx: Ctx): void {
  for (const cx of [-0.36, 0, 0.36]) {
    stroke(ctx, 0.05, JERRYCAN_DARK, () => {
      ctx.moveTo(cx - 0.1, -0.62)
      ctx.lineTo(cx - 0.1, -0.73)
      ctx.lineTo(cx + 0.02, -0.73)
      ctx.lineTo(cx + 0.02, -0.62)
    })
    box(ctx, cx + 0.05, -0.72, 0.07, 0.1, 0.02, JERRYCAN_CAP)
    box(ctx, cx - 0.15, -0.62, 0.3, 0.6, 0.05, JERRYCAN)
    stroke(ctx, 0.022, JERRYCAN_DARK, () => {
      ctx.moveTo(cx - 0.09, -0.52)
      ctx.lineTo(cx + 0.09, -0.12)
      ctx.moveTo(cx + 0.09, -0.52)
      ctx.lineTo(cx - 0.09, -0.12)
    })
  }
}

// The beach umbrella: a domed canopy in red and white panels with a scalloped hem, on a pole
// stuck in the sand at a slight lean.
const UMBRELLA_RED = '#e0453a'
const UMBRELLA_WHITE = '#f7f3ea'
const UMBRELLA_POLE = '#d8d2c4'
/** The canopy's hem height, its width either side, and how many scallops. */
const CANOPY_HEM = -1.45
const CANOPY_HALF = 1.1
const CANOPY_PANELS = 6

function canopyPath(ctx: Ctx): void {
  ctx.beginPath()
  ctx.moveTo(-CANOPY_HALF, CANOPY_HEM)
  ctx.quadraticCurveTo(0, -2.35, CANOPY_HALF, CANOPY_HEM)
  const step = (2 * CANOPY_HALF) / CANOPY_PANELS
  for (let k = 0; k < CANOPY_PANELS; k++) {
    const x = CANOPY_HALF - k * step
    ctx.quadraticCurveTo(x - step / 2, CANOPY_HEM + 0.13, x - step, CANOPY_HEM)
  }
  ctx.closePath()
}

function paintUmbrella(ctx: Ctx): void {
  capsule(ctx, 0, -0.02, 0.05, -1.88, 0.06, UMBRELLA_POLE)
  canopyPath(ctx)
  finish(ctx, UMBRELLA_WHITE, false)
  // Every other panel red: wedges from above the top down through the hem, cut to the canopy.
  ctx.save()
  canopyPath(ctx)
  ctx.clip()
  ctx.fillStyle = UMBRELLA_RED
  const step = (2 * CANOPY_HALF) / CANOPY_PANELS
  for (let k = 0; k < CANOPY_PANELS; k += 2) {
    const a = -CANOPY_HALF + k * step
    ctx.beginPath()
    ctx.moveTo(0, -2.3)
    ctx.lineTo(a * 1.25, CANOPY_HEM + 0.3)
    ctx.lineTo((a + step) * 1.25, CANOPY_HEM + 0.3)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  canopyPath(ctx)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
  disc(ctx, 0, -1.94, 0.055, UMBRELLA_POLE)
}

// The cooler: a sky-blue box with a white lid, a white latch and a handle folded on top.
const COOLER = '#2f8fd8'
const COOLER_LID = '#f4f4f0'
const COOLER_SHADE = '#2470ab'

function paintCooler(ctx: Ctx): void {
  stroke(ctx, 0.045, COOLER_SHADE, () => {
    ctx.moveTo(-0.3, -0.7)
    ctx.lineTo(-0.26, -0.79)
    ctx.lineTo(0.26, -0.79)
    ctx.lineTo(0.3, -0.7)
  })
  box(ctx, -0.45, -0.6, 0.9, 0.58, 0.07, COOLER)
  box(ctx, -0.45, -0.24, 0.9, 0.1, 0.03, COOLER_SHADE, false)
  box(ctx, -0.48, -0.72, 0.96, 0.16, 0.05, COOLER_LID)
  box(ctx, -0.07, -0.6, 0.14, 0.14, 0.03, COOLER_LID)
}

// The deckchair: a wooden frame with a sagging cloth seat in yellow and teal stripes, front legs
// splayed.
const DECK_WOOD = '#b07a43'
const DECK_YELLOW = '#f2c14e'
const DECK_TEAL = '#2a9d8f'

function deckClothPath(ctx: Ctx): void {
  ctx.beginPath()
  ctx.moveTo(-0.42, -1.06)
  ctx.lineTo(0.42, -1.06)
  ctx.lineTo(0.5, -0.47)
  ctx.quadraticCurveTo(0, -0.3, -0.5, -0.47)
  ctx.closePath()
}

function paintDeckchair(ctx: Ctx): void {
  // The back legs, behind the cloth.
  capsule(ctx, -0.4, -1.06, -0.34, -0.06, 0.06, DECK_WOOD)
  capsule(ctx, 0.4, -1.06, 0.34, -0.06, 0.06, DECK_WOOD)
  deckClothPath(ctx)
  finish(ctx, DECK_YELLOW, false)
  ctx.save()
  deckClothPath(ctx)
  ctx.clip()
  ctx.fillStyle = DECK_TEAL
  for (let k = 0; k < 5; k++) ctx.fillRect(-0.5 + 0.1 + k * 0.2, -1.1, 0.1, 0.8)
  ctx.restore()
  deckClothPath(ctx)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
  // The frame round it: the top bar, the seat's front bar, the front legs.
  capsule(ctx, -0.45, -1.07, 0.45, -1.07, 0.06, DECK_WOOD)
  capsule(ctx, -0.52, -0.46, -0.58, -0.04, 0.06, DECK_WOOD)
  capsule(ctx, 0.52, -0.46, 0.58, -0.04, 0.06, DECK_WOOD)
  capsule(ctx, -0.54, -0.46, 0.54, -0.46, 0.06, DECK_WOOD)
}

// The stadium's pitch-side ad board: a long, low board in a dark frame on slanted feet, a blue
// panel with a gold slash, a made-up white wordmark and a ball for a logo (no real brand).
const AD_FRAME = '#24252e'
const AD_PANEL = '#1f5fbf'
const AD_SLASH = '#f2c14e'
const AD_WORD = '#f4f2ea'
const AD_FOOT = '#5a5d69'

function paintAdBoard(ctx: Ctx): void {
  // The feet behind the board, out to the ground.
  capsule(ctx, -0.6, -0.4, -0.74, -0.04, 0.07, AD_FOOT)
  capsule(ctx, 0.6, -0.4, 0.74, -0.04, 0.07, AD_FOOT)
  capsule(ctx, -0.52, -0.3, -0.48, -0.04, 0.07, AD_FOOT)
  capsule(ctx, 0.52, -0.3, 0.48, -0.04, 0.07, AD_FOOT)
  box(ctx, -0.9, -0.88, 1.8, 0.62, 0.05, AD_FRAME)
  box(ctx, -0.83, -0.81, 1.66, 0.48, 0.02, AD_PANEL, false)
  ctx.fillStyle = AD_SLASH
  ctx.beginPath()
  ctx.moveTo(0.3, -0.81)
  ctx.lineTo(0.5, -0.81)
  ctx.lineTo(0.38, -0.33)
  ctx.lineTo(0.18, -0.33)
  ctx.closePath()
  ctx.fill()
  for (let k = 0; k < 5; k++) box(ctx, -0.74 + k * 0.17, -0.68, 0.12, 0.22, 0.025, AD_WORD, false)
  disc(ctx, 0.66, -0.57, 0.13, AD_WORD)
  disc(ctx, 0.66, -0.57, 0.045, AD_FRAME, false)
}

// The ultras' big bass drum, standing on its rim in a low cradle, its head toward us: a red shell
// behind a cream head in a red hoop with silver lugs, the head painted with a black-and-orange
// band, and a white-tipped mallet leaning on it.
const DRUM_SHELL = '#b8312f'
const DRUM_SHELL_DARK = '#8a2220'
const DRUM_HEAD = '#efe6cf'
const DRUM_BAND = '#f77f00'
const DRUM_LUG = '#c9ced8'
const DRUM_CRADLE = '#3a3b45'
/** The head's centre above the ground and its radius, in metres. */
const DRUM_Y = -0.56
const DRUM_R = 0.4

function paintDrum(ctx: Ctx): void {
  capsule(ctx, -0.18, -0.24, -0.36, -0.03, 0.06, DRUM_CRADLE)
  capsule(ctx, 0.18, -0.24, 0.36, -0.03, 0.06, DRUM_CRADLE)
  // The shell, seen a little from the side, behind the head.
  oval(ctx, -0.07, DRUM_Y, DRUM_R + 0.02, DRUM_R + 0.02, DRUM_SHELL_DARK)
  box(ctx, -0.07, DRUM_Y - DRUM_R - 0.02, 0.08, 2 * DRUM_R + 0.04, 0, DRUM_SHELL, false)
  disc(ctx, 0.02, DRUM_Y, DRUM_R, DRUM_SHELL)
  disc(ctx, 0.02, DRUM_Y, DRUM_R - 0.06, DRUM_HEAD)
  ctx.save()
  ctx.beginPath()
  ctx.arc(0.02, DRUM_Y, DRUM_R - 0.06, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = DRUM_BAND
  ctx.fillRect(-0.4, DRUM_Y - 0.08, 0.8, 0.16)
  ctx.fillStyle = INK
  ctx.fillRect(-0.4, DRUM_Y - 0.08, 0.8, 0.035)
  ctx.fillRect(-0.4, DRUM_Y + 0.045, 0.8, 0.035)
  ctx.restore()
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    disc(ctx, 0.02 + Math.cos(a) * (DRUM_R - 0.03), DRUM_Y + Math.sin(a) * (DRUM_R - 0.03), 0.028, DRUM_LUG, false)
  }
  // The mallet, leaning on the rim.
  capsule(ctx, 0.2, -0.3, 0.38, -0.92, 0.045, AD_WORD)
  disc(ctx, 0.39, -0.95, 0.085, DRUM_HEAD)
}

// A short row of folding stadium seats: three blue plastic seats on a grey beam on two posts, the
// middle one folded up.
const STAND_SEAT = '#2f6fd0'
const STAND_SEAT_SHADE = '#24579f'
const SEAT_BEAM = '#5a5d69'

function paintSeats(ctx: Ctx): void {
  capsule(ctx, -0.45, -0.3, -0.45, -0.03, 0.08, SEAT_BEAM)
  capsule(ctx, 0.45, -0.3, 0.45, -0.03, 0.08, SEAT_BEAM)
  capsule(ctx, -0.6, -0.32, 0.6, -0.32, 0.08, SEAT_BEAM)
  for (const cx of [-0.41, 0, 0.41]) {
    const up = cx === 0
    // The back: a rounded top, a little narrower at the bottom.
    ctx.beginPath()
    ctx.moveTo(cx - 0.16, -0.46)
    ctx.lineTo(cx - 0.18, -0.86)
    ctx.quadraticCurveTo(cx, -1.0, cx + 0.18, -0.86)
    ctx.lineTo(cx + 0.16, -0.46)
    ctx.closePath()
    finish(ctx, up ? STAND_SEAT_SHADE : STAND_SEAT)
    if (up) {
      // Folded up: the pan stands against the back, its edge showing.
      box(ctx, cx - 0.15, -0.78, 0.3, 0.36, 0.05, STAND_SEAT)
    } else {
      box(ctx, cx - 0.18, -0.5, 0.36, 0.14, 0.05, STAND_SEAT_SHADE)
    }
  }
}

const OBJECT_ART: Readonly<Record<ObjectKindId, ObjectArt>> = {
  bin: { box: { halfWidth: 0.5, top: 1.16, bottom: 0.14 }, shadowX: 0.44, shadowY: 0.13, body: paintBin },
  kiosk: { box: { halfWidth: 1.06, top: 2.04, bottom: 0.2 }, shadowX: 0.95, shadowY: 0.18, body: paintKiosk },
  chairs: { box: { halfWidth: 0.6, top: 1.42, bottom: 0.14 }, shadowX: 0.48, shadowY: 0.13, body: paintChairs },
  'round-table': { box: { halfWidth: 0.92, top: 1.48, bottom: 0.2 }, shadowX: 0.9, shadowY: 0.18, body: paintRoundTable },
  speaker: { box: { halfWidth: 0.44, top: 1.96, bottom: 0.14 }, shadowX: 0.42, shadowY: 0.12, body: paintSpeaker },
  balloons: { box: { halfWidth: 0.5, top: 2.06, bottom: 0.12 }, shadowX: 0.24, shadowY: 0.08, body: paintBalloons },
  sandbags: { box: { halfWidth: 0.94, top: 0.94, bottom: 0.16 }, shadowX: 0.92, shadowY: 0.14, body: paintSandbags },
  crate: { box: { halfWidth: 0.62, top: 1.24, bottom: 0.16 }, shadowX: 0.6, shadowY: 0.14, body: paintCrate },
  jerrycans: { box: { halfWidth: 0.56, top: 0.8, bottom: 0.14 }, shadowX: 0.54, shadowY: 0.12, body: paintJerrycans },
  umbrella: { box: { halfWidth: 1.15, top: 2.04, bottom: 0.22 }, shadowX: 0.95, shadowY: 0.2, body: paintUmbrella },
  cooler: { box: { halfWidth: 0.52, top: 0.84, bottom: 0.14 }, shadowX: 0.5, shadowY: 0.12, body: paintCooler },
  deckchair: { box: { halfWidth: 0.66, top: 1.14, bottom: 0.14 }, shadowX: 0.6, shadowY: 0.13, body: paintDeckchair },
  'ad-board': { box: { halfWidth: 0.96, top: 0.92, bottom: 0.14 }, shadowX: 0.92, shadowY: 0.13, body: paintAdBoard },
  drum: { box: { halfWidth: 0.52, top: 1.08, bottom: 0.14 }, shadowX: 0.48, shadowY: 0.12, body: paintDrum },
  seats: { box: { halfWidth: 0.68, top: 1.02, bottom: 0.14 }, shadowX: 0.64, shadowY: 0.12, body: paintSeats },
}

/** Each kind's main colours, for the flecks it breaks into (particles.ts). */
export const OBJECT_COLORS: Readonly<Record<ObjectKindId, readonly string[]>> = {
  bin: [BIN_BODY, BIN_LID, BIN_PANEL],
  kiosk: [KIOSK_WOOD, AWNING_RED, AWNING_SAND, GOODS[0]],
  chairs: [CHAIR, CHAIR_SHADE],
  'round-table': [CLOTH, TABLE_GOLD, FLOWER],
  speaker: [SPEAKER, CONE, SPEAKER_LIGHT],
  balloons: [BALLOONS[1], BALLOONS[2], BALLOONS[3], BALLOONS[0]],
  sandbags: [SANDBAG, SANDBAG_SHADE],
  crate: [PINE, PINE_DARK],
  jerrycans: [JERRYCAN, JERRYCAN_DARK, JERRYCAN_CAP],
  umbrella: [UMBRELLA_RED, UMBRELLA_WHITE, UMBRELLA_POLE],
  cooler: [COOLER, COOLER_LID],
  deckchair: [DECK_YELLOW, DECK_TEAL, DECK_WOOD],
  'ad-board': [AD_PANEL, AD_SLASH, AD_WORD],
  drum: [DRUM_SHELL, DRUM_HEAD, DRUM_BAND],
  seats: [STAND_SEAT, STAND_SEAT_SHADE],
}

/** Each kind's extent around its ground point, in metres (for culling and the size limit). */
export const OBJECT_BOXES: Readonly<Record<ObjectKindId, SpriteBox>> = {
  bin: OBJECT_ART.bin.box,
  kiosk: OBJECT_ART.kiosk.box,
  chairs: OBJECT_ART.chairs.box,
  'round-table': OBJECT_ART['round-table'].box,
  speaker: OBJECT_ART.speaker.box,
  balloons: OBJECT_ART.balloons.box,
  sandbags: OBJECT_ART.sandbags.box,
  crate: OBJECT_ART.crate.box,
  jerrycans: OBJECT_ART.jerrycans.box,
  umbrella: OBJECT_ART.umbrella.box,
  cooler: OBJECT_ART.cooler.box,
  deckchair: OBJECT_ART.deckchair.box,
  'ad-board': OBJECT_ART['ad-board'].box,
  drum: OBJECT_ART.drum.box,
  seats: OBJECT_ART.seats.box,
}

const OBJECT_KIND_IDS = Object.keys(OBJECT_ART) as ObjectKindId[]

export interface ObjectSprites {
  /**
   * The sheet of every kind in `kinds` (by id) painted at `ppm` (from `spritePpm`): a kind is
   * painted the first time it's asked for at that `ppm`, so a place paints only its own; all are
   * repainted when `ppm` changes. Without `kinds`, every kind.
   */
  at(ppm: number, kinds?: readonly { readonly id: ObjectKindId }[]): Readonly<Partial<Record<ObjectKindId, SpriteSheet>>>
}

export function createObjectSprites(): ObjectSprites {
  let sheets: Partial<Record<ObjectKindId, SpriteSheet>> = {}
  let painted = 0
  return {
    at(ppm, kinds) {
      if (ppm !== painted) {
        sheets = {}
        painted = ppm
      }
      if (kinds === undefined) {
        for (const id of OBJECT_KIND_IDS) sheets[id] ??= paintObject(OBJECT_ART[id], ppm)
      } else {
        for (let k = 0; k < kinds.length; k++) sheets[kinds[k].id] ??= paintObject(OBJECT_ART[kinds[k].id], ppm)
      }
      return sheets
    },
  }
}

function paintObject(art: ObjectArt, ppm: number): SpriteSheet {
  const m = spriteMetrics(art.box, ppm)
  const canvas = document.createElement('canvas')
  canvas.width = m.width * 2
  canvas.height = m.height
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ppm, 0, 0, ppm, OBJECT_SHADOW_FRAME * m.width + m.anchorX, m.anchorY)
  oval(ctx, 0, 0, art.shadowX, art.shadowY, SHADOW, false)
  ctx.setTransform(ppm, 0, 0, ppm, OBJECT_BODY_FRAME * m.width + m.anchorX, m.anchorY)
  art.body(ctx)
  return { canvas, metrics: m, ppm }
}

// ---------- Loot: food and the magnet ----------

/** The glow-and-shadow frame and the body's, side by side in a loot sheet (as in a token's). */
export const LOOT_SHADOW_FRAME = 0
export const LOOT_BODY_FRAME = 1
/** A chest's sheet goes on with its shine frames (`chestShine`), from this column. */
export const LOOT_SHINE_FRAME = 2

/** The body's centre sits this far above its ground point, in metres (it hovers a little). */
const LOOT_LIFT = 0.45
/** The glow on the ground: its radius across, in metres, and how flat it is. */
const LOOT_GLOW_RADIUS = 0.8
const LOOT_GLOW_FLAT = 0.55
/** The white rim outside the dark outline, in metres (about 2 CSS px on a phone). */
const LOOT_RIM = 0.065
const LOOT_RIM_COLOUR = '#ffffff'

/** Every loot sheet's extent around its ground point at rest, in metres (the bob adds TOKEN_BOB on top). */
export const LOOT_BOX: SpriteBox = { halfWidth: LOOT_GLOW_RADIUS, top: 0.92 + LOOT_RIM, bottom: LOOT_GLOW_RADIUS * LOOT_GLOW_FLAT }

interface LootArt {
  /** The glow's colour, as `r, g, b`. */
  readonly glow: string
  /** The glow's radius across, in metres (LOOT_GLOW_RADIUS if not given). */
  readonly glowRadius?: number
  /** The shadow's radius across, in metres (0.36 if not given). */
  readonly shadow?: number
  /** Paints the body around the ground point (its centre LOOT_LIFT above it), in metres. */
  readonly body: (ctx: Ctx) => void
  /** The body (and its shine) painted this many times its size (1 if not given). */
  readonly scale?: number
}

// Falafel: three brown balls with lettuce and tomato in a sand-coloured pita pocket.
const PITA = '#f2c27b'
const PITA_EDGE = '#d9963f'
const FALAFEL = '#8b4a1c'
const FALAFEL_CRUST = '#b8692e'
const LETTUCE = '#5fbf3a'
const TOMATO = '#e63946'

function paintFalafel(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  // The filling, behind the pocket's front.
  oval(ctx, -0.3, cy - 0.12, 0.09, 0.06, LETTUCE)
  oval(ctx, 0.3, cy - 0.1, 0.09, 0.06, LETTUCE)
  disc(ctx, 0.12, cy - 0.17, 0.07, TOMATO)
  for (const [bx, by] of [[-0.19, -0.16], [0.03, -0.23], [0.22, -0.15]] as const) {
    disc(ctx, bx, cy + by, 0.135, FALAFEL)
    disc(ctx, bx - 0.035, cy + by - 0.04, 0.045, FALAFEL_CRUST, false)
  }
  // The pocket: a soft U, its open top dipping a little.
  ctx.beginPath()
  ctx.moveTo(-0.42, cy - 0.1)
  ctx.quadraticCurveTo(-0.45, cy + 0.36, 0, cy + 0.36)
  ctx.quadraticCurveTo(0.45, cy + 0.36, 0.42, cy - 0.1)
  ctx.quadraticCurveTo(0, cy + 0.02, -0.42, cy - 0.1)
  ctx.closePath()
  finish(ctx, PITA)
  stroke(ctx, 0.025, PITA_EDGE, () => {
    ctx.moveTo(-0.3, cy + 0.12)
    ctx.quadraticCurveTo(0, cy + 0.2, 0.3, cy + 0.12)
  })
}

// The watermelon: a half-round slice, flat side up, a green rind, red flesh, black seeds.
const RIND = '#2d8a3e'
const RIND_PALE = '#d8f5b0'
const MELON = '#ff4d5a'
const SEED = '#2b1d1d'

function paintWatermelon(ctx: Ctx): void {
  const cx = 0
  const cy = -LOOT_LIFT - 0.2
  const half = (r: number, fill: string, outline: boolean): void => {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI)
    ctx.closePath()
    finish(ctx, fill, outline)
  }
  half(0.44, RIND, true)
  half(0.37, RIND_PALE, false)
  half(0.33, MELON, false)
  for (const [sx, sy] of [[-0.18, 0.08], [0, 0.12], [0.18, 0.08], [-0.09, 0.22], [0.09, 0.22]] as const) {
    oval(ctx, cx + sx, cy + sy, 0.025, 0.04, SEED, false)
  }
  // The flat top's outline again, over the flesh.
  stroke(ctx, 0.01, INK, () => {
    ctx.moveTo(cx - 0.44, cy)
    ctx.lineTo(cx + 0.44, cy)
  })
}

// The ice pop: orange with a red tip and a bite out of its corner, on a wooden stick, leaning.
const POP = '#ff8a1f'
const POP_TIP = '#ff4b3a'
const STICK = '#e8c17a'
const POP_SHINE = 'rgba(255, 255, 255, 0.55)'

function paintIcePop(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.save()
  ctx.translate(0, cy)
  ctx.rotate(0.22)
  box(ctx, -0.05, 0.16, 0.1, 0.27, 0.05, STICK)
  const pop = (): void => {
    const x = -0.19
    const y = -0.38
    const w = 0.38
    const h = 0.58
    const r = 0.17
    // A rounded bar with a bite out of its top right corner.
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - 0.16, y)
    ctx.arc(x + w - 0.02, y + 0.04, 0.12, Math.PI, Math.PI * 0.5, true)
    ctx.lineTo(x + w, y + h - 0.06)
    ctx.arcTo(x + w, y + h, x + w - 0.06, y + h, 0.06)
    ctx.lineTo(x + 0.06, y + h)
    ctx.arcTo(x, y + h, x, y + h - 0.06, 0.06)
    ctx.lineTo(x, y + r)
    ctx.arcTo(x, y, x + r, y, r)
    ctx.closePath()
  }
  pop()
  ctx.fillStyle = POP
  ctx.fill()
  ctx.save()
  pop()
  ctx.clip()
  ctx.fillStyle = POP_TIP
  ctx.fillRect(-0.25, -0.45, 0.5, 0.22)
  ctx.restore()
  pop()
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
  box(ctx, -0.13, -0.2, 0.06, 0.3, 0.03, POP_SHINE, false)
  ctx.restore()
}

// The wedding hall's food. A skewer: chunks of grilled meat with onion and pepper between them on
// a wooden stick, lying across at a slant.
const SKEWER_STICK = '#d9b26f'
const MEAT = '#8a4220'
const MEAT_GRILL = '#5a2a14'
const ONION = '#f3e6d0'
const PEPPER = '#e8442e'

function paintSkewer(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.save()
  ctx.translate(0, cy)
  ctx.rotate(-0.35)
  capsule(ctx, -0.5, 0, 0.5, 0, 0.05, SKEWER_STICK)
  const pieces = [MEAT, ONION, MEAT, PEPPER, MEAT] as const
  pieces.forEach((fill, k) => {
    const px = -0.3 + k * 0.15
    if (fill === MEAT) {
      box(ctx, px - 0.08, -0.12, 0.16, 0.24, 0.05, MEAT)
      stroke(ctx, 0.02, MEAT_GRILL, () => {
        ctx.moveTo(px - 0.05, -0.06)
        ctx.lineTo(px + 0.05, -0.1)
        ctx.moveTo(px - 0.05, 0.06)
        ctx.lineTo(px + 0.05, 0.02)
      })
    } else {
      box(ctx, px - 0.05, -0.1, 0.1, 0.2, 0.04, fill)
    }
  })
  ctx.restore()
}

// A slice of the wedding cake: white icing, two sponge layers with pink cream, a strawberry on top.
const SPONGE = '#f6d58e'
const ICING = '#fffaf0'
const CREAM = '#ff9fbf'
const STRAWBERRY = '#e8334a'

function paintCake(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  // The slice from the side: a wedge, its point to the left.
  const wedge = (top: number, bottom: number, fill: string, outline: boolean): void => {
    ctx.beginPath()
    ctx.moveTo(-0.42, cy + bottom)
    ctx.lineTo(-0.42, cy + top + 0.08)
    ctx.lineTo(0.36, cy + top)
    ctx.lineTo(0.36, cy + bottom)
    ctx.closePath()
    finish(ctx, fill, outline)
  }
  wedge(-0.22, 0.3, SPONGE, true)
  wedge(0.0, 0.07, CREAM, false)
  wedge(-0.22, -0.12, ICING, false)
  stroke(ctx, 0.01, INK, () => {
    ctx.moveTo(-0.42, cy - 0.14)
    ctx.lineTo(-0.42, cy + 0.3)
  })
  disc(ctx, 0.12, cy - 0.33, 0.1, STRAWBERRY)
  disc(ctx, 0.1, cy - 0.42, 0.04, FLOWER_LEAF, false)
}

// Bourekas: a golden triangle of puff pastry, sesame on top.
const PASTRY = '#e9a63d'
const PASTRY_LIGHT = '#f7c86a'
const SESAME = '#fff4d6'

function paintBourekas(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.beginPath()
  ctx.moveTo(-0.42, cy + 0.28)
  ctx.quadraticCurveTo(0, cy + 0.36, 0.42, cy + 0.28)
  ctx.quadraticCurveTo(0.12, cy - 0.1, 0.02, cy - 0.36)
  ctx.quadraticCurveTo(-0.1, cy - 0.1, -0.42, cy + 0.28)
  ctx.closePath()
  finish(ctx, PASTRY)
  stroke(ctx, 0.04, PASTRY_LIGHT, () => {
    ctx.moveTo(-0.22, cy + 0.18)
    ctx.quadraticCurveTo(-0.02, cy + 0.02, 0.02, cy - 0.2)
  })
  for (const [sx, sy] of [[-0.1, 0.1], [0.08, 0.04], [0.16, 0.16], [-0.02, 0.2], [0.02, -0.08]] as const) {
    oval(ctx, sx, cy + sy, 0.022, 0.012, SESAME, false)
  }
}

// The army base's food. A schnitzel: a golden breaded cutlet, its crumbs a darker gold, with a
// lemon wedge on it.
const SCHNITZEL = '#d99a3a'
const CRUMB = '#b8772a'
const LEMON = '#ffe14d'
const LEMON_PITH = '#fff6c2'

function paintSchnitzel(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.beginPath()
  ctx.moveTo(-0.44, cy + 0.06)
  ctx.bezierCurveTo(-0.46, cy - 0.26, -0.06, cy - 0.32, 0.12, cy - 0.22)
  ctx.bezierCurveTo(0.34, cy - 0.3, 0.5, cy - 0.12, 0.44, cy + 0.08)
  ctx.bezierCurveTo(0.38, cy + 0.3, -0.4, cy + 0.32, -0.44, cy + 0.06)
  ctx.closePath()
  finish(ctx, SCHNITZEL)
  for (const [sx, sy] of [[-0.26, -0.06], [-0.1, 0.12], [0.08, -0.08], [0.24, 0.1], [-0.3, 0.14], [0.3, -0.1]] as const) {
    disc(ctx, sx, cy + sy, 0.03, CRUMB, false)
  }
  // The lemon wedge: a half-disc, rind down.
  ctx.beginPath()
  ctx.arc(0.12, cy - 0.12, 0.15, 0, Math.PI)
  ctx.closePath()
  finish(ctx, LEMON)
  ctx.beginPath()
  ctx.arc(0.12, cy - 0.12, 0.1, 0, Math.PI)
  ctx.closePath()
  finish(ctx, LEMON_PITH, false)
}

// Loof: an olive tin, its lid peeled back, the pink meat showing.
const TIN = '#6b7a3a'
const TIN_RIM = '#b9bfa8'
const LOOF = '#d98a8a'

function paintLoof(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  // The lid, peeled up behind, then the body and the open top seen from a little above.
  ctx.beginPath()
  ctx.ellipse(0.12, cy - 0.28, 0.26, 0.09, -0.5, 0, Math.PI * 2)
  finish(ctx, TIN_RIM)
  box(ctx, -0.3, cy - 0.12, 0.6, 0.42, 0.06, TIN)
  stroke(ctx, 0.02, TIN_RIM, () => {
    ctx.moveTo(-0.28, cy + 0.08)
    ctx.lineTo(0.28, cy + 0.08)
  })
  oval(ctx, 0, cy - 0.12, 0.3, 0.1, TIN_RIM)
  oval(ctx, 0, cy - 0.12, 0.24, 0.07, LOOF, false)
}

// A wafer bar: a light biscuit with its square grid, a pink cream layer through the middle.
const WAFER = '#e8c27a'
const WAFER_LINE = '#c99a48'
const WAFER_CREAM = '#f4a6b8'

function paintWafer(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.save()
  ctx.translate(0, cy)
  ctx.rotate(-0.25)
  box(ctx, -0.42, -0.18, 0.84, 0.36, 0.04, WAFER)
  box(ctx, -0.42, -0.03, 0.84, 0.06, 0.01, WAFER_CREAM, false)
  stroke(ctx, 0.012, WAFER_LINE, () => {
    for (let x = -0.3; x < 0.4; x += 0.12) {
      ctx.moveTo(x, -0.16)
      ctx.lineTo(x, -0.05)
      ctx.moveTo(x, 0.05)
      ctx.lineTo(x, 0.16)
    }
  })
  ctx.restore()
}

// The beach's food. Corn on the cob: yellow kernels in rows, two green husk leaves at its end,
// lying at a slant.
const CORN = '#f6c843'
const KERNEL = '#e0a82a'
const HUSK = '#7cb342'

function paintCorn(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.save()
  ctx.translate(0, cy)
  ctx.rotate(-0.4)
  // The husk behind the cob's end.
  for (const tilt of [-0.18, 0.18]) {
    ctx.beginPath()
    ctx.moveTo(-0.2, 0)
    ctx.quadraticCurveTo(-0.38, tilt * 1.4, -0.52, tilt)
    ctx.quadraticCurveTo(-0.36, tilt * 0.4, -0.2, 0)
    ctx.closePath()
    finish(ctx, HUSK)
  }
  oval(ctx, 0.06, 0, 0.36, 0.15, CORN)
  for (let x = -0.2; x <= 0.32; x += 0.09) {
    for (const y of [-0.07, 0, 0.07]) disc(ctx, x, y, 0.022, KERNEL, false)
  }
  ctx.restore()
}

// A beigele: the long Jerusalem bagel, a golden ring thick with sesame.
const BEIGELE = '#c9873a'
const BEIGELE_LIGHT = '#e0a65a'

function paintBeigele(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  ctx.beginPath()
  ctx.ellipse(0, cy, 0.44, 0.26, 0, 0, Math.PI * 2)
  ctx.moveTo(0.26, cy)
  ctx.ellipse(0, cy, 0.26, 0.1, 0, 0, Math.PI * 2, true)
  finish(ctx, BEIGELE)
  stroke(ctx, 0.03, BEIGELE_LIGHT, () => {
    ctx.ellipse(0, cy - 0.04, 0.35, 0.17, 0, Math.PI * 1.1, Math.PI * 1.9)
  })
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2
    oval(ctx, Math.cos(a) * 0.36, cy + Math.sin(a) * 0.19, 0.02, 0.011, SESAME, false)
  }
}

// Limonana: a clear cup of pale green lemonade with mint, a lemon slice on the rim and a straw.
const CUP = 'rgba(230, 245, 245, 0.9)'
const LIMONANA = '#c6e36b'
const MINT = '#3fae5a'
const STRAW = '#ff5d8f'

function paintLimonana(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  capsule(ctx, 0.06, cy - 0.05, 0.18, cy - 0.4, 0.05, STRAW)
  // The cup, a little wider at the top, and the drink in it.
  ctx.beginPath()
  ctx.moveTo(-0.22, cy - 0.26)
  ctx.lineTo(0.22, cy - 0.26)
  ctx.lineTo(0.16, cy + 0.32)
  ctx.lineTo(-0.16, cy + 0.32)
  ctx.closePath()
  finish(ctx, CUP)
  ctx.beginPath()
  ctx.moveTo(-0.2, cy - 0.16)
  ctx.lineTo(0.2, cy - 0.16)
  ctx.lineTo(0.155, cy + 0.28)
  ctx.lineTo(-0.155, cy + 0.28)
  ctx.closePath()
  finish(ctx, LIMONANA, false)
  oval(ctx, -0.06, cy - 0.14, 0.07, 0.035, MINT, false)
  oval(ctx, 0.05, cy - 0.12, 0.06, 0.03, MINT, false)
  // The lemon slice on the rim.
  disc(ctx, -0.2, cy - 0.27, 0.11, LEMON)
  disc(ctx, -0.2, cy - 0.27, 0.07, LEMON_PITH, false)
}

// Seeds (גרעינים): a white paper cone heaped with black-and-white sunflower seeds, two spilled.
const PAPER = '#f4f1e8'
const PAPER_FOLD = '#d8d2c2'
const SUNFLOWER = '#2a2622'
const SUNFLOWER_STRIPE = '#e8e2d4'

function paintSeeds(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  const seed = (x: number, y: number, tilt: number): void => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    oval(ctx, 0, 0, 0.09, 0.05, SUNFLOWER)
    ctx.fillStyle = SUNFLOWER_STRIPE
    ctx.fillRect(-0.06, -0.01, 0.12, 0.02)
    ctx.restore()
  }
  // The heap first, so the cone's rim lies over its bottom.
  seed(-0.17, cy - 0.33, -0.5)
  seed(0.02, cy - 0.39, 0.3)
  seed(0.17, cy - 0.33, 0.9)
  seed(-0.07, cy - 0.33, -1.2)
  seed(0.09, cy - 0.31, 0.1)
  ctx.beginPath()
  ctx.moveTo(-0.3, cy - 0.24)
  ctx.lineTo(0.3, cy - 0.24)
  ctx.lineTo(0.02, cy + 0.4)
  ctx.closePath()
  finish(ctx, PAPER)
  stroke(ctx, 0.02, PAPER_FOLD, () => {
    ctx.moveTo(-0.1, cy - 0.2)
    ctx.lineTo(0.02, cy + 0.3)
  })
  box(ctx, -0.32, cy - 0.28, 0.64, 0.08, 0.03, PAPER)
  seed(0.3, cy + 0.2, 0.6)
  seed(0.22, cy + 0.33, -0.3)
}

// A hot dog: a long sausage in a golden bun, a zigzag of mustard along it, at a slight tilt.
const BUN = '#e3a857'
const BUN_LIGHT = '#f2c27b'
const SAUSAGE = '#b5452a'
const MUSTARD = '#ffd23f'

function paintHotDog(ctx: Ctx): void {
  ctx.save()
  ctx.translate(0, -LOOT_LIFT)
  ctx.rotate(-0.25)
  oval(ctx, 0, 0.06, 0.4, 0.15, BUN)
  capsule(ctx, -0.46, -0.03, 0.46, -0.03, 0.16, SAUSAGE)
  stroke(ctx, 0.03, MUSTARD, () => {
    ctx.moveTo(-0.34, -0.03)
    for (let k = 0; k < 7; k++) ctx.lineTo(-0.28 + k * 0.1, k % 2 === 0 ? -0.08 : 0.02)
  })
  // The bun's front half, over the sausage's bottom.
  ctx.beginPath()
  ctx.ellipse(0, 0.06, 0.4, 0.15, 0, 0, Math.PI)
  ctx.closePath()
  finish(ctx, BUN)
  stroke(ctx, 0.025, BUN_LIGHT, () => {
    ctx.moveTo(-0.24, 0.12)
    ctx.quadraticCurveTo(0, 0.17, 0.24, 0.12)
  })
  ctx.restore()
}

// Shawarma in a laffa: a fat roll wrapped in paper at the bottom, its open top showing the meat,
// tomato, pickles and a drip of tahini, leaning.
const LAFFA = '#ecd3a0'
const LAFFA_SPOT = '#c99a5a'
const SHAWARMA_MEAT = '#9a4f22'
const PICKLE = '#7cb342'
const TAHINI = '#f6efdc'

function paintShawarma(ctx: Ctx): void {
  ctx.save()
  ctx.translate(0, -LOOT_LIFT)
  ctx.rotate(-0.6)
  capsule(ctx, -0.38, 0, 0.28, 0, 0.32, LAFFA)
  disc(ctx, -0.02, -0.06, 0.025, LAFFA_SPOT, false)
  disc(ctx, 0.12, 0.07, 0.02, LAFFA_SPOT, false)
  // The filling at the open end.
  oval(ctx, 0.36, 0, 0.09, 0.15, SHAWARMA_MEAT)
  disc(ctx, 0.4, -0.08, 0.05, TOMATO)
  oval(ctx, 0.42, 0.07, 0.05, 0.03, PICKLE)
  stroke(ctx, 0.03, TAHINI, () => {
    ctx.moveTo(0.34, -0.04)
    ctx.quadraticCurveTo(0.3, 0.06, 0.24, 0.16)
  })
  // The paper round its bottom half, folded at the end.
  box(ctx, -0.48, -0.19, 0.4, 0.38, 0.08, PAPER)
  stroke(ctx, 0.02, PAPER_FOLD, () => {
    ctx.moveTo(-0.38, -0.14)
    ctx.lineTo(-0.38, 0.14)
  })
  ctx.restore()
}

// The magnet: a thick red horseshoe, open side up, with silver tips.
const MAGNET_RED = '#e5332a'
const MAGNET_TIP = '#d9dde6'
const MAGNET_SHINE = 'rgba(255, 255, 255, 0.6)'

function paintMagnet(ctx: Ctx): void {
  const cy = -LOOT_LIFT
  stroke(ctx, 0.17, MAGNET_RED, () => {
    ctx.moveTo(-0.2, cy - 0.27)
    ctx.lineTo(-0.2, cy + 0.04)
    ctx.arc(0, cy + 0.04, 0.2, Math.PI, 0, true)
    ctx.lineTo(0.2, cy - 0.27)
  })
  stroke(ctx, 0.035, MAGNET_SHINE, () => {
    ctx.moveTo(-0.23, cy - 0.15)
    ctx.lineTo(-0.23, cy + 0.03)
  })
  box(ctx, -0.29, cy - 0.4, 0.18, 0.15, 0.03, MAGNET_TIP)
  box(ctx, 0.11, cy - 0.4, 0.18, 0.15, 0.03, MAGNET_TIP)
}

const FOOD_GLOW = '255, 196, 92'

const FOOD_ART: Readonly<Record<FoodLook, LootArt>> = {
  falafel: { glow: FOOD_GLOW, body: paintFalafel },
  watermelon: { glow: FOOD_GLOW, body: paintWatermelon },
  'ice-pop': { glow: FOOD_GLOW, body: paintIcePop },
  skewer: { glow: FOOD_GLOW, body: paintSkewer },
  cake: { glow: FOOD_GLOW, body: paintCake },
  bourekas: { glow: FOOD_GLOW, body: paintBourekas },
  schnitzel: { glow: FOOD_GLOW, body: paintSchnitzel },
  loof: { glow: FOOD_GLOW, body: paintLoof },
  wafer: { glow: FOOD_GLOW, body: paintWafer },
  corn: { glow: FOOD_GLOW, body: paintCorn },
  beigele: { glow: FOOD_GLOW, body: paintBeigele },
  limonana: { glow: FOOD_GLOW, body: paintLimonana },
  seeds: { glow: FOOD_GLOW, body: paintSeeds },
  'hot-dog': { glow: FOOD_GLOW, body: paintHotDog },
  shawarma: { glow: FOOD_GLOW, body: paintShawarma },
}

const FOOD_LOOK_IDS = Object.keys(FOOD_ART) as FoodLook[]

const MAGNET_ART: LootArt = { glow: '255, 120, 120', body: paintMagnet }

// The chest: a plain golden box with a domed lid, two darker gold bands, a dark seam under the
// lid and a pale lock plate with a keyhole. It sits on the ground, wider and taller than any food.
const GOLD = '#f5bd2a'
const GOLD_LIGHT = '#ffd95a'
const GOLD_DARK = '#b97d0c'
const LOCK = '#fff1bd'
const GOLD_SHINE = 'rgba(255, 255, 255, 0.55)'
/** Half its width, the base's top and bottom, and the lid's top, in metres above the ground point. */
const CHEST_HALF = 0.52
const CHEST_FOOT = 0.06
const CHEST_SEAM = 0.56
const CHEST_TOP = 0.92
const CHEST_GLOW_RADIUS = 1.05

/** The chest's outline: the base and the domed lid as one shape (the shine is clipped to it). */
function chestShape(ctx: Ctx): void {
  const h = CHEST_HALF
  const side = CHEST_SEAM + 0.12
  // The controls' height that puts the dome's peak at CHEST_TOP.
  const pull = (4 * CHEST_TOP - side) / 3
  ctx.beginPath()
  ctx.moveTo(-h, -CHEST_FOOT)
  ctx.lineTo(-h, -side)
  ctx.bezierCurveTo(-h, -pull, h, -pull, h, -side)
  ctx.lineTo(h, -CHEST_FOOT)
  ctx.closePath()
}

function paintChest(ctx: Ctx): void {
  const h = CHEST_HALF
  // The lid's dome, light gold, then the base over its lower part.
  chestShape(ctx)
  finish(ctx, GOLD_LIGHT)
  box(ctx, -h, -CHEST_SEAM, h * 2, CHEST_SEAM - CHEST_FOOT, 0.04, GOLD)
  // The bands, over base and lid.
  for (const bx of [-0.32, 0.32]) {
    ctx.save()
    chestShape(ctx)
    ctx.clip()
    box(ctx, bx - 0.05, -CHEST_TOP - 0.1, 0.1, CHEST_TOP + 0.1 - CHEST_FOOT, 0.02, GOLD_DARK, false)
    ctx.restore()
  }
  // The seam under the lid.
  box(ctx, -h, -CHEST_SEAM - 0.03, h * 2, 0.06, 0.02, GOLD_DARK)
  // A light streak on the lid.
  ctx.beginPath()
  ctx.moveTo(-0.2, -CHEST_TOP + 0.07)
  ctx.quadraticCurveTo(0, -CHEST_TOP + 0.03, 0.18, -CHEST_TOP + 0.07)
  ctx.strokeStyle = GOLD_SHINE
  ctx.lineWidth = 0.05
  ctx.lineCap = 'round'
  ctx.stroke()
  // The lock plate and its keyhole.
  box(ctx, -0.1, -CHEST_SEAM - 0.08, 0.2, 0.22, 0.04, LOCK)
  disc(ctx, 0, -CHEST_SEAM + 0.01, 0.028, INK, false)
  box(ctx, -0.012, -CHEST_SEAM + 0.01, 0.024, 0.06, 0.01, INK, false)
  // The whole outline again, so the bands' ends are tidy.
  chestShape(ctx)
  ctx.strokeStyle = INK
  ctx.lineWidth = OUT
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** The shine band at `step` of `steps`: a soft slanted white band, left of the chest at 0, right at the end. */
function paintChestShine(ctx: Ctx, step: number, steps: number): void {
  const reach = CHEST_HALF + 0.35
  const x = -reach + (2 * reach * (step + 0.5)) / steps
  const w = 0.16
  const slant = 0.3
  const g = ctx.createLinearGradient(x - w, 0, x + w, 0)
  g.addColorStop(0, 'rgba(255, 255, 255, 0)')
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.75)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(x - w + slant, -CHEST_TOP - 0.1)
  ctx.lineTo(x + w + slant, -CHEST_TOP - 0.1)
  ctx.lineTo(x + w - slant, 0)
  ctx.lineTo(x - w - slant, 0)
  ctx.closePath()
  ctx.fill()
}

const CHEST_ART: LootArt = { glow: '255, 206, 64', glowRadius: CHEST_GLOW_RADIUS, shadow: 0.55, body: paintChest }

/** The chest's extent around its ground point, in metres: bigger than LOOT_BOX (any food) every way. */
export const CHEST_BOX: SpriteBox = {
  halfWidth: CHEST_GLOW_RADIUS,
  top: CHEST_TOP + OUT / 2 + LOOT_RIM + 0.02,
  bottom: CHEST_GLOW_RADIUS * LOOT_GLOW_FLAT,
}

/** An elite's small chest (events.ts): the boss chest at this size, with a smaller glow. */
const SMALL_CHEST_SCALE = 0.62
const SMALL_CHEST_GLOW_RADIUS = 0.7

const SMALL_CHEST_ART: LootArt = {
  glow: '255, 206, 64',
  glowRadius: SMALL_CHEST_GLOW_RADIUS,
  shadow: 0.36,
  body: paintChest,
  scale: SMALL_CHEST_SCALE,
}

/** The small chest's extent around its ground point, in metres. */
export const SMALL_CHEST_BOX: SpriteBox = {
  halfWidth: SMALL_CHEST_GLOW_RADIUS,
  top: (CHEST_TOP + OUT / 2) * SMALL_CHEST_SCALE + LOOT_RIM + 0.02,
  bottom: SMALL_CHEST_GLOW_RADIUS * LOOT_GLOW_FLAT,
}

/** One sheet per food look, the magnet's and the chests' (with their shine frames). */
export interface LootSheets {
  readonly foods: Readonly<Record<FoodLook, SpriteSheet>>
  readonly magnet: SpriteSheet
  readonly chest: SpriteSheet
  /** An elite's small chest. */
  readonly smallChest: SpriteSheet
}

export interface LootSprites {
  /** The sheets painted at `ppm` (from `spritePpm`), repainted only when `ppm` changes. */
  at(ppm: number): LootSheets
}

export function createLootSprites(): LootSprites {
  let sheets: LootSheets | null = null
  let painted = 0
  return {
    at(ppm) {
      if (sheets === null || ppm !== painted) {
        sheets = {
          foods: Object.fromEntries(FOOD_LOOK_IDS.map((look) => [look, paintLoot(FOOD_ART[look], ppm)])) as Record<
            FoodLook,
            SpriteSheet
          >,
          magnet: paintLoot(MAGNET_ART, ppm),
          chest: paintLoot(CHEST_ART, ppm, CHEST_BOX, CHEST_SHINE_STEPS),
          smallChest: paintLoot(SMALL_CHEST_ART, ppm, SMALL_CHEST_BOX, CHEST_SHINE_STEPS),
        }
        painted = ppm
      }
      return sheets
    },
  }
}

/** The rim is the body's shape stamped this many times around a circle, then whitened. */
const RIM_STEPS = 12

/**
 * A loot sheet in `lootBox`: the glow and shadow (LOOT_SHADOW_FRAME), the rimmed body
 * (LOOT_BODY_FRAME) and, for `shineSteps` above 0, that many shine frames from LOOT_SHINE_FRAME
 * (the chest's band, clipped to the body's shape).
 */
function paintLoot(art: LootArt, ppm: number, lootBox: SpriteBox = LOOT_BOX, shineSteps = 0): SpriteSheet {
  const m = spriteMetrics(lootBox, ppm)
  const canvas = document.createElement('canvas')
  canvas.width = m.width * (2 + shineSteps)
  canvas.height = m.height
  const ctx = canvas.getContext('2d')!
  const glowRadius = art.glowRadius ?? LOOT_GLOW_RADIUS

  // The glow, a soft flattened disc on the ground, and the shadow in it.
  ctx.setTransform(ppm, 0, 0, ppm * LOOT_GLOW_FLAT, LOOT_SHADOW_FRAME * m.width + m.anchorX, m.anchorY)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRadius)
  g.addColorStop(0, `rgba(${art.glow}, 0.55)`)
  g.addColorStop(0.55, `rgba(${art.glow}, 0.25)`)
  g.addColorStop(1, `rgba(${art.glow}, 0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, glowRadius, 0, Math.PI * 2)
  ctx.fill()
  ctx.setTransform(ppm, 0, 0, ppm, LOOT_SHADOW_FRAME * m.width + m.anchorX, m.anchorY)
  const shadow = art.shadow ?? 0.36
  oval(ctx, 0, 0, shadow, (shadow / 0.36) * 0.1, SHADOW, false)

  // The body on its own canvas, then a white rim from its shape stamped round a circle.
  const body = document.createElement('canvas')
  body.width = m.width
  body.height = m.height
  const bctx = body.getContext('2d')!
  const bodyPpm = ppm * (art.scale ?? 1)
  bctx.setTransform(bodyPpm, 0, 0, bodyPpm, m.anchorX, m.anchorY)
  art.body(bctx)
  const rimmed = document.createElement('canvas')
  rimmed.width = m.width
  rimmed.height = m.height
  const rctx = rimmed.getContext('2d')!
  const rim = Math.max(1, LOOT_RIM * ppm)
  for (let k = 0; k < RIM_STEPS; k++) {
    const a = (k / RIM_STEPS) * Math.PI * 2
    rctx.drawImage(body, Math.cos(a) * rim, Math.sin(a) * rim)
  }
  rctx.globalCompositeOperation = 'source-in'
  rctx.fillStyle = LOOT_RIM_COLOUR
  rctx.fillRect(0, 0, m.width, m.height)
  rctx.globalCompositeOperation = 'source-over'
  rctx.drawImage(body, 0, 0)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(rimmed, LOOT_BODY_FRAME * m.width, 0)

  // The shine frames: the band painted over a copy of the body, kept only where the body is.
  for (let k = 0; k < shineSteps; k++) {
    const shine = document.createElement('canvas')
    shine.width = m.width
    shine.height = m.height
    const sctx = shine.getContext('2d')!
    sctx.drawImage(body, 0, 0)
    sctx.globalCompositeOperation = 'source-in'
    sctx.setTransform(bodyPpm, 0, 0, bodyPpm, m.anchorX, m.anchorY)
    paintChestShine(sctx, k, shineSteps)
    ctx.drawImage(shine, (LOOT_SHINE_FRAME + k) * m.width, 0)
  }
  return { canvas, metrics: m, ppm }
}
