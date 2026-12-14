import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import {
  FOOD_LOOKS,
  LOOT_FOOD,
  LOOT_KINDS,
  LOOT_MAGNET,
  LOOT_TUNING,
  createLoot,
  liveLoot,
  oldestLoot,
  placeLoot,
} from '../src/game/loot.ts'
import { NO_OBJECTS, OBJECT_TUNING, leaveDrop, placeObject, type ObjectTuning } from '../src/game/objects.ts'
import { applyOffer } from '../src/game/offers.ts'
import { startHagiCalm } from '../src/game/pickups.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  ENEMY_KINDS,
  FILLER_HEALTH,
  FOOD_HEAL,
  FOOD_MIN_MISSING,
  HAGY_RADIUS,
  LOOT_CHEST_LIMIT,
  LOOT_FOOD_LIMIT,
  LOOT_MAGNET_LIMIT,
  LOOT_POOL_SIZE,
  LOOT_RADIUS,
  LOOT_SMALL_CHEST_LIMIT,
  OBJECT_DROPS,
  OBJECT_XP,
  OBJECT_XP_SCATTER,
  OBJECT_XP_TOKENS,
  RAGE_CLEAR_HEIGHT,
  RAGE_CLEAR_WIDTH,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, InputAction, Ms, ObjectDrop, StepInput } from '../src/game/types.ts'
import { dropXp, liveTokens } from '../src/game/xp.ts'

const FRAME: Ms = 1000 / 60
const NONE: StepInput = []
const MAX = HAGY_TUNING.maxHealth
const REACH = HAGY_RADIUS + LOOT_RADIUS
const KIOSK = OBJECT_TUNING.kinds.findIndex((k) => k.id === 'kiosk')

/** No crowd, no bosses, no weapons and no objects by themselves: only Hagy and what each test lays. */
const BARE: RunConfig = {
  ...RUN_CONFIG,
  crowd: { ...CROWD_TUNING, waves: [] },
  bosses: NO_BOSSES,
  startWeapons: [],
  objects: NO_OBJECTS,
}

/** Objects that always leave `drop`. */
function always(drop: ObjectDrop): ObjectTuning {
  return { ...NO_OBJECTS, drops: { food: 0, xp: 0, magnet: 0, [drop]: 1 } }
}

/** Steps `count` frames of `dt` and returns every event they sent (copied, the list is reused). */
function collect(run: Run, count: number, dt: Ms = FRAME, input: StepInput = NONE): GameEvent[] {
  const out: GameEvent[] = []
  for (let n = 0; n < count; n++) out.push(...step(run, dt, n === 0 ? input : NONE, FULL_LIMITS))
  return out
}

function food(run: Run, x: number, y: number, look = 0): number {
  return placeLoot(run.loot, x, y, LOOT_FOOD, look, run.config.loot)
}

function magnet(run: Run, x: number, y: number): number {
  return placeLoot(run.loot, x, y, LOOT_MAGNET, 0, run.config.loot)
}

function heals(events: readonly GameEvent[]): GameEvent[] {
  return events.filter((e) => e.type === 'heal')
}

/** The XP lying (or flying) on the street. */
function xpOnStreet(run: Run): number {
  const t = run.tokens
  let sum = 0
  for (let i = 0; i < t.capacity; i++) if (t.alive[i] === 1) sum += t.value[i]
  return sum
}

describe('the loot pool', () => {
  it('starts empty, with its numbers from tuning', () => {
    const loot = createLoot()
    expect(loot.capacity).toBe(LOOT_POOL_SIZE)
    expect(liveLoot(loot)).toBe(0)
    expect(LOOT_KINDS[LOOT_FOOD]).toBe('food')
    expect(LOOT_KINDS[LOOT_MAGNET]).toBe('magnet')
    expect(LOOT_TUNING.limits).toEqual({
      food: LOOT_FOOD_LIMIT,
      magnet: LOOT_MAGNET_LIMIT,
      chest: LOOT_CHEST_LIMIT,
      'small-chest': LOOT_SMALL_CHEST_LIMIT,
    })
    expect(LOOT_TUNING.foodHeal).toBe(FOOD_HEAL)
    expect(LOOT_TUNING.foodMinMissing).toBe(FOOD_MIN_MISSING)
    expect(RUN_CONFIG.loot).toBe(LOOT_TUNING)
    expect(FOOD_HEAL).toBe(25)
    // Every place's food (three each in the street, the hall, the base, the beach and the stadium);
    // each place's objects leave only their own.
    expect(FOOD_LOOKS).toHaveLength(15)
    expect(LOOT_POOL_SIZE).toBeGreaterThanOrEqual(LOOT_FOOD_LIMIT + LOOT_MAGNET_LIMIT + LOOT_CHEST_LIMIT + LOOT_SMALL_CHEST_LIMIT)
  })

  it('the 7th food removes the oldest food, and leaves the magnets alone', () => {
    const loot = createLoot()
    placeLoot(loot, 100, 0, LOOT_MAGNET)
    for (let k = 0; k < LOOT_FOOD_LIMIT; k++) placeLoot(loot, k, 0, LOOT_FOOD)
    expect(liveLoot(loot, LOOT_FOOD)).toBe(LOOT_FOOD_LIMIT)
    const first = oldestLoot(loot, LOOT_FOOD)
    expect(loot.x[first]).toBe(0)
    placeLoot(loot, 50, 0, LOOT_FOOD)
    expect(liveLoot(loot, LOOT_FOOD)).toBe(LOOT_FOOD_LIMIT)
    expect(liveLoot(loot, LOOT_MAGNET)).toBe(1)
    const xs: number[] = []
    for (let i = 0; i < loot.capacity; i++) if (loot.alive[i] === 1 && loot.kind[i] === LOOT_FOOD) xs.push(loot.x[i])
    expect(xs.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 50])
  })

  it('the 3rd magnet removes the oldest magnet', () => {
    const loot = createLoot()
    placeLoot(loot, 1, 0, LOOT_MAGNET)
    placeLoot(loot, 2, 0, LOOT_MAGNET)
    placeLoot(loot, 3, 0, LOOT_MAGNET)
    expect(liveLoot(loot, LOOT_MAGNET)).toBe(LOOT_MAGNET_LIMIT)
    expect(loot.x[oldestLoot(loot, LOOT_MAGNET)]).toBe(2)
  })

  it('a full pool makes room by removing the oldest item of any kind', () => {
    const loot = createLoot(3)
    placeLoot(loot, 1, 0, LOOT_MAGNET)
    placeLoot(loot, 2, 0, LOOT_FOOD)
    placeLoot(loot, 3, 0, LOOT_FOOD)
    placeLoot(loot, 4, 0, LOOT_FOOD)
    expect(liveLoot(loot)).toBe(3)
    expect(liveLoot(loot, LOOT_MAGNET)).toBe(0)
  })
})

describe('what a broken object leaves', () => {
  it('the drop shares over many seeded rolls, every food look among them', () => {
    const run = createRun(5, BARE)
    const counts: Record<ObjectDrop, number> = { food: 0, xp: 0, magnet: 0 }
    const looks = new Set<number>()
    const n = 20000
    for (let k = 0; k < n; k++) {
      const drop = leaveDrop(run, 0, 0)
      counts[drop]++
      if (drop === 'food') looks.add(run.loot.look[newest(run, LOOT_FOOD)])
    }
    expect(Math.abs(counts.food / n - OBJECT_DROPS.food)).toBeLessThan(0.015)
    expect(Math.abs(counts.xp / n - OBJECT_DROPS.xp)).toBeLessThan(0.015)
    expect(Math.abs(counts.magnet / n - OBJECT_DROPS.magnet)).toBeLessThan(0.01)
    expect([...looks].sort()).toEqual([0, 1, 2])
  })

  it('a pile is OBJECT_XP as OBJECT_XP_TOKENS tokens scattered within OBJECT_XP_SCATTER', () => {
    const run = createRun(9, { ...BARE, objects: always('xp') })
    expect(leaveDrop(run, 10, -4)).toBe('xp')
    expect(liveTokens(run.tokens)).toBe(OBJECT_XP_TOKENS)
    expect(xpOnStreet(run)).toBeCloseTo(OBJECT_XP, 9)
    const t = run.tokens
    for (let i = 0; i < t.capacity; i++) {
      if (t.alive[i] === 0) continue
      expect(t.value[i]).toBeCloseTo(OBJECT_XP / OBJECT_XP_TOKENS, 9)
      expect(Math.hypot(t.x[i] - 10, t.y[i] + 4)).toBeLessThanOrEqual(OBJECT_XP_SCATTER + 1e-9)
      expect(t.speed[i]).toBe(0)
    }
    expect(liveLoot(run.loot)).toBe(0)
  })

  it('the pile\'s XP is all there with a full token pool (it folds into the oldest)', () => {
    const run = createRun(9, { ...BARE, objects: always('xp') })
    const t = run.tokens
    for (let k = 0; k < t.capacity; k++) dropXp(t, 100 + k, 100, 1)
    expect(liveTokens(t)).toBe(t.capacity)
    const before = xpOnStreet(run)
    leaveDrop(run, 0, 0)
    expect(liveTokens(t)).toBe(t.capacity)
    expect(xpOnStreet(run)).toBeCloseTo(before + OBJECT_XP, 9)
  })

  it('food and a magnet lie where the object stood', () => {
    const fed = createRun(3, { ...BARE, objects: always('food') })
    expect(leaveDrop(fed, 4, 5)).toBe('food')
    const f = oldestLoot(fed.loot, LOOT_FOOD)
    expect([fed.loot.x[f], fed.loot.y[f]]).toEqual([4, 5])
    expect(liveTokens(fed.tokens)).toBe(0)

    const pulled = createRun(3, { ...BARE, objects: always('magnet') })
    expect(leaveDrop(pulled, -2, 7)).toBe('magnet')
    const m = oldestLoot(pulled.loot, LOOT_MAGNET)
    expect([pulled.loot.x[m], pulled.loot.y[m]]).toEqual([-2, 7])
  })

  it('a silenced shouter leaves no food', () => {
    const still: readonly EnemyKindTuning[] = ENEMY_KINDS.map((k) => ({ ...k, speed: 0, damage: 0 }))
    const run = createRun(2, { ...BARE, startWeapons: ['card'], crowd: { ...BARE.crowd, kinds: still } })
    const kid = kindIndex('kid')
    for (let k = 0; k < 6; k++) spawnEnemy(run.enemies, kid, 3 + k * 0.4, k - 3, still)
    for (let n = 0; n < 2000 && run.kills < 6; n++) step(run, 20, NONE, FULL_LIMITS)
    expect(run.kills).toBe(6)
    expect(liveLoot(run.loot)).toBe(0)
    expect(run.loot.placed).toBe(0)
  })

  it('an object broken by Hagy Mode leaves its drop on the ground', () => {
    const run = createRun(4, { ...BARE, objects: always('food') })
    const x = RAGE_CLEAR_WIDTH / 2 - 1
    const y = RAGE_CLEAR_HEIGHT / 2 - 1
    placeObject(run.objects, x, y, KIOSK)
    run.rage = 1
    const events = collect(run, 1)
    expect(events.some((e) => e.type === 'rageStart')).toBe(true)
    expect(events.filter((e) => e.type === 'objectBroken')).toEqual([
      { type: 'objectBroken', object: 'kiosk', x, y, drop: 'food' },
    ])
    const f = oldestLoot(run.loot, LOOT_FOOD)
    expect(f).toBeGreaterThanOrEqual(0)
    expect([run.loot.x[f], run.loot.y[f]]).toEqual([x, y])
    // He is at full health: it stays there.
    collect(run, 300)
    expect(run.loot.alive[f]).toBe(1)
  })
})

describe('food', () => {
  it('heals FOOD_HEAL, sending heal with its look', () => {
    const run = createRun(1, BARE)
    run.hagy.health = 50
    const slot = food(run, REACH - 0.05, 0, 2)
    const events = collect(run, 1)
    expect(heals(events)).toEqual([{ type: 'heal', amount: FOOD_HEAL, health: 50 + FOOD_HEAL, from: 'food', look: FOOD_LOOKS[2] }])
    expect(run.hagy.health).toBe(50 + FOOD_HEAL)
    expect(run.loot.alive[slot]).toBe(0)
  })

  it('never heals past max health', () => {
    const run = createRun(1, BARE)
    run.hagy.health = MAX - 10
    food(run, 0, 0)
    const events = collect(run, 1)
    expect(heals(events)).toEqual([{ type: 'heal', amount: 10, health: MAX, from: 'food', look: FOOD_LOOKS[0] }])
    expect(run.hagy.health).toBe(MAX)
  })

  it('out of reach, it is not eaten', () => {
    const run = createRun(1, BARE)
    run.hagy.health = 50
    const slot = food(run, REACH + 0.05, 0)
    expect(heals(collect(run, 5))).toEqual([])
    expect(run.loot.alive[slot]).toBe(1)
    expect(run.hagy.health).toBe(50)
  })

  it('at full health, or with less than FOOD_MIN_MISSING missing, it stays and is eaten later', () => {
    const run = createRun(1, BARE)
    const slot = food(run, 0, 0)
    expect(heals(collect(run, 30))).toEqual([])
    expect(run.loot.alive[slot]).toBe(1)
    run.hagy.health = MAX - FOOD_MIN_MISSING / 2
    expect(heals(collect(run, 30))).toEqual([])
    expect(run.loot.alive[slot]).toBe(1)
    run.hagy.health = MAX - 30
    const events = heals(collect(run, 1))
    expect(events).toHaveLength(1)
    expect(run.loot.alive[slot]).toBe(0)
    expect(run.hagy.health).toBe(MAX - 30 + FOOD_HEAL)
  })

  it('two foods in reach on the same step: each eaten while health is missing', () => {
    const run = createRun(1, BARE)
    run.hagy.health = MAX - 30
    food(run, 0.1, 0)
    const second = food(run, -0.1, 0)
    const events = heals(collect(run, 1))
    expect(events).toEqual([
      { type: 'heal', amount: FOOD_HEAL, health: MAX - 30 + FOOD_HEAL, from: 'food', look: FOOD_LOOKS[0] },
      { type: 'heal', amount: 30 - FOOD_HEAL, health: MAX, from: 'food', look: FOOD_LOOKS[0] },
    ])
    expect(run.loot.alive[second]).toBe(0)
  })

  it('nothing on the ground is gone after 10 minutes', () => {
    const run = createRun(1, BARE)
    food(run, 5, 0)
    food(run, 0, 6, 1)
    magnet(run, -5, 0)
    const where = (): number[][] => [Array.from(run.loot.x), Array.from(run.loot.y), Array.from(run.loot.alive)]
    const before = where()
    collect(run, (10 * 60 * 1000) / 50, 50)
    expect(run.elapsed).toBe(10 * 60 * 1000)
    expect(liveLoot(run.loot, LOOT_FOOD)).toBe(2)
    expect(liveLoot(run.loot, LOOT_MAGNET)).toBe(1)
    // Where they lie hasn't changed either.
    expect(where()).toEqual(before)
  })
})

describe('the magnet', () => {
  it('sets every resting token flying and moves no food', () => {
    const run = createRun(1, BARE)
    dropXp(run.tokens, 20, 0, 2)
    dropXp(run.tokens, -8, 25, 3)
    run.hagy.health = MAX
    const f = food(run, 3, 0)
    const m = magnet(run, 0.2, 0)
    const events = collect(run, 1)
    expect(events.filter((e) => e.type === 'magnet')).toEqual([{ type: 'magnet' }])
    expect(run.loot.alive[m]).toBe(0)
    const t = run.tokens
    for (let i = 0; i < t.capacity; i++) if (t.alive[i] === 1) expect(t.speed[i]).toBeGreaterThan(0)
    expect([run.loot.x[f], run.loot.y[f], run.loot.alive[f]]).toEqual([3, 0, 1])
    for (let n = 0; n < 400 && liveTokens(run.tokens) > 0; n++) step(run, 20, NONE, FULL_LIMITS)
    expect(run.xp).toBe(5)
    expect([run.loot.x[f], run.loot.y[f], run.loot.alive[f]]).toEqual([3, 0, 1])
  })

  it('out of reach, it lies there', () => {
    const run = createRun(1, BARE)
    const m = magnet(run, REACH + 0.05, 0)
    expect(collect(run, 10).some((e) => e.type === 'magnet')).toBe(false)
    expect(run.loot.alive[m]).toBe(1)
  })
})

describe('other pulls move no food', () => {
  it('neither the "חגי" calm nor the vacuum filler moves food', () => {
    const run = createRun(1, BARE)
    const f = food(run, 4, -3)
    const g = food(run, -6, 2, 1)
    dropXp(run.tokens, 10, 10, 2)
    startHagiCalm(run, run.stepKills)
    applyOffer(run, { kind: 'filler', id: 'vacuum' })
    collect(run, 200, 20)
    expect(liveTokens(run.tokens)).toBe(0)
    expect([run.loot.x[f], run.loot.y[f], run.loot.alive[f]]).toEqual([4, -3, 1])
    expect([run.loot.x[g], run.loot.y[g], run.loot.alive[g]]).toEqual([-6, 2, 1])
  })
})

describe('the level-up health filler', () => {
  it('sends heal when it gave any, and nothing at full health', () => {
    const run = createRun(1, BARE)
    run.hagy.health = 50
    applyOffer(run, { kind: 'filler', id: 'health' })
    expect(run.events).toEqual([{ type: 'heal', amount: FILLER_HEALTH, health: 50 + FILLER_HEALTH, from: 'filler', look: null }])
    run.events.length = 0
    run.hagy.health = MAX - 5
    applyOffer(run, { kind: 'filler', id: 'health' })
    expect(run.events).toEqual([{ type: 'heal', amount: 5, health: MAX, from: 'filler', look: null }])
    run.events.length = 0
    applyOffer(run, { kind: 'filler', id: 'health' })
    expect(run.events).toEqual([])
  })
})

describe('a seeded run with objects and their drops replays', () => {
  it('the digest covers what lies on the ground', () => {
    const a = createRun(1, BARE)
    const b = createRun(1, BARE)
    food(a, 3, 0)
    expect(runDigest(a)).not.toBe(runDigest(b))
  })

  it('the same seed and frames give the same drops, heals and digest', () => {
    const play = (): { run: Run; seen: string } => {
      const run = createRun(2468, {
        ...RUN_CONFIG,
        hagy: { ...HAGY_TUNING, maxHealth: 1e6 },
        startWeapons: ['card', 'whistle', 'steam', 'slipper'],
      })
      placeObject(run.objects, 0, -3, KIOSK)
      placeObject(run.objects, 3, 0, KIOSK)
      const moves: InputAction[] = [
        { type: 'move', vector: { x: 0, y: -1 } },
        { type: 'move', vector: { x: 1, y: 0 } },
        { type: 'move', vector: { x: -0.6, y: 0.8 } },
        { type: 'releaseAll' },
      ]
      const seen: string[] = []
      for (let n = 0; n < 3000; n++) {
        const input: InputAction[] = n % 300 === 0 ? [moves[(n / 300) % moves.length]] : []
        if (run.choice !== null) input.push({ type: 'choose', index: 0 })
        for (const e of step(run, n % 7 === 0 ? 33 : FRAME, input, FULL_LIMITS)) {
          if (e.type === 'objectBroken') seen.push(`${run.elapsed} ${e.object} ${e.drop}`)
          else if (e.type === 'heal') seen.push(`${run.elapsed} heal ${e.amount} ${e.look}`)
          else if (e.type === 'magnet') seen.push(`${run.elapsed} magnet`)
        }
      }
      return { run, seen: seen.join('|') }
    }
    const a = play()
    const b = play()
    expect(a.seen).toContain('kiosk')
    expect(a.seen).toBe(b.seen)
    expect(runDigest(a.run)).toBe(runDigest(b.run))
  })
})

/** The slot of the newest live item of `kind`. */
function newest(run: Run, kind: number): number {
  const l = run.loot
  let best = -1
  for (let i = 0; i < l.capacity; i++) {
    if (l.alive[i] === 1 && l.kind[i] === kind && (best < 0 || l.order[i] > l.order[best])) best = i
  }
  return best
}
