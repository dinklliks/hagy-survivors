import { describe, expect, it } from 'vitest'
import { NO_BOSSES, stepBosses, type BossTuning } from '../src/game/bosses.ts'
import { CHEST_TUNING, chestLevels, chestReward, openChest } from '../src/game/chest.ts'
import { createKillsEvent, damageEnemy, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { LOOT_CHEST, LOOT_KINDS, LOOT_TUNING, liveLoot, oldestLoot, placeLoot } from '../src/game/loot.ts'
import { NO_OBJECTS } from '../src/game/objects.ts'
import { openChoice } from '../src/game/offers.ts'
import { givePassive, statsFor } from '../src/game/passives.ts'
import { createRng } from '../src/game/rng.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, runResult, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  CROWD_SEED_MIX,
  ENEMY_KINDS,
  FILLER_COINS,
  FILLER_HEALTH,
  LEGS_SPEED,
  LOOT_CHEST_LIMIT,
  OBJECT_SEED_MIX,
  PASSIVE_LEVELS,
  WEAPON_LEVELS,
} from '../src/game/tuning.ts'
import type { ChestReward, GameEvent, Ms, StepInput } from '../src/game/types.ts'
import { dropXp, xpToNext } from '../src/game/xp.ts'

const FRAME: Ms = 1000 / 60
const NONE: StepInput = []
const MAX = HAGY_TUNING.maxHealth
const MINI = kindIndex('mini-boss')
const CHOIR = kindIndex('choir')

/** No crowd, no bosses, no weapons and no objects by themselves: only Hagy and what each test lays. */
const BARE: RunConfig = {
  ...RUN_CONFIG,
  crowd: { ...CROWD_TUNING, waves: [] },
  bosses: NO_BOSSES,
  startWeapons: [],
  objects: NO_OBJECTS,
  // Every chest holds one reward (its size still takes its one draw from the objects' stream).
  chest: { ...CHEST_TUNING, weights: [1, 0, 0] },
}

/** A bare run holding `weapons` at their levels (an `evolved` one too) and `passives` at theirs. */
function holding(
  seed: number,
  weapons: readonly { id: 'card' | 'whistle' | 'steam' | 'slipper'; level: number; evolved?: boolean }[],
  passives: readonly { id: 'pocket' | 'lungs' | 'legs' | 'second-wind'; level: number }[] = [],
  config: RunConfig = BARE,
): Run {
  const run = createRun(seed, config)
  for (const w of weapons) run.weapons.push({ id: w.id, level: w.level, evolved: w.evolved ?? false, cooldown: 0 })
  for (const p of passives) givePassive(run.passives, p.id).level = p.level
  run.stats = statsFor(run)
  return run
}

/** Lays a chest at Hagy's feet. */
function chestUnder(run: Run): number {
  return placeLoot(run.loot, run.hagy.x, run.hagy.y, LOOT_CHEST, 0, run.config.loot)
}

/** Steps `count` frames of `dt` and returns every event they sent (copied, the list is reused). */
function collect(run: Run, count: number, dt: Ms = FRAME, input: StepInput = NONE): GameEvent[] {
  const out: GameEvent[] = []
  for (let n = 0; n < count; n++) out.push(...step(run, dt, n === 0 ? input : NONE, FULL_LIMITS))
  return out
}

function chests(events: readonly GameEvent[]): ChestReward[] {
  const out: ChestReward[] = []
  for (const e of events) if (e.type === 'chest') out.push(...e.rewards)
  return out
}

/** The objects' stream of a fresh run with `seed`, past the chest's size draw. */
function afterSizeDraw(seed: number): ReturnType<typeof createRng> {
  const stream = createRng((seed ^ OBJECT_SEED_MIX) >>> 0)
  stream.next()
  return stream
}

/** The `chest` event a one-reward chest at (`x`, `y`) sends. */
function opened(reward: ChestReward, x: number, y: number): GameEvent {
  return { type: 'chest', size: 1, rewards: [reward], jackpot: false, x, y, reel: true }
}

/** Closes the open chest's reel (a 0 ms step), returning that step's events (copied). */
function close(run: Run): GameEvent[] {
  return [...step(run, 0, [{ type: 'closeChest' }], FULL_LIMITS)]
}

describe('the chest in the loot', () => {
  it('is a third loot kind with its own limit', () => {
    expect(LOOT_KINDS[LOOT_CHEST]).toBe('chest')
    expect(LOOT_TUNING.limits.chest).toBe(LOOT_CHEST_LIMIT)
    expect(LOOT_CHEST_LIMIT).toBe(3)
  })

  it('the 4th chest removes the oldest chest', () => {
    const run = createRun(1, BARE)
    for (let k = 0; k < LOOT_CHEST_LIMIT + 1; k++) placeLoot(run.loot, 50 + k, 0, LOOT_CHEST, 0, run.config.loot)
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(LOOT_CHEST_LIMIT)
    expect(run.loot.x[oldestLoot(run.loot, LOOT_CHEST)]).toBe(51)
  })
})

describe('what a chest gives', () => {
  it('a ready evolution first, through applyOffer: the weapon evolves, its cooldown resets, `evolve` then `chest`', () => {
    // The card is at its top with its partner held, and the whistle could still take a level.
    const run = holding(2, [{ id: 'card', level: WEAPON_LEVELS }, { id: 'whistle', level: 1 }], [{ id: 'pocket', level: 1 }])
    run.weapons[0].cooldown = 500
    run.hagy.health = MAX - 50
    expect(openChest(run)).toEqual([{ kind: 'evolve', weapon: 'card', evolved: 'red-card' }])
    expect(run.weapons[0]).toMatchObject({ id: 'card', evolved: true, cooldown: 0 })
    expect(run.evolutions).toBe(1)
    expect(run.weapons[1].level).toBe(1)
    expect(run.hagy.health).toBe(MAX - 50)
    expect(run.events).toEqual([
      { type: 'evolve', weapon: 'card', evolved: 'red-card' },
      opened({ kind: 'evolve', weapon: 'card', evolved: 'red-card' }, run.hagy.x, run.hagy.y),
    ])
    // An evolution draws nothing: the objects' stream is just past the size's draw.
    expect(run.objects.rng.next()).toBe(afterSizeDraw(2).next())
  })

  it('with two ready, the first in the order he got the weapons', () => {
    const run = holding(
      3,
      [{ id: 'whistle', level: WEAPON_LEVELS }, { id: 'card', level: WEAPON_LEVELS }],
      [{ id: 'pocket', level: 1 }, { id: 'lungs', level: 1 }],
    )
    expect(openChest(run)).toEqual([{ kind: 'evolve', weapon: 'whistle', evolved: 'final-whistle' }])
    expect(chestReward(run)).toEqual({ kind: 'evolve', weapon: 'card', evolved: 'red-card' })
  })

  it('otherwise a level, even when he is hurt (a level beats health)', () => {
    const run = holding(4, [{ id: 'steam', level: 2 }])
    run.hagy.health = 10
    expect(openChest(run)).toEqual([{ kind: 'weapon', id: 'steam', level: 3 }])
    expect(run.weapons[0].level).toBe(3)
    expect(run.hagy.health).toBe(10)
    expect(run.events).toEqual([opened({ kind: 'weapon', id: 'steam', level: 3 }, run.hagy.x, run.hagy.y)])
  })

  it('a passive level too, with the numbers recomputed', () => {
    const run = holding(5, [], [{ id: 'legs', level: 1 }])
    expect(openChest(run)).toEqual([{ kind: 'passive', id: 'legs', level: 2 }])
    expect(run.passives[0].level).toBe(2)
    expect(run.stats.speedScale).toBe(LEGS_SPEED[1])
    expect(run.stats.hagy.maxSpeed).toBeCloseTo(HAGY_TUNING.maxSpeed * LEGS_SPEED[1], 12)
  })

  it('otherwise health, the filler’s amount, capped at max, with a `heal` from the chest', () => {
    const run = createRun(6, BARE)
    run.hagy.health = 40
    expect(openChest(run)).toEqual([{ kind: 'health', amount: FILLER_HEALTH }])
    expect(run.hagy.health).toBe(40 + FILLER_HEALTH)
    expect(run.events).toEqual([
      { type: 'heal', amount: FILLER_HEALTH, health: 40 + FILLER_HEALTH, from: 'chest', look: null },
      opened({ kind: 'health', amount: FILLER_HEALTH }, run.hagy.x, run.hagy.y),
    ])

    const near = createRun(6, BARE)
    near.hagy.health = MAX - 10
    expect(openChest(near)).toEqual([{ kind: 'health', amount: 10 }])
    expect(near.hagy.health).toBe(MAX)
  })

  it('otherwise (everything full, full health or a crumb missing) coins, the filler’s amount, into the run’s coins', () => {
    const run = holding(
      7,
      [{ id: 'card', level: 3, evolved: true }, { id: 'steam', level: WEAPON_LEVELS }],
      [{ id: 'lungs', level: PASSIVE_LEVELS }],
    )
    expect(chestLevels(run)).toEqual([])
    const coins: ChestReward = { kind: 'coins', amount: FILLER_COINS }
    expect(openChest(run)).toEqual([coins])
    expect(run.coins).toBe(FILLER_COINS)
    run.hagy.health = MAX - 0.5
    expect(openChest(run)).toEqual([coins])
    expect(run.coins).toBe(2 * FILLER_COINS)
    expect(run.hagy.health).toBe(MAX - 0.5)
    // No heal: only the `chest` events, one per chest.
    expect(run.events).toEqual([
      opened(coins, run.hagy.x, run.hagy.y),
      opened(coins, run.hagy.x, run.hagy.y),
    ])
    expect(run.weapons.map((w) => w.level)).toEqual([3, WEAPON_LEVELS])
    expect(runResult(run, false).coins).toBe(2 * FILLER_COINS)
  })
})

describe('the level pick', () => {
  it('lists owned items below their top, skipping full and evolved ones and items he doesn’t hold', () => {
    const run = holding(
      8,
      [
        { id: 'slipper', level: 2 },
        { id: 'card', level: 4, evolved: true },
        { id: 'steam', level: WEAPON_LEVELS },
        { id: 'whistle', level: 4 },
      ],
      [{ id: 'second-wind', level: 3 }, { id: 'pocket', level: PASSIVE_LEVELS }, { id: 'legs', level: 1 }],
    )
    expect(chestLevels(run)).toEqual([
      { kind: 'weapon', id: 'slipper', level: 3 },
      { kind: 'weapon', id: 'whistle', level: 5 },
      { kind: 'passive', id: 'second-wind', level: 4 },
      { kind: 'passive', id: 'legs', level: 2 },
    ])
  })

  it('is one draw from the objects’ stream (after the size’s), seeded, and leaves the run’s generator where it was', () => {
    const make = (seed: number) =>
      holding(seed, [{ id: 'slipper', level: 2 }, { id: 'whistle', level: 1 }], [{ id: 'legs', level: 3 }, { id: 'pocket', level: 1 }])
    for (let seed = 0; seed < 40; seed++) {
      const run = make(seed)
      const other = make(seed)
      const levels = chestLevels(run)
      const expected = levels[Math.floor(afterSizeDraw(seed).next() * levels.length)]
      expect(openChest(run)).toEqual([expected])
      // The same seed picks the same.
      expect(openChest(other)).toEqual([expected])
      // The cards' and the crowd's streams are untouched.
      expect(run.rng.next()).toBe(createRng(seed).next())
      expect(run.crowdRng.next()).toBe(createRng((seed ^ CROWD_SEED_MIX) >>> 0).next())
      // Exactly one draw from the objects' stream past the size's.
      const stream = afterSizeDraw(seed)
      stream.next()
      expect(run.objects.rng.next()).toBe(stream.next())
    }
  })

  it('over many seeds it gives weapons and passives alike, never a full or evolved one', () => {
    const seen = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      const run = holding(
        seed,
        [{ id: 'card', level: 2 }, { id: 'steam', level: WEAPON_LEVELS }, { id: 'whistle', level: 2, evolved: true }],
        [{ id: 'legs', level: 1 }, { id: 'lungs', level: PASSIVE_LEVELS }],
      )
      const reward = openChest(run)[0]
      expect(reward).not.toBeNull()
      if (reward === null || (reward.kind !== 'weapon' && reward.kind !== 'passive')) throw new Error('not a level')
      seen.add(`${reward.kind}:${reward.id}`)
    }
    expect([...seen].sort()).toEqual(['passive:legs', 'weapon:card'])
  })
})

describe('opening a chest in a run', () => {
  it('a chest under Hagy opens in the step, and is gone', () => {
    const run = holding(9, [{ id: 'steam', level: 1 }])
    chestUnder(run)
    const events = collect(run, 1)
    expect(chests(events)).toEqual([{ kind: 'weapon', id: 'steam', level: 2 }])
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
    expect(run.choice).toBeNull()
  })

  it('`chest` says where the chest lay (its golden burst goes there), not where Hagy stands', () => {
    const run = holding(9, [{ id: 'steam', level: 1 }])
    const x = run.hagy.x + 0.4
    const y = run.hagy.y - 0.3
    placeLoot(run.loot, x, y, LOOT_CHEST, 0, run.config.loot)
    const events = collect(run, 1)
    const opened = events.find((e) => e.type === 'chest')
    expect(opened).toMatchObject({ type: 'chest', x, y })
  })

  it('a level on the legs makes Hagy faster from the next step', () => {
    const run = holding(10, [], [{ id: 'legs', level: 1 }])
    const plain = holding(10, [], [{ id: 'legs', level: 1 }])
    chestUnder(run)
    collect(run, 1)
    close(run)
    collect(plain, 1)
    expect(run.stats.speedScale).toBe(LEGS_SPEED[1])
    const right: StepInput = [{ type: 'move', vector: { x: 1, y: 0 } }]
    collect(run, 180, FRAME, right)
    collect(plain, 180, FRAME, right)
    expect(run.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed * LEGS_SPEED[1], 9)
    expect(plain.hagy.vx).toBeCloseTo(HAGY_TUNING.maxSpeed * LEGS_SPEED[0], 9)
    expect(run.hagy.vx).toBeGreaterThan(plain.hagy.vx)
  })

  it('with a level-up in the same step, no card offers the evolution the chest just gave', () => {
    const config: RunConfig = { ...BARE, offers: { ...BARE.offers, maxWeapons: 1, maxPassives: 1 } }
    const run = holding(11, [{ id: 'card', level: WEAPON_LEVELS }], [{ id: 'pocket', level: 1 }], config)
    chestUnder(run)
    dropXp(run.tokens, run.hagy.x, run.hagy.y, xpToNext(1, run.config.xp))
    const events = collect(run, 1)
    expect(events.some((e) => e.type === 'levelUp')).toBe(false)
    expect(chests(events)).toEqual([{ kind: 'evolve', weapon: 'card', evolved: 'red-card' }])
    // The cards follow the chest once it is closed.
    expect(close(run).some((e) => e.type === 'levelUp')).toBe(true)
    expect(run.choice).not.toBeNull()
    expect(run.choice?.offers.some((o) => o.kind === 'evolve')).toBe(false)
    expect(run.choice?.offers).toContainEqual({ kind: 'passive', id: 'pocket', level: 2 })
  })

  it('with a level-up in the same step, the card for the item the chest raised shows the level after it', () => {
    const config: RunConfig = { ...BARE, offers: { ...BARE.offers, maxWeapons: 1, maxPassives: 0 } }
    const run = holding(12, [{ id: 'whistle', level: 2 }], [], config)
    chestUnder(run)
    dropXp(run.tokens, run.hagy.x, run.hagy.y, xpToNext(1, run.config.xp))
    const events = collect(run, 1)
    expect(chests(events)).toEqual([{ kind: 'weapon', id: 'whistle', level: 3 }])
    close(run)
    expect(run.choice?.offers).toContainEqual({ kind: 'weapon', id: 'whistle', level: 4 })
  })

  it('holds the run until its reel is closed, and opens no choice by itself', () => {
    const run = holding(13, [{ id: 'whistle', level: WEAPON_LEVELS }], [{ id: 'lungs', level: 1 }])
    chestUnder(run)
    const events = collect(run, 1)
    expect(chests(events)).toHaveLength(1)
    expect(events.some((e) => e.type === 'levelUp')).toBe(false)
    expect(run.choice).toBeNull()
    expect(run.chest).not.toBeNull()
    const at = run.elapsed
    collect(run, 3)
    expect(run.elapsed).toBe(at)
    close(run)
    expect(run.chest).toBeNull()
    collect(run, 3)
    expect(run.elapsed).toBeCloseTo(at + 3 * FRAME, 9)
  })

  it('a chest lying under Hagy is not opened while a choice is open, and opens once it is picked', () => {
    const run = holding(14, [{ id: 'steam', level: 1 }])
    run.xp = xpToNext(1, run.config.xp)
    expect(openChoice(run)).toBe(true)
    chestUnder(run)
    expect(chests(collect(run, 30))).toEqual([])
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(1)
    const events = collect(run, 1, FRAME, [{ type: 'choose', index: 0 }])
    expect(run.choice).toBeNull()
    expect(chests(events)).toHaveLength(1)
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
  })

  it('with everything full and full health it never stays on the ground: it opens to coins', () => {
    const run = createRun(15, BARE)
    chestUnder(run)
    expect(chests(collect(run, 1))).toEqual([{ kind: 'coins', amount: FILLER_COINS }])
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
    expect(run.coins).toBe(FILLER_COINS)
    close(run)
    // Hurt, the next one heals instead.
    run.hagy.health = MAX - 20
    chestUnder(run)
    expect(chests(collect(run, 1))).toEqual([{ kind: 'health', amount: 20 }])
    expect(run.coins).toBe(FILLER_COINS)
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
  })
})

/** Two mini-bosses, 10 s apart. */
const TWO: BossTuning = {
  schedule: [
    { kind: 'mini-boss', at: 5000 },
    { kind: 'mini-boss', at: 15_000 },
  ],
  warning: 3000,
}

/** No crowd, no weapons, no objects and a Hagy who can't fall: only the bosses happen. */
function bossConfig(bosses: BossTuning): RunConfig {
  return { ...BARE, hagy: { ...HAGY_TUNING, maxHealth: 1e9 }, bosses }
}

function playTo(run: Run, until: Ms, dt: Ms = 50): GameEvent[] {
  const out: GameEvent[] = []
  while (run.elapsed < until) out.push(...step(run, dt, NONE, FULL_LIMITS))
  return out
}

describe('bosses leave chests', () => {
  it('every mini-boss leaves one where it fell', () => {
    const run = createRun(16, bossConfig(TWO))
    playTo(run, 5000)
    const first = run.boss.slot
    playTo(run, 15_000)
    const second = run.boss.slot
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
    // Far from Hagy, so neither is opened.
    run.enemies.x[first] = 14
    run.enemies.y[first] = -12
    damageEnemy(run.enemies, first, ENEMY_KINDS[MINI].health, createKillsEvent())
    step(run, 50, NONE, FULL_LIMITS)
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(1)
    run.enemies.x[second] = -13
    run.enemies.y[second] = -15
    damageEnemy(run.enemies, second, ENEMY_KINDS[MINI].health, createKillsEvent())
    step(run, 50, NONE, FULL_LIMITS)
    const places: [number, number][] = []
    for (let i = 0; i < run.loot.capacity; i++) {
      if (run.loot.alive[i] === 1 && run.loot.kind[i] === LOOT_CHEST) places.push([run.loot.x[i], run.loot.y[i]])
    }
    expect(places.sort((a, b) => a[0] - b[0])).toEqual([
      [-13, -15],
      [14, -12],
    ])
    // Each fall counts as a boss beaten, once.
    expect(run.bossesBeaten).toBe(2)
    playTo(run, run.elapsed + 1000)
    expect(run.bossesBeaten).toBe(2)
  })

  it('The Choir leaves none (checked by kind)', () => {
    const run = createRun(17, BARE)
    const slot = spawnEnemy(run.enemies, CHOIR, 5, -20, run.config.crowd.kinds)
    run.boss.arrival[slot] = 1
    run.boss.tracked = 1
    run.boss.slot = slot
    damageEnemy(run.enemies, slot, ENEMY_KINDS[CHOIR].health, createKillsEvent())
    stepBosses(run)
    expect(run.events).toContainEqual({ type: 'bossDown', boss: 'choir', x: 5, y: -20 })
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(0)
  })
})

describe('replay', () => {
  it('two runs with a mini-boss, its chest opened by walking over it, end with the same digest', () => {
    const config: RunConfig = {
      ...RUN_CONFIG,
      hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
      bosses: { schedule: [{ kind: 'mini-boss', at: 3000 }], warning: 1000 },
      startWeapons: ['card', 'steam'],
    }
    const play = (): { run: Run; events: GameEvent[] } => {
      const run = createRun(18, config)
      const events: GameEvent[] = []
      const frame = (input: StepInput) => {
        for (const e of step(run, 33, input, FULL_LIMITS)) {
          if (e.type !== 'kills' && e.type !== 'xp') events.push({ ...e } as GameEvent)
        }
        if (run.chest !== null) step(run, 0, [{ type: 'closeChest' }], FULL_LIMITS)
        if (run.choice !== null) step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
      }
      // The boss arrives at 3 s up the street and walks in; at 6 s it is still metres away.
      while (run.elapsed < 6000) frame(NONE)
      const boss = run.boss.slot
      expect(boss).toBeGreaterThanOrEqual(0)
      damageEnemy(run.enemies, boss, 1e9, createKillsEvent())
      for (let n = 0; n < 10 && liveLoot(run.loot, LOOT_CHEST) === 0; n++) frame(NONE)
      // Walk to the chest.
      const c = oldestLoot(run.loot, LOOT_CHEST)
      expect(Math.hypot(run.loot.x[c] - run.hagy.x, run.loot.y[c] - run.hagy.y)).toBeGreaterThan(3)
      for (let n = 0; n < 900 && run.loot.alive[c] === 1; n++) {
        const dx = run.loot.x[c] - run.hagy.x
        const dy = run.loot.y[c] - run.hagy.y
        const d = Math.hypot(dx, dy) || 1
        frame([{ type: 'move', vector: { x: dx / d, y: dy / d } }])
      }
      frame([{ type: 'releaseAll' }])
      return { run, events }
    }
    const a = play()
    const b = play()
    expect(a.events.some((e) => e.type === 'chest')).toBe(true)
    expect(runDigest(a.run)).toBe(runDigest(b.run))
    expect(a.events.map((e) => e.type)).toEqual(b.events.map((e) => e.type))
  })
})
