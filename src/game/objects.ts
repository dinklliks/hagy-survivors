// The street's breakable objects: a bin, a kiosk, a stack of plastic chairs. A few stand around
// Hagy at any time. Each appears at a seeded point on the crowd's spawn rectangle (off every
// phone's screen), with a seeded kind, while fewer than the place's `count` stand and the respawn
// timer is out. One he leaves far behind (more than the straggler margin outside the rectangle)
// moves to the rectangle's far side, ahead of him, at a new seeded spot along that side, so a Hagy
// who walks keeps meeting them. Otherwise they never move.
//
// They have their own seeded stream (`seed ^ OBJECT_SEED_MIX`), so they never shift the crowd's
// spawns or the cards, and they never touch the enemy pool or its grid: Hagy and the crowd walk
// straight through them.
//
// Weapons break them: a weapon's shape (a card's or slipper's circle, a ring's band, the steam aura,
// the VAR beam's sweep, Hagy Mode's clear rectangle) marks every standing object whose body it
// overlaps (`markIn*`, the `hit` flag), and `breakMarked`, the first thing `stepObjects` does after
// its timer, frees every marked one in that same step and sends `objectBroken`. One touch breaks
// any kind (no health), a projectile passing over one loses neither a hit nor its memory, and
// nothing here goes through `damageEnemy`: breaking adds no kill, no rage and no "חגי" roll. A
// weapon with no shouter in its range takes the nearest object as its target (`nearestObject`,
// `objectInCircle`), so an empty street still breaks them.
//
// Each broken object leaves something where it stood (`leaveDrop`, one draw from the same stream):
// food or a magnet on the ground (loot.ts), or a small pile of "שקט" tokens.
//
// The objects live in a small fixed pool of typed arrays; nothing here allocates per frame.

import { FOOD_LOOKS, LOOT_FOOD, LOOT_MAGNET, placeLoot } from './loot.ts'
import { createRng, type Rng } from './rng.ts'
import type { Run } from './run.ts'
import { rimX, rimY } from './spawner.ts'
import { sweepTouches } from './weapons/var.ts'
import {
  OBJECT_COUNT,
  OBJECT_DROPS,
  OBJECT_KINDS,
  OBJECT_POOL_SIZE,
  OBJECT_RESPAWN,
  OBJECT_SEED_MIX,
  OBJECT_XP,
  OBJECT_XP_SCATTER,
  OBJECT_XP_TOKENS,
  STREET_FOODS,
} from './tuning.ts'
import type { FoodLook, GameEvent, Ms, ObjectDrop, ObjectKindTuning } from './types.ts'
import { dropXp } from './xp.ts'

/** The objects' numbers a run reads (`RunConfig.objects`), so places can pass their own. */
export interface ObjectTuning {
  /** The kinds table; a kind's place in it is the number the pool stores. */
  readonly kinds: readonly ObjectKindTuning[]
  /** How many stand around Hagy (at most the pool's size). */
  readonly count: number
  /** After one breaks, ms before the next appears. */
  readonly respawn: Ms
  /** What one leaves, as shares of one draw (their sum is the whole; all 0 leaves a magnet). */
  readonly drops: { readonly food: number; readonly xp: number; readonly magnet: number }
  /** XP in the pile one leaves, split evenly over `pileTokens` tokens... */
  readonly pileXp: number
  readonly pileTokens: number
  /** ...scattered within this many metres of where it stood. */
  readonly pileScatter: number
  /** The food it may leave (the place's own; at least one), picked by the drop's draw. */
  readonly foods: readonly FoodLook[]
}

export const OBJECT_TUNING: ObjectTuning = {
  kinds: OBJECT_KINDS,
  count: OBJECT_COUNT,
  respawn: OBJECT_RESPAWN,
  drops: OBJECT_DROPS,
  pileXp: OBJECT_XP,
  pileTokens: OBJECT_XP_TOKENS,
  pileScatter: OBJECT_XP_SCATTER,
  foods: STREET_FOODS,
}

/** No objects at all (tests that compare a run with and without them). */
export const NO_OBJECTS: ObjectTuning = { ...OBJECT_TUNING, count: 0 }

/**
 * The objects on the street, by slot. Slot `i` is in use while `alive[i]` is 1; a free slot's other
 * entries are stale. Loops go over `0..capacity` in slot order, so a seeded run replays the same way.
 */
export interface StreetObjects {
  readonly capacity: number
  /** Where it stands, on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** Its kind, by place in `ObjectTuning.kinds`. */
  readonly kind: Uint8Array
  readonly alive: Uint8Array
  /** 1 once a weapon has touched it this step (it breaks in that step, `breakMarked`). */
  readonly hit: Uint8Array
  /** ms until the next one may appear; 0 when the timer is out. */
  respawn: Ms
  /** Their own chance, from the run's seed (the run's `rng` stays the crowd's and the cards'). */
  readonly rng: Rng
}

/** An empty pool with `capacity` slots, its chance seeded from the run's `seed`. */
export function createStreetObjects(seed: number, capacity: number = OBJECT_POOL_SIZE): StreetObjects {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    kind: new Uint8Array(capacity),
    alive: new Uint8Array(capacity),
    hit: new Uint8Array(capacity),
    respawn: 0,
    rng: createRng((seed ^ OBJECT_SEED_MIX) >>> 0),
  }
}

/** How many objects stand on the street. */
export function liveObjects(objects: StreetObjects): number {
  let n = 0
  for (let i = 0; i < objects.capacity; i++) n += objects.alive[i]
  return n
}

/**
 * Stands an object of kind `kind` at (`x`, `y`) in the first free slot. Returns its slot, or -1
 * when the pool is full.
 */
export function placeObject(objects: StreetObjects, x: number, y: number, kind: number): number {
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.alive[i] === 1) continue
    objects.alive[i] = 1
    objects.hit[i] = 0
    objects.x[i] = x
    objects.y[i] = y
    objects.kind[i] = kind
    return i
  }
  return -1
}

/**
 * The slot of the standing, unmarked object whose centre is nearest (`x`, `y`) and no further than
 * `range`, or -1 when there is none (one already marked breaks this step anyway). A tie goes to
 * the lower slot, so it replays.
 */
export function nearestObject(objects: StreetObjects, x: number, y: number, range: number): number {
  let best = -1
  let bestD2 = range * range
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.alive[i] === 0 || objects.hit[i] === 1) continue
    const dx = objects.x[i] - x
    const dy = objects.y[i] - y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2 || (best < 0 && d2 === bestD2)) {
      best = i
      bestD2 = d2
    }
  }
  return best
}

/** Whether object slot `i` stands and its body (its kind's radius) overlaps the circle of `radius` around (`x`, `y`). */
function inCircle(o: StreetObjects, kinds: readonly ObjectKindTuning[], i: number, x: number, y: number, radius: number): boolean {
  if (o.alive[i] === 0) return false
  const reach = radius + kinds[o.kind[i]].radius
  const dx = o.x[i] - x
  const dy = o.y[i] - y
  return dx * dx + dy * dy < reach * reach
}

/**
 * Whether a standing, unmarked object's body reaches inside the circle of `radius` around
 * (`x`, `y`) (the whistle's "someone to blow at", when no shouter is in its radius).
 */
export function objectInCircle(
  objects: StreetObjects,
  kinds: readonly ObjectKindTuning[],
  x: number,
  y: number,
  radius: number,
): boolean {
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.hit[i] === 0 && inCircle(objects, kinds, i, x, y, radius)) return true
  }
  return false
}

/**
 * Marks every standing object whose body overlaps the circle of `radius` around (`x`, `y`)
 * (centres closer than the two radii: a card, a slipper, the steam aura). Returns how many it
 * touches (marked before or now).
 */
export function markInCircle(
  objects: StreetObjects,
  kinds: readonly ObjectKindTuning[],
  x: number,
  y: number,
  radius: number,
): number {
  let n = 0
  for (let i = 0; i < objects.capacity; i++) {
    if (!inCircle(objects, kinds, i, x, y, radius)) continue
    objects.hit[i] = 1
    n++
  }
  return n
}

/**
 * Marks every standing object whose body overlaps a ring's band: from its front at `radius` around
 * (`x`, `y`) back `band` metres (the same rule as a shouter's body, weapons/whistle.ts). Returns
 * how many it touches.
 */
export function markInBand(
  objects: StreetObjects,
  kinds: readonly ObjectKindTuning[],
  x: number,
  y: number,
  radius: number,
  band: number,
): number {
  let n = 0
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.alive[i] === 0) continue
    const body = kinds[objects.kind[i]].radius
    const dx = objects.x[i] - x
    const dy = objects.y[i] - y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d - body > radius || d + body < radius - band) continue
    objects.hit[i] = 1
    n++
  }
  return n
}

/**
 * Marks every standing object whose body the VAR beam's line passed over: a line from (`x`, `y`),
 * `length` long and `half` * 2 wide, turning from angle `from` through `span` radians (the same rule
 * as for a shouter, weapons/var.ts `sweepTouches`). Returns how many it touches.
 */
export function markInSweep(
  objects: StreetObjects,
  kinds: readonly ObjectKindTuning[],
  x: number,
  y: number,
  from: number,
  span: number,
  length: number,
  half: number,
): number {
  let n = 0
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.alive[i] === 0) continue
    const body = kinds[objects.kind[i]].radius
    if (!sweepTouches(objects.x[i] - x, objects.y[i] - y, body, from, span, length, half)) continue
    objects.hit[i] = 1
    n++
  }
  return n
}

/**
 * Marks every standing object whose body reaches into the `width` x `height` rectangle centred on
 * (`cx`, `cy`) (Hagy Mode's clear, the same rule as for a shouter). Returns how many it touches.
 */
export function markInRect(
  objects: StreetObjects,
  kinds: readonly ObjectKindTuning[],
  cx: number,
  cy: number,
  width: number,
  height: number,
): number {
  const halfW = width / 2
  const halfH = height / 2
  let n = 0
  for (let i = 0; i < objects.capacity; i++) {
    if (objects.alive[i] === 0) continue
    const r = kinds[objects.kind[i]].radius
    const dx = objects.x[i] - cx
    const dy = objects.y[i] - cy
    if (dx > halfW + r || dx < -halfW - r || dy > halfH + r || dy < -halfH - r) continue
    objects.hit[i] = 1
    n++
  }
  return n
}

/**
 * Breaks every marked object, in slot order: its slot is freed, its mark cleared, its drop rolled
 * and left where it stood (`leaveDrop`), and `{ type: 'objectBroken', object, x, y, drop }` is sent
 * (one event object per break, a few a minute). When any broke, the respawn timer starts over
 * (`config.objects.respawn`). Returns how many broke.
 */
export function breakMarked(run: Run): number {
  const o = run.objects
  const kinds = run.config.objects.kinds
  let broke = 0
  for (let i = 0; i < o.capacity; i++) {
    if (o.hit[i] === 0) continue
    o.hit[i] = 0
    if (o.alive[i] === 0) continue
    o.alive[i] = 0
    broke++
    const x = o.x[i]
    const y = o.y[i]
    const drop = leaveDrop(run, x, y)
    const event: GameEvent = { type: 'objectBroken', object: kinds[o.kind[i]].id, x, y, drop }
    run.events.push(event)
  }
  if (broke > 0) o.respawn = run.config.objects.respawn
  return broke
}

/**
 * Rolls what a broken object leaves at (`x`, `y`) and leaves it, all from the objects' stream:
 * one draw picks food, an XP pile or a magnet by `config.objects.drops` (and, for food, its look
 * among the place's `foods`: the draw spread over food's share). Food and a magnet go into the loot (loot.ts `placeLoot`); a
 * pile is `pileXp` split over `pileTokens` tokens through `dropXp` (which folds into the oldest
 * token when the pool is full, so none of it is lost), each scattered evenly within `pileScatter`
 * (two more draws a token). Returns the drop.
 */
export function leaveDrop(run: Run, x: number, y: number): ObjectDrop {
  const o = run.objects
  const tuning = run.config.objects
  const { food, xp, magnet } = tuning.drops
  const t = o.rng.next() * (food + xp + magnet)
  if (t < food) {
    const foods = tuning.foods
    const pick = foods[Math.min(foods.length - 1, Math.floor((t / food) * foods.length))]
    placeLoot(run.loot, x, y, LOOT_FOOD, Math.max(0, FOOD_LOOKS.indexOf(pick)), run.config.loot)
    return 'food'
  }
  if (t < food + xp) {
    const n = Math.max(1, Math.floor(tuning.pileTokens))
    const each = tuning.pileXp / n
    for (let k = 0; k < n; k++) {
      const angle = o.rng.next() * 2 * Math.PI
      const r = tuning.pileScatter * Math.sqrt(o.rng.next())
      dropXp(run.tokens, x + Math.cos(angle) * r, y + Math.sin(angle) * r, each)
    }
    return 'xp'
  }
  placeLoot(run.loot, x, y, LOOT_MAGNET, 0, run.config.loot)
  return 'magnet'
}

/**
 * The objects' turn in a step, every step with time (The Choir's fight included), around Hagy as
 * he stands now:
 * 1. the respawn timer counts down by `ms`, then everything the weapons and Hagy Mode marked this
 *    step breaks (`breakMarked`, which starts the timer over, so a break this step waits the full
 *    `respawn` from here);
 * 2. one more than the straggler margin outside the crowd's spawn rectangle moves to its far side,
 *    at a new spot along that side (one draw); past both an end and a side, it goes to the far end;
 * 3. while fewer than `count` stand and the timer is out, one appears at a seeded point on the
 *    rectangle's rim with a seeded kind (two draws).
 */
export function stepObjects(run: Run, ms: Ms): void {
  const o = run.objects
  const tuning = run.config.objects
  const crowd = run.config.crowd
  const hx = run.hagy.x
  const hy = run.hagy.y
  o.respawn = Math.max(0, o.respawn - ms)
  breakMarked(run)

  const w = crowd.spawnWidth
  const h = crowd.spawnHeight
  const halfW = w / 2
  const halfH = h / 2
  const farX = halfW + crowd.stragglerMargin
  const farY = halfH + crowd.stragglerMargin
  for (let i = 0; i < o.capacity; i++) {
    if (o.alive[i] === 0) continue
    const dx = o.x[i] - hx
    const dy = o.y[i] - hy
    if (dy > farY || dy < -farY) {
      o.y[i] = hy + (dy > 0 ? -halfH : halfH)
      o.x[i] = hx + o.rng.next() * w - halfW
    } else if (dx > farX || dx < -farX) {
      o.x[i] = hx + (dx > 0 ? -halfW : halfW)
      o.y[i] = hy + o.rng.next() * h - halfH
    }
  }

  const kinds = tuning.kinds.length
  if (kinds === 0) return
  const want = Math.min(tuning.count, o.capacity)
  while (o.respawn <= 0 && liveObjects(o) < want) {
    const t = o.rng.next()
    const kind = Math.min(kinds - 1, Math.floor(o.rng.next() * kinds))
    placeObject(o, hx + rimX(t, crowd), hy + rimY(t, crowd), kind)
  }
}
