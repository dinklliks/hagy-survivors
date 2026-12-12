// A pure top-down follow camera. The world is in metres (+y down the screen); the screen is in
// CSS pixels from the top-left of the viewport. The game is drawn into a play column: the whole
// screen on a phone, a centred 9:16 column on a window wider than tall. The column always shows
// VIEW_WIDTH metres across and keeps the followed point (Hagy) at its centre.
//
// The column covers the notch and the home indicator too (the street runs under them); `safe` is
// the part of it clear of the safe-area insets, for the HUD and the touch strips.

import { COLUMN_ASPECT, VIEW_WIDTH } from '../game/tuning.ts'
import type { Vec } from '../game/types.ts'

/** A point on the screen, in CSS pixels. */
export interface ScreenPoint {
  readonly x: number
  readonly y: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

/** A rectangle on the screen, in CSS pixels. */
export interface ScreenRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** A rectangle in the world, in metres. */
export interface WorldRect {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/** The `env(safe-area-inset-*)` values, in CSS pixels. */
export interface Insets {
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

export interface Camera {
  /** CSS pixels per metre. */
  readonly scale: number
  /** Where the game is drawn. */
  readonly column: ScreenRect
  /** The column minus the safe-area insets. */
  readonly safe: ScreenRect
  /** The world point drawn at the column's centre. */
  readonly centre: Vec
}

/** Keeps the inverse finite when the viewport is momentarily empty (a hidden tab, mid-rotation). */
const MIN_SCALE = 1e-3

/** The camera for a viewport, looking at the world origin until it `follow`s something. */
export function fitCamera(viewport: Size, insets: Insets): Camera {
  const vw = Math.max(0, viewport.width)
  const vh = Math.max(0, viewport.height)
  const width = vw > vh ? Math.min(vw, vh * COLUMN_ASPECT) : vw
  const column: ScreenRect = { x: (vw - width) / 2, y: 0, width, height: vh }

  // The insets are measured from the screen's edges; only what reaches into the column counts.
  const left = Math.max(column.x, insets.left)
  const right = Math.min(column.x + width, vw - insets.right)
  const top = Math.max(0, insets.top)
  const bottom = Math.min(vh, vh - insets.bottom)
  const safe: ScreenRect = {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  }

  return {
    scale: Math.max(MIN_SCALE, width / VIEW_WIDTH),
    column,
    safe,
    centre: { x: 0, y: 0 },
  }
}

/** The same camera centred on `pos` (Hagy). */
export function follow(camera: Camera, pos: Vec): Camera {
  return { ...camera, centre: { x: pos.x, y: pos.y } }
}

/** Where a world point is drawn. */
export function worldToScreen(camera: Camera, p: Vec): ScreenPoint {
  const c = camera.column
  return {
    x: c.x + c.width / 2 + (p.x - camera.centre.x) * camera.scale,
    y: c.y + c.height / 2 + (p.y - camera.centre.y) * camera.scale,
  }
}

/** The world point under a screen point (the inverse of `worldToScreen`). */
export function screenToWorld(camera: Camera, s: ScreenPoint): Vec {
  const c = camera.column
  return {
    x: camera.centre.x + (s.x - c.x - c.width / 2) / camera.scale,
    y: camera.centre.y + (s.y - c.y - c.height / 2) / camera.scale,
  }
}

/** The part of the world the column shows, in metres. */
export function viewRect(camera: Camera): WorldRect {
  const halfW = camera.column.width / 2 / camera.scale
  const halfH = camera.column.height / 2 / camera.scale
  return {
    minX: camera.centre.x - halfW,
    minY: camera.centre.y - halfH,
    maxX: camera.centre.x + halfW,
    maxY: camera.centre.y + halfH,
  }
}
