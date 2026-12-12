// The touch stick on screen. A full-screen pad takes every pointer and feeds `input/pointers.ts`,
// which decides whether a finger is the stick; this file only draws what it reports: a ring centred
// where the thumb landed and a knob under the thumb, kept on the ring. Nothing shows while no
// stick is live, so the street stays clear. Actions go to `loop.input`.
//
// Where a stick may start comes from `layout` (main passes the camera: its `safe` rect is the play
// column clear of the notch and the home indicator), read at each landing so a resize or rotation
// is always current. Screen points are the pointer's `clientX/Y`, the camera's CSS pixels.

import { STICK_MAX_RADIUS } from '../game/tuning.ts'
import type { InputAction } from '../game/types.ts'
import { createPointers } from '../input/pointers.ts'
import type { PadLayout, PadView } from '../input/pointers.ts'

export interface TouchControls {
  /** Full-screen; add it above the canvas and below the HUD. */
  readonly el: HTMLDivElement
  /**
   * Forget the stick (call it on pause, stop and the level-up cards). Fingers still down are
   * locked until they lift.
   */
  clear(): void
  /** What the controls show now (the stick's direction is in `vector`). */
  view(): PadView
  /** Remove the listeners. */
  unbind(): void
}

export function createTouchControls(send: (action: InputAction) => void, layout: () => PadLayout): TouchControls {
  const el = document.createElement('div')
  el.className = 'touch-pad'
  el.style.setProperty('--stick-radius', `${STICK_MAX_RADIUS}px`)
  el.innerHTML = `<div class="stick" aria-hidden="true"><div class="stick-knob"></div></div>`
  const stick = el.querySelector<HTMLDivElement>('.stick')!
  const knob = el.querySelector<HTMLDivElement>('.stick-knob')!

  const pointers = createPointers()

  /** Hidden until a thumb lands, then under the thumb. */
  const render = () => {
    const view = pointers.view()
    if (view.stick === null) {
      stick.classList.remove('active')
      knob.style.translate = ''
    } else {
      const { centre, knob: k } = view.stick
      stick.classList.add('active')
      stick.style.left = `${centre.x}px`
      stick.style.top = `${centre.y}px`
      knob.style.translate = `${k.x - centre.x}px ${k.y - centre.y}px`
    }
  }

  const emit = (actions: InputAction[]) => {
    for (const action of actions) send(action)
    render()
  }

  const offs: (() => void)[] = []
  const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
    el.addEventListener(type, fn)
    offs.push(() => el.removeEventListener(type, fn))
  }
  const lift = (e: PointerEvent) => emit(pointers.up(e.pointerId))

  on('pointerdown', (e) => {
    // Mouse: main button only. Touch and pen report 0 too.
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    if (pointers.tracking(e.pointerId)) return
    try {
      // A finger dragged off the pad still lifts here.
      el.setPointerCapture(e.pointerId)
    } catch {
      // The pointer is already gone; its up or cancel still arrives.
    }
    emit(pointers.down(e.pointerId, { x: e.clientX, y: e.clientY }, layout()))
  })
  on('pointermove', (e) => {
    if (!pointers.tracking(e.pointerId)) return
    emit(pointers.move(e.pointerId, { x: e.clientX, y: e.clientY }))
  })
  on('pointerup', lift)
  on('pointercancel', lift)
  on('lostpointercapture', lift)
  on('contextmenu', (e) => e.preventDefault())

  return {
    el,
    clear() {
      pointers.clear()
      render()
    },
    view: () => pointers.view(),
    unbind() {
      for (const off of offs.splice(0)) off()
    },
  }
}
