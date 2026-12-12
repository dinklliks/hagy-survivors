// The street's breakable objects: a bin, a kiosk, a stack of plastic chairs. A few stand around
// Hagy at any time. Each appears at a seeded point on the crowd's spawn rectangle (off every
// phone's screen), with a seeded kind, while fewer than the place's `count` stand and the respawn
// timer is out. One he leaves far behind (more than the straggler margin outside the rectangle)
// moves to the rectangle's far side, ahead of him, at a new seeded spot along that side, so a Hagy
// who walks keeps meeting them. Otherwise they never move.
//
// They have their own seeded stream (`seed ^ OBJECT_SEED_MIX`), so they never shift the crowd's
// spawns or the cards, and they never touch the enemy pool or its grid: Hagy and the crowd walk
// straight through them. Weapons break them (task H3) through the `hit` flags.
//
// The objects live in a small fixed pool of typed arrays; nothing here allocates per frame.

import { createRng, type Rng } from './rng.ts'
import type { Run } from './run.ts'
import { rimX, rimY } from './spawner.ts'
import { OBJECT_COUNT, OBJECT_KINDS, OBJECT_POOL_SIZE, OBJECT_RESPAWN, OBJECT_SEED_MIX } from './tuning.ts'
import type { Ms, ObjectKindTuning } from './types.ts'

/** The objects' numbers a run reads (`RunConfig.objects`), so places can pass their own. */
export interface ObjectTuning {
  /** The kinds table; a kind's place in it is the number the pool stores. */
  readonly kinds: readonly ObjectKindTuning[]
  /** How many stand around Hagy (at most the pool's size). */
  readonly count: number
  /** After one breaks, ms before the next appears. */
  readonly respawn: Ms
}

export const OBJECT_TUNING: ObjectTuning = {
  kinds: OBJECT_KINDS,
  count: OBJECT_COUNT,
  respawn: OBJECT_RESPAWN,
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
  /** 1 once a weapon has touched it this step (it breaks in that step, task H3). */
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
 * The objects' turn in a step, every step with time (The Choir's fight included), around Hagy as
 * he stands now:
 * 1. the respawn timer counts down by `ms`;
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
