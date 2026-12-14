import { describe, expect, it } from 'vitest'
import { createKillsEvent } from '../src/game/enemies.ts'
import {
  PARTICLE_FLASH_TIME,
  PARTICLE_KILL_BURSTS,
  PARTICLE_KILL_RESERVE,
  PARTICLE_POOL,
  SHAKE_TIME,
} from '../src/game/tuning.ts'
import type { GameEvent, KillsEvent } from '../src/game/types.ts'
import {
  burstFlash,
  burstShake,
  burstSize,
  busy,
  clearParticles,
  createParticles,
  emit,
  emitEvents,
  liveCount,
  shakeOffset,
  stepParticles,
  type BurstKind,
  type Particles,
} from '../src/render/particles.ts'
import { PARTICLE_LEVELS, effectsFor } from '../src/render/quality.ts'

const FULL = effectsFor('high', false)
const CALM = effectsFor('high', true)
const KINDS: readonly BurstKind[] = [
  'kill',
  'hurt',
  'levelUp',
  'evolve',
  'rage',
  'bossDown',
  'break',
  'eat',
  'magnet',
  'chest',
]
const AT = { hagy: { x: 4, y: -1 } }

/** A fixed spread, so tests don't depend on Math.random. */
const half = () => 0.5

/** The live slots. */
function live(system: Particles): number[] {
  const out: number[] = []
  for (let i = 0; i < system.capacity; i++) if (system.alive[i] === 1) out.push(i)
  return out
}

/** A kills report with `n` places along the x axis. */
function kills(n: number): KillsEvent {
  const e = createKillsEvent()
  e.count = n
  e.shown = Math.min(n, e.x.length)
  for (let i = 0; i < e.shown; i++) {
    e.x[i] = i
    e.y[i] = 10
  }
  return e
}

describe('the pool', () => {
  it('starts empty, with a fixed size', () => {
    const system = createParticles()
    expect(system.capacity).toBe(PARTICLE_POOL)
    expect(system.alive).toHaveLength(PARTICLE_POOL)
    expect(liveCount(system)).toBe(0)
    expect(busy(system)).toBe(false)
  })

  it('is bigger than chagai3’s 160: a boss storm and a Hagy Mode clear fit together', () => {
    expect(PARTICLE_POOL).toBeGreaterThan(160)
    expect(PARTICLE_POOL - PARTICLE_KILL_RESERVE).toBeGreaterThanOrEqual(PARTICLE_KILL_BURSTS * burstSize('kill', FULL))
    expect(PARTICLE_KILL_RESERVE).toBeGreaterThanOrEqual(burstSize('bossDown', FULL) + burstSize('rage', FULL))
  })

  it('emits a burst’s count, scaled by the particle share', () => {
    for (const level of PARTICLE_LEVELS) {
      for (const kind of KINDS) {
        const system = createParticles()
        emit(system, kind, 0, 0, 1, effectsFor(level, false), half)
        expect(liveCount(system)).toBe(burstSize(kind, effectsFor(level, false)))
      }
    }
    expect(burstSize('bossDown', effectsFor('medium', false))).toBe(Math.round(burstSize('bossDown', FULL) / 2))
    expect(burstSize('bossDown', effectsFor('off', false))).toBe(0)
  })

  it('emits fewer under reduced motion, and slower', () => {
    for (const kind of KINDS) expect(burstSize(kind, CALM)).toBeLessThan(burstSize(kind, FULL))
    const full = createParticles(80)
    const calm = createParticles(80)
    emit(full, 'evolve', 0, 0, 1, FULL, half)
    emit(calm, 'evolve', 0, 0, 1, CALM, half)
    const speed = (s: Particles) => Math.hypot(s.vx[live(s)[0]], s.vy[live(s)[0]])
    expect(speed(calm)).toBeLessThan(speed(full))
    expect(calm.vz[live(calm)[0]]).toBeLessThan(full.vz[live(full)[0]])
  })

  it('the big bursts outnumber a kill’s flecks, the boss going down most of all', () => {
    for (const kind of ['levelUp', 'evolve', 'rage', 'bossDown'] as const) {
      expect(burstSize(kind, FULL)).toBeGreaterThan(burstSize('kill', FULL) * 4)
    }
    for (const kind of KINDS) expect(burstSize('bossDown', FULL)).toBeGreaterThanOrEqual(burstSize(kind, FULL))
  })

  it('never grows: a full pool drops what doesn’t fit', () => {
    const system = createParticles(30)
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    expect(system.capacity).toBe(30)
    expect(system.alive).toHaveLength(30)
    expect(liveCount(system)).toBe(30)
    expect(system.freeCount).toBe(0)
  })

  it('kill flecks leave the reserve free for the bursts that matter', () => {
    const system = createParticles()
    for (let i = 0; i < 200; i++) emit(system, 'kill', i, 0, 0.6, FULL, half)
    expect(liveCount(system)).toBe(PARTICLE_POOL - PARTICLE_KILL_RESERVE)
    emit(system, 'bossDown', 0, 0, 2, FULL, half)
    expect(liveCount(system)).toBe(PARTICLE_POOL - PARTICLE_KILL_RESERVE + burstSize('bossDown', FULL))
  })

  it('frees particles at the end of their life and reuses the slots', () => {
    const system = createParticles(40)
    emit(system, 'hurt', 0, 0, 1, FULL, half)
    const count = liveCount(system)
    expect(count).toBeGreaterThan(0)
    stepParticles(system, 100)
    expect(liveCount(system)).toBe(count)
    for (let i = 0; i < 20; i++) stepParticles(system, 50)
    expect(liveCount(system)).toBe(0)
    expect(system.freeCount).toBe(40)
    emit(system, 'hurt', 0, 0, 1, FULL, half)
    expect(liveCount(system)).toBe(count)
  })

  it('every burst is gone within a few seconds, even calm ones', () => {
    for (const effects of [FULL, CALM]) {
      const system = createParticles()
      for (const kind of KINDS) emit(system, kind, 0, 0, 1, effects, half)
      for (let i = 0; i < 100; i++) stepParticles(system, 50)
      expect(busy(system)).toBe(false)
    }
  })

  it('stands still for a step of 0 (paused, the cards up)', () => {
    const system = createParticles(80)
    emit(system, 'evolve', 0, 0, 1, FULL, half)
    const before = JSON.stringify(system)
    stepParticles(system, 0)
    expect(JSON.stringify(system)).toBe(before)
  })

  it('lays a falling particle on the ground, never under it', () => {
    const system = createParticles(80)
    emit(system, 'bossDown', 0, 0, 2.6, FULL, half)
    for (let i = 0; i < 25; i++) {
      stepParticles(system, 50)
      for (const p of live(system)) expect(system.z[p]).toBeGreaterThanOrEqual(0)
    }
  })

  it('starts a burst round Hagy on a ring outside his body, flying outward, not on his face', () => {
    const system = createParticles(80)
    emit(system, 'levelUp', 4, -1, 1, FULL, Math.random)
    for (const p of live(system)) {
      const dx = system.x[p] - 4
      const dy = system.y[p] + 1
      expect(Math.hypot(dx, dy)).toBeGreaterThan(0.5)
      // Outward: the speed points away from him.
      expect(dx * system.vx[p] + dy * system.vy[p]).toBeGreaterThan(0)
    }
  })

  it('is cleared for a new run', () => {
    const system = createParticles(80)
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    clearParticles(system)
    expect(liveCount(system)).toBe(0)
    expect(system.freeCount).toBe(80)
    expect(busy(system)).toBe(false)
    // The freed slots work again, each once.
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    expect(new Set(live(system)).size).toBe(liveCount(system))
  })
})

describe('the tint', () => {
  it('a level-up, an evolution and a boss going down tint the street; a hit on Hagy never does', () => {
    for (const kind of ['levelUp', 'evolve', 'bossDown'] as const) expect(burstFlash(kind, FULL)).toBeGreaterThan(0)
    for (const kind of ['kill', 'hurt', 'rage'] as const) expect(burstFlash(kind, FULL)).toBe(0)
  })

  it('stays light, so the danger behind it still reads', () => {
    for (const kind of KINDS) expect(burstFlash(kind, FULL)).toBeLessThanOrEqual(0.3)
  })

  it('is softer under reduced motion', () => {
    expect(burstFlash('evolve', CALM)).toBeLessThan(burstFlash('evolve', FULL))
    expect(burstFlash('evolve', CALM)).toBeGreaterThan(0)
  })

  it('fades away, and a fainter one doesn’t replace a stronger one', () => {
    const system = createParticles(200)
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    expect(system.flashPeak).toBe(burstFlash('bossDown', FULL))
    emit(system, 'levelUp', 0, 0, 1, FULL, half)
    expect(system.flashPeak).toBe(burstFlash('bossDown', FULL))
    stepParticles(system, PARTICLE_FLASH_TIME)
    expect(system.flashLeft).toBe(0)
  })
})

describe('the screen shake', () => {
  it('a hit, Hagy Mode, an evolution and a boss going down shake; a kill and a level-up don’t', () => {
    for (const kind of ['hurt', 'rage', 'evolve', 'bossDown'] as const) expect(burstShake(kind, FULL)).toBeGreaterThan(0)
    for (const kind of ['kill', 'levelUp'] as const) expect(burstShake(kind, FULL)).toBe(0)
  })

  it('a boss going down shakes the most, and never more than a third of a metre', () => {
    for (const kind of KINDS) {
      expect(burstShake(kind, FULL)).toBeLessThanOrEqual(burstShake('bossDown', FULL))
      expect(burstShake(kind, FULL)).toBeLessThanOrEqual(0.34)
    }
  })

  it('none at all under reduced motion', () => {
    const system = createParticles()
    for (const kind of KINDS) {
      expect(burstShake(kind, CALM)).toBe(0)
      emit(system, kind, 0, 0, 1, CALM, half)
    }
    expect(system.shakeLeft).toBe(0)
    expect(shakeOffset(system, { x: 9, y: 9 })).toEqual({ x: 0, y: 0 })
  })

  it('pushes the camera within its size, and dies away', () => {
    const system = createParticles()
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    const size = burstShake('bossDown', FULL)
    const out = { x: 0, y: 0 }
    let moved = false
    for (let t = 0; t < SHAKE_TIME; t += 16) {
      shakeOffset(system, out)
      expect(Math.abs(out.x)).toBeLessThanOrEqual(size)
      expect(Math.abs(out.y)).toBeLessThanOrEqual(size)
      if (out.x !== 0 || out.y !== 0) moved = true
      stepParticles(system, 16)
    }
    expect(moved).toBe(true)
    stepParticles(system, SHAKE_TIME)
    expect(shakeOffset(system, out)).toEqual({ x: 0, y: 0 })
  })

  it('writes into the object it is given (no allocation)', () => {
    const system = createParticles()
    const out = { x: 0, y: 0 }
    expect(shakeOffset(system, out)).toBe(out)
  })

  it('a smaller shake doesn’t cut a bigger one short', () => {
    const system = createParticles()
    emit(system, 'bossDown', 0, 0, 1, FULL, half)
    stepParticles(system, 20)
    const left = system.shakeLeft
    emit(system, 'hurt', 0, 0, 1, FULL, half)
    expect(system.shakePeak).toBe(burstShake('bossDown', FULL))
    expect(system.shakeLeft).toBe(left)
  })
})

describe('emitEvents', () => {
  it('bursts at each kill place, at most PARTICLE_KILL_BURSTS of them', () => {
    const few = createParticles()
    emitEvents(few, [kills(3)], AT, FULL, half)
    expect(liveCount(few)).toBe(3 * burstSize('kill', FULL))
    const xs = new Set(live(few).map((p) => few.x[p]))
    expect(xs).toEqual(new Set([0, 1, 2]))

    const many = createParticles()
    emitEvents(many, [kills(300)], AT, FULL, half)
    expect(liveCount(many)).toBe(PARTICLE_KILL_BURSTS * burstSize('kill', FULL))
  })

  it('bursts round Hagy for a hit, a level-up, an evolution, Hagy Mode and a revive', () => {
    const cases: [GameEvent, BurstKind][] = [
      [{ type: 'hurt', damage: 5, health: 50 }, 'hurt'],
      [{ type: 'levelUp', level: 2, offers: [] }, 'levelUp'],
      [{ type: 'evolve', weapon: 'card', evolved: 'red-card' }, 'evolve'],
      [{ type: 'rageStart', cleared: 0 }, 'rage'],
      [{ type: 'revive', health: 50, cleared: 3, radius: 3 }, 'rage'],
    ]
    for (const [event, kind] of cases) {
      const system = createParticles()
      emitEvents(system, [event], AT, FULL, Math.random)
      expect(liveCount(system)).toBe(burstSize(kind, FULL))
      for (const p of live(system)) expect(Math.hypot(system.x[p] - 4, system.y[p] + 1)).toBeLessThan(1.5)
    }
  })

  it('bursts where a boss went down; The Choir gets two', () => {
    const mini = createParticles()
    emitEvents(mini, [{ type: 'bossDown', boss: 'mini-boss', x: -6, y: 20 }], AT, FULL, Math.random)
    expect(liveCount(mini)).toBe(burstSize('bossDown', FULL))
    for (const p of live(mini)) expect(Math.hypot(mini.x[p] + 6, mini.y[p] - 20)).toBeLessThan(1.5)
    expect(mini.shakeLeft).toBeGreaterThan(0)
    expect(mini.flashLeft).toBeGreaterThan(0)

    const choir = createParticles()
    emitEvents(choir, [{ type: 'bossDown', boss: 'choir', x: 0, y: -8 }], AT, FULL, Math.random)
    expect(liveCount(choir)).toBe(2 * burstSize('bossDown', FULL))
  })

  it('bursts flecks where a street object broke, in that object’s own colours', () => {
    const colours = (s: Particles) => new Set(live(s).map((p) => s.color[p]))
    const bin = createParticles()
    emitEvents(bin, [{ type: 'objectBroken', object: 'bin', x: 7, y: -3, drop: 'xp' }], AT, FULL, Math.random)
    expect(liveCount(bin)).toBe(burstSize('break', FULL))
    for (const p of live(bin)) expect(Math.hypot(bin.x[p] - 7, bin.y[p] + 3)).toBeLessThan(0.5)
    const chairs = createParticles()
    emitEvents(chairs, [{ type: 'objectBroken', object: 'chairs', x: 0, y: 0, drop: 'food' }], AT, FULL, Math.random)
    for (const c of colours(bin)) expect(colours(chairs).has(c)).toBe(false)
    expect(bin.shakeLeft).toBe(0)
    expect(bin.flashLeft).toBe(0)
  })

  it('green sparks off Hagy when he eats, a ring of sparks for a magnet; nothing for the filler’s heal', () => {
    const eat = createParticles()
    emitEvents(eat, [{ type: 'heal', amount: 25, health: 80, from: 'food', look: 'falafel' }], AT, FULL, Math.random)
    expect(liveCount(eat)).toBe(burstSize('eat', FULL))
    for (const p of live(eat)) expect(Math.hypot(eat.x[p] - 4, eat.y[p] + 1)).toBeLessThan(1)

    const magnet = createParticles()
    emitEvents(magnet, [{ type: 'magnet' }], AT, FULL, Math.random)
    expect(liveCount(magnet)).toBe(burstSize('magnet', FULL))
    // A ring: every spark starts the same distance out and runs outward.
    for (const p of live(magnet)) {
      const dx = magnet.x[p] - 4
      const dy = magnet.y[p] + 1
      expect(Math.hypot(dx, dy)).toBeCloseTo(0.7, 4)
      expect(dx * magnet.vx[p] + dy * magnet.vy[p]).toBeGreaterThan(0)
    }

    const filler = createParticles()
    emitEvents(filler, [{ type: 'heal', amount: 30, health: 90, from: 'filler', look: null }], AT, FULL, half)
    expect(busy(filler)).toBe(false)
  })

  it('gold confetti where an opened chest lay (not round Hagy), with no tint or shake of its own', () => {
    const system = createParticles()
    const opened: GameEvent = { type: 'chest', size: 1, rewards: [{ kind: 'weapon', id: 'card', level: 2 }], jackpot: false, x: 9, y: 5, reel: true }
    emitEvents(system, [opened], AT, FULL, Math.random)
    expect(liveCount(system)).toBe(burstSize('chest', FULL))
    for (const p of live(system)) {
      expect(Math.hypot(system.x[p] - 9, system.y[p] - 5)).toBeLessThan(0.5)
      // It fountains up.
      expect(system.vz[p]).toBeGreaterThan(0)
    }
    expect(system.flashLeft).toBe(0)
    expect(system.shakeLeft).toBe(0)
  })

  it('a chest’s evolution: the evolve’s burst, tint and shake round Hagy, and the chest’s gold where it lay', () => {
    const system = createParticles()
    const events: GameEvent[] = [
      { type: 'evolve', weapon: 'card', evolved: 'red-card' },
      { type: 'chest', size: 1, rewards: [{ kind: 'evolve', weapon: 'card', evolved: 'red-card' }], jackpot: false, x: 9, y: 5, reel: true },
    ]
    emitEvents(system, events, AT, FULL, Math.random)
    expect(liveCount(system)).toBe(burstSize('evolve', FULL) + burstSize('chest', FULL))
    expect(system.flashPeak).toBe(burstFlash('evolve', FULL))
    expect(system.shakeLeft).toBeGreaterThan(0)
    // Under reduced motion: no shake, fewer of each.
    const calm = createParticles()
    emitEvents(calm, events, AT, CALM, Math.random)
    expect(calm.shakeLeft).toBe(0)
    expect(liveCount(calm)).toBe(burstSize('evolve', CALM) + burstSize('chest', CALM))
  })

  it('the chest’s burst: bigger than food’s, smaller than an evolution’s, calmer under reduced motion', () => {
    expect(burstSize('chest', FULL)).toBeGreaterThan(burstSize('eat', FULL))
    expect(burstSize('chest', FULL)).toBeLessThan(burstSize('evolve', FULL))
    expect(burstSize('chest', CALM)).toBeGreaterThan(0)
    expect(burstSize('chest', CALM)).toBeLessThan(burstSize('chest', FULL))
    expect(burstSize('chest', effectsFor('off', false))).toBe(0)
  })

  it('the new bursts are small next to a level-up, and calmer under reduced motion', () => {
    for (const kind of ['break', 'eat', 'magnet'] as const) {
      expect(burstSize(kind, FULL)).toBeGreaterThan(0)
      expect(burstSize(kind, FULL)).toBeLessThan(burstSize('levelUp', FULL))
      expect(burstSize(kind, CALM)).toBeGreaterThan(0)
      expect(burstSize(kind, CALM)).toBeLessThan(burstSize(kind, FULL))
      expect(burstSize(kind, effectsFor('off', false))).toBe(0)
    }
  })

  it('adds nothing for the other events, or none', () => {
    const system = createParticles()
    const quiet: GameEvent[] = [
      { type: 'xp', amount: 3 },
      { type: 'rageEnd' },
      { type: 'hagiStart' },
      { type: 'hagiEnd' },
      { type: 'wave', wave: 1, arrives: null },
      { type: 'bossWarning', boss: 'choir', lead: 3000 },
      { type: 'runOver', result: { won: false, place: 'street', extra: false, elapsed: 1000, level: 1, kills: 0, hitsTaken: 1, evolutions: 0, bossesBeaten: 0, coins: 0, chests: 0, weapons: [], daily: null, placeLevel: 0, spent: 0, jackpots: 0, elites: 0, character: 'hagy', met: [], cheated: false } },
    ]
    emitEvents(system, quiet, AT, FULL, half)
    emitEvents(system, [], AT, FULL, half)
    expect(busy(system)).toBe(false)
  })

  it('adds nothing with the particles off, but still shakes for the big ones', () => {
    const system = createParticles()
    emitEvents(system, [{ type: 'bossDown', boss: 'mini-boss', x: 0, y: 0 }], AT, effectsFor('off', false), half)
    expect(liveCount(system)).toBe(0)
    expect(system.shakeLeft).toBeGreaterThan(0)
  })

  it('never touches its random source when nothing is emitted, so it can’t be the run’s', () => {
    let calls = 0
    const counted = () => {
      calls++
      return 0.5
    }
    emitEvents(createParticles(), [kills(5)], AT, effectsFor('off', true), counted)
    expect(calls).toBe(0)
  })
})
