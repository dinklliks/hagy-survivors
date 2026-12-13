import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { BOSS_TUNING, NO_BOSSES, bossHealthShare, shownBoss, type BossTuning } from '../src/game/bosses.ts'
import { createKillsEvent, damageEnemy, kindIndex, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { LOOT_CHEST, liveLoot } from '../src/game/loot.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  BOSS_MOVES,
  BOSS_WARNING,
  CHOIR_AHEAD,
  CHOIR_AT,
  ENEMY_KINDS,
  MINI_BOSS_AT,
  MINI_BOSS_2_AT,
  SPAWN_HEIGHT,
  STREET_BOSSES,
  XP_TOKEN_BIG,
} from '../src/game/tuning.ts'
import type { GameEvent, Ms } from '../src/game/types.ts'
import { xpToNext } from '../src/game/xp.ts'

const BOSS = kindIndex('mini-boss')
const boss = ENEMY_KINDS[BOSS]
const megaphone = ENEMY_KINDS[kindIndex('megaphone')]

/** No crowd, no weapons and a Hagy who can't fall: only the bosses happen. */
function config(bosses: BossTuning): RunConfig {
  return {
    ...RUN_CONFIG,
    hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
    crowd: { ...CROWD_TUNING, waves: [] },
    bosses,
    startWeapons: [],
  }
}

/** The mini-boss at 5 s, announced 3 s ahead. */
const SOON: BossTuning = { schedule: [{ kind: 'mini-boss', at: 5000 }], warning: 3000 }

/** Steps until run time `until`, in `dt` frames, gathering every event but `kills`. */
function playTo(run: Run, until: Ms, dt: Ms = 50, limits = FULL_LIMITS): GameEvent[] {
  const out: GameEvent[] = []
  while (run.elapsed < until) {
    for (const e of step(run, dt, [], limits)) if (e.type !== 'kills') out.push(e)
  }
  return out
}

function bossSlots(run: Run): number[] {
  const out: number[] = []
  for (let i = 0; i < run.enemies.capacity; i++) {
    if (run.enemies.alive[i] === 1 && ENEMY_KINDS[run.enemies.kind[i]].boss) out.push(i)
  }
  return out
}

describe('the schedule', () => {
  it('the street’s mini-bosses come at 2:30 and 5:00 and The Choir at 7:00, each announced 3 s ahead', () => {
    expect(MINI_BOSS_AT).toBe(150_000)
    expect(MINI_BOSS_2_AT).toBe(300_000)
    expect(CHOIR_AT).toBe(420_000)
    expect(BOSS_WARNING).toBe(3000)
    expect(STREET_BOSSES).toEqual([
      { kind: 'mini-boss', at: MINI_BOSS_AT },
      { kind: 'mini-boss-2', at: MINI_BOSS_2_AT },
      { kind: 'choir', at: CHOIR_AT, ahead: CHOIR_AHEAD },
    ])
    expect(BOSS_TUNING).toEqual({ schedule: STREET_BOSSES, warning: BOSS_WARNING, moves: BOSS_MOVES })
    expect(RUN_CONFIG.bosses).toBe(BOSS_TUNING)
  })

  it('the mini-boss is a large, tough boss with a name and a face (or silhouette) in content.ts', () => {
    expect(boss.boss).toBe(true)
    expect(boss.radius).toBeGreaterThan(megaphone.radius)
    expect(boss.health).toBeGreaterThanOrEqual(megaphone.health * 10)
    expect(boss.damage).toBeGreaterThan(megaphone.damage)
    expect(CONTENT.bosses.find((b) => b.id === 'mini-boss')?.name.trim()).toBeTruthy()
  })

  it('comes at its time on the real street, after its warning', () => {
    const run = createRun(1, config(BOSS_TUNING))
    const before = playTo(run, MINI_BOSS_AT - BOSS_WARNING - 50)
    expect(before.filter((e) => e.type === 'bossWarning')).toEqual([])
    const after = playTo(run, MINI_BOSS_AT)
    expect(after.filter((e) => e.type === 'bossWarning')).toEqual([
      { type: 'bossWarning', boss: 'mini-boss', lead: BOSS_WARNING },
    ])
    expect(bossSlots(run)).toHaveLength(1)
  })
})

describe('the warning', () => {
  it('goes out once, `warning` ms ahead, with the time left; nobody comes before the time', () => {
    const run = createRun(2, config(SOON))
    expect(playTo(run, 1950)).toEqual([])
    const warned = playTo(run, 2000)
    expect(warned).toEqual([{ type: 'bossWarning', boss: 'mini-boss', lead: 3000 }])
    expect(playTo(run, 4950)).toEqual([])
    expect(bossSlots(run)).toEqual([])
    expect(shownBoss(run)).toBeNull()
  })

  it('a step that overshoots the warning’s mark says how long is really left', () => {
    const run = createRun(3, config(SOON))
    playTo(run, 1980, 20)
    const events = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossWarning')
    expect(run.elapsed).toBe(2030)
    expect(events).toEqual([{ type: 'bossWarning', boss: 'mini-boss', lead: 2970 }])
  })

  it('no schedule, no warning and no boss', () => {
    const run = createRun(4, config(NO_BOSSES))
    expect(playTo(run, 10_000)).toEqual([])
    expect(run.boss.next).toBe(0)
    expect(bossSlots(run)).toEqual([])
  })
})

describe('the arrival', () => {
  it('appears at its time straight up the street from Hagy, at full health, and its bar shows', () => {
    const run = createRun(5, config(SOON))
    playTo(run, 5000)
    const slots = bossSlots(run)
    expect(slots).toHaveLength(1)
    const i = slots[0]
    expect(run.enemies.x[i]).toBeCloseTo(run.hagy.x, 9)
    expect(run.enemies.y[i]).toBeCloseTo(run.hagy.y - SPAWN_HEIGHT / 2, 9)
    expect(run.enemies.health[i]).toBe(boss.health)
    expect(run.boss).toMatchObject({ next: 1, warned: false, slot: i, tracked: 1 })
    expect(run.boss.arrival[i]).toBe(1)
    expect(shownBoss(run)).toBe('mini-boss')
    expect(bossHealthShare(run)).toBe(1)
  })

  it('comes once, and walks in at Hagy', () => {
    const run = createRun(6, config(SOON))
    playTo(run, 5000)
    const i = bossSlots(run)[0]
    const far = Math.hypot(run.enemies.x[i] - run.hagy.x, run.enemies.y[i] - run.hagy.y)
    playTo(run, 8000)
    expect(bossSlots(run)).toEqual([i])
    const near = Math.hypot(run.enemies.x[i] - run.hagy.x, run.enemies.y[i] - run.hagy.y)
    expect(far - near).toBeCloseTo(boss.speed * 3, 1)
  })

  it('comes whatever the cap, and waits for a slot only when the pool is completely full', () => {
    const capped = createRun(7, config(SOON))
    playTo(capped, 5000, 50, { enemyCap: 0 })
    expect(bossSlots(capped)).toHaveLength(1)

    const full = createRun(8, config(SOON))
    while (full.enemies.freeCount > 0) spawnEnemy(full.enemies, 0, 100, 100, full.config.crowd.kinds)
    playTo(full, 5100)
    expect(bossSlots(full)).toEqual([])
    expect(full.boss.next).toBe(0)
    // Make room: it comes on the next step.
    const kills = createKillsEvent()
    damageEnemy(full.enemies, 0, 1e9, kills)
    playTo(full, 5150)
    expect(bossSlots(full)).toHaveLength(1)
    expect(full.boss.next).toBe(1)
  })

  it('the bar follows its health', () => {
    const run = createRun(9, config(SOON))
    playTo(run, 5000)
    const i = run.boss.slot
    damageEnemy(run.enemies, i, boss.health / 4, createKillsEvent())
    expect(bossHealthShare(run)).toBeCloseTo(0.75, 9)
  })
})

describe('the drop', () => {
  it('goes down to damage like anyone and drops one big token, worth about a level', () => {
    const run = createRun(10, config(SOON))
    playTo(run, 5000)
    const i = run.boss.slot
    const x = run.enemies.x[i]
    const y = run.enemies.y[i]
    const kills = createKillsEvent()
    expect(damageEnemy(run.enemies, i, boss.health, kills)).toBe(true)
    expect(kills.count).toBe(1)
    const t = run.tokens
    const dropped: number[] = []
    for (let k = 0; k < t.capacity; k++) {
      if (t.alive[k] === 1 && t.x[k] === x && t.y[k] === y) dropped.push(t.value[k])
    }
    expect(dropped).toEqual([boss.xp])
    expect(boss.xp).toBeGreaterThanOrEqual(XP_TOKEN_BIG)
    expect(boss.xp).toBeGreaterThanOrEqual(megaphone.xp * 10)
    // About a whole level when it comes (level 6 or 7 at 2:30).
    expect(boss.xp).toBeGreaterThanOrEqual(xpToNext(6) * 0.9)
  })

  it('a fallen boss sends one `bossDown` where it fell, in the step it falls', () => {
    const run = createRun(13, config(SOON))
    playTo(run, 5000)
    const i = run.boss.slot
    run.enemies.x[i] = 2.5
    run.enemies.y[i] = -4
    damageEnemy(run.enemies, i, boss.health, createKillsEvent())
    const events = step(run, 50, [], FULL_LIMITS)
    expect(events.filter((e) => e.type === 'bossDown')).toEqual([{ type: 'bossDown', boss: 'mini-boss', x: 2.5, y: -4 }])
    expect(playTo(run, 8000).filter((e) => e.type === 'bossDown')).toEqual([])
  })

  it('a boss still standing sends no `bossDown`', () => {
    const run = createRun(14, config(SOON))
    expect(playTo(run, 8000).filter((e) => e.type === 'bossDown')).toEqual([])
  })

  it('a fallen boss’s bar goes at once, and a shouter taking its slot isn’t mistaken for it', () => {
    const run = createRun(11, config(SOON))
    playTo(run, 5000)
    const i = run.boss.slot
    damageEnemy(run.enemies, i, boss.health, createKillsEvent())
    expect(shownBoss(run)).toBeNull()
    expect(bossHealthShare(run)).toBe(0)
    playTo(run, 5050)
    expect(run.boss.slot).toBe(-1)
    expect(spawnEnemy(run.enemies, 0, 3, 3, run.config.crowd.kinds)).toBe(i)
    expect(shownBoss(run)).toBeNull()
  })
})

/** Two mini-bosses 10 s apart (5 s and 15 s), each announced 3 s ahead. */
const TWO: BossTuning = {
  schedule: [
    { kind: 'mini-boss', at: 5000 },
    { kind: 'mini-boss', at: 15_000 },
  ],
  warning: 3000,
}

/** A run with both of TWO's mini-bosses up: their slots, first arrival first. */
function twoUp(seed: number): { run: Run; first: number; second: number } {
  const run = createRun(seed, config(TWO))
  playTo(run, 5000)
  const first = run.boss.slot
  playTo(run, 15_000)
  const second = run.boss.slot
  return { run, first, second }
}

/** Puts boss `i` far from Hagy (so its token isn't picked up) and knocks it down. */
function fell(run: Run, i: number, x: number, y: number): void {
  run.enemies.x[i] = x
  run.enemies.y[i] = y
  damageEnemy(run.enemies, i, boss.health, createKillsEvent())
}

describe('more than one boss up', () => {
  it('tracks both, and the bar shows the latest arrival', () => {
    const { run, first, second } = twoUp(20)
    expect(bossSlots(run).sort((a, b) => a - b)).toEqual([first, second].sort((a, b) => a - b))
    expect(first).not.toBe(second)
    expect(run.boss.tracked).toBe(2)
    expect(run.boss.arrival[first]).toBe(1)
    expect(run.boss.arrival[second]).toBe(2)
    expect(run.boss.slot).toBe(second)
    expect(shownBoss(run)).toBe('mini-boss')
  })

  it('the first one’s fall after the second arrived sends its `bossDown` at its own place', () => {
    const { run, first, second } = twoUp(21)
    fell(run, first, 14, -12)
    const events = step(run, 50, [], FULL_LIMITS)
    expect(events.filter((e) => e.type === 'bossDown')).toEqual([{ type: 'bossDown', boss: 'mini-boss', x: 14, y: -12 }])
    // The bar stays on the second, which still stands.
    expect(run.boss.slot).toBe(second)
    expect(run.boss.tracked).toBe(1)
    expect(run.boss.arrival[first]).toBe(0)
    expect(shownBoss(run)).toBe('mini-boss')
    expect(playTo(run, 18_000).filter((e) => e.type === 'bossDown')).toEqual([])
  })

  it('both falling in one step send two, in slot order, and the bar goes', () => {
    const { run, first, second } = twoUp(22)
    fell(run, first, 14, -12)
    fell(run, second, -13, -15)
    const downs = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossDown')
    const at = (i: number) => (i === first ? { x: 14, y: -12 } : { x: -13, y: -15 })
    const [lo, hi] = [first, second].sort((a, b) => a - b)
    expect(downs).toEqual([
      { type: 'bossDown', boss: 'mini-boss', ...at(lo) },
      { type: 'bossDown', boss: 'mini-boss', ...at(hi) },
    ])
    expect(run.boss.slot).toBe(-1)
    expect(run.boss.tracked).toBe(0)
    expect(shownBoss(run)).toBeNull()
    expect(bossHealthShare(run)).toBe(0)
  })

  it('when the shown boss falls, the bar moves to the boss still alive', () => {
    const { run, first, second } = twoUp(23)
    damageEnemy(run.enemies, first, boss.health / 2, createKillsEvent())
    fell(run, second, -13, -15)
    const downs = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossDown')
    expect(downs).toEqual([{ type: 'bossDown', boss: 'mini-boss', x: -13, y: -15 }])
    expect(run.boss.slot).toBe(first)
    expect(shownBoss(run)).toBe('mini-boss')
    expect(bossHealthShare(run)).toBeCloseTo(0.5, 9)
    // And when that one falls too, its own `bossDown` comes and the bar goes.
    fell(run, first, 14, -12)
    const last = step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossDown')
    expect(last).toEqual([{ type: 'bossDown', boss: 'mini-boss', x: 14, y: -12 }])
    expect(run.boss.slot).toBe(-1)
  })

  it('a slot reused by a shouter isn’t mistaken for a boss', () => {
    const { run, first, second } = twoUp(24)
    fell(run, first, 14, -12)
    step(run, 50, [], FULL_LIMITS)
    // The freed slot goes to the next spawn; that shouter's fall is no boss's.
    expect(spawnEnemy(run.enemies, 0, 12, -12, run.config.crowd.kinds)).toBe(first)
    expect(run.boss.arrival[first]).toBe(0)
    damageEnemy(run.enemies, first, 1e9, createKillsEvent())
    expect(step(run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossDown')).toEqual([])
    expect(run.boss.slot).toBe(second)

    // Even taken before the bosses' turn noticed the fall, the slot is forgotten, not reported.
    const other = twoUp(25)
    fell(other.run, other.first, 14, -12)
    expect(spawnEnemy(other.run.enemies, 0, 12, -12, other.run.config.crowd.kinds)).toBe(other.first)
    expect(step(other.run, 50, [], FULL_LIMITS).filter((e) => e.type === 'bossDown')).toEqual([])
    expect(other.run.boss.arrival[other.first]).toBe(0)
    expect(other.run.boss.tracked).toBe(1)
    expect(other.run.boss.slot).toBe(other.second)
  })

  it('the digest covers the tracking', () => {
    const a = twoUp(26).run
    const b = twoUp(26).run
    expect(runDigest(a)).toBe(runDigest(b))
    const i = a.boss.slot
    b.boss.arrival[i] = 7
    expect(runDigest(b)).not.toBe(runDigest(a))
  })
})

describe('replay', () => {
  it('two runs through the warning and the arrival end equal', () => {
    const a = createRun(12, config(SOON))
    const b = createRun(12, config(SOON))
    playTo(a, 7000, 33)
    playTo(b, 7000, 33)
    expect(runDigest(a)).toBe(runDigest(b))
    expect(liveCount(a.enemies)).toBe(1)
  })

  it('two runs through two mini-bosses and both falls end equal', () => {
    const runs = [twoUp(27), twoUp(27)]
    for (const { run, first, second } of runs) {
      fell(run, second, -13, -15)
      playTo(run, 16_000, 33)
      fell(run, first, 14, -12)
      playTo(run, 17_000, 33)
    }
    expect(runDigest(runs[0].run)).toBe(runDigest(runs[1].run))
    expect(runs[0].run.boss.tracked).toBe(0)
  })
})

describe('the second mini-boss', () => {
  const second = ENEMY_KINDS[kindIndex('mini-boss-2')]

  it('is a boss bigger and tougher than the first, worth more, with its own name in content.ts', () => {
    expect(second.boss).toBe(true)
    expect(second.radius).toBeGreaterThanOrEqual(boss.radius)
    expect(second.health).toBeGreaterThan(boss.health * 2)
    expect(second.damage).toBeGreaterThan(boss.damage)
    expect(second.xp).toBeGreaterThan(boss.xp)
    const name = CONTENT.bosses.find((b) => b.id === 'mini-boss-2')?.name
    expect(name?.trim()).toBeTruthy()
    expect(name).not.toBe(CONTENT.bosses.find((b) => b.id === 'mini-boss')?.name)
  })

  it('comes at 5:00 on the real street after its warning, with the first one still up shown second', () => {
    const run = createRun(31, config(BOSS_TUNING))
    playTo(run, MINI_BOSS_AT)
    const first = run.boss.slot
    expect(shownBoss(run)).toBe('mini-boss')
    const before = playTo(run, MINI_BOSS_2_AT - BOSS_WARNING - 50)
    expect(before.filter((e) => e.type === 'bossWarning')).toEqual([])
    const after = playTo(run, MINI_BOSS_2_AT)
    expect(after.filter((e) => e.type === 'bossWarning')).toEqual([
      { type: 'bossWarning', boss: 'mini-boss-2', lead: BOSS_WARNING },
    ])
    expect(shownBoss(run)).toBe('mini-boss-2')
    expect(run.boss.tracked).toBe(2)
    expect(run.boss.slot).not.toBe(first)
    expect(run.enemies.health[run.boss.slot]).toBe(second.health)
  })

  it('leaves a chest where it falls, like the first (H8, H9)', () => {
    const run = createRun(32, config({ schedule: [{ kind: 'mini-boss-2', at: 5000 }], warning: 3000 }))
    playTo(run, 5000)
    const i = run.boss.slot
    run.enemies.x[i] = 14
    run.enemies.y[i] = -12
    damageEnemy(run.enemies, i, second.health, createKillsEvent())
    const events = step(run, 50, [], FULL_LIMITS)
    expect(events.filter((e) => e.type === 'bossDown')).toEqual([{ type: 'bossDown', boss: 'mini-boss-2', x: 14, y: -12 }])
    expect(liveLoot(run.loot, LOOT_CHEST)).toBe(1)
    const l = run.loot
    let at: [number, number] | null = null
    for (let k = 0; k < l.capacity; k++) if (l.alive[k] === 1 && l.kind[k] === LOOT_CHEST) at = [l.x[k], l.y[k]]
    expect(at).toEqual([14, -12])
  })
})
