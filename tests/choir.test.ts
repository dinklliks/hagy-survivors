import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { bossHealthShare, shownBoss, type BossTuning } from '../src/game/bosses.ts'
import {
  CHOIR_TUNING,
  burstLetters,
  chantRing,
  choirAge,
  choirBeaten,
  choirCame,
  liveLetters,
  type ChoirLetters,
} from '../src/game/choir.ts'
import { kindIndex, liveCount, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { placeHagi } from '../src/game/pickups.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { NO_SELLER } from '../src/game/seller.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  BOSS_WARNING,
  CHOIR_AHEAD,
  CHOIR_AT,
  CHOIR_CHANT,
  CHOIR_GATHER,
  CHOIR_LETTER_DAMAGE,
  CHOIR_LETTER_LIFE,
  CHOIR_LETTER_RADIUS,
  CHOIR_LETTER_SPEED,
  CHOIR_RING_EVERY,
  CHOIR_RING_LETTERS,
  CHOIR_RING_START,
  CHOIR_SPIT_EVERY,
  CHOIR_SPIT_GROUP,
  CHOIR_SPIT_KINDS,
  CHOIR_SPIT_SPREAD,
  ENEMY_KINDS,
  HAGY_MAX_SPEED,
  HAGY_RADIUS,
  RAGE_BOSS_SHARE,
  RAGE_BOSS_SLOW,
  STREET_WAVES,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, Ms } from '../src/game/types.ts'

const CHOIR = kindIndex('choir')
const KID = kindIndex('kid')
const MEGAPHONE = kindIndex('megaphone')
const MINI_BOSS = kindIndex('mini-boss')
const choirKind = ENEMY_KINDS[CHOIR]
const FULL = choirKind.health

/** The Choir at 2 s, announced 1 s ahead, `ahead` metres up the street. */
function soon(ahead = 5): BossTuning {
  return { schedule: [{ kind: 'choir', at: 2000, ahead }], warning: 1000 }
}
const ARRIVAL: Ms = 2000

/** A Choir that stays where it forms (for the rings' geometry). */
const STILL_KINDS: readonly EnemyKindTuning[] = ENEMY_KINDS.map((k) => (k.id === 'choir' ? { ...k, speed: 0 } : k))

/** No crowd, no weapons and a Hagy who can't fall: only The Choir happens. */
function config(over: Partial<RunConfig> = {}): RunConfig {
  return {
    ...RUN_CONFIG,
    hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
    crowd: { ...CROWD_TUNING, waves: [] },
    bosses: soon(),
    startWeapons: [],
    // No wandering seller: these tests jump the clock past 4:00 and count every event.
    seller: NO_SELLER,
    ...over,
  }
}

function still(ahead = 10): RunConfig {
  return config({ crowd: { ...CROWD_TUNING, waves: [], kinds: STILL_KINDS }, bosses: soon(ahead) })
}

/** Steps until run time `until` (or the run's end), in `dt` frames, gathering every event but `kills`. */
function playTo(run: Run, until: Ms, dt: Ms = 50): GameEvent[] {
  const out: GameEvent[] = []
  while (run.elapsed < until && run.result === null) {
    for (const e of step(run, dt, [], FULL_LIMITS)) if (e.type !== 'kills') out.push(e)
  }
  return out
}

/** Steps `count` frames of `dt`, picking the first card at once, gathering every event. */
function frames(run: Run, count: number, dt: Ms = 16): GameEvent[] {
  const out: GameEvent[] = []
  for (let n = 0; n < count; n++) {
    out.push(...step(run, dt, run.choice !== null ? [{ type: 'choose', index: 0 }] : [], FULL_LIMITS))
  }
  return out
}

function nonBosses(run: Run): number {
  let n = 0
  const kinds = run.config.crowd.kinds
  for (let i = 0; i < run.enemies.capacity; i++) {
    if (run.enemies.alive[i] === 1 && !kinds[run.enemies.kind[i]].boss) n++
  }
  return n
}

function liveSlots(letters: ChoirLetters): number[] {
  const out: number[] = []
  for (let i = 0; i < letters.capacity; i++) if (letters.alive[i] === 1) out.push(i)
  return out
}

/** An angle in [0, 2π). */
function norm(a: number): number {
  const t = a % (2 * Math.PI)
  return t < 0 ? t + 2 * Math.PI : t
}

describe('tuning', () => {
  it('reads its numbers from tuning.ts', () => {
    expect(CHOIR_TUNING).toEqual({
      gather: CHOIR_GATHER,
      ringEvery: CHOIR_RING_EVERY,
      ringLetters: CHOIR_RING_LETTERS,
      ringStart: CHOIR_RING_START,
      letterSpeed: CHOIR_LETTER_SPEED,
      letterRadius: CHOIR_LETTER_RADIUS,
      letterDamage: CHOIR_LETTER_DAMAGE,
      letterLife: CHOIR_LETTER_LIFE,
      spitEvery: CHOIR_SPIT_EVERY,
      spitGroup: CHOIR_SPIT_GROUP,
      spitSpread: CHOIR_SPIT_SPREAD,
      spitKinds: CHOIR_SPIT_KINDS,
    })
    expect(RUN_CONFIG.choir).toBe(CHOIR_TUNING)
    expect(CHOIR_CHANT).toBe('חאגאי')
  })

  it('is a giant, tough, slow boss with a name in content.ts', () => {
    const mini = ENEMY_KINDS[MINI_BOSS]
    expect(choirKind.boss).toBe(true)
    expect(choirKind.radius).toBeGreaterThan(2 * mini.radius)
    expect(choirKind.health).toBeGreaterThanOrEqual(5 * mini.health)
    expect(choirKind.speed).toBeLessThan(HAGY_MAX_SPEED / 3)
    expect(CONTENT.bosses.find((b) => b.id === 'choir')?.name.trim()).toBeTruthy()
  })

  it('its letters are slow and large, and a ring is a wall up close but has gaps further out', () => {
    expect(CHOIR_LETTER_SPEED).toBeLessThan(HAGY_MAX_SPEED)
    expect(CHOIR_LETTER_RADIUS).toBeGreaterThanOrEqual(0.3)
    const gapAt = (r: number) => 2 * r * Math.sin(Math.PI / CHOIR_RING_LETTERS)
    const through = 2 * (CHOIR_LETTER_RADIUS + HAGY_RADIUS)
    expect(gapAt(choirKind.radius * CHOIR_RING_START)).toBeLessThan(through)
    expect(gapAt(CHOIR_AHEAD)).toBeGreaterThan(through)
    // Every ring is the chant over and over.
    expect(CHOIR_RING_LETTERS % CHOIR_CHANT.length).toBe(0)
  })

  it('the groups it spits are ordinary shouters', () => {
    for (const id of CHOIR_SPIT_KINDS) expect(ENEMY_KINDS[kindIndex(id)].boss).toBe(false)
    expect(CHOIR_SPIT_GROUP).toBeGreaterThan(0)
  })
})

describe('the arrival', () => {
  it('comes at 7:00 on the real street, after its warning, in sight up the street', () => {
    const run = createRun(1, config({ bosses: RUN_CONFIG.bosses }))
    // Skip the mini-boss's part of the schedule.
    run.boss.next = RUN_CONFIG.bosses.schedule.findIndex((b) => b.kind === 'choir')
    run.elapsed = CHOIR_AT - BOSS_WARNING - 1000
    expect(playTo(run, CHOIR_AT - BOSS_WARNING - 50)).toEqual([])
    expect(playTo(run, CHOIR_AT - BOSS_WARNING)).toEqual([{ type: 'bossWarning', boss: 'choir', lead: BOSS_WARNING }])
    playTo(run, CHOIR_AT - 50)
    expect(choirCame(run)).toBe(false)
    playTo(run, CHOIR_AT)
    expect(choirCame(run)).toBe(true)
    const slot = run.choir.slot
    expect(run.enemies.kind[slot]).toBe(CHOIR)
    expect(run.enemies.x[slot]).toBeCloseTo(run.hagy.x, 9)
    expect(run.enemies.y[slot]).toBeCloseTo(run.hagy.y - CHOIR_AHEAD, 9)
  })

  it('forms with full health, its bar in the boss row, and starts its clock', () => {
    const run = createRun(2, config())
    const events = playTo(run, ARRIVAL)
    expect(events).toEqual([{ type: 'bossWarning', boss: 'choir', lead: 1000 }])
    expect(run.choir.since).toBe(ARRIVAL)
    expect(choirAge(run)).toBe(0)
    expect(run.enemies.health[run.choir.slot]).toBe(FULL)
    expect(run.boss.slot).toBe(run.choir.slot)
    expect(shownBoss(run)).toBe('choir')
    expect(bossHealthShare(run)).toBe(1)
    expect(run.result).toBeNull()
  })

  it('pulls every shouter left on the street into it: no XP, no kills; a boss stays', () => {
    const run = createRun(3, config())
    playTo(run, ARRIVAL - 100)
    const kinds = run.config.crowd.kinds
    spawnEnemy(run.enemies, KID, 4, 6, kinds)
    spawnEnemy(run.enemies, KID, -9, 2, kinds)
    spawnEnemy(run.enemies, MEGAPHONE, 3, -12, kinds)
    const mini = spawnEnemy(run.enemies, MINI_BOSS, -6, -6, kinds)
    playTo(run, ARRIVAL)
    expect(nonBosses(run)).toBe(0)
    expect(run.enemies.alive[mini]).toBe(1)
    expect(liveCount(run.enemies)).toBe(2)
    expect(run.kills).toBe(0)
    expect(run.tokens.freeCount).toBe(run.tokens.capacity)
    const g = run.choir.gathered
    expect(g.count).toBe(3)
    expect(Array.from(g.kind.subarray(0, 3)).sort()).toEqual([KID, KID, MEGAPHONE].sort())
    // The bar is The Choir's, the last boss to arrive.
    expect(shownBoss(run)).toBe('choir')
  })

  it('stops the regular spawns: from then on only its spat groups bring shouters', () => {
    const run = createRun(4, config({ crowd: CROWD_TUNING }))
    playTo(run, ARRIVAL - 50)
    expect(nonBosses(run)).toBeGreaterThan(0)
    playTo(run, ARRIVAL)
    expect(nonBosses(run)).toBe(0)
    const firstSpit = ARRIVAL + CHOIR_GATHER + CHOIR_SPIT_EVERY / 2
    playTo(run, firstSpit - 50)
    expect(nonBosses(run)).toBe(0)
    playTo(run, firstSpit)
    expect(nonBosses(run)).toBe(CHOIR_SPIT_GROUP)
    expect(run.choir.spits).toBe(1)
  })
})

describe('the rings of letters', () => {
  it('none while it forms; the first ring as it has formed, then one every CHOIR_RING_EVERY', () => {
    const run = createRun(5, still())
    playTo(run, ARRIVAL + CHOIR_GATHER - 50)
    expect(liveLetters(run.choir.letters)).toBe(0)
    playTo(run, ARRIVAL + CHOIR_GATHER)
    expect(run.choir.rings).toBe(1)
    expect(liveLetters(run.choir.letters)).toBe(CHOIR_RING_LETTERS)
    playTo(run, ARRIVAL + CHOIR_GATHER + CHOIR_RING_EVERY - 50)
    expect(run.choir.rings).toBe(1)
    playTo(run, ARRIVAL + CHOIR_GATHER + CHOIR_RING_EVERY)
    expect(run.choir.rings).toBe(2)
  })

  it('a ring: evenly round it, out of its head, flying straight out, the chant reading right to left across its top', () => {
    const run = createRun(6, still())
    playTo(run, ARRIVAL + CHOIR_GATHER)
    const slot = run.choir.slot
    const cx = run.enemies.x[slot]
    const cy = run.enemies.y[slot]
    const l = run.choir.letters
    const slots = liveSlots(l)
    expect(slots).toHaveLength(CHOIR_RING_LETTERS)
    const gap = (2 * Math.PI) / CHOIR_RING_LETTERS
    slots.forEach((i, k) => {
      expect(Math.hypot(l.x[i] - cx, l.y[i] - cy)).toBeCloseTo(choirKind.radius * CHOIR_RING_START, 9)
      expect(Math.hypot(l.vx[i], l.vy[i])).toBeCloseTo(CHOIR_LETTER_SPEED, 9)
      // Straight out from its centre.
      expect(Math.atan2(l.vy[i], l.vx[i])).toBeCloseTo(Math.atan2(l.y[i] - cy, l.x[i] - cx), 9)
      expect(norm(Math.atan2(l.vy[i], l.vx[i]))).toBeCloseTo(norm(-Math.PI / 2 - k * gap), 9)
      expect(l.glyph[i]).toBe(k % CHOIR_CHANT.length)
      expect(l.life[i]).toBe(CHOIR_LETTER_LIFE)
    })
    // The first letter (ח) at the top, the next one (א) to its left: right to left.
    const [first, second] = slots
    expect(l.x[first]).toBeCloseTo(cx, 9)
    expect(l.y[first]).toBeLessThan(cy)
    expect(l.x[second]).toBeLessThan(l.x[first])
  })

  it('every second ring is turned half a gap, so one gap is no hiding place', () => {
    const run = createRun(7, still())
    playTo(run, ARRIVAL + CHOIR_GATHER)
    const l = run.choir.letters
    const firstRing = new Set(liveSlots(l))
    playTo(run, ARRIVAL + CHOIR_GATHER + CHOIR_RING_EVERY)
    const second = liveSlots(l).filter((i) => !firstRing.has(i))
    expect(second).toHaveLength(CHOIR_RING_LETTERS)
    const gap = (2 * Math.PI) / CHOIR_RING_LETTERS
    expect(norm(Math.atan2(l.vy[second[0]], l.vx[second[0]]))).toBeCloseTo(norm(-Math.PI / 2 + gap / 2), 9)
  })

  it('letters fly at their speed and are gone after their life', () => {
    const run = createRun(8, still(12))
    const fired = ARRIVAL + CHOIR_GATHER
    playTo(run, fired)
    const l = run.choir.letters
    const i = liveSlots(l)[0]
    const x0 = l.x[i]
    const y0 = l.y[i]
    playTo(run, fired + 1000)
    expect(Math.hypot(l.x[i] - x0, l.y[i] - y0)).toBeCloseTo(CHOIR_LETTER_SPEED, 6)
    playTo(run, fired + CHOIR_LETTER_LIFE - 50)
    expect(l.alive[i]).toBe(1)
    playTo(run, fired + CHOIR_LETTER_LIFE)
    expect(l.alive[i]).toBe(0)
  })

  it('a letter that reaches Hagy bursts and hurts him; a ring whose gap he stands in passes him', () => {
    // Hagy stands still 10 m below a Choir that doesn't move: the first ring's two lowest letters
    // pass either side of him, the second ring (turned half a gap) sends one straight at him. It
    // spits nobody here: its first group (kids) would reach him and hurt him by touch in this time.
    const base = still(10)
    const run = createRun(9, { ...base, choir: { ...base.choir, spitKinds: [] } })
    const first = ARRIVAL + CHOIR_GATHER
    const events = playTo(run, first + CHOIR_RING_EVERY)
    expect(events.filter((e) => e.type === 'hurt')).toEqual([])
    const before = liveLetters(run.choir.letters)
    const later = playTo(run, first + CHOIR_RING_EVERY + 3500)
    const hurts = later.filter((e) => e.type === 'hurt')
    expect(hurts).toHaveLength(1)
    expect(hurts[0]).toMatchObject({ type: 'hurt', damage: CHOIR_LETTER_DAMAGE })
    expect(run.hagy.health).toBe(run.stats.hagy.maxHealth - CHOIR_LETTER_DAMAGE)
    expect(before).toBeGreaterThan(0)
  })

  it('bursts on him without hurting while he is protected or in Hagy Mode', () => {
    const run = createRun(10, still(10))
    playTo(run, ARRIVAL)
    const l = run.choir.letters

    function letterOnHim(): number {
      chantRing(run, run.choir.slot)
      const i = liveSlots(l)[0]
      l.x[i] = run.hagy.x
      l.y[i] = run.hagy.y
      l.vx[i] = 0
      l.vy[i] = 0
      return i
    }

    run.hagy.protection = 1000
    let i = letterOnHim()
    expect(step(run, 16, [], FULL_LIMITS).filter((e) => e.type === 'hurt')).toEqual([])
    expect(l.alive[i]).toBe(0)

    run.hagy.protection = 0
    run.rageLeft = 2000
    i = letterOnHim()
    expect(step(run, 16, [], FULL_LIMITS).filter((e) => e.type === 'hurt')).toEqual([])
    expect(l.alive[i]).toBe(0)

    run.rageLeft = 0
    i = letterOnHim()
    const hurt = step(run, 16, [], FULL_LIMITS).filter((e) => e.type === 'hurt')
    expect(hurt).toEqual([{ type: 'hurt', damage: CHOIR_LETTER_DAMAGE, health: run.hagy.health }])
    expect(l.alive[i]).toBe(0)
  })

  it('burstLetters bursts every letter touching him and only those', () => {
    const run = createRun(11, still(10))
    playTo(run, ARRIVAL)
    chantRing(run, run.choir.slot)
    const l = run.choir.letters
    const [a, b, c] = liveSlots(l)
    const reach = CHOIR_LETTER_RADIUS + run.stats.hagy.radius
    l.x[a] = run.hagy.x + reach * 0.99
    l.y[a] = run.hagy.y
    l.x[b] = run.hagy.x
    l.y[b] = run.hagy.y - reach * 0.5
    l.x[c] = run.hagy.x + reach * 1.01
    l.y[c] = run.hagy.y
    expect(burstLetters(run)).toBe(CHOIR_LETTER_DAMAGE)
    expect([l.alive[a], l.alive[b], l.alive[c]]).toEqual([0, 0, 1])
    expect(liveLetters(l)).toBe(CHOIR_RING_LETTERS - 2)
    // Nothing left touching him: no damage.
    expect(burstLetters(run)).toBe(0)
  })

  it('a ring with no free slots drops the letters it has no room for', () => {
    const run = createRun(12, still(10))
    playTo(run, ARRIVAL)
    const l = run.choir.letters
    const rings = Math.ceil(l.capacity / CHOIR_RING_LETTERS) + 1
    for (let n = 0; n < rings; n++) chantRing(run, run.choir.slot)
    expect(liveLetters(l)).toBe(l.capacity)
    expect(l.freeCount).toBe(0)
  })
})

describe('the spat groups', () => {
  it('a line of shouters across its mouth toward Hagy, of each kind in turn, with the row’s health', () => {
    const waves = [{ ...STREET_WAVES[0], rates: [], health: 1.5 }]
    const run = createRun(13, config({ crowd: { ...CROWD_TUNING, waves, kinds: STILL_KINDS }, bosses: soon(8) }))
    const firstSpit = ARRIVAL + CHOIR_GATHER + CHOIR_SPIT_EVERY / 2
    playTo(run, firstSpit)
    const pool = run.enemies
    const slot = run.choir.slot
    const kinds = run.config.crowd.kinds
    const spat: number[] = []
    for (let i = 0; i < pool.capacity; i++) if (pool.alive[i] === 1 && !kinds[pool.kind[i]].boss) spat.push(i)
    expect(spat).toHaveLength(CHOIR_SPIT_GROUP)
    const kind = kindIndex(CHOIR_SPIT_KINDS[0])
    const out = choirKind.radius + ENEMY_KINDS[kind].radius
    for (const i of spat) {
      expect(pool.kind[i]).toBe(kind)
      // Between it and Hagy (who stands below it), just outside its body.
      expect(pool.y[i]).toBeGreaterThan(pool.y[slot] + out - 0.2)
      expect(pool.health[i]).toBeCloseTo(ENEMY_KINDS[kind].health * 1.5, 9)
    }
    const xs = spat.map((i) => pool.x[i]).sort((p, q) => p - q)
    for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(CHOIR_SPIT_SPREAD * 0.5)

    playTo(run, firstSpit + CHOIR_SPIT_EVERY)
    expect(run.choir.spits).toBe(2)
    let second = 0
    const next = kindIndex(CHOIR_SPIT_KINDS[1 % CHOIR_SPIT_KINDS.length])
    for (let i = 0; i < pool.capacity; i++) if (pool.alive[i] === 1 && pool.kind[i] === next) second++
    expect(second).toBeGreaterThanOrEqual(next === kind ? 2 * CHOIR_SPIT_GROUP - 1 : CHOIR_SPIT_GROUP - 1)
  })
})

describe('Hagy Mode and "חגי" can’t skip the fight', () => {
  it('Hagy Mode takes only its fixed chunk and slows it; the fight goes on', () => {
    const run = createRun(14, config())
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    run.rage = 1
    const events = step(run, 16, [], FULL_LIMITS)
    expect(events.some((e) => e.type === 'rageStart')).toBe(true)
    expect(run.enemies.alive[slot]).toBe(1)
    expect(run.enemies.health[slot]).toBeCloseTo(FULL * (1 - RAGE_BOSS_SHARE), 9)
    expect(run.enemies.slow[slot]).toBeGreaterThan(RAGE_BOSS_SLOW - 100)
    expect(run.result).toBeNull()
    expect(shownBoss(run)).toBe('choir')
    // Whatever touches him in Hagy Mode is carded, but not The Choir.
    run.enemies.x[slot] = run.hagy.x
    run.enemies.y[slot] = run.hagy.y - 1
    frames(run, 10)
    expect(run.enemies.alive[slot]).toBe(1)
    expect(run.enemies.health[slot]).toBeCloseTo(FULL * (1 - RAGE_BOSS_SHARE), 9)
    // And it still chants.
    playTo(run, ARRIVAL + CHOIR_GATHER + 100)
    expect(run.choir.rings).toBeGreaterThan(0)
  })

  it('Hagy Mode over and over never finishes a healthy Choir in one go', () => {
    const run = createRun(15, config())
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    for (let n = 1; n <= 5; n++) {
      run.rage = 1
      run.rageLeft = 0
      step(run, 16, [], FULL_LIMITS)
      expect(run.enemies.health[slot]).toBeCloseTo(FULL * (1 - n * RAGE_BOSS_SHARE), 6)
    }
    expect(run.result).toBeNull()
  })

  it('a "חגי" bubble takes only the chunk too: it keeps moving and its letters still hurt', () => {
    const run = createRun(16, config({ bosses: soon(9) }))
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    placeHagi(run.pickups, run.hagy.x, run.hagy.y)
    const events = step(run, 16, [], FULL_LIMITS)
    expect(events.some((e) => e.type === 'hagiStart')).toBe(true)
    expect(run.hagiLeft).toBeGreaterThan(0)
    expect(run.enemies.alive[slot]).toBe(1)
    expect(run.enemies.health[slot]).toBeCloseTo(FULL * (1 - RAGE_BOSS_SHARE), 9)
    // Not frozen: it drifts on, slowed.
    const y0 = run.enemies.y[slot]
    frames(run, 30)
    expect(run.enemies.y[slot]).toBeGreaterThan(y0)
    // A letter reaching him during the calm still hurts.
    chantRing(run, slot)
    const l = run.choir.letters
    const i = liveSlots(l)[0]
    l.x[i] = run.hagy.x
    l.y[i] = run.hagy.y
    expect(run.hagiLeft).toBeGreaterThan(0)
    const hurt = step(run, 16, [], FULL_LIMITS).filter((e) => e.type === 'hurt')
    expect(hurt).toHaveLength(1)
    expect(run.result).toBeNull()
  })
})

describe('winning', () => {
  it('beating The Choir ends the run with `runOver`, won', () => {
    const run = createRun(17, config({ startWeapons: ['card'] }))
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    run.enemies.health[slot] = 1
    expect(choirBeaten(run)).toBe(false)
    const events = playTo(run, ARRIVAL + 5000)
    const over = events.filter((e) => e.type === 'runOver')
    expect(over).toHaveLength(1)
    // Its fall comes right before the end, where it stood, for the effects.
    const down = events.filter((e) => e.type === 'bossDown')
    expect(down).toEqual([{ type: 'bossDown', boss: 'choir', x: run.enemies.x[slot], y: run.enemies.y[slot] }])
    expect(events.indexOf(down[0])).toBe(events.indexOf(over[0]) - 1)
    expect(run.result).not.toBeNull()
    expect(run.result!.won).toBe(true)
    expect(over[0]).toEqual({ type: 'runOver', result: run.result })
    expect(run.result!.elapsed).toBe(run.elapsed)
    expect(run.result!.kills).toBe(run.kills)
    expect(run.result!.kills).toBeGreaterThanOrEqual(1)
    expect(run.result!.weapons).toEqual(['card'])
    // The Choir counts as a boss beaten.
    expect(run.result!.bossesBeaten).toBe(1)
    expect(run.choir.slot).toBe(-1)
    // Over: nothing moves again.
    const digest = runDigest(run)
    expect(step(run, 16, [{ type: 'move', vector: { x: 1, y: 0 } }], FULL_LIMITS)).toEqual([])
    expect(runDigest(run)).toBe(digest)
  })

  it('a Hagy Mode chunk that finishes it wins too', () => {
    const run = createRun(18, config())
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    run.enemies.health[slot] = FULL * RAGE_BOSS_SHARE * 0.5
    run.rage = 1
    const events = step(run, 16, [], FULL_LIMITS)
    expect(events.map((e) => e.type)).toEqual(['rageStart', 'kills', 'bossDown', 'runOver'])
    expect(run.result?.won).toBe(true)
  })

  it('the win comes before a touch that would have ended him in the same step', () => {
    // Steam reaches The Choir 3 m up the street; a kid presses on a Hagy with 1 health left.
    const run = createRun(19, config({ hagy: { ...HAGY_TUNING, maxHealth: 1 }, startWeapons: ['steam'], bosses: soon(3) }))
    playTo(run, ARRIVAL)
    const slot = run.choir.slot
    run.enemies.health[slot] = 1
    spawnEnemy(run.enemies, KID, run.hagy.x + 0.6, run.hagy.y, run.config.crowd.kinds)
    const events = step(run, 16, [], FULL_LIMITS)
    expect(events.filter((e) => e.type === 'hurt')).toEqual([])
    expect(events.filter((e) => e.type === 'runOver')).toEqual([{ type: 'runOver', result: run.result }])
    expect(run.result?.won).toBe(true)
    expect(run.hagy.health).toBe(1)
  })

  it('health 0 is still a loss, with The Choir on', () => {
    const run = createRun(20, still(10))
    playTo(run, ARRIVAL)
    run.hagy.health = 1
    chantRing(run, run.choir.slot)
    const l = run.choir.letters
    const i = liveSlots(l)[0]
    l.x[i] = run.hagy.x
    l.y[i] = run.hagy.y
    step(run, 16, [], FULL_LIMITS)
    expect(run.result?.won).toBe(false)
  })
})

describe('a seeded full run', () => {
  /** Hagy can't fall, stands still and takes the first card each time. */
  const TOUGH: RunConfig = { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 1e9 } }

  /** Plays the real street to run time `until` (or its end) in 50 ms frames, gathering every event but `kills`. */
  function play(run: Run, until: Ms): GameEvent[] {
    const out: GameEvent[] = []
    while (run.elapsed < until && run.result === null) {
      const input =
        run.chest !== null
          ? [{ type: 'closeChest' } as const]
          : run.choice !== null
            ? [{ type: 'choose', index: 0 } as const]
            : []
      for (const e of step(run, 50, input, FULL_LIMITS)) if (e.type !== 'kills') out.push(e)
    }
    return out
  }

  it('reaches 7:00: the warnings, The Choir forms, the street flies into it, the rings and the groups start', () => {
    const run = createRun(2024, TOUGH)
    const before = play(run, CHOIR_AT - 50)
    expect(run.elapsed).toBe(CHOIR_AT - 50)
    expect(before.filter((e) => e.type === 'bossWarning')).toEqual([
      { type: 'bossWarning', boss: 'mini-boss', lead: BOSS_WARNING },
      { type: 'bossWarning', boss: 'mini-boss-2', lead: BOSS_WARNING },
      { type: 'bossWarning', boss: 'choir', lead: BOSS_WARNING },
    ])
    expect(choirCame(run)).toBe(false)
    expect(nonBosses(run)).toBeGreaterThan(5)

    play(run, CHOIR_AT)
    expect(run.choir.since).toBe(CHOIR_AT)
    expect(nonBosses(run)).toBe(0)
    expect(run.choir.gathered.count).toBeGreaterThan(5)
    expect(shownBoss(run)).toBe('choir')

    // The first ring as it has formed, the first group half a spit's time later.
    play(run, CHOIR_AT + CHOIR_GATHER + CHOIR_SPIT_EVERY / 2)
    expect(run.choir.rings).toBe(1 + Math.floor(CHOIR_SPIT_EVERY / 2 / CHOIR_RING_EVERY))
    expect(run.choir.spits).toBe(1)
    expect(run.result).toBeNull()
  }, 60_000)

  it('replays exactly through The Choir', () => {
    const a = createRun(7, TOUGH)
    const b = createRun(7, TOUGH)
    play(a, CHOIR_AT + 6000)
    play(b, CHOIR_AT + 6000)
    expect(runDigest(a)).toBe(runDigest(b))
    expect(choirCame(a)).toBe(true)
  }, 60_000)

  it('standing still with the cards he’s offered, he beats The Choir and wins', () => {
    const run = createRun(31, TOUGH)
    const events = play(run, 12 * 60_000)
    expect(run.result?.won).toBe(true)
    expect(run.result!.elapsed).toBeGreaterThan(CHOIR_AT)
    expect(events.filter((e) => e.type === 'runOver')).toEqual([{ type: 'runOver', result: run.result }])
  }, 60_000)
})
