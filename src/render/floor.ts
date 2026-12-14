// The floor under everything: one tile painted once into an offscreen canvas at the screen's
// pixels per metre, then stamped across the view through the camera. Each place names its floor
// (game/places.ts): the street (asphalt, lane marks, kerbs, pavements), the wedding hall (a
// parquet dance floor between stone-tiled sides), the army base (a concrete parade ground lined
// with whitewashed stones, packed earth either side) or the beach (sand with a wooden boardwalk
// down the middle) or the hidden stadium (a mowed pitch with its touchlines, halfway line and centre
// circle, a running track, a low wall and rows of seats rising at either edge). The tile is
// repainted only when the floor, the
// scale or the pixel ratio changes (a new place, a rotation, a laptop window resized), never per
// frame; the iOS address bar changes only the height, which keeps the scale.
//
// `tileOrigins` and `stadiumStrips` are pure and tested; painting touches the DOM and is checked in
// the dev server.

import { createRng } from '../game/rng.ts'
import { FLOOR_TILE_HEIGHT, FLOOR_TILE_WIDTH } from '../game/tuning.ts'
import type { FloorId, Vec } from '../game/types.ts'
import { viewRect, worldToScreen, type Camera, type WorldRect } from './camera.ts'

/** A tile's size, in metres. */
export interface TileSize {
  readonly width: number
  readonly height: number
}

const TILE: TileSize = { width: FLOOR_TILE_WIDTH, height: FLOOR_TILE_HEIGHT }
/** Tiles sit at x = -8 + 16k, so the road's centre line (the tile's middle) runs through x = 0. */
const ANCHOR: Vec = { x: -FLOOR_TILE_WIDTH / 2, y: 0 }

// ---------- Pure helpers ----------

/**
 * The top-left corners (metres) of the tiles that cover `view`, for tiles laid at
 * `anchor + k · size`. Row by row, top to bottom, each row left to right. Every tile returned
 * overlaps the view; an empty view or a tile with no size gives none.
 */
export function tileOrigins(view: WorldRect, size: TileSize, anchor: Vec = { x: 0, y: 0 }): Vec[] {
  const out: Vec[] = []
  if (!(size.width > 0 && size.height > 0)) return out
  const col0 = Math.floor((view.minX - anchor.x) / size.width)
  const row0 = Math.floor((view.minY - anchor.y) / size.height)
  const cols = Math.ceil((view.maxX - anchor.x) / size.width) - col0
  const rows = Math.ceil((view.maxY - anchor.y) / size.height) - row0
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({ x: anchor.x + (col0 + c) * size.width, y: anchor.y + (row0 + r) * size.height })
    }
  }
  return out
}

/** A strip of the stadium's tile across: the stands, the wall in front of them, the track, the pitch. */
export type StadiumStripKind = 'stand' | 'wall' | 'track' | 'pitch'

export interface StadiumStrip {
  readonly kind: StadiumStripKind
  /** Its edges, in metres from the tile's left edge. */
  readonly left: number
  readonly right: number
}

/** The stadium's side strips, from the tile's edge in: the stand's rows, the wall, the track (metres). */
const STADIUM_STAND = 2.4
const STADIUM_WALL = 0.3
const STADIUM_TRACK = 0.8

/**
 * The stadium's tile across, left to right, for a tile `width` m wide: a stand, the wall, the
 * track, the pitch in the middle, then the same mirrored, every strip touching the next and the
 * whole covering 0 to `width`. Two tiles side by side put two stands back to back. A tile too
 * narrow for the sides shrinks them evenly and leaves the pitch out; no width gives none.
 */
export function stadiumStrips(width: number = FLOOR_TILE_WIDTH): StadiumStrip[] {
  if (!(width > 0)) return []
  const sides: readonly [StadiumStripKind, number][] = [
    ['stand', STADIUM_STAND],
    ['wall', STADIUM_WALL],
    ['track', STADIUM_TRACK],
  ]
  const side = STADIUM_STAND + STADIUM_WALL + STADIUM_TRACK
  const shrink = Math.min(1, width / (2 * side))
  const out: StadiumStrip[] = []
  let at = 0
  for (const [kind, w] of sides) {
    out.push({ kind, left: at, right: at + w * shrink })
    at += w * shrink
  }
  const pitchRight = width - at
  if (pitchRight > at) out.push({ kind: 'pitch', left: at, right: pitchRight })
  at = Math.max(at, pitchRight)
  for (let k = sides.length - 1; k >= 0; k--) {
    const right = k === 0 ? width : at + sides[k][1] * shrink
    out.push({ kind: sides[k][0], left: at, right })
    at = right
  }
  return out
}

// ---------- The floor ----------

export interface Floor {
  /** Draws `floor` (the street if not given) under the camera's view (the first layer of a scene). */
  draw(ctx: CanvasRenderingContext2D, camera: Camera, floor?: FloorId): void
}

/**
 * Most device pixels per metre the tile is painted at. A phone at 2x paints about 65; only a very
 * large window goes past this, and there the tile is stretched a little instead of eating memory.
 */
const MAX_TILE_PPM = 128

export function createFloor(): Floor {
  let tile: HTMLCanvasElement | null = null
  let tilePpm = 0
  let tileFloor: FloorId = 'street'

  return {
    draw(ctx, camera, floor = 'street') {
      // canvas.ts draws in CSS pixels through a transform of the device pixel ratio.
      const dpr = ctx.getTransform().a || 1
      const ppm = Math.min(MAX_TILE_PPM, camera.scale * dpr)
      if (tile === null || ppm !== tilePpm || floor !== tileFloor) {
        tile = paintTile(ppm, floor)
        tilePpm = ppm
        tileFloor = floor
      }
      // Each tile's edges are snapped to device pixels and shared with its neighbours, so the
      // stamps meet without hairline seams.
      const snap = (v: number) => Math.round(v * dpr) / dpr
      for (const o of tileOrigins(viewRect(camera), TILE, ANCHOR)) {
        const a = worldToScreen(camera, o)
        const b = worldToScreen(camera, { x: o.x + TILE.width, y: o.y + TILE.height })
        const x = snap(a.x)
        const y = snap(a.y)
        ctx.drawImage(tile, x, y, snap(b.x) - x, snap(b.y) - y)
      }
    },
  }
}

// ---------- Painting the tile ----------

// The tile's layout across, in metres from its left edge: pavement, kerb, road, kerb, pavement.
const PAVEMENT = 1.7
const KERB = 0.3
const ROAD_LEFT = PAVEMENT + KERB
const ROAD_RIGHT = FLOOR_TILE_WIDTH - ROAD_LEFT
const CENTRE = FLOOR_TILE_WIDTH / 2
/** Kerb stripes (red and white, "no parking"), in metres; 8 m holds 8, so the pattern repeats. */
const KERB_STRIPE = 1
/** Pavement slabs, in metres: two across a pavement, and 1 m long so 8 m holds a whole number. */
const SLAB_ACROSS = PAVEMENT / 2
const SLAB_ALONG = 1

// Muted colours, so the crowd and Hagy stay the brightest things on the screen.
const ASPHALT = '#3d3e46'
const ASPHALT_FLECKS = ['#34353c', '#474851', '#4e4f58']
const LINE = '#d8d5cb'
const PAVEMENT_FILL = '#8f897e'
const PAVEMENT_JOINT = '#7b766c'
const KERB_RED = '#a8423d'
const KERB_WHITE = '#cfcac0'
const GUTTER = 'rgba(0, 0, 0, 0.22)'
const GRATE = '#2a2a30'

/** Fixed, so the street looks the same every time. */
const FLECK_SEED = 0x5eed
/** Asphalt flecks per tile (about 5 per square metre of road). */
const FLECKS = 520

/** A floor's painter: draws one tile, in metres (FLOOR_TILE_WIDTH by FLOOR_TILE_HEIGHT). */
type Painter = (ctx: CanvasRenderingContext2D) => void

const PAINTERS: Readonly<Record<FloorId, Painter>> = {
  street: paintStreet,
  hall: paintHall,
  base: paintBase,
  beach: paintBeach,
  stadium: paintStadium,
}

function paintTile(ppm: number, floor: FloorId): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.round(FLOOR_TILE_WIDTH * ppm))
  el.height = Math.max(1, Math.round(FLOOR_TILE_HEIGHT * ppm))
  const ctx = el.getContext('2d')!
  // Draw in metres; the rounding above is spread evenly across the tile.
  ctx.scale(el.width / FLOOR_TILE_WIDTH, el.height / FLOOR_TILE_HEIGHT)
  PAINTERS[floor](ctx)
  return el
}

function paintStreet(ctx: CanvasRenderingContext2D): void {
  const H = FLOOR_TILE_HEIGHT

  // Road.
  ctx.fillStyle = ASPHALT
  ctx.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, H)
  const rng = createRng(FLECK_SEED)
  for (let i = 0; i < FLECKS; i++) {
    const s = rng.range(0.04, 0.11)
    ctx.fillStyle = rng.pick(ASPHALT_FLECKS)
    ctx.fillRect(rng.range(ROAD_LEFT, ROAD_RIGHT - s), rng.range(0, H - s), s, s)
  }

  // Lane marks: a dashed centre line and a shorter dashed line in the middle of each side.
  ctx.fillStyle = LINE
  const dashes = (x: number, width: number, dash: number, period: number) => {
    for (let y = (period - dash) / 2; y < H; y += period) ctx.fillRect(x - width / 2, y, width, dash)
  }
  dashes(CENTRE, 0.15, 2.5, 4)
  dashes((ROAD_LEFT + CENTRE) / 2, 0.12, 1.5, 4)
  dashes((CENTRE + ROAD_RIGHT) / 2, 0.12, 1.5, 4)

  // A drain grate by each kerb, at different heights.
  ctx.fillStyle = GRATE
  ctx.fillRect(ROAD_LEFT, 2.6, 0.35, 0.8)
  ctx.fillRect(ROAD_RIGHT - 0.35, 6.2, 0.35, 0.8)

  // Gutters: a soft shadow along the road side of each kerb.
  ctx.fillStyle = GUTTER
  ctx.fillRect(ROAD_LEFT, 0, 0.12, H)
  ctx.fillRect(ROAD_RIGHT - 0.12, 0, 0.12, H)

  // Pavements, with slab joints. Two tiles side by side make one wide pavement between roads.
  ctx.fillStyle = PAVEMENT_FILL
  ctx.fillRect(0, 0, PAVEMENT, H)
  ctx.fillRect(ROAD_RIGHT + KERB, 0, PAVEMENT, H)
  ctx.fillStyle = PAVEMENT_JOINT
  const joint = 0.035
  for (const left of [0, ROAD_RIGHT + KERB]) {
    for (let x = left; x < left + PAVEMENT; x += SLAB_ACROSS) ctx.fillRect(x, 0, joint, H)
    for (let y = 0; y < H; y += SLAB_ALONG) ctx.fillRect(left, y, PAVEMENT, joint)
  }

  // Kerbs, striped red and white.
  for (let i = 0; i * KERB_STRIPE < H; i++) {
    ctx.fillStyle = i % 2 === 0 ? KERB_RED : KERB_WHITE
    ctx.fillRect(PAVEMENT, i * KERB_STRIPE, KERB, KERB_STRIPE)
    ctx.fillRect(ROAD_RIGHT, i * KERB_STRIPE, KERB, KERB_STRIPE)
  }
}

// ---------- The wedding hall's floor ----------

// Across the tile, in metres from its left edge: stone tiles, a brass strip, the parquet dance
// floor, a brass strip, stone tiles. Two tiles side by side make one wide stone aisle between
// dance floors.
const HALL_STONE = 3
const HALL_STRIP = 0.12
const PARQUET_LEFT = HALL_STONE + HALL_STRIP
const PARQUET_RIGHT = FLOOR_TILE_WIDTH - PARQUET_LEFT
/** Stone tiles, 1 m square, so the tile holds whole ones every way. */
const STONE_SIZE = 1
/** Parquet planks: their width across and their length; the length divides the tile's height. */
const PLANK_WIDTH = 0.25
const PLANK_LENGTH = 2

// Mid-tones, as muted as the street's: a light floor would swallow the white tokens and chairs, a
// dark one the dark outlines.
const STONE_FILL = '#6b6670'
const STONE_ALT = '#635e68'
const STONE_JOINT = '#55505a'
const STONE_VEIN = 'rgba(255, 255, 255, 0.07)'
const BRASS = '#a2864c'
const PARQUET = ['#7d5e43', '#755840', '#836448'] as const
const PARQUET_JOINT = '#5c4431'
/** A soft sheen across the dance floor, as if under the hall's lights. */
const PARQUET_SHEEN = 'rgba(255, 236, 200, 0.06)'

/** Fixed, so the hall looks the same every time. */
const HALL_SEED = 0x4a11

function paintHall(ctx: CanvasRenderingContext2D): void {
  const H = FLOOR_TILE_HEIGHT
  const rng = createRng(HALL_SEED)

  // The stone sides: a checker of two greys, a joint round each, a faint vein across some.
  for (const left of [0, PARQUET_RIGHT + HALL_STRIP]) {
    for (let y = 0; y < H; y += STONE_SIZE) {
      for (let x = left; x < left + HALL_STONE - 1e-9; x += STONE_SIZE) {
        const odd = (Math.round(x / STONE_SIZE) + Math.round(y / STONE_SIZE)) % 2 === 1
        ctx.fillStyle = odd ? STONE_ALT : STONE_FILL
        ctx.fillRect(x, y, STONE_SIZE, STONE_SIZE)
        if (rng.next() < 0.5) {
          ctx.strokeStyle = STONE_VEIN
          ctx.lineWidth = 0.03
          ctx.beginPath()
          ctx.moveTo(x + rng.range(0.1, 0.4), y + rng.range(0.1, 0.9))
          ctx.quadraticCurveTo(x + 0.5, y + rng.range(0.2, 0.8), x + rng.range(0.6, 0.9), y + rng.range(0.1, 0.9))
          ctx.stroke()
        }
      }
    }
    ctx.fillStyle = STONE_JOINT
    for (let x = left; x <= left + HALL_STONE + 1e-9; x += STONE_SIZE) ctx.fillRect(x - 0.015, 0, 0.03, H)
    for (let y = 0; y < H; y += STONE_SIZE) ctx.fillRect(left, y - 0.015, HALL_STONE, 0.03)
  }

  // The parquet: planks along the hall, each column's joints offset from its neighbour's, the
  // offsets repeating within the tile's height so the stamps meet.
  const columns = Math.round((PARQUET_RIGHT - PARQUET_LEFT) / PLANK_WIDTH)
  const width = (PARQUET_RIGHT - PARQUET_LEFT) / columns
  for (let c = 0; c < columns; c++) {
    const x = PARQUET_LEFT + c * width
    const offset = ((c * 0.7) % PLANK_LENGTH) - PLANK_LENGTH
    for (let y = offset, k = 0; y < H; y += PLANK_LENGTH, k++) {
      ctx.fillStyle = PARQUET[(c + k) % PARQUET.length]
      ctx.fillRect(x, Math.max(0, y), width, Math.min(H, y + PLANK_LENGTH) - Math.max(0, y))
      ctx.fillStyle = PARQUET_JOINT
      if (y >= 0) ctx.fillRect(x, y - 0.01, width, 0.02)
    }
    ctx.fillStyle = PARQUET_JOINT
    ctx.fillRect(x - 0.01, 0, 0.02, H)
  }
  ctx.fillStyle = PARQUET_SHEEN
  ctx.fillRect(PARQUET_LEFT + 2, 0, (PARQUET_RIGHT - PARQUET_LEFT) / 2 - 2, H)

  // The brass strips between the stone and the dance floor.
  ctx.fillStyle = BRASS
  ctx.fillRect(HALL_STONE, 0, HALL_STRIP, H)
  ctx.fillRect(PARQUET_RIGHT, 0, HALL_STRIP, H)
}

// ---------- The army base's floor ----------

// Across the tile, in metres from its left edge: packed earth, a row of whitewashed stones, the
// concrete parade ground, stones, earth. Two tiles side by side make one wide strip of earth
// between parade grounds.
const BASE_EARTH = 3.5
const BASE_STONE_ROW = 0.4
const PARADE_LEFT = BASE_EARTH + BASE_STONE_ROW
const PARADE_RIGHT = FLOOR_TILE_WIDTH - PARADE_LEFT
/** Concrete slabs: four across the parade ground, 2 m along (the tile's height holds four). */
const SLAB_COLUMNS = 4
const PARADE_SLAB = 2
/** The whitewashed stones' spacing along the row, in metres (the tile's height holds ten). */
const STONE_EVERY = 0.8

// Muted earth and concrete, so the olive and khaki of the base's things still show on them.
const EARTH = '#857556'
const EARTH_FLECKS = ['#7a6b4e', '#917f5f', '#6f6247'] as const
const CONCRETE = ['#7f8078', '#7a7b73', '#84857d'] as const
const CONCRETE_JOINT = '#66675f'
const CONCRETE_STAIN = 'rgba(0, 0, 0, 0.06)'
const WHITEWASH = '#d9d5c9'
const WHITEWASH_SHADE = '#aaa699'

/** Fixed, so the base looks the same every time. */
const BASE_SEED = 0xba5e

function paintBase(ctx: CanvasRenderingContext2D): void {
  const H = FLOOR_TILE_HEIGHT
  const rng = createRng(BASE_SEED)

  // The earth on both sides, with gravel flecks.
  ctx.fillStyle = EARTH
  ctx.fillRect(0, 0, PARADE_LEFT, H)
  ctx.fillRect(PARADE_RIGHT, 0, PARADE_LEFT, H)
  for (const left of [0, PARADE_RIGHT + BASE_STONE_ROW]) {
    for (let i = 0; i < 180; i++) {
      const s = rng.range(0.04, 0.1)
      ctx.fillStyle = rng.pick(EARTH_FLECKS)
      ctx.fillRect(rng.range(left, left + BASE_EARTH - s), rng.range(0, H - s), s, s)
    }
  }

  // The parade ground: concrete slabs in slightly different greys, joints, a few faint stains.
  const width = (PARADE_RIGHT - PARADE_LEFT) / SLAB_COLUMNS
  for (let c = 0; c < SLAB_COLUMNS; c++) {
    for (let r = 0; r * PARADE_SLAB < H; r++) {
      ctx.fillStyle = CONCRETE[(c + 2 * r) % CONCRETE.length]
      ctx.fillRect(PARADE_LEFT + c * width, r * PARADE_SLAB, width, PARADE_SLAB)
      if (rng.next() < 0.4) {
        ctx.fillStyle = CONCRETE_STAIN
        ctx.beginPath()
        ctx.ellipse(
          PARADE_LEFT + c * width + rng.range(0.5, width - 0.5),
          r * PARADE_SLAB + rng.range(0.5, PARADE_SLAB - 0.5),
          rng.range(0.2, 0.45),
          rng.range(0.12, 0.3),
          0,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
    }
  }
  ctx.fillStyle = CONCRETE_JOINT
  for (let c = 0; c <= SLAB_COLUMNS; c++) ctx.fillRect(PARADE_LEFT + c * width - 0.02, 0, 0.04, H)
  for (let y = 0; y < H; y += PARADE_SLAB) ctx.fillRect(PARADE_LEFT, y - 0.02, PARADE_RIGHT - PARADE_LEFT, 0.04)

  // The whitewashed stones lining the parade ground, each with a shaded underside.
  for (const centre of [BASE_EARTH + BASE_STONE_ROW / 2, PARADE_RIGHT + BASE_STONE_ROW / 2]) {
    for (let y = STONE_EVERY / 2; y < H; y += STONE_EVERY) {
      ctx.fillStyle = WHITEWASH_SHADE
      ctx.beginPath()
      ctx.ellipse(centre, y + 0.04, 0.17, 0.14, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = WHITEWASH
      ctx.beginPath()
      ctx.ellipse(centre, y, 0.16, 0.13, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

// ---------- The beach's floor ----------

// Across the tile, in metres from its left edge: sand, a wooden boardwalk, sand. Two tiles side by
// side make one wide stretch of sand between boardwalks.
const BOARDWALK_LEFT = 6
const BOARDWALK_RIGHT = FLOOR_TILE_WIDTH - BOARDWALK_LEFT
/** The boardwalk's planks run across it, this deep along (the tile's height holds twenty). */
const PLANK_DEPTH = 0.4

// A mid-tone sand (a bright one would swallow the white tokens and the cooler's lid).
const SAND = '#b39d70'
const SAND_FLECKS = ['#a68f61', '#c0aa7e', '#9c8759'] as const
const SAND_RIPPLE = 'rgba(0, 0, 0, 0.07)'
const SHELL = '#e9e0cf'
const BOARD = ['#7a5a3c', '#735437', '#80603f'] as const
const BOARD_GAP = '#4f3a26'
const BOARD_NAIL = '#3a3530'

/** Fixed, so the beach looks the same every time. */
const BEACH_SEED = 0xbeac

function paintBeach(ctx: CanvasRenderingContext2D): void {
  const H = FLOOR_TILE_HEIGHT
  const rng = createRng(BEACH_SEED)

  // The sand on both sides, with grains, ripples the wind left and a few shells.
  ctx.fillStyle = SAND
  ctx.fillRect(0, 0, BOARDWALK_LEFT, H)
  ctx.fillRect(BOARDWALK_RIGHT, 0, BOARDWALK_LEFT, H)
  for (const left of [0, BOARDWALK_RIGHT]) {
    for (let i = 0; i < 260; i++) {
      const s = rng.range(0.03, 0.08)
      ctx.fillStyle = rng.pick(SAND_FLECKS)
      ctx.fillRect(rng.range(left, left + BOARDWALK_LEFT - s), rng.range(0, H - s), s, s)
    }
    ctx.strokeStyle = SAND_RIPPLE
    ctx.lineWidth = 0.05
    for (let i = 0; i < 14; i++) {
      const x = rng.range(left + 0.3, left + BOARDWALK_LEFT - 1.5)
      const y = rng.range(0.3, H - 0.3)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + 0.6, y - 0.18, x + 1.2, y)
      ctx.stroke()
    }
    ctx.fillStyle = SHELL
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.ellipse(rng.range(left + 0.3, left + BOARDWALK_LEFT - 0.3), rng.range(0.3, H - 0.3), 0.07, 0.05, rng.range(0, Math.PI), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // The boardwalk: planks across, a dark gap between each and a nail at either end.
  for (let k = 0; k * PLANK_DEPTH < H; k++) {
    const y = k * PLANK_DEPTH
    ctx.fillStyle = BOARD[k % BOARD.length]
    ctx.fillRect(BOARDWALK_LEFT, y, BOARDWALK_RIGHT - BOARDWALK_LEFT, PLANK_DEPTH)
    ctx.fillStyle = BOARD_GAP
    ctx.fillRect(BOARDWALK_LEFT, y - 0.02, BOARDWALK_RIGHT - BOARDWALK_LEFT, 0.04)
    ctx.fillStyle = BOARD_NAIL
    ctx.fillRect(BOARDWALK_LEFT + 0.2, y + PLANK_DEPTH / 2 - 0.03, 0.06, 0.06)
    ctx.fillRect(BOARDWALK_RIGHT - 0.26, y + PLANK_DEPTH / 2 - 0.03, 0.06, 0.06)
  }
  // Its edges, a darker beam each side.
  ctx.fillStyle = BOARD_GAP
  ctx.fillRect(BOARDWALK_LEFT, 0, 0.1, H)
  ctx.fillRect(BOARDWALK_RIGHT - 0.1, 0, 0.1, H)
}

// ---------- The stadium's floor ----------

// Across the tile: `stadiumStrips`. The stands' rows of seats run along the tile, the back row at
// its edge; the pitch is mowed in bands across, with its touchlines, and a halfway line and centre
// circle once a tile (every 8 m). Muted, like every floor: the crowd's orange and the white
// tokens stay the brightest things on it.
/** The stand's rows, each one step higher than the one in front (the tile's height holds 16 seats a row). */
const STAND_ROWS = 4
const SEAT_EVERY = 0.5
/** The mowed bands across the pitch, this deep along (the tile's height holds four). */
const MOW_BAND = 2
/** The touchline's distance in from the pitch's edge, the lines' width and the centre circle's radius. */
const TOUCHLINE_IN = 0.35
const PITCH_LINE_WIDTH = 0.12
const CENTRE_CIRCLE = 1.8

const GRASS = ['#4b7340', '#537b47'] as const
const GRASS_FLECKS = ['#456b3b', '#5a834d'] as const
const PITCH_LINE = 'rgba(226, 230, 214, 0.8)'
const TRACK = '#7d4b3c'
const TRACK_LINE = 'rgba(226, 214, 200, 0.35)'
const STADIUM_WALL_FILL = '#3c3f48'
const STADIUM_WALL_TOP = '#5b5f6b'
const TREAD = '#6c6c70'
const TREAD_LIP = '#7d7d82'
const RISER = 'rgba(0, 0, 0, 0.28)'
const SEATS = ['#4d6384', '#56698a'] as const
const SEAT_ODD = '#6e5a5a'
const SEAT_BACK = 'rgba(0, 0, 0, 0.3)'

/** Fixed, so the stadium looks the same every time. */
const STADIUM_SEED = 0x57ad

function paintStadium(ctx: CanvasRenderingContext2D): void {
  const H = FLOOR_TILE_HEIGHT
  const rng = createRng(STADIUM_SEED)
  for (const strip of stadiumStrips(FLOOR_TILE_WIDTH)) {
    const w = strip.right - strip.left
    if (strip.kind === 'pitch') {
      for (let k = 0; k * MOW_BAND < H; k++) {
        ctx.fillStyle = GRASS[k % GRASS.length]
        ctx.fillRect(strip.left, k * MOW_BAND, w, MOW_BAND)
      }
      for (let i = 0; i < 240; i++) {
        const s = rng.range(0.03, 0.07)
        ctx.fillStyle = rng.pick(GRASS_FLECKS)
        ctx.fillRect(rng.range(strip.left, strip.right - s), rng.range(0, H - s), s, s)
      }
      // The touchlines, the halfway line across, the centre circle and its spot.
      const left = strip.left + TOUCHLINE_IN
      const right = strip.right - TOUCHLINE_IN
      const mid = (strip.left + strip.right) / 2
      ctx.fillStyle = PITCH_LINE
      ctx.fillRect(left - PITCH_LINE_WIDTH / 2, 0, PITCH_LINE_WIDTH, H)
      ctx.fillRect(right - PITCH_LINE_WIDTH / 2, 0, PITCH_LINE_WIDTH, H)
      ctx.fillRect(left, H / 2 - PITCH_LINE_WIDTH / 2, right - left, PITCH_LINE_WIDTH)
      ctx.strokeStyle = PITCH_LINE
      ctx.lineWidth = PITCH_LINE_WIDTH
      ctx.beginPath()
      ctx.arc(mid, H / 2, CENTRE_CIRCLE, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(mid, H / 2, 0.14, 0, Math.PI * 2)
      ctx.fill()
    } else if (strip.kind === 'track') {
      ctx.fillStyle = TRACK
      ctx.fillRect(strip.left, 0, w, H)
      ctx.fillStyle = TRACK_LINE
      ctx.fillRect(strip.left + w / 2 - 0.025, 0, 0.05, H)
    } else if (strip.kind === 'wall') {
      ctx.fillStyle = STADIUM_WALL_FILL
      ctx.fillRect(strip.left, 0, w, H)
      ctx.fillStyle = STADIUM_WALL_TOP
      ctx.fillRect(strip.left + w * 0.3, 0, w * 0.4, H)
    } else {
      // The rows, the back one at the tile's edge: a concrete tread, its lip and the riser's
      // shadow on its pitch side, and the seats along it (their backs away from the pitch).
      const toPitch = strip.left === 0 ? 1 : -1
      const edge = toPitch > 0 ? strip.left : strip.right
      const row = w / STAND_ROWS
      for (let r = 0; r < STAND_ROWS; r++) {
        const back = edge + toPitch * r * row
        // A rect from `d0` to `d1` metres in from the row's back edge, toward the pitch.
        const fill = (colour: string, d0: number, d1: number, y: number, h: number) => {
          ctx.fillStyle = colour
          ctx.fillRect(toPitch > 0 ? back + d0 : back - d1, y, d1 - d0, h)
        }
        fill(TREAD, 0, row, 0, H)
        fill(TREAD_LIP, row - 0.18, row - 0.08, 0, H)
        fill(RISER, row - 0.08, row, 0, H)
        for (let y = SEAT_EVERY / 2; y < H; y += SEAT_EVERY) {
          fill(rng.next() < 0.08 ? SEAT_ODD : SEATS[r % SEATS.length], row * 0.12, row * 0.62, y - 0.18, 0.36)
          fill(SEAT_BACK, row * 0.12, row * 0.12 + 0.08, y - 0.18, 0.36)
        }
      }
    }
  }
}
