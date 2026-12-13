// Hagy's face on the canvas: his photo from content.ts, or a drawn face when there is no photo or
// it won't load, with drawn effect layers on top (angry eyebrows, red face, steam, squint). The
// layers are switched by his mood: calm at the start, angrier as he levels up, and the full rage
// face in Hagy Mode. Each playable character (game/characters.ts) has a drawn face of his own
// (`FACES`: skin, hair and extras such as glasses, a moustache or a beard) under the same layers, so
// every one of them frowns, reddens, steams and squints by level the same way. Ported from chagai3's `render/hagy-face.ts` (itself chagai2's SVG face redrawn
// in the same 100×100 box); the moods are new, the whistle is gone, and the lines are thicker so
// the face reads at bobblehead size on a phone.
//
// `moodFor`, `photoUrl` and `loadPhoto` are pure or take an injected image, so tests run in plain
// Node. The drawing (`drawHagyFace`, `hagyHeadPath`) and `createPhoto` touch the DOM and are
// checked in the dev server.

import type { CharacterId } from '../game/characters.ts'
import { HAGY_MOOD_LEVELS } from '../game/tuning.ts'
import type { Ms } from '../game/types.ts'
import { drawPhotoOval, type DrawHead } from './bobblehead.ts'
import type { ScreenPoint } from './camera.ts'

// ---------- Mood ----------

/** How angry Hagy looks: by his level, or `rage` while Hagy Mode lasts. */
export type Mood = 'calm' | 'annoyed' | 'angry' | 'furious' | 'rage'

/** A drawn layer on his face. */
export type FaceEffect = 'browsAngry' | 'red' | 'steam' | 'squint'

/** The layers each mood switches on: each step adds one, so every mood looks different. */
export const MOOD_EFFECTS: Readonly<Record<Mood, readonly FaceEffect[]>> = {
  calm: [],
  annoyed: ['browsAngry'],
  angry: ['browsAngry', 'red'],
  furious: ['browsAngry', 'red', 'steam'],
  rage: ['browsAngry', 'red', 'steam', 'squint'],
}

/** What his mood depends on. */
export interface MoodInput {
  /** His level in the run (1 at the start). */
  readonly level: number
  /** Whether Hagy Mode is on. */
  readonly raging: boolean
}

/** The level from which each angrier mood shows. */
export type MoodLevels = Readonly<{ annoyed: number; angry: number; furious: number }>

/**
 * His mood: `rage` while Hagy Mode is on, whatever the level; otherwise the angriest mood whose
 * level he has reached (`HAGY_MOOD_LEVELS`), or `calm` below them all.
 */
export function moodFor({ level, raging }: MoodInput, levels: MoodLevels = HAGY_MOOD_LEVELS): Mood {
  if (raging) return 'rage'
  if (level >= levels.furious) return 'furious'
  if (level >= levels.angry) return 'angry'
  if (level >= levels.annoyed) return 'annoyed'
  return 'calm'
}

// ---------- Photo ----------

/**
 * The photo's URL under the site's base path, or `null` to draw the face. A blank path means
 * no photo; a full URL is kept as it is.
 */
export function photoUrl(path: string | null, base: string): string | null {
  const trimmed = path?.trim()
  if (!trimmed) return null
  if (/^(?:[a-z]+:)?\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed
  return base.replace(/\/*$/, '/') + trimmed.replace(/^\/+/, '')
}

/** The parts of an `<img>` that `loadPhoto` uses, so tests can pass a fake. */
export interface PhotoImage {
  src: string
  readonly naturalWidth: number
  addEventListener(type: 'load' | 'error', listener: () => void): void
}

/**
 * Load `src` into `img` and call `done` once: `true` if it loaded as a real picture, `false`
 * if it failed. A load with no width counts as failed (a broken file, or a dev server that
 * answered a missing file with something that isn't a picture).
 */
export function loadPhoto(img: PhotoImage, src: string, done: (ok: boolean) => void): void {
  let settled = false
  const settle = (ok: boolean) => {
    if (settled) return
    settled = true
    done(ok)
  }
  img.addEventListener('load', () => settle(img.naturalWidth > 0))
  img.addEventListener('error', () => settle(false))
  img.src = src
}

/** A face photo being loaded: `image()` is `null` until it has loaded, and stays `null` if it never does. */
export interface Photo {
  image(): HTMLImageElement | null
}

/**
 * Start loading `url` (from `photoUrl`); `null` means no photo at all. `onLoad` runs once it has
 * loaded, so a still picture (the street behind the start screen) can be redrawn with it.
 */
export function createPhoto(url: string | null, onLoad: () => void = () => {}): Photo {
  let loaded: HTMLImageElement | null = null
  if (url !== null) {
    const img = new Image()
    img.decoding = 'async'
    loadPhoto(img, url, (ok) => {
      if (!ok) return
      loaded = img
      onLoad()
    })
  }
  return { image: () => loaded }
}

// ---------- Drawing ----------

/** What his head shows this frame. */
export interface HagyLook {
  /** His photo once loaded, or `null` for the drawn face. */
  readonly photo: HTMLImageElement | null
  readonly effects: readonly FaceEffect[]
  /** Run time, for the steam's rise (it stands still while the run is paused). */
  readonly time: Ms
  /** Reduced motion: the steam stands still, partly risen, whatever the time. */
  readonly calm?: boolean
  /** Whose drawn face (`FACES`) shows when there is no photo; Hagy's by default. */
  readonly face?: CharacterId
}

type Ctx = CanvasRenderingContext2D

const COLORS = {
  ink: '#1d1d27',
  red: '#e5332a',
  steam: '#ffffff',
  steamEdge: 'rgba(29, 29, 39, 0.55)',
}

/** Line widths in the face's 100×100 box (a phone draws the box about 40 CSS px wide). */
const LINE = {
  /** The face's and ears' own edge, where it meets the shirt. */
  edge: 3,
  browsCalm: 4.5,
  browsAngry: 8,
  squint: 5.5,
  mouth: 4.5,
  nose: 2.8,
  steam: 1.6,
  glasses: 3,
}
/** The open eyes' radius in the box. */
const EYE_RADIUS = 5.5

/** One steam cycle, and each puff's offset in it (chagai2: 0.9 s, the second puff half a cycle on). */
const STEAM_PERIOD: Ms = 900
/** Where in its cycle calm steam stands (a share of the cycle): about the puffs' drawn spots, where chagai2's still ones stay. */
const STEAM_CALM_PHASE = 0.25

/** Something drawn on a face over its features (under the mood's layers). */
export type FaceExtra = 'glasses' | 'moustache' | 'beard'

/** A character's drawn face: its colours, its hair (an SVG path in the face's 100×100 box) and extras. */
export interface FaceArt {
  readonly skin: string
  /** The skin while red (`angry` and up): redder than the skin, so it reads at bobblehead size. */
  readonly skinRed: string
  /** The hair's colour, and the moustache's and beard's. */
  readonly hair: string
  /** Inside the drawn oval and its outline (the outline's top is at y 8). */
  readonly hairPath: string
  readonly extras: readonly FaceExtra[]
}

/**
 * Every character's drawn face. Hagy's is chagai2's (his hair cap). The linesman: young, sandy
 * spiky hair. The fourth official: bald on top with grey tufts over the ears, glasses and a grey
 * moustache. The VAR referee: darker skin, a black flat-top and a chin beard.
 */
export const FACES: Readonly<Record<CharacterId, FaceArt>> = {
  hagy: {
    skin: '#f0c38e',
    // Redder than chagai3's, so `angry` stands apart from `annoyed` at bobblehead size.
    skinRed: '#ec6450',
    hair: '#3b2a20',
    hairPath: 'M11 48 Q10 8 50 8 Q90 8 89 48 Q80 22 50 22 Q20 22 11 48Z',
    extras: [],
  },
  linesman: {
    skin: '#f6d2a4',
    skinRed: '#ef6a55',
    hair: '#d39a32',
    hairPath:
      'M11 48 Q9 22 22 17 L27 12 L33 16 L39 9 L45 14 L50 7 L55 14 L61 9 L67 16 L73 12 L78 17 Q91 22 89 48 Q82 27 70 25 L64 20 L57 25 L50 20 L43 25 L36 20 L30 25 Q18 28 11 48Z',
    extras: [],
  },
  fourth: {
    skin: '#e9b98a',
    skinRed: '#e8604a',
    hair: '#8f9099',
    hairPath: 'M11 52 Q9 30 23 22 Q17 36 21 50Z M89 52 Q91 30 77 22 Q83 36 79 50Z',
    extras: ['glasses', 'moustache'],
  },
  'var-ref': {
    skin: '#b07446',
    skinRed: '#c4503c',
    hair: '#17110d',
    hairPath: 'M12 47 Q9 11 50 10 Q91 11 88 47 Q83 21 50 20 Q17 21 12 47Z',
    extras: ['beard'],
  },
}

/** The extras' paths in the face's 100×100 box. */
const EXTRA_PATHS = {
  glasses: 'M24 53 A11 10 0 1 0 46 53 A11 10 0 1 0 24 53 M54 53 A11 10 0 1 0 76 53 A11 10 0 1 0 54 53 M46 51 Q50 48 54 51',
  moustache: 'M35 75 Q42 67 50 71 Q58 67 65 75 Q58 78 50 74 Q42 78 35 75Z',
  beard: 'M28 79 Q30 96 50 96 Q70 96 72 79 Q67 91 50 91 Q33 91 28 79Z',
} as const

/** chagai2's SVG paths, in the face's 100×100 box. Made on first draw (Path2D is DOM only). */
interface Shapes {
  /** Each face's hair, by character. */
  hair: Record<CharacterId, Path2D>
  glasses: Path2D
  moustache: Path2D
  beard: Path2D
  browsCalm: Path2D
  nose: Path2D
  mouthCalm: Path2D
  /** The smile turned down, under the angry brows. */
  mouthCross: Path2D
  browsAngry: Path2D
  squint: Path2D
}

let shapes: Shapes | null = null

function getShapes(): Shapes {
  shapes ??= {
    hair: {
      hagy: new Path2D(FACES.hagy.hairPath),
      linesman: new Path2D(FACES.linesman.hairPath),
      fourth: new Path2D(FACES.fourth.hairPath),
      'var-ref': new Path2D(FACES['var-ref'].hairPath),
    },
    glasses: new Path2D(EXTRA_PATHS.glasses),
    moustache: new Path2D(EXTRA_PATHS.moustache),
    beard: new Path2D(EXTRA_PATHS.beard),
    browsCalm: new Path2D('M27 41 L42 43 M58 43 L73 41'),
    nose: new Path2D('M50 57 Q45 67 51 69'),
    mouthCalm: new Path2D('M37 79 Q50 86 63 79'),
    mouthCross: new Path2D('M38 84 Q50 75 62 84'),
    browsAngry: new Path2D('M25 35 L44 45 M56 45 L75 35'),
    squint: new Path2D('M28 54 Q35 50 42 54 M58 54 Q65 50 72 54'),
  }
  return shapes
}

/**
 * The photo's oval in the face's box. Narrower than the drawn face's 40 × 43: his head in the photo
 * is about 0.7 as wide as it is tall (hair to chin), so a wider oval would show the street beside
 * it. `public/img/hagy.jpg` is cut to this shape (30:43, its face widened a little in the file),
 * so the brows and the squint land on his forehead and his sunglasses.
 */
export const PHOTO_OVAL = { cx: 50, cy: 53, rx: 30, ry: 43 } as const

/** Steam puffs out of each ear: three circles each (cx, cy, r), left ear then right. */
const PUFFS: readonly (readonly (readonly [number, number, number])[])[] = [
  [
    [4, 36, 6],
    [-1, 27, 7.5],
    [5, 17, 5.5],
  ],
  [
    [96, 36, 6],
    [101, 27, 7.5],
    [95, 17, 5.5],
  ],
]

/**
 * Adds his head's outline to the current path, for the bobblehead's dark edge and light halo: the
 * photo's oval, or the drawn face's oval (a touch taller, to take in the hair) and both ears.
 */
export function hagyHeadPath(ctx: Ctx, head: ScreenPoint, radius: number, photo: boolean): void {
  if (radius <= 0) return
  const k = (2 * radius) / 100
  const at = (bx: number, by: number, rx: number, ry: number) => {
    const x = head.x + (bx - 50) * k
    const y = head.y + (by - 50) * k
    ctx.moveTo(x + rx * k, y)
    ctx.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2)
  }
  if (photo) {
    at(PHOTO_OVAL.cx, PHOTO_OVAL.cy, PHOTO_OVAL.rx, PHOTO_OVAL.ry)
    return
  }
  at(50, 52, 40.5, 44)
  at(9, 55, 7, 10)
  at(91, 55, 7, 10)
}

/**
 * The played character's head (Hagy's unless `look.face` says otherwise), for `drawBobblehead`, reading `look` when it's called (so one drawer made once can
 * follow a look that changes every frame).
 */
export function hagyHead(look: () => HagyLook): DrawHead {
  return (ctx, head, radius) => drawHagyFace(ctx, head, radius, look())
}

/**
 * His face with its centre at `head` and `radius` (CSS px) to the edge of the 100×100 box: the
 * photo in its own oval (`PHOTO_OVAL`, with a red wash) or the drawing of `look.face` (`FACES`; its
 * calm brows, open eyes and smile give way to the layers that replace them, its extras over them),
 * then the effects, then steam over everything.
 */
export function drawHagyFace(ctx: Ctx, head: ScreenPoint, radius: number, look: HagyLook): void {
  if (radius <= 0) return
  const fx = look.effects
  const brows = fx.includes('browsAngry')
  const red = fx.includes('red')
  const squint = fx.includes('squint')
  const k = (2 * radius) / 100
  const s = getShapes()

  if (look.photo !== null) {
    const cx = head.x + (PHOTO_OVAL.cx - 50) * k
    const cy = head.y + (PHOTO_OVAL.cy - 50) * k
    const rx = PHOTO_OVAL.rx * k
    const ry = PHOTO_OVAL.ry * k
    drawPhotoOval(ctx, look.photo, cx, cy, rx, ry)
    if (red) {
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = 0.45
      ctx.fillStyle = COLORS.red
      ctx.fill()
      ctx.restore()
    }
  }

  ctx.save()
  ctx.translate(head.x - radius, head.y - radius)
  ctx.scale(k, k)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (look.photo === null) {
    const id = look.face ?? 'hagy'
    const art = FACES[id]
    ctx.fillStyle = red ? art.skinRed : art.skin
    ctx.strokeStyle = COLORS.ink
    ctx.lineWidth = LINE.edge
    ctx.beginPath()
    ctx.ellipse(9, 55, 7, 10, 0, 0, Math.PI * 2)
    ctx.moveTo(98, 55)
    ctx.ellipse(91, 55, 7, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(50, 53, 40, 43, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = art.hair
    ctx.fill(s.hair[id])
    if (art.extras.includes('beard')) ctx.fill(s.beard)

    ctx.fillStyle = COLORS.ink
    if (!brows) {
      ctx.lineWidth = LINE.browsCalm
      ctx.stroke(s.browsCalm)
    }
    if (!squint) {
      ctx.beginPath()
      ctx.arc(35, 53, EYE_RADIUS, 0, Math.PI * 2)
      ctx.moveTo(65 + EYE_RADIUS, 53)
      ctx.arc(65, 53, EYE_RADIUS, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.lineWidth = LINE.mouth
    ctx.stroke(brows ? s.mouthCross : s.mouthCalm)
    ctx.lineWidth = LINE.nose
    ctx.stroke(s.nose)
    if (art.extras.includes('moustache')) {
      ctx.fillStyle = art.hair
      ctx.fill(s.moustache)
      ctx.lineWidth = LINE.edge / 2
      ctx.stroke(s.moustache)
    }
    if (art.extras.includes('glasses')) {
      ctx.lineWidth = LINE.glasses
      ctx.stroke(s.glasses)
    }
  }

  ctx.strokeStyle = COLORS.ink
  if (brows) {
    ctx.lineWidth = LINE.browsAngry
    ctx.stroke(s.browsAngry)
  }
  if (squint) {
    ctx.lineWidth = LINE.squint
    ctx.stroke(s.squint)
  }
  if (fx.includes('steam')) {
    // Beside the photo's narrower oval, the puffs move in by as much as its sides do.
    const inset = look.photo === null ? 0 : 40 - PHOTO_OVAL.rx
    drawSteam(ctx, look.time, look.calm ?? false, inset)
  }

  ctx.restore()
}

/**
 * In the face's box: each puff rises from its ear, growing and fading, over `STEAM_PERIOD`
 * (chagai2's `steam-rise`: up 18 units, scale 0.6 → 1.15 from its bottom middle, opacity 0.95 → 0.2).
 * `calm`: both puffs stand still at `STEAM_CALM_PHASE` (chagai2 drops the animation under reduced motion too).
 * `inset`: how far (box units) each puff moves in towards the middle.
 */
function drawSteam(ctx: Ctx, time: Ms, calm: boolean, inset: number) {
  ctx.fillStyle = COLORS.steam
  ctx.strokeStyle = COLORS.steamEdge
  ctx.lineWidth = LINE.steam
  for (let i = 0; i < PUFFS.length; i++) {
    const circles = PUFFS[i]
    const raw = calm ? STEAM_CALM_PHASE : (((Math.max(0, time) / STEAM_PERIOD + i * 0.5) % 1) + 1) % 1
    const t = 1 - (1 - raw) * (1 - raw)
    let minX = Infinity
    let maxX = -Infinity
    let bottom = -Infinity
    for (const [x, y, r] of circles) {
      minX = Math.min(minX, x - r)
      maxX = Math.max(maxX, x + r)
      bottom = Math.max(bottom, y + r)
    }
    const ox = (minX + maxX) / 2
    const grow = 0.6 + 0.55 * t
    ctx.save()
    ctx.globalAlpha *= 0.85 * (0.95 - 0.75 * t)
    ctx.translate(ox + (i === 0 ? inset : -inset), bottom + 8 - 18 * t)
    ctx.scale(grow, grow)
    ctx.translate(-ox, -bottom)
    ctx.beginPath()
    for (const [x, y, r] of circles) {
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, Math.PI * 2)
    }
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}
