import { describe, expect, it } from 'vitest'
import { clearKills, createEnemyPool, createKillsEvent, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { applyOffer } from '../src/game/offers.ts'
import { RAGE_TUNING, clearView, isRaging, rageMeter, stepRage } from '../src/game/rage.ts'
import { createRng } from '../src/game/rng.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING, moveCrowd } from '../src/game/spawner.ts'
import {
  ENEMY_KINDS,
  FILLER_RAGE,
  FINAL_WHISTLE_BAND,
  FINAL_WHISTLE_PUSH,
  FINAL_WHISTLE_SPEED,
  RAGE_BOSS_SHARE,
  RAGE_BOSS_SLOW,
  RAGE_CLEAR_HEIGHT,
  RAGE_CLEAR_WIDTH,
  RAGE_DURATION,
  RAGE_PER_KILL,
  SLOWED_SPEED,
  SPAWN_HEIGHT,
  SPAWN_WIDTH,
  VIEW_WIDTH,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, InputAction, Ms } from '../src/game/types.ts'
import { createWhistleWaves, liveWaves, startWave, stepWaves } from '../src/game/weapons/whistle.ts'
import { dropXp, xpToNext } from '../src/game/xp.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/** A test boss: a big, tough, slow shouter with its own numbers (the real mini-boss is in ENEMY_KINDS). */
const BOSS_KIND: EnemyKindTuning = { ...ENEMY_KINDS[2], radius: 0.5, speed: 1, health: 500, damage: 20, xp: 30, boss: true }
const KINDS: readonly EnemyKindTuning[] = [...ENEMY_KINDS, BOSS_KIND]
const KID = 0
const MEGAPHONE = 2
const BOSS = KINDS.length - 1
const kid = KINDS[KID]

/** No spawns and no weapons: each test places its own shouters and fills the meter itself. */
const QUIET: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [], kinds: KINDS }, startWeapons: [] }
/** As QUIET, but everyone stands still and never hurts him. */
const STILL: RunConfig = {
  ...QUIET,
  crowd: { ...QUIET.crowd, kinds: KINDS.map((k) => ({ ...k, speed: 0, damage: 0 })) },
}
/** As STILL, with the yellow card, so kills come from a weapon. */
const ARMED: RunConfig = { ...STILL, startWeapons: ['card'] }

const NONE: readonly InputAction[] = []

function place(run: Run, kind: number, x: number, y: number): number {
  return spawnEnemy(run.enemies, kind, x, y, run.config.crowd.kinds)
}

/** Steps `count` frames of `dt` and gathers every event but `kills` (the reused report). */
function collect(run: Run, count: number, dt: Ms): GameEvent[] {
  const all: GameEvent[] = []
  for (let i = 0; i < count; i++) for (const e of step(run, dt, NONE, FULL_LIMITS)) if (e.type !== 'kills') all.push(e)
  return all
}

/** Starts Hagy Mode in `run` with one short step (the meter full). */
function rage(run: Run): readonly GameEvent[] {
  run.rage = 1
  const events = step(run, 16, NONE, FULL_LIMITS)
  expect(isRaging(run)).toBe(true)
  return events
}

describe('the rage tuning', () => {
  it('reads tuning.ts', () => {
    expect(RAGE_TUNING).toEqual({
      perKill: RAGE_PER_KILL,
      duration: RAGE_DURATION,
      clearWidth: RAGE_CLEAR_WIDTH,
      clearHeight: RAGE_CLEAR_HEIGHT,
      bossShare: RAGE_BOSS_SHARE,
      bossSlow: RAGE_BOSS_SLOW,
    })
    expect(RUN_CONFIG.rage).toBe(RAGE_TUNING)
    expect(CROWD_TUNING.slowedSpeed).toBe(SLOWED_SPEED)
  })

  it('clears at least the camera’s width, inside the spawn rectangle', () => {
    expect(RAGE_CLEAR_WIDTH).toBeGreaterThanOrEqual(VIEW_WIDTH)
    expect(RAGE_CLEAR_WIDTH).toBeLessThan(SPAWN_WIDTH)
    expect(RAGE_CLEAR_HEIGHT).toBeLessThan(SPAWN_HEIGHT)
  })

  it('the filler card is a top-up, not a whole meter; a boss loses a share, not all', () => {
    expect(FILLER_RAGE).toBeLessThan(1)
    expect(RAGE_BOSS_SHARE).toBeGreaterThan(0)
    expect(RAGE_BOSS_SHARE).toBeLessThan(1)
    expect(SLOWED_SPEED).toBeGreaterThan(0)
    expect(SLOWED_SPEED).toBeLessThan(1)
  })

  it('the bosses in the kinds table are the mini-bosses (every place\'s) and The Choir', () => {
    expect(ENEMY_KINDS.filter((k) => k.boss).map((k) => k.id)).toEqual([
      'mini-boss',
      'mini-boss-2',
      'choir',
      'uncle',
      'dj',
      'sergeant',
      'commander',
      'lifeguard',
      'matkot',
      'bride-mother',
      'chief',
      'beach-king',
      'capo',
      'steward',
      'stadium-boss',
    ])
  })
})

describe('rageMeter and isRaging', () => {
  it('shows the meter while Hagy Mode is off', () => {
    expect(rageMeter(0, 0, 4000)).toBe(0)
    expect(rageMeter(0.42, 0, 4000)).toBe(0.42)
  })

  it('in Hagy Mode, the time left: full at the start, draining to empty', () => {
    expect(rageMeter(0, 4000, 4000)).toBe(1)
    expect(rageMeter(0, 1000, 4000)).toBe(0.25)
    // A top-up picked during Hagy Mode waits for its end.
    expect(rageMeter(0.35, 2000, 4000)).toBe(0.5)
  })

  it('stays within 0..1', () => {
    expect(rageMeter(1.3, 0, 4000)).toBe(1)
    expect(rageMeter(-0.1, 0, 4000)).toBe(0)
    expect(rageMeter(0, 5000, 4000)).toBe(1)
    expect(rageMeter(0, 100, 0)).toBe(0)
  })

  it('isRaging is the time left', () => {
    expect(isRaging({ rageLeft: 0 })).toBe(false)
    expect(isRaging({ rageLeft: 1 })).toBe(true)
  })
})

describe('the meter', () => {
  it('each kill outside Hagy Mode fills it a little', () => {
    const run = createRun(1, QUIET)
    const kills = run.stepKills
    clearKills(kills)
    kills.count = 3
    stepRage(run, 16, kills)
    expect(run.rage).toBeCloseTo(3 * RAGE_PER_KILL, 12)
    expect(isRaging(run)).toBe(false)
    expect(run.events).toEqual([])
  })

  it('a kill by a weapon fills it through `step`', () => {
    const run = createRun(1, ARMED)
    place(run, KID, 3, 0)
    for (let i = 0; i < 100 && run.kills === 0; i++) step(run, 16, NONE, FULL_LIMITS)
    expect(run.kills).toBe(1)
    expect(run.rage).toBeCloseTo(RAGE_PER_KILL, 12)
  })

  it('full, it starts Hagy Mode by itself, the same step, and empties', () => {
    const run = createRun(1, QUIET)
    run.rage = 1 - RAGE_PER_KILL
    const kills = run.stepKills
    clearKills(kills)
    kills.count = 2 // more than it needs: the meter is capped
    rebuildGrid(run.grid, run.enemies, 0, 0)
    stepRage(run, 16, kills)
    expect(isRaging(run)).toBe(true)
    expect(run.rageLeft).toBe(RAGE_DURATION)
    expect(run.rage).toBe(0)
    expect(run.events).toEqual([{ type: 'rageStart', cleared: 0 }])
  })

  it('the kill that fills it starts Hagy Mode in that step: `rageStart`, then one `kills` with the clear in it', () => {
    const run = createRun(1, ARMED)
    run.rage = 1 - RAGE_PER_KILL / 2
    place(run, KID, 3, 0) // the card's target
    place(run, MEGAPHONE, -4, 9) // in view: cleared
    const far = place(run, KID, 0, 20) // past the view: left alone
    let events: readonly GameEvent[] = []
    for (let i = 0; i < 100 && run.kills === 0; i++) events = step(run, 16, NONE, FULL_LIMITS)
    expect(events.map((e) => e.type)).toEqual(['rageStart', 'kills', 'hits'])
    expect(events[0]).toEqual({ type: 'rageStart', cleared: 1 })
    expect(events[1]).toMatchObject({ type: 'kills', count: 2 })
    expect(run.kills).toBe(2)
    expect(run.tokens.drops).toBe(2) // both dropped their XP
    expect(liveCount(run.enemies)).toBe(1)
    expect(run.enemies.alive[far]).toBe(1)
    // The clear's own kills don't refill it.
    expect(run.rage).toBe(0)
  })

  it('the rage filler card at a nearly full meter starts it with the next step', () => {
    const run = createRun(1, QUIET)
    run.rage = 1 - FILLER_RAGE / 2
    applyOffer(run, { kind: 'filler', id: 'rage' })
    expect(run.rage).toBe(1)
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(events).toEqual([{ type: 'rageStart', cleared: 0 }])
  })
})

describe('Hagy Mode', () => {
  it('cards every shouter whose body reaches into the view at once, each dropping its XP; the rest stay', () => {
    const run = createRun(1, STILL)
    const halfW = RAGE_CLEAR_WIDTH / 2
    const halfH = RAGE_CLEAR_HEIGHT / 2
    const r = kid.radius
    const inside = [
      place(run, KID, 0, 1.5),
      place(run, MEGAPHONE, 5, 12),
      place(run, KID, -(halfW + r - 0.05), 0), // only its body is in
      place(run, KID, 0, -(halfH + r - 0.05)),
    ]
    const outside = [
      place(run, KID, halfW + r + 0.05, 0),
      place(run, KID, 0, halfH + r + 0.05),
      place(run, MEGAPHONE, -7, -14),
    ]
    const events = rage(run)
    expect(events[0]).toEqual({ type: 'rageStart', cleared: 4 })
    expect(events[1]).toMatchObject({ type: 'kills', count: 4 })
    for (const i of inside) expect(run.enemies.alive[i]).toBe(0)
    for (const i of outside) expect(run.enemies.alive[i]).toBe(1)
    expect(run.kills).toBe(4)
    expect(run.tokens.drops).toBe(4)
  })

  it('clears around Hagy where he stands', () => {
    const run = createRun(1, STILL)
    run.hagy.x = 40
    run.hagy.y = -30
    const near = place(run, KID, 43, -25)
    const past = place(run, KID, 40, -10) // 20 m below him: past the view
    rage(run)
    expect(run.enemies.alive[near]).toBe(0)
    expect(run.enemies.alive[past]).toBe(1)
  })

  it('for its time nothing hurts him and whatever touches him is carded, without filling the meter', () => {
    const run = createRun(1, QUIET)
    rage(run)
    const touching = place(run, KID, 0.7, 0) // 0.7 < 0.45 + 0.35
    const events = step(run, 16, NONE, FULL_LIMITS)
    expect(run.enemies.alive[touching]).toBe(0)
    expect(events.filter((e) => e.type === 'hurt')).toEqual([])
    expect(events).toContainEqual(expect.objectContaining({ type: 'kills', count: 1 }))
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
    expect(run.tokens.drops).toBe(1)
    expect(run.rage).toBe(0)
  })

  it('ends after its time with one `rageEnd`; from that step touches hurt again and kills fill the meter again', () => {
    const run = createRun(1, QUIET)
    rage(run)
    const boss = place(run, BOSS, 0.9, 0) // touching him the whole time
    const frames = RAGE_DURATION / 50
    const during = collect(run, frames - 1, 50)
    expect(during).toEqual([])
    expect(run.rageLeft).toBe(50)
    expect(run.enemies.health[boss]).toBe(BOSS_KIND.health) // a touching boss isn't carded
    expect(run.hagy.health).toBe(HAGY_TUNING.maxHealth)
    expect(step(run, 50, NONE, FULL_LIMITS)).toEqual([
      { type: 'rageEnd' },
      { type: 'hurt', damage: BOSS_KIND.damage, health: HAGY_TUNING.maxHealth - BOSS_KIND.damage },
    ])
    expect(isRaging(run)).toBe(false)
    expect(collect(run, 9, 50)).toEqual([]) // the protection after the hit; nothing more from Hagy Mode
    const kills = createKillsEvent()
    kills.count = 1
    stepRage(run, 16, kills)
    expect(run.rage).toBeCloseTo(RAGE_PER_KILL, 12)
  })

  it('its time stands still while the level-up cards are up', () => {
    const run = createRun(1, QUIET)
    rage(run)
    dropXp(run.tokens, 0.3, 0, xpToNext(1))
    step(run, 16, NONE, FULL_LIMITS)
    expect(run.choice).not.toBeNull()
    const left = run.rageLeft
    collect(run, 20, 50)
    expect(run.rageLeft).toBe(left)
  })

  it('a seeded run with Hagy Mode in it replays exactly', () => {
    const tough: RunConfig = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 1e9 } }
    function play(): { run: Run; starts: number; ends: number } {
      const run = createRun(31, tough)
      run.rage = 0.95
      const script = createRng(5)
      let starts = 0
      let ends = 0
      for (let i = 0; i < 1500; i++) {
        const input: InputAction[] = []
        if (script.chance(0.05)) input.push({ type: 'move', vector: { x: script.range(-1, 1), y: script.range(-1, 1) } })
        if (run.choice !== null) input.push({ type: 'choose', index: script.int(0, 2) as 0 | 1 | 2 })
        for (const e of step(run, script.range(8, 40), input, FULL_LIMITS)) {
          if (e.type === 'rageStart') starts++
          if (e.type === 'rageEnd') ends++
        }
      }
      return { run, starts, ends }
    }
    const a = play()
    const b = play()
    expect(a.starts).toBeGreaterThanOrEqual(1)
    expect(a.ends).toBeGreaterThanOrEqual(1)
    expect([b.starts, b.ends]).toEqual([a.starts, a.ends])
    expect(runDigest(a.run)).toBe(runDigest(b.run))
  })
})

describe('bosses against Hagy Mode', () => {
  it('a boss in view loses a fixed share of its full health and is slowed, not carded', () => {
    const run = createRun(1, QUIET)
    const boss = place(run, BOSS, 0, 8)
    const k = place(run, KID, 0, -8)
    const events = rage(run)
    expect(events[0]).toEqual({ type: 'rageStart', cleared: 1 })
    expect(run.enemies.alive[boss]).toBe(1)
    expect(run.enemies.health[boss]).toBeCloseTo(BOSS_KIND.health * (1 - RAGE_BOSS_SHARE), 9)
    expect(run.enemies.slow[boss]).toBe(RAGE_BOSS_SLOW)
    expect(run.enemies.alive[k]).toBe(0)
  })

  it('the chunk is of its full health, so a hurt boss loses the same', () => {
    const run = createRun(1, STILL)
    const boss = place(run, BOSS, 0, 8)
    run.enemies.health[boss] = 200
    rage(run)
    expect(run.enemies.health[boss]).toBeCloseTo(200 - BOSS_KIND.health * RAGE_BOSS_SHARE, 9)
  })

  it('a boss with less than the chunk left goes down to it, drops its XP and counts as cleared', () => {
    const run = createRun(1, STILL)
    const boss = place(run, BOSS, 0, 8)
    run.enemies.health[boss] = 10
    const events = rage(run)
    expect(events[0]).toEqual({ type: 'rageStart', cleared: 1 })
    expect(run.enemies.alive[boss]).toBe(0)
    expect(run.tokens.drops).toBe(1)
  })

  it('a boss past the view is untouched', () => {
    const run = createRun(1, STILL)
    const boss = place(run, BOSS, 0, 20)
    rage(run)
    expect(run.enemies.health[boss]).toBe(BOSS_KIND.health)
    expect(run.enemies.slow[boss]).toBe(0)
  })

  it('a longer slow it already has is kept', () => {
    const pool = createEnemyPool(8)
    const boss = spawnEnemy(pool, BOSS, 0, 5, KINDS)
    pool.slow[boss] = RAGE_BOSS_SLOW * 3
    clearView(pool, KINDS, 0, 0, RAGE_TUNING, createKillsEvent())
    expect(pool.slow[boss]).toBe(RAGE_BOSS_SLOW * 3)
  })

  it('walks slowed for the slow’s time, then at full speed again', () => {
    const pool = createEnemyPool(8)
    const grid = createGrid(8)
    const crowd = { ...CROWD_TUNING, kinds: KINDS }
    const boss = spawnEnemy(pool, BOSS, 0, 10, KINDS)
    pool.slow[boss] = RAGE_BOSS_SLOW
    const frames = RAGE_BOSS_SLOW / 50
    for (let f = 0; f < frames; f++) {
      rebuildGrid(grid, pool, 0, 0)
      moveCrowd(pool, grid, 0, 0, HAGY_TUNING.radius, 50, crowd)
    }
    expect(pool.slow[boss]).toBe(0)
    const slowed = BOSS_KIND.speed * SLOWED_SPEED * (RAGE_BOSS_SLOW / 1000)
    expect(pool.y[boss]).toBeCloseTo(10 - slowed, 9)
    rebuildGrid(grid, pool, 0, 0)
    moveCrowd(pool, grid, 0, 0, HAGY_TUNING.radius, 50, crowd)
    expect(pool.y[boss]).toBeCloseTo(10 - slowed - BOSS_KIND.speed * 0.05, 9)
  })
})

describe('"שריקת סיום" and bosses', () => {
  it('a boss takes the ring’s hit but isn’t pushed; a shouter beside it is', () => {
    const tough: readonly EnemyKindTuning[] = [
      { ...kid, speed: 0, health: 1000, damage: 0 },
      { ...BOSS_KIND, speed: 0, health: 1000, damage: 0 },
    ]
    const enemies = createEnemyPool(16)
    const grid = createGrid(16)
    const waves = createWhistleWaves(4, 16)
    const kills = createKillsEvent()
    const shouter = spawnEnemy(enemies, 0, 0, 1, tough)
    const boss = spawnEnemy(enemies, 1, 1, 0, tough)
    startWave(waves, 0, 0, 8, FINAL_WHISTLE_SPEED, 5, FINAL_WHISTLE_BAND, FINAL_WHISTLE_PUSH)
    for (let k = 0; k < 60 && liveWaves(waves) > 0; k++) {
      rebuildGrid(grid, enemies, 0, 0)
      stepWaves(waves, enemies, grid, tough, 20, kills, NO_CRITS)
    }
    expect(enemies.health[boss]).toBe(995)
    expect([enemies.x[boss], enemies.y[boss]]).toEqual([1, 0])
    expect(enemies.health[shouter]).toBe(995)
    expect(enemies.y[shouter]).toBeCloseTo(1 + FINAL_WHISTLE_PUSH, 9)
  })
})
