// The three evolutions of task 30: steam + hot blood → the sauna, slipper + legs → the slipper
// storm, VAR + sharp eye → "VAR מכל הזוויות". Their offer rules (the card, the hint and the chest),
// their behaviour, the street objects, and the passives feeding them.
import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { openChest } from '../src/game/chest.ts'
import { createKillsEvent, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { rebuildGrid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { NO_OBJECTS, placeObject } from '../src/game/objects.ts'
import { pairHint, readyEvolutions } from '../src/game/offers.ts'
import { givePassive, statsFor } from '../src/game/passives.ts'
import {
  PROJECTILE_SLIPPER,
  PROJECTILE_STORM_SLIPPER,
  isBoomerang,
  liveProjectiles,
  stepProjectiles,
} from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  ALL_ANGLES_ARC,
  ALL_ANGLES_DAMAGE,
  ALL_ANGLES_LENGTH,
  ALL_ANGLES_LINES,
  ALL_ANGLES_SWEEP,
  ALL_ANGLES_WIDTH,
  ENEMY_KINDS,
  HOT_BLOOD_COOLDOWN,
  LUNGS_RADIUS,
  OBJECT_KINDS,
  SAUNA_COOLDOWN,
  SAUNA_DAMAGE,
  SAUNA_RADIUS_SCALE,
  SAUNA_SLOW,
  SHARP_EYE_DAMAGE,
  SLIPPER_LEVELS,
  SLIPPER_STORM_COUNT,
  SLIPPER_STORM_DAMAGE,
  SLIPPER_STORM_RADIUS,
  SLIPPER_STORM_SPEED,
  SLIPPER_STORM_TURN,
  STEAM_LEVELS,
  SUBSTEP,
  VAR_LEVELS,
  WEAPON_LEVELS,
} from '../src/game/tuning.ts'
import type { EvolvedWeaponId, GameEvent, Ms, PassiveId, WeaponId } from '../src/game/types.ts'
import { WEAPONS, giveWeapon, levelOf, stepWeapons } from '../src/game/weapons.ts'
import { saunaRadius, saunaTick, steamTick } from '../src/game/weapons/steam.ts'
import { throwSlippers, throwStorm } from '../src/game/weapons/slipper.ts'
import { fireAllAngles, fireBeam, stepBeam } from '../src/game/weapons/var.ts'
import { CONTENT } from '../src/content.ts'
import { cardView, hintText } from '../src/ui/level-up.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/**
 * No spawns, no bosses, no objects of their own, a Hagy who never falls, and tough shouters that
 * stand still and never hurt him: each test places its own.
 */
const STILL: RunConfig = {
  ...RUN_CONFIG,
  critChance: 0, // no critical hits: each hit does exactly its damage
  hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
  bosses: NO_BOSSES,
  objects: NO_OBJECTS,
  startWeapons: [],
  crowd: {
    ...CROWD_TUNING,
    waves: [],
    kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 })),
  },
}
const KID = kindIndex('kid')
const MINI = kindIndex('mini-boss')
const BIN = OBJECT_KINDS.findIndex((k) => k.id === 'bin')

/** The three new pairs: the weapon, its partner, what it evolves into. */
const PAIRS: readonly (readonly [WeaponId, PassiveId, EvolvedWeaponId])[] = [
  ['steam', 'hot-blood', 'sauna'],
  ['slipper', 'legs', 'slipper-storm'],
  ['var', 'sharp-eye', 'all-angles'],
]

/** A still run holding `weapon` at `level` (evolved if asked) and the passives given, numbers recomputed. */
function holding(
  weapon: WeaponId,
  passives: readonly (readonly [PassiveId, number])[] = [],
  evolved = false,
  level = WEAPON_LEVELS,
): Run {
  const run = createRun(1, STILL)
  const w = giveWeapon(run.weapons, weapon)
  w.level = level
  w.evolved = evolved
  for (const [id, n] of passives) givePassive(run.passives, id).level = n
  run.stats = statsFor(run)
  return run
}

/** A tough kid at (`x`, `y`); returns its slot. */
function kid(run: Run, x: number, y: number): number {
  return spawnEnemy(run.enemies, KID, x, y, run.config.crowd.kinds)
}

function hit(run: Run, slot: number): boolean {
  return run.enemies.health[slot] < 1000
}

/** Steps `count` frames of `dt`, returning every event (copied). */
function collect(run: Run, count: number, dt: Ms = 16): GameEvent[] {
  const events: GameEvent[] = []
  for (let n = 0; n < count; n++) events.push(...step(run, dt, [], FULL_LIMITS))
  return events
}

const broken = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'objectBroken')

// ---------- The offer rules ----------

describe('the three new pairs', () => {
  it('each is ready at the top level with its partner, and only then', () => {
    for (const [weapon, partner] of PAIRS) {
      expect(readyEvolutions(holding(weapon, [[partner, 1]])), weapon).toEqual([{ kind: 'evolve', id: weapon }])
      expect(readyEvolutions(holding(weapon, [[partner, 5]], false, WEAPON_LEVELS - 1)), weapon).toEqual([])
      expect(readyEvolutions(holding(weapon, [[partner, 1]], true)), weapon).toEqual([])
      // Another passive doesn't count (each one is some other weapon's partner, or none's).
      const others = (['pocket', 'lungs', 'legs', 'sharp-eye', 'hot-blood', 'second-wind'] as const).filter(
        (id) => id !== partner,
      )
      expect(readyEvolutions(holding(weapon, others.slice(0, 4).map((id) => [id, 5] as const))), weapon).toEqual([])
    }
  })

  it('the pair hint names the other half on both cards', () => {
    for (const [weapon, partner, evolved] of PAIRS) {
      const withPassive = holding('card', [[partner, 1]])
      expect(pairHint(withPassive, { kind: 'weapon', id: weapon, level: 1 })).toEqual({
        held: { kind: 'passive', id: partner },
        evolved,
      })
      const withWeapon = holding(weapon, [], false, 2)
      expect(pairHint(withWeapon, { kind: 'passive', id: partner, level: 1 })).toEqual({
        held: { kind: 'weapon', id: weapon },
        evolved,
      })
      // Once evolved, no hint.
      expect(pairHint(holding(weapon, [], true), { kind: 'passive', id: partner, level: 1 })).toBeNull()
    }
  })

  it('the hint reads short enough for a phone card (the legs’ is the longest, and wraps on 320 px)', () => {
    for (const [weapon, partner, evolved] of PAIRS) {
      for (const text of [
        hintText({ held: { kind: 'passive', id: partner }, evolved }),
        hintText({ held: { kind: 'weapon', id: weapon }, evolved }),
      ]) {
        expect(text.length, text).toBeLessThanOrEqual(25)
      }
    }
  })

  it('the evolution card shows the evolved form’s words and art', () => {
    for (const [weapon, , evolved] of PAIRS) {
      const view = cardView({ kind: 'evolve', id: weapon }, RUN_CONFIG)
      expect(view.tone).toBe('evolve')
      expect(view.icon).toBe(evolved)
      expect(view.name).toBe(CONTENT.cards.evolved[evolved].name)
      expect(view.text).toBe(CONTENT.cards.evolved[evolved].text)
      expect(view.name).not.toBe(CONTENT.cards.weapons[weapon].name)
    }
  })

  it('picking it evolves the weapon, sends `evolve` with the new id, and it goes at once', () => {
    for (const [weapon, partner, evolved] of PAIRS) {
      const run = holding(weapon, [[partner, 1]])
      run.weapons[0].cooldown = 300
      run.choice = { level: run.level, offers: [{ kind: 'evolve', id: weapon }] }
      const events = [...step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)]
      expect(events).toContainEqual({ type: 'evolve', weapon, evolved })
      expect(run.weapons[0]).toMatchObject({ id: weapon, level: WEAPON_LEVELS, evolved: true, cooldown: 0 })
    }
  })

  it('a chest gives each one when it is ready', () => {
    for (const [weapon, partner, evolved] of PAIRS) {
      const run = holding(weapon, [[partner, 2]])
      expect(openChest(run)[0]).toEqual({ kind: 'evolve', weapon, evolved })
      expect(run.weapons[0].evolved).toBe(true)
      expect(run.events).toContainEqual({ type: 'evolve', weapon, evolved })
    }
  })
})

// ---------- The sauna ----------

describe('the sauna (steam + hot blood)', () => {
  const TOP = STEAM_LEVELS[WEAPON_LEVELS - 1]

  it('its numbers: wider, harder and quicker than the top steam, and it slows', () => {
    expect(WEAPONS.steam.sauna).toEqual({
      damage: SAUNA_DAMAGE,
      cooldown: SAUNA_COOLDOWN,
      radiusScale: SAUNA_RADIUS_SCALE,
      slow: SAUNA_SLOW,
    })
    expect(SAUNA_DAMAGE).toBeGreaterThan(TOP.damage)
    expect(SAUNA_COOLDOWN).toBeLessThan(TOP.cooldown)
    expect(SAUNA_RADIUS_SCALE).toBeGreaterThan(1)
    // A tick comes before the slow runs out, so one standing in the heat stays slowed.
    expect(SAUNA_SLOW).toBeGreaterThan(SAUNA_COOLDOWN)
    expect(SAUNA_COOLDOWN).toBeGreaterThan(50)
  })

  it('reaches past the steam’s radius (lungs included) and slows whom it scalds', () => {
    const run = holding('steam', [['lungs', 2]], true)
    const def = run.stats.weapons.steam
    const level = levelOf(def, WEAPON_LEVELS)
    expect(level.radius).toBeCloseTo(TOP.radius * LUNGS_RADIUS[1], 12)
    expect(saunaRadius(def, level)).toBeCloseTo(TOP.radius * LUNGS_RADIUS[1] * SAUNA_RADIUS_SCALE, 12)
    const near = kid(run, 1, 0)
    const past = kid(run, 0, level.radius + 0.6)
    const far = kid(run, -(saunaRadius(def, level) + 1), 0)
    rebuildGrid(run.grid, run.enemies, 0, 0)
    expect(steamTick(run, level)).toBe(true)
    expect(hit(run, past)).toBe(false)
    run.enemies.health.fill(1000)
    expect(saunaTick(run, def, level)).toBe(true)
    for (const e of [near, past]) {
      expect(run.enemies.health[e]).toBe(1000 - SAUNA_DAMAGE)
      expect(run.enemies.slow[e]).toBe(SAUNA_SLOW)
    }
    expect(hit(run, far)).toBe(false)
    expect(run.enemies.slow[far]).toBe(0)
  })

  it('a plain steam tick slows nobody; a longer slow is kept', () => {
    const run = holding('steam', [], true)
    const def = run.stats.weapons.steam
    const level = levelOf(def, WEAPON_LEVELS)
    const a = kid(run, 1, 0)
    const b = kid(run, -1, 0)
    run.enemies.slow[b] = 5000
    rebuildGrid(run.grid, run.enemies, 0, 0)
    steamTick(run, level)
    expect(run.enemies.slow[a]).toBe(0)
    saunaTick(run, def, level)
    expect(run.enemies.slow[a]).toBe(SAUNA_SLOW)
    expect(run.enemies.slow[b]).toBe(5000)
  })

  it('a boss is scalded but never slowed', () => {
    const run = holding('steam', [], true)
    const def = run.stats.weapons.steam
    const boss = spawnEnemy(run.enemies, MINI, 1.5, 0, run.config.crowd.kinds)
    rebuildGrid(run.grid, run.enemies, 0, 0)
    expect(saunaTick(run, def, levelOf(def, WEAPON_LEVELS))).toBe(true)
    expect(run.enemies.health[boss]).toBe(1000 - SAUNA_DAMAGE)
    expect(run.enemies.slow[boss]).toBe(0)
  })

  it('in a run it ticks on its own cooldown, and a shouter in it walks slowed', () => {
    const walking: RunConfig = {
      ...STILL,
      crowd: { ...STILL.crowd, kinds: ENEMY_KINDS.map((k) => ({ ...k, health: 1e6, damage: 0 })) },
    }
    const make = (evolved: boolean): Run => {
      const run = createRun(1, walking)
      const w = giveWeapon(run.weapons, 'steam')
      w.level = WEAPON_LEVELS
      w.evolved = evolved
      run.stats = statsFor(run)
      spawnEnemy(run.enemies, KID, 3.0, 0, walking.crowd.kinds)
      return run
    }
    const sauna = make(true)
    const steam = make(false)
    const ticks: number[] = []
    for (let t = 0; t < 1000; t += 10) {
      const before = sauna.enemies.health[0]
      step(sauna, 10, [], FULL_LIMITS)
      step(steam, 10, [], FULL_LIMITS)
      if (sauna.enemies.health[0] < before) ticks.push(t)
    }
    expect(ticks.length).toBeGreaterThanOrEqual(3)
    for (let k = 2; k < ticks.length; k++) expect(ticks[k] - ticks[k - 1]).toBe(SAUNA_COOLDOWN)
    expect(sauna.enemies.slow[0]).toBeGreaterThan(0)
    // The slowed kid is further from Hagy than the one walking into plain steam.
    expect(sauna.enemies.x[0]).toBeGreaterThan(steam.enemies.x[0])
  })

  it('breaks a street object it reaches with nobody near', () => {
    const run = holding('steam', [], true)
    const def = run.stats.weapons.steam
    const r = saunaRadius(def, levelOf(def, WEAPON_LEVELS))
    // Past the plain steam's reach, inside the sauna's.
    placeObject(run.objects, 0, r - 0.1, BIN)
    expect(broken(collect(run, 3))).toMatchObject([{ type: 'objectBroken', object: 'bin' }])
  })

  it('sharp eye and hot blood feed it, the lungs widen it', () => {
    const stats = statsFor({
      config: RUN_CONFIG,
      passives: [
        { id: 'sharp-eye', level: 2 },
        { id: 'hot-blood', level: 4 },
      ],
    })
    expect(stats.weapons.steam.sauna.damage).toBeCloseTo(SAUNA_DAMAGE * SHARP_EYE_DAMAGE[1], 10)
    expect(stats.weapons.steam.sauna.cooldown).toBeCloseTo(SAUNA_COOLDOWN * HOT_BLOOD_COOLDOWN[3], 10)
    expect(stats.weapons.steam.sauna.radiusScale).toBe(SAUNA_RADIUS_SCALE)
    expect(stats.weapons.steam.sauna.slow).toBe(SAUNA_SLOW)
  })
})

// ---------- The slipper storm ----------

describe('the slipper storm (slipper + legs)', () => {
  const TOP = SLIPPER_LEVELS[WEAPON_LEVELS - 1]

  it('its numbers: more, bigger, harder slippers than the top slipper', () => {
    expect(WEAPONS.slipper.storm).toEqual({
      damage: SLIPPER_STORM_DAMAGE,
      count: SLIPPER_STORM_COUNT,
      speed: SLIPPER_STORM_SPEED,
      turn: SLIPPER_STORM_TURN,
      radius: SLIPPER_STORM_RADIUS,
    })
    expect(SLIPPER_STORM_COUNT).toBeGreaterThan(TOP.count)
    expect(SLIPPER_STORM_DAMAGE).toBeGreaterThan(TOP.damage)
    expect(SLIPPER_STORM_RADIUS).toBeGreaterThan(WEAPONS.slipper.radius)
    expect(isBoomerang(PROJECTILE_STORM_SLIPPER)).toBe(true)
    expect(isBoomerang(PROJECTILE_SLIPPER)).toBe(true)
  })

  it('throws a ring of storm slippers evenly all round, the first along his facing', () => {
    const run = holding('slipper', [], true)
    run.hagy.faceX = 0
    run.hagy.faceY = 1
    kid(run, 4, 0)
    const def = run.stats.weapons.slipper
    expect(throwStorm(run, def, levelOf(def, WEAPON_LEVELS))).toBe(true)
    const p = run.projectiles
    expect(liveProjectiles(p)).toBe(SLIPPER_STORM_COUNT)
    const angles: number[] = []
    for (let i = 0; i < p.capacity; i++) {
      if (p.alive[i] === 0) continue
      expect(p.kind[i]).toBe(PROJECTILE_STORM_SLIPPER)
      expect(p.damage[i]).toBe(SLIPPER_STORM_DAMAGE)
      expect(p.radius[i]).toBe(SLIPPER_STORM_RADIUS)
      expect(p.turn[i]).toBe(SLIPPER_STORM_TURN)
      expect(p.travel[i]).toBe(TOP.range)
      expect(p.hitsLeft[i]).toBe(TOP.pierce + 1)
      expect(Math.hypot(p.vx[i], p.vy[i])).toBeCloseTo(SLIPPER_STORM_SPEED, 9)
      angles.push(Math.atan2(p.vy[i], p.vx[i]))
    }
    const sorted = angles.map((a) => (a - Math.PI / 2 + Math.PI * 4) % (Math.PI * 2)).sort((a, b) => a - b)
    sorted.forEach((a, k) => expect(a).toBeCloseTo((k * Math.PI * 2) / SLIPPER_STORM_COUNT, 9))
  })

  it('a plain slipper flies straight; a storm slipper curls on the way out, then comes home', () => {
    const run = holding('slipper', [], true)
    // Within range, so it throws.
    kid(run, 5, 4.5)
    run.hagy.faceX = 1
    run.hagy.faceY = 0
    const def = run.stats.weapons.slipper
    throwStorm(run, def, levelOf(def, WEAPON_LEVELS))
    const p = run.projectiles
    const first = Array.from(p.alive).findIndex((a, i) => a === 1 && Math.abs(Math.atan2(p.vy[i], p.vx[i])) < 1e-9)
    expect(first).toBeGreaterThanOrEqual(0)
    const kills = createKillsEvent()
    const home = { x: 0, y: 0 }
    const fly = (ms: Ms) => {
      rebuildGrid(run.grid, run.enemies, 0, 0)
      stepProjectiles(p, run.enemies, run.grid, run.config.crowd.kinds, ms, kills, NO_CRITS, home)
    }
    // About a tenth of a second out: its heading has turned by the turn rate times its time in flight.
    fly(SUBSTEP * 12 + 1)
    expect(p.age[first]).toBeGreaterThan(90)
    expect(Math.atan2(p.vy[first], p.vx[first])).toBeCloseTo((SLIPPER_STORM_TURN * p.age[first]) / 1000, 9)
    expect(p.back[first]).toBe(0)
    for (let k = 0; k < 300 && liveProjectiles(p) > 0; k++) fly(16)
    expect(liveProjectiles(p)).toBe(0)
  })

  it('waits with nobody near, like the slipper', () => {
    const run = holding('slipper', [], true)
    const def = run.stats.weapons.slipper
    kid(run, def.targetRange + 1, 0)
    expect(throwStorm(run, def, levelOf(def, WEAPON_LEVELS))).toBe(false)
    expect(throwSlippers(run, def, levelOf(def, WEAPON_LEVELS))).toBe(false)
    expect(liveProjectiles(run.projectiles)).toBe(0)
  })

  it('in a run an evolved slipper throws the storm, and smacks the crowd', () => {
    const run = holding('slipper', [['legs', 1]])
    run.choice = { level: run.level, offers: [{ kind: 'evolve', id: 'slipper' }] }
    step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
    const e = kid(run, 0, -2)
    step(run, 16, [], FULL_LIMITS)
    let storm = 0
    const p = run.projectiles
    for (let i = 0; i < p.capacity; i++) if (p.alive[i] === 1 && p.kind[i] === PROJECTILE_STORM_SLIPPER) storm++
    expect(storm).toBe(SLIPPER_STORM_COUNT)
    collect(run, 60)
    expect(hit(run, e)).toBe(true)
  })

  it('with nobody near, it is thrown at a street object that close, and breaks it', () => {
    const run = holding('slipper', [], true)
    placeObject(run.objects, -1.5, 1, BIN)
    expect(broken(collect(run, 60))).toMatchObject([{ type: 'objectBroken', object: 'bin' }])
  })

  it('sharp eye feeds its damage; its cooldown is the slipper level’s, hot blood included', () => {
    const stats = statsFor({
      config: RUN_CONFIG,
      passives: [
        { id: 'sharp-eye', level: 3 },
        { id: 'hot-blood', level: 2 },
      ],
    })
    expect(stats.weapons.slipper.storm.damage).toBeCloseTo(SLIPPER_STORM_DAMAGE * SHARP_EYE_DAMAGE[2], 10)
    expect(stats.weapons.slipper.storm.count).toBe(SLIPPER_STORM_COUNT)
    const run = holding('slipper', [['hot-blood', 2]], true)
    kid(run, 3, 0)
    stepWeapons(run, 16)
    expect(run.weapons[0].cooldown).toBeCloseTo(TOP.cooldown * HOT_BLOOD_COOLDOWN[1] - 16, 9)
  })
})

// ---------- "VAR מכל הזוויות" ----------

describe('"VAR מכל הזוויות" (VAR + sharp eye)', () => {
  const TOP = VAR_LEVELS[WEAPON_LEVELS - 1]

  /** Runs the sweep to its end in frames of `dt`, the grid rebuilt first. */
  function sweepOut(run: Run, dt: Ms): void {
    const kills = createKillsEvent()
    rebuildGrid(run.grid, run.enemies, 0, 0)
    for (let n = 0; n < 200 && run.beam.active; n++) stepBeam(run, dt, kills)
  }

  it('its numbers: longer, wider, harder than the top beam, its lines covering the whole circle', () => {
    expect(WEAPONS.var.allAngles).toEqual({
      damage: ALL_ANGLES_DAMAGE,
      lines: ALL_ANGLES_LINES,
      arc: ALL_ANGLES_ARC,
      length: ALL_ANGLES_LENGTH,
      width: ALL_ANGLES_WIDTH,
      sweep: ALL_ANGLES_SWEEP,
    })
    expect(ALL_ANGLES_DAMAGE).toBeGreaterThan(TOP.damage)
    expect(ALL_ANGLES_LENGTH).toBeGreaterThan(TOP.length)
    expect(ALL_ANGLES_WIDTH).toBeGreaterThan(WEAPONS.var.width)
    expect(ALL_ANGLES_LINES * ALL_ANGLES_ARC).toBeGreaterThanOrEqual(Math.PI * 2 - 1e-12)
    // Even with hot blood's top scale, a sweep is over before the next.
    expect(ALL_ANGLES_SWEEP).toBeLessThan(TOP.cooldown * HOT_BLOOD_COOLDOWN[4])
  })

  it('one sweep hits every shouter all round him, each once', () => {
    const run = holding('var', [], true)
    const def = run.stats.weapons.var
    const slots: number[] = []
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.1
      slots.push(kid(run, Math.cos(a) * 4, Math.sin(a) * 4))
    }
    expect(fireAllAngles(run, def)).toBe(true)
    expect(run.beam.lines).toBe(ALL_ANGLES_LINES)
    sweepOut(run, 16)
    for (const e of slots) expect(run.enemies.health[e]).toBe(1000 - ALL_ANGLES_DAMAGE)
  })

  it('the plain beam has one line and leaves the far side alone', () => {
    const run = holding('var')
    const def = run.stats.weapons.var
    const ahead = kid(run, 3, 0)
    const behind = kid(run, -3, 0)
    expect(fireBeam(run, def, levelOf(def, WEAPON_LEVELS))).toBe(true)
    expect(run.beam.lines).toBe(1)
    sweepOut(run, 16)
    expect(hit(run, ahead)).toBe(true)
    expect(hit(run, behind)).toBe(false)
  })

  it('fires at a shouter past the top beam’s reach but within its own; waits with nobody that close', () => {
    const run = holding('var', [], true)
    const def = run.stats.weapons.var
    const e = kid(run, 0, TOP.length + 1)
    expect(fireBeam(run, def, levelOf(def, WEAPON_LEVELS))).toBe(false)
    expect(fireAllAngles(run, def)).toBe(true)
    sweepOut(run, 16)
    expect(hit(run, e)).toBe(true)
    const empty = holding('var', [], true)
    kid(empty, ALL_ANGLES_LENGTH + 1, 0)
    expect(fireAllAngles(empty, empty.stats.weapons.var)).toBe(false)
  })

  it('in a run it fires on the top level’s cooldown; the digest sees its lines', () => {
    const run = holding('var', [['sharp-eye', 1]])
    run.choice = { level: run.level, offers: [{ kind: 'evolve', id: 'var' }] }
    step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)
    kid(run, 3, 0)
    const fired: number[] = []
    for (let t = 0; t < TOP.cooldown * 3; t += 10) {
      const was = run.beam.active ? run.beam.age : -1
      step(run, 10, [], FULL_LIMITS)
      if (run.beam.active && (was < 0 || run.beam.age < was)) fired.push(t)
    }
    expect(fired.length).toBeGreaterThanOrEqual(3)
    for (let k = 2; k < fired.length; k++) expect(fired[k] - fired[k - 1]).toBe(TOP.cooldown)
    expect(fireAllAngles(run, run.stats.weapons.var)).toBe(true)
    const both = runDigest(run)
    run.beam.lines = 1
    expect(runDigest(run)).not.toBe(both)
  })

  it('with nobody near, an object is its target; objects on both sides break in one sweep', () => {
    const run = holding('var', [], true)
    placeObject(run.objects, 0, 4, BIN)
    placeObject(run.objects, 0, -4, BIN)
    expect(broken(collect(run, 60))).toHaveLength(2)
  })

  it('sharp eye feeds its damage; the sweep time stays', () => {
    const stats = statsFor({
      config: RUN_CONFIG,
      passives: [
        { id: 'sharp-eye', level: 5 },
        { id: 'hot-blood', level: 5 },
      ],
    })
    expect(stats.weapons.var.allAngles.damage).toBeCloseTo(ALL_ANGLES_DAMAGE * SHARP_EYE_DAMAGE[4], 10)
    expect(stats.weapons.var.allAngles.sweep).toBe(ALL_ANGLES_SWEEP)
    expect(stats.weapons.var.allAngles.length).toBe(ALL_ANGLES_LENGTH)
  })
})
