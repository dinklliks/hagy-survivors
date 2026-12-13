// The damage numbers: each weapon hit's damage floats up from the shouter it hit and fades, white
// with a dark outline, and a critical hit's bigger and yellow. They come from the run's `hits` event
// (game/hits.ts), which main feeds in every frame while the player's switch is on. Whole numbers
// only. Looks only: nothing here touches the run, and the small sideways spread comes from
// `Math.random`, never the run's seeded rng.
//
// The numbers live in a fixed pool (DAMAGE_NUMBERS_MAX slots of typed arrays) made once per page, so
// a hit allocates nothing. How many may be up at once comes from the particle level (`Effects.numbers`,
// quality.ts): when that many are up, a new number takes the place of the smallest one up if it is
// bigger, so the small hits go first and a crit is never lost to a crowd of steam ticks. Under
// reduced motion a number fades where it appeared instead of rising. They are moved by the run's
// frame time, so they stand still while the run is paused or the cards are up, and are drawn over
// the scene, after the particles.
//
// No string is made per frame: a number's text is picked once, when it appears, from a cache of the
// whole numbers shown (made the first time each one shows), and the two fonts are rebuilt only when
// the view's scale changes.
//
// The switch is a device setting, outside the save and its code, like the mute switch (audio.ts):
// kept under `survivors:numbers`, on unless a stored "false" says otherwise.
//
// Everything but `drawDamageNumbers` is pure apart from the pool it changes in place and runs in
// plain Node; the drawing touches the canvas and is checked in the dev server.

import {
  DAMAGE_NUMBER_CRIT_SIZE,
  DAMAGE_NUMBER_LIFT,
  DAMAGE_NUMBER_RISE,
  DAMAGE_NUMBER_SIZE,
  DAMAGE_NUMBER_SPREAD,
  DAMAGE_NUMBER_TEXT_CACHE,
  DAMAGE_NUMBER_TIME,
  DAMAGE_NUMBERS_MAX,
} from '../game/tuning.ts'
import type { GameEvent, HitsEvent, Ms } from '../game/types.ts'
import type { KeyValueStorage } from '../storage.ts'
import type { Camera } from './camera.ts'

// ---------- The pool ----------

export interface DamageNumbers {
  /** Slots in the pool: the most numbers it can hold, whatever the cap. */
  readonly capacity: number
  /** Numbers up now. */
  live: number
  /** 1 while the slot holds a number. */
  readonly alive: Uint8Array
  /** Where the number appeared, in world metres (its ground point, the spread included). */
  readonly x: Float64Array
  readonly y: Float64Array
  /** ms since it appeared. */
  readonly age: Float64Array
  /** The damage dealt: what "smallest" means when the pool is full. */
  readonly amount: Float64Array
  /** 1 for a critical hit. */
  readonly crit: Uint8Array
  /** The text drawn, picked when the number appeared. */
  readonly text: string[]
}

/** An empty pool with `capacity` slots, made once per page. */
export function createDamageNumbers(capacity: number = DAMAGE_NUMBERS_MAX): DamageNumbers {
  return {
    capacity,
    live: 0,
    alive: new Uint8Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    age: new Float64Array(capacity),
    amount: new Float64Array(capacity),
    crit: new Uint8Array(capacity),
    text: new Array<string>(capacity).fill(''),
  }
}

/** Takes every number off the street (the switch turned off). */
export function clearDamageNumbers(pool: DamageNumbers): void {
  pool.alive.fill(0)
  pool.live = 0
}

/** The slot of the smallest number up (the first of equals), or -1 with none up. */
function smallestLive(pool: DamageNumbers): number {
  const { alive, amount } = pool
  let s = -1
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 1 && (s < 0 || amount[i] < amount[s])) s = i
  }
  return s
}

function freeSlot(pool: DamageNumbers): number {
  for (let i = 0; i < pool.capacity; i++) if (pool.alive[i] === 0) return i
  return -1
}

/** Takes the smallest numbers off until no more than `cap` are up (the cap went down). */
function trimTo(pool: DamageNumbers, cap: number): void {
  while (pool.live > cap) {
    pool.alive[smallestLive(pool)] = 0
    pool.live--
  }
}

/**
 * Puts up a number for a hit of `amount` at (`x`, `y`), with at most `cap` up (and never more than
 * the pool holds). With room it is added; at the cap it takes the place of the smallest one up only
 * if it is bigger. Returns whether it was put up. `random` (0..1) spreads it a little sideways.
 */
export function addDamageNumber(
  pool: DamageNumbers,
  x: number,
  y: number,
  amount: number,
  crit: boolean,
  cap: number,
  random: () => number = Math.random,
): boolean {
  const limit = Math.min(pool.capacity, Math.max(0, Math.floor(cap)))
  if (!(amount > 0) || limit === 0) return false
  trimTo(pool, limit)
  let slot: number
  if (pool.live < limit) {
    slot = freeSlot(pool)
    pool.live++
  } else {
    slot = smallestLive(pool)
    if (!(amount > pool.amount[slot])) return false
  }
  pool.alive[slot] = 1
  pool.x[slot] = x + (random() * 2 - 1) * DAMAGE_NUMBER_SPREAD
  pool.y[slot] = y
  pool.age[slot] = 0
  pool.amount[slot] = amount
  pool.crit[slot] = crit ? 1 : 0
  pool.text[slot] = numberText(amount)
  return true
}

/** Puts up a number for every hit in a step's list (see `addDamageNumber`). */
export function feedDamageNumbers(
  pool: DamageNumbers,
  hits: HitsEvent,
  cap: number,
  random: () => number = Math.random,
): void {
  for (let k = 0; k < hits.count; k++) {
    addDamageNumber(pool, hits.x[k], hits.y[k], hits.amount[k], hits.crit[k] === 1, cap, random)
  }
}

/** Feeds the step's `hits` event, if it sent one, into the pool. */
export function feedDamageEvents(
  pool: DamageNumbers,
  events: readonly GameEvent[],
  cap: number,
  random: () => number = Math.random,
): void {
  for (const event of events) if (event.type === 'hits') feedDamageNumbers(pool, event, cap, random)
}

/** Ages every number by the run's frame time `dt`; a number past DAMAGE_NUMBER_TIME is gone. */
export function stepDamageNumbers(pool: DamageNumbers, dt: Ms): void {
  if (!(dt > 0) || pool.live === 0) return
  const { alive, age } = pool
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0) continue
    age[i] += dt
    if (age[i] >= DAMAGE_NUMBER_TIME) {
      alive[i] = 0
      pool.live--
    }
  }
}

// ---------- How a number moves ----------

/** How far a number has risen at `t` (0..1 of its time), in metres: quick then slowing; none when calm. */
export function numberRise(t: number, calm: boolean): number {
  if (calm) return 0
  const u = 1 - Math.min(1, Math.max(0, t))
  return DAMAGE_NUMBER_RISE * (1 - u * u)
}

/** How opaque a number is at `t` (0..1 of its time): full for the first half, then fading out. */
export function numberAlpha(t: number): number {
  return t < 0.5 ? 1 : Math.max(0, (1 - t) / 0.5)
}

// ---------- Text ----------

const TEXT_CACHE: string[] = []

/** The whole number shown for a hit of `amount` (at least 1), its text made once for small ones. */
export function numberText(amount: number): string {
  const n = Math.max(1, Math.round(amount))
  if (n >= DAMAGE_NUMBER_TEXT_CACHE) return String(n)
  return (TEXT_CACHE[n] ??= String(n))
}

// ---------- Drawing ----------

const FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
const PLAIN_FILL = '#ffffff'
const CRIT_FILL = '#ffd23f'
const OUTLINE = '#1d1d27'

/** The fonts for the scale they were made at, rebuilt only when the view's scale changes. */
const fonts = { px: -1, plain: '', crit: '' }

function fontsFor(scale: number): void {
  const px = Math.max(8, Math.round(DAMAGE_NUMBER_SIZE * scale))
  if (px === fonts.px) return
  fonts.px = px
  fonts.plain = `900 ${px}px ${FONT_FAMILY}`
  fonts.crit = `900 ${Math.round(px * DAMAGE_NUMBER_CRIT_SIZE)}px ${FONT_FAMILY}`
}

/** Draws every number up, over whatever is drawn already; `calm` (reduced motion) keeps them from rising. */
export function drawDamageNumbers(ctx: CanvasRenderingContext2D, camera: Camera, pool: DamageNumbers, calm: boolean): void {
  if (pool.live === 0) return
  const c = camera.column
  const scale = camera.scale
  const ox = c.x + c.width / 2 - camera.centre.x * scale
  const oy = c.y + c.height / 2 - camera.centre.y * scale
  const right = c.x + c.width
  const bottom = c.y + c.height
  const margin = DAMAGE_NUMBER_SIZE * DAMAGE_NUMBER_CRIT_SIZE * scale * 2
  fontsFor(scale)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = OUTLINE
  const { alive, x, y, age, crit, text } = pool
  // Plain numbers first, then the crits over them.
  for (let pass = 0; pass < 2; pass++) {
    ctx.font = pass === 0 ? fonts.plain : fonts.crit
    ctx.fillStyle = pass === 0 ? PLAIN_FILL : CRIT_FILL
    ctx.lineWidth = Math.max(2, fonts.px * (pass === 0 ? 0.2 : 0.26))
    for (let i = 0; i < pool.capacity; i++) {
      if (alive[i] === 0 || crit[i] !== pass) continue
      const t = age[i] / DAMAGE_NUMBER_TIME
      const sx = ox + x[i] * scale
      const sy = oy + (y[i] - DAMAGE_NUMBER_LIFT - numberRise(t, calm)) * scale
      if (sx < c.x - margin || sx > right + margin || sy < c.y - margin || sy > bottom + margin) continue
      ctx.globalAlpha = numberAlpha(t)
      ctx.strokeText(text[i], sx, sy)
      ctx.fillText(text[i], sx, sy)
    }
  }
  ctx.restore()
}

// ---------- The switch ----------

export const NUMBERS_KEY = 'survivors:numbers'

/**
 * Saved damage-numbers switch. The numbers start on, so anything other than a saved "false" means
 * on. `undefined` storage (none available), or one that throws, reads as on.
 */
export function loadNumbersOn(storage: KeyValueStorage | undefined): boolean {
  try {
    return storage?.getItem(NUMBERS_KEY) !== 'false'
  } catch {
    return true
  }
}

export function saveNumbersOn(on: boolean, storage: KeyValueStorage | undefined): void {
  try {
    storage?.setItem(NUMBERS_KEY, String(on))
  } catch {
    // ignore: the switch still works for this visit
  }
}
