// The "turn the phone upright" overlay. The game is played upright: a touch device held sideways
// gets an overlay over everything until it's turned back. A laptop window is always wider than
// tall, so there the game plays in its upright column and the overlay never shows. A tablet held
// sideways is a touch device, so it gets the overlay too, as the master plan decides.
// `needsUpright` is the pure rule; main calls `update` on every resize.

import { isTouchDevice } from '../device.ts'

/** A touch device held wider than tall. A square counts as upright. */
export function needsUpright(width: number, height: number, touch: boolean): boolean {
  return touch && width > height
}

export interface RotateOverlay {
  readonly el: HTMLDivElement
  /** Shows or hides the overlay for this viewport size; returns whether it's showing. */
  update(width: number, height: number): boolean
}

// A phone that starts lying sideways and turns upright (style.css animates `.phone`), with a
// clockwise arrow showing the turn.
const PHONE_ICON = `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <g class="phone">
    <rect x="20" y="8" width="24" height="44" rx="4" />
    <line x1="28" y1="46" x2="36" y2="46" />
  </g>
  <path class="arrow" d="M56 34 A24 24 0 0 1 42 58 M42 58 l8 0 M42 58 l2 -8" />
</svg>`

export function createRotateOverlay(touch: () => boolean = () => isTouchDevice()): RotateOverlay {
  const el = document.createElement('div')
  el.className = 'rotate-overlay'
  el.setAttribute('role', 'alert')
  el.innerHTML = `${PHONE_ICON}<p>סובבו את הטלפון לאורך</p>`
  el.hidden = true
  return {
    el,
    update(width, height) {
      const show = needsUpright(width, height, touch())
      el.hidden = !show
      return show
    },
  }
}
