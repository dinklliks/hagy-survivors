// The bosses that come at set times (a place's schedule; the street's mini-boss at 2:30 and The
// Choir at 7:00). Each is announced BOSS_WARNING ahead by a `bossWarning` event (a banner), then
// appears straight up the street from Hagy, on the spawn rectangle's top edge (or its spec's
// `ahead`, The Choir forming in sight), and walks in: a boss kind in the same pool
// as the crowd (its `boss` flag keeps Hagy Mode, the "חגי" calm and "שריקת סיום" from skipping
// the fight). It is hurt like anyone, through `damageEnemy`, and drops its kind's big XP token
// when it goes down. The run remembers the slot of the last boss to arrive while it lives, for
// its health bar in the HUD, and reports its fall (`bossDown`, The Choir's from run.ts).
// Nothing here allocates per frame (an event is made once per boss).

import { spawnEnemy } from './enemies.ts'
import type { Run } from './run.ts'
import { BOSS_WARNING, STREET_BOSSES } from './tuning.ts'
import type { BossKindId, BossSpec, GameEvent, Ms } from './types.ts'

/** A place's bosses and their warning (`RunConfig.bosses`), so places can pass their own. */
export interface BossTuning {
  /** The bosses in order of arrival. */
  readonly schedule: readonly BossSpec[]
  /** How long before its arrival a boss is announced, in ms. */
  readonly warning: Ms
}

export const BOSS_TUNING: BossTuning = { schedule: STREET_BOSSES, warning: BOSS_WARNING }

/** No bosses (tests that run a long time without one). */
export const NO_BOSSES: BossTuning = { schedule: [], warning: BOSS_WARNING }

/** Where the run is in its boss schedule. */
export interface BossState {
  /** The next boss in the schedule still to come; the schedule's length once all have come. */
  next: number
  /** Whether that next boss's warning has gone out. */
  warned: boolean
  /** The pool slot of the last boss to arrive while it lives (its bar shows in the HUD), or -1. */
  slot: number
}

export function createBossState(): BossState {
  return { next: 0, warned: false, slot: -1 }
}

/**
 * The bosses' turn, after this step's hits (so a boss that went down is noticed before its slot
 * can be handed to a new shouter): a fallen boss is forgotten, with a `bossDown` event where it
 * fell; the next one's warning goes out `warning` ms before its time; at its time it appears
 * straight up the street from Hagy, on the
 * spawn rectangle's top edge (or its spec's `ahead` metres up), with its kind's full health. It
 * comes whatever the cap (the pool keeps slots above ENEMY_CAP for bosses); a pool with no free
 * slot at all tries again next step. Returns the slot of a boss that arrived this step, or -1
 * (choir.ts starts The Choir's fight from it).
 */
export function stepBosses(run: Run): number {
  const state = run.boss
  const pool = run.enemies
  const { kinds } = run.config.crowd
  if (state.slot >= 0 && (pool.alive[state.slot] === 0 || !kinds[pool.kind[state.slot]].boss)) {
    // A freed slot keeps its place and kind, so the fall is reported where it happened.
    const kind = kinds[pool.kind[state.slot]]
    if (pool.alive[state.slot] === 0 && kind.boss) {
      const event: GameEvent = {
        type: 'bossDown',
        boss: kind.id as BossKindId,
        x: pool.x[state.slot],
        y: pool.y[state.slot],
      }
      run.events.push(event)
    }
    state.slot = -1
  }

  const { schedule, warning } = run.config.bosses
  const spec = schedule[state.next]
  if (spec === undefined) return -1
  if (!state.warned && run.elapsed >= spec.at - warning) {
    state.warned = true
    const event: GameEvent = { type: 'bossWarning', boss: spec.kind, lead: Math.max(0, spec.at - run.elapsed) }
    run.events.push(event)
  }
  if (run.elapsed < spec.at) return -1
  const kind = kinds.findIndex((k) => k.id === spec.kind)
  if (kind < 0) throw new Error(`stepBosses: no kind ${spec.kind}`)
  const ahead = spec.ahead ?? run.config.crowd.spawnHeight / 2
  const slot = spawnEnemy(pool, kind, run.hagy.x, run.hagy.y - ahead, kinds)
  if (slot < 0) return -1
  state.slot = slot
  state.next++
  state.warned = false
  return slot
}

/** The boss whose bar shows (the last to arrive, while it lives), or `null`. */
export function shownBoss(run: Pick<Run, 'boss' | 'enemies' | 'config'>): BossKindId | null {
  const slot = run.boss.slot
  if (slot < 0 || run.enemies.alive[slot] === 0) return null
  const kind = run.config.crowd.kinds[run.enemies.kind[slot]]
  return kind.boss ? (kind.id as BossKindId) : null
}

/** The shown boss's health as a share of its kind's full health, 0..1; 0 with no boss shown. */
export function bossHealthShare(run: Pick<Run, 'boss' | 'enemies' | 'config'>): number {
  if (shownBoss(run) === null) return 0
  const slot = run.boss.slot
  const full = run.config.crowd.kinds[run.enemies.kind[slot]].health
  return full > 0 ? Math.min(1, Math.max(0, run.enemies.health[slot] / full)) : 0
}
