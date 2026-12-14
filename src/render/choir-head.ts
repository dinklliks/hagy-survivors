// The Choir as drawn: one giant chanting head hovering over the street, and its rings of letters.
//
// The head is 3.8 m across (some 125 CSS px on a 390 px phone, a third of the screen; with the
// crowd round it, nearly half), hovering CHOIR_HEAD_LIFT above its ground point, so the red danger
// ring of its body shows below its chin. Round the top and sides of its head, the crowd it swallowed
// pokes out: a dozen small heads in the shouters' caps and helmets, each with its own little open
// mouth, bobbing in turn to the chant. The face is drawn (no photo needed): angry brows, eyes that
// follow Hagy, red cheeks and a huge mouth that opens and closes to the beat and gapes wide for a
// moment on every ring. A photo in content.ts replaces the drawn face (the crowd and the halo stay).
// A red glow behind it beats with the chant, and turns white for a moment on a hit, like a boss's
// halo. As it forms, it grows out of nothing with a little overshoot while the crowd flies in.
// Calm (reduced motion): no beat, no bob, a half-open mouth that still gapes on a ring, and it
// fades in instead of growing.
//
// Its letters are the danger, so they are the loudest thing on the street: bright red, with a dark
// outline, a pale rim outside that and a red glow, about 1 m tall (31 CSS px on a 390 px phone, 26
// on a 320 px one, never below LETTER_MIN_PX), upright, over a small shadow on their ground point.
// They are drawn under Hagy, so one passing over him never hides him. Each of the chant's letters
// is painted once per size into its own small canvas (at the device pixel ratio) and stamped on
// whole device pixels, so they stay crisp and a frame does no text layout.
//
// `chantOpen`, `choirGrowth`, `gatherFlight` and `letterAlpha` are pure and tested; drawing touches
// the canvas and is checked in the dev server.

import { choirAge } from '../game/choir.ts'
import type { Run } from '../game/run.ts'
import { CHOIR_CHANT, CHOIR_CHANT_PERIOD, CHOIR_SHOUT } from '../game/tuning.ts'
import type { Ms } from '../game/types.ts'
import { drawPhotoOval } from './bobblehead.ts'
import { viewRect, worldToScreen, type Camera, type WorldRect } from './camera.ts'

// ---------- Sizes (metres; looks only, not physics) ----------

/** The head's radius. */
export const CHOIR_HEAD_RADIUS = 1.9
/** Its centre hovers this far above its ground point (up the screen). */
export const CHOIR_HEAD_LIFT = 1.2
/** The small heads of the crowd round it: how many, their radius, how far out from the rim. */
const CROWD_HEADS = 12
const CROWD_HEAD_RADIUS = 0.38
const CROWD_HEAD_OUT = 0.12
/** How far a small head bobs out on the beat. */
const CROWD_BOB = 0.1
/** The red glow reaches this far past the crowd's heads. */
const GLOW_OUT = 0.5
/** How far a drawing reaches round its ground point, in metres (up the screen is `top`). */
interface Reach {
  readonly halfWidth: number
  readonly top: number
  readonly bottom: number
}

/** Whether something at (`x`, `y`) reaching `reach` round it can show in `view` (as scene.ts's `shouterVisible`). */
function inView(x: number, y: number, view: WorldRect, reach: Reach): boolean {
  return (
    x + reach.halfWidth > view.minX &&
    x - reach.halfWidth < view.maxX &&
    y + reach.bottom > view.minY &&
    y - reach.top < view.maxY
  )
}

/** The whole figure's reach round its ground point, for culling. */
const CHOIR_REACH: Reach = {
  halfWidth: CHOIR_HEAD_RADIUS + 2 * CROWD_HEAD_RADIUS + GLOW_OUT,
  top: CHOIR_HEAD_LIFT + CHOIR_HEAD_RADIUS + 2 * CROWD_HEAD_RADIUS + GLOW_OUT,
  bottom: 1.4,
}

/** A letter's reach round its ground point (its glyph, rim and glow), for culling. */
const LETTER_REACH: Reach = { halfWidth: 1, top: 1.5, bottom: 0.5 }
/** A letter: its height, how high its centre floats over its ground point. */
const LETTER_SIZE = 0.95
const LETTER_LIFT = 0.4
/** Never smaller than this, in CSS px, however small the screen. */
const LETTER_MIN_PX = 22
/** Fades in over this long from its mouth, and out over LETTER_FADE_OUT before it's gone. */
const LETTER_FADE_IN: Ms = 120
const LETTER_FADE_OUT: Ms = 400

// ---------- Colours ----------

const INK = '#1d1d27'
const SKIN = '#f2b98c'
const CHEEK = 'rgba(232, 72, 72, 0.4)'
const EYE = '#ffffff'
const MOUTH = '#4a0f1a'
const TONGUE = '#ff6b81'
const TEETH = '#fbfbf5'
const GLOW = '255, 61, 46'
const HIT_GLOW = '255, 255, 255'
const HIT_WASH = 'rgba(255, 255, 255, 0.45)'
const SHADOW = 'rgba(0, 0, 0, 0.4)'
const RING_FILL = 'rgba(255, 45, 35, 0.2)'
const RING_RIM = 'rgba(255, 70, 50, 0.7)'
/** The swallowed crowd: its skins and its caps, helmets and hair (sprites.ts's kinds). */
const CROWD_SKINS = ['#f5c7a0', '#d9a07a', '#c68a62']
const CROWD_CAPS = ['#3a86ff', '#9be564', '#3b2a20', '#ff5d8f', '#8e5cf7', '#2a9d8f']

const LETTER_FILL = '#ff4436'
const LETTER_RIM = 'rgba(255, 244, 228, 0.95)'
const LETTER_GLOW = 'rgba(255, 50, 30, 0.45)'
const LETTER_SHADOW = 'rgba(0, 0, 0, 0.3)'
const LETTER_FONT = "900 {px}px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"

// ---------- Pure helpers ----------

/**
 * How wide its mouth is open, 0..1, at run time `elapsed`, `sinceRing` ms after its last ring
 * (Infinity before the first): wide open (1) for `shout` ms after a ring; otherwise it opens and
 * closes with the chant's beat between 0.25 and 0.75 (calm: a steady 0.5).
 */
export function chantOpen(
  elapsed: Ms,
  sinceRing: Ms,
  calm: boolean,
  period: Ms = CHOIR_CHANT_PERIOD,
  shout: Ms = CHOIR_SHOUT,
): number {
  if (sinceRing >= 0 && sinceRing < shout) return 1
  if (calm || !(period > 0)) return 0.5
  return 0.5 - 0.25 * Math.cos((2 * Math.PI * elapsed) / period)
}

/**
 * Its size as it forms, as a share of its full size, `age` ms after it came (-1: not come, or come
 * long ago): from 0.3 up past 1 a little and back over the gather (an ease-out with overshoot),
 * then 1. Calm: always 1 (it fades in instead).
 */
export function choirGrowth(age: Ms, gather: Ms, calm: boolean): number {
  if (calm || age < 0 || !(gather > 0) || age >= gather) return 1
  const t = Math.max(0, age / gather)
  const c1 = 1.70158
  const c3 = c1 + 1
  const back = 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
  return 0.3 + 0.7 * back
}

/**
 * How far gathered shouter `index` is on its flight into the head, 0..1, `age` ms after The
 * Choir came: each starts at its own moment in the first 35% of the gather (scattered by the golden
 * ratio, so neighbours don't leave together) and speeds up into the head over 60% of it. Reaches
 * 1 (swallowed) before the gather ends.
 */
export function gatherFlight(age: Ms, gather: Ms, index: number): number {
  if (!(gather > 0)) return 1
  const start = ((index * 0.6180339887498949) % 1) * 0.35
  const u = Math.min(1, Math.max(0, (age / gather - start) / 0.6))
  return u * u
}

/** A letter's opacity with `life` ms of its `total` left: fading in from its mouth, out at its end. */
export function letterAlpha(life: Ms, total: Ms): number {
  const age = total - life
  const fadeIn = Math.min(1, Math.max(0, age / LETTER_FADE_IN))
  const fadeOut = Math.min(1, Math.max(0, life / LETTER_FADE_OUT))
  return Math.min(fadeIn, fadeOut)
}

// ---------- The head ----------

/**
 * The Choir, wherever one lives in view (a boss kind with id `choir`; bosses' own layer skips it):
 * its danger ring and shadow on the ground, the beating glow, the crowd round it, and the face.
 */
export function createChoirDrawer(photo: () => HTMLImageElement | null) {
  return (ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void => {
    const pool = run.enemies
    const kinds = run.config.crowd.kinds
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const age = choirAge(run)
    const tuning = run.config.choir
    const growth = choirGrowth(age, tuning.gather, calm)
    const fade = age < 0 ? 1 : Math.min(1, age / (calm ? 400 : 150))
    const sinceRing = run.choir.rings > 0 ? tuning.ringEvery - run.choir.ringIn : Infinity
    const open = chantOpen(run.elapsed, sinceRing, calm)
    const beat = calm ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * run.elapsed) / CHOIR_CHANT_PERIOD)
    const hagy = worldToScreen(camera, run.hagy)
    const face = photo()
    for (let i = 0; i < pool.capacity; i++) {
      if (pool.alive[i] === 0) continue
      const stats = kinds[pool.kind[i]]
      if (stats.id !== 'choir' || !inView(pool.x[i], pool.y[i], view, CHOIR_REACH)) continue
      const sx = ox + pool.x[i] * scale
      const sy = oy + pool.y[i] * scale
      const r = stats.radius * scale
      ctx.save()
      ctx.globalAlpha = fade
      // The danger ring (its body) and the shadow of the hovering head.
      ctx.beginPath()
      ctx.ellipse(sx, sy, r, r * 0.55, 0, 0, Math.PI * 2)
      ctx.fillStyle = RING_FILL
      ctx.fill()
      ctx.lineWidth = Math.max(2, 0.06 * scale)
      ctx.strokeStyle = RING_RIM
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(sx, sy, r * 0.8 * growth, r * 0.3 * growth, 0, 0, Math.PI * 2)
      ctx.fillStyle = SHADOW
      ctx.fill()

      const R = CHOIR_HEAD_RADIUS * scale * growth
      const hx = sx
      const hy = sy - (CHOIR_HEAD_LIFT + 0.06 * beat) * scale
      drawHead(ctx, hx, hy, R, scale * growth, open, beat, run.elapsed, calm, pool.flash[i] > 0, hagy.x, hagy.y, face)
      ctx.restore()
    }
  }
}

/**
 * The Choir's head on its own, still and calm (the album's picture, ui/album.ts): the glow, the
 * crowd round its top and sides and the face (drawn, or `photo`), centred on `x`, `y` with a head
 * of radius `R` px of `ctx`'s space; the crowd reaches about half `R` further out. Painted afresh
 * each call: for a still picture only.
 */
export function paintChoirHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  R: number,
  photo: HTMLImageElement | null,
): void {
  drawHead(ctx, x, y, R, R / CHOIR_HEAD_RADIUS, 0.5, 0, 0, true, false, x, y, photo)
}

/** The glow, the crowd round the head, then the face (drawn, or the photo). Sizes in CSS px. */
function drawHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  R: number,
  scale: number,
  open: number,
  beat: number,
  elapsed: Ms,
  calm: boolean,
  hit: boolean,
  lookX: number,
  lookY: number,
  photo: HTMLImageElement | null,
): void {
  if (R <= 1) return
  const ink = Math.max(3, 0.09 * scale)
  // The glow behind everything, beating with the chant (white on a hit).
  const glowR = R + (2 * CROWD_HEAD_RADIUS + GLOW_OUT) * scale
  const g = ctx.createRadialGradient(hx, hy, R * 0.8, hx, hy, glowR)
  const colour = hit ? HIT_GLOW : GLOW
  g.addColorStop(0, `rgba(${colour}, ${hit ? 0.8 : 0.5 + 0.25 * beat})`)
  g.addColorStop(1, `rgba(${colour}, 0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(hx, hy, glowR, 0, Math.PI * 2)
  ctx.fill()

  // The crowd it swallowed, round its top and sides (none under its chin), each head chanting in turn.
  const small = CROWD_HEAD_RADIUS * scale
  ctx.lineWidth = Math.max(1.5, 0.05 * scale)
  ctx.strokeStyle = INK
  for (let k = 0; k < CROWD_HEADS; k++) {
    const a = -Math.PI - 0.35 + (k * (Math.PI + 0.7)) / (CROWD_HEADS - 1)
    const phase = calm ? 0.5 : 0.5 - 0.5 * Math.cos((2 * Math.PI * elapsed) / CHOIR_CHANT_PERIOD + (k % 2) * Math.PI)
    const out = R + (CROWD_HEAD_OUT + CROWD_BOB * phase) * scale
    const cx = hx + Math.cos(a) * out
    const cy = hy + Math.sin(a) * out
    ctx.beginPath()
    ctx.arc(cx, cy, small, 0, Math.PI * 2)
    ctx.fillStyle = CROWD_SKINS[k % CROWD_SKINS.length]
    ctx.fill()
    ctx.stroke()
    // A cap, helmet or hair over its top half.
    ctx.beginPath()
    ctx.arc(cx, cy, small, Math.PI, Math.PI * 2)
    ctx.closePath()
    ctx.fillStyle = CROWD_CAPS[k % CROWD_CAPS.length]
    ctx.fill()
    ctx.stroke()
    // Its little shouting mouth.
    ctx.beginPath()
    ctx.ellipse(cx, cy + small * 0.4, small * 0.3, small * (0.12 + 0.22 * phase), 0, 0, Math.PI * 2)
    ctx.fillStyle = MOUTH
    ctx.fill()
  }

  // The face: a thick dark outline, then the skin (or the photo).
  ctx.beginPath()
  ctx.arc(hx, hy, R + ink / 2, 0, Math.PI * 2)
  ctx.fillStyle = INK
  ctx.fill()
  if (photo !== null) {
    drawPhotoOval(ctx, photo, hx, hy, R, R)
  } else {
    drawFace(ctx, hx, hy, R, ink, open, beat, lookX, lookY)
  }
  if (hit) {
    ctx.beginPath()
    ctx.arc(hx, hy, R, 0, Math.PI * 2)
    ctx.fillStyle = HIT_WASH
    ctx.fill()
  }
}

/** The drawn face: cheeks, eyes following Hagy, angry brows and the huge chanting mouth. */
function drawFace(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  R: number,
  ink: number,
  open: number,
  beat: number,
  lookX: number,
  lookY: number,
): void {
  ctx.beginPath()
  ctx.arc(hx, hy, R, 0, Math.PI * 2)
  ctx.fillStyle = SKIN
  ctx.fill()

  ctx.fillStyle = CHEEK
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath()
    ctx.ellipse(hx + side * 0.5 * R, hy + 0.16 * R, 0.17 * R, 0.12 * R, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Eyes, the pupils turned toward Hagy.
  let dx = lookX - hx
  let dy = lookY - hy
  const d = Math.hypot(dx, dy)
  dx = d > 1 ? dx / d : 0
  dy = d > 1 ? dy / d : 1
  ctx.lineWidth = Math.max(1.5, ink * 0.6)
  ctx.strokeStyle = INK
  for (let side = -1; side <= 1; side += 2) {
    const ex = hx + side * 0.33 * R
    const ey = hy - 0.2 * R
    ctx.beginPath()
    ctx.ellipse(ex, ey, 0.19 * R, 0.16 * R, 0, 0, Math.PI * 2)
    ctx.fillStyle = EYE
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(ex + dx * 0.07 * R, ey + dy * 0.06 * R, 0.08 * R, 0, Math.PI * 2)
    ctx.fillStyle = INK
    ctx.fill()
  }

  // Angry brows, inner ends low, jumping a little on the beat.
  const lift = 0.04 * R * beat
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(3, 0.09 * R)
  ctx.beginPath()
  for (let side = -1; side <= 1; side += 2) {
    ctx.moveTo(hx + side * 0.56 * R, hy - 0.5 * R - lift)
    ctx.lineTo(hx + side * 0.13 * R, hy - 0.36 * R - lift)
  }
  ctx.stroke()

  // The mouth: a dark oval with a row of top teeth and a tongue, as open as the chant.
  const mx = hx
  const my = hy + 0.42 * R
  const rx = 0.36 * R
  const ry = (0.08 + 0.3 * open) * R
  ctx.beginPath()
  ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = MOUTH
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = TEETH
  ctx.fillRect(mx - rx, my - ry, 2 * rx, Math.max(2, 0.22 * ry))
  ctx.beginPath()
  ctx.ellipse(mx, my + ry * 0.7, rx * 0.6, ry * 0.5, 0, 0, Math.PI * 2)
  ctx.fillStyle = TONGUE
  ctx.fill()
  ctx.restore()
  ctx.lineWidth = Math.max(2, ink * 0.7)
  ctx.beginPath()
  ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2)
  ctx.stroke()
}

// ---------- The letters ----------

interface LetterSprite {
  readonly canvas: HTMLCanvasElement
  /** Its size in CSS px (square). */
  readonly size: number
}

/**
 * Every letter in flight, in slot order, each stamped from its glyph's sprite over its shadow.
 * Made once per scene; the sprites are painted again only when the letter size or pixel ratio
 * changes (a resize).
 */
export function createLetterDrawer() {
  let sprites: LetterSprite[] = []
  let spritePx = 0
  let spriteDpr = 0
  const glyphs = Array.from(CHOIR_CHANT)

  function paint(px: number, dpr: number): void {
    spritePx = px
    spriteDpr = dpr
    const size = Math.ceil(px * 1.7)
    sprites = glyphs.map((glyph) => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(size * dpr)
      canvas.height = Math.ceil(size * dpr)
      const c = canvas.getContext('2d')!
      c.scale(dpr, dpr)
      c.font = LETTER_FONT.replace('{px}', px.toFixed(1))
      c.direction = 'rtl'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      const x = size / 2
      const y = size / 2 + px * 0.04
      // Widest first: the red glow, the pale rim, the dark outline, then the bright fill.
      c.strokeStyle = LETTER_GLOW
      c.lineWidth = px * 0.5
      c.strokeText(glyph, x, y)
      c.strokeStyle = LETTER_RIM
      c.lineWidth = px * 0.32
      c.strokeText(glyph, x, y)
      c.strokeStyle = INK
      c.lineWidth = px * 0.2
      c.strokeText(glyph, x, y)
      c.fillStyle = LETTER_FILL
      c.fillText(glyph, x, y)
      return { canvas, size }
    })
  }

  return (ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number): void => {
    const letters = run.choir.letters
    if (letters.freeCount === letters.capacity) return
    const scale = camera.scale
    const px = Math.max(LETTER_MIN_PX, Math.round(LETTER_SIZE * scale))
    if (px !== spritePx || dpr !== spriteDpr) paint(px, dpr)
    const view = viewRect(camera)
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const total = run.config.choir.letterLife
    const lift = LETTER_LIFT * scale
    const { x, y, life, glyph, alive } = letters
    ctx.save()
    // Shadows first, so no shadow lies over a letter.
    ctx.fillStyle = LETTER_SHADOW
    for (let i = 0; i < letters.capacity; i++) {
      if (alive[i] === 0 || !inView(x[i], y[i], view, LETTER_REACH)) continue
      ctx.globalAlpha = letterAlpha(life[i], total)
      ctx.beginPath()
      ctx.ellipse(ox + x[i] * scale, oy + y[i] * scale, 0.3 * scale, 0.1 * scale, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (let i = 0; i < letters.capacity; i++) {
      if (alive[i] === 0 || !inView(x[i], y[i], view, LETTER_REACH)) continue
      const sprite = sprites[glyph[i]]
      if (sprite === undefined) continue
      ctx.globalAlpha = letterAlpha(life[i], total)
      const cx = Math.round((ox + x[i] * scale) * dpr) / dpr
      const cy = Math.round((oy + y[i] * scale - lift) * dpr) / dpr
      ctx.drawImage(sprite.canvas, cx - sprite.size / 2, cy - sprite.size / 2, sprite.size, sprite.size)
    }
    ctx.restore()
  }
}
