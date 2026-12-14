// A bobblehead on the street: a big round face on a small drawn body. The face is a photo in a
// circle, or a drawn silhouette when there's no photo (or it never loaded), so the game is
// complete with no pictures at all. Hagy's head is drawn by `hagy-face.ts` on the same body.
// Ported from chagai3's `render/bobblehead.ts`; new here: a bigger head, and an optional dark
// outline with a light halo around the whole figure (`BobbleEdge`), so it reads in a packed crowd.
// The rounded rectangles are drawn by hand (`roundRect` is missing on older iPhones).
//
// Sizes are in metres above the feet, turned into CSS pixels by the camera's scale. `bobbleLayout`
// is pure and tested; the drawing is checked in the dev server.

import type { ScreenPoint } from './camera.ts'

// ---------- Sizes (metres; looks only, not physics) ----------

const LEG_HEIGHT = 0.32
const LEG_WIDTH = 0.12
const LEG_GAP = 0.08
const TORSO_WIDTH = 0.5
const TORSO_HEIGHT = 0.42
const ARM_LENGTH = 0.3
const ARM_WIDTH = 0.1
/**
 * Big on purpose: the faces are the joke, and on a phone (12 m across) a head this big is about
 * 40 CSS px wide, enough for his brows, squint and steam to read. The whole figure stands about
 * 1.9 m, above the tallest shouter (1.7 m).
 */
export const HEAD_RADIUS = 0.66
/** How far the head sinks into the torso (a share of its radius). */
const HEAD_SINK = 0.25

const COLORS = {
  ink: '#1d1d27',
  outline: 'rgba(0, 0, 0, 0.35)',
  legs: '#24242e',
  skin: '#f0c38e',
  disc: '#cfd6e0',
  figure: '#8a94a6',
}

// ---------- Layout ----------

export interface ScreenRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface BobbleLayout {
  readonly head: ScreenPoint
  readonly headRadius: number
  readonly torso: ScreenRect
  /** Left then right, as seen on screen. */
  readonly legs: readonly [ScreenRect, ScreenRect]
  /** Where each arm ends (left then right, as seen on screen): where a held prop goes (boss-props.ts). */
  readonly hands: readonly [ScreenPoint, ScreenPoint]
}

/**
 * Where each part goes for a body standing at `feet` (on screen), at `scale` CSS px per metre, its
 * head `headScale` times the usual size (the `bobble` cheat's bigger heads), sunk as deep.
 */
export function bobbleLayout(feet: ScreenPoint, scale: number, headScale: number = 1): BobbleLayout {
  const s = Math.max(0, scale)
  const legW = LEG_WIDTH * s
  const legH = LEG_HEIGHT * s
  const gap = LEG_GAP * s
  const legY = feet.y - legH
  const torsoTop = feet.y - (LEG_HEIGHT + TORSO_HEIGHT) * s
  const headRadius = HEAD_RADIUS * s * Math.max(0, headScale)
  const torsoW = TORSO_WIDTH * s
  const reach = ARM_LENGTH * s
  const handY = torsoTop + TORSO_HEIGHT * s * 0.25 + reach * 0.85
  const handOut = torsoW / 2 + reach * 0.45
  return {
    head: { x: feet.x, y: torsoTop - headRadius * (1 - HEAD_SINK) },
    headRadius,
    torso: { x: feet.x - (TORSO_WIDTH * s) / 2, y: torsoTop, w: TORSO_WIDTH * s, h: TORSO_HEIGHT * s },
    legs: [
      { x: feet.x - gap / 2 - legW, y: legY, w: legW, h: legH },
      { x: feet.x + gap / 2, y: legY, w: legW, h: legH },
    ],
    hands: [
      { x: feet.x - handOut, y: handY },
      { x: feet.x + handOut, y: handY },
    ],
  }
}

// ---------- Drawing ----------

type Ctx = CanvasRenderingContext2D

/** Draws a head with its centre at `head` and the given radius (CSS px). */
export type DrawHead = (ctx: Ctx, head: ScreenPoint, radius: number) => void

/** Adds a head's outline (centre `head`, `radius` in CSS px) to the current path, without drawing. */
export type HeadPath = (ctx: Ctx, head: ScreenPoint, radius: number) => void

/** A round head's outline: a friend's photo or silhouette. */
export const circleHeadPath: HeadPath = (ctx, head, radius) => {
  if (radius <= 0) return
  ctx.moveTo(head.x + radius, head.y)
  ctx.arc(head.x, head.y, radius, 0, Math.PI * 2)
}

/** A dark outline and a light halo around the whole figure, drawn under it. */
export interface BobbleEdge {
  /** The dark outline's width outside the shapes, in CSS px. */
  readonly ink: number
  /** The light ring's width outside the outline, in CSS px (0 for none). */
  readonly halo: number
  readonly haloColour: string
  /** The head's outline, so the edge follows its shape. */
  readonly headPath: HeadPath
}

/**
 * A small body in its kit colour at `feet`, then the big head on top (`drawHead`), `headScale`
 * times its usual size. With `edge`, the figure's halo and dark outline go down first, and the
 * parts are filled over their inner half.
 */
export function drawBobblehead(
  ctx: Ctx,
  feet: ScreenPoint,
  scale: number,
  kit: string,
  drawHead: DrawHead,
  edge?: BobbleEdge,
  headScale: number = 1,
): void {
  const l = bobbleLayout(feet, scale, headScale)
  const t = l.torso
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (edge !== undefined) {
    if (edge.halo > 0) strokeEdge(ctx, l, scale, edge.headPath, edge.haloColour, edge.ink + edge.halo)
    if (edge.ink > 0) strokeEdge(ctx, l, scale, edge.headPath, COLORS.ink, edge.ink)
  }

  ctx.lineWidth = Math.max(1, 0.04 * scale)
  ctx.strokeStyle = COLORS.outline
  ctx.fillStyle = COLORS.legs
  ctx.beginPath()
  for (const leg of l.legs) roundedRectPath(ctx, leg, leg.w / 2)
  ctx.fill()

  // Arms: short skin-coloured stubs out of the shoulders, under the torso's edge.
  ctx.strokeStyle = COLORS.skin
  ctx.lineWidth = Math.max(1, ARM_WIDTH * scale)
  ctx.beginPath()
  armsPath(ctx, l)
  ctx.stroke()

  ctx.fillStyle = kit
  ctx.strokeStyle = COLORS.outline
  ctx.lineWidth = Math.max(1, 0.04 * scale)
  ctx.beginPath()
  roundedRectPath(ctx, t, t.w * 0.3)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  drawHead(ctx, l.head, l.headRadius)
}

/** Strokes the whole figure's outline in `colour`, reaching `out` CSS px past every part. */
function strokeEdge(ctx: Ctx, l: BobbleLayout, scale: number, headPath: HeadPath, colour: string, out: number): void {
  const t = l.torso
  ctx.strokeStyle = colour
  ctx.lineWidth = Math.max(1, ARM_WIDTH * scale) + 2 * out
  ctx.beginPath()
  armsPath(ctx, l)
  ctx.stroke()
  ctx.lineWidth = 2 * out
  ctx.beginPath()
  for (const leg of l.legs) roundedRectPath(ctx, leg, leg.w / 2)
  roundedRectPath(ctx, t, t.w * 0.3)
  headPath(ctx, l.head, l.headRadius)
  ctx.stroke()
}

/** Both arms' lines, out and down from the shoulders to the hands. */
function armsPath(ctx: Ctx, l: BobbleLayout): void {
  const t = l.torso
  const shoulder = t.y + t.h * 0.25
  ctx.moveTo(t.x + t.w * 0.15, shoulder)
  ctx.lineTo(l.hands[0].x, l.hands[0].y)
  ctx.moveTo(t.x + t.w * 0.85, shoulder)
  ctx.lineTo(l.hands[1].x, l.hands[1].y)
}

/** Adds a rounded rectangle to the current path (by hand: `roundRect` is missing on older iPhones). */
function roundedRectPath(ctx: Ctx, r: ScreenRect, radius: number): void {
  const rr = Math.max(0, Math.min(radius, r.w / 2, r.h / 2))
  ctx.moveTo(r.x + rr, r.y)
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rr)
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rr)
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rr)
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rr)
  ctx.closePath()
}

/** A friend's head: the photo in a circle if it has loaded, otherwise the silhouette. */
export function friendHead(photo: HTMLImageElement | null): DrawHead {
  return (ctx, head, radius) => {
    if (photo !== null) drawPhotoOval(ctx, photo, head.x, head.y, radius, radius)
    else drawSilhouette(ctx, head, radius)
  }
}

/**
 * A photo filling an oval (centre and radii in CSS px), cropped like CSS `object-fit: cover`,
 * with a thin dark ring so it reads on the street.
 */
export function drawPhotoOval(ctx: Ctx, img: HTMLImageElement, cx: number, cy: number, rx: number, ry: number): void {
  if (rx <= 0 || ry <= 0) return
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.save()
  ctx.clip()
  const w = img.naturalWidth || 1
  const h = img.naturalHeight || 1
  const cover = Math.max((2 * rx) / w, (2 * ry) / h)
  ctx.drawImage(img, cx - (w * cover) / 2, cy - (h * cover) / 2, w * cover, h * cover)
  ctx.restore()
  ctx.strokeStyle = COLORS.ink
  ctx.lineWidth = Math.max(1, Math.min(rx, ry) * 0.06)
  ctx.stroke()
  ctx.restore()
}

/** No photo: a pale disc with a plain head-and-shoulders figure in it. */
function drawSilhouette(ctx: Ctx, head: ScreenPoint, r: number): void {
  if (r <= 0) return
  ctx.save()
  ctx.beginPath()
  ctx.arc(head.x, head.y, r, 0, Math.PI * 2)
  ctx.fillStyle = COLORS.disc
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = COLORS.figure
  ctx.beginPath()
  ctx.arc(head.x, head.y - r * 0.15, r * 0.38, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(head.x, head.y + r * 0.85, r * 0.72, r * 0.55, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = COLORS.outline
  ctx.lineWidth = Math.max(1, r * 0.08)
  ctx.stroke()
  ctx.restore()
}
