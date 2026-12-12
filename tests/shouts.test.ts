import { describe, expect, it } from 'vitest'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { inCone, stepShouts } from '../src/game/shouts.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, MEGAPHONE_SHOUT } from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, Ms } from '../src/game/types.ts'

const MEGAPHONE = kindIndex('megaphone')
const KID = kindIndex('kid')
const megaphone = ENEMY_KINDS[MEGAPHONE]
const S = MEGAPHONE_SHOUT

/** Nobody walks; touching costs nothing unless a test says so. */
const STILL: readonly EnemyKindTuning[] = ENEMY_KINDS.map((k) => ({ ...k, speed: 0, damage: 0 }))
/** No spawns, no weapons: each test places its own megaphone people. */
function quiet(kinds: readonly EnemyKindTuning[] = STILL): RunConfig {
  return { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, kinds, waves: [] }, startWeapons: [] }
}

/** A megaphone person `distance` m from Hagy (on the origin) along `angle`, its shout ready now. */
function ready(run: Run, distance: number, angle = 0): number {
  const i = spawnEnemy(run.enemies, MEGAPHONE, Math.cos(angle) * distance, Math.sin(angle) * distance, run.config.crowd.kinds)
  run.enemies.shoutIn[i] = 0
  return i
}

function play(run: Run, ms: Ms, dt: Ms = 20): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms; t += dt) out.push(...step(run, dt, [], FULL_LIMITS))
  return out
}

const hurts = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'hurt')

describe('the shout’s tuning', () => {
  it('only the megaphone people shout: a short cone, a wind-up to read, then a hit', () => {
    expect(megaphone.shout).toBe(MEGAPHONE_SHOUT)
    for (const k of ENEMY_KINDS) if (k.id !== 'megaphone') expect(k.shout).toBeUndefined()
    expect(S.range).toBeGreaterThan(megaphone.radius + HAGY_TUNING.radius)
    expect(S.range).toBeLessThanOrEqual(6)
    expect(S.arc).toBeGreaterThan(0)
    expect(S.arc).toBeLessThan(Math.PI / 2)
    expect(S.windup).toBeGreaterThanOrEqual(500)
    expect(S.every).toBeGreaterThan(S.windup)
    expect(S.damage).toBeGreaterThan(0)
  })
})

describe('inCone', () => {
  it('takes a point along the aim within range, and none past it', () => {
    expect(inCone(3, 0, 0, 0, 0, 0, 0.4, 4)).toBe(true)
    expect(inCone(4.2, 0, 0, 0, 0, 0, 0.4, 4)).toBe(false)
    expect(inCone(4.2, 0, 0.3, 0, 0, 0, 0.4, 4)).toBe(true)
  })

  it('takes the angle to either side, widened by the circle’s size', () => {
    const at = (a: number, r = 0) => inCone(3 * Math.cos(a), 3 * Math.sin(a), r, 0, 0, 0, 0.4, 4)
    expect(at(0.39)).toBe(true)
    expect(at(-0.39)).toBe(true)
    expect(at(0.45)).toBe(false)
    expect(at(0.45, 0.3)).toBe(true)
    expect(at(Math.PI)).toBe(false)
  })

  it('works across the angle’s wrap, and from any point', () => {
    expect(inCone(-3 + 10, 0.1 + 10, 0, 10, 10, Math.PI, 0.4, 4)).toBe(true)
    expect(inCone(-3 + 10, -0.1 + 10, 0, 10, 10, -Math.PI, 0.4, 4)).toBe(true)
  })

  it('a circle over the cone’s point is always in', () => {
    expect(inCone(-0.2, 0, 0.45, 0, 0, 0, 0.1, 4)).toBe(true)
  })
})

describe('a megaphone person’s shout', () => {
  it('waits a whole `every` after it spawns before it may aim', () => {
    const run = createRun(1, quiet())
    const i = spawnEnemy(run.enemies, MEGAPHONE, 3, 0, STILL)
    expect(run.enemies.shoutIn[i]).toBe(S.every)
    expect(run.enemies.shoutLeft[i]).toBe(0)
    expect(Number.isNaN(run.enemies.shoutDir[i])).toBe(true)
    play(run, S.every - 100)
    expect(run.enemies.shoutLeft[i]).toBe(0)
    play(run, 200)
    expect(run.enemies.shoutLeft[i]).toBeGreaterThan(0)
  })

  it('ready, with Hagy in range, it aims at him and winds up; then it catches him for its damage', () => {
    const run = createRun(1, quiet())
    const i = ready(run, 3, Math.PI / 2)
    step(run, 20, [], FULL_LIMITS)
    expect(run.enemies.shoutLeft[i]).toBe(S.windup)
    expect(run.enemies.shoutDir[i]).toBeCloseTo(-Math.PI / 2, 9)
    // Nothing before the wind-up is over.
    expect(hurts(play(run, S.windup - 40))).toEqual([])
    const events = play(run, 40)
    expect(hurts(events)).toEqual([{ type: 'hurt', damage: S.damage, health: HAGY_TUNING.maxHealth - S.damage }])
    expect(run.enemies.shoutLeft[i]).toBe(0)
    expect(run.enemies.shoutIn[i]).toBe(S.every)
  })

  it('stands still while it winds up, then walks on', () => {
    const walking = ENEMY_KINDS.map((k) => ({ ...k, damage: 0 }))
    const run = createRun(1, quiet(walking))
    const i = ready(run, 4)
    step(run, 20, [], FULL_LIMITS)
    const x = run.enemies.x[i]
    play(run, S.windup - 40)
    expect(run.enemies.x[i]).toBe(x)
    play(run, 200)
    expect(run.enemies.x[i]).toBeLessThan(x)
  })

  it('a step aside during the wind-up gets him out of the cone', () => {
    const run = createRun(1, quiet())
    ready(run, 3)
    step(run, 20, [], FULL_LIMITS)
    // The cone points from (3, 0) back at the origin; he slips 2.5 m to the side.
    run.hagy.y = 2.5
    expect(hurts(play(run, S.windup + 100))).toEqual([])
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
  })

  it('never aims with Hagy out of range, nor while pressing on him', () => {
    const run = createRun(1, quiet())
    const far = ready(run, S.range + 0.3)
    const close = ready(run, HAGY_TUNING.radius + megaphone.radius - 0.05, Math.PI)
    play(run, 2000)
    expect(run.enemies.shoutLeft[far]).toBe(0)
    expect(run.enemies.shoutLeft[close]).toBe(0)
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
  })

  it('shouts again `every` after the last one', () => {
    const run = createRun(1, quiet())
    ready(run, 3)
    const events = play(run, 2 * S.windup + S.every + 200)
    expect(hurts(events)).toHaveLength(2)
  })

  it('counts as one hit with a touch: the hardest one, then the usual protection', () => {
    const touching = ENEMY_KINDS.map((k) => ({ ...k, speed: 0, damage: k.id === 'kid' ? 4 : 0 }))
    const run = createRun(1, quiet(touching))
    ready(run, 3)
    spawnEnemy(run.enemies, KID, 0.7, 0.2, touching)
    run.hagy.protection = 1e9 // no touch counts until the shout's step
    play(run, S.windup) // aims in the first step, 20 ms of wind-up left after the last
    expect(run.enemies.shoutLeft[run.enemies.alive.indexOf(1)]).toBe(20)
    run.hagy.protection = 0
    const events = step(run, 20, [], FULL_LIMITS)
    expect(hurts(events)).toEqual([{ type: 'hurt', damage: S.damage, health: HAGY_TUNING.maxHealth - S.damage }])
  })

  it('a shout that goes off while he is protected is lost', () => {
    const run = createRun(1, quiet())
    ready(run, 3)
    step(run, 20, [], FULL_LIMITS)
    run.hagy.protection = S.windup + 200
    expect(hurts(play(run, S.windup + 100))).toEqual([])
    expect(hurts(play(run, 300))).toEqual([])
  })

  it('in Hagy Mode it shouts but hurts nothing', () => {
    const run = createRun(1, quiet())
    const i = ready(run, 3)
    run.rageLeft = 60_000
    expect(hurts(play(run, S.windup + 100))).toEqual([])
    expect(run.enemies.shoutIn[i]).toBeGreaterThan(0)
  })

  it('during the “חגי” calm nothing counts down and nobody shouts', () => {
    const run = createRun(1, quiet())
    const i = ready(run, 3)
    step(run, 20, [], FULL_LIMITS)
    run.hagiLeft = 5000
    const left = run.enemies.shoutLeft[i]
    expect(stepShouts(run, 2000)).toBe(0)
    expect(run.enemies.shoutLeft[i]).toBe(left)
  })

  it('two runs with shouts replay equal, and the digest covers the shout', () => {
    const a = createRun(3, quiet())
    const b = createRun(3, quiet())
    for (const run of [a, b]) {
      ready(run, 3, 0.3)
      ready(run, 4, 2)
      play(run, 3000)
    }
    expect(runDigest(a)).toBe(runDigest(b))
    const i = a.enemies.alive.indexOf(1)
    b.enemies.shoutIn[i] += 1
    expect(runDigest(b)).not.toBe(runDigest(a))
  })
})
