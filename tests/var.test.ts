import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { createKillsEvent, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { rebuildGrid } from '../src/game/grid.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import { NO_OBJECTS, markInSweep, placeObject } from '../src/game/objects.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { ENEMY_KINDS, OBJECT_KINDS, VAR_BEAM_WIDTH, VAR_LEVELS } from '../src/game/tuning.ts'
import type { GameEvent, InputAction, Ms } from '../src/game/types.ts'
import { WEAPONS, levelOf, stepWeapons } from '../src/game/weapons.ts'
import { fireBeam, startBeam, stepBeam, sweepTouches } from '../src/game/weapons/var.ts'

/** No spawns, no bosses, no objects of their own, tough shouters that stand still: the VAR alone. */
const VAR_ONLY: RunConfig = {
  ...RUN_CONFIG,
  critChance: 0, // no critical hits: each hit does exactly its damage
  hagy: { ...HAGY_TUNING, maxHealth: 1e9 },
  bosses: NO_BOSSES,
  objects: NO_OBJECTS,
  startWeapons: ['var'],
  crowd: {
    ...CROWD_TUNING,
    waves: [],
    kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 })),
  },
}
const KID = kindIndex('kid')
const KID_RADIUS = ENEMY_KINDS[KID].radius
const BIN = OBJECT_KINDS.findIndex((k) => k.id === 'bin')
const L1 = VAR_LEVELS[0]
const DEF = WEAPONS.var

/** A run with the VAR at `level`, Hagy at the origin. */
function varRun(level = 1, seed = 1): Run {
  const run = createRun(seed, VAR_ONLY)
  run.weapons[0].level = level
  return run
}

/** A kid at angle `a` (radians) and distance `d` from Hagy; returns its slot. */
function kidAt(run: Run, a: number, d: number): number {
  return spawnEnemy(run.enemies, KID, Math.cos(a) * d, Math.sin(a) * d, run.config.crowd.kinds)
}

/** Runs the beam's sweep to its end in frames of `dt`, as the run would (the grid rebuilt first). */
function sweepOut(run: Run, dt: Ms): void {
  const kills = createKillsEvent()
  rebuildGrid(run.grid, run.enemies, run.hagy.x, run.hagy.y)
  for (let n = 0; n < 200 && run.beam.active; n++) stepBeam(run, dt, kills)
}

function hitBy(run: Run, slot: number): boolean {
  return run.enemies.health[slot] < 1000
}

describe('the VAR’s levels', () => {
  it('5 levels that never get worse, each sweep well under its cooldown', () => {
    expect(VAR_LEVELS).toHaveLength(5)
    expect(DEF.levels).toBe(VAR_LEVELS)
    expect(DEF.width).toBe(VAR_BEAM_WIDTH)
    for (let k = 1; k < VAR_LEVELS.length; k++) {
      const a = VAR_LEVELS[k - 1]
      const b = VAR_LEVELS[k]
      expect(b.damage).toBeGreaterThanOrEqual(a.damage)
      expect(b.cooldown).toBeLessThanOrEqual(a.cooldown)
      expect(b.length).toBeGreaterThanOrEqual(a.length)
      expect(b.arc).toBeGreaterThanOrEqual(a.arc)
    }
    // Even with hot blood's top cooldown scale (0.7), a sweep is over before the next.
    for (const level of VAR_LEVELS) expect(level.sweep).toBeLessThan(level.cooldown * 0.7)
  })
})

describe('sweepTouches', () => {
  it('a body on the line’s start always; one past its reach never', () => {
    expect(sweepTouches(0.2, 0.1, 0.3, 0, 0.1, 5, 0.25)).toBe(true)
    expect(sweepTouches(5.4, 0, 0.3, -0.1, 0.2, 5, 0.25)).toBe(false)
    expect(sweepTouches(5.2, 0, 0.3, -0.1, 0.2, 5, 0.25)).toBe(true)
  })

  it('inside the slice turned through, either way; outside it, not', () => {
    expect(sweepTouches(0, 3, 0.3, 0, Math.PI / 2 + 0.1, 5, 0.25)).toBe(true)
    expect(sweepTouches(0, 3, 0.3, Math.PI, -(Math.PI / 2 + 0.1), 5, 0.25)).toBe(true)
    expect(sweepTouches(0, -3, 0.3, 0, Math.PI / 2, 5, 0.25)).toBe(false)
    expect(sweepTouches(0, -3, 0.3, Math.PI, -Math.PI / 2, 5, 0.25)).toBe(false)
  })

  it('a body just past the slice’s end is touched by the strip’s width, one well past it isn’t', () => {
    // The line ends on +x; a body 0.4 m beside it (0.3 m body + 0.25 m half-width reach 0.55 m).
    expect(sweepTouches(3, 0.4, 0.3, -1, 1, 5, 0.25)).toBe(true)
    expect(sweepTouches(3, 0.7, 0.3, -1, 1, 5, 0.25)).toBe(false)
  })

  it('a slice across ±π (straight left) works the same', () => {
    expect(sweepTouches(-3, 0, 0.3, Math.PI - 0.2, 0.4, 5, 0.25)).toBe(true)
    expect(sweepTouches(-3, 0.01, 0.3, -Math.PI + 0.2, -0.4, 5, 0.25)).toBe(true)
    expect(sweepTouches(3, 0, 0.3, Math.PI - 0.2, 0.4, 5, 0.25)).toBe(false)
  })
})

describe('firing the beam', () => {
  it('waits, ready, with nothing within its length', () => {
    const run = varRun()
    kidAt(run, 0, L1.length + 0.2)
    expect(fireBeam(run, DEF, L1)).toBe(false)
    expect(run.beam.active).toBe(false)
    stepWeapons(run, 16)
    expect(run.weapons[0].cooldown).toBe(0)
  })

  it('fires at the nearest shouter, its sweep centred on it, the next one turning the other way', () => {
    const run = varRun()
    kidAt(run, 1, 3)
    kidAt(run, -2, 4)
    expect(fireBeam(run, DEF, L1)).toBe(true)
    const beam = run.beam
    expect(beam.active).toBe(true)
    expect(beam.from + beam.span / 2).toBeCloseTo(1, 10)
    expect(Math.abs(beam.span)).toBeCloseTo(L1.arc, 10)
    expect(beam.length).toBe(L1.length)
    expect(beam.half).toBe(VAR_BEAM_WIDTH / 2)
    const first = Math.sign(beam.span)
    fireBeam(run, DEF, L1)
    expect(Math.sign(run.beam.span)).toBe(-first)
  })

  it('used by the run: the level’s cooldown after a sweep', () => {
    const run = varRun(3)
    kidAt(run, 0, 2)
    stepWeapons(run, 16)
    expect(run.beam.active).toBe(true)
    expect(run.weapons[0].cooldown).toBe(VAR_LEVELS[2].cooldown - 16)
  })
})

describe('a sweep', () => {
  it('hits every shouter its line passes, once; not one outside the arc or past its length', () => {
    for (const dt of [16, 50]) {
      const run = varRun()
      const target = kidAt(run, 0, 2)
      const side = kidAt(run, 0.45, 2.5)
      const far = kidAt(run, -0.5, L1.length - 0.2)
      const behind = kidAt(run, Math.PI, 2)
      const beyond = kidAt(run, 0.1, L1.length + KID_RADIUS + 0.3)
      expect(fireBeam(run, DEF, L1)).toBe(true)
      sweepOut(run, dt)
      expect(run.beam.active).toBe(false)
      for (const slot of [target, side, far]) expect(run.enemies.health[slot]).toBe(1000 - L1.damage)
      expect(hitBy(run, behind)).toBe(false)
      expect(hitBy(run, beyond)).toBe(false)
    }
  })

  it('a whole sweep in one long step skips nobody it passes over', () => {
    const run = varRun()
    const edge = kidAt(run, -L1.arc / 2 + 0.05, 3)
    const middle = kidAt(run, 0, 3)
    startBeam(run.beam, 0, L1, VAR_BEAM_WIDTH)
    rebuildGrid(run.grid, run.enemies, 0, 0)
    stepBeam(run, L1.sweep, createKillsEvent())
    expect(run.beam.active).toBe(false)
    expect(hitBy(run, edge)).toBe(true)
    expect(hitBy(run, middle)).toBe(true)
  })

  it('goes where Hagy goes: the line starts at him as he stands each step', () => {
    const run = varRun()
    startBeam(run.beam, 0, L1, VAR_BEAM_WIDTH)
    run.hagy.x = 10
    const slot = kidAt(run, 0, 0)
    run.enemies.x[slot] = 12
    const old = kidAt(run, 0, 2)
    sweepOut(run, 16)
    expect(hitBy(run, slot)).toBe(true)
    expect(hitBy(run, old)).toBe(false)
  })

  it('kills count like any weapon’s, through a step', () => {
    const run = createRun(1, {
      ...VAR_ONLY,
      crowd: { ...VAR_ONLY.crowd, kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, damage: 0 })) },
    })
    kidAt(run, 0, 2)
    let kills = 0
    for (let n = 0; n < 60; n++) {
      for (const e of step(run, 16, [], FULL_LIMITS)) if (e.type === 'kills') kills += e.count
    }
    expect(kills).toBe(1)
    expect(run.kills).toBe(1)
  })
})

describe('the VAR and the street objects', () => {
  const broken = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'objectBroken')

  it('markInSweep marks what the line passes over, by the same rule', () => {
    const run = varRun()
    placeObject(run.objects, 3, 0, BIN)
    placeObject(run.objects, -3, 0, BIN)
    expect(markInSweep(run.objects, OBJECT_KINDS, 0, 0, -0.5, 1, 5, 0.25)).toBe(1)
    expect([run.objects.hit[0], run.objects.hit[1]]).toEqual([1, 0])
  })

  it('with no shouter in reach, an object is the target, and it breaks', () => {
    const run = varRun()
    placeObject(run.objects, 0, 3, BIN)
    const events: GameEvent[] = []
    for (let n = 0; n < 40; n++) events.push(...step(run, 16, [], FULL_LIMITS))
    expect(broken(events)).toMatchObject([{ type: 'objectBroken', object: 'bin', x: 0, y: 3 }])
  })

  it('with a shouter in reach the shouter is the target; an object on the far side is left alone', () => {
    const run = varRun()
    kidAt(run, 0, 3)
    placeObject(run.objects, -3, 0, BIN)
    expect(fireBeam(run, DEF, L1)).toBe(true)
    expect(run.beam.from + run.beam.span / 2).toBeCloseTo(0, 10)
    sweepOut(run, 16)
    expect(run.objects.hit[0]).toBe(0)
  })

  it('an object the sweep crosses on its way to a shouter breaks too', () => {
    const run = varRun()
    kidAt(run, 0, 3)
    placeObject(run.objects, Math.cos(0.4) * 3, Math.sin(0.4) * 3, BIN)
    const events: GameEvent[] = []
    for (let n = 0; n < 40; n++) events.push(...step(run, 16, [], FULL_LIMITS))
    expect(broken(events)).toHaveLength(1)
  })

  it('an object out of reach is no target: the beam waits', () => {
    const run = varRun()
    placeObject(run.objects, 0, L1.length + 0.1, BIN)
    expect(fireBeam(run, DEF, levelOf(DEF, 1))).toBe(false)
  })
})

describe('replay', () => {
  it('the same seed and frames give the same digest; the digest covers the beam', () => {
    const moves: InputAction[] = [
      { type: 'move', vector: { x: 0, y: -1 } },
      { type: 'move', vector: { x: 1, y: 0.3 } },
      { type: 'releaseAll' },
    ]
    const play = (): Run => {
      const run = createRun(99, { ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxHealth: 1e9 }, startWeapons: ['var'] })
      for (let n = 0; n < 1500; n++) {
        const input: InputAction[] = n % 250 === 0 ? [moves[(n / 250) % moves.length]] : []
        if (run.choice !== null) input.push({ type: 'choose', index: 0 })
        step(run, n % 5 === 0 ? 33 : 16, input, FULL_LIMITS)
      }
      return run
    }
    const a = play()
    const b = play()
    expect(a.kills).toBeGreaterThan(0)
    expect(runDigest(a)).toBe(runDigest(b))

    const c = varRun()
    const d = varRun()
    expect(runDigest(c)).toBe(runDigest(d))
    kidAt(d, 0, 2)
    kidAt(c, 0, 2)
    startBeam(d.beam, 0, L1, VAR_BEAM_WIDTH)
    expect(runDigest(c)).not.toBe(runDigest(d))
  })
})
