// The one game canvas: it fills the viewport, its backing store is its CSS size times
// devicePixelRatio (capped at MAX_DPR, so it's crisp on a phone without costing fill rate), and it's
// refitted whenever its size, the safe-area insets or the pixel ratio change. A frame clears the
// screen to the surround colour, clips to the play column and draws the scene in CSS pixels
// through the follow camera.
//
// `backingSize` is pure and tested; the rest touches the DOM and is checked in the dev server.

import { MAX_DPR } from '../game/tuning.ts'
import type { Vec } from '../game/types.ts'
import { NO_INSETS, fitCamera, follow, type Camera, type Insets, type Size } from './camera.ts'

/** Draws one frame, in CSS pixels, clipped to the play column. */
export type Scene = (ctx: CanvasRenderingContext2D, camera: Camera) => void

/** Outside the play column (the sides of a laptop window). */
const SURROUND = '#15151c'

// ---------- Pure helpers ----------

export interface Backing {
  /** Canvas pixel size (the `width`/`height` attributes). */
  readonly width: number
  readonly height: number
  /** The ratio actually used, after the cap. */
  readonly dpr: number
}

/** The canvas pixel size for a CSS size at a device pixel ratio (capped at MAX_DPR, at least 1 px). */
export function backingSize(css: Size, devicePixelRatio: number): Backing {
  const dpr = Math.min(MAX_DPR, devicePixelRatio > 0 ? devicePixelRatio : 1)
  return {
    width: Math.max(1, Math.round(css.width * dpr)),
    height: Math.max(1, Math.round(css.height * dpr)),
    dpr,
  }
}

// ---------- The canvas ----------

export interface GameCanvas {
  readonly el: HTMLCanvasElement
  /** The camera for the current size, centred on the last followed point. */
  camera(): Camera
  /** Keeps `pos` (Hagy) at the column's centre from the next frame on. */
  follow(pos: Vec): void
  /** Called after every resize (the canvas is blank then; redraw). Returns an unsubscribe. */
  onResize(listener: () => void): () => void
  draw(scene: Scene): void
}

export function createCanvas(): GameCanvas {
  const el = document.createElement('canvas')
  el.className = 'game-canvas'
  const ctx = el.getContext('2d')!
  const probe = createInsetProbe()
  const listeners = new Set<() => void>()

  let cssSize: Size = { width: 0, height: 0 }
  let dpr = 1
  let fitted = fitCamera(cssSize, NO_INSETS)
  let cam = fitted

  const resize = () => {
    // Fractional CSS size, so the backing store matches the screen's pixels exactly.
    const box = el.getBoundingClientRect()
    cssSize = { width: box.width, height: box.height }
    const backing = backingSize(cssSize, window.devicePixelRatio)
    dpr = backing.dpr
    if (el.width !== backing.width) el.width = backing.width
    if (el.height !== backing.height) el.height = backing.height
    fitted = fitCamera(cssSize, probe.read())
    cam = follow(fitted, cam.centre)
    for (const listener of listeners) listener()
  }

  // The canvas's own size (window size, rotation, iOS Safari's address bar showing and hiding),
  // plus rotation for the insets, and the device pixel ratio (browser zoom, another monitor).
  new ResizeObserver(resize).observe(el)
  window.addEventListener('orientationchange', resize)
  window.visualViewport?.addEventListener('resize', resize)
  const watchDpr = () => {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        resize()
        watchDpr()
      },
      { once: true },
    )
  }
  watchDpr()
  blockPinchZoom()

  return {
    el,
    camera: () => cam,
    follow(pos) {
      cam = follow(fitted, pos)
    },
    onResize(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    draw(scene) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = SURROUND
      ctx.fillRect(0, 0, cssSize.width, cssSize.height)
      const c = cam.column
      ctx.save()
      ctx.beginPath()
      ctx.rect(c.x, c.y, c.width, c.height)
      ctx.clip()
      scene(ctx, cam)
      ctx.restore()
    },
  }
}

/** Reads `env(safe-area-inset-*)` through a hidden element's padding. */
function createInsetProbe(): { read(): Insets } {
  const probe = document.createElement('div')
  probe.className = 'inset-probe'
  probe.setAttribute('aria-hidden', 'true')
  document.body.append(probe)
  return {
    read() {
      const s = getComputedStyle(probe)
      return {
        top: parseFloat(s.paddingTop) || 0,
        right: parseFloat(s.paddingRight) || 0,
        bottom: parseFloat(s.paddingBottom) || 0,
        left: parseFloat(s.paddingLeft) || 0,
      }
    },
  }
}

/**
 * iOS Safari ignores `user-scalable=no`, so pinch zoom is stopped through its gesture events.
 * Double-tap zoom is stopped by `touch-action: none` in style.css.
 */
function blockPinchZoom() {
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false })
  }
}
