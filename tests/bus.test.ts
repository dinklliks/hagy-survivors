import { describe, expect, it } from 'vitest'
import { splitFallen } from '../src/game/bus.ts'
import { createKillsEvent, damageEnemy, kindIndex, killEnemy, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { BUS_SPLIT, ENEMY_KINDS, ENEMY_POOL_SIZE, SPLIT_QUEUE_SIZE } from '../src/game/tuning.ts'

const BUS = kindIndex('bus')
const FAN = kindIndex('fan')
const KID = kindIndex('kid')
const bus = ENEMY_KINDS[BUS]
const fan = ENEMY_KINDS[FAN]
const kid = ENEMY_KINDS[KID]
const megaphone = ENEMY_KINDS[kindIndex('megaphone')]

/** Nobody spawns, nobody walks or hurts, no weapons: each test places its own buses. */
const STILL = ENEMY_KINDS.map((k) => ({ ...k, speed: 0, damage: 0 }))
const QUIET: RunConfig = {
  ...RUN_CONFIG,
  crowd: { ...CROWD_TUNING, kinds: STILL, waves: [] },
  startWeapons: [],
}

/** Every live slot of `kind`, in slot order. */
function slotsOf(run: Run, kind: number): number[] {
  const out: number[] = []
  for (let i = 0; i < run.enemies.capacity; i++) if (run.enemies.alive[i] === 1 && run.enemies.kind[i] === kind) out.push(i)
  return out
}

/** Puts a bus at (`x`, `y`) and knocks it down through `damageEnemy`. */
function downBus(run: Run, x: number, y: number): void {
  const i = spawnEnemy(run.enemies, BUS, x, y, run.config.crowd.kinds)
  expect(damageEnemy(run.enemies, i, 1e9, createKillsEvent())).toBe(true)
}

describe('the fans’ bus and its fans', () => {
  it('a bus is a big, slow, tough shouter that splits into fans; a fan is quick and weak', () => {
    expect(bus.boss).toBe(false)
    expect(bus.split).toBe(BUS_SPLIT)
    expect(BUS_SPLIT.kind).toBe('fan')
    expect(BUS_SPLIT.count).toBeGreaterThanOrEqual(4)
    expect(BUS_SPLIT.spread).toBeGreaterThan(0)
    expect(bus.radius).toBeGreaterThan(megaphone.radius)
    expect(bus.health).toBeGreaterThan(megaphone.health)
    expect(bus.speed).toBeLessThanOrEqual(megaphone.speed)
    expect(fan.split).toBeUndefined()
    expect(fan.speed).toBeGreaterThan(kid.speed)
    expect(fan.health).toBeLessThan(kid.health)
    // No card can skip a fan: none of the crowd is narrower than a kid.
    expect(fan.radius).toBeGreaterThanOrEqual(kid.radius)
  })

  it('a bus going down is queued where it fell; nothing else is', () => {
    const run = createRun(1, QUIET)
    const kills = createKillsEvent()
    const b = spawnEnemy(run.enemies, BUS, 3, -4, STILL)
    const k = spawnEnemy(run.enemies, KID, 1, 1, STILL)
    expect(run.enemies.splits[b]).toBe(BUS_SPLIT.count)
    expect(run.enemies.splits[k]).toBe(0)
    damageEnemy(run.enemies, k, 1e9, kills)
    expect(run.enemies.fallCount).toBe(0)
    damageEnemy(run.enemies, b, bus.health / 2, kills)
    expect(run.enemies.fallCount).toBe(0)
    damageEnemy(run.enemies, b, bus.health, kills)
    expect(run.enemies.fallCount).toBe(1)
    expect([run.enemies.fallX[0], run.enemies.fallY[0], run.enemies.fallKind[0]]).toEqual([3, -4, BUS])
  })

  it('the next step brings out its fans, evenly round where it fell, the first toward Hagy', () => {
    const run = createRun(1, QUIET)
    downBus(run, 0, -5)
    step(run, 16, [], FULL_LIMITS)
    expect(run.enemies.fallCount).toBe(0)
    const fans = slotsOf(run, FAN)
    expect(fans).toHaveLength(BUS_SPLIT.count)
    expect(slotsOf(run, BUS)).toEqual([])
    for (const i of fans) {
      const d = Math.hypot(run.enemies.x[i], run.enemies.y[i] + 5)
      expect(d).toBeCloseTo(BUS_SPLIT.spread, 9)
      expect(run.enemies.health[i]).toBe(fan.health)
    }
    // Hagy stands on the origin, straight down from the bus: the first fan is between them.
    const first = fans[0]
    expect(run.enemies.x[first]).toBeCloseTo(0, 9)
    expect(run.enemies.y[first]).toBeCloseTo(-5 + BUS_SPLIT.spread, 9)
    // Evenly spread: every two neighbours the same distance apart.
    const gap = 2 * BUS_SPLIT.spread * Math.sin(Math.PI / BUS_SPLIT.count)
    for (let n = 0; n < fans.length; n++) {
      const a = fans[n]
      const b = fans[(n + 1) % fans.length]
      expect(Math.hypot(run.enemies.x[a] - run.enemies.x[b], run.enemies.y[a] - run.enemies.y[b])).toBeCloseTo(gap, 9)
    }
  })

  it('the bus drops its own token too', () => {
    const run = createRun(1, QUIET)
    downBus(run, 2, -6)
    const t = run.tokens
    let found = 0
    for (let k = 0; k < t.capacity; k++) if (t.alive[k] === 1 && t.x[k] === 2 && t.y[k] === -6) found += t.value[k]
    expect(found).toBe(bus.xp)
  })

  it('fans come with the current row’s health', () => {
    const run = createRun(1, { ...QUIET, crowd: { ...QUIET.crowd, waves: [{ from: 0, rates: [], health: 2 }] } })
    downBus(run, 0, -5)
    step(run, 16, [], FULL_LIMITS)
    for (const i of slotsOf(run, FAN)) expect(run.enemies.health[i]).toBe(fan.health * 2)
  })

  it('fans come whatever the cap', () => {
    const run = createRun(1, QUIET)
    downBus(run, 0, -5)
    step(run, 16, [], { enemyCap: 0 })
    expect(slotsOf(run, FAN)).toHaveLength(BUS_SPLIT.count)
  })

  it('the fall place is kept even when its slot is handed out before the split', () => {
    const run = createRun(1, QUIET)
    const b = spawnEnemy(run.enemies, BUS, 4, 4, STILL)
    damageEnemy(run.enemies, b, 1e9, createKillsEvent())
    expect(spawnEnemy(run.enemies, KID, -7, -7, STILL)).toBe(b)
    splitFallen(run)
    for (const i of slotsOf(run, FAN)) {
      expect(Math.hypot(run.enemies.x[i] - 4, run.enemies.y[i] - 4)).toBeCloseTo(BUS_SPLIT.spread, 9)
    }
    expect(slotsOf(run, FAN)).toHaveLength(BUS_SPLIT.count)
  })

  it('a bus taken out of the pool another way (The Choir pulling the crowd in) leaves no fans', () => {
    const run = createRun(1, QUIET)
    const b = spawnEnemy(run.enemies, BUS, 0, -5, STILL)
    killEnemy(run.enemies, b)
    step(run, 16, [], FULL_LIMITS)
    expect(liveCount(run.enemies)).toBe(0)
  })

  it('a full pool takes what fits and drops the rest', () => {
    const run = createRun(1, QUIET)
    downBus(run, 0, -5)
    while (run.enemies.freeCount > 2) spawnEnemy(run.enemies, KID, 50, 50, STILL)
    splitFallen(run)
    expect(slotsOf(run, FAN)).toHaveLength(2)
    expect(liveCount(run.enemies)).toBe(ENEMY_POOL_SIZE)
    expect(run.enemies.fallCount).toBe(0)
  })

  it('the queue holds SPLIT_QUEUE_SIZE falls at most; more in one step leave no fans', () => {
    const run = createRun(1, QUIET)
    const kills = createKillsEvent()
    const buses: number[] = []
    for (let n = 0; n < SPLIT_QUEUE_SIZE + 3; n++) buses.push(spawnEnemy(run.enemies, BUS, n, -20, STILL))
    for (const i of buses) damageEnemy(run.enemies, i, 1e9, kills)
    expect(run.enemies.fallCount).toBe(SPLIT_QUEUE_SIZE)
    expect(kills.count).toBe(SPLIT_QUEUE_SIZE + 3)
  })

  it('a bus carded down by a weapon splits in a real step, and two runs replay equal', () => {
    const armed: RunConfig = { ...QUIET, startWeapons: ['card'] }
    const runs = [createRun(5, armed), createRun(5, armed)]
    for (const run of runs) {
      const b = spawnEnemy(run.enemies, BUS, 3, 0, STILL)
      run.enemies.health[b] = 1
      for (let n = 0; n < 200 && slotsOf(run, FAN).length === 0; n++) step(run, 20, [], FULL_LIMITS)
      expect(slotsOf(run, FAN).length).toBeGreaterThan(0)
      for (let n = 0; n < 50; n++) step(run, 20, [], FULL_LIMITS)
    }
    expect(runDigest(runs[0])).toBe(runDigest(runs[1]))
  })
})
