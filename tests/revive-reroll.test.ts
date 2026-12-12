import { describe, expect, it } from 'vitest'
import { liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { offerKey, openChoice, rerollChoice } from '../src/game/offers.ts'
import { REVIVE_TUNING } from '../src/game/revive.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  ENEMY_KINDS,
  HAGY_HURT_PROTECTION,
  OFFER_COUNT,
  REVIVE_CLEAR_RADIUS,
  REVIVE_HEALTH,
  REVIVE_PROTECTION,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, InputAction, Offer } from '../src/game/types.ts'
import { xpToNext } from '../src/game/xp.ts'
import { NO_UPGRADES, applyUpgrades } from '../src/progress/upgrades.ts'

/** A test boss: big and slow, hurting like a kid (the real ones are in ENEMY_KINDS). */
const BOSS_KIND: EnemyKindTuning = { ...ENEMY_KINDS[0], radius: 0.8, speed: 0, health: 500, damage: 10, xp: 30, boss: true }
/** Kids stand still and hurt 10 a touch; the last kind is the test boss. */
const KINDS: readonly EnemyKindTuning[] = [{ ...ENEMY_KINDS[0], speed: 0, damage: 10 }, BOSS_KIND]
const KID = 0
const BOSS = 1

/** No spawns, no weapons, still shouters: each test places its own. */
const QUIET: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [], kinds: KINDS }, startWeapons: [] }
/** QUIET with the shop's revive bought. */
const REVIVE: RunConfig = applyUpgrades(QUIET, { ...NO_UPGRADES, revive: 1 })
/** QUIET (but armed, so the cards vary) with the shop's reroll bought. */
const REROLL: RunConfig = applyUpgrades({ ...QUIET, startWeapons: ['card'] }, { ...NO_UPGRADES, reroll: 1 })

const NONE: readonly InputAction[] = []
const keys = (offers: readonly Offer[]) => offers.map(offerKey)

function place(run: Run, kind: number, x: number, y: number): number {
  return spawnEnemy(run.enemies, kind, x, y, run.config.crowd.kinds)
}

/** Every event of one step but `kills` and `xp` (the reused reports), copied. */
function stepEvents(run: Run, dt: number, input: readonly InputAction[] = NONE): GameEvent[] {
  return step(run, dt, input, FULL_LIMITS).filter((e) => e.type !== 'kills' && e.type !== 'xp')
}

/** Hagy one hit from 0, a kid touching him. */
function dying(config: RunConfig): Run {
  const run = createRun(7, config)
  run.hagy.health = 4
  place(run, KID, 0.6, 0)
  return run
}

describe('the revive tuning', () => {
  it('reads tuning.ts; a run has none until it is bought', () => {
    expect(REVIVE_TUNING).toEqual({ count: 0, health: REVIVE_HEALTH, radius: REVIVE_CLEAR_RADIUS, protection: REVIVE_PROTECTION })
    expect(RUN_CONFIG.revive).toBe(REVIVE_TUNING)
    expect(REVIVE_HEALTH).toBe(0.5)
    expect(REVIVE_PROTECTION).toBeGreaterThan(HAGY_HURT_PROTECTION)
    expect(createRun(1).revives).toBe(0)
    expect(createRun(1, REVIVE).revives).toBe(1)
  })
})

describe('the revive', () => {
  it('without one, health 0 loses the run as before', () => {
    const run = dying(QUIET)
    const events = stepEvents(run, 16)
    expect(events.map((e) => e.type)).toEqual(['hurt', 'runOver'])
    expect(run.result?.won).toBe(false)
  })

  it('with one, health 0 brings him back at half health instead of ending the run', () => {
    const run = dying(REVIVE)
    const events = stepEvents(run, 16)
    expect(events.map((e) => e.type)).toEqual(['hurt', 'revive'])
    expect(events[0]).toMatchObject({ type: 'hurt', health: 0 })
    const max = run.stats.hagy.maxHealth
    expect(run.hagy.health).toBe(max * REVIVE_HEALTH)
    expect(events[1]).toEqual({ type: 'revive', health: max * REVIVE_HEALTH, cleared: 1, radius: REVIVE_CLEAR_RADIUS })
    expect(run.result).toBeNull()
    expect(run.revives).toBe(0)
    expect(run.hitsTaken).toBe(1)
    expect(run.hagy.protection).toBe(REVIVE_PROTECTION)
    // The run goes on.
    const elapsed = run.elapsed
    stepEvents(run, 16)
    expect(run.elapsed).toBe(elapsed + 16)
  })

  it('half of the upgraded max health', () => {
    const config = applyUpgrades(QUIET, { ...NO_UPGRADES, revive: 1, health: 3 })
    const run = dying(config)
    stepEvents(run, 16)
    expect(run.hagy.health).toBe(config.hagy.maxHealth * REVIVE_HEALTH)
  })

  it('clears the ordinary shouters within its radius (no XP, no kill, no rage), not those further or a boss', () => {
    const run = dying(REVIVE)
    const near = [place(run, KID, -1.5, 1), place(run, KID, 0, -2.5), place(run, KID, REVIVE_CLEAR_RADIUS + 0.3, 0)]
    const far = place(run, KID, 0, REVIVE_CLEAR_RADIUS + 2)
    const boss = place(run, BOSS, -1, -0.5)
    const events = stepEvents(run, 16)
    // The touching kid and the three near ones (a body reaching into the circle counts).
    expect(events.find((e) => e.type === 'revive')).toMatchObject({ cleared: 4 })
    for (const i of near) expect(run.enemies.alive[i]).toBe(0)
    expect(run.enemies.alive[far]).toBe(1)
    expect(run.enemies.alive[boss]).toBe(1)
    expect(liveCount(run.enemies)).toBe(2)
    expect(run.kills).toBe(0)
    expect(run.rage).toBe(0)
    expect(run.tokens.drops).toBe(0)
  })

  it('protects him for a while: a boss pressing on him hurts only once it runs out', () => {
    const run = dying(REVIVE)
    place(run, BOSS, -1, 0)
    stepEvents(run, 16)
    const health = run.hagy.health
    let hurtAt = -1
    for (let t = 0; t < REVIVE_PROTECTION + 200 && hurtAt < 0; t += 50) {
      if (stepEvents(run, 50).some((e) => e.type === 'hurt')) hurtAt = t + 50
    }
    expect(hurtAt).toBeGreaterThanOrEqual(REVIVE_PROTECTION)
    expect(run.hagy.health).toBe(health - BOSS_KIND.damage)
  })

  it('works once a run: the next time health hits 0 the run is lost', () => {
    const run = dying(REVIVE)
    stepEvents(run, 16)
    run.hagy.health = 4
    run.hagy.protection = 0
    place(run, KID, 0.6, 0)
    const events = stepEvents(run, 16)
    expect(events.map((e) => e.type)).toEqual(['hurt', 'runOver'])
    expect(run.result?.won).toBe(false)
    expect(run.result?.hitsTaken).toBe(2)
  })

  it('replays the same (no chance in it)', () => {
    const play = () => {
      const run = dying(REVIVE)
      place(run, KID, 1, 1)
      for (let k = 0; k < 40; k++) step(run, 16, k === 3 ? [{ type: 'move', vector: { x: 1, y: 0 } }] : NONE, FULL_LIMITS)
      return runDigest(run)
    }
    expect(play()).toBe(play())
  })
})

/** A run with a level-up choice open (its first level's XP gathered). */
function choosing(config: RunConfig, seed = 3, levels = 1): Run {
  const run = createRun(seed, config)
  let xp = 0
  for (let l = 1; l <= levels; l++) xp += xpToNext(l, config.xp)
  run.xp = xp
  expect(openChoice(run)).toBe(true)
  return run
}

describe('the reroll', () => {
  it('a run has none until it is bought', () => {
    expect(RUN_CONFIG.offers.rerolls).toBe(0)
    expect(createRun(1).rerolls).toBe(0)
    expect(createRun(1, REROLL).rerolls).toBe(1)
  })

  it('without one, a reroll does nothing', () => {
    const run = choosing({ ...REROLL, offers: { ...REROLL.offers, rerolls: 0 } })
    const before = run.choice
    expect(stepEvents(run, 0, [{ type: 'reroll' }])).toEqual([])
    expect(run.choice).toBe(before)
    expect(rerollChoice(run)).toBe(false)
  })

  it('rolls the open choice again for the same level, sends `reroll` and keeps the choice open', () => {
    const run = choosing(REROLL)
    const level = run.choice!.level
    const events = stepEvents(run, 0, [{ type: 'reroll' }])
    expect(events).toHaveLength(1)
    const event = events[0]
    if (event.type !== 'reroll') throw new Error(event.type)
    expect(event.level).toBe(level)
    expect(run.choice).toEqual({ level, offers: event.offers })
    expect(run.rerolls).toBe(0)
    // Three different cards, by the same rules.
    expect(new Set(keys(event.offers)).size).toBe(OFFER_COUNT)
    // Still choosing: no time passes until a pick.
    stepEvents(run, 16)
    expect(run.elapsed).toBe(0)
    expect(run.choice).not.toBeNull()
  })

  it('once a run: a second reroll does nothing', () => {
    const run = choosing(REROLL)
    stepEvents(run, 0, [{ type: 'reroll' }])
    const after = run.choice
    expect(stepEvents(run, 0, [{ type: 'reroll' }])).toEqual([])
    expect(run.choice).toBe(after)
  })

  it('is seeded: the same seed rolls the same new cards', () => {
    const a = choosing(REROLL, 11)
    const b = choosing(REROLL, 11)
    step(a, 0, [{ type: 'reroll' }], FULL_LIMITS)
    step(b, 0, [{ type: 'reroll' }], FULL_LIMITS)
    expect(keys(a.choice!.offers)).toEqual(keys(b.choice!.offers))
    expect(runDigest(a)).toBe(runDigest(b))
  })

  it('deals new cards on some seed (it is a real roll)', () => {
    let changed = false
    for (let seed = 1; seed <= 20 && !changed; seed++) {
      const run = choosing(REROLL, seed)
      const first = keys(run.choice!.offers).join()
      step(run, 0, [{ type: 'reroll' }], FULL_LIMITS)
      changed = keys(run.choice!.offers).join() !== first
    }
    expect(changed).toBe(true)
  })

  it('a pick in the same step takes a card from the new deal', () => {
    const a = choosing(REROLL, 5)
    const b = choosing(REROLL, 5)
    step(b, 0, [{ type: 'reroll' }], FULL_LIMITS)
    step(a, 0, [{ type: 'reroll' }, { type: 'choose', index: 1 }], FULL_LIMITS)
    expect(a.choice).toBeNull()
    expect(a.rerolls).toBe(0)
    step(b, 0, [{ type: 'choose', index: 1 }], FULL_LIMITS)
    expect(runDigest(a)).toBe(runDigest(b))
  })

  it('never rolls a choice the step’s pick just opened (the player hasn’t seen it)', () => {
    const run = choosing(REROLL, 5, 2)
    const events = stepEvents(run, 0, [{ type: 'choose', index: 0 }, { type: 'reroll' }])
    expect(events.map((e) => e.type)).not.toContain('reroll')
    // The next level's choice opened, with the reroll still there for it.
    expect(run.choice?.level).toBe(3)
    expect(run.rerolls).toBe(1)
  })
})
