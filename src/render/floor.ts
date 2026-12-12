// The floor under everything: one tile painted once into an offscreen canvas at the screen's
// pixels per metre, then stamped across the view through the camera. Each place names its floor
// (game/places.ts): the street (asphalt, lane marks, kerbs, pavements) or the wedding hall (a
// parquet dance floor between stone-tiled sides). The tile is repainted only when the floor, the
// scale or the pixel ratio changes (a new place, a rotation, a laptop window resized), never per
// frame; the iOS address bar changes only the height, which keeps the scale.
//
// `tileOrigins` is pure and tested; painting touches the DOM and is checked in the dev server.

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

const PAINTERS: Readonly<Record<FloorId, Painter>> = { street: paintStreet, hall: paintHall }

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
