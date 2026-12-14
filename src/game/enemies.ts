// The crowd's storage: one fixed-capacity pool of typed arrays (one entry per slot) and a free
// list of empty slots. Nothing is allocated during a run: a spawn takes a slot off the free list,
// a kill puts it back, and the arrays never grow. A full pool refuses the spawn.
// Every weapon hurts a shouter through `damageEnemy`, the one path for damage and kills; a
// shouter that goes down there drops its XP as a "שקט" token into the pool's `drops` (the run's),
// and one of a kind that splits (the fans' bus) is queued for the run to bring out its group (bus.ts),
// as is an elite (events.ts), for the run to lay its small chest.
// A static thing a boss put down (a `fixed` kind: the DJ's speakers, the lifeguard's tower) goes
// down there too, but drops nothing and counts as no kill.

import {
  ELITE_QUEUE_SIZE,
  ENEMY_HIT_FLASH,
  ENEMY_KINDS,
  ENEMY_POOL_SIZE,
  KILL_PLACES_MAX,
  SPLIT_QUEUE_SIZE,
} from './tuning.ts'
import type { EnemyKindId, EnemyKindTuning, KillsEvent, Ms } from './types.ts'
import { dropXp, type XpTokens } from './xp.ts'

/**
 * The shouters, by slot. Slot `i` is in use while `alive[i]` is 1; a dead slot's other entries
 * are stale and must not be read. Loops go over `0..capacity` and skip dead slots, so the order
 * is fixed by the slots and a seeded run replays the same way.
 */
export interface EnemyPool {
  readonly capacity: number
  /** Centre of the body on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  readonly health: Float64Array
  /** Index into the kinds table (`ENEMY_KINDS`) the pool was spawned from. */
  readonly kind: Uint8Array
  /** 1 while the slot holds a live shouter. */
  readonly alive: Uint8Array
  /** ms of the white hit flash left (set by damage, drawn by the sprites). */
  readonly flash: Float64Array
  /** XP its token is worth when it goes down (its kind's, set at spawn). */
  readonly xp: Float64Array
  /** ms it still walks slowed (a boss after Hagy Mode); counted down as the crowd moves. */
  readonly slow: Float64Array
  /** ms it stands still (a boss's twist, boss-moves.ts): `moveCrowd` doesn't walk it, and counts it down. */
  readonly stun: Float64Array
  /**
   * ms of its weak moment left (a boss's twist, boss-moves.ts): the weapons' hits do
   * VULNERABLE_SCALE times their damage (hits.ts `weaponHit`); counted down as the crowd moves.
   */
  readonly vulnerable: Float64Array
  /**
   * A guard (a boss's guard ring, boss-moves.ts): the slot of the boss it guards plus one, 0 for
   * none. `moveCrowd` keeps a guard on its ring spot (`guardAngle`, `guardRadius` round the boss)
   * instead of walking it at Hagy.
   */
  readonly guard: Int16Array
  /** A guard's place on its ring, in radians (the ring's turn moves it). */
  readonly guardAngle: Float64Array
  /** A guard's ring radius round its boss's centre, in metres. */
  readonly guardRadius: Float64Array
  /**
   * 1 for a static thing (its kind's `fixed`: the DJ's speakers, boss-moves.ts): `moveCrowd` never
   * walks, pushes or moves it, and its fall through `damageEnemy` drops nothing and counts as no
   * kill. Its `guard` names the boss it belongs to (it stays where it was put), and it goes when
   * that boss does (`releaseGuards`).
   */
  readonly fixed: Uint8Array
  /**
   * A marcher's walk (a boss's marching line, boss-moves.ts), in m/s; both 0 for everyone else.
   * `moveCrowd` walks a marcher straight along it (not at Hagy, through him and the crowd, which
   * gives way), and it leaves the pool (no token, no kill) once it is past the spawn rectangle.
   */
  readonly marchX: Float64Array
  readonly marchY: Float64Array
  /**
   * Where it walks instead of at Hagy (a boss's twist: the lifeguard going back to his tower,
   * boss-moves.ts), in metres; `goX` NaN (as spawned) for Hagy. `moveCrowd` walks it there at its
   * own pace and it stops on the spot.
   */
  readonly goX: Float64Array
  readonly goY: Float64Array
  /**
   * A boss's: how many of its guards stood at the last count (boss-moves.ts). While above 0 the
   * weapons' hits do GUARDED_SCALE of their damage (hits.ts `weaponHit`).
   */
  readonly guardedBy: Uint8Array
  /** A shouting kind's (shouts.ts): ms until it may aim its next shout; counts down while it isn't winding up. */
  readonly shoutIn: Float64Array
  /** ms of its shout's wind-up left (its cone on the ground, standing still); 0 while it isn't winding up. */
  readonly shoutLeft: Float64Array
  /** Where its shout's cone points (radians), set when it aims; NaN until its first shout. */
  readonly shoutDir: Float64Array
  /** How many it splits into when it goes down (its kind's `split`; 0 for most). */
  readonly splits: Uint8Array
  /** 1 for an elite (events.ts: more health, a gold outline, a small chest where it falls); 0 as spawned. */
  readonly elite: Uint8Array
  /**
   * Splitters gone down through `damageEnemy` and not yet split, as a queue: where each fell and
   * its kind (`fallKind`), `fallCount` of them (bus.ts empties it every step). Full: the rest are lost.
   */
  readonly fallX: Float64Array
  readonly fallY: Float64Array
  readonly fallKind: Uint8Array
  fallCount: number
  /**
   * Elites gone down through `damageEnemy` whose small chest isn't laid yet, as a queue: where each
   * fell, `eliteFalls` of them (events.ts empties it every step). Full: the rest leave none.
   */
  readonly eliteX: Float64Array
  readonly eliteY: Float64Array
  eliteFalls: number
  /**
   * 1 at a kind's index once any of that kind was spawned in this pool (the album's "met",
   * game/met.ts), one entry per possible kind index (`kind` is a byte). Never cleared: a pool is one run's.
   */
  readonly spawned: Uint8Array
  /** Where a shouter that goes down drops its XP token; `null` drops nothing (a bare pool in tests). */
  readonly drops: XpTokens | null
  /** Empty slots, as a stack: `free[0..freeCount)`; the top is the next slot handed out. */
  readonly free: Int32Array
  freeCount: number
}

/** Kind indexes a pool can hold (`kind` is a byte), so `spawned` has one entry for each. */
const KIND_SLOTS = 256

/**
 * An empty pool with `capacity` slots. Slot 0 is handed out first. A shouter killed through
 * `damageEnemy` drops its XP into `drops` (the run passes its token pool).
 */
export function createEnemyPool(capacity: number = ENEMY_POOL_SIZE, drops: XpTokens | null = null): EnemyPool {
  const pool: EnemyPool = {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    health: new Float64Array(capacity),
    kind: new Uint8Array(capacity),
    alive: new Uint8Array(capacity),
    flash: new Float64Array(capacity),
    xp: new Float64Array(capacity),
    slow: new Float64Array(capacity),
    stun: new Float64Array(capacity),
    vulnerable: new Float64Array(capacity),
    guard: new Int16Array(capacity),
    guardAngle: new Float64Array(capacity),
    guardRadius: new Float64Array(capacity),
    fixed: new Uint8Array(capacity),
    marchX: new Float64Array(capacity),
    marchY: new Float64Array(capacity),
    goX: new Float64Array(capacity),
    goY: new Float64Array(capacity),
    guardedBy: new Uint8Array(capacity),
    shoutIn: new Float64Array(capacity),
    shoutLeft: new Float64Array(capacity),
    shoutDir: new Float64Array(capacity),
    splits: new Uint8Array(capacity),
    elite: new Uint8Array(capacity),
    fallX: new Float64Array(SPLIT_QUEUE_SIZE),
    fallY: new Float64Array(SPLIT_QUEUE_SIZE),
    fallKind: new Uint8Array(SPLIT_QUEUE_SIZE),
    fallCount: 0,
    eliteX: new Float64Array(ELITE_QUEUE_SIZE),
    eliteY: new Float64Array(ELITE_QUEUE_SIZE),
    eliteFalls: 0,
    spawned: new Uint8Array(KIND_SLOTS),
    drops,
    free: new Int32Array(capacity),
    freeCount: 0,
  }
  clearEnemies(pool)
  return pool
}

/** Empties every slot (and the split and elite queues), keeping the arrays. */
export function clearEnemies(pool: EnemyPool): void {
  pool.alive.fill(0)
  pool.fallCount = 0
  pool.eliteFalls = 0
  // Highest slot at the bottom of the stack, so slots are handed out 0, 1, 2, ...
  for (let k = 0; k < pool.capacity; k++) pool.free[k] = pool.capacity - 1 - k
  pool.freeCount = pool.capacity
}

/**
 * Puts a shouter of kind `kind` (its place in `kinds`) at (`x`, `y`) with the kind's full health
 * (a shouting kind's first shout a whole `every` away). Returns its slot, or -1 when the pool is full (the spawn is dropped; the pool never grows).
 */
export function spawnEnemy(
  pool: EnemyPool,
  kind: number,
  x: number,
  y: number,
  kinds: readonly EnemyKindTuning[] = ENEMY_KINDS,
): number {
  if (pool.freeCount === 0) return -1
  const stats = kinds[kind]
  if (stats === undefined) throw new Error(`spawnEnemy: no kind ${kind}`)
  const i = pool.free[--pool.freeCount]
  pool.alive[i] = 1
  pool.kind[i] = kind
  pool.x[i] = x
  pool.y[i] = y
  pool.health[i] = stats.health
  pool.flash[i] = 0
  pool.xp[i] = stats.xp
  pool.slow[i] = 0
  pool.stun[i] = 0
  pool.vulnerable[i] = 0
  pool.guard[i] = 0
  pool.guardAngle[i] = 0
  pool.guardRadius[i] = 0
  pool.fixed[i] = stats.fixed === true ? 1 : 0
  pool.marchX[i] = 0
  pool.marchY[i] = 0
  pool.goX[i] = NaN
  pool.goY[i] = NaN
  pool.guardedBy[i] = 0
  pool.shoutIn[i] = stats.shout?.every ?? 0
  pool.shoutLeft[i] = 0
  pool.shoutDir[i] = NaN
  pool.splits[i] = stats.split?.count ?? 0
  pool.elite[i] = 0
  pool.spawned[kind] = 1
  return i
}

/**
 * Frees slot `i`, so the next spawn reuses it. Returns false (and changes nothing) for a slot
 * that is already free or out of range, so two hits killing one shouter in a frame free it once.
 */
export function killEnemy(pool: EnemyPool, i: number): boolean {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0) return false
  pool.alive[i] = 0
  pool.free[pool.freeCount++] = i
  return true
}

/**
 * The boss in slot `boss` is gone (or forgotten): every guard of its ring goes back to the crowd
 * (walking at Hagy as usual), every static thing it put down (`fixed`: the DJ's speakers) leaves
 * the pool with no XP and no kill, and the slot guards nothing. Scans the pool: call it once per
 * fall, never per frame.
 */
export function releaseGuards(pool: EnemyPool, boss: number): void {
  const mark = boss + 1
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.guard[i] !== mark) continue
    pool.guard[i] = 0
    if (pool.fixed[i] === 1) killEnemy(pool, i)
  }
  pool.guardedBy[boss] = 0
}

/** How many shouters are alive. */
export function liveCount(pool: EnemyPool): number {
  return pool.capacity - pool.freeCount
}

/** The kind's place in `kinds`, for spawning by name. Throws for a kind the table lacks. */
export function kindIndex(id: EnemyKindId, kinds: readonly EnemyKindTuning[] = ENEMY_KINDS): number {
  const i = kinds.findIndex((k) => k.id === id)
  if (i < 0) throw new Error(`kindIndex: no kind ${id}`)
  return i
}

/**
 * Whether a kind is a final boss (`EnemyKindTuning.final`): by its place in `kinds` (a pool slot's
 * `kind`) or by its id. An id the table lacks is not final.
 */
export function isFinal(kinds: readonly EnemyKindTuning[], kindIndexOrId: number | EnemyKindId): boolean {
  const kind = typeof kindIndexOrId === 'number' ? kinds[kindIndexOrId] : kinds.find((k) => k.id === kindIndexOrId)
  return kind?.final === true
}

// ---------- Damage and kills ----------

/** An empty kills report with room for `places` kill places. A run makes one and reuses it. */
export function createKillsEvent(places: number = KILL_PLACES_MAX): KillsEvent {
  return { type: 'kills', count: 0, shown: 0, x: new Float64Array(places), y: new Float64Array(places) }
}

/** Empties the report for a new step, keeping its arrays. */
export function clearKills(kills: KillsEvent): void {
  kills.count = 0
  kills.shown = 0
}

/**
 * The one way anything hurts a shouter: slot `i` loses `amount` health and shows its white flash
 * for `flash` ms. At 0 health it goes down: its slot is freed, it drops its XP token where it fell
 * (into the pool's `drops`), `kills` counts it and, while there is room, keeps where it fell; a
 * kind that splits joins the split queue (`fallCount`), while it has room, and so does an elite
 * the elite queue (`eliteFalls`). A static thing
 * (`fixed`) only leaves: no token and no kill. Returns true only for
 * the hit that killed it; a free slot (killed earlier this step) or a hit of 0 or less changes
 * nothing and returns false.
 */
export function damageEnemy(
  pool: EnemyPool,
  i: number,
  amount: number,
  kills: KillsEvent,
  flash: Ms = ENEMY_HIT_FLASH,
): boolean {
  if (i < 0 || i >= pool.capacity || pool.alive[i] === 0 || !(amount > 0)) return false
  pool.flash[i] = flash
  pool.health[i] -= amount
  if (pool.health[i] > 0) return false
  pool.health[i] = 0
  killEnemy(pool, i)
  if (pool.fixed[i] === 1) return true
  if (pool.drops !== null) dropXp(pool.drops, pool.x[i], pool.y[i], pool.xp[i])
  if (pool.splits[i] > 0 && pool.fallCount < pool.fallX.length) {
    pool.fallX[pool.fallCount] = pool.x[i]
    pool.fallY[pool.fallCount] = pool.y[i]
    pool.fallKind[pool.fallCount] = pool.kind[i]
    pool.fallCount++
  }
  if (pool.elite[i] === 1 && pool.eliteFalls < pool.eliteX.length) {
    pool.eliteX[pool.eliteFalls] = pool.x[i]
    pool.eliteY[pool.eliteFalls] = pool.y[i]
    pool.eliteFalls++
  }
  if (kills.shown < kills.x.length) {
    kills.x[kills.shown] = pool.x[i]
    kills.y[kills.shown] = pool.y[i]
    kills.shown++
  }
  kills.count++
  return true
}

/** Counts every live shouter's hit flash down by `dt` ms (to 0). */
export function fadeFlashes(pool: EnemyPool, dt: Ms): void {
  const { flash, alive } = pool
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 1 && flash[i] > 0) flash[i] = Math.max(0, flash[i] - dt)
  }
}
