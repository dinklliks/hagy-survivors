import { describe, expect, it } from 'vitest'
import { bindKeyboard, createKeyboard, isGameKey, keyCommand, moveVector } from '../src/input/keyboard.ts'
import type { KeyEventLike, KeyHandlers, KeyTarget } from '../src/input/keyboard.ts'
import type { InputAction } from '../src/game/types.ts'

function key(code: string, over: Partial<KeyEventLike> = {}) {
  let prevented = false
  const event: KeyEventLike = {
    code,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: () => {
      prevented = true
    },
    ...over,
  }
  return { event, prevented: () => prevented }
}

const D = Math.SQRT1_2

describe('moveVector', () => {
  it('is zero with nothing held', () => {
    expect(moveVector(new Set())).toEqual({ x: 0, y: 0 })
  })

  it('WASD and arrows point the same way: right is +x, down the screen is +y', () => {
    expect(moveVector(new Set(['KeyD']))).toEqual({ x: 1, y: 0 })
    expect(moveVector(new Set(['ArrowRight']))).toEqual({ x: 1, y: 0 })
    expect(moveVector(new Set(['KeyA']))).toEqual({ x: -1, y: 0 })
    expect(moveVector(new Set(['ArrowLeft']))).toEqual({ x: -1, y: 0 })
    expect(moveVector(new Set(['KeyW']))).toEqual({ x: 0, y: -1 })
    expect(moveVector(new Set(['ArrowUp']))).toEqual({ x: 0, y: -1 })
    expect(moveVector(new Set(['KeyS']))).toEqual({ x: 0, y: 1 })
    expect(moveVector(new Set(['ArrowDown']))).toEqual({ x: 0, y: 1 })
  })

  it('normalizes diagonals', () => {
    const v = moveVector(new Set(['KeyW', 'KeyD']))
    expect(v.x).toBeCloseTo(D)
    expect(v.y).toBeCloseTo(-D)
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1)
  })

  it('two keys for one direction are no faster, and opposite keys cancel', () => {
    expect(moveVector(new Set(['KeyW', 'ArrowUp']))).toEqual({ x: 0, y: -1 })
    expect(moveVector(new Set(['KeyA', 'KeyD'])).x).toBe(0)
    expect(moveVector(new Set(['KeyA', 'ArrowRight', 'KeyS']))).toEqual({ x: 0, y: 1 })
  })

  it('ignores keys that are not move keys', () => {
    expect(moveVector(new Set(['Escape', 'Digit1', 'KeyD']))).toEqual({ x: 1, y: 0 })
  })
})

describe('keyCommand', () => {
  it('Esc pauses; 1, 2, 3 on the top row or the numpad are digits', () => {
    expect(keyCommand('Escape')).toEqual({ kind: 'pause' })
    expect(keyCommand('Digit1')).toEqual({ kind: 'digit', digit: 1 })
    expect(keyCommand('Digit2')).toEqual({ kind: 'digit', digit: 2 })
    expect(keyCommand('Digit3')).toEqual({ kind: 'digit', digit: 3 })
    expect(keyCommand('Numpad1')).toEqual({ kind: 'digit', digit: 1 })
    expect(keyCommand('Numpad2')).toEqual({ kind: 'digit', digit: 2 })
    expect(keyCommand('Numpad3')).toEqual({ kind: 'digit', digit: 3 })
  })

  it('other keys, move keys and 5 are not commands', () => {
    expect(keyCommand('Digit5')).toBeNull()
    expect(keyCommand('Digit0')).toBeNull()
    expect(keyCommand('Numpad5')).toBeNull()
    expect(keyCommand('KeyW')).toBeNull()
    expect(keyCommand('Enter')).toBeNull()
    expect(keyCommand('toString')).toBeNull()
  })
})

describe('createKeyboard', () => {
  it('move keys send the held direction as it changes', () => {
    const kb = createKeyboard()
    expect(kb.key('down', key('KeyD').event)).toEqual([{ type: 'move', vector: { x: 1, y: 0 } }])
    const diag = kb.key('down', key('ArrowDown').event)
    expect(diag).toHaveLength(1)
    const v = (diag[0] as Extract<InputAction, { type: 'move' }>).vector
    expect(v.x).toBeCloseTo(D)
    expect(v.y).toBeCloseTo(D)
    expect(kb.key('up', key('KeyD').event)).toEqual([{ type: 'move', vector: { x: 0, y: 1 } }])
    expect(kb.key('up', key('ArrowDown').event)).toEqual([{ type: 'move', vector: { x: 0, y: 0 } }])
  })

  it('a key that does not change the direction sends nothing', () => {
    const kb = createKeyboard()
    kb.key('down', key('KeyW').event)
    expect(kb.key('down', key('ArrowUp').event)).toEqual([])
    expect(kb.key('up', key('KeyW').event)).toEqual([])
    expect(kb.key('up', key('ArrowUp').event)).toEqual([{ type: 'move', vector: { x: 0, y: 0 } }])
  })

  it('a held key counts once: auto-repeats are ignored', () => {
    const kb = createKeyboard()
    kb.key('down', key('KeyA').event)
    expect(kb.key('down', key('KeyA', { repeat: true }).event)).toEqual([])
    expect(kb.key('down', key('KeyA').event)).toEqual([])
  })

  it('Esc and the digits are not sim input', () => {
    const kb = createKeyboard()
    expect(kb.key('down', key('Escape').event)).toEqual([])
    expect(kb.key('down', key('Digit1').event)).toEqual([])
    expect(kb.key('up', key('Digit1').event)).toEqual([])
  })

  it('leaves other keys and modified keys to the browser', () => {
    const kb = createKeyboard()
    expect(kb.key('down', key('KeyQ').event)).toEqual([])
    expect(kb.key('down', key('Enter').event)).toEqual([])
    expect(kb.key('down', key('ArrowLeft', { metaKey: true }).event)).toEqual([])
    expect(kb.key('down', key('KeyD', { ctrlKey: true }).event)).toEqual([])
    expect(kb.key('down', key('KeyW', { altKey: true }).event)).toEqual([])
  })

  it('a release with a modifier held still stops the walk', () => {
    const kb = createKeyboard()
    kb.key('down', key('KeyD').event)
    expect(kb.key('up', key('KeyD', { ctrlKey: true }).event)).toEqual([{ type: 'move', vector: { x: 0, y: 0 } }])
  })

  it('a release of a key it never saw go down sends nothing', () => {
    const kb = createKeyboard()
    expect(kb.key('up', key('KeyD').event)).toEqual([])
  })

  it('clear forgets held keys: their releases are ignored, a fresh press counts', () => {
    const kb = createKeyboard()
    kb.key('down', key('KeyD').event)
    kb.key('down', key('KeyW').event)
    kb.clear()
    expect(kb.key('up', key('KeyW').event)).toEqual([])
    expect(kb.key('down', key('KeyD', { repeat: true }).event)).toEqual([])
    expect(kb.key('up', key('KeyD').event)).toEqual([])
    expect(kb.key('down', key('KeyD').event)).toEqual([{ type: 'move', vector: { x: 1, y: 0 } }])
  })

  it('vector is the direction of the keys held now', () => {
    const kb = createKeyboard()
    expect(kb.vector()).toEqual({ x: 0, y: 0 })
    kb.key('down', key('KeyD').event)
    kb.key('down', key('KeyS').event)
    const v = kb.vector()
    expect(v.x).toBeCloseTo(D)
    expect(v.y).toBeCloseTo(D)
    kb.clear()
    expect(kb.vector()).toEqual({ x: 0, y: 0 })
  })

  it('knows its own keys', () => {
    for (const code of [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Escape',
      'Digit1',
      'Digit2',
      'Digit3',
      'Numpad1',
      'Numpad2',
      'Numpad3',
      'Digit4',
      'Numpad4',
    ]) {
      expect(isGameKey(code)).toBe(true)
    }
    expect(isGameKey('Enter')).toBe(false)
    expect(isGameKey('Space')).toBe(false)
    expect(isGameKey('Digit5')).toBe(false)
    // Not an own property lookup trap.
    expect(isGameKey('toString')).toBe(false)
  })
})

function fakeTarget() {
  const listeners = new Map<string, Set<(e: KeyEventLike) => void>>()
  const target: KeyTarget = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(fn)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
  }
  const fire = (type: string, code: string, over: Partial<KeyEventLike> = {}) => {
    const e = key(code, over)
    for (const fn of [...(listeners.get(type) ?? [])]) fn(e.event)
    return e
  }
  const count = () => [...listeners.values()].reduce((n, set) => n + set.size, 0)
  return { target, fire, count }
}

/** A bound keyboard on a fake target, recording what it sends and calls. */
function bound(handlers?: KeyHandlers) {
  const t = fakeTarget()
  const sent: InputAction[] = []
  const pauses: number[] = []
  const digits: number[] = []
  const kb = bindKeyboard(
    (a) => sent.push(a),
    handlers ?? { onPause: () => pauses.push(1), onDigit: (d) => digits.push(d) },
    t.target,
  )
  return { ...t, kb, sent, pauses, digits }
}

describe('bindKeyboard', () => {
  it('leaves keys typed into a text box alone, except Esc', () => {
    const b = bound()
    const box = { tagName: 'TEXTAREA' } as unknown as EventTarget
    expect(b.fire('keydown', 'KeyW', { target: box }).prevented()).toBe(false)
    expect(b.fire('keydown', 'Digit1', { target: box }).prevented()).toBe(false)
    expect(b.fire('keydown', 'ArrowLeft', { target: box }).prevented()).toBe(false)
    expect(b.sent).toEqual([])
    expect(b.digits).toEqual([])
    expect(b.fire('keydown', 'Escape', { target: box }).prevented()).toBe(true)
    expect(b.pauses).toHaveLength(1)
    // A move key held from before focus went to the box is still let go there.
    b.fire('keydown', 'KeyD')
    b.fire('keyup', 'KeyD', { target: box })
    expect(b.sent).toEqual([
      { type: 'move', vector: { x: 1, y: 0 } },
      { type: 'move', vector: { x: 0, y: 0 } },
    ])
  })

  it('sends move actions and stops game keys scrolling, even on repeat', () => {
    const b = bound()
    expect(b.fire('keydown', 'ArrowRight').prevented()).toBe(true)
    expect(b.fire('keydown', 'ArrowRight', { repeat: true }).prevented()).toBe(true)
    expect(b.fire('keyup', 'ArrowRight').prevented()).toBe(true)
    expect(b.sent).toEqual([
      { type: 'move', vector: { x: 1, y: 0 } },
      { type: 'move', vector: { x: 0, y: 0 } },
    ])
  })

  it('Esc calls onPause once per press; repeats and releases are ignored', () => {
    const b = bound()
    expect(b.fire('keydown', 'Escape').prevented()).toBe(true)
    b.fire('keydown', 'Escape', { repeat: true })
    b.fire('keydown', 'Escape', { repeat: true })
    b.fire('keyup', 'Escape')
    expect(b.pauses).toHaveLength(1)
    b.fire('keydown', 'Escape')
    expect(b.pauses).toHaveLength(2)
    expect(b.sent).toEqual([])
  })

  it('1 / 2 / 3 / 4 on the top row or the numpad call onDigit; repeats are ignored', () => {
    const b = bound()
    b.fire('keydown', 'Digit1')
    b.fire('keydown', 'Digit1', { repeat: true })
    b.fire('keyup', 'Digit1')
    b.fire('keydown', 'Numpad3')
    b.fire('keydown', 'Digit2')
    b.fire('keydown', 'Numpad2', { repeat: true })
    b.fire('keydown', 'Digit5')
    expect(b.digits).toEqual([1, 3, 2])
    expect(b.sent).toEqual([])
  })

  it('a digit or Esc with Ctrl, Cmd or Alt is left to the browser (Ctrl+1 switches tabs)', () => {
    const b = bound()
    expect(b.fire('keydown', 'Digit1', { ctrlKey: true }).prevented()).toBe(false)
    expect(b.fire('keydown', 'Digit2', { metaKey: true }).prevented()).toBe(false)
    expect(b.fire('keydown', 'Escape', { altKey: true }).prevented()).toBe(false)
    expect(b.digits).toEqual([])
    expect(b.pauses).toEqual([])
  })

  it('a held move key keeps walking through Esc and digits', () => {
    const b = bound()
    b.fire('keydown', 'KeyW')
    b.fire('keydown', 'Escape')
    b.fire('keydown', 'Digit2')
    expect(b.kb.vector()).toEqual({ x: 0, y: -1 })
    expect(b.sent).toEqual([{ type: 'move', vector: { x: 0, y: -1 } }])
  })

  it('works without handlers', () => {
    const b = bound({})
    expect(() => b.fire('keydown', 'Escape')).not.toThrow()
    expect(() => b.fire('keydown', 'Digit1')).not.toThrow()
  })

  it('leaves other keys and shortcuts alone', () => {
    const b = bound()
    expect(b.fire('keydown', 'Tab').prevented()).toBe(false)
    expect(b.fire('keydown', 'Space').prevented()).toBe(false)
    expect(b.fire('keydown', 'ArrowLeft', { metaKey: true }).prevented()).toBe(false)
    expect(b.sent).toEqual([])
  })

  it('clear drops held keys, so a release after a pause sends nothing', () => {
    const b = bound()
    b.fire('keydown', 'KeyW')
    b.kb.clear()
    b.fire('keyup', 'KeyW')
    expect(b.sent).toEqual([{ type: 'move', vector: { x: 0, y: -1 } }])
  })

  it('vector reports the held direction even when its move went nowhere', () => {
    const b = bound()
    b.fire('keydown', 'ArrowUp')
    expect(b.kb.vector()).toEqual({ x: 0, y: -1 })
  })

  it('unbinds', () => {
    const b = bound()
    expect(b.count()).toBe(2)
    b.kb.unbind()
    expect(b.count()).toBe(0)
  })
})
