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
//
// The hall's two twists:
// - הדוד הרוקד's `spin`: he dances round in circles (his slot is moved round a circle on top of his
//   own walk at Hagy, so the circles travel across the floor), then stands dizzy, stunned and exposed.
// - הדי-ג׳יי's `beat`: once Hagy comes near, he puts down his speakers (a static kind, `fixed`,
//   marked with his `guard`, so they go when he does), and each standing one sends a beat wave on
//   every beat. The waves live in the small `BossWaves` pool (`run.boss.waves`): a ring growing from
//   where it started that hurts Hagy once as its front passes him. They keep going after their boss
//   falls, and stand still during the "חגי" calm, like the moves.
//
// The base's two twists:
// - הרס״ר's `march`: he sends a line of recruits (the place's kids, the pool's `marchX`/`marchY`)
//   marching straight across the street through Hagy's row, from his side to the other (spawner.ts
//   `moveCrowd` walks them and lets them go once past the spawn rectangle), then stands alone,
//   stunned and exposed.
// - המג״ד's `strike`: he stands still calling in red circles on the ground near Hagy (marks in the
//   `BossWaves` pool, `WAVE_MARK`), each blowing up after its fuse: Hagy inside one then is hurt.
//
// The beach's two twists:
// - המציל's `rescue`: he throws his rescue ring at Hagy (a `WAVE_RESCUE` in the `BossWaves` pool,
//   flying out and back on its rope); a catch pulls Hagy toward him (hagy.ts `pullHagy`). Once Hagy
//   comes near he puts his tower down behind him (a static kind, like the DJ's speakers, so it goes
//   when he does); while it stands he walks back to it now and then (the pool's `goX`, `goY`) and
//   climbs it to heal. Breaking it is the way to stop the heals.
// - אלוף המטקות's `ball`: he hits a ball (a `WAVE_BALL`) that bounces round a box where he hit it,
//   hurting Hagy once per pass, and comes back to him after a few bounces: then he stands stunned
//   and exposed.
// The ring and the ball are stepped by their boss's move (it holds their numbers) and go with him.
//
// The hidden stadium's two twists:
// - הקאפו's `chant`: he leads the stands in a chant, still walking at Hagy; Hagy near him walks
//   slowed (hagy.ts `slowHagy`) while the ultras close in. Then he is hoarse: stunned and exposed.
// - הסדרן's `flares`: he lights a ring of flares round Hagy (a `WAVE_FLARES` in the `BossWaves`
//   pool), open on his own side; after their sparks they burn a while, hurting Hagy at a touch, and
//   outlive him like the marks. Lighting it, he stands stunned and exposed.

import { spawnEnemy } from './enemies.ts'
import { pullHagy, slowHagy } from './hagy.ts'
import type { Run } from './run.ts'
import { inCone } from './shouts.ts'
import { BOSS_CLIMB_REACH, BOSS_MARK_BLAST, BOSS_WAVE_POOL, CHANT_LINGER } from './tuning.ts'
import type {
  BallMoveTuning,
  BeatMoveTuning,
  BossKindId,
  BossMoveId,
  BossMoves,
  BossMoveTuning,
  ChantMoveTuning,
  ConeMoveTuning,
  FanRingMoveTuning,
  FlareMoveTuning,
  GameEvent,
  MarchMoveTuning,
  Ms,
  RescueMoveTuning,
  SpinMoveTuning,
  StrikeMoveTuning,
} from './types.ts'

/** No twists: every boss only walks at Hagy (tests, and today's fights). */
export const NO_MOVES: BossMoves = {}

/** One move's turn for `ms` for the boss in pool slot `i`, of a kind whose twist is `tuning`. */
export type MoveStep<T extends BossMoveTuning = BossMoveTuning> = (run: Run, i: number, tuning: T, ms: Ms) => void

/** Each move's step. The twists (tasks 2.6–2.9, 10.1) add theirs; a move without one does nothing. */
const MOVE_STEPS: { readonly [K in BossMoveId]?: MoveStep<Extract<BossMoveTuning, { move: K }>> } = {
  cone: stepCone,
  'fan-ring': stepFanRing,
  spin: stepSpin,
  beat: stepBeat,
  march: stepMarch,
  strike: stepStrike,
  rescue: stepRescue,
  ball: stepBall,
  chant: stepChant,
  flares: stepFlares,
}

/**
 * The bosses' moves for `ms`, after `stepBosses` (so every tracked slot holds a live boss): the
 * waves in flight grow (`stepBossWaves`), then each tracked boss whose kind has a twist in
 * `run.config.bosses.moves` takes its move's step, in slot order. Nothing happens during the
 * "חגי" calm.
 */
export function stepBossMoves(run: Run, ms: Ms): void {
  const state = run.boss
  const moves = run.config.bosses.moves
  if (run.hagiLeft > 0 || !(ms > 0)) return
  stepBossWaves(run, ms)
  if (state.tracked === 0 || moves === undefined) return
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

// ---------- The bosses' waves ----------

/** A `BossWaves` slot's `type`: a growing ring (the DJ's beat wave). */
export const WAVE_RING = 0
/** A `BossWaves` slot's `type`: a marked circle that blows up (the commander's strike). */
export const WAVE_MARK = 1
/** A `BossWaves` slot's `type`: a thrown rescue ring on its rope (the lifeguard's). */
export const WAVE_RESCUE = 2
/** A `BossWaves` slot's `type`: a bouncing ball (the matkot champion's). */
export const WAVE_BALL = 3
/** A `BossWaves` slot's `type`: a ring of flares with a gap (the steward's). */
export const WAVE_FLARES = 4

/** A rescue ring's `count`: flying out, holding Hagy (pulling him), coming back. */
export const RESCUE_OUT = 0
export const RESCUE_HOLD = 1
export const RESCUE_BACK = 2

/**
 * The bosses' waves and marks in flight, by slot, by `type`:
 * - a ring (`WAVE_RING`, the DJ's beat waves): growing from (`x`, `y`) at `speed` m/s out to
 *   `reach` m, its front `band` m thick, costing Hagy `damage` once (`hit`) as it passes him;
 * - a mark (`WAVE_MARK`, the commander's strikes): a circle of `radius` m at (`x`, `y`) that blows
 *   up when its `fuse` runs out (of `warning` ms in all), costing Hagy `damage` if any part of him
 *   is inside it then; it stays BOSS_MARK_BLAST ms more (its fuse below 0) for the scene's blast;
 * - a rescue ring (`WAVE_RESCUE`, the lifeguard's): at (`x`, `y`), thrown by the boss in pool slot
 *   `owner`, flying at (`vx`, `vy`) m/s; `count` is where it is (`RESCUE_OUT`, `RESCUE_HOLD`,
 *   `RESCUE_BACK`), `travel` how far it has flown out (to `reach`), `radius` its catch radius,
 *   `hit` 1 once it caught Hagy and `fuse` the ms it still holds him;
 * - a ball (`WAVE_BALL`, the matkot champion's): at (`x`, `y`), hit by `owner`, flying at (`vx`,
 *   `vy`) m/s; `count` its bounces so far, `radius` its touch radius, `damage` what a touch costs
 *   Hagy and `hit` 1 once it touched him this pass;
 * - a flare ring (`WAVE_FLARES`, the steward's): a ring of `radius` m round (`x`, `y`), open on a
 *   gap of `gap` radians either side of the direction `angle`; its `fuse` (of `warning` ms) counts
 *   down its sparks, then (below 0) it burns for `life` ms, costing Hagy `damage` at every step he
 *   touches it (within `band` m of its line, outside the gap; his protection spaces the hits).
 * The ring and the ball are stepped by their boss's move, not by `stepBossWaves`, and go with him.
 * Slot `w` is in flight while `alive[w]` is 1; a free slot's entries are stale. A fixed pool on
 * `run.boss` (BOSS_WAVE_POOL slots), so nothing is made per wave.
 */
export interface BossWaves {
  readonly capacity: number
  /** `WAVE_RING` or `WAVE_MARK`. */
  readonly type: Uint8Array
  readonly x: Float64Array
  readonly y: Float64Array
  /** A ring's front's radius now, or a mark's radius, in metres. */
  readonly radius: Float64Array
  readonly reach: Float64Array
  readonly speed: Float64Array
  readonly band: Float64Array
  readonly damage: Float64Array
  /** 1 once it has caught Hagy (it hurts once). */
  readonly hit: Uint8Array
  /** A mark's ms until it blows up (below 0: blown up, showing its blast). */
  readonly fuse: Float64Array
  /** A mark's whole fuse, in ms (for the scene's warning). */
  readonly warning: Float64Array
  /** A thrown thing's velocity, in m/s. */
  readonly vx: Float64Array
  readonly vy: Float64Array
  /** A thrown thing's boss: its pool slot (-1 for a ring or a mark). */
  readonly owner: Int16Array
  /** A rescue ring's distance flown out, in metres. */
  readonly travel: Float64Array
  /** A rescue ring's stage, or a ball's bounces so far. */
  readonly count: Uint8Array
  /** A flare ring's gap direction, in radians (from its centre). */
  readonly angle: Float64Array
  /** A flare ring's gap, in radians either side of `angle`. */
  readonly gap: Float64Array
  /** A flare ring's burning time once lit, in ms. */
  readonly life: Float64Array
  readonly alive: Uint8Array
}

/** An empty pool of `capacity` waves. */
export function createBossWaves(capacity: number = BOSS_WAVE_POOL): BossWaves {
  return {
    capacity,
    type: new Uint8Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    radius: new Float64Array(capacity),
    reach: new Float64Array(capacity),
    speed: new Float64Array(capacity),
    band: new Float64Array(capacity),
    damage: new Float64Array(capacity),
    hit: new Uint8Array(capacity),
    fuse: new Float64Array(capacity),
    warning: new Float64Array(capacity),
    vx: new Float64Array(capacity),
    vy: new Float64Array(capacity),
    owner: new Int16Array(capacity),
    travel: new Float64Array(capacity),
    count: new Uint8Array(capacity),
    angle: new Float64Array(capacity),
    gap: new Float64Array(capacity),
    life: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
  }
}

/** Takes the lowest free slot of `waves` as a `type` at (`x`, `y`), every other entry cleared; -1 when all are in flight. */
function takeWave(waves: BossWaves, type: number, x: number, y: number): number {
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 1) continue
    waves.alive[w] = 1
    waves.type[w] = type
    waves.x[w] = x
    waves.y[w] = y
    waves.radius[w] = 0
    waves.reach[w] = 0
    waves.speed[w] = 0
    waves.band[w] = 0
    waves.damage[w] = 0
    waves.hit[w] = 0
    waves.fuse[w] = 0
    waves.warning[w] = 0
    waves.vx[w] = 0
    waves.vy[w] = 0
    waves.owner[w] = -1
    waves.travel[w] = 0
    waves.count[w] = 0
    waves.angle[w] = 0
    waves.gap[w] = 0
    waves.life[w] = 0
    return w
  }
  return -1
}

/** The slot of the `type` in flight that the boss in pool slot `boss` threw, or -1. */
function ownWave(waves: BossWaves, type: number, boss: number): number {
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 1 && waves.type[w] === type && waves.owner[w] === boss) return w
  }
  return -1
}

/**
 * Starts a ring at (`x`, `y`) with radius 0 (see `BossWaves`). Returns its slot (the lowest free),
 * or -1 when every slot is in flight (the wave is dropped).
 */
export function startBossWave(
  waves: BossWaves,
  x: number,
  y: number,
  reach: number,
  speed: number,
  band: number,
  damage: number,
): number {
  const w = takeWave(waves, WAVE_RING, x, y)
  if (w < 0) return -1
  waves.reach[w] = reach
  waves.speed[w] = speed
  waves.band[w] = band
  waves.damage[w] = damage
  return w
}

/**
 * Marks a circle of `radius` m at (`x`, `y`) that blows up in `fuse` ms for `damage` (see
 * `BossWaves`). Returns its slot (the lowest free), or -1 when every slot is in flight (dropped).
 */
export function startBossMark(waves: BossWaves, x: number, y: number, radius: number, fuse: Ms, damage: number): number {
  const w = takeWave(waves, WAVE_MARK, x, y)
  if (w < 0) return -1
  waves.radius[w] = radius
  waves.reach[w] = radius
  waves.damage[w] = damage
  waves.fuse[w] = fuse
  waves.warning[w] = fuse
  return w
}

/**
 * Every wave in flight grows for `ms`. One whose band swept over any part of Hagy this step (from
 * where its front was, less the band, to where it is now, never past its reach) catches him: its
 * damage counts toward his hurt (`hitHagyBy`), once per wave. One that reached its reach is gone.
 * Every mark's fuse burns for `ms`; the step it runs out, Hagy with any part inside it is caught
 * the same way. A mark is gone BOSS_MARK_BLAST ms after that. Every flare ring's fuse burns the
 * same way; once it is out, every step Hagy touches the ring (`touchesFlares`) its damage counts
 * toward his hurt, until it has burnt its `life`. A rescue ring or a ball is left to its boss's
 * move, and is gone once its boss is no longer tracked (fallen).
 */
export function stepBossWaves(run: Run, ms: Ms): void {
  const waves = run.boss.waves
  const { alive, x, y, radius, reach, speed, band, hit, fuse } = waves
  const hx = run.hagy.x
  const hy = run.hagy.y
  const hr = run.stats.hagy.radius
  for (let w = 0; w < waves.capacity; w++) {
    if (alive[w] === 0) continue
    if (waves.type[w] === WAVE_RESCUE || waves.type[w] === WAVE_BALL) {
      const owner = waves.owner[w]
      if (owner < 0 || owner >= run.boss.arrival.length || run.boss.arrival[owner] === 0) alive[w] = 0
      continue
    }
    if (waves.type[w] === WAVE_MARK) {
      const was = fuse[w]
      fuse[w] -= ms
      if (was > 0 && fuse[w] <= 0) {
        const dx = hx - x[w]
        const dy = hy - y[w]
        const reachMark = radius[w] + hr
        if (dx * dx + dy * dy < reachMark * reachMark) {
          hit[w] = 1
          hitHagyBy(run, waves.damage[w])
        }
      }
      if (fuse[w] <= -BOSS_MARK_BLAST) alive[w] = 0
      continue
    }
    if (waves.type[w] === WAVE_FLARES) {
      fuse[w] -= ms
      if (fuse[w] <= -waves.life[w]) {
        alive[w] = 0
      } else if (fuse[w] <= 0 && touchesFlares(x[w], y[w], radius[w], band[w], waves.angle[w], waves.gap[w], hx, hy, hr)) {
        hit[w] = 1
        hitHagyBy(run, waves.damage[w])
      }
      continue
    }
    const from = radius[w] - band[w]
    radius[w] = Math.min(reach[w], radius[w] + (speed[w] * ms) / 1000)
    if (hit[w] === 0) {
      const dx = hx - x[w]
      const dy = hy - y[w]
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d - hr <= radius[w] && d + hr >= from) {
        hit[w] = 1
        hitHagyBy(run, waves.damage[w])
      }
    }
    if (radius[w] >= reach[w]) alive[w] = 0
  }
}

// ---------- The hall's twists ----------

/**
 * How far round his circle (radians) a boss walking at `speed` m/s is `t` ms into a spin of
 * `tuning`: he goes round at `scale` times his speed on a circle `width` m across, from angle 0
 * (the circle's centre `width` / 2 to his left, -x, as it starts). For the scene's trail too.
 */
export function spinTurn(tuning: SpinMoveTuning, speed: number, t: Ms): number {
  const r = tuning.width / 2
  if (!(r > 0)) return 0
  return ((tuning.scale * speed) / r) * (Math.max(0, t) / 1000)
}

/**
 * הדוד הרוקד's spin. Between moves (`move` 0) his timer counts down; once it is out he starts
 * dancing (`move` 1, a `bossMove` event where he stands) for `duration` ms: each step his slot
 * goes on round his circle (`spinTurn`), on top of his own walk at Hagy (`moveCrowd`), so the
 * circles travel across the floor. As it ends he is stunned and exposed for `dizzy` ms; the next
 * spin is `every` from this one's start.
 */
function stepSpin(run: Run, i: number, tuning: SpinMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  if (state.move[i] === 0) {
    state.timer[i] = Math.max(0, state.timer[i] - ms)
    if (state.timer[i] > 0) return
    state.move[i] = 1
    state.timer[i] = tuning.duration
    announceMove(run, i, 'spin', pool.x[i], pool.y[i])
    return
  }
  const speed = run.config.crowd.kinds[pool.kind[i]].speed
  const r = tuning.width / 2
  const left = Math.max(0, state.timer[i] - ms)
  const a0 = spinTurn(tuning, speed, tuning.duration - state.timer[i])
  const a1 = spinTurn(tuning, speed, tuning.duration - left)
  pool.x[i] += r * (Math.cos(a1) - Math.cos(a0))
  pool.y[i] += r * (Math.sin(a1) - Math.sin(a0))
  state.timer[i] = left
  if (left > 0) return
  stunBoss(run, i, tuning.dizzy)
  exposeBoss(run, i, tuning.dizzy)
  state.move[i] = 0
  state.timer[i] = Math.max(0, tuning.every - tuning.duration)
}

/**
 * הדי-ג׳יי's speakers. Until they are down (`phase` 0), the first step Hagy (any part of him) is
 * within `setup` m, he puts down `count` of `kind` beside him, `spread` m out to his right, then his
 * left (further out for more), marked as his (`guard`) and static; the pool may hold fewer (with
 * none, he tries again next step). Then (`phase` 1) on every beat, `first` after they went down
 * and `every` after that, each one still standing starts a beat wave at its centre, with one
 * `bossMove` event at him; once none stands (`phase` 2) there are no more.
 */
function stepBeat(run: Run, i: number, tuning: BeatMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const mark = i + 1
  if (state.phase[i] === 0) {
    const dx = run.hagy.x - pool.x[i]
    const dy = run.hagy.y - pool.y[i]
    const near = tuning.setup + run.stats.hagy.radius
    if (dx * dx + dy * dy > near * near) return
    const kinds = run.config.crowd.kinds
    const kind = kinds.findIndex((k) => k.id === tuning.kind)
    if (kind < 0 || !(tuning.count > 0)) {
      state.phase[i] = 2
      return
    }
    let placed = 0
    for (let n = 0; n < tuning.count; n++) {
      const side = n % 2 === 0 ? 1 : -1
      const out = tuning.spread * (1 + Math.floor(n / 2))
      const j = spawnEnemy(pool, kind, pool.x[i] + side * out, pool.y[i], kinds)
      if (j < 0) break
      pool.guard[j] = mark
      placed++
    }
    if (placed === 0) return
    state.phase[i] = 1
    state.timer[i] = tuning.first
    return
  }
  if (state.phase[i] !== 1) return
  state.timer[i] = Math.max(0, state.timer[i] - ms)
  if (state.timer[i] > 0) return
  const { alive, guard, fixed } = pool
  let standing = 0
  for (let j = 0; j < pool.capacity; j++) {
    if (alive[j] === 0 || guard[j] !== mark || fixed[j] === 0) continue
    standing++
    startBossWave(run.boss.waves, pool.x[j], pool.y[j], tuning.reach, tuning.speed, tuning.band, tuning.damage)
  }
  if (standing === 0) {
    state.phase[i] = 2
    return
  }
  state.timer[i] = tuning.every
  announceMove(run, i, 'beat', pool.x[i], pool.y[i])
}

// ---------- The base's twists ----------

/**
 * הרס״ר's marching line. Between moves his timer counts down; once it is out and Hagy (any part of
 * him) is within `range`, he sends `count` of `kind` across the street through Hagy's row: they
 * stand `gap` m apart, one above the other, centred on Hagy's row, on the spawn rectangle's side
 * the sergeant stands on (his right when straight above), and march straight to the other side at
 * `speed` m/s (the pool's `marchX`; `moveCrowd` walks them and lets them go); the pool may hold
 * fewer. With a `bossMove` event at the line's middle, he then stands alone, stunned and exposed,
 * for `exposed` ms; the next is `every` away. With no room for a single recruit he tries again
 * `every` later.
 */
function stepMarch(run: Run, i: number, tuning: MarchMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  state.timer[i] = Math.max(0, state.timer[i] - ms)
  if (state.timer[i] > 0) return
  const hx = run.hagy.x
  const hy = run.hagy.y
  const dx = hx - pool.x[i]
  const dy = hy - pool.y[i]
  const near = tuning.range + run.stats.hagy.radius
  if (dx * dx + dy * dy > near * near) return
  state.timer[i] = tuning.every
  const kinds = run.config.crowd.kinds
  const kind = kinds.findIndex((k) => k.id === tuning.kind)
  if (kind < 0 || !(tuning.count > 0)) return
  const side = pool.x[i] < hx ? -1 : 1
  const sx = hx + (side * run.config.crowd.spawnWidth) / 2
  let sent = 0
  for (let n = 0; n < tuning.count; n++) {
    const j = spawnEnemy(pool, kind, sx, hy + (n - (tuning.count - 1) / 2) * tuning.gap, kinds)
    if (j < 0) break
    pool.marchX[j] = -side * tuning.speed
    sent++
  }
  if (sent === 0) return
  announceMove(run, i, 'march', sx, hy)
  stunBoss(run, i, tuning.exposed)
  exposeBoss(run, i, tuning.exposed)
}

/**
 * המג״ד's strikes. Between moves his timer counts down; once it is out and Hagy (any part of him)
 * is within `range`, he stands still for `stand` ms (stunned, not exposed) and marks `count`
 * circles near Hagy (`startBossMark`): the first where Hagy stands, the rest `spread` m out to
 * alternate sides of it across the commander's line to Hagy (further out for more), each blowing
 * up `fuse` ms later; a `bossMove` event at Hagy. The pool may hold fewer. The next is `every` away.
 */
function stepStrike(run: Run, i: number, tuning: StrikeMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  state.timer[i] = Math.max(0, state.timer[i] - ms)
  if (state.timer[i] > 0) return
  const hx = run.hagy.x
  const hy = run.hagy.y
  const dx = hx - pool.x[i]
  const dy = hy - pool.y[i]
  const near = tuning.range + run.stats.hagy.radius
  const d2 = dx * dx + dy * dy
  if (d2 > near * near) return
  state.timer[i] = tuning.every
  if (!(tuning.count > 0)) return
  // Across his line to Hagy (straight across the street when Hagy stands on him).
  const d = Math.sqrt(d2)
  const ax = d > 1e-9 ? -dy / d : 1
  const ay = d > 1e-9 ? dx / d : 0
  state.tx[i] = hx
  state.ty[i] = hy
  for (let n = 0; n < tuning.count; n++) {
    const out = tuning.spread * Math.ceil(n / 2) * (n % 2 === 1 ? 1 : -1)
    startBossMark(run.boss.waves, hx + ax * out, hy + ay * out, tuning.radius, tuning.fuse, tuning.damage)
  }
  stunBoss(run, i, tuning.stand)
  announceMove(run, i, 'strike', hx, hy)
}

// ---------- The beach's twists ----------

/** Whether anything within `r` m of (`px`, `py`) lies on the segment from (`ax`, `ay`) to (`bx`, `by`). */
function sweptNear(ax: number, ay: number, bx: number, by: number, px: number, py: number, r: number): boolean {
  const ex = bx - ax
  const ey = by - ay
  const len2 = ex * ex + ey * ey
  let t = len2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / len2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const dx = ax + ex * t - px
  const dy = ay + ey * t - py
  return dx * dx + dy * dy < r * r
}

/** The standing static thing the boss in pool slot `i` put down (his tower), or -1. */
function standingFixedOf(run: Run, i: number): number {
  const { alive, guard, fixed } = run.enemies
  const mark = i + 1
  for (let j = 0; j < run.enemies.capacity; j++) {
    if (alive[j] === 1 && fixed[j] === 1 && guard[j] === mark) return j
  }
  return -1
}

/** The boss in pool slot `i` stops walking to a spot of his own and comes at Hagy again. */
function stopGoing(run: Run, i: number): void {
  run.enemies.goX[i] = NaN
  run.enemies.goY[i] = NaN
}

/**
 * המציל's rescue ring and tower. His tower (`phase` 0 until it is down): the first step Hagy (any
 * part of him) is within `setup` m, he puts `tower` down right behind him (away from Hagy), marked
 * as his (`guard`) and static (`phase` 1; with no room in the pool, he tries again next step).
 * Every `climbEvery` ms after (his `clock`), between throws, if it still stands he walks back to it
 * (`move` 2, the pool's `goX`, `goY`); reaching it (within BOSS_CLIMB_REACH of touching it) he
 * climbs it, heals `heal` of his full health (never past it) with a `bossMove` `climb` event at
 * the tower, and comes at Hagy again; after `climbFor` ms without reaching it he gives up. With
 * the tower broken (`phase` 2) there are no more climbs.
 *
 * His throws: his timer counts down from `first`; once it is out, he isn't walking to the tower or
 * waiting for a ring, and Hagy is within `range`, he throws (`move` 1, a `bossMove` event at Hagy,
 * the next `every` away): the ring flies at where Hagy is at `speed`, out to `range`. If it catches
 * him on its way out (swept, so a long step can't skip him), it holds him for `hold` ms, pulling
 * him `pull` m toward the lifeguard (never closer than touching him; `pullHagy`); then (or at its
 * range) it comes back to the lifeguard and is gone.
 */
function stepRescue(run: Run, i: number, tuning: RescueMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const waves = state.waves
  const hagy = run.hagy
  const hr = run.stats.hagy.radius
  const kinds = run.config.crowd.kinds
  const radius = kinds[pool.kind[i]].radius
  const bx = pool.x[i]
  const by = pool.y[i]
  const dx = hagy.x - bx
  const dy = hagy.y - by
  const d2 = dx * dx + dy * dy
  state.timer[i] = Math.max(0, state.timer[i] - ms)

  if (state.phase[i] === 0) {
    const near = tuning.setup + hr
    if (d2 <= near * near) {
      const kind = kinds.findIndex((k) => k.id === tuning.tower)
      if (kind < 0) {
        state.phase[i] = 2
      } else {
        const d = Math.sqrt(d2)
        const out = radius + kinds[kind].radius
        const ux = d > 1e-9 ? -dx / d : 0
        const uy = d > 1e-9 ? -dy / d : -1
        const j = spawnEnemy(pool, kind, bx + ux * out, by + uy * out, kinds)
        if (j >= 0) {
          pool.guard[j] = i + 1
          state.phase[i] = 1
          state.clock[i] = tuning.climbEvery
        }
      }
    }
  }

  if (state.move[i] === 1) {
    const w = ownWave(waves, WAVE_RESCUE, i)
    if (w < 0) state.move[i] = 0
    else stepRing(run, i, w, tuning, ms, radius)
  }

  if (state.phase[i] === 1) {
    const tower = standingFixedOf(run, i)
    if (tower < 0) {
      state.phase[i] = 2
      if (state.move[i] === 2) {
        state.move[i] = 0
        stopGoing(run, i)
      }
    } else if (state.move[i] === 2) {
      state.clock[i] -= ms
      const tx = pool.x[tower] - bx
      const ty = pool.y[tower] - by
      const reach = radius + kinds[pool.kind[tower]].radius + BOSS_CLIMB_REACH
      if (tx * tx + ty * ty <= reach * reach) {
        const full = kinds[pool.kind[i]].health
        pool.health[i] = Math.min(full, pool.health[i] + full * tuning.heal)
        announceMove(run, i, 'climb', pool.x[tower], pool.y[tower])
        state.move[i] = 0
        state.clock[i] = tuning.climbEvery
        stopGoing(run, i)
      } else if (state.clock[i] <= 0) {
        state.move[i] = 0
        state.clock[i] = tuning.climbEvery
        stopGoing(run, i)
      }
      return
    } else {
      state.clock[i] = Math.max(0, state.clock[i] - ms)
      if (state.clock[i] === 0 && state.move[i] === 0) {
        state.move[i] = 2
        state.clock[i] = tuning.climbFor
        pool.goX[i] = pool.x[tower]
        pool.goY[i] = pool.y[tower]
        return
      }
    }
  }

  if (state.move[i] !== 0 || state.timer[i] > 0) return
  const reach = tuning.range + hr
  if (d2 > reach * reach) return
  const w = takeWave(waves, WAVE_RESCUE, bx, by)
  state.timer[i] = tuning.every
  if (w < 0) return
  const d = Math.sqrt(d2)
  const ux = d > 1e-9 ? dx / d : 0
  const uy = d > 1e-9 ? dy / d : 1
  waves.vx[w] = ux * tuning.speed
  waves.vy[w] = uy * tuning.speed
  waves.speed[w] = tuning.speed
  waves.radius[w] = tuning.size
  waves.reach[w] = tuning.range
  waves.owner[w] = i
  state.move[i] = 1
  announceMove(run, i, 'rescue', hagy.x, hagy.y)
}

/**
 * The lifeguard's ring in slot `w` of the boss waves, thrown by the boss in pool slot `i` (body
 * radius `radius`), for `ms` (see `stepRescue`).
 */
function stepRing(run: Run, i: number, w: number, tuning: RescueMoveTuning, ms: Ms, radius: number): void {
  const waves = run.boss.waves
  const hagy = run.hagy
  const hr = run.stats.hagy.radius
  const seconds = ms / 1000
  const bx = run.enemies.x[i]
  const by = run.enemies.y[i]
  const stage = waves.count[w]
  if (stage === RESCUE_OUT) {
    const ax = waves.x[w]
    const ay = waves.y[w]
    const go = Math.min(tuning.speed * seconds, Math.max(0, waves.reach[w] - waves.travel[w]))
    waves.x[w] += (waves.vx[w] / tuning.speed) * go
    waves.y[w] += (waves.vy[w] / tuning.speed) * go
    waves.travel[w] += go
    if (sweptNear(ax, ay, waves.x[w], waves.y[w], hagy.x, hagy.y, waves.radius[w] + hr)) {
      waves.count[w] = RESCUE_HOLD
      waves.hit[w] = 1
      waves.fuse[w] = tuning.hold
      waves.x[w] = hagy.x
      waves.y[w] = hagy.y
      // Toward the lifeguard, never closer than touching him.
      const px = bx - hagy.x
      const py = by - hagy.y
      const d = Math.sqrt(px * px + py * py)
      const length = Math.min(tuning.pull, Math.max(0, d - hr - radius))
      if (d > 1e-9 && length > 0) pullHagy(hagy, (px / d) * length, (py / d) * length, tuning.hold)
      return
    }
    if (waves.travel[w] >= waves.reach[w]) waves.count[w] = RESCUE_BACK
    return
  }
  if (stage === RESCUE_HOLD) {
    waves.x[w] = hagy.x
    waves.y[w] = hagy.y
    waves.fuse[w] -= ms
    if (waves.fuse[w] <= 0) waves.count[w] = RESCUE_BACK
    return
  }
  // Back along its rope to his hand.
  const px = bx - waves.x[w]
  const py = by - waves.y[w]
  const d = Math.sqrt(px * px + py * py)
  const go = tuning.speed * seconds
  if (d <= go) {
    waves.alive[w] = 0
    run.boss.move[i] = 0
    return
  }
  waves.vx[w] = (px / d) * tuning.speed
  waves.vy[w] = (py / d) * tuning.speed
  waves.x[w] += (px / d) * go
  waves.y[w] += (py / d) * go
}

/**
 * אלוף המטקות's ball. Between hits (`move` 0) his timer counts down; once it is out and Hagy (any
 * part of him) is within `range`, he hits it (`move` 1, a `bossMove` event where he stands; with
 * no free wave slot he tries again next step): from him at Hagy at `speed`, inside a `width` x
 * `height` box centred where he stands (`tx`, `ty`). It bounces off the box's edges (mirrored back
 * in), each bounce a new pass; after `bounces` bounces it flies straight back at him, and once it
 * reaches him (within his radius and its own) it is gone and he is stunned and exposed for `stun`
 * ms, the next hit `every` away. Hagy (any part of him) touched by it along its step loses `damage`,
 * once per pass.
 */
function stepBall(run: Run, i: number, tuning: BallMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const waves = state.waves
  const hagy = run.hagy
  const hr = run.stats.hagy.radius
  const bx = pool.x[i]
  const by = pool.y[i]
  if (state.move[i] === 0) {
    state.timer[i] = Math.max(0, state.timer[i] - ms)
    if (state.timer[i] > 0) return
    const dx = hagy.x - bx
    const dy = hagy.y - by
    const d2 = dx * dx + dy * dy
    const reach = tuning.range + hr
    if (d2 > reach * reach) return
    const w = takeWave(waves, WAVE_BALL, bx, by)
    if (w < 0) return
    const d = Math.sqrt(d2)
    waves.vx[w] = d > 1e-9 ? (dx / d) * tuning.speed : 0
    waves.vy[w] = d > 1e-9 ? (dy / d) * tuning.speed : tuning.speed
    waves.speed[w] = tuning.speed
    waves.radius[w] = tuning.size
    waves.damage[w] = tuning.damage
    waves.owner[w] = i
    state.tx[i] = bx
    state.ty[i] = by
    state.move[i] = 1
    announceMove(run, i, 'ball', bx, by)
    return
  }
  const w = ownWave(waves, WAVE_BALL, i)
  if (w < 0) {
    state.move[i] = 0
    state.timer[i] = tuning.every
    return
  }
  const seconds = ms / 1000
  const ax = waves.x[w]
  const ay = waves.y[w]
  if (waves.count[w] < tuning.bounces) {
    waves.x[w] += waves.vx[w] * seconds
    waves.y[w] += waves.vy[w] * seconds
    const hw = tuning.width / 2
    const hh = tuning.height / 2
    const minX = state.tx[i] - hw
    const maxX = state.tx[i] + hw
    const minY = state.ty[i] - hh
    const maxY = state.ty[i] + hh
    if (waves.x[w] < minX || waves.x[w] > maxX) {
      const edge = waves.x[w] < minX ? minX : maxX
      waves.x[w] = Math.min(maxX, Math.max(minX, 2 * edge - waves.x[w]))
      waves.vx[w] = -waves.vx[w]
      bounceBall(waves, w)
    }
    if (waves.y[w] < minY || waves.y[w] > maxY) {
      const edge = waves.y[w] < minY ? minY : maxY
      waves.y[w] = Math.min(maxY, Math.max(minY, 2 * edge - waves.y[w]))
      waves.vy[w] = -waves.vy[w]
      bounceBall(waves, w)
    }
  } else {
    const px = bx - ax
    const py = by - ay
    const d = Math.sqrt(px * px + py * py)
    const go = tuning.speed * seconds
    const radius = run.config.crowd.kinds[pool.kind[i]].radius
    if (d <= go + radius + tuning.size) {
      waves.alive[w] = 0
      state.move[i] = 0
      state.timer[i] = tuning.every
      stunBoss(run, i, tuning.stun)
      exposeBoss(run, i, tuning.stun)
      return
    }
    waves.vx[w] = (px / d) * tuning.speed
    waves.vy[w] = (py / d) * tuning.speed
    waves.x[w] += (px / d) * go
    waves.y[w] += (py / d) * go
  }
  if (waves.hit[w] === 0 && sweptNear(ax, ay, waves.x[w], waves.y[w], hagy.x, hagy.y, waves.radius[w] + hr)) {
    waves.hit[w] = 1
    hitHagyBy(run, waves.damage[w])
  }
}

/** The ball in slot `w` bounced: one more, and a new pass (it may touch Hagy again). */
function bounceBall(waves: BossWaves, w: number): void {
  if (waves.count[w] < 255) waves.count[w]++
  waves.hit[w] = 0
}

// ---------- The stadium's twists ----------

/**
 * Whether a body of radius `r` at (`px`, `py`) touches a flare ring of `radius` m round (`cx`,
 * `cy`) whose flames reach `band` m from its line, open on a gap of `gap` radians either side of
 * the direction `angle`: within `band` + `r` of the ring's nearest burning point (on the ring
 * beside him, or the gap's nearer end when he stands in line with the gap). Pure.
 */
export function touchesFlares(
  cx: number,
  cy: number,
  radius: number,
  band: number,
  angle: number,
  gap: number,
  px: number,
  py: number,
  r: number,
): boolean {
  const dx = px - cx
  const dy = py - cy
  const reach = band + r
  let off = Math.atan2(dy, dx) - angle
  off -= 2 * Math.PI * Math.round(off / (2 * Math.PI))
  if (Math.abs(off) >= gap) {
    const d = Math.sqrt(dx * dx + dy * dy)
    return Math.abs(d - radius) < reach
  }
  const end = angle + (off < 0 ? -gap : gap)
  const ex = cx + Math.cos(end) * radius - px
  const ey = cy + Math.sin(end) * radius - py
  return ex * ex + ey * ey < reach * reach
}

/**
 * הקאפו's chant. Between chants (`move` 0) his timer counts down; once it is out and Hagy (any part
 * of him) is within `range`, he starts one (`move` 1, a `bossMove` event where he stands) for
 * `duration` ms, walking at Hagy as usual: every step of it Hagy within `range` of him is slowed to
 * `slow` of his top speed for CHANT_LINGER (so it fades just after he steps out). As it ends the
 * capo is stunned and exposed for `exposed` ms; the next chant is `every` from this one's start.
 */
function stepChant(run: Run, i: number, tuning: ChantMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  const hagy = run.hagy
  const dx = hagy.x - pool.x[i]
  const dy = hagy.y - pool.y[i]
  const reach = tuning.range + run.stats.hagy.radius
  const near = dx * dx + dy * dy <= reach * reach
  if (state.move[i] === 0) {
    state.timer[i] = Math.max(0, state.timer[i] - ms)
    if (state.timer[i] > 0 || !near) return
    state.move[i] = 1
    state.timer[i] = tuning.duration
    announceMove(run, i, 'chant', pool.x[i], pool.y[i])
  } else {
    state.timer[i] = Math.max(0, state.timer[i] - ms)
  }
  if (near) slowHagy(hagy, tuning.slow, CHANT_LINGER)
  if (state.timer[i] > 0) return
  stunBoss(run, i, tuning.exposed)
  exposeBoss(run, i, tuning.exposed)
  state.move[i] = 0
  state.timer[i] = Math.max(0, tuning.every - tuning.duration)
}

/**
 * הסדרן's flare ring. Between rings his timer counts down; once it is out and Hagy (any part of
 * him) is within `range`, he lights one (a `WAVE_FLARES` in the boss waves; with every slot in
 * flight he tries again next step) of `radius` m round where Hagy stands, its gap of `gap` facing
 * the steward, sparking for `fuse` ms and then burning for `burn` ms (`stepBossWaves`); a
 * `bossMove` event at Hagy. He stands stunned and exposed for `exposed` ms; the next is `every`
 * away.
 */
function stepFlares(run: Run, i: number, tuning: FlareMoveTuning, ms: Ms): void {
  const state = run.boss
  const pool = run.enemies
  state.timer[i] = Math.max(0, state.timer[i] - ms)
  if (state.timer[i] > 0) return
  const hx = run.hagy.x
  const hy = run.hagy.y
  const dx = pool.x[i] - hx
  const dy = pool.y[i] - hy
  const near = tuning.range + run.stats.hagy.radius
  if (dx * dx + dy * dy > near * near) return
  const waves = state.waves
  const w = takeWave(waves, WAVE_FLARES, hx, hy)
  if (w < 0) return
  waves.radius[w] = tuning.radius
  waves.reach[w] = tuning.radius
  waves.band[w] = tuning.size
  waves.damage[w] = tuning.damage
  waves.fuse[w] = tuning.fuse
  waves.warning[w] = tuning.fuse
  waves.life[w] = tuning.burn
  waves.angle[w] = dx * dx + dy * dy > 1e-18 ? Math.atan2(dy, dx) : -Math.PI / 2
  waves.gap[w] = tuning.gap / 2
  state.timer[i] = tuning.every
  state.tx[i] = hx
  state.ty[i] = hy
  announceMove(run, i, 'flares', hx, hy)
  stunBoss(run, i, tuning.exposed)
  exposeBoss(run, i, tuning.exposed)
}
