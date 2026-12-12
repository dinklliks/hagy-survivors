// XP: the "שקט" tokens a silenced shouter drops, picking them up, and the level curve.
//
// Tokens live in one fixed-capacity pool of typed arrays with a free list, like the crowd's, so a
// run allocates none. When the pool is full, a new drop folds its XP into the oldest token on the
// street (which then grows), so no XP is ever lost and the pool never grows. A token lies still
// until Hagy comes within the pickup radius; then it flies at him, speeding up past his top speed,
// and its XP is his once it reaches his body. The curve gives the XP from one level to the next:
// a level every 20–25 s in the first two minutes (against the crowd's spawns), slower after.

import {
  XP_EARLY_LEVELS,
  XP_EARLY_STEP,
  XP_FIRST_LEVEL,
  XP_FLY_ACCEL,
  XP_FLY_MAX_SPEED,
  XP_FLY_SPEED,
  XP_LATE_STEP,
  XP_PICKUP_RADIUS,
  XP_TOKEN_POOL_SIZE,
} from './tuning.ts'
import type { Ms } from './types.ts'

/** The XP numbers a run reads, so upgrades can pass changed copies (`RunConfig.xp`). */
export interface XpTuning {
  /** A resting token starts flying at Hagy once its centre is this close to his, in metres. */
  readonly pickupRadius: number
  /** A token's speed when it starts flying, in m/s. */
  readonly flySpeed: number
  /** How fast a flying token speeds up, in m/s². */
  readonly flyAccel: number
  /** A flying token's top speed, in m/s: well above Hagy's, so it always catches him. */
  readonly flyMaxSpeed: number
  /** XP from level 1 to level 2. */
  readonly first: number
  /** What each early level adds to the next one's cost... */
  readonly earlyStep: number
  /** ...up to this level (the first two minutes); */
  readonly earlyLevels: number
  /** after it, each level adds this much more (slower levels). */
  readonly lateStep: number
}

export const XP_TUNING: XpTuning = {
  pickupRadius: XP_PICKUP_RADIUS,
  flySpeed: XP_FLY_SPEED,
  flyAccel: XP_FLY_ACCEL,
  flyMaxSpeed: XP_FLY_MAX_SPEED,
  first: XP_FIRST_LEVEL,
  earlyStep: XP_EARLY_STEP,
  earlyLevels: XP_EARLY_LEVELS,
  lateStep: XP_LATE_STEP,
}

// ---------- The tokens ----------

/**
 * The tokens, by slot. Slot `i` is in use while `alive[i]` is 1; a free slot's other entries are
 * stale. Loops go over `0..capacity` in slot order, so a seeded run replays the same way.
 */
export interface XpTokens {
  readonly capacity: number
  /** Where it lies (or flies), on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** XP it is worth (grows when a drop folds into it). */
  readonly value: Float64Array
  /** 0 while it lies still; once it flies at Hagy, its speed in m/s (it never stops again). */
  readonly speed: Float64Array
  /** When it was dropped, as a count of drops: the lowest live one is the oldest. */
  readonly order: Float64Array
  readonly alive: Uint8Array
  /** Empty slots, as a stack: `free[0..freeCount)`; the top is the next slot handed out. */
  readonly free: Int32Array
  freeCount: number
  /** The next drop's `order`. */
  drops: number
}

/** An empty pool with `capacity` slots. Slot 0 is handed out first. */
export function createXpTokens(capacity: number = XP_TOKEN_POOL_SIZE): XpTokens {
  const tokens: XpTokens = {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    value: new Float64Array(capacity),
    speed: new Float64Array(capacity),
    order: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    free: new Int32Array(capacity),
    freeCount: 0,
    drops: 0,
  }
  clearXpTokens(tokens)
  return tokens
}

/** Empties every slot, keeping the arrays. */
export function clearXpTokens(tokens: XpTokens): void {
  tokens.alive.fill(0)
  for (let k = 0; k < tokens.capacity; k++) tokens.free[k] = tokens.capacity - 1 - k
  tokens.freeCount = tokens.capacity
  tokens.drops = 0
}

/** How many tokens lie (or fly) on the street. */
export function liveTokens(tokens: XpTokens): number {
  return tokens.capacity - tokens.freeCount
}

/** The slot of the oldest live token (the earliest drop), or -1 when there is none. */
export function oldestToken(tokens: XpTokens): number {
  let best = -1
  let bestOrder = Infinity
  for (let i = 0; i < tokens.capacity; i++) {
    if (tokens.alive[i] === 1 && tokens.order[i] < bestOrder) {
      best = i
      bestOrder = tokens.order[i]
    }
  }
  return best
}

/**
 * Drops a token worth `value` XP at (`x`, `y`), resting. When the pool is full, the XP folds into
 * the oldest token instead (it keeps its place and its age, so later drops keep folding into it).
 * Returns the slot that holds the XP, or -1 for a value of 0 or less (nothing dropped).
 */
export function dropXp(tokens: XpTokens, x: number, y: number, value: number): number {
  if (!(value > 0)) return -1
  if (tokens.freeCount === 0) {
    const oldest = oldestToken(tokens)
    if (oldest >= 0) tokens.value[oldest] += value
    return oldest
  }
  const i = tokens.free[--tokens.freeCount]
  tokens.alive[i] = 1
  tokens.x[i] = x
  tokens.y[i] = y
  tokens.value[i] = value
  tokens.speed[i] = 0
  tokens.order[i] = tokens.drops++
  return i
}

function removeToken(tokens: XpTokens, i: number): void {
  tokens.alive[i] = 0
  tokens.free[tokens.freeCount++] = i
}

/**
 * Moves the tokens for `dt` ms toward Hagy at (`hx`, `hy`) and returns the XP he picked up. A
 * resting token within `pickupRadius` of his centre starts flying at `flySpeed`; a flying one
 * speeds up by `flyAccel` (to `flyMaxSpeed`) and moves straight at him. One that reaches
 * `collectRadius` of his centre this step (his body) is picked up and its slot freed.
 */
export function stepXpTokens(
  tokens: XpTokens,
  hx: number,
  hy: number,
  collectRadius: number,
  dt: Ms,
  tuning: XpTuning = XP_TUNING,
): number {
  if (tokens.freeCount === tokens.capacity) return 0
  const seconds = Math.max(0, dt) / 1000
  const pickup2 = tuning.pickupRadius * tuning.pickupRadius
  const { x, y, speed, alive } = tokens
  let got = 0
  for (let i = 0; i < tokens.capacity; i++) {
    if (alive[i] === 0) continue
    const dx = hx - x[i]
    const dy = hy - y[i]
    const d2 = dx * dx + dy * dy
    if (speed[i] === 0) {
      if (d2 > pickup2) continue
      speed[i] = Math.max(1e-6, tuning.flySpeed)
    } else {
      speed[i] = Math.min(tuning.flyMaxSpeed, speed[i] + tuning.flyAccel * seconds)
    }
    const d = Math.sqrt(d2)
    const move = speed[i] * seconds
    if (d - move <= collectRadius) {
      got += tokens.value[i]
      removeToken(tokens, i)
      continue
    }
    x[i] += (dx / d) * move
    y[i] += (dy / d) * move
  }
  return got
}

/**
 * The XP vacuum: every resting token starts flying at Hagy (wherever it lies), so the next steps
 * bring all the XP on the street to him. Tokens already flying keep their speed.
 */
export function vacuumXp(tokens: XpTokens, tuning: XpTuning = XP_TUNING): void {
  for (let i = 0; i < tokens.capacity; i++) {
    if (tokens.alive[i] === 1 && tokens.speed[i] === 0) tokens.speed[i] = Math.max(1e-6, tuning.flySpeed)
  }
}

// ---------- Levels ----------

/**
 * XP from `level` to the next one. Early levels cost `first`, then `earlyStep` more each, up to
 * `earlyLevels`; every level after adds `lateStep` more, so the pace slows after the first minutes.
 * Never below 1.
 */
export function xpToNext(level: number, tuning: XpTuning = XP_TUNING): number {
  const l = Math.max(1, Math.floor(level))
  const early = Math.min(l, tuning.earlyLevels) - 1
  const late = Math.max(0, l - tuning.earlyLevels)
  // At least 1, so a changed copy can never make a level free (a level-up after every pick, forever).
  return Math.max(1, tuning.first + tuning.earlyStep * early + tuning.lateStep * late)
}

/** A level and the XP gathered toward the next one (the run holds these). */
export interface LevelProgress {
  level: number
  /**
   * XP toward the next level: below `xpToNext(level)`, except while a level-up waits for its
   * choice, when it may already cover the next level too (that one opens right after the pick).
   */
  xp: number
}

/**
 * Goes up one level if the XP gathered covers it (the rest carries over). Returns whether it did.
 * One level at a time, so every level gets its own choice; call again after the pick.
 */
export function levelUp(progress: LevelProgress, tuning: XpTuning = XP_TUNING): boolean {
  const need = xpToNext(progress.level, tuning)
  if (!(progress.xp >= need)) return false
  progress.xp -= need
  progress.level++
  return true
}

/**
 * Adds `amount` XP to `progress` and goes up at most one level (`levelUp`); XP that covers more
 * levels waits in `xp` for the next `levelUp`. Returns whether it went up a level.
 */
export function gainXp(progress: LevelProgress, amount: number, tuning: XpTuning = XP_TUNING): boolean {
  if (!(amount > 0)) return false
  progress.xp += amount
  return levelUp(progress, tuning)
}
