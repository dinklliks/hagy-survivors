// Touch input for phones: one floating stick. The first finger down becomes the stick, centred
// where it lands, unless it lands in one of the edge strips (`stickAllowed`): the bottom gesture
// strip, the top status area (the HUD) and a thin strip along each side. Pure (screen points in,
// actions out, no DOM), so tests run in plain Node; `ui/controls.ts` draws the stick and feeds
// this from pointer events.
//
// A finger keeps what it is until it lifts: the stick thumb stays the stick wherever it slides,
// and a finger that landed in a strip, or came second, or was down at a pause, does nothing.

import {
  STICK_DEAD_ZONE,
  STICK_EDGE_BOTTOM,
  STICK_EDGE_SIDE,
  STICK_EDGE_TOP,
  STICK_MAX_RADIUS,
} from '../game/tuning.ts'
import type { InputAction, Vec } from '../game/types.ts'
import { ZERO, add, clampLength, length, scale, sub } from '../game/vec.ts'
import type { ScreenRect } from '../render/camera.ts'

/** A point on the screen, in CSS px (y grows downwards). */
export type Point = Vec

/**
 * Where the stick may start right now (it changes on resize). The camera fits it as is: `safe`
 * is the play column minus the safe-area insets.
 */
export interface PadLayout {
  readonly safe: ScreenRect
}

/** The edge strips, in CSS px inward from the safe area. */
export interface EdgeStrips {
  readonly top: number
  readonly bottom: number
  readonly side: number
}

const DEFAULT_STRIPS: EdgeStrips = { top: STICK_EDGE_TOP, bottom: STICK_EDGE_BOTTOM, side: STICK_EDGE_SIDE }

/**
 * Whether a finger landing at `p` may become the stick: inside the safe area and clear of the
 * strips along its edges. Outside the play column (the sides of a laptop window) is never allowed.
 */
export function stickAllowed(p: Point, layout: PadLayout, strips: EdgeStrips = DEFAULT_STRIPS): boolean {
  const s = layout.safe
  return (
    p.x >= s.x + strips.side &&
    p.x <= s.x + s.width - strips.side &&
    p.y >= s.y + strips.top &&
    p.y <= s.y + s.height - strips.bottom
  )
}

export interface StickOptions {
  deadZone: number
  maxRadius: number
}

const DEFAULT_STICK: StickOptions = { deadZone: STICK_DEAD_ZONE, maxRadius: STICK_MAX_RADIUS }

/**
 * The walk direction for a thumb `offset` from where it landed: zero inside the dead zone, then
 * growing to length 1 at the max radius (and staying 1 beyond it). Screen right is +x and screen
 * down is +y, as with the keys.
 */
export function stickVector(offset: Vec, options: StickOptions = DEFAULT_STICK): Vec {
  const len = length(offset)
  if (len <= options.deadZone) return ZERO
  const strength = Math.min(1, (len - options.deadZone) / (options.maxRadius - options.deadZone))
  return scale(offset, strength / len)
}

/** What `ui/controls.ts` draws. */
export interface PadView {
  /** The live stick: its centre (where the thumb landed) and the knob, kept within the ring. `null`: no stick. */
  readonly stick: { readonly centre: Point; readonly knob: Point } | null
  /** The direction the stick sends now (zero with no stick). */
  readonly vector: Vec
}

export interface Pointers {
  /**
   * A finger goes down at `p`. It becomes the stick if there's no stick yet and `stickAllowed`
   * says so; otherwise it does nothing until it lifts. Sends nothing: the stick sends only once
   * the thumb leaves the dead zone.
   */
  down(id: number, p: Point, layout: PadLayout): InputAction[]
  /** It moves. Only the stick reacts: a `move` when the direction changes. */
  move(id: number, p: Point): InputAction[]
  /** It lifts, or the browser took it away (`pointercancel`): the stick stops (`move` zero if it was moving). */
  up(id: number): InputAction[]
  /**
   * Forget the stick (pause, level-up cards; the loop's `releaseAll` already stopped Hagy). Sends
   * nothing. Fingers still down are locked until they lift: they send nothing, and a new finger
   * becomes the stick at once.
   */
  clear(): void
  /** Whether this finger is being followed (a down was seen and no up yet). */
  tracking(id: number): boolean
  view(): PadView
}

interface Finger {
  /** `false`: it landed in a strip, came second, or was locked by `clear`. */
  stick: boolean
  /** Where it landed, and where it is now. */
  centre: Point
  at: Point
}

export function createPointers(options: StickOptions = DEFAULT_STICK, strips: EdgeStrips = DEFAULT_STRIPS): Pointers {
  const fingers = new Map<number, Finger>()

  function stickFinger(): Finger | undefined {
    for (const f of fingers.values()) if (f.stick) return f
    return undefined
  }

  function currentVector(): Vec {
    const stick = stickFinger()
    return stick === undefined ? ZERO : stickVector(sub(stick.at, stick.centre), options)
  }

  /** A `move` if the stick's direction is no longer `before`. */
  function moved(before: Vec): InputAction[] {
    const after = currentVector()
    return after.x === before.x && after.y === before.y ? [] : [{ type: 'move', vector: after }]
  }

  return {
    down(id, p, layout) {
      if (fingers.has(id)) return []
      const stick = stickFinger() === undefined && stickAllowed(p, layout, strips)
      fingers.set(id, { stick, centre: p, at: p })
      return []
    },

    move(id, p) {
      const f = fingers.get(id)
      if (f === undefined || !f.stick) return []
      const before = currentVector()
      f.at = p
      return moved(before)
    },

    up(id) {
      const f = fingers.get(id)
      if (f === undefined) return []
      const before = currentVector()
      fingers.delete(id)
      return f.stick ? moved(before) : []
    },

    clear() {
      for (const f of fingers.values()) f.stick = false
    },

    tracking: (id) => fingers.has(id),

    view() {
      const stick = stickFinger()
      return {
        stick:
          stick === undefined
            ? null
            : {
                centre: stick.centre,
                knob: add(stick.centre, clampLength(sub(stick.at, stick.centre), options.maxRadius)),
              },
        vector: currentVector(),
      }
    },
  }
}
