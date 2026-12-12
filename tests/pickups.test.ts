import { describe, expect, it } from 'vitest'
import { clearKills, createEnemyPool, createKillsEvent, spawnEnemy } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { openChoice } from '../src/game/offers.ts'
import {
  PICKUP_TUNING,
  createHagiPickups,
  dropChanceFor,
  isHagiCalm,
  liveHagis,
  placeHagi,
  rollHagiDrop,
  slowBosses,
  type PickupTuning,
} from '../src/game/pickups.ts'
import { RAGE_TUNING, hitBoss } from '../src/game/rage.ts'
import {
  FULL_LIMITS,
  RUN_CONFIG,
  createRun,
  runDigest,
  step,
  touchDamage,
  type Run,
  type RunConfig,
} from '../src/game/run.ts'
import { CROWD_TUNING, moveCrowd } from '../src/game/spawner.ts'
import {
  ENEMY_KINDS,
  HAGI_DROP_CHANCE,
  HAGI_DURATION,
  HAGI_LIFE,
  HAGI_POOL_SIZE,
  HAGI_RADIUS,
  RAGE_BOSS_SHARE,
  RAGE_BOSS_SLOW,
  SLOWED_SPEED,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, InputAction, Ms } from '../src/game/types.ts'
import { dropXp, xpToNext } from '../src/game/xp.ts'

/** A test boss with its own numbers (the real mini-boss is in ENEMY_KINDS), so the tests don't follow its tuning. */
const BOSS_KIND: EnemyKindTuning = { ...ENEMY_KINDS[2], radius: 0.5, speed: 1, health: 500, damage: 20, xp: 30, boss: true }
const KINDS: readonly EnemyKindTuning[] = [...ENEMY_KINDS, BOSS_KIND]
const KID = 0
const BOSS = KINDS.length - 1
const kid = KINDS[KID]

/** No spawns and no weapons: each test places its own shouters and bubbles. */
const QUIET: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [], kinds: KINDS }, startWeapons: [] }
/** As QUIET, but everyone stands still and never hurts him. */
const STILL: RunConfig = {
  ...QUIET,
  crowd: { ...QUIET.crowd, kinds: KINDS.map((k) => ({ ...k, speed: 0, damage: 0 })) },
}
/** Every kill drops a bubble (while there's room). */
const ALWAYS: PickupTuning = { ...PICKUP_TUNING, dropChance: 1 }
/** As STILL, with the yellow card and a bubble from every kill. */
const ARMED_ALWAYS: RunConfig = { ...STILL, startWeapons: ['card'], pickups: ALWAYS }

const NONE: readonly InputAction[] = []
/** Hagy's reach for a bubble: his body plus the bubble's. */
const REACH = HAGY_TUNING.radius + HAGI_RADIUS

function place(run: Run, kind: number, x: number, y: number): number {
  return spawnEnemy(run.enemies, kind, x, y, run.config.crowd.kinds)
}

/** Steps `count` frames of `dt` and gathers every event but `kills` (the reused report). */
function collect(run: Run, count: number, dt: Ms): GameEvent[] {
  const all: GameEvent[] = []
  for (let i = 0; i < count; i++) for (const e of step(run, dt, NONE, FULL_LIMITS)) if (e.type !== 'kills') all.push(e)
  return all
}

/** Lays a bubble on Hagy and steps once, so he picks it up and the calm starts. */
function calmDown(run: Run): readonly GameEvent[] {
  placeHagi(run.pickups, run.hagy.x, run.hagy.y)
  const events = step(run, 16, NONE, FULL_LIMITS)
  expect(isHagiCalm(run)).toBe(true)
  return events
}

describe('the pickup tuning', () => {
  it('reads tuning.ts', () => {
    expect(PICKUP_TUNING).toEqual({
      dropChance: HAGI_DROP_CHANCE,
      life: HAGI_LIFE,
      radius: HAGI_RADIUS,
      duration: HAGI_DURATION,
    })
    expect(RUN_CONFIG.pickups).toBe(PICKUP_TUNING)
  })

  it('is rare, lasts 3 s, and a run starts with none', () => {
    expect(HAGI_DROP_CHANCE).toBeGreaterThan(0)
    expect(HAGI_DROP_CHANCE).toBeLessThan(0.02)
    expect(HAGI_DURATION).toBe(3000)
    expect(HAGI_POOL_SIZE).toBeGreaterThanOrEqual(1)
    const run = createRun(1)
    expect(liveHagis(run.pickups)).toBe(0)
    expect(run.pickups.capacity).toBe(HAGI_POOL_SIZE)
    expect(run.hagiLeft).toBe(0)
    expect(isHagiCalm(run)).toBe(false)
  })
})

describe('dropChanceFor', () => {
  it('is nothing without kills or chance, the chance for one kill, and grows with more', () => {
    expect(dropChanceFor(0, 0.1)).toBe(0)
    expect(dropChanceFor(5, 0)).toBe(0)
    expect(dropChanceFor(1, 0.1)).toBeCloseTo(0.1, 12)
    expect(dropChanceFor(2, 0.1)).toBeCloseTo(0.19, 12)
    expect(dropChanceFor(10, 0.1)).toBeGreaterThan(dropChanceFor(5, 0.1))
    expect(dropChanceFor(1e6, 0.1)).toBeLessThanOrEqual(1)
    expect(dropChanceFor(3, 1)).toBe(1)
  })
})

describe('the bubbles pool', () => {
  it('lays bubbles in free slots and refuses when full', () => {
    const p = createHagiPickups(1, 2)
    expect(placeHagi(p, 1, 2, 500)).toBe(0)
    expect(placeHagi(p, 3, 4)).toBe(1)
    expect(placeHagi(p, 5, 6)).toBe(-1)
    expect(liveHagis(p)).toBe(2)
    expect([p.x[0], p.y[0], p.life[0]]).toEqual([1, 2, 500])
    expect(p.life[1]).toBe(HAGI_LIFE)
    p.alive[0] = 0
    expect(placeHagi(p, 7, 8)).toBe(0)
  })
})

describe('rollHagiDrop', () => {
  function killsAt(...places: [number, number][]) {
    const kills = createKillsEvent()
    clearKills(kills)
    for (const [x, y] of places) {
      kills.x[kills.shown] = x
      kills.y[kills.shown] = y
      kills.shown++
      kills.count++
    }
    return kills
  }

  it('draws nothing in a step without kills', () => {
    const a = createHagiPickups(7)
    const b = createHagiPickups(7)
    expect(rollHagiDrop(a, killsAt(), ALWAYS)).toBe(-1)
    expect(a.rng.next()).toBe(b.rng.next())
  })

  it('certain, it lays a bubble at one of the kills’ places', () => {
    const p = createHagiPickups(3)
    const slot = rollHagiDrop(p, killsAt([1, 1], [4, -2], [-3, 5]), ALWAYS)
    expect(slot).toBe(0)
    expect([[1, 1], [4, -2], [-3, 5]]).toContainEqual([p.x[0], p.y[0]])
    expect(p.life[0]).toBe(HAGI_LIFE)
  })

  it('never, with no chance', () => {
    const p = createHagiPickups(3)
    for (let i = 0; i < 200; i++) rollHagiDrop(p, killsAt([1, 1]), { ...PICKUP_TUNING, dropChance: 0 })
    expect(liveHagis(p)).toBe(0)
  })

  it('a full pool takes no more', () => {
    const p = createHagiPickups(3, 1)
    rollHagiDrop(p, killsAt([1, 1]), ALWAYS)
    expect(rollHagiDrop(p, killsAt([2, 2]), ALWAYS)).toBe(-1)
    expect([p.x[0], p.y[0]]).toEqual([1, 1])
  })

  it('is rare: about the tuned chance per kill, and seeded', () => {
    const run = (seed: number) => {
      const p = createHagiPickups(seed, 1)
      let drops = 0
      for (let i = 0; i < 20000; i++) {
        if (rollHagiDrop(p, killsAt([0, 0]), PICKUP_TUNING) >= 0) drops++
        p.alive[0] = 0
      }
      return drops
    }
    const drops = run(11)
    const expected = 20000 * HAGI_DROP_CHANCE
    expect(drops).toBeGreaterThan(expected * 0.6)
    expect(drops).toBeLessThan(expected * 1.4)
    expect(run(11)).toBe(drops)
  })
})

describe('drops in a run', () => {
  it('a shouter silenced by a weapon drops a bubble where it fell', () => {
    const run = createRun(1, ARMED_ALWAYS)
    place(run, KID, 3, 0)
    for (let i = 0; i < 100 && run.kills === 0; i++) step(run, 16, NONE, FULL_LIMITS)
    expect(run.kills).toBe(1)
    expect(liveHagis(run.pickups)).toBe(1)
    expect([run.pickups.x[0], run.pickups.y[0]]).toEqual([3, 0])
  })

  it('Hagy Mode’s clear drops none', () => {
    const run = createRun(1, { ...STILL, pickups: ALWAYS })
    place(run, KID, 0, 4)
    place(run, KID, 3, -5)
    run.rage = 1
    step(run, 16, NONE, FULL_LIMITS)
    expect(run.kills).toBe(2)
    expect(liveHagis(run.pickups)).toBe(0)
  })

  it('a bubble lies there for its time, then is gone', () => {
    const run = createRun(1, STILL)
    placeHagi(run.pickups, 6, 0, 1000)
    collect(run, 61, 16) // 976 ms
    expect(liveHagis(run.pickups)).toBe(1)
    collect(run, 2, 16) // 1008 ms
    expect(liveHagis(run.pickups)).toBe(0)
    expect(isHagiCalm(run)).toBe(false)
  })
})

describe('picking one up', () => {
  it('a bubble Hagy touches starts the calm: `hagiStart`, its full time, the bubble gone', () => {
    const run = createRun(1, STILL)
    placeHagi(run.pickups, REACH - 0.01, 0)
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(events).toEqual([{ type: 'hagiStart' }])
    expect(run.hagiLeft).toBe(HAGI_DURATION)
    expect(liveHagis(run.pickups)).toBe(0)
  })

  it('one just out of reach stays', () => {
    const run = createRun(1, STILL)
    placeHagi(run.pickups, REACH + 0.01, 0)
    expect(step(run, 16, NONE, FULL_LIMITS)).toEqual([])
    expect(liveHagis(run.pickups)).toBe(1)
    expect(isHagiCalm(run)).toBe(false)
  })

  it('walking into one picks it up', () => {
    const run = createRun(1, STILL)
    placeHagi(run.pickups, 3, 0)
    const right: InputAction[] = [{ type: 'move', vector: { x: 1, y: 0 } }]
    let started = false
    for (let i = 0; i < 100 && !started; i++) {
      started = step(run, 16, i === 0 ? right : NONE, FULL_LIMITS).some((e) => e.type === 'hagiStart')
    }
    expect(started).toBe(true)
    expect(run.hagy.x).toBeGreaterThan(3 - REACH - 0.1)
  })

  it('another one during the calm starts it over', () => {
    const run = createRun(1, STILL)
    calmDown(run)
    collect(run, 60, 25) // 1.5 s
    expect(run.hagiLeft).toBe(HAGI_DURATION - 1500)
    const events = calmDown(run)
    expect(events).toEqual([{ type: 'hagiStart' }])
    expect(run.hagiLeft).toBe(HAGI_DURATION)
  })
})

describe('the calm', () => {
  it('every shouter stands still for exactly its time, then walks again; `hagiEnd` once', () => {
    const run = createRun(1, QUIET)
    const a = place(run, KID, 5, 0)
    const b = place(run, KID, -2, 7)
    calmDown(run)
    const ax = run.enemies.x[a]
    const by = run.enemies.y[b]
    const events = collect(run, HAGI_DURATION / 50 - 1, 50)
    expect(run.enemies.x[a]).toBe(ax)
    expect(run.enemies.y[b]).toBe(by)
    expect(events).toEqual([])
    // The last frame of the calm: still frozen, and it ends.
    expect(collect(run, 1, 50)).toEqual([{ type: 'hagiEnd' }])
    expect(run.enemies.x[a]).toBe(ax)
    expect(run.hagiLeft).toBe(0)
    collect(run, 1, 50)
    expect(run.enemies.x[a]).toBeCloseTo(ax - kid.speed * 0.05, 9)
  })

  it('a frozen shouter touching him doesn’t hurt; once it ends it does, in that very step', () => {
    const run = createRun(1, QUIET)
    place(run, KID, 0.7, 0) // 0.7 < 0.45 + 0.35
    const first = calmDown(run)
    expect(first.some((e) => e.type === 'hurt')).toBe(false)
    expect(touchDamage(run)).toBe(0)
    const during = collect(run, HAGI_DURATION / 50 - 1, 50)
    expect(during.filter((e) => e.type === 'hurt')).toEqual([])
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
    const last = collect(run, 1, 50)
    expect(last.map((e) => e.type)).toEqual(['hagiEnd', 'hurt'])
  })

  it('every token on the street flies to him, those dropped during it too', () => {
    const run = createRun(1, STILL)
    const far = dropXp(run.tokens, 9, -6, 3)
    calmDown(run)
    expect(run.tokens.speed[far]).toBeGreaterThan(0)
    const late = dropXp(run.tokens, -8, 10, 2)
    step(run, 16, NONE, FULL_LIMITS)
    expect(run.tokens.speed[late]).toBeGreaterThan(0)
    collect(run, 60, 50)
    expect(run.xp).toBe(5)
    expect(run.tokens.freeCount).toBe(run.tokens.capacity)
  })

  it('weapons still silence the frozen crowd', () => {
    const run = createRun(1, { ...STILL, startWeapons: ['card'] })
    place(run, KID, 3, 0)
    calmDown(run)
    for (let i = 0; i < 100 && run.kills === 0; i++) step(run, 16, NONE, FULL_LIMITS)
    expect(run.kills).toBe(1)
  })

  it('its time stands still while the level-up cards are up', () => {
    const run = createRun(1, STILL)
    calmDown(run)
    collect(run, 10, 50)
    const left = run.hagiLeft
    run.xp = xpToNext(run.level, run.config.xp)
    openChoice(run)
    expect(run.choice).not.toBeNull()
    collect(run, 20, 50)
    expect(run.hagiLeft).toBe(left)
  })

  it('moveCrowd frozen: only bosses walk', () => {
    const pool = createEnemyPool(8)
    const grid = createGrid(8)
    const crowd = { ...CROWD_TUNING, kinds: KINDS }
    const k = spawnEnemy(pool, KID, 0, 6, KINDS)
    const boss = spawnEnemy(pool, BOSS, 6, 0, KINDS)
    rebuildGrid(grid, pool, 0, 0)
    moveCrowd(pool, grid, 0, 0, HAGY_TUNING.radius, 50, crowd, true)
    expect(pool.y[k]).toBe(6)
    expect(pool.x[boss]).toBeCloseTo(6 - BOSS_KIND.speed * 0.05, 9)
  })
})

describe('bosses against the calm', () => {
  it('every live boss, wherever it stands, loses Hagy Mode’s chunk and walks slowed instead of freezing', () => {
    const run = createRun(1, QUIET)
    const near = place(run, BOSS, 0, 8)
    const far = place(run, BOSS, 0, 30) // past Hagy Mode's view: the calm is street-wide
    calmDown(run)
    for (const b of [near, far]) {
      expect(run.enemies.alive[b]).toBe(1)
      expect(run.enemies.health[b]).toBeCloseTo(BOSS_KIND.health * (1 - RAGE_BOSS_SHARE), 9)
      expect(run.enemies.slow[b]).toBe(RAGE_BOSS_SLOW)
    }
    const y = run.enemies.y[near]
    step(run, 50, NONE, FULL_LIMITS)
    expect(run.enemies.y[near]).toBeCloseTo(y - BOSS_KIND.speed * SLOWED_SPEED * 0.05, 9)
  })

  it('a boss with less than the chunk left goes down to it, drops its XP and counts as a kill', () => {
    const run = createRun(1, STILL)
    const boss = place(run, BOSS, 0, 8)
    run.enemies.health[boss] = 10
    const events = calmDown(run)
    expect(events.map((e) => e.type)).toEqual(['hagiStart', 'kills'])
    expect(run.enemies.alive[boss]).toBe(0)
    expect(run.kills).toBe(1)
    expect(run.tokens.drops).toBe(1)
  })

  it('a boss touching him still hurts during the calm', () => {
    const run = createRun(1, QUIET)
    calmDown(run)
    place(run, BOSS, 0.8, 0)
    const events = collect(run, 1, 16)
    expect(events).toContainEqual({ type: 'hurt', damage: BOSS_KIND.damage, health: HAGY_TUNING.maxHealth - BOSS_KIND.damage })
  })

  it('hitBoss and slowBosses: the chunk of full health, a longer slow kept, ordinary shouters untouched', () => {
    const pool = createEnemyPool(8)
    const boss = spawnEnemy(pool, BOSS, 0, 5, KINDS)
    const k = spawnEnemy(pool, KID, 0, 2, KINDS)
    pool.slow[boss] = RAGE_BOSS_SLOW * 3
    pool.health[boss] = 300
    const kills = createKillsEvent()
    expect(slowBosses(pool, KINDS, RAGE_TUNING, kills)).toBe(0)
    expect(pool.health[boss]).toBeCloseTo(300 - BOSS_KIND.health * RAGE_BOSS_SHARE, 9)
    expect(pool.slow[boss]).toBe(RAGE_BOSS_SLOW * 3)
    expect(pool.health[k]).toBe(kid.health)
    pool.health[boss] = 1
    expect(hitBoss(pool, boss, BOSS_KIND, RAGE_TUNING, kills)).toBe(true)
    expect(kills.count).toBe(1)
  })
})

describe('replays with the "חגי" pickup', () => {
  /** Steers at the first bubble on the street, else walks a slow circle; picks the first card. */
  function play(seed: number, frames: number): { run: Run; calms: number } {
    const config: RunConfig = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 1e9 }, pickups: { ...PICKUP_TUNING, dropChance: 0.2 } }
    const run = createRun(seed, config)
    let calms = 0
    for (let f = 0; f < frames; f++) {
      const input: InputAction[] = []
      if (run.choice !== null) input.push({ type: 'choose', index: 0 })
      const p = run.pickups
      let target = -1
      for (let i = 0; i < p.capacity; i++) if (p.alive[i] === 1) target = i
      const vector =
        target >= 0
          ? { x: p.x[target] - run.hagy.x, y: p.y[target] - run.hagy.y }
          : { x: Math.cos(f / 90), y: Math.sin(f / 90) }
      input.push({ type: 'move', vector })
      for (const e of step(run, 16 + (f % 3) * 9, input, FULL_LIMITS)) if (e.type === 'hagiStart') calms++
    }
    return { run, calms }
  }

  it('a seeded run with bubbles and calms in it replays exactly', () => {
    const a = play(5, 3000)
    const b = play(5, 3000)
    expect(a.calms).toBeGreaterThan(0)
    expect(b.calms).toBe(a.calms)
    expect(runDigest(b.run)).toBe(runDigest(a.run))
  })

  it('the digest covers the calm and the bubbles', () => {
    const a = createRun(1, STILL)
    const b = createRun(1, STILL)
    expect(runDigest(b)).toBe(runDigest(a))
    placeHagi(b.pickups, 5, 5)
    expect(runDigest(b)).not.toBe(runDigest(a))
    placeHagi(a.pickups, 5, 5)
    expect(runDigest(b)).toBe(runDigest(a))
    b.hagiLeft = 100
    expect(runDigest(b)).not.toBe(runDigest(a))
  })
})
