// The Choir, the final boss (7:00 on the street). It comes through the boss schedule (bosses.ts):
// warned BOSS_WARNING ahead, then it forms in sight, straight up the street from Hagy. From that
// moment regular spawns stop and every shouter left on the street flies into it (they leave the
// pool at once, with no XP and no kill; the run keeps where they stood, so the scene can draw them
// flying in). After CHOIR_GATHER it drifts at Hagy (its kind's slow walk, in moveCrowd), chants a
// ring of letters every CHOIR_RING_EVERY and spits a small group of shouters every CHOIR_SPIT_EVERY.
//
// A ring is CHOIR_RING_LETTERS letters of "חאגאי" evenly round its centre, flying straight out,
// slow. They are the only thrown things that hurt Hagy: a letter touching him bursts and costs
// CHOIR_LETTER_DAMAGE, unless he is protected or in Hagy Mode (then it only bursts). The letters
// move once per frame like the crowd: at 3 m/s a 50 ms frame moves one 0.15 m, far less than the
// 0.8 m reach of a letter and Hagy, so none jumps over him.
//
// It is a boss like any other: hurt only through `damageEnemy`, Hagy Mode and the "חגי" calm take
// their fixed chunk and slow it (rage.ts `hitBoss`), never more. Going down, it wins the run
// (run.ts sends `runOver` with `won: true`).
// Nothing here allocates per frame: the letters live in a fixed pool of typed arrays.

import { isFinal, killEnemy, spawnEnemy } from './enemies.ts'
import type { Run } from './run.ts'
import {
  CHOIR_CHANT,
  CHOIR_GATHER,
  CHOIR_LETTER_DAMAGE,
  CHOIR_LETTER_LIFE,
  CHOIR_LETTER_POOL,
  CHOIR_LETTER_RADIUS,
  CHOIR_LETTER_SPEED,
  CHOIR_RING_EVERY,
  CHOIR_RING_LETTERS,
  CHOIR_RING_START,
  CHOIR_SPIT_EVERY,
  CHOIR_SPIT_GROUP,
  CHOIR_SPIT_KINDS,
  CHOIR_SPIT_SPREAD,
  ENEMY_POOL_SIZE,
} from './tuning.ts'
import type { Ms, ShouterKindId } from './types.ts'
import { waveRow } from './waves.ts'

/** The Choir's numbers (`RunConfig.choir`), so places can pass changed copies. */
export interface ChoirTuning {
  /** How long the crowd flies in and the head forms, with no rings and no spitting. */
  readonly gather: Ms
  /** Time between two rings (the first comes as it has formed). */
  readonly ringEvery: Ms
  /** Letters per ring. */
  readonly ringLetters: number
  /** A ring starts at this share of its body's radius. */
  readonly ringStart: number
  /** m/s, outward. */
  readonly letterSpeed: number
  /** A letter's hit radius, in metres. */
  readonly letterRadius: number
  /** Health a letter costs Hagy. */
  readonly letterDamage: number
  /** How long a letter flies before it's gone, in ms. */
  readonly letterLife: Ms
  /** Time between two spat groups (the first comes half this after it has formed). */
  readonly spitEvery: Ms
  /** Shouters per group. */
  readonly spitGroup: number
  /** Metres between two of a group. */
  readonly spitSpread: number
  /** The groups' kinds, in turn. */
  readonly spitKinds: readonly ShouterKindId[]
}

export const CHOIR_TUNING: ChoirTuning = {
  gather: CHOIR_GATHER,
  ringEvery: CHOIR_RING_EVERY,
  ringLetters: CHOIR_RING_LETTERS,
  ringStart: CHOIR_RING_START,
  letterSpeed: CHOIR_LETTER_SPEED,
  letterRadius: CHOIR_LETTER_RADIUS,
  letterDamage: CHOIR_LETTER_DAMAGE,
  letterLife: CHOIR_LETTER_LIFE,
  spitEvery: CHOIR_SPIT_EVERY,
  spitGroup: CHOIR_SPIT_GROUP,
  spitSpread: CHOIR_SPIT_SPREAD,
  spitKinds: CHOIR_SPIT_KINDS,
}

/** The letters in flight, by slot (fixed capacity, a free list, like the crowd's pool). */
export interface ChoirLetters {
  readonly capacity: number
  /** Centre on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** m/s. */
  readonly vx: Float64Array
  readonly vy: Float64Array
  /** ms it still flies. */
  readonly life: Float64Array
  /** Which letter of CHOIR_CHANT it is. */
  readonly glyph: Uint8Array
  readonly alive: Uint8Array
  /** Empty slots, as a stack: `free[0..freeCount)`. */
  readonly free: Int32Array
  freeCount: number
}

/** The shouters pulled into it as it formed, where each stood, for the scene's fly-in. */
export interface Gathered {
  count: number
  readonly x: Float64Array
  readonly y: Float64Array
  /** Its kind's place in the kinds table. */
  readonly kind: Uint8Array
}

/** The Choir's fight, on the run. */
export interface ChoirState {
  /** Run time it formed at, or -1 before (regular spawns stop from then on). */
  since: Ms
  /** Its pool slot while it lives (from its arrival), or -1. */
  slot: number
  /** ms until its next ring, and its next spat group. */
  ringIn: Ms
  spitIn: Ms
  /** Rings chanted and groups spat so far. */
  rings: number
  spits: number
  readonly gathered: Gathered
  readonly letters: ChoirLetters
}

export function createChoirState(
  letters: number = CHOIR_LETTER_POOL,
  gathered: number = ENEMY_POOL_SIZE,
): ChoirState {
  const pool: ChoirLetters = {
    capacity: letters,
    x: new Float64Array(letters),
    y: new Float64Array(letters),
    vx: new Float64Array(letters),
    vy: new Float64Array(letters),
    life: new Float64Array(letters),
    glyph: new Uint8Array(letters),
    alive: new Uint8Array(letters),
    free: new Int32Array(letters),
    freeCount: letters,
  }
  for (let k = 0; k < letters; k++) pool.free[k] = letters - 1 - k
  return {
    since: -1,
    slot: -1,
    ringIn: 0,
    spitIn: 0,
    rings: 0,
    spits: 0,
    gathered: {
      count: 0,
      x: new Float64Array(gathered),
      y: new Float64Array(gathered),
      kind: new Uint8Array(gathered),
    },
    letters: pool,
  }
}

/** Whether The Choir has come (from then on, no regular spawns). */
export function choirCame(run: Pick<Run, 'choir'>): boolean {
  return run.choir.since >= 0
}

/** How long The Choir has been on the street, in ms; -1 before it came. */
export function choirAge(run: Pick<Run, 'choir' | 'elapsed'>): Ms {
  return run.choir.since >= 0 ? run.elapsed - run.choir.since : -1
}

/**
 * Whether The Choir (the place's final boss) went down: it had come and its slot is no longer a
 * live final. Checked right after the hits, before anything else can take the slot.
 */
export function choirBeaten(run: Pick<Run, 'choir' | 'enemies' | 'config'>): boolean {
  const slot = run.choir.slot
  if (slot < 0) return false
  const pool = run.enemies
  return pool.alive[slot] === 0 || !isFinal(run.config.crowd.kinds, pool.kind[slot])
}

/**
 * The Choir's turn, after the bosses' (`arrived`: the slot of a boss that arrived this step, or
 * -1). A Choir arriving starts the fight (`startChoir`); once it's on, the letters fly and age,
 * and after the gather it chants its rings and spits its groups on time.
 */
export function stepChoir(run: Run, ms: Ms, arrived: number): void {
  const state = run.choir
  moveLetters(state.letters, ms)
  if (arrived >= 0 && state.since < 0 && isFinal(run.config.crowd.kinds, run.enemies.kind[arrived])) {
    startChoir(run, arrived)
    return
  }
  const slot = state.slot
  if (slot < 0 || run.enemies.alive[slot] === 0) return
  const tuning = run.config.choir
  state.ringIn -= ms
  if (state.ringIn <= 0) {
    chantRing(run, slot)
    state.ringIn += tuning.ringEvery
  }
  state.spitIn -= ms
  if (state.spitIn <= 0) {
    spitGroup(run, slot)
    state.spitIn += tuning.spitEvery
  }
}

/**
 * The Choir in pool slot `slot` forms: the fight starts now, and every other shouter on the street
 * (bosses stay) leaves the pool with no XP and no kill, its place kept in `gathered` for the
 * scene. The first ring comes after the gather, the first group half a spit's time after that.
 */
export function startChoir(run: Run, slot: number): void {
  const state = run.choir
  const tuning = run.config.choir
  state.since = run.elapsed
  state.slot = slot
  state.ringIn = tuning.gather
  state.spitIn = tuning.gather + tuning.spitEvery / 2
  state.rings = 0
  state.spits = 0
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const g = state.gathered
  g.count = 0
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0 || kinds[pool.kind[i]].boss) continue
    if (g.count < g.x.length) {
      g.x[g.count] = pool.x[i]
      g.y[g.count] = pool.y[i]
      g.kind[g.count] = pool.kind[i]
      g.count++
    }
    killEnemy(pool, i)
  }
}

/** Moves every letter in flight for `ms`; one whose life runs out is gone. */
function moveLetters(letters: ChoirLetters, ms: Ms): void {
  const seconds = ms / 1000
  const { x, y, vx, vy, life, alive } = letters
  for (let i = 0; i < letters.capacity; i++) {
    if (alive[i] === 0) continue
    x[i] += vx[i] * seconds
    y[i] += vy[i] * seconds
    life[i] -= ms
    if (life[i] <= 0) removeLetter(letters, i)
  }
}

function removeLetter(letters: ChoirLetters, i: number): void {
  letters.alive[i] = 0
  letters.free[letters.freeCount++] = i
}

/**
 * One ring from The Choir in slot `slot`: `ringLetters` letters evenly round its centre, starting
 * at `ringStart` of its radius and flying straight out. Letter k sits k gaps counter-clockwise
 * from the top (so the chant reads right to left across the ring's top) and is letter k of
 * CHOIR_CHANT, over and over; every second ring is turned half a gap. A letter with no free slot
 * is dropped.
 */
export function chantRing(run: Run, slot: number): void {
  const state = run.choir
  const tuning = run.config.choir
  const pool = run.enemies
  const cx = pool.x[slot]
  const cy = pool.y[slot]
  const start = run.config.crowd.kinds[pool.kind[slot]].radius * tuning.ringStart
  const count = Math.max(1, Math.floor(tuning.ringLetters))
  const gap = (2 * Math.PI) / count
  const base = -Math.PI / 2 + (state.rings % 2 === 1 ? gap / 2 : 0)
  const letters = state.letters
  for (let k = 0; k < count; k++) {
    if (letters.freeCount === 0) break
    const i = letters.free[--letters.freeCount]
    const a = base - k * gap
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    letters.alive[i] = 1
    letters.x[i] = cx + dx * start
    letters.y[i] = cy + dy * start
    letters.vx[i] = dx * tuning.letterSpeed
    letters.vy[i] = dy * tuning.letterSpeed
    letters.life[i] = tuning.letterLife
    letters.glyph[i] = k % CHOIR_CHANT.length
  }
  state.rings++
}

/**
 * One group spat from The Choir in slot `slot`: `spitGroup` shouters of the next kind in
 * `spitKinds`, in a line across its mouth (just outside its body, toward Hagy), `spitSpread`
 * apart, each with the run's current row's health. They come whatever the cap; a full pool drops
 * the rest. A kind the table lacks spits nobody.
 */
export function spitGroup(run: Run, slot: number): void {
  const state = run.choir
  const tuning = run.config.choir
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const id = tuning.spitKinds[state.spits % Math.max(1, tuning.spitKinds.length)]
  state.spits++
  if (id === undefined) return
  const kind = kinds.findIndex((k) => k.id === id)
  if (kind < 0) return
  const cx = pool.x[slot]
  const cy = pool.y[slot]
  let dx = run.hagy.x - cx
  let dy = run.hagy.y - cy
  const d = Math.hypot(dx, dy)
  if (d > 1e-9) {
    dx /= d
    dy /= d
  } else {
    dx = 0
    dy = 1
  }
  const out = kinds[pool.kind[slot]].radius + kinds[kind].radius + 0.15
  const health = waveRow(run.config.crowd.waves, run.wave).health
  const scale = health > 0 ? health : 1
  const n = Math.max(0, Math.floor(tuning.spitGroup))
  for (let j = 0; j < n; j++) {
    const side = (j - (n - 1) / 2) * tuning.spitSpread
    // Across the mouth: along the perpendicular to the line to Hagy.
    const i = spawnEnemy(pool, kind, cx + dx * out - dy * side, cy + dy * out + dx * side, kinds)
    if (i < 0) return
    pool.health[i] *= scale
  }
}

/**
 * Every letter touching Hagy (centres closer than its radius and his) bursts. Returns the damage
 * they would deal (`letterDamage` if any touched, else 0); run.ts applies it like a shouter's
 * touch, unless he is protected or in Hagy Mode.
 */
export function burstLetters(run: Run): number {
  const letters = run.choir.letters
  if (letters.freeCount === letters.capacity) return 0
  const tuning = run.config.choir
  const reach = tuning.letterRadius + run.stats.hagy.radius
  const hx = run.hagy.x
  const hy = run.hagy.y
  let hit = false
  for (let i = 0; i < letters.capacity; i++) {
    if (letters.alive[i] === 0) continue
    const dx = letters.x[i] - hx
    const dy = letters.y[i] - hy
    if (dx * dx + dy * dy < reach * reach) {
      removeLetter(letters, i)
      hit = true
    }
  }
  return hit ? tuning.letterDamage : 0
}

/** How many letters are in flight. */
export function liveLetters(letters: ChoirLetters): number {
  return letters.capacity - letters.freeCount
}
