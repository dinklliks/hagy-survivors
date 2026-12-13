// The mini-bosses' signature attacks and their twists (the "how to beat it" weak moments). Each
// boss kind may have one twist (`RunConfig.bosses.moves`, by kind; tuning.ts `BOSS_MOVES`), whose
// move is stepped here for every tracked boss of that kind, right after the bosses' turn
// (bosses.ts `stepBosses`, which clears a slot's state when a boss arrives there and when it is
// forgotten, so a boss that falls mid-move leaves nothing for the slot's next shouter).
//
// A tracked boss's move keeps its state in `run.boss`, one entry per pool slot: `move` (0 between
// moves), `phase`, `timer`, and an aim (`tx`, `ty`). What a move does is its own step (`MOVE_STEPS`,
// filled by the twists); this file gives them the shared parts:
// - `announceMove`: a `bossMove` event for the warning effects and sounds (one per attack);
// - `hitHagyBy`: an attack that catches Hagy counts toward his hurt this step, in run.ts
//   `hurtHagy`'s hardest-hit choice (his usual protection, nothing in Hagy Mode), as shouts and
//   letters do;
// - `stunBoss`: the boss stands still for a while (the pool's `stun`: `moveCrowd` doesn't walk it);
// - `exposeBoss`: its weak moment (the pool's `vulnerable`: the weapons' hits do double damage,
//   hits.ts `weaponHit`; Hagy Mode's chunk doesn't), with a `bossExposed` event.
// Moves never run during the "חגי" calm (their timers wait too). Bosses still fall to plain damage:
// a twist is a bonus, never required. Nothing here allocates per frame (an event is made per move).

import type { Run } from './run.ts'
import type { BossKindId, BossMoveId, BossMoves, BossMoveTuning, GameEvent, Ms } from './types.ts'

/** No twists: every boss only walks at Hagy (tests, and today's fights). */
export const NO_MOVES: BossMoves = {}

/** One move's turn for `ms` for the boss in pool slot `i`, of a kind whose twist is `tuning`. */
export type MoveStep = (run: Run, i: number, tuning: BossMoveTuning, ms: Ms) => void

/** Each move's step. The twists (tasks 2.6–2.9) add theirs; a move without one does nothing. */
const MOVE_STEPS: { readonly [K in BossMoveId]?: MoveStep } = {}

/**
 * The bosses' moves for `ms`, after `stepBosses` (so every tracked slot holds a live boss): each
 * tracked boss whose kind has a twist in `run.config.bosses.moves` takes its move's step, in slot
 * order. Nothing happens during the "חגי" calm.
 */
export function stepBossMoves(run: Run, ms: Ms): void {
  const state = run.boss
  const moves = run.config.bosses.moves
  if (state.tracked === 0 || moves === undefined || run.hagiLeft > 0 || !(ms > 0)) return
  const pool = run.enemies
  const { kinds } = run.config.crowd
  for (let i = 0; i < state.arrival.length; i++) {
    if (state.arrival[i] === 0 || pool.alive[i] === 0) continue
    const kind = kinds[pool.kind[i]]
    if (!kind.boss) continue
    const tuning = moves[kind.id as BossKindId]
    if (tuning === undefined) continue
    MOVE_STEPS[tuning.move]?.(run, i, tuning, ms)
  }
}

/** The boss kind in pool slot `i`. */
function bossAt(run: Run, i: number): BossKindId {
  return run.config.crowd.kinds[run.enemies.kind[i]].id as BossKindId
}

/** The boss in slot `i` makes `move`, aimed at (`x`, `y`): a `bossMove` event (one per attack). */
export function announceMove(run: Run, i: number, move: BossMoveId, x: number, y: number): void {
  const event: GameEvent = { type: 'bossMove', boss: bossAt(run, i), move, x, y }
  run.events.push(event)
}

/** A boss's attack caught Hagy for `damage`: it counts toward his hurt (the hardest hit wins). */
export function hitHagyBy(run: Run, damage: number): void {
  if (damage > run.boss.hurt) run.boss.hurt = damage
}

/**
 * The most damage a boss's move dealt Hagy since the last look, and forgets it (run.ts `hurtHagy`
 * takes it every time it runs, whether or not it can hurt him then).
 */
export function takeBossHurt(run: Run): number {
  const hurt = run.boss.hurt
  run.boss.hurt = 0
  return hurt
}

/** The boss in slot `i` stands still for `ms` (a longer stun it already has is kept). */
export function stunBoss(run: Run, i: number, ms: Ms): void {
  run.enemies.stun[i] = Math.max(run.enemies.stun[i], ms)
}

/**
 * The boss in slot `i` is exposed for `ms`: the weapons' hits on it do double damage (a longer
 * weak moment it already has is kept). Sends `bossExposed`.
 */
export function exposeBoss(run: Run, i: number, ms: Ms): void {
  run.enemies.vulnerable[i] = Math.max(run.enemies.vulnerable[i], ms)
  const event: GameEvent = { type: 'bossExposed', boss: bossAt(run, i) }
  run.events.push(event)
}
