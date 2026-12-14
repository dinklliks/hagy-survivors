import { describe, expect, it } from 'vitest'
import { kindIndex, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import {
  FULL_LIMITS,
  RUN_CONFIG,
  createRun,
  runDigest,
  runResult,
  step,
  touchDamage,
  type Run,
  type RunConfig,
} from '../src/game/run.ts'
import { OFFER_TUNING, offerKey } from '../src/game/offers.ts'
import { givePassive, statsFor } from '../src/game/passives.ts'
import { RAGE_TUNING } from '../src/game/rage.ts'
import { PROJECTILE_SLIPPER, spawnProjectile } from '../src/game/projectiles.ts'
import { createRng } from '../src/game/rng.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, MAX_FRAME_STEP, SECOND_WIND_REGEN } from '../src/game/tuning.ts'
import type { GameEvent, InputAction, Ms, StepInput } from '../src/game/types.ts'
import { startWave } from '../src/game/weapons/whistle.ts'
import { XP_TUNING, dropXp, liveTokens, xpToNext } from '../src/game/xp.ts'

const move = (x: number, y: number): InputAction => ({ type: 'move', vector: { x, y } })
const RELEASE: InputAction = { type: 'releaseAll' }
const NONE: StepInput = []

/** Steps `count` frames of `dt` with no new input. */
function frames(run: Run, count: number, dt: Ms): void {
  for (let i = 0; i < count; i++) step(run, dt, NONE, FULL_LIMITS)
}

describe('createRun', () => {
  it('starts at 0 ms with Hagy standing on the origin', () => {
    const run = createRun(7)
    expect(run.seed).toBe(7)
    expect(run.elapsed).toBe(0)
    expect(run.result).toBeNull()
    expect(run.hagy.protection).toBe(0)
    expect(run.config).toBe(RUN_CONFIG)
    expect(run.move).toEqual({ x: 0, y: 0 })
    expect(run.hagy).toMatchObject({ x: 0, y: 0, vx: 0, vy: 0, health: HAGY_TUNING.maxHealth })
    expect(run.events).toEqual([])
    expect(liveCount(run.enemies)).toBe(0)
    expect(run.kills).toBe(0)
    expect(run.weapons.map((w) => w.id)).toEqual(['card'])
    expect(run.level).toBe(1)
    expect(run.xp).toBe(0)
    expect(liveTokens(run.tokens)).toBe(0)
    expect(run.enemies.drops).toBe(run.tokens)
    expect(run.config.xp).toBe(XP_TUNING)
    expect(run.config.offers).toBe(OFFER_TUNING)
    expect(run.passives).toEqual([])
    expect(run.rage).toBe(0)
    expect(run.rageLeft).toBe(0)
    expect(run.config.rage).toBe(RAGE_TUNING)
    expect(run.choice).toBeNull()
  })

  it('uses a changed config copy', () => {
    const config = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 140 } }
    const run = createRun(1, config)
    expect(run.config).toBe(config)
    expect(run.hagy.health).toBe(140)
  })

  it('draws chance from the seed', () => {
    const a = createRun(42).rng
    const b = createRng(42)
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()])
  })
})

describe('step: the clock', () => {
  it('adds each frame’s time', () => {
    const run = createRun(1)
    step(run, 16, NONE, FULL_LIMITS)
    step(run, 20, NONE, FULL_LIMITS)
    expect(run.elapsed).toBe(36)
    frames(run, 100, 10)
    expect(run.elapsed).toBe(1036)
  })

  it('a 0 ms step adds nothing', () => {
    const run = createRun(1)
    step(run, 0, [move(1, 0)], FULL_LIMITS)
    expect(run.elapsed).toBe(0)
    expect(run.hagy.x).toBe(0)
  })

  it('clamps a frame to MAX_FRAME_STEP and a negative one to 0', () => {
    const run = createRun(1)
    step(run, 5000, NONE, FULL_LIMITS)
    expect(run.elapsed).toBe(MAX_FRAME_STEP)
    step(run, -30, NONE, FULL_LIMITS)
    expect(run.elapsed).toBe(MAX_FRAME_STEP)
  })
})

describe('step: movement', () => {
  it('a move is held until the next move or release', () => {
    const run = createRun(1)
    step(run, 16, [move(1, 0)], FULL_LIMITS)
    frames(run, 60, 16)
    expect(run.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed, 10)
    expect(run.hagy.x).toBeGreaterThan(3)

    step(run, 16, [RELEASE], FULL_LIMITS)
    frames(run, 30, 16)
    expect(run.hagy.vx).toBe(0)
    expect(run.move).toEqual({ x: 0, y: 0 })
  })

  it('applies the actions in order: the last one wins', () => {
    const run = createRun(1)
    step(run, 16, [move(1, 0), RELEASE, move(0, 1)], FULL_LIMITS)
    expect(run.move).toEqual({ x: 0, y: 1 })
    expect(run.hagy.vy).toBeGreaterThan(0)
    expect(run.hagy.vx).toBe(0)

    step(run, 16, [move(0, -1), RELEASE], FULL_LIMITS)
    expect(run.move).toEqual({ x: 0, y: 0 })
  })

  it('a move longer than 1 is held as full stick', () => {
    const run = createRun(1)
    step(run, 0, [move(3, 4)], FULL_LIMITS)
    expect(run.move.x).toBeCloseTo(0.6, 10)
    expect(run.move.y).toBeCloseTo(0.8, 10)
  })

  it('Hagy walks at the config’s speed', () => {
    const fast = createRun(1, { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxSpeed: HAGY_TUNING.maxSpeed * 2 } })
    const normal = createRun(1)
    for (const run of [fast, normal]) {
      step(run, 16, [move(1, 0)], FULL_LIMITS)
      frames(run, 120, 16)
    }
    expect(fast.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed * 2, 10)
    expect(fast.hagy.x).toBeGreaterThan(normal.hagy.x * 1.8)
  })

  it('a choose with no choice open changes nothing', () => {
    const run = createRun(1)
    const before = runDigest(run)
    step(run, 0, [{ type: 'choose', index: 2 }], FULL_LIMITS)
    expect(runDigest(run)).toBe(before)
  })
})

describe('step: events', () => {
  it('returns the run’s own list, reused every step', () => {
    const run = createRun(1)
    const first = step(run, 16, [move(1, 0)], FULL_LIMITS)
    const second = step(run, 16, NONE, FULL_LIMITS)
    expect(first).toBe(run.events)
    expect(second).toBe(first)
    expect(second).toEqual([])
  })
})

describe('replay', () => {
  /** Hagy can't die, so a replay runs its whole length. */
  const TOUGH: RunConfig = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 1e9 } }

  /** Deterministic but uneven frame times and a stick that keeps turning, from its own seed. */
  function play(seed: number, config: RunConfig = TOUGH): Run {
    const run = createRun(seed, config)
    const script = createRng(999)
    for (let i = 0; i < 3000; i++) {
      const dt = script.range(4, 60) // some above MAX_FRAME_STEP, to exercise the clamp
      const input: InputAction[] = []
      if (script.chance(0.1)) input.push(move(script.range(-1.2, 1.2), script.range(-1.2, 1.2)))
      if (script.chance(0.02)) input.push(RELEASE)
      // Level-ups pick a card at once (any of the 3), so the run goes on.
      if (run.choice !== null) input.push({ type: 'choose', index: script.int(0, 2) as 0 | 1 | 2 })
      step(run, dt, input, FULL_LIMITS)
    }
    return run
  }

  it('two runs with the same seed, frame times and input end equal', () => {
    const a = play(123)
    const b = play(123)
    expect(runDigest(a)).toBe(runDigest(b))
    expect(a.elapsed).toBeGreaterThan(60_000)
    expect(a.hagy.health).toBeLessThan(TOUGH.hagy.maxHealth) // the crowd reached him
    expect(a.kills).toBeGreaterThan(0) // and the cards silenced some of it
    expect(a.kills).toBe(b.kills)
  })

  it('two runs that end in a loss end equal, at the same moment', () => {
    // A frail Hagy, so the crowd surely gets him within the script.
    const frail: RunConfig = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 20 } }
    const a = play(77, frail)
    const b = play(77, frail)
    expect(a.result).not.toBeNull()
    expect(a.result).toEqual(b.result)
    expect(runDigest(a)).toBe(runDigest(b))
  })

  it('the digest catches a small drift', () => {
    const a = createRun(5)
    const b = createRun(5)
    step(a, 16, [move(1, 0)], FULL_LIMITS)
    step(b, 16, [move(1, 0)], FULL_LIMITS)
    expect(runDigest(a)).toBe(runDigest(b))
    step(b, 1, NONE, FULL_LIMITS)
    expect(runDigest(a)).not.toBe(runDigest(b))
  })

  it('the digest covers the weapons, the cards in flight, the kills, the flashes, the tokens, the level, the passives, the rage and the choice', () => {
    const changes: ((run: Run) => void)[] = [
      (run) => { run.weapons[0].cooldown += 1 },
      (run) => { run.weapons[0].level = 2 },
      (run) => { run.projectiles.x[0] += 1e-9 },
      (run) => { run.projectiles.carry += 1e-9 },
      (run) => { run.kills += 1 },
      (run) => { run.enemies.flash[0] += 1 },
      (run) => { run.enemies.xp[0] += 1 },
      (run) => { run.level += 1 },
      (run) => { run.xp += 0.5 },
      (run) => { run.tokens.x[0] += 1e-9 },
      (run) => { run.tokens.value[0] += 1 },
      (run) => { run.tokens.speed[0] += 1 },
      (run) => { dropXp(run.tokens, 9, 9, 1) },
      (run) => { run.rage += 0.01 },
      (run) => { run.rageLeft += 1 },
      (run) => { run.enemies.slow[0] += 1 },
      (run) => { run.passives.push({ id: 'legs', level: 1 }) },
      (run) => { run.choice = { level: 2, offers: [{ kind: 'filler', id: 'health' }] } },
    ]
    for (const change of changes) {
      const a = createRun(5, QUIET_ARMED)
      const b = createRun(5, QUIET_ARMED)
      for (const run of [a, b]) {
        spawnEnemy(run.enemies, KID, 4, 0)
        dropXp(run.tokens, 6, 6, 1) // a token lying out of his reach
        step(run, 20, NONE, FULL_LIMITS) // a card in flight
      }
      expect(runDigest(a)).toBe(runDigest(b))
      change(b)
      expect(runDigest(a)).not.toBe(runDigest(b))
    }
  })

  it('the digest covers the whistle rings and a slipper on its way back', () => {
    const changes: ((run: Run) => void)[] = [
      (run) => { run.waves.radius[0] += 1e-9 },
      (run) => { run.waves.x[0] += 1e-9 },
      (run) => { run.waves.hit[0] = 1 - run.waves.hit[0] },
      (run) => { startWave(run.waves, 1, 1, 3, 8, 8) },
      (run) => { run.projectiles.back[0] = 1 },
    ]
    for (const change of changes) {
      const a = createRun(5, QUIET_ARMED)
      const b = createRun(5, QUIET_ARMED)
      for (const run of [a, b]) {
        startWave(run.waves, 0, 0, 3, 8, 8)
        spawnProjectile(run.projectiles, PROJECTILE_SLIPPER, 0, 0, 9, 0, 0.35, 14, 2, 4)
      }
      expect(runDigest(a)).toBe(runDigest(b))
      change(b)
      expect(runDigest(a)).not.toBe(runDigest(b))
    }
  })
})

// ---------- Getting hurt and losing ----------

/** No spawns, but the yellow card: each test places its own shouters. */
const QUIET_ARMED: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [] } }
/** No spawns and no weapons: each test places its own shouters, and nobody cards them. */
const QUIET: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [] }, startWeapons: [] }
const KID = kindIndex('kid')
const SCOOTER = kindIndex('scooter')
const MEGAPHONE = kindIndex('megaphone')
const kid = ENEMY_KINDS[KID]
const megaphone = ENEMY_KINDS[MEGAPHONE]

/** Puts a shouter of `kind` at `distance` from Hagy (who stands on the origin), along `angle`. */
function place(run: Run, kind: number, distance: number, angle = 0): number {
  return spawnEnemy(run.enemies, kind, Math.cos(angle) * distance, Math.sin(angle) * distance)
}

/** Steps `count` frames of `dt` and gathers every event (copies, since the list is reused). */
function collect(run: Run, count: number, dt: Ms): GameEvent[] {
  const all: GameEvent[] = []
  for (let i = 0; i < count; i++) all.push(...step(run, dt, NONE, FULL_LIMITS))
  return all
}

const hurts = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'hurt')

describe('getting hurt', () => {
  it('a shouter touching Hagy costs its damage, sends `hurt` and starts the protection', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 0.7) // 0.7 < 0.45 + 0.35
    const events = step(run, 16, NONE, FULL_LIMITS)
    const health = HAGY_TUNING.maxHealth - kid.damage
    expect(events).toEqual([{ type: 'hurt', damage: kid.damage, health }])
    expect(run.hagy.health).toBe(health)
    expect(run.hagy.protection).toBe(HAGY_TUNING.protection)
  })

  it('touching means closer than the two radii', () => {
    const run = createRun(1, QUIET)
    place(run, MEGAPHONE, 3)
    step(run, 16, NONE, FULL_LIMITS)
    expect(touchDamage(run)).toBe(0)
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
  })

  it('a shouter that walks up to Hagy and stops there still touches him', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 2)
    const events = collect(run, 120, 16) // ~2 s: he walks the 1.2 m in under a second
    expect(hurts(events).length).toBeGreaterThan(0)
    expect(run.hagy.health).toBeLessThan(HAGY_TUNING.maxHealth)
  })

  it('no second hit while protected; the next one comes once the protection runs out', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 0.7)
    step(run, 20, NONE, FULL_LIMITS)
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth - kid.damage)

    // 480 ms more: still inside the 500 ms.
    expect(hurts(collect(run, 24, 20))).toEqual([])
    expect(run.hagy.protection).toBeGreaterThan(0)

    // The frame that ends the protection hits again.
    const next = step(run, 20, NONE, FULL_LIMITS)
    expect(next).toEqual([{ type: 'hurt', damage: kid.damage, health: HAGY_TUNING.maxHealth - 2 * kid.damage }])
  })

  it('many shouters pressing at once give one hit, the hardest one', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 0.7, 0)
    place(run, MEGAPHONE, 0.9, Math.PI / 2)
    place(run, SCOOTER, 0.8, Math.PI)
    expect(step(run, 16, NONE, FULL_LIMITS)).toEqual([
      { type: 'hurt', damage: megaphone.damage, health: HAGY_TUNING.maxHealth - megaphone.damage },
    ])
  })

  it('a 0 ms step never hurts', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 0.7)
    expect(step(run, 0, [move(1, 0)], FULL_LIMITS)).toEqual([])
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
  })

  it('the protection follows the config', () => {
    const run = createRun(1, { ...QUIET, hagy: { ...HAGY_TUNING, protection: 100 } })
    place(run, KID, 0.7)
    const events = collect(run, 50, 20) // 1 s: a hit at 20 ms, then every 100 ms
    expect(hurts(events).length).toBe(10)
  })
})

describe('losing', () => {
  it('health 0 ends the run: `hurt`, then `runOver` with the result, in the same step', () => {
    const run = createRun(1, QUIET)
    run.hagy.health = 5
    collect(run, 10, 16)
    place(run, KID, 0.7)
    const events = step(run, 16, NONE, FULL_LIMITS)
    const result = { won: false, place: 'street', extra: false, elapsed: 176, level: 1, kills: 0, hitsTaken: 1, evolutions: 0, bossesBeaten: 0, coins: 0, chests: 0, weapons: [], daily: null, placeLevel: 0, spent: 0, jackpots: 0, elites: 0, character: 'hagy', met: ['shouter:street:kid', 'character:hagy'], cheated: false }
    expect(events).toEqual([
      { type: 'hurt', damage: kid.damage, health: 0 },
      { type: 'runOver', result },
    ])
    expect(run.hagy.health).toBe(0) // never below 0
    expect(run.result).toEqual(result)
    expect(events[1]).toMatchObject({ result: run.result })
  })

  it('a megaphone pressing on him from full health ends the run after the right number of hits', () => {
    const run = createRun(1, QUIET)
    place(run, MEGAPHONE, 0.9)
    const events: GameEvent[] = []
    for (let i = 0; i < 1000 && run.result === null; i++) events.push(...step(run, 16, NONE, FULL_LIMITS))
    const hits = Math.ceil(HAGY_TUNING.maxHealth / megaphone.damage)
    expect(hurts(events).length).toBe(hits)
    expect(run.hitsTaken).toBe(hits)
    expect(run.result?.hitsTaken).toBe(hits)
    expect(events.at(-1)?.type).toBe('runOver')
    expect(events.filter((e) => e.type === 'runOver').length).toBe(1)
    // One hit per protection window: at least (hits - 1) × 500 ms passed.
    expect(run.elapsed).toBeGreaterThanOrEqual((hits - 1) * HAGY_TUNING.protection)
  })

  it('once over, nothing moves: no time, no walking, no crowd, no events', () => {
    const run = createRun(1, { ...QUIET, hagy: { ...HAGY_TUNING, maxHealth: 1 } })
    place(run, KID, 0.7)
    place(run, SCOOTER, 4, 1)
    step(run, 16, [move(1, 0)], FULL_LIMITS)
    expect(run.result).not.toBeNull()

    const frozen = runDigest(run)
    const elapsed = run.elapsed
    for (let i = 0; i < 200; i++) {
      expect(step(run, 30, [move(0, 1), RELEASE, { type: 'choose', index: 0 }], FULL_LIMITS)).toEqual([])
    }
    expect(run.elapsed).toBe(elapsed)
    expect(runDigest(run)).toBe(frozen)
    expect(run.result?.elapsed).toBe(elapsed)
  })

  it('the result keeps the time the run ended at', () => {
    const run = createRun(1, QUIET)
    collect(run, 100, 20)
    run.hagy.health = 1
    place(run, KID, 0.7)
    step(run, 20, NONE, FULL_LIMITS)
    expect(run.result).toEqual({
      won: false,
      place: 'street',
      extra: false,
      elapsed: 2020,
      level: 1,
      kills: 0,
      hitsTaken: 1,
      evolutions: 0,
      bossesBeaten: 0,
      coins: 0,
      chests: 0,
      daily: null,
      placeLevel: 0,
      spent: 0,
      jackpots: 0,
      elites: 0,
      character: 'hagy',
      weapons: [],
      met: ['shouter:street:kid', 'character:hagy'],
      cheated: false,
    })
  })
})

describe('the result after a fight', () => {
  it('counts the kills and lists the weapons he held', () => {
    const run = createRun(1, QUIET_ARMED)
    place(run, KID, 3, 0)
    place(run, KID, 4, Math.PI)
    for (let i = 0; i < 200 && run.kills < 2; i++) step(run, 20, NONE, FULL_LIMITS)
    expect(run.kills).toBe(2)
    run.hagy.health = 1
    place(run, MEGAPHONE, 0.9)
    for (let i = 0; i < 50 && run.result === null; i++) step(run, 20, NONE, FULL_LIMITS)
    expect(run.result).toMatchObject({ won: false, kills: 2, weapons: ['card'] })
  })
})

// ---------- XP and levels ----------

describe('XP and levels', () => {
  it('a silenced shouter drops its token where it fell; walking to it gives its XP', () => {
    const run = createRun(1, QUIET_ARMED)
    place(run, KID, 4) // one card silences it, well before it comes near
    for (let i = 0; i < 200 && run.kills === 0; i++) step(run, 20, NONE, FULL_LIMITS)
    expect(run.kills).toBe(1)
    expect(liveTokens(run.tokens)).toBe(1)
    expect(run.tokens.x[0]).toBeGreaterThan(XP_TUNING.pickupRadius) // it fell out of his reach...
    expect(run.tokens.value[0]).toBe(kid.xp)
    frames(run, 25, 20)
    expect(run.xp).toBe(0) // ...and lies there while he stands still
    for (let i = 0; i < 100 && liveTokens(run.tokens) > 0; i++) step(run, 20, [move(1, 0)], FULL_LIMITS)
    expect(liveTokens(run.tokens)).toBe(0)
    expect(run.xp).toBe(kid.xp)
    expect(run.level).toBe(1)
  })

  it('a step that picks up XP sends one `xp` with its total, after the tokens reach him', () => {
    const run = createRun(1, QUIET)
    dropXp(run.tokens, 0.3, 0, 2)
    dropXp(run.tokens, -0.3, 0, 3)
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(events).toEqual([{ type: 'xp', amount: 5 }])
    expect(events[0]).toBe(run.stepXp) // the run's one reused event
    expect(step(run, 16, NONE, FULL_LIMITS)).toEqual([]) // nothing left to pick up: no event
  })

  it('XP past the mark raises his level, the rest carrying over, and opens the choice', () => {
    const run = createRun(1, QUIET)
    dropXp(run.tokens, 0.3, 0, xpToNext(1) + 5)
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(run.level).toBe(2)
    expect(run.xp).toBe(5)
    expect(run.choice?.level).toBe(2)
    expect(run.choice?.offers).toHaveLength(3)
    expect(events).toContainEqual({ type: 'levelUp', level: 2, offers: run.choice?.offers })
  })

  it('one pickup covering several levels opens them one at a time, each after a pick', () => {
    const run = createRun(1, QUIET)
    dropXp(run.tokens, 0.3, 0, xpToNext(1) + xpToNext(2) + xpToNext(3))
    step(run, 16, NONE, FULL_LIMITS)
    expect(run.level).toBe(2)
    expect(run.choice?.level).toBe(2)
    const elapsed = run.elapsed
    for (const next of [3, 4]) {
      const events = step(run, 16, [{ type: 'choose', index: 0 }], FULL_LIMITS)
      expect(run.level).toBe(next)
      expect(run.choice?.level).toBe(next)
      expect(events.filter((e) => e.type === 'levelUp')).toHaveLength(1)
      expect(run.elapsed).toBe(elapsed) // the next choice opened before any time passed
    }
    step(run, 16, [{ type: 'choose', index: 0 }], FULL_LIMITS)
    expect(run.choice).toBeNull()
    expect(run.level).toBe(4)
    expect(run.xp).toBe(0)
    expect(run.elapsed).toBe(elapsed + 16) // the last pick let the step's time run
  })

  it('the result keeps the level he reached', () => {
    const run = createRun(1, QUIET)
    dropXp(run.tokens, 0.3, 0, xpToNext(1) + xpToNext(2))
    step(run, 16, NONE, FULL_LIMITS)
    step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
    step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
    expect(run.choice).toBeNull()
    run.hagy.health = 1
    place(run, KID, 0.7)
    step(run, 20, NONE, FULL_LIMITS)
    expect(run.result).toMatchObject({ won: false, level: 3 })
  })

  it('once the run is over, tokens stay where they are', () => {
    const run = createRun(1, QUIET)
    run.hagy.health = 1
    place(run, KID, 0.7)
    step(run, 20, NONE, FULL_LIMITS)
    expect(run.result).not.toBeNull()
    dropXp(run.tokens, 0.3, 0, 5)
    frames(run, 10, 20)
    expect(liveTokens(run.tokens)).toBe(1)
    expect(run.xp).toBe(0)
  })

  it('a seeded fight with tokens replays exactly', () => {
    const a = createRun(11)
    const b = createRun(11)
    const immortal = (run: Run) => { run.hagy.health = 1e9 }
    for (const run of [a, b]) {
      immortal(run)
      for (let i = 0; i < 1500; i++) {
        const input: InputAction[] = i % 300 < 150 ? [move(1, 0.3)] : [move(-0.5, -1)]
        if (run.choice !== null) input.push({ type: 'choose', index: (i % 3) as 0 | 1 | 2 })
        step(run, 16 + (i % 5), input, FULL_LIMITS)
      }
    }
    expect(a.kills).toBeGreaterThan(0)
    expect(a.tokens.drops).toBe(a.kills) // every kill dropped a token
    expect(runDigest(a)).toBe(runDigest(b))
  })
})

// ---------- The level-up choice ----------

describe('the level-up choice in a run', () => {
  /** A run with its first choice open (and nothing else on the street). */
  function choosing(config: RunConfig = QUIET): Run {
    const run = createRun(3, config)
    dropXp(run.tokens, 0.3, 0, xpToNext(1))
    step(run, 16, NONE, FULL_LIMITS)
    expect(run.choice).not.toBeNull()
    return run
  }

  it('while a choice is open, a step advances nothing: no time, no walking, no crowd, no hurt', () => {
    const run = choosing()
    place(run, KID, 0.7) // touching him
    place(run, SCOOTER, 5, 1)
    run.hagy.protection = 0
    const health = run.hagy.health
    const elapsed = run.elapsed
    const x = run.enemies.x.slice()
    for (let i = 0; i < 100; i++) {
      expect(step(run, 30, [move(1, 0)], FULL_LIMITS)).toEqual([])
    }
    expect(run.elapsed).toBe(elapsed)
    expect(run.hagy.x).toBe(0)
    expect(run.hagy.health).toBe(health)
    expect(run.enemies.x).toEqual(x)
    expect(run.move).toEqual({ x: 1, y: 0 }) // the input still counts, for after the pick
  })

  it('a choose applies the card it names and lets the step run', () => {
    const run = choosing()
    const offer = run.choice!.offers[1]
    const before = run.weapons.length + run.passives.length
    step(run, 16, [{ type: 'choose', index: 1 }], FULL_LIMITS)
    expect(run.choice).toBeNull()
    expect(run.elapsed).toBe(32)
    if (offer.kind === 'weapon' || offer.kind === 'passive') {
      const held = offer.kind === 'weapon' ? run.weapons : run.passives
      expect(held.find((h) => h.id === offer.id)?.level).toBe(offer.level)
      if (offer.level === 1) expect(run.weapons.length + run.passives.length).toBe(before + 1)
    }
  })

  it('only one choose counts per step, even if the pick opened the next choice', () => {
    const run = createRun(3, QUIET)
    dropXp(run.tokens, 0.3, 0, xpToNext(1) + xpToNext(2))
    step(run, 16, NONE, FULL_LIMITS)
    const pick = { type: 'choose', index: 0 } as const
    step(run, 16, [pick, pick, pick], FULL_LIMITS)
    expect(run.level).toBe(3)
    expect(run.choice?.level).toBe(3) // still open: the extra presses picked nothing
  })

  it('a level-up in a step stops it there: a shouter touching him doesn’t hurt him that step', () => {
    const run = createRun(3, QUIET)
    run.hagy.protection = 0
    place(run, KID, 0.7)
    dropXp(run.tokens, 0.3, 0, xpToNext(1))
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(events.map((e) => e.type)).toEqual(['xp', 'levelUp'])
    expect(run.hagy.health).toBe(run.config.hagy.maxHealth)
  })

  it('the cards are seeded: same seed, same cards', () => {
    const a = choosing()
    const b = choosing()
    expect(a.choice!.offers.map(offerKey)).toEqual(b.choice!.offers.map(offerKey))
  })
})

describe('second wind (נשימה שנייה)', () => {
  /** A quiet run holding second wind at `level`, its numbers recomputed as a pick would, hurt to `health`. */
  function breathing(level: number, health: number): Run {
    const run = createRun(1, QUIET)
    givePassive(run.passives, 'second-wind').level = level
    run.stats = statsFor(run)
    run.hagy.health = health
    return run
  }

  it('a level-3 holder gets 0.9 health back over one second of steps', () => {
    const run = breathing(3, 50)
    expect(run.stats.regen).toBe(SECOND_WIND_REGEN[2])
    expect(SECOND_WIND_REGEN[2]).toBeCloseTo(0.9, 10)
    frames(run, 50, 20)
    expect(run.elapsed).toBe(1000)
    expect(run.hagy.health).toBeCloseTo(50.9, 9)
  })

  it('never past max health, and nothing at full health', () => {
    const max = HAGY_TUNING.maxHealth
    const near = breathing(5, max - 0.1)
    frames(near, 50, 20)
    expect(near.hagy.health).toBe(max)
    const full = breathing(5, max)
    frames(full, 50, 20)
    expect(full.hagy.health).toBe(max)
  })

  it('nothing under the cards', () => {
    const run = breathing(3, 50)
    run.choice = {
      level: run.level,
      offers: [{ kind: 'filler', id: 'health' }, { kind: 'filler', id: 'rage' }, { kind: 'filler', id: 'vacuum' }],
    }
    frames(run, 50, 20)
    expect(run.elapsed).toBe(0)
    expect(run.hagy.health).toBe(50)
  })

  it('nothing once the run is over', () => {
    const run = breathing(3, 50)
    run.result = runResult(run, false)
    frames(run, 50, 20)
    expect(run.hagy.health).toBe(50)
  })

  it('without it, health doesn’t come back', () => {
    const run = createRun(1, QUIET)
    run.hagy.health = 50
    expect(run.stats.regen).toBe(0)
    frames(run, 50, 20)
    expect(run.hagy.health).toBe(50)
  })

  it('sends no `heal` event', () => {
    const run = breathing(5, 50)
    const events = collect(run, 50, 20)
    expect(events.filter((e) => e.type === 'heal')).toEqual([])
    expect(run.hagy.health).toBeGreaterThan(50)
  })

  it('the digest differs with and without it', () => {
    const a = createRun(1, QUIET)
    const b = createRun(1, QUIET)
    expect(runDigest(a)).toBe(runDigest(b))
    // Only the numbers: no passive in the list, so the regen itself is what the digest must see.
    b.stats = statsFor({ config: QUIET, passives: [{ id: 'second-wind', level: 1 }] })
    expect(runDigest(a)).not.toBe(runDigest(b))
  })
})
