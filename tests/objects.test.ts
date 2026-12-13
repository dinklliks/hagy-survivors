import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { choirCame } from '../src/game/choir.ts'
import { createEnemyPool, createKillsEvent, kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import {
  NO_OBJECTS,
  OBJECT_TUNING,
  breakMarked,
  createStreetObjects,
  liveObjects,
  markInBand,
  markInCircle,
  markInRect,
  nearestObject,
  objectInCircle,
  placeObject,
  type StreetObjects,
} from '../src/game/objects.ts'
import {
  PROJECTILE_CARD,
  PROJECTILE_RED_CARD,
  PROJECTILE_SLIPPER,
  createProjectilePool,
  setBounce,
  spawnProjectile,
  stepProjectiles,
} from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  CARD_LEVELS,
  CARD_RADIUS,
  ENEMY_KINDS,
  OBJECT_COUNT,
  OBJECT_KINDS,
  OBJECT_POOL_SIZE,
  OBJECT_RESPAWN,
  RAGE_CLEAR_HEIGHT,
  RAGE_CLEAR_WIDTH,
  RED_CARD_BOUNCE_RANGE,
  RED_CARD_SPEED,
  SLIPPER_TARGET_RANGE,
  SPAWN_HEIGHT,
  SPAWN_WIDTH,
  STEAM_LEVELS,
  STRAGGLER_MARGIN,
  SUBSTEP,
  WEAPON_LEVELS,
  WHISTLE_LEVELS,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, InputAction, Ms, StepInput, WeaponId } from '../src/game/types.ts'
import { WEAPONS, levelOf, stepWeapons } from '../src/game/weapons.ts'
import { throwCards } from '../src/game/weapons/card.ts'
import { throwSlippers } from '../src/game/weapons/slipper.ts'
import { steamTick } from '../src/game/weapons/steam.ts'
import { blowWhistle, finalWhistleRadius, liveWaves } from '../src/game/weapons/whistle.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

const HALF_W = SPAWN_WIDTH / 2
const HALF_H = SPAWN_HEIGHT / 2
const FRAME: Ms = 1000 / 60
const UP: InputAction = { type: 'move', vector: { x: 0, y: -1 } }
const RIGHT: InputAction = { type: 'move', vector: { x: 1, y: 0 } }
const STOP: InputAction = { type: 'releaseAll' }

/** A Hagy who can't fall. */
const TOUGH = { ...HAGY_TUNING, maxHealth: 1e9 }
/** No crowd, no bosses, no weapons: only Hagy and the objects. */
const EMPTY: RunConfig = {
  ...RUN_CONFIG,
  critChance: 0, // no critical hits: each hit does exactly its damage
  hagy: TOUGH,
  crowd: { ...CROWD_TUNING, waves: [] },
  bosses: NO_BOSSES,
  startWeapons: [],
}
/** As EMPTY, with no object appearing by itself (each test places its own). */
const BARE: RunConfig = { ...EMPTY, objects: NO_OBJECTS }

/** Steps `count` frames of `dt`, the input given on the first only. */
function frames(run: Run, count: number, input: StepInput = [], dt: Ms = FRAME): void {
  for (let n = 0; n < count; n++) step(run, dt, n === 0 ? input : [], FULL_LIMITS)
}

/** Whether (`x`, `y`) lies on or outside the spawn rectangle around Hagy (a hair of rounding allowed). */
function onOrOutsideRim(run: Run, x: number, y: number): boolean {
  const dx = Math.abs(x - run.hagy.x)
  const dy = Math.abs(y - run.hagy.y)
  return dx >= HALF_W - 1e-9 || dy >= HALF_H - 1e-9
}

/** How many objects stand with their centre inside a `w` × `h` view centred on Hagy. */
function inView(run: Run, w: number, h: number): number {
  const o = run.objects
  let n = 0
  for (let i = 0; i < o.capacity; i++) {
    if (o.alive[i] === 1 && Math.abs(o.x[i] - run.hagy.x) <= w / 2 && Math.abs(o.y[i] - run.hagy.y) <= h / 2) n++
  }
  return n
}

/** Every standing object's slot, kind and place, as a string. */
function standing(o: StreetObjects): string {
  const out: number[] = []
  for (let i = 0; i < o.capacity; i++) if (o.alive[i] === 1) out.push(i, o.kind[i], o.x[i], o.y[i])
  return out.join(' ')
}

describe('the street objects pool', () => {
  it('starts empty, with its numbers from tuning', () => {
    const o = createStreetObjects(7)
    expect(o.capacity).toBe(OBJECT_POOL_SIZE)
    expect(liveObjects(o)).toBe(0)
    expect(o.respawn).toBe(0)
    expect(OBJECT_TUNING.count).toBe(OBJECT_COUNT)
    expect(OBJECT_TUNING.respawn).toBe(OBJECT_RESPAWN)
    expect(OBJECT_TUNING.kinds.map((k) => k.id)).toEqual(['bin', 'kiosk', 'chairs'])
    expect(NO_OBJECTS.count).toBe(0)
    expect(RUN_CONFIG.objects).toBe(OBJECT_TUNING)
  })

  it('places in the first free slot and refuses when full', () => {
    const o = createStreetObjects(1, 2)
    expect(placeObject(o, 1, 2, 0)).toBe(0)
    expect(placeObject(o, 3, 4, 2)).toBe(1)
    expect(placeObject(o, 5, 6, 1)).toBe(-1)
    expect([o.x[1], o.y[1], o.kind[1]]).toEqual([3, 4, 2])
    o.alive[0] = 0
    expect(placeObject(o, 7, 8, 1)).toBe(0)
  })

  it('has its own stream: the crowd and the cards draw the same numbers with or without objects', () => {
    const a = createRun(5, EMPTY)
    const b = createRun(5, BARE)
    frames(a, 30, [UP])
    frames(b, 30, [UP])
    expect(liveObjects(a.objects)).toBe(OBJECT_COUNT)
    expect(a.rng.next()).toBe(b.rng.next())
  })
})

describe('where objects stand', () => {
  it('a seeded run replays', () => {
    const play = (): Run => {
      const run = createRun(1234, { ...RUN_CONFIG, hagy: TOUGH })
      const moves: InputAction[] = [UP, RIGHT, { type: 'move', vector: { x: -0.6, y: 0.8 } }, STOP]
      for (let n = 0; n < 2400; n++) {
        const input: InputAction[] = n % 300 === 0 ? [moves[(n / 300) % moves.length]] : []
        if (run.choice !== null) input.push({ type: 'choose', index: 0 })
        step(run, n % 7 === 0 ? 33 : FRAME, input, FULL_LIMITS)
      }
      return run
    }
    const a = play()
    const b = play()
    expect(liveObjects(a.objects)).toBeGreaterThan(0)
    expect(runDigest(a)).toBe(runDigest(b))
    // A different seed puts them elsewhere.
    const c = createRun(1235, EMPTY)
    const d = createRun(1234, EMPTY)
    frames(c, 1)
    frames(d, 1)
    expect(standing(c.objects)).not.toBe(standing(d.objects))
  })

  it('the first step stands `count` objects on the rim, with kinds from the table', () => {
    const run = createRun(3, EMPTY)
    frames(run, 1)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
    for (let i = 0; i < run.objects.capacity; i++) {
      if (run.objects.alive[i] === 0) continue
      expect(onOrOutsideRim(run, run.objects.x[i], run.objects.y[i])).toBe(true)
      expect(run.objects.kind[i]).toBeLessThan(OBJECT_KINDS.length)
    }
  })

  it('never stands more than the pool holds', () => {
    const run = createRun(3, { ...EMPTY, objects: { ...OBJECT_TUNING, count: 99 } })
    frames(run, 1)
    expect(liveObjects(run.objects)).toBe(OBJECT_POOL_SIZE)
  })

  it('no object ever appears closer to Hagy than the rectangle', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const run = createRun(seed, EMPTY)
      const o = run.objects
      const was = { x: new Float64Array(o.capacity), y: new Float64Array(o.capacity), alive: new Uint8Array(o.capacity) }
      const moves: InputAction[] = [UP, RIGHT, { type: 'move', vector: { x: 0.7, y: 0.7 } }, { type: 'move', vector: { x: -1, y: 0 } }]
      for (let n = 0; n < 4800; n++) {
        // Now and then something breaks one (H3's weapons), so new ones appear too.
        if (n % 450 === 200) o.alive[n % o.capacity] = 0
        step(run, FRAME, n % 600 === 0 ? [moves[(n / 600) % moves.length]] : [], FULL_LIMITS)
        for (let i = 0; i < o.capacity; i++) {
          const appeared = o.alive[i] === 1 && (was.alive[i] === 0 || o.x[i] !== was.x[i] || o.y[i] !== was.y[i])
          if (appeared) expect(onOrOutsideRim(run, o.x[i], o.y[i])).toBe(true)
          was.alive[i] = o.alive[i]
          was.x[i] = o.x[i]
          was.y[i] = o.y[i]
        }
      }
    }
  })

  it('a broken one is replaced only once the respawn timer is out', () => {
    const run = createRun(9, EMPTY)
    frames(run, 1)
    run.objects.alive[0] = 0
    run.objects.respawn = 1000
    frames(run, 30)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT - 1)
    frames(run, 40)
    expect(run.objects.respawn).toBe(0)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
  })
})

describe('the recycle', () => {
  it('one left behind down the street moves to the far end, at a new spot along it', () => {
    const run = createRun(11, BARE)
    // On the bottom edge, and on the right side edge (where keeping its place would never show it).
    placeObject(run.objects, 2, HALF_H, 0)
    placeObject(run.objects, HALF_W, 3, 1)
    step(run, FRAME, [UP], FULL_LIMITS)
    const seen = new Set<string>()
    let moved = 0
    let shown = false
    for (let n = 0; n < 7200; n++) {
      const before = [run.objects.x[0], run.objects.y[0], run.objects.x[1], run.objects.y[1]]
      step(run, FRAME, [], FULL_LIMITS)
      const o = run.objects
      for (let i = 0; i < 2; i++) {
        const dy = o.y[i] - run.hagy.y
        expect(dy).toBeLessThanOrEqual(HALF_H + STRAGGLER_MARGIN)
        if (o.y[i] !== before[i * 2 + 1]) {
          moved++
          // The far end (ahead of him, up the street), anywhere across it.
          expect(dy).toBeCloseTo(-HALF_H, 9)
          expect(Math.abs(o.x[i] - run.hagy.x)).toBeLessThanOrEqual(HALF_W)
          seen.add(o.x[i].toFixed(6))
        }
      }
      if (inView(run, 12, 21.3) > 0) shown = true
    }
    expect(liveObjects(run.objects)).toBe(2)
    expect(moved).toBeGreaterThan(10)
    // New spots, not the old ones kept.
    expect(seen.size).toBe(moved)
    expect(shown).toBe(true)
  })

  it('one left behind across the street moves to the far side, at a new spot along it', () => {
    const run = createRun(12, BARE)
    placeObject(run.objects, -HALF_W, 0, 2)
    step(run, FRAME, [RIGHT], FULL_LIMITS)
    let moved = 0
    for (let n = 0; n < 1200; n++) {
      const before = run.objects.x[0]
      step(run, FRAME, [], FULL_LIMITS)
      const o = run.objects
      const dx = o.x[0] - run.hagy.x
      expect(dx).toBeGreaterThanOrEqual(-(HALF_W + STRAGGLER_MARGIN))
      if (o.x[0] !== before) {
        moved++
        expect(dx).toBeCloseTo(HALF_W, 9)
        expect(Math.abs(o.y[0] - run.hagy.y)).toBeLessThanOrEqual(HALF_H)
      }
    }
    expect(moved).toBeGreaterThan(0)
  })

  it('objects never move while he stands still', () => {
    const run = createRun(13, EMPTY)
    frames(run, 1)
    const at = standing(run.objects)
    frames(run, 1200)
    expect(standing(run.objects)).toBe(at)
  })
})

describe('objects during The Choir', () => {
  it('keep appearing once The Choir has come', () => {
    const config: RunConfig = { ...EMPTY, bosses: { schedule: [{ kind: 'choir', at: 2000, ahead: 5 }], warning: 1000 } }
    const run = createRun(21, config)
    while (!choirCame(run)) step(run, 50, [], FULL_LIMITS)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
    // Something breaks them all; once the timer is out, new ones stand on the rim.
    for (let i = 0; i < run.objects.capacity; i++) run.objects.alive[i] = 0
    run.objects.respawn = OBJECT_RESPAWN
    frames(run, 10, [], 50)
    expect(liveObjects(run.objects)).toBe(0)
    frames(run, Math.ceil(OBJECT_RESPAWN / 50), [], 50)
    expect(run.result).toBeNull()
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
    for (let i = 0; i < run.objects.capacity; i++) {
      if (run.objects.alive[i] === 1) expect(onOrOutsideRim(run, run.objects.x[i], run.objects.y[i])).toBe(true)
    }
  })
})

describe('how many he sees', () => {
  it('an unarmed Hagy walking up an empty street at full speed sees between 0.5 and 1.5 on average', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const run = createRun(seed, EMPTY)
      step(run, FRAME, [UP], FULL_LIMITS)
      let sum = 0
      let n = 0
      while (run.elapsed < 120_000) {
        step(run, FRAME, [], FULL_LIMITS)
        sum += inView(run, 12, 21.3)
        n++
      }
      const mean = sum / n
      expect(mean, `seed ${seed}`).toBeGreaterThanOrEqual(0.5)
      expect(mean, `seed ${seed}`).toBeLessThanOrEqual(1.5)
    }
  })

  it('one standing still sees none', () => {
    for (const seed of [1, 2, 3]) {
      const run = createRun(seed, EMPTY)
      let most = 0
      while (run.elapsed < 120_000) {
        step(run, 50, [], FULL_LIMITS)
        most = Math.max(most, inView(run, 12, 21.3))
      }
      expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
      expect(most).toBe(0)
    }
  })
})

describe('objects block nobody', () => {
  it('Hagy and a shouter walk straight through an object', () => {
    const KID = kindIndex('kid')
    const play = (withObject: boolean): Run => {
      const run = createRun(31, BARE)
      // A shouter up the street, and objects right in both their ways.
      spawnEnemy(run.enemies, KID, 0, -8, run.config.crowd.kinds)
      if (withObject) {
        placeObject(run.objects, 0, -2, 1)
        placeObject(run.objects, 0, -5, 0)
      }
      return run
    }
    const a = play(true)
    const b = play(false)
    step(a, FRAME, [UP], FULL_LIMITS)
    step(b, FRAME, [UP], FULL_LIMITS)
    let passed = false
    for (let n = 0; n < 180; n++) {
      step(a, FRAME, [], FULL_LIMITS)
      step(b, FRAME, [], FULL_LIMITS)
      expect([a.hagy.x, a.hagy.y, a.hagy.health]).toEqual([b.hagy.x, b.hagy.y, b.hagy.health])
      expect([a.enemies.x[0], a.enemies.y[0]]).toEqual([b.enemies.x[0], b.enemies.y[0]])
      if (a.hagy.y < -5) passed = true
    }
    // He went past both, and they still stand where they were.
    expect(passed).toBe(true)
    expect(a.enemies.alive[0]).toBe(1)
    expect([a.objects.x[0], a.objects.y[0], a.objects.x[1], a.objects.y[1]]).toEqual([0, -2, 0, -5])
  })

  it('the crowd is identical with and without objects', () => {
    const base: RunConfig = { ...RUN_CONFIG, hagy: TOUGH, startWeapons: [] }
    const a = createRun(77, base)
    const b = createRun(77, { ...base, objects: NO_OBJECTS })
    const moves: InputAction[] = [UP, RIGHT, { type: 'move', vector: { x: -0.5, y: 0.5 } }, STOP]
    for (let n = 0; n < 5400; n++) {
      const input: InputAction[] = n % 400 === 0 ? [moves[(n / 400) % moves.length]] : []
      step(a, FRAME, input, FULL_LIMITS)
      step(b, FRAME, input, FULL_LIMITS)
      if (n % 60 !== 0) continue
      expect(a.enemies.alive).toEqual(b.enemies.alive)
      for (let i = 0; i < a.enemies.capacity; i++) {
        if (a.enemies.alive[i] === 0) continue
        expect([i, a.enemies.kind[i], a.enemies.x[i], a.enemies.y[i]]).toEqual([
          i,
          b.enemies.kind[i],
          b.enemies.x[i],
          b.enemies.y[i],
        ])
      }
    }
    expect(liveObjects(a.objects)).toBe(OBJECT_COUNT)
    expect(liveObjects(b.objects)).toBe(0)
    expect([a.hagy.x, a.hagy.y, a.hagy.health]).toEqual([b.hagy.x, b.hagy.y, b.hagy.health])
  })
})

// ---------- Weapons break objects (H3) ----------

const BIN = OBJECT_KINDS.findIndex((k) => k.id === 'bin')
const KIOSK = OBJECT_KINDS.findIndex((k) => k.id === 'kiosk')
const BIN_RADIUS = OBJECT_KINDS[BIN].radius
/** Shouters that stand still, are too tough to fall and don't hurt, so hits can be counted. */
const STILL_TOUGH: readonly EnemyKindTuning[] = ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 }))
const STILL_KID = kindIndex('kid')

/** Only `weapons` on an empty, still street, with no object appearing by itself. */
function armedRun(weapons: WeaponId[], seed = 1): Run {
  return createRun(seed, { ...BARE, startWeapons: weapons, crowd: { ...CROWD_TUNING, waves: [], kinds: STILL_TOUGH } })
}

/** Steps `count` frames and returns every event they sent (copied, the list is reused). */
function collect(run: Run, count: number, dt: Ms = FRAME): GameEvent[] {
  const out: GameEvent[] = []
  for (let n = 0; n < count; n++) out.push(...step(run, dt, [], FULL_LIMITS))
  return out
}

function broken(events: readonly GameEvent[]): GameEvent[] {
  return events.filter((e) => e.type === 'objectBroken')
}

/** A bare projectile world: a pool, a still tough crowd and its grid, an objects pool. */
function flightWorld() {
  return {
    shots: createProjectilePool(8),
    enemies: createEnemyPool(16),
    grid: createGrid(16),
    kills: createKillsEvent(),
    objects: createStreetObjects(1),
  }
}

type FlightWorld = ReturnType<typeof flightWorld>

function fly(w: FlightWorld, dt: Ms, home = { x: 0, y: 0 }): void {
  rebuildGrid(w.grid, w.enemies, 0, 0)
  stepProjectiles(w.shots, w.enemies, w.grid, STILL_TOUGH, dt, w.kills, NO_CRITS, home, w.objects, OBJECT_KINDS)
}

describe('marking and breaking', () => {
  it('nearestObject: the nearest standing, unmarked one in range; a tie goes to the lower slot', () => {
    const o = createStreetObjects(1)
    expect(nearestObject(o, 0, 0, 10)).toBe(-1)
    placeObject(o, 5, 0, BIN)
    placeObject(o, 0, -3, KIOSK)
    placeObject(o, 3, 0, BIN)
    expect(nearestObject(o, 0, 0, 10)).toBe(1)
    expect(nearestObject(o, 0, 0, 2.9)).toBe(-1)
    o.hit[1] = 1
    expect(nearestObject(o, 0, 0, 10)).toBe(2)
    o.alive[2] = 0
    expect(nearestObject(o, 0, 0, 10)).toBe(0)
  })

  it('markInCircle and objectInCircle: the body counts, not only the centre', () => {
    const o = createStreetObjects(1)
    placeObject(o, 2 + BIN_RADIUS - 0.01, 0, BIN)
    placeObject(o, 2 + BIN_RADIUS + 0.01, 1e-9, BIN)
    expect(objectInCircle(o, OBJECT_KINDS, 0, 0, 2)).toBe(true)
    expect(markInCircle(o, OBJECT_KINDS, 0, 0, 2)).toBe(1)
    expect([o.hit[0], o.hit[1]]).toEqual([1, 0])
    // A marked one no longer counts as something to blow at.
    expect(objectInCircle(o, OBJECT_KINDS, 0, 0, 2)).toBe(false)
  })

  it('markInBand: a ring band overlaps the body as it does a shouter\'s', () => {
    const o = createStreetObjects(1)
    placeObject(o, 4, 0, BIN) // body 3.55..4.45
    expect(markInBand(o, OBJECT_KINDS, 0, 0, 3.5, 0.6)).toBe(0) // the front short of it
    expect(markInBand(o, OBJECT_KINDS, 0, 0, 5.1, 0.6)).toBe(0) // the band's back past it
    expect(markInBand(o, OBJECT_KINDS, 0, 0, 3.6, 0.6)).toBe(1)
    o.hit[0] = 0
    expect(markInBand(o, OBJECT_KINDS, 0, 0, 5.0, 0.6)).toBe(1)
  })

  it('markInRect: a body reaching into the rectangle', () => {
    const o = createStreetObjects(1)
    placeObject(o, 6 + BIN_RADIUS - 0.01, 0, BIN)
    placeObject(o, 6 + BIN_RADIUS + 0.01, 0, BIN)
    placeObject(o, 0, -(13 + BIN_RADIUS - 0.01), BIN)
    placeObject(o, 0, 13 + BIN_RADIUS + 0.01, BIN)
    expect(markInRect(o, OBJECT_KINDS, 0, 0, 12, 26)).toBe(2)
    expect(Array.from(o.hit)).toEqual([1, 0, 1, 0])
  })

  it('breakMarked frees the marked in slot order, sends objectBroken and starts the timer', () => {
    const run = createRun(1, BARE)
    placeObject(run.objects, 1, 2, KIOSK)
    placeObject(run.objects, 3, 4, BIN)
    placeObject(run.objects, 5, 6, BIN)
    run.objects.hit[2] = 1
    run.objects.hit[0] = 1
    expect(breakMarked(run)).toBe(2)
    expect(run.events).toMatchObject([
      { type: 'objectBroken', object: 'kiosk', x: 1, y: 2 },
      { type: 'objectBroken', object: 'bin', x: 5, y: 6 },
    ])
    expect(Array.from(run.objects.alive.subarray(0, 3))).toEqual([0, 1, 0])
    expect(Array.from(run.objects.hit)).toEqual([0, 0, 0, 0])
    expect(run.objects.respawn).toBe(BARE.objects.respawn)
    // Nothing marked: nothing breaks, the timer is left alone.
    run.objects.respawn = 10
    expect(breakMarked(run)).toBe(0)
    expect(run.objects.respawn).toBe(10)
  })

  it('what is marked in a step breaks in that step; a new one waits the full respawn', () => {
    const run = createRun(4, EMPTY)
    frames(run, 1)
    const slot = run.objects.alive.indexOf(1)
    run.objects.hit[slot] = 1
    const events = collect(run, 1)
    expect(broken(events)).toHaveLength(1)
    expect(run.objects.alive[slot]).toBe(0)
    expect(run.objects.respawn).toBe(OBJECT_RESPAWN)
    frames(run, Math.floor(OBJECT_RESPAWN / FRAME) - 2)
    expect(run.objects.respawn).toBeGreaterThan(0)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT - 1)
    frames(run, 4)
    expect(liveObjects(run.objects)).toBe(OBJECT_COUNT)
  })
})

describe('passing over', () => {
  it('a card through an object breaks it and still hits the shouter behind it, its pierce unchanged', () => {
    const run = armedRun(['card'])
    const e = spawnEnemy(run.enemies, STILL_KID, 6, 0, run.config.crowd.kinds)
    placeObject(run.objects, 3, 0, BIN)
    let seen: GameEvent[] = []
    for (let n = 0; n < 30 && seen.length === 0; n++) seen = broken(collect(run, 1))
    expect(seen).toMatchObject([{ type: 'objectBroken', object: 'bin', x: 3, y: 0 }])
    const p = run.projectiles
    const card = p.alive.indexOf(1)
    expect(card).toBeGreaterThanOrEqual(0)
    expect(p.hitsLeft[card]).toBe(CARD_LEVELS[0].pierce + 1)
    expect(p.hitCount[card]).toBe(0)
    // Within one cooldown, so only the first card has flown: it reaches the shouter all the same.
    collect(run, 20)
    expect(run.elapsed).toBeLessThan(CARD_LEVELS[0].cooldown)
    expect(run.enemies.health[e]).toBe(1000 - CARD_LEVELS[0].damage)
    expect(run.kills).toBe(0)
  })

  it('on a 50 ms frame a card can\'t skip an object, at any place along its path', () => {
    for (let k = 0; k < 40; k++) {
      const w = flightWorld()
      const at = 1 + k * 0.137
      // Its edge just inside the card's reach, off the line of flight.
      placeObject(w.objects, at, CARD_RADIUS + BIN_RADIUS - 0.01, BIN)
      spawnProjectile(w.shots, PROJECTILE_CARD, 0, 0, RED_CARD_SPEED, 0, CARD_RADIUS, 10, 0, 12)
      for (let n = 0; n < 20; n++) fly(w, 50)
      expect(w.objects.hit[0], `at ${at}`).toBe(1)
    }
    expect(RED_CARD_SPEED * (SUBSTEP / 1000)).toBeLessThan(2 * BIN_RADIUS)
  })

  it('a returning slipper breaks what it crosses on the way back', () => {
    const w = flightWorld()
    const i = spawnProjectile(w.shots, PROJECTILE_SLIPPER, 0, 0, 10, 0, 0.35, 5, 1, 4)
    while (w.shots.back[i] === 0) fly(w, 20)
    // Placed after it turned, on its way home.
    placeObject(w.objects, 2, 0, BIN)
    for (let n = 0; n < 40 && w.shots.alive[i] === 1; n++) fly(w, 20)
    expect(w.objects.hit[0]).toBe(1)
    expect(w.shots.hitCount[i]).toBe(0)
  })

  it('a red card breaks what it crosses while bouncing, and its bounce goes on', () => {
    const w = flightWorld()
    const a = spawnEnemy(w.enemies, STILL_KID, 3, 0, STILL_TOUGH)
    const b = spawnEnemy(w.enemies, STILL_KID, 3, 3, STILL_TOUGH)
    // Between the first shouter and the second: crossed only on the bounce.
    placeObject(w.objects, 3, 1.5, BIN)
    const i = spawnProjectile(w.shots, PROJECTILE_RED_CARD, 0, 0, RED_CARD_SPEED, 0, CARD_RADIUS, 10, 2, 10)
    setBounce(w.shots, i, RED_CARD_BOUNCE_RANGE)
    for (let n = 0; n < 30; n++) fly(w, 20)
    expect(w.objects.hit[0]).toBe(1)
    expect(w.enemies.health[a]).toBe(990)
    expect(w.enemies.health[b]).toBe(990)
  })

  it('"שריקת סיום" breaks what its ring crosses', () => {
    const run = armedRun(['whistle'])
    run.weapons[0].level = WEAPON_LEVELS
    run.weapons[0].evolved = true
    const def = run.stats.weapons.whistle
    const radius = finalWhistleRadius(def, levelOf(def, WEAPON_LEVELS))
    // Beyond the plain whistle's reach, inside the final one's.
    placeObject(run.objects, 0, radius - 0.2, BIN)
    expect(radius - 0.2 - BIN_RADIUS).toBeGreaterThan(levelOf(def, WEAPON_LEVELS).radius)
    const events = collect(run, 60)
    expect(broken(events)).toMatchObject([{ type: 'objectBroken', object: 'bin', x: 0, y: radius - 0.2 }])
  })

  it('a plain whistle ring breaks what it crosses, and one past its reach stands', () => {
    const run = armedRun(['whistle'])
    const level = WHISTLE_LEVELS[0]
    placeObject(run.objects, level.radius, 0, BIN)
    placeObject(run.objects, -(level.radius + BIN_RADIUS + 0.2), 0, BIN)
    const events = collect(run, 60)
    expect(broken(events)).toMatchObject([{ type: 'objectBroken', object: 'bin', x: level.radius, y: 0 }])
    expect(run.objects.alive[1]).toBe(1)
  })
})

describe('as the target', () => {
  it('the card aims at a shouter in range even when an object is nearer; with none, at the object', () => {
    const withShouter = armedRun(['card'])
    spawnEnemy(withShouter.enemies, STILL_KID, 0, -6, withShouter.config.crowd.kinds)
    placeObject(withShouter.objects, 2, 0, BIN)
    expect(throwCards(withShouter, WEAPONS.card, CARD_LEVELS[0])).toBe(true)
    expect(withShouter.projectiles.vy[withShouter.projectiles.alive.indexOf(1)]).toBeLessThan(0)
    expect(withShouter.projectiles.vx[withShouter.projectiles.alive.indexOf(1)]).toBeCloseTo(0, 9)

    const alone = armedRun(['card'])
    placeObject(alone.objects, 2, 0, BIN)
    expect(throwCards(alone, WEAPONS.card, CARD_LEVELS[0])).toBe(true)
    const i = alone.projectiles.alive.indexOf(1)
    expect(alone.projectiles.vx[i]).toBeCloseTo(CARD_LEVELS[0].speed, 9)
    expect(alone.projectiles.vy[i]).toBeCloseTo(0, 9)

    // Out of range, it waits.
    const far = armedRun(['card'])
    placeObject(far.objects, WEAPONS.card.targetRange + 0.1, 0, BIN)
    expect(throwCards(far, WEAPONS.card, CARD_LEVELS[0])).toBe(false)
  })

  it('the whistle blows for a shouter in range, or with none for an object reaching inside it', () => {
    const level = WHISTLE_LEVELS[0]
    const withShouter = armedRun(['whistle'])
    spawnEnemy(withShouter.enemies, STILL_KID, 0, -2, withShouter.config.crowd.kinds)
    placeObject(withShouter.objects, 1, 0, BIN)
    expect(blowWhistle(withShouter, level)).toBe(true)

    const inside = armedRun(['whistle'])
    placeObject(inside.objects, level.radius + BIN_RADIUS - 0.05, 0, BIN)
    expect(blowWhistle(inside, level)).toBe(true)
    expect(liveWaves(inside.waves)).toBe(1)

    const outside = armedRun(['whistle'])
    placeObject(outside.objects, level.radius + BIN_RADIUS + 0.05, 0, BIN)
    expect(blowWhistle(outside, level)).toBe(false)
    stepWeapons(outside, 20)
    expect(outside.weapons[0].cooldown).toBe(0)
  })

  it('steam: marking an object counts as a tick; with nothing in the aura it waits', () => {
    const level = STEAM_LEVELS[0]
    const alone = armedRun(['steam'])
    placeObject(alone.objects, level.radius + BIN_RADIUS - 0.05, 0, BIN)
    rebuildGrid(alone.grid, alone.enemies, 0, 0)
    stepWeapons(alone, 20)
    expect(alone.objects.hit[0]).toBe(1)
    expect(alone.weapons[0].cooldown).toBeGreaterThan(0)

    const outside = armedRun(['steam'])
    placeObject(outside.objects, level.radius + BIN_RADIUS + 0.05, 0, BIN)
    rebuildGrid(outside.grid, outside.enemies, 0, 0)
    expect(steamTick(outside, level)).toBe(false)
    expect(outside.objects.hit[0]).toBe(0)

    // With a shouter in the aura too: both.
    const both = armedRun(['steam'])
    const e = spawnEnemy(both.enemies, STILL_KID, -1, 0, both.config.crowd.kinds)
    placeObject(both.objects, 1, 0, BIN)
    rebuildGrid(both.grid, both.enemies, 0, 0)
    expect(steamTick(both, level)).toBe(true)
    expect(both.enemies.health[e]).toBe(1000 - level.damage)
    expect(both.objects.hit[0]).toBe(1)
    // And through a step it breaks.
    expect(broken(collect(alone, 1))).toHaveLength(1)
  })

  it('the slipper flies along his facing with a shouter in range; with none, at the nearest object', () => {
    const level = { ...WEAPONS.slipper.levels[0], count: 1 }
    const withShouter = armedRun(['slipper'])
    withShouter.hagy.faceX = -1
    withShouter.hagy.faceY = 0
    spawnEnemy(withShouter.enemies, STILL_KID, 0, 6, withShouter.config.crowd.kinds)
    placeObject(withShouter.objects, 2, 0, BIN)
    expect(throwSlippers(withShouter, WEAPONS.slipper, level)).toBe(true)
    const s = withShouter.projectiles.alive.indexOf(1)
    expect(withShouter.projectiles.vx[s]).toBeCloseTo(-level.speed, 9)

    const alone = armedRun(['slipper'])
    alone.hagy.faceX = -1
    alone.hagy.faceY = 0
    placeObject(alone.objects, 0, 3, BIN)
    expect(throwSlippers(alone, WEAPONS.slipper, level)).toBe(true)
    const i = alone.projectiles.alive.indexOf(1)
    expect(alone.projectiles.vx[i]).toBeCloseTo(0, 9)
    expect(alone.projectiles.vy[i]).toBeCloseTo(level.speed, 9)

    const far = armedRun(['slipper'])
    placeObject(far.objects, 0, SLIPPER_TARGET_RANGE + 0.1, BIN)
    expect(throwSlippers(far, WEAPONS.slipper, level)).toBe(false)
  })

  it('a slipper thrown at an object in an empty street breaks it', () => {
    const run = armedRun(['slipper'])
    placeObject(run.objects, -3, 0, BIN)
    const events = collect(run, 60)
    expect(broken(events)).toMatchObject([{ type: 'objectBroken', object: 'bin', x: -3, y: 0 }])
  })
})

describe('Hagy Mode', () => {
  it('breaks an object inside the clear rectangle and leaves one outside', () => {
    const run = armedRun([])
    placeObject(run.objects, RAGE_CLEAR_WIDTH / 2 - 0.5, RAGE_CLEAR_HEIGHT / 2 - 0.5, KIOSK)
    placeObject(run.objects, RAGE_CLEAR_WIDTH / 2 + BIN_RADIUS + 0.1, 0, BIN)
    run.rage = 1
    const events = collect(run, 1)
    expect(events.some((e) => e.type === 'rageStart')).toBe(true)
    expect(broken(events)).toMatchObject([
      { type: 'objectBroken', object: 'kiosk', x: RAGE_CLEAR_WIDTH / 2 - 0.5, y: RAGE_CLEAR_HEIGHT / 2 - 0.5 },
    ])
    expect(run.objects.alive[1]).toBe(1)
  })

  it('touching one during Hagy Mode does nothing', () => {
    const run = armedRun([])
    run.rage = 1
    collect(run, 1)
    expect(run.rageLeft).toBeGreaterThan(0)
    placeObject(run.objects, 0, 0, BIN)
    expect(broken(collect(run, 30))).toEqual([])
    expect(run.objects.alive[0]).toBe(1)
  })
})

describe('breaking is not a kill', () => {
  it('changes neither the kills nor the rage, and draws nothing from the bubble\'s stream', () => {
    const a = armedRun(['card', 'whistle', 'steam', 'slipper'], 8)
    const b = armedRun(['card', 'whistle', 'steam', 'slipper'], 8)
    placeObject(a.objects, 2, 0, BIN)
    placeObject(a.objects, 0, -4, KIOSK)
    const events = collect(a, 120)
    collect(b, 120)
    expect(broken(events)).toHaveLength(2)
    expect(events.some((e) => e.type === 'kills')).toBe(false)
    expect([a.kills, a.rage]).toEqual([0, 0])
    expect([b.kills, b.rage]).toEqual([0, 0])
    expect(a.pickups.rng.next()).toBe(b.pickups.rng.next())
    expect(a.rng.next()).toBe(b.rng.next())
  })
})

describe('a seeded run with weapons and objects replays', () => {
  it('the same seed and frames give the same breaks and the same digest', () => {
    const play = (): { run: Run; breaks: string } => {
      const run = createRun(4321, { ...RUN_CONFIG, hagy: TOUGH, startWeapons: ['card', 'whistle', 'steam', 'slipper'] })
      // One right in his way, so at least one breaks.
      placeObject(run.objects, 0, -3, KIOSK)
      const moves: InputAction[] = [UP, RIGHT, { type: 'move', vector: { x: -0.6, y: 0.8 } }, STOP]
      const seen: string[] = []
      for (let n = 0; n < 2400; n++) {
        const input: InputAction[] = n % 300 === 0 ? [moves[(n / 300) % moves.length]] : []
        if (run.choice !== null) input.push({ type: 'choose', index: 0 })
        for (const e of step(run, n % 7 === 0 ? 33 : FRAME, input, FULL_LIMITS)) {
          if (e.type === 'objectBroken') seen.push(`${run.elapsed} ${e.object} ${e.x} ${e.y}`)
        }
      }
      return { run, breaks: seen.join('|') }
    }
    const a = play()
    const b = play()
    expect(a.breaks.length).toBeGreaterThan(0)
    expect(a.breaks).toBe(b.breaks)
    expect(runDigest(a.run)).toBe(runDigest(b.run))
  })
})
