// The rage meter and Hagy Mode. Every kill outside Hagy Mode fills the meter a little; when it is
// full, Hagy Mode starts by itself (one thumb is enough, no button): every shouter in the "view"
// (a fixed rectangle around Hagy, RAGE_CLEAR_WIDTH x RAGE_CLEAR_HEIGHT, so the sim doesn't depend
// on the screen) is carded at once and drops its XP, then for RAGE_DURATION nothing hurts Hagy and
// whatever touches him is carded too. The meter is empty from the start of Hagy Mode, and kills
// during it (its own clear included) don't refill it.
//
// Bosses (a kind with `boss` set) aren't silenced: a boss in view at the start loses a fixed share
// of its full health and walks slowed for a moment (the pool's `slow`, counted down by the crowd's
// walk), so Hagy Mode never skips a boss fight. A boss touching him during Hagy Mode is harmless
// but isn't carded.
//
// A static thing a boss put down (a `fixed` kind: the DJ's speakers) in view breaks in the clear,
// counting as no kill and not as carded; touching one during Hagy Mode does nothing.
//
// The clear also marks every street object whose body reaches into the rectangle (objects.ts
// `markInRect`); they break later in the step, with no kill. Touching one during Hagy Mode does
// nothing.
//
// Every kill goes through `damageEnemy`, so the XP drops and the step's `kills` report come for free.
// Nothing here allocates per frame (the touch test's callback is made once).

import { damageEnemy, type EnemyPool } from './enemies.ts'
import { forEachNear } from './grid.ts'
import { markInRect } from './objects.ts'
import type { Run } from './run.ts'
import {
  RAGE_BOSS_SHARE,
  RAGE_BOSS_SLOW,
  RAGE_CLEAR_HEIGHT,
  RAGE_CLEAR_WIDTH,
  RAGE_DURATION,
  RAGE_PER_KILL,
} from './tuning.ts'
import type { EnemyKindTuning, GameEvent, KillsEvent, Ms } from './types.ts'

/** The rage numbers a run reads (`RunConfig.rage`), so upgrades and places can pass changed copies. */
export interface RageTuning {
  /** Share of a full meter each kill adds outside Hagy Mode. */
  readonly perKill: number
  /** How long Hagy Mode lasts after its clear, in ms. */
  readonly duration: Ms
  /** The rectangle around Hagy the clear covers, in metres. */
  readonly clearWidth: number
  readonly clearHeight: number
  /** Share of its full health a boss in view loses at the start. */
  readonly bossShare: number
  /** How long that boss walks slowed, in ms. */
  readonly bossSlow: Ms
}

export const RAGE_TUNING: RageTuning = {
  perKill: RAGE_PER_KILL,
  duration: RAGE_DURATION,
  clearWidth: RAGE_CLEAR_WIDTH,
  clearHeight: RAGE_CLEAR_HEIGHT,
  bossShare: RAGE_BOSS_SHARE,
  bossSlow: RAGE_BOSS_SLOW,
}

/** Whether Hagy Mode is on. */
export function isRaging(run: Pick<Run, 'rageLeft'>): boolean {
  return run.rageLeft > 0
}

/**
 * What the HUD's rage meter shows, 0..1: the meter as it fills; in Hagy Mode (`rageLeft` ms of
 * `duration` left) the time left, so the full bar drains as Hagy Mode runs out.
 */
export function rageMeter(rage: number, rageLeft: Ms, duration: Ms): number {
  const share = rageLeft > 0 ? (duration > 0 ? rageLeft / duration : 0) : rage
  return Math.min(1, Math.max(0, share))
}

const RAGE_END: GameEvent = { type: 'rageEnd' }

/**
 * Hagy Mode's turn in a step, after the weapons hit (`kills` holds this step's kills so far):
 * - in Hagy Mode, whatever touches him is carded (`cardTouching`), its time counts down by `ms`,
 *   and once it is out `rageEnd` is sent;
 * - otherwise the step's kills fill the meter (capped at full), and a full meter starts Hagy Mode
 *   (`startHagyMode`), the same step.
 * Hagy Mode that ends this step doesn't start again before the next one.
 */
export function stepRage(run: Run, ms: Ms, kills: KillsEvent): void {
  const tuning = run.config.rage
  if (run.rageLeft > 0) {
    cardTouching(run, kills)
    run.rageLeft = Math.max(0, run.rageLeft - ms)
    if (run.rageLeft === 0) run.events.push(RAGE_END)
    return
  }
  if (kills.count > 0) run.rage = Math.min(1, run.rage + kills.count * tuning.perKill)
  if (run.rage >= 1) startHagyMode(run, kills)
}

/**
 * Starts Hagy Mode: the meter empties, its time is set, every shouter in the clear rectangle
 * around Hagy is carded into `kills` (a boss loses its share and slows instead), every street
 * object reaching into it is marked to break, and `rageStart` is sent with how many were carded
 * (objects don't count). Returns that number.
 */
export function startHagyMode(run: Run, kills: KillsEvent): number {
  const tuning = run.config.rage
  run.rage = 0
  run.rageLeft = tuning.duration
  const cleared = clearView(run.enemies, run.config.crowd.kinds, run.hagy.x, run.hagy.y, tuning, kills)
  markInRect(run.objects, run.config.objects.kinds, run.hagy.x, run.hagy.y, tuning.clearWidth, tuning.clearHeight)
  run.events.push({ type: 'rageStart', cleared })
  return cleared
}

/**
 * Cards every live shouter whose body reaches into the `clearWidth` x `clearHeight` rectangle
 * centred on (`hx`, `hy`), in slot order, into `kills`. A boss there loses `bossShare` of its
 * kind's full health and walks slowed for `bossSlow` (a longer slow it already has is kept).
 * Returns how many were carded (bosses don't count unless the chunk finished one; a static thing
 * there breaks but doesn't count).
 */
export function clearView(
  pool: EnemyPool,
  kinds: readonly EnemyKindTuning[],
  hx: number,
  hy: number,
  tuning: RageTuning,
  kills: KillsEvent,
): number {
  const halfW = tuning.clearWidth / 2
  const halfH = tuning.clearHeight / 2
  const { x, y, alive, kind, health } = pool
  let cleared = 0
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0) continue
    const stats = kinds[kind[i]]
    const r = stats.radius
    const dx = x[i] - hx
    const dy = y[i] - hy
    if (dx > halfW + r || dx < -halfW - r || dy > halfH + r || dy < -halfH - r) continue
    if (stats.boss) {
      if (hitBoss(pool, i, stats, tuning, kills)) cleared++
    } else if (damageEnemy(pool, i, health[i], kills) && stats.fixed !== true) {
      cleared++
    }
  }
  return cleared
}

/**
 * The boss rule (Hagy Mode's clear and the "חגי" calm): boss slot `i` (of kind `stats`) loses
 * `bossShare` of its kind's full health into `kills` and walks slowed for `bossSlow` (a longer slow
 * it already has is kept). Returns true if the chunk finished it.
 */
export function hitBoss(
  pool: EnemyPool,
  i: number,
  stats: EnemyKindTuning,
  tuning: Pick<RageTuning, 'bossShare' | 'bossSlow'>,
  kills: KillsEvent,
): boolean {
  pool.slow[i] = Math.max(pool.slow[i], tuning.bossSlow)
  return damageEnemy(pool, i, stats.health * tuning.bossShare, kills)
}

// The touch test's state, set before each `forEachNear`, so the callback is made once.
let touchPool: EnemyPool | null = null
let touchKinds: readonly EnemyKindTuning[] = []
let touchKills: KillsEvent | null = null
let touchX = 0
let touchY = 0
let touchRadius = 0

function cardOne(i: number): void {
  const pool = touchPool!
  const stats = touchKinds[pool.kind[i]]
  if (stats.boss || stats.fixed === true) return
  const reach = touchRadius + stats.radius
  const dx = pool.x[i] - touchX
  const dy = pool.y[i] - touchY
  if (dx * dx + dy * dy < reach * reach) damageEnemy(pool, i, pool.health[i], touchKills!)
}

/**
 * Cards every shouter touching Hagy (centres closer than the two radii, as for his hurt), into
 * `kills`; a boss and a static thing are left alone. Reads the grid as rebuilt this step.
 */
export function cardTouching(run: Run, kills: KillsEvent): void {
  const { hagy, enemies, grid } = run
  const kinds = run.config.crowd.kinds
  let widest = 0
  for (const k of kinds) widest = Math.max(widest, k.radius)
  touchPool = enemies
  touchKinds = kinds
  touchKills = kills
  touchX = hagy.x
  touchY = hagy.y
  touchRadius = run.stats.hagy.radius
  forEachNear(grid, enemies, hagy.x, hagy.y, touchRadius + widest, cardOne)
  touchPool = null
  touchKills = null
}
