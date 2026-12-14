// Short bursts of eye candy on the street, from the sim's events: yellow-card flecks where a shouter
// is silenced, red sparks off Hagy when he's hit, a ring of gold confetti around him on a level-up,
// a bigger red-and-gold one with a warm tint for an evolution, orange embers flying out as Hagy Mode
// clears the street, and a storm of confetti with a white flash where a boss goes down (two for The
// Choir), flecks in a street object's own colours where it broke, a few green sparks rising off
// Hagy when he eats, a ring of sparks off him when he picks up a magnet, and a fountain of gold
// confetti where a mini-boss's chest lay when he opens it. The hits, Hagy Mode,
// an evolution and a boss going down also shake the screen a little.
// Looks only: nothing here touches the run, and the spread comes from `Math.random`, never the
// run's seeded rng.
//
// The particles live in fixed typed arrays made once with a free list, so a burst allocates nothing
// (no garbage-collector hitches on a cheap phone) and finding a slot costs nothing; a burst that
// finds the pool full emits what fits. Kill flecks leave PARTICLE_KILL_RESERVE slots free, so a
// thick crowd's dozens of kills a step never starve the bursts that matter. Particles are in world
// metres with a height (drawn that far up the screen), moved by the run's frame time, so they stand
// still while the run is paused or the cards are up. How many are emitted, how fast, how strong the
// tint and the shake, comes from `Effects` (quality.ts): reduced motion gives fewer, slower
// particles, a softer tint and no shake.
//
// Bursts around Hagy start on a ring outside his body, not on his face, and fly outward, and the
// pieces are a few CSS px (they are sized in metres, and the view is always 12 m across), so a
// burst never hides him or The Choir's letters for more than a blink. The tint is light and short,
// and a hit on Hagy has none: the moment he's in danger the street stays clear.
//
// `emit`, `emitEvents`, `stepParticles` and `shakeOffset` are pure apart from the pool they change
// in place, and run in plain Node; `drawParticles` touches the canvas and is checked in the dev server.

import { isFinal } from '../game/enemies.ts'
import {
  ENEMY_KINDS,
  PARTICLE_FLASH_TIME,
  PARTICLE_KILL_BURSTS,
  PARTICLE_KILL_RESERVE,
  PARTICLE_POOL,
  SHAKE_TIME,
} from '../game/tuning.ts'
import type { BossKindId, GameEvent, Ms, ObjectKindId, Vec } from '../game/types.ts'
import type { Camera } from './camera.ts'
import { CHOIR_HEAD_LIFT, CHOIR_HEAD_RADIUS } from './choir-head.ts'
import type { Effects } from './quality.ts'
import { OBJECT_COLORS } from './sprites.ts'

// ---------- Bursts ----------

export type BurstKind =
  | 'kill'
  | 'hurt'
  | 'levelUp'
  | 'evolve'
  | 'rage'
  | 'bossDown'
  | 'break'
  | 'eat'
  | 'magnet'
  | 'chest'

/** What a particle looks like: a fluttering paper bit or a shrinking spark. */
const BIT = 0
const SPARK = 1
type Shape = typeof BIT | typeof SPARK

interface BurstSpec {
  /** Particles at full quality. */
  readonly count: number
  readonly shape: Shape
  readonly colors: readonly string[]
  /** Lifetime range (ms). */
  readonly life: readonly [Ms, Ms]
  /** Speed range along the ground, outward in a random direction (m/s). */
  readonly speed: readonly [number, number]
  /** Upward speed range (m/s). */
  readonly rise: readonly [number, number]
  /** Pull down (m/s²); negative lifts. */
  readonly gravity: number
  /** Share of speed lost per second, as an exponential rate. */
  readonly drag: number
  /** Size at birth (metres) and how many times bigger at the end of its life (below 1: smaller). */
  readonly size: number
  readonly grow: number
  /** Flutter speed range each way (radians per second). */
  readonly spin: number
  /** How far out from the burst's point the particles start, in metres (clear of Hagy's body). */
  readonly from: number
  /** A tint over the street, fading over PARTICLE_FLASH_TIME, and its peak opacity; or none. */
  readonly flash: { readonly color: string; readonly peak: number } | null
  /** Screen shake at its start, in metres (it dies away over SHAKE_TIME); 0 for none. */
  readonly shake: number
  /** Leaves PARTICLE_KILL_RESERVE slots free for the others (the kill flecks). */
  readonly reserve: boolean
}

const BURSTS: Readonly<Record<BurstKind, BurstSpec>> = {
  kill: {
    count: 5,
    shape: BIT,
    colors: ['#ffd23f', '#fff3c4', '#ffffff'],
    life: [320, 560],
    speed: [1.4, 3.2],
    rise: [1.5, 3],
    gravity: 12,
    drag: 2,
    size: 0.17,
    grow: 1,
    spin: 14,
    from: 0,
    flash: null,
    shake: 0,
    reserve: true,
  },
  hurt: {
    count: 10,
    shape: SPARK,
    colors: ['#ff3b30', '#ff8a80', '#ffffff'],
    life: [260, 460],
    speed: [2.5, 5],
    rise: [0.5, 2],
    gravity: 6,
    drag: 4,
    size: 0.16,
    grow: 0.4,
    spin: 0,
    from: 0.5,
    flash: null,
    shake: 0.1,
    reserve: false,
  },
  levelUp: {
    count: 30,
    shape: BIT,
    colors: ['#ffd23f', '#7fe3ff', '#ffffff', '#b8ff6a'],
    life: [750, 1150],
    speed: [1.5, 3.8],
    rise: [3, 6],
    gravity: 8,
    drag: 1.5,
    size: 0.21,
    grow: 1,
    spin: 12,
    from: 0.8,
    flash: { color: '#ffd23f', peak: 0.14 },
    shake: 0,
    reserve: false,
  },
  evolve: {
    count: 44,
    shape: BIT,
    colors: ['#e5332a', '#ffd23f', '#ffffff', '#ff9f1c'],
    life: [900, 1400],
    speed: [2, 5.5],
    rise: [3.5, 7],
    gravity: 8,
    drag: 1.3,
    size: 0.24,
    grow: 1,
    spin: 12,
    from: 0.8,
    flash: { color: '#fff1c1', peak: 0.24 },
    shake: 0.1,
    reserve: false,
  },
  rage: {
    count: 36,
    shape: SPARK,
    colors: ['#ff7a1a', '#ffb02e', '#ff3b30', '#fff1c1'],
    life: [500, 900],
    speed: [3, 7],
    rise: [1, 3],
    gravity: 2,
    drag: 2.5,
    size: 0.2,
    grow: 0.4,
    spin: 0,
    from: 0.9,
    flash: null,
    shake: 0.18,
    reserve: false,
  },
  bossDown: {
    count: 64,
    shape: BIT,
    colors: ['#ffd23f', '#e5332a', '#ffffff', '#2f6fd6', '#7fe3ff'],
    life: [1100, 1700],
    speed: [2, 7],
    rise: [4, 8],
    gravity: 9,
    drag: 1.2,
    size: 0.26,
    grow: 1,
    spin: 12,
    from: 0.8,
    flash: { color: '#ffffff', peak: 0.28 },
    shake: 0.3,
    reserve: false,
  },
  // A street object breaking: chunky flecks in its own colours (OBJECT_COLORS; these are only for
  // a kind without any), where it stood.
  break: {
    count: 14,
    shape: BIT,
    colors: ['#e4e0d6', '#8a8f99'],
    life: [380, 650],
    speed: [1.5, 3.5],
    rise: [2, 4],
    gravity: 12,
    drag: 1.8,
    size: 0.22,
    grow: 1,
    spin: 14,
    from: 0.2,
    flash: null,
    shake: 0,
    reserve: false,
  },
  // Hagy eating: a few green sparks drifting up off him.
  eat: {
    count: 12,
    shape: SPARK,
    colors: ['#7dff8a', '#3dc25a', '#d9ffd0'],
    life: [450, 750],
    speed: [0.6, 1.6],
    rise: [1.5, 3],
    gravity: -1,
    drag: 2,
    size: 0.17,
    grow: 0.4,
    spin: 0,
    from: 0.55,
    flash: null,
    shake: 0,
    reserve: false,
  },
  // A magnet picked up: a flat ring of sparks running out from him, in the tokens' mint and the
  // magnet's red and silver.
  magnet: {
    count: 24,
    shape: SPARK,
    colors: ['#8ff5d2', '#e5332a', '#e6e8ef'],
    life: [420, 560],
    speed: [4.2, 4.8],
    rise: [0.2, 0.5],
    gravity: 1,
    drag: 1.5,
    size: 0.17,
    grow: 0.4,
    spin: 0,
    from: 0.7,
    flash: null,
    shake: 0,
    reserve: false,
  },
  // A chest opened: a fountain of gold confetti and sparkle out of where it lay (an evolution from
  // it also brings the `evolve` burst, tint and shake round Hagy; this one adds neither).
  chest: {
    count: 34,
    shape: BIT,
    colors: ['#ffd23f', '#ffb81c', '#fff1c1', '#ffffff'],
    life: [800, 1200],
    speed: [1, 3],
    rise: [4.5, 7.5],
    gravity: 10,
    drag: 1.4,
    size: 0.2,
    grow: 1,
    spin: 12,
    from: 0.3,
    flash: null,
    shake: 0,
    reserve: false,
  },
}

/** Every burst colour and every street object's, once; a particle stores its colour's place here. */
const PALETTE: readonly string[] = [
  ...new Set([...Object.values(BURSTS).flatMap((b) => b.colors), ...Object.values(OBJECT_COLORS).flat()]),
]
/** Per burst kind, its colours' places in PALETTE. */
const COLOR_INDEX: Readonly<Record<BurstKind, readonly number[]>> = Object.fromEntries(
  Object.entries(BURSTS).map(([kind, b]) => [kind, b.colors.map((c) => PALETTE.indexOf(c))]),
) as Record<BurstKind, number[]>
/** Per street object kind, its colours' places in PALETTE (a `break` burst's flecks). */
const OBJECT_COLOR_INDEX: Readonly<Record<ObjectKindId, readonly number[]>> = Object.fromEntries(
  Object.entries(OBJECT_COLORS).map(([kind, colors]) => [kind, colors.map((c) => PALETTE.indexOf(c))]),
) as Record<ObjectKindId, number[]>

/** Heights (metres) bursts start at: Hagy's middle, a shouter's chest, a boss's head. */
const HAGY_HEIGHT = 1
const KILL_HEIGHT = 0.6
/** A street object breaks from about its middle. */
const BREAK_HEIGHT = 0.6
/** A chest bursts open from its lid. */
const CHEST_HEIGHT = 0.6
const BOSS_HEIGHT: Readonly<Record<BossKindId, number>> = {
  'mini-boss': 2.6,
  'mini-boss-2': 2.6,
  uncle: 2.6,
  dj: 2.6,
  sergeant: 2.6,
  commander: 2.6,
  lifeguard: 2.6,
  matkot: 2.6,
  choir: CHOIR_HEAD_LIFT,
  // The bobblehead finals' head centre over their ground point (scene.ts `gatherLift`).
  'bride-mother': 2.45,
  chief: 2.45,
  'beach-king': 2.45,
  capo: 2.6,
  steward: 2.6,
  'stadium-boss': 2.45,
}
/** A final boss's two bursts start on The Choir's head's rim (the finals' big burst). */
const FINAL_FROM = CHOIR_HEAD_RADIUS * 0.8
/** The smallest a particle is drawn, in CSS px, so it reads on a small phone. */
const MIN_PX = 2

// ---------- The pool ----------

export interface Particles {
  readonly capacity: number
  /** 1 while slot i is in the air. */
  readonly alive: Uint8Array
  readonly shape: Uint8Array
  /** Its colour's place in the palette. */
  readonly color: Uint8Array
  readonly x: Float32Array
  readonly y: Float32Array
  /** Height above the ground (metres). */
  readonly z: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  readonly vz: Float32Array
  readonly gravity: Float32Array
  readonly drag: Float32Array
  readonly age: Float32Array
  readonly life: Float32Array
  readonly size: Float32Array
  readonly grow: Float32Array
  readonly angle: Float32Array
  readonly spin: Float32Array
  /** Free slots, as a stack: `free[0..freeCount)`. */
  readonly free: Int32Array
  freeCount: number
  /** The tint over the street: its colour, peak opacity and ms left (0: none). */
  flashColor: string
  flashPeak: number
  flashLeft: Ms
  /** The screen shake: its size at the start (metres) and ms left (0: none). */
  shakePeak: number
  shakeLeft: Ms
}

export function createParticles(capacity: number = PARTICLE_POOL): Particles {
  const free = new Int32Array(capacity)
  // Popped from the end: slot 0 first.
  for (let i = 0; i < capacity; i++) free[i] = capacity - 1 - i
  const f32 = () => new Float32Array(capacity)
  return {
    capacity,
    alive: new Uint8Array(capacity),
    shape: new Uint8Array(capacity),
    color: new Uint8Array(capacity),
    x: f32(),
    y: f32(),
    z: f32(),
    vx: f32(),
    vy: f32(),
    vz: f32(),
    gravity: f32(),
    drag: f32(),
    age: f32(),
    life: f32(),
    size: f32(),
    grow: f32(),
    angle: f32(),
    spin: f32(),
    free,
    freeCount: capacity,
    flashColor: '',
    flashPeak: 0,
    flashLeft: 0,
    shakePeak: 0,
    shakeLeft: 0,
  }
}

/** Particles in the air now. */
export function liveCount(system: Particles): number {
  return system.capacity - system.freeCount
}

/** Whether anything is still showing: a particle, the tint or the shake. */
export function busy(system: Particles): boolean {
  return system.freeCount < system.capacity || system.flashLeft > 0 || system.shakeLeft > 0
}

/** Everything gone (a new run). */
export function clearParticles(system: Particles): void {
  for (let i = 0; i < system.capacity; i++) {
    if (system.alive[i] === 1) free(system, i)
  }
  system.flashLeft = 0
  system.flashPeak = 0
  system.shakeLeft = 0
  system.shakePeak = 0
}

function free(system: Particles, i: number): void {
  system.alive[i] = 0
  system.free[system.freeCount++] = i
}

/** The particles a burst emits at these effects: its full count times their share, rounded. */
export function burstSize(kind: BurstKind, effects: Effects): number {
  return Math.round(BURSTS[kind].count * Math.max(0, effects.particles))
}

/** The screen shake a burst starts at these effects, in metres. */
export function burstShake(kind: BurstKind, effects: Effects): number {
  return BURSTS[kind].shake * Math.max(0, effects.shake)
}

/** The peak opacity of a burst's tint at these effects (0: none). */
export function burstFlash(kind: BurstKind, effects: Effects): number {
  const flash = BURSTS[kind].flash
  return flash === null ? 0 : flash.peak * Math.max(0, effects.flash)
}

/**
 * Emits a `kind` burst at ground point (`x`, `y`) and height `z` into free slots of the pool (what
 * doesn't fit is dropped; kill flecks stop at the reserve), scaled by `effects`, starting `from`
 * metres out (the kind's own by default), in `colors` (places in the palette; the kind's own by
 * default). Its tint replaces a fainter one; its shake a smaller one. `random` (0 ≤ r < 1) is for
 * the spread; it's never the run's seeded rng, so effects can't change a run.
 */
export function emit(
  system: Particles,
  kind: BurstKind,
  x: number,
  y: number,
  z: number,
  effects: Effects,
  random: () => number = Math.random,
  from: number = BURSTS[kind].from,
  colors: readonly number[] = COLOR_INDEX[kind],
): void {
  const spec = BURSTS[kind]
  const peak = burstFlash(kind, effects)
  if (peak > 0 && spec.flash !== null && peak >= flashAlpha(system)) {
    system.flashColor = spec.flash.color
    system.flashPeak = peak
    system.flashLeft = PARTICLE_FLASH_TIME
  }
  const shake = burstShake(kind, effects)
  if (shake > 0 && shake >= shakeSize(system)) {
    system.shakePeak = shake
    system.shakeLeft = SHAKE_TIME
  }

  const floor = spec.reserve ? PARTICLE_KILL_RESERVE : 0
  const pace = effects.speed
  let count = burstSize(kind, effects)
  while (count > 0 && system.freeCount > floor) {
    count--
    const i = system.free[--system.freeCount]
    const heading = random() * Math.PI * 2
    const cos = Math.cos(heading)
    const sin = Math.sin(heading)
    const speed = between(spec.speed, random()) * pace
    system.alive[i] = 1
    system.shape[i] = spec.shape
    system.color[i] = colors[Math.floor(random() * colors.length)]
    system.x[i] = x + cos * from
    system.y[i] = y + sin * from
    system.z[i] = z
    system.vx[i] = cos * speed
    system.vy[i] = sin * speed
    system.vz[i] = between(spec.rise, random()) * pace
    // Slower particles fall slower too, so they keep the same arc, just calmer.
    system.gravity[i] = spec.gravity * pace * pace
    system.drag[i] = spec.drag * pace
    system.age[i] = 0
    // Calm particles live longer, so they still travel about as far, gently.
    system.life[i] = between(spec.life, random()) / Math.max(0.5, pace)
    system.size[i] = spec.size
    system.grow[i] = spec.grow
    system.angle[i] = random() * Math.PI * 2
    system.spin[i] = (random() * 2 - 1) * spec.spin * pace
  }
}

function between([min, max]: readonly [number, number], r: number): number {
  return min + (max - min) * r
}

/** Where things are when a step's events are turned into bursts. */
export interface BurstPlaces {
  readonly hagy: Vec
}

/**
 * Emits the bursts for a step's events, in order: flecks at each of the first PARTICLE_KILL_BURSTS
 * kill places, sparks off Hagy when he's hurt, confetti round him on a level-up and (bigger) on an
 * evolution, embers as Hagy Mode starts (and as a revive brings him back), confetti where a boss went down (two bigger bursts for a
 * final, off The Choir's head), flecks in its colours where a street object broke, green sparks off Hagy when he
 * eats (not for the level-up's health filler: its cards already burst), a ring of sparks off
 * him for a magnet, and gold confetti where an opened chest lay. The rest add nothing. Allocates
 * nothing.
 */
export function emitEvents(
  system: Particles,
  events: readonly GameEvent[],
  at: BurstPlaces,
  effects: Effects,
  random: () => number = Math.random,
): void {
  const hx = at.hagy.x
  const hy = at.hagy.y
  for (const e of events) {
    switch (e.type) {
      case 'kills': {
        const n = Math.min(e.shown, PARTICLE_KILL_BURSTS)
        for (let i = 0; i < n; i++) emit(system, 'kill', e.x[i], e.y[i], KILL_HEIGHT, effects, random)
        break
      }
      case 'hurt':
        emit(system, 'hurt', hx, hy, HAGY_HEIGHT, effects, random)
        break
      case 'levelUp':
        emit(system, 'levelUp', hx, hy, HAGY_HEIGHT, effects, random)
        break
      case 'evolve':
      case 'merge':
        emit(system, 'evolve', hx, hy, HAGY_HEIGHT, effects, random)
        break
      case 'rageStart':
      case 'revive':
        emit(system, 'rage', hx, hy, HAGY_HEIGHT, effects, random)
        break
      case 'bossDown':
        if (isFinal(ENEMY_KINDS, e.boss)) {
          emit(system, 'bossDown', e.x, e.y, BOSS_HEIGHT[e.boss], effects, random, FINAL_FROM)
          emit(system, 'bossDown', e.x, e.y, BOSS_HEIGHT[e.boss], effects, random, FINAL_FROM * 0.5)
        } else {
          emit(system, 'bossDown', e.x, e.y, BOSS_HEIGHT[e.boss], effects, random)
        }
        break
      case 'objectBroken': {
        const colors = OBJECT_COLOR_INDEX[e.object] ?? COLOR_INDEX.break
        emit(system, 'break', e.x, e.y, BREAK_HEIGHT, effects, random, BURSTS.break.from, colors)
        break
      }
      case 'heal':
        if (e.from === 'food') emit(system, 'eat', hx, hy, HAGY_HEIGHT, effects, random)
        break
      case 'magnet':
        emit(system, 'magnet', hx, hy, HAGY_HEIGHT * 0.4, effects, random)
        break
      case 'chest':
        emit(system, 'chest', e.x, e.y, CHEST_HEIGHT, effects, random)
        break
      default:
        break
    }
  }
}

/**
 * Moves every live particle on by `dt`: gravity, drag, flutter; one that reaches the ground lies
 * there. A particle past its life is freed. The tint and the shake die away.
 */
export function stepParticles(system: Particles, dt: Ms): void {
  if (!(dt > 0)) return
  const s = dt / 1000
  const { alive, x, y, z, vx, vy, vz, gravity, drag, age, life, angle, spin } = system
  for (let i = 0; i < system.capacity; i++) {
    if (alive[i] === 0) continue
    age[i] += dt
    if (age[i] >= life[i]) {
      free(system, i)
      continue
    }
    vz[i] -= gravity[i] * s
    const k = Math.exp(-drag[i] * s)
    vx[i] *= k
    vy[i] *= k
    vz[i] *= k
    x[i] += vx[i] * s
    y[i] += vy[i] * s
    z[i] += vz[i] * s
    if (z[i] <= 0) {
      z[i] = 0
      vx[i] = 0
      vy[i] = 0
      vz[i] = 0
      spin[i] = 0
    }
    angle[i] += spin[i] * s
  }
  system.flashLeft = Math.max(0, system.flashLeft - dt)
  system.shakeLeft = Math.max(0, system.shakeLeft - dt)
}

/** The tint's opacity now. */
function flashAlpha(system: Particles): number {
  return system.flashLeft > 0 ? system.flashPeak * (system.flashLeft / PARTICLE_FLASH_TIME) : 0
}

/** The shake's size now, in metres. */
function shakeSize(system: Particles): number {
  return system.shakeLeft > 0 ? system.shakePeak * (system.shakeLeft / SHAKE_TIME) : 0
}

/**
 * Where the camera is pushed by the shake now, in metres, written into `out` (main adds it to the
 * point the camera follows). A quick jitter that dies away; (0, 0) with no shake.
 */
export function shakeOffset(system: Particles, out: { x: number; y: number }): { x: number; y: number } {
  const size = shakeSize(system)
  const t = system.shakeLeft
  out.x = size * Math.sin(t * 0.09)
  out.y = size * Math.cos(t * 0.131)
  return out
}

// ---------- Drawing ----------

/**
 * Every live particle in view over the scene (in CSS pixels through the camera, lifted up the
 * screen by its height), then the tint over the play column. Paper bits stay solid, flutter and
 * fade out at the end; sparks shrink and fade all along.
 */
export function drawParticles(ctx: CanvasRenderingContext2D, camera: Camera, system: Particles): void {
  const live = system.freeCount < system.capacity
  if (!live && system.flashLeft <= 0) return
  const c = camera.column
  const scale = camera.scale
  const ox = c.x + c.width / 2 - camera.centre.x * scale
  const oy = c.y + c.height / 2 - camera.centre.y * scale
  const right = c.x + c.width
  const bottom = c.y + c.height
  ctx.save()
  if (live) {
    const { alive, shape, color, x, y, z, age, life, size, grow, angle } = system
    let fill = -1
    for (let i = 0; i < system.capacity; i++) {
      if (alive[i] === 0) continue
      const t = age[i] / life[i]
      const r = Math.max(MIN_PX, size[i] * (1 + (grow[i] - 1) * t) * scale)
      const sx = ox + x[i] * scale
      const sy = oy + (y[i] - z[i]) * scale
      if (sx < c.x - r || sx > right + r || sy < c.y - r || sy > bottom + r) continue
      if (color[i] !== fill) {
        fill = color[i]
        ctx.fillStyle = PALETTE[fill]
      }
      switch (shape[i]) {
        case SPARK:
          ctx.globalAlpha = 1 - t * t
          ctx.fillRect(sx - r / 2, sy - r / 2, r, r)
          break
        default: {
          // A paper bit: its width follows the flutter, so it seems to turn in the air.
          ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3
          const w = r * Math.max(0.2, Math.abs(Math.cos(angle[i])))
          const h = r * 0.62
          ctx.fillRect(sx - w / 2, sy - h / 2, w, h)
        }
      }
    }
  }
  const tint = flashAlpha(system)
  if (tint > 0) {
    ctx.globalAlpha = tint
    ctx.fillStyle = system.flashColor
    ctx.fillRect(c.x, c.y, c.width, c.height)
  }
  ctx.restore()
}
