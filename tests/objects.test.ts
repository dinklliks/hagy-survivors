import { describe, expect, it } from 'vitest'
import { NO_BOSSES } from '../src/game/bosses.ts'
import { choirCame } from '../src/game/choir.ts'
import { kindIndex, spawnEnemy } from '../src/game/enemies.ts'
import { HAGY_TUNING } from '../src/game/hagy.ts'
import {
  NO_OBJECTS,
  OBJECT_TUNING,
  createStreetObjects,
  liveObjects,
  placeObject,
  type StreetObjects,
} from '../src/game/objects.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  OBJECT_COUNT,
  OBJECT_KINDS,
  OBJECT_POOL_SIZE,
  OBJECT_RESPAWN,
  SPAWN_HEIGHT,
  SPAWN_WIDTH,
  STRAGGLER_MARGIN,
} from '../src/game/tuning.ts'
import type { InputAction, Ms, StepInput } from '../src/game/types.ts'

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
