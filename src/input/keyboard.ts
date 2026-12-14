// Keyboard input for laptops: WASD or arrows to walk (the only sim input), Esc to pause, and
// 1 / 2 / 3 / 4 (top row or numpad) to pick a level-up card. Esc and the digits aren't sim input:
// `bindKeyboard` hands them to main through `onPause` and `onDigit`.
// Keys are read by `code` (the physical key), so a Hebrew layout works the same.
// `createKeyboard` turns move-key events into actions (no DOM); `bindKeyboard` feeds it from the window.

import type { InputAction, Vec } from '../game/types.ts'
import { normalize, vec } from '../game/vec.ts'

/** Where each move key points: +x is screen right, +y is screen down (the world is top-down). */
const MOVE_KEYS: Readonly<Record<string, Vec>> = {
  KeyW: vec(0, -1),
  ArrowUp: vec(0, -1),
  KeyS: vec(0, 1),
  ArrowDown: vec(0, 1),
  KeyA: vec(-1, 0),
  ArrowLeft: vec(-1, 0),
  KeyD: vec(1, 0),
  ArrowRight: vec(1, 0),
}

const PAUSE_KEY = 'Escape'

/** A card key's number (1 is the first card; 4 only picks with the shop's 4th card). */
export type CardDigit = 1 | 2 | 3 | 4

/** The card keys: the top row's and the numpad's 1, 2, 3 and 4 (the shop's 4th card). */
const DIGIT_KEYS: Readonly<Record<string, CardDigit>> = {
  Digit1: 1,
  Digit2: 2,
  Digit3: 3,
  Digit4: 4,
  Numpad1: 1,
  Numpad2: 2,
  Numpad3: 3,
  Numpad4: 4,
}

/** The parts of a keyboard event this module reads. */
export interface KeyEventLike {
  code: string
  repeat: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  /** Where the key went (a text box is left alone); missing reads as the page. */
  target?: EventTarget | null
  preventDefault(): void
}

/** Whether a key went to a box being typed in (the settings' save code), where only Esc is the game's. */
function inTextField(e: KeyEventLike): boolean {
  const tag = (e.target as { tagName?: unknown } | null | undefined)?.tagName
  return tag === 'TEXTAREA' || tag === 'INPUT'
}

function isMoveKey(code: string): boolean {
  return Object.hasOwn(MOVE_KEYS, code)
}

/** A key main handles itself (not sim input): Esc pauses, a digit picks a card. */
export type KeyCommand = { kind: 'pause' } | { kind: 'digit'; digit: CardDigit }

/** The command for a key, or `null` for a move key or a key that isn't the game's. */
export function keyCommand(code: string): KeyCommand | null {
  if (code === PAUSE_KEY) return { kind: 'pause' }
  if (Object.hasOwn(DIGIT_KEYS, code)) return { kind: 'digit', digit: DIGIT_KEYS[code] }
  return null
}

/** Whether the game owns this key (and the browser must not scroll or click with it). */
export function isGameKey(code: string): boolean {
  return isMoveKey(code) || keyCommand(code) !== null
}

function modified(e: KeyEventLike): boolean {
  return e.ctrlKey || e.metaKey || e.altKey
}

/**
 * The walk direction for a set of held keys: length 1, or zero when nothing (or only
 * opposite keys) is held. A diagonal is as fast as a straight line. W and ArrowUp together
 * are just up.
 */
export function moveVector(held: ReadonlySet<string>): Vec {
  let x = 0
  let y = 0
  for (const code of held) {
    if (!isMoveKey(code)) continue
    x += MOVE_KEYS[code].x
    y += MOVE_KEYS[code].y
  }
  return normalize(vec(Math.sign(x), Math.sign(y)))
}

export interface Keyboard {
  /**
   * The actions for a move key going down or up: a `move` when the direction changes, otherwise
   * none. Other keys send nothing. A held key counts once: auto-repeats are ignored. Presses with
   * Ctrl, Cmd or Alt are left to the browser; releasing a held key always counts, so a walk
   * never sticks.
   */
  key(kind: 'down' | 'up', e: KeyEventLike): InputAction[]
  /**
   * Forget every held key (pause; the loop's `releaseAll` already stopped Hagy). Sends nothing.
   * Keys still down count again only once pressed afresh: their release is ignored.
   */
  clear(): void
  /** The walk direction of the keys held now (as `moveVector`). */
  vector(): Vec
}

export function createKeyboard(): Keyboard {
  const held = new Set<string>()

  return {
    key(kind, e) {
      const code = e.code
      if (!isMoveKey(code)) return []
      if (kind === 'down') {
        if (e.repeat || modified(e) || held.has(code)) return []
      } else if (!held.has(code)) {
        return []
      }

      const before = moveVector(held)
      if (kind === 'down') held.add(code)
      else held.delete(code)
      const after = moveVector(held)
      return after.x === before.x && after.y === before.y ? [] : [{ type: 'move', vector: after }]
    },
    clear() {
      held.clear()
    },
    vector: () => moveVector(held),
  }
}

export interface KeyTarget {
  addEventListener(type: string, listener: (event: KeyEventLike) => void): void
  removeEventListener(type: string, listener: (event: KeyEventLike) => void): void
}

export interface KeyHandlers {
  /** Esc went down (main pauses, or resumes from the pause screen). */
  onPause?: () => void
  /** 1, 2 or 3 went down, top row or numpad (main picks that card, if the cards are up). */
  onDigit?: (digit: CardDigit) => void
}

export interface BoundKeyboard {
  /** Forget every held key; call it on pause. */
  clear(): void
  /**
   * The walk direction of the keys held now. The loop drops actions until the run is going, so
   * main re-sends this when it starts or resumes, for a key held through the countdown.
   */
  vector(): Vec
  /** Remove the listeners. */
  unbind(): void
}

/**
 * Listens for game keys on `target` (the window by default): move keys send their actions,
 * usually to `loop.input`; Esc calls `onPause` and the digits call `onDigit`, once per press
 * (auto-repeats and presses with Ctrl, Cmd or Alt are ignored, so Ctrl+1 still switches tabs).
 * Game keys never scroll the page or click a focused button. In a text box only Esc is the
 * game's: the rest type, and a held move key is still let go.
 */
export function bindKeyboard(
  send: (action: InputAction) => void,
  handlers: KeyHandlers = {},
  target: KeyTarget = window,
): BoundKeyboard {
  const keyboard = createKeyboard()
  const handler = (kind: 'down' | 'up') => (e: KeyEventLike) => {
    if (!isGameKey(e.code) || (kind === 'down' && modified(e))) return
    if (kind === 'down' && e.code !== PAUSE_KEY && inTextField(e)) return
    e.preventDefault()
    const command = keyCommand(e.code)
    if (command === null) {
      for (const action of keyboard.key(kind, e)) send(action)
    } else if (kind === 'down' && !e.repeat) {
      if (command.kind === 'pause') handlers.onPause?.()
      else handlers.onDigit?.(command.digit)
    }
  }
  const onDown = handler('down')
  const onUp = handler('up')
  target.addEventListener('keydown', onDown)
  target.addEventListener('keyup', onUp)
  return {
    clear: () => keyboard.clear(),
    vector: () => keyboard.vector(),
    unbind: () => {
      target.removeEventListener('keydown', onDown)
      target.removeEventListener('keyup', onUp)
    },
  }
}
