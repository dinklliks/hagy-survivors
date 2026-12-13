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
//
// The street's two twists:
// - ראש הצועקים's `cone`: a megaphone person's shout at his size. Once due, with Hagy in reach, he
//   stands and aims (the pool's `shoutLeft`/`shoutDir`, so `moveCrowd` holds him and scene.ts draws
//   the cone as it does the megaphone people's), then it goes off (shouts.ts `inCone`) and he stands
//   stunned and exposed.
// - יו"ר האוהדים's `fan-ring`: he calls fans onto a ring round him (the pool's `guard`, kept on
//   their turning spots by `moveCrowd`). While any stands he is covered (`guardedBy`: the weapons do
//   GUARDED_SCALE of their damage); the last one down exposes him. A new ring only once none stands
//   and his weak moment is over.

import { spawnEnemy } from './enemies.ts'
import type { Run } from './run.ts'
import { inCone } from './shouts.ts'
import type {
  BossKindId,
  BossMoveId,
  BossMoves,
  BossMoveTuning,
  ConeMoveTuning,
  FanRingMoveTuning,
  GameEvent,
  Ms,
} from './types.ts'

/** No twists: every boss only walks at Hagy (tests, and today's fights). */
export const NO_MOVES: BossMoves = {}

/** One move's turn for `ms` for the boss in pool slot `i`, of a kind whose twist is `tuning`. */
export type MoveStep<T extends BossMoveTuning = BossMoveTuning> = (run: Run, i: number, tuning: T, ms: Ms) => void

/** Each move's step. The twists (tasks 2.6–2.9) add theirs; a move without one does nothing. */
const MOVE_STEPS: { readonly [K in BossMoveId]?: MoveStep<Extract<BossMoveTuning, { move: K }>> } = {
  cone: stepCone,
  'fan-ring': stepFanRing,
}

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
    // Each table entry takes its own move's tuning, and `tuning.move` picks the entry.
    const moveStep = MOVE_STEPS[tuning.move] as MoveStep | undefined
    moveStep?.(run, i, tuning, ms)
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

// ---------- The street's twists ----------

/**
 * ראש הצועקים's wide shout. Between moves (`move` 0) his timer counts down; once it is out and
 * Hagy (any part of him) is within `range`, he aims at him and winds up (`move` 1): standing still
 * (`shoutLeft`) with the cone along `shoutDir`, a `bossMove` event at Hagy. As the wind-up ends the
 * shout goes off: Hagy inside the cone takes `damage` (toward his hurt), and the head shouter is
 * stunned and exposed for `stun` ms; the next is `every` away.
 */
function stepCone(run: Run, i: number, tuning: ConeMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const hx = run.hagy.x
  const hy = run.hagy.y
  const hr = run.stats.hagy.radius
  if (state.move[i] === 0) {
    state.timer[i] = Math.max(0, state.timer[i] - ms)
    if (state.timer[i] > 0) return
    const dx = hx - pool.x[i]
    const dy = hy - pool.y[i]
    const reach = tuning.range + hr
    if (dx * dx + dy * dy > reach * reach) return
    state.move[i] = 1
    state.phase[i] = 1
    state.timer[i] = tuning.windup
    state.tx[i] = hx
    state.ty[i] = hy
    pool.shoutDir[i] = Math.atan2(dy, dx)
    pool.shoutLeft[i] = tuning.windup
    announceMove(run, i, 'cone', hx, hy)
    return
  }
  state.timer[i] -= ms
  pool.shoutLeft[i] = Math.max(0, state.timer[i])
  if (state.timer[i] > 0) return
  if (inCone(hx, hy, hr, pool.x[i], pool.y[i], pool.shoutDir[i], tuning.arc / 2, tuning.range)) {
    hitHagyBy(run, tuning.damage)
  }
  stunBoss(run, i, tuning.stun)
  exposeBoss(run, i, tuning.stun)
  state.move[i] = 0
  state.phase[i] = 0
  state.timer[i] = tuning.every
}

/**
 * יו"ר האוהדים's guard ring. Every step his ring's guards still standing are counted into his
 * `guardedBy` (his cover) and turned `spin` along the ring. When that count drops to 0 from a
 * ring (`move` 1), he is exposed for `exposed` ms. Once his timer is out, no ring stands and his
 * weak moment is over, he calls a new one (a `bossMove` event at him): `count` of `kind` evenly
 * round him at `radius`, their angles turned on from his own slot so the rings don't all start
 * alike; the pool may hold fewer (a full pool calls what fits). The next is `every` away.
 */
function stepFanRing(run: Run, i: number, tuning: FanRingMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const { alive, guard, guardAngle } = pool
  const mark = i + 1
  const turn = (tuning.spin * ms) / 1000
  let standing = 0
  for (let j = 0; j < pool.capacity; j++) {
    if (alive[j] === 0 || guard[j] !== mark) continue
    standing++
    guardAngle[j] += turn
  }
  pool.guardedBy[i] = Math.min(255, standing)
  if (standing === 0 && state.move[i] === 1) {
    state.move[i] = 0
    exposeBoss(run, i, tuning.exposed)
  }
  state.timer[i] = Math.max(0, state.timer[i] - ms)
  if (state.timer[i] > 0 || standing > 0 || pool.vulnerable[i] > 0) return

  const kinds = run.config.crowd.kinds
  const kind = kinds.findIndex((k) => k.id === tuning.kind)
  state.timer[i] = tuning.every
  if (kind < 0 || !(tuning.count > 0)) return
  const bx = pool.x[i]
  const by = pool.y[i]
  const start = i * 0.7
  let called = 0
  for (let n = 0; n < tuning.count; n++) {
    const angle = start + (n * 2 * Math.PI) / tuning.count
    const j = spawnEnemy(pool, kind, bx + Math.cos(angle) * tuning.radius, by + Math.sin(angle) * tuning.radius, kinds)
    if (j < 0) break
    guard[j] = mark
    guardAngle[j] = angle
    pool.guardRadius[j] = tuning.radius
    called++
  }
  if (called === 0) return
  state.move[i] = 1
  pool.guardedBy[i] = Math.min(255, called)
  announceMove(run, i, 'fan-ring', bx, by)
}
