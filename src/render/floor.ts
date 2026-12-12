// The street under everything: one tile (asphalt, lane marks, kerbs, pavements) painted once into
// an offscreen canvas at the screen's pixels per metre, then stamped across the view through the
// camera. The tile is repainted only when the scale or the pixel ratio changes (a rotation, a
// laptop window resized), never per frame; the iOS address bar changes only the height, which
// keeps the scale.
//
// `tileOrigins` is pure and tested; painting touches the DOM and is checked in the dev server.

import { createRng } from '../game/rng.ts'
import { FLOOR_TILE_HEIGHT, FLOOR_TILE_WIDTH } from '../game/tuning.ts'
import type { Vec } from '../game/types.ts'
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
  /** Draws the street under the camera's view (a `Scene`, or the first layer of one). */
  draw(ctx: CanvasRenderingContext2D, camera: Camera): void
}

/**
 * Most device pixels per metre the tile is painted at. A phone at 2x paints about 65; only a very
 * large window goes past this, and there the tile is stretched a little instead of eating memory.
 */
const MAX_TILE_PPM = 128

export function createFloor(): Floor {
  let tile: HTMLCanvasElement | null = null
  let tilePpm = 0

  return {
    draw(ctx, camera) {
      // canvas.ts draws in CSS pixels through a transform of the device pixel ratio.
      const dpr = ctx.getTransform().a || 1
      const ppm = Math.min(MAX_TILE_PPM, camera.scale * dpr)
      if (tile === null || ppm !== tilePpm) {
        tile = paintTile(ppm)
        tilePpm = ppm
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

function paintTile(ppm: number): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.round(FLOOR_TILE_WIDTH * ppm))
  el.height = Math.max(1, Math.round(FLOOR_TILE_HEIGHT * ppm))
  const ctx = el.getContext('2d')!
  // Draw in metres; the rounding above is spread evenly across the tile.
  ctx.scale(el.width / FLOOR_TILE_WIDTH, el.height / FLOOR_TILE_HEIGHT)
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

  return el
}
