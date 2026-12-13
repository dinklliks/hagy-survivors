// The bosses that come at set times (a place's schedule; the street's mini-bosses at 2:30 and
// 5:00 and The Choir at 7:00). Each is announced BOSS_WARNING ahead by a `bossWarning` event (a banner), then
// appears straight up the street from Hagy, on the spawn rectangle's top edge (or its spec's
// `ahead`, The Choir forming in sight), and walks in: a boss kind in the same pool
// as the crowd (its `boss` flag keeps Hagy Mode, the "חגי" calm and "שריקת סיום" from skipping
// the fight). It is hurt like anyone, through `damageEnemy`, and drops its kind's big XP token
// when it goes down, and every boss but a final (`final`, The Choir) leaves a chest where it fell
// (loot.ts, chest.ts).
// The run tracks every live boss by its pool slot (one arrival number per
// slot), reports each one's fall (`bossDown`, The Choir's from run.ts), and shows one bar in the
// HUD: the latest arrival still alive. In extra time (places.ts `extraConfig`) the schedule is the
// place's mini-bosses only and it comes round again every `repeat` (`bossTime`), with no end.
// Nothing here allocates per frame (an event is made once per boss).

import { createBossWaves, type BossWaves } from './boss-moves.ts'
import { releaseGuards, spawnEnemy } from './enemies.ts'
import { LOOT_CHEST, placeLoot } from './loot.ts'
import type { Run } from './run.ts'
import { BOSS_MOVES, BOSS_WARNING, ENEMY_POOL_SIZE, STREET_BOSSES } from './tuning.ts'
import type { BossKindId, BossMoves, BossSpec, GameEvent, Ms } from './types.ts'

/** A place's bosses and their warning (`RunConfig.bosses`), so places can pass their own. */
export interface BossTuning {
  /** The bosses in order of arrival. */
  readonly schedule: readonly BossSpec[]
  /** How long before its arrival a boss is announced, in ms. */
  readonly warning: Ms
  /**
   * Extra time: the whole schedule comes again this long after each time round, in ms (arrival n
   * is spec n mod length at its `at` plus `repeat` × the rounds before). Unset or 0: once.
   */
  readonly repeat?: Ms
  /** The bosses' twists by kind (boss-moves.ts). Unset: none, as `NO_MOVES`. */
  readonly moves?: BossMoves
}

export const BOSS_TUNING: BossTuning = { schedule: STREET_BOSSES, warning: BOSS_WARNING, moves: BOSS_MOVES }

/** No bosses (tests that run a long time without one). */
export const NO_BOSSES: BossTuning = { schedule: [], warning: BOSS_WARNING }

/** Where the run is in its boss schedule. */
export interface BossState {
  /** The next boss in the schedule still to come; the schedule's length once all have come. */
  next: number
  /** Whether that next boss's warning has gone out. */
  warned: boolean
  /**
   * The boss whose bar shows in the HUD: the pool slot of the latest arrival still alive, or -1.
   */
  slot: number
  /**
   * One entry per pool slot: 0 when no boss is tracked there, otherwise the boss's arrival number
   * (its place in the schedule plus one, so a later arrival has a bigger number).
   */
  readonly arrival: Int32Array
  /** How many slots of `arrival` are not 0 (so a run with no boss up skips the scan). */
  tracked: number
  // Each tracked boss's twist (boss-moves.ts), one entry per pool slot, all 0 for an untracked slot
  // (cleared when a boss arrives there and when it is forgotten).
  /** 0 between moves; otherwise which of its kind's moves is under way (the move's own numbering, from 1). */
  readonly move: Uint8Array
  /** Where the move under way is (the move's own numbering). */
  readonly phase: Uint8Array
  /** ms left: until its next move between moves (its kind's `first` at arrival), else in this phase. */
  readonly timer: Float64Array
  /** The move's aim on the ground, in metres (where its warning shows). */
  readonly tx: Float64Array
  readonly ty: Float64Array
  /** A second countdown, in ms, for a twist with two (the lifeguard's next climb, besides his throws). */
  readonly clock: Float64Array
  /**
   * The most damage a boss's move dealt Hagy since his hurt last looked (run.ts `hurtHagy` takes it
   * into its hardest-hit choice and sets it back to 0).
   */
  hurt: number
  /**
   * The bosses' waves in flight (boss-moves.ts: the DJ's beat waves, the commander's circles, the
   * lifeguard's ring, the matkot ball); the waves and circles outlive a fallen boss.
   */
  readonly waves: BossWaves
}

/** `capacity`: the enemy pool's slot count. */
export function createBossState(capacity: number = ENEMY_POOL_SIZE): BossState {
  return {
    next: 0,
    warned: false,
    slot: -1,
    arrival: new Int32Array(capacity),
    tracked: 0,
    move: new Uint8Array(capacity),
    phase: new Uint8Array(capacity),
    timer: new Float64Array(capacity),
    tx: new Float64Array(capacity),
    ty: new Float64Array(capacity),
    clock: new Float64Array(capacity),
    hurt: 0,
    waves: createBossWaves(),
  }
}

/** Clears slot `i`'s twist state: no move under way, its timer at `timer`. */
function resetMove(state: BossState, i: number, timer: Ms): void {
  state.move[i] = 0
  state.phase[i] = 0
  state.timer[i] = timer
  state.tx[i] = 0
  state.ty[i] = 0
  state.clock[i] = 0
}

/**
 * When arrival `n` (from 0) of `tuning` comes, in run time; `Infinity` when there is none (past
 * the schedule's end without a `repeat`, or an empty schedule).
 */
export function bossTime(tuning: BossTuning, n: number): Ms {
  const count = tuning.schedule.length
  if (count === 0 || n < 0) return Infinity
  const repeat = tuning.repeat ?? 0
  if (n >= count && !(repeat > 0)) return Infinity
  return tuning.schedule[n % count].at + Math.floor(n / count) * repeat
}

/** The tracked slot with the biggest arrival number (the latest arrival still up), or -1. */
function latestBoss(state: BossState): number {
  let best = -1
  for (let i = 0; i < state.arrival.length; i++) {
    if (state.arrival[i] > 0 && (best < 0 || state.arrival[i] > state.arrival[best])) best = i
  }
  return best
}

/**
 * The bosses' turn, after this step's hits (so a boss that went down is noticed before its slot
 * can be handed to a new shouter): every tracked boss found dead is forgotten, with a `bossDown`
 * event where it fell, in slot order, counted in `run.bossesBeaten`, and a chest laid there (none for The Choir, whose fall ends
 * the run before this turn; checked by kind all the same), its twist's state cleared with it; if the shown one went, the bar moves to the latest arrival
 * still up. The next one's warning goes out `warning` ms before its time; at its time it appears
 * straight up the street from Hagy, on the
 * spawn rectangle's top edge (or its spec's `ahead` metres up), with its kind's full health (and
 * its twist's first move its kind's `first` away). It
 * comes whatever the cap (the pool keeps slots above ENEMY_CAP for bosses); a pool with no free
 * slot at all tries again next step. Returns the slot of a boss that arrived this step, or -1
 * (choir.ts starts The Choir's fight from it).
 */
export function stepBosses(run: Run): number {
  const state = run.boss
  const pool = run.enemies
  const { kinds } = run.config.crowd
  if (state.tracked > 0) {
    let gone = false
    for (let i = 0; i < state.arrival.length; i++) {
      if (state.arrival[i] === 0) continue
      const kind = kinds[pool.kind[i]]
      if (pool.alive[i] === 1 && kind.boss) continue
      // A freed slot keeps its place and kind, so the fall is reported where it happened. A slot
      // that already holds a shouter is only forgotten (stepBosses runs before this step's spawn,
      // so in a run that only happens when something else spawned into it first).
      if (pool.alive[i] === 0 && kind.boss) {
        const event: GameEvent = { type: 'bossDown', boss: kind.id as BossKindId, x: pool.x[i], y: pool.y[i] }
        run.events.push(event)
        run.bossesBeaten++
        if (!kind.final) placeLoot(run.loot, pool.x[i], pool.y[i], LOOT_CHEST, 0, run.config.loot)
      }
      state.arrival[i] = 0
      state.tracked--
      // A move it was in the middle of goes with it, and its guard ring goes back to the crowd.
      resetMove(state, i, 0)
      releaseGuards(pool, i)
      gone = true
    }
    if (gone) state.slot = latestBoss(state)
  }

  const tuning = run.config.bosses
  const at = bossTime(tuning, state.next)
  if (at === Infinity) return -1
  const spec = tuning.schedule[state.next % tuning.schedule.length]
  if (!state.warned && run.elapsed >= at - tuning.warning) {
    state.warned = true
    const event: GameEvent = { type: 'bossWarning', boss: spec.kind, lead: Math.max(0, at - run.elapsed) }
    run.events.push(event)
  }
  if (run.elapsed < at) return -1
  const kind = kinds.findIndex((k) => k.id === spec.kind)
  if (kind < 0) throw new Error(`stepBosses: no kind ${spec.kind}`)
  const ahead = spec.ahead ?? run.config.crowd.spawnHeight / 2
  const slot = spawnEnemy(pool, kind, run.hagy.x, run.hagy.y - ahead, kinds)
  if (slot < 0) return -1
  state.next++
  state.arrival[slot] = state.next
  state.tracked++
  resetMove(state, slot, tuning.moves?.[spec.kind]?.first ?? 0)
  state.slot = slot
  state.warned = false
  return slot
}

/** The boss whose bar shows (the latest arrival still alive), or `null`. */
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
