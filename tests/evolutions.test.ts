import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { createEnemyPool, createKillsEvent, kindIndex, killEnemy, spawnEnemy, type EnemyPool } from '../src/game/enemies.ts'
import { createGrid, rebuildGrid, type Grid } from '../src/game/grid.ts'
import { createHitsEvent } from '../src/game/hits.ts'
import { createRng } from '../src/game/rng.ts'
import { pairHint, readyEvolutions, rollOffers } from '../src/game/offers.ts'
import { givePassive, statsFor } from '../src/game/passives.ts'
import {
  PROJECTILE_CARD,
  PROJECTILE_RED_CARD,
  createProjectilePool,
  liveProjectiles,
  setBounce,
  spawnProjectile,
  stepProjectiles,
  type ProjectilePool,
} from '../src/game/projectiles.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, runDigest, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import {
  CARD_LEVELS,
  CARD_RADIUS,
  ENEMY_KINDS,
  FINAL_WHISTLE_BAND,
  FINAL_WHISTLE_COOLDOWN,
  FINAL_WHISTLE_DAMAGE,
  FINAL_WHISTLE_PUSH,
  FINAL_WHISTLE_RADIUS_SCALE,
  FINAL_WHISTLE_SPEED,
  LUNGS_RADIUS,
  POCKET_CARDS,
  PROJECTILE_HIT_MEMORY,
  RED_CARD_BOUNCES,
  RED_CARD_BOUNCE_RANGE,
  RED_CARD_DAMAGE,
  RED_CARD_SPEED,
  WEAPON_LEVELS,
  WHISTLE_BAND,
  WHISTLE_LEVELS,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning, GameEvent, Offer } from '../src/game/types.ts'
import { WEAPONS, giveWeapon, stepWeapons } from '../src/game/weapons.ts'
import { throwRedCards } from '../src/game/weapons/card.ts'
import {
  blowFinalWhistle,
  blowWhistle,
  createWhistleWaves,
  finalWhistleRadius,
  liveWaves,
  startWave,
  stepWaves,
} from '../src/game/weapons/whistle.ts'
import { cardView, hintText, levelUpView } from '../src/ui/level-up.ts'

/** Weapon hits with no critical hits, so each one does exactly its damage. */
const NO_CRITS = createHitsEvent(createRng(1), 0)

/** No spawns, and tough shouters that stand still and never hurt him: each test places its own. */
const STILL: RunConfig = {
  ...RUN_CONFIG,
  crowd: {
    ...CROWD_TUNING,
    waves: [],
    kinds: ENEMY_KINDS.map((k) => ({ ...k, speed: 0, health: 1000, damage: 0 })),
  },
}
const UNARMED: RunConfig = { ...STILL, startWeapons: [] }
/** Unarmed, with a steam that has no evolution. */
const BARE_STEAM: RunConfig = {
  ...UNARMED,
  weapons: { ...WEAPONS, steam: { ...WEAPONS.steam, partner: null, evolved: null } },
}
const KID = kindIndex('kid')

/** A run holding `weapon` at its top level (and the passives given), its numbers recomputed. */
function armed(weapon: 'card' | 'whistle', passives: [('pocket' | 'lungs' | 'legs'), number][] = []): Run {
  const run = createRun(1, UNARMED)
  giveWeapon(run.weapons, weapon).level = WEAPON_LEVELS
  for (const [id, level] of passives) givePassive(run.passives, id).level = level
  run.stats = statsFor(run)
  return run
}

/** Opens a choice with `offers` and picks the first, through `step`; returns that step's events. */
function pick(run: Run, offers: Offer[]): GameEvent[] {
  run.choice = { level: run.level, offers }
  return [...step(run, 0, [{ type: 'choose', index: 0 }], FULL_LIMITS)]
}

// ---------- The offer rule ----------

describe('when an evolution is offered', () => {
  it('a top-level weapon whose partner passive he holds', () => {
    const run = armed('card', [['pocket', 1]])
    expect(readyEvolutions(run)).toEqual([{ kind: 'evolve', id: 'card' }])
    const whistle = armed('whistle', [['lungs', 3]])
    expect(readyEvolutions(whistle)).toEqual([{ kind: 'evolve', id: 'whistle' }])
  })

  it('not below the top level', () => {
    const run = armed('card', [['pocket', 5]])
    run.weapons[0].level = WEAPON_LEVELS - 1
    expect(readyEvolutions(run)).toEqual([])
  })

  it('not without the partner (another passive doesn’t count)', () => {
    expect(readyEvolutions(armed('card', [['lungs', 5], ['legs', 5]]))).toEqual([])
    expect(readyEvolutions(armed('whistle', [['pocket', 5]]))).toEqual([])
  })

  it('not once evolved', () => {
    const run = armed('card', [['pocket', 1]])
    run.weapons[0].evolved = true
    expect(readyEvolutions(run)).toEqual([])
  })

  it('a ready evolution is always one of the 3 cards', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = createRun(seed, UNARMED)
      giveWeapon(run.weapons, 'whistle').level = WEAPON_LEVELS
      givePassive(run.passives, 'lungs')
      for (let k = 0; k < 5; k++) expect(rollOffers(run)).toContainEqual({ kind: 'evolve', id: 'whistle' })
    }
  })
})

// ---------- The pick and the `evolve` event ----------

describe('picking an evolution', () => {
  it('evolves the weapon in its slot, sends `evolve` and is ready at once', () => {
    const run = armed('card', [['pocket', 2]])
    giveWeapon(run.weapons, 'whistle')
    run.weapons[0].cooldown = 400
    const events = pick(run, [{ kind: 'evolve', id: 'card' }])
    expect(events).toContainEqual({ type: 'evolve', weapon: 'card', evolved: 'red-card' })
    expect(run.weapons.map((w) => [w.id, w.level, w.evolved])).toEqual([
      ['card', WEAPON_LEVELS, true],
      ['whistle', 1, false],
    ])
    expect(run.weapons[0].cooldown).toBe(0)
    expect(run.choice).toBeNull()
  })

  it('the whistle becomes "שריקת סיום"', () => {
    const run = armed('whistle', [['lungs', 1]])
    expect(pick(run, [{ kind: 'evolve', id: 'whistle' }])).toContainEqual({
      type: 'evolve',
      weapon: 'whistle',
      evolved: 'final-whistle',
    })
  })

  it('a weapon already evolved, or with no evolved form, sends nothing', () => {
    const run = armed('card', [['pocket', 1]])
    run.weapons[0].evolved = true
    expect(pick(run, [{ kind: 'evolve', id: 'card' }]).some((e) => e.type === 'evolve')).toBe(false)
    // A config whose steam has no evolution (every weapon in the registry has one).
    const bare = createRun(1, BARE_STEAM)
    giveWeapon(bare.weapons, 'steam').level = WEAPON_LEVELS
    expect(pick(bare, [{ kind: 'evolve', id: 'steam' }]).some((e) => e.type === 'evolve')).toBe(false)
    expect(bare.weapons.find((w) => w.id === 'steam')?.evolved).toBe(false)
  })
})

// ---------- The pair hint ----------

describe('pairHint', () => {
  it('a weapon’s card names the partner passive he holds', () => {
    const run = createRun(1, STILL)
    const offer: Offer = { kind: 'weapon', id: 'card', level: 2 }
    expect(pairHint(run, offer)).toBeNull()
    givePassive(run.passives, 'pocket')
    expect(pairHint(run, offer)).toEqual({ held: { kind: 'passive', id: 'pocket' }, evolved: 'red-card' })
    // A new weapon too.
    givePassive(run.passives, 'lungs')
    expect(pairHint(run, { kind: 'weapon', id: 'whistle', level: 1 })).toEqual({
      held: { kind: 'passive', id: 'lungs' },
      evolved: 'final-whistle',
    })
  })

  it('a passive’s card names the weapon he holds that it pairs with', () => {
    const run = createRun(1, STILL)
    expect(pairHint(run, { kind: 'passive', id: 'pocket', level: 1 })).toEqual({
      held: { kind: 'weapon', id: 'card' },
      evolved: 'red-card',
    })
    expect(pairHint(run, { kind: 'passive', id: 'lungs', level: 1 })).toBeNull()
    expect(pairHint(run, { kind: 'passive', id: 'legs', level: 1 })).toBeNull()
  })

  it('no hint for a weapon already evolved', () => {
    const run = createRun(1, STILL)
    run.weapons[0].evolved = true
    expect(pairHint(run, { kind: 'passive', id: 'pocket', level: 2 })).toBeNull()
  })

  it('no hint for a weapon with no evolution (a null partner), nor for its passive', () => {
    const run = createRun(1, BARE_STEAM)
    for (const id of ['pocket', 'lungs', 'hot-blood'] as const) givePassive(run.passives, id)
    expect(pairHint(run, { kind: 'weapon', id: 'steam', level: 1 })).toBeNull()
    giveWeapon(run.weapons, 'steam')
    expect(pairHint(run, { kind: 'passive', id: 'hot-blood', level: 2 })).toBeNull()
  })

  it('none on an evolution or a filler', () => {
    const run = armed('card', [['pocket', 1]])
    expect(pairHint(run, { kind: 'evolve', id: 'card' })).toBeNull()
    expect(pairHint(run, { kind: 'filler', id: 'health' })).toBeNull()
  })

  it('reads as "אבולוציה עם" and the held half’s name, short enough for a 320 px card', () => {
    expect(hintText({ held: { kind: 'passive', id: 'pocket' }, evolved: 'red-card' })).toBe(
      `אבולוציה עם ${CONTENT.cards.passives.pocket.name}`,
    )
    expect(hintText({ held: { kind: 'weapon', id: 'whistle' }, evolved: 'final-whistle' })).toBe(
      `אבולוציה עם ${CONTENT.cards.weapons.whistle.name}`,
    )
    for (const id of ['card', 'whistle'] as const) {
      const def = WEAPONS[id]
      const both = [
        hintText({ held: { kind: 'passive', id: def.partner! }, evolved: def.evolved! }),
        hintText({ held: { kind: 'weapon', id }, evolved: def.evolved! }),
      ]
      for (const text of both) expect(text.length, text).toBeLessThanOrEqual(24)
    }
  })

  it('fills the card’s hint slot', () => {
    const run = createRun(1, STILL)
    const offer: Offer = { kind: 'passive', id: 'pocket', level: 1 }
    const pair = pairHint(run, offer)
    expect(cardView(offer, run.config, CONTENT.cards, pair).hint).toBe(hintText(pair!))
    const view = levelUpView(
      { level: 2, offers: [offer, { kind: 'passive', id: 'legs', level: 1 }, { kind: 'filler', id: 'rage' }] },
      run.config,
      CONTENT.cards,
      (o) => pairHint(run, o),
    )
    expect(view.cards.map((c) => c.hint)).toEqual([hintText(pair!), null, null])
  })
})

// ---------- The red card ----------

/** Thick, tough shouters standing still. */
const TOUGH: readonly EnemyKindTuning[] = [{ id: 'kid', radius: 0.4, speed: 0, health: 1000, damage: 0, xp: 1, boss: false }]

interface Field {
  readonly shots: ProjectilePool
  readonly enemies: EnemyPool
  readonly grid: Grid
}

function field(): Field {
  return { shots: createProjectilePool(16), enemies: createEnemyPool(32), grid: createGrid(32) }
}

const kills = createKillsEvent()

function fly(f: Field, dt: number): void {
  rebuildGrid(f.grid, f.enemies, 0, 0)
  stepProjectiles(f.shots, f.enemies, f.grid, TOUGH, dt, kills, NO_CRITS, { x: 0, y: 0 })
}

/** A red card thrown along +x from the origin with the tuned numbers. */
function redCard(f: Field): number {
  const i = spawnProjectile(
    f.shots,
    PROJECTILE_RED_CARD,
    0,
    0,
    RED_CARD_SPEED,
    0,
    CARD_RADIUS,
    RED_CARD_DAMAGE,
    RED_CARD_BOUNCES,
    CARD_LEVELS[WEAPON_LEVELS - 1].range,
  )
  setBounce(f.shots, i, RED_CARD_BOUNCE_RANGE)
  return i
}

describe('the red card', () => {
  it('its bounces fit the hit memory', () => {
    expect(RED_CARD_BOUNCES + 1).toBeLessThanOrEqual(PROJECTILE_HIT_MEMORY)
    expect(WEAPONS.card.red).toEqual({
      damage: RED_CARD_DAMAGE,
      speed: RED_CARD_SPEED,
      bounces: RED_CARD_BOUNCES,
      bounceRange: RED_CARD_BOUNCE_RANGE,
    })
  })

  it('bounces from shouter to shouter around a corner, each once, then is gone', () => {
    const f = field()
    // A path a straight card can't follow; the last one is one too many.
    const path = [[3, 0], [3, 3], [0, 3], [-3, 3], [-3, 0]].map(([x, y]) => spawnEnemy(f.enemies, 0, x, y, TOUGH))
    const spare = spawnEnemy(f.enemies, 0, -3, -3, TOUGH)
    redCard(f)
    for (let k = 0; k < 200 && liveProjectiles(f.shots) > 0; k++) fly(f, 20)
    for (const i of path) expect(f.enemies.health[i]).toBe(1000 - RED_CARD_DAMAGE)
    expect(f.enemies.health[spare]).toBe(1000)
    expect(liveProjectiles(f.shots)).toBe(0)
  })

  it('a yellow card on the same path hits only what is in its line', () => {
    const f = field()
    const first = spawnEnemy(f.enemies, 0, 3, 0, TOUGH)
    const corner = spawnEnemy(f.enemies, 0, 3, 3, TOUGH)
    spawnProjectile(f.shots, PROJECTILE_CARD, 0, 0, 14, 0, CARD_RADIUS, 10, 2, 12)
    for (let k = 0; k < 200 && liveProjectiles(f.shots) > 0; k++) fly(f, 20)
    expect(f.enemies.health[first]).toBe(990)
    expect(f.enemies.health[corner]).toBe(1000)
  })

  it('homes on its next shouter, so one walking away is still caught', () => {
    const f = field()
    spawnEnemy(f.enemies, 0, 2, 0, TOUGH)
    const runner = spawnEnemy(f.enemies, 0, 2, 3, TOUGH)
    redCard(f)
    for (let k = 0; k < 100 && f.enemies.health[runner] === 1000; k++) {
      f.enemies.x[runner] += 0.06 // 3 m/s sideways
      fly(f, 20)
    }
    expect(f.enemies.health[runner]).toBe(1000 - RED_CARD_DAMAGE)
  })

  it('a target that goes down to something else: it turns to the next one', () => {
    const f = field()
    spawnEnemy(f.enemies, 0, 2, 0, TOUGH)
    const near = spawnEnemy(f.enemies, 0, 2, 2, TOUGH)
    const next = spawnEnemy(f.enemies, 0, 4, 0.5, TOUGH)
    const i = redCard(f)
    for (let k = 0; k < 50 && f.shots.target[i] < 0; k++) fly(f, 20)
    expect(f.shots.target[i]).toBe(near)
    killEnemy(f.enemies, near)
    fly(f, 20)
    expect(f.shots.target[i]).toBe(next)
  })

  it('with nobody left in reach it flies on straight to the end of its range', () => {
    const f = field()
    spawnEnemy(f.enemies, 0, 2, 0, TOUGH)
    spawnEnemy(f.enemies, 0, 2 + RED_CARD_BOUNCE_RANGE + 3, 4, TOUGH)
    const i = redCard(f)
    for (let k = 0; k < 10; k++) fly(f, 20)
    expect(f.shots.target[i]).toBe(-1)
    expect(f.shots.vy[i]).toBe(0)
    for (let k = 0; k < 200 && liveProjectiles(f.shots) > 0; k++) fly(f, 20)
    expect(liveProjectiles(f.shots)).toBe(0)
  })

  it('thrown as many as the top card plus the pocket’s, with the red numbers', () => {
    const run = armed('card', [['pocket', 3]])
    run.weapons[0].evolved = true
    spawnEnemy(run.enemies, KID, 4, 0)
    expect(throwRedCards(run, run.stats.weapons.card, run.stats.weapons.card.levels[WEAPON_LEVELS - 1])).toBe(true)
    const p = run.projectiles
    const thrown = CARD_LEVELS[WEAPON_LEVELS - 1].count + POCKET_CARDS[2]
    expect(liveProjectiles(p)).toBe(thrown)
    for (let i = 0; i < p.capacity; i++) {
      if (p.alive[i] === 0) continue
      expect(p.kind[i]).toBe(PROJECTILE_RED_CARD)
      expect(p.damage[i]).toBe(RED_CARD_DAMAGE)
      expect(Math.hypot(p.vx[i], p.vy[i])).toBeCloseTo(RED_CARD_SPEED, 9)
      expect(p.bounceRange[i]).toBe(RED_CARD_BOUNCE_RANGE)
    }
  })

  it('an evolved card throws red cards in a run; it waits with nobody near', () => {
    const run = armed('card', [['pocket', 1]])
    pick(run, [{ kind: 'evolve', id: 'card' }])
    stepWeapons(run, 20)
    expect(liveProjectiles(run.projectiles)).toBe(0)
    expect(run.weapons[0].cooldown).toBe(0)
    spawnEnemy(run.enemies, KID, 3, 0)
    step(run, 20, [], FULL_LIMITS)
    let red = 0
    for (let i = 0; i < run.projectiles.capacity; i++) {
      if (run.projectiles.alive[i] === 1 && run.projectiles.kind[i] === PROJECTILE_RED_CARD) red++
    }
    expect(red).toBe(CARD_LEVELS[WEAPON_LEVELS - 1].count + POCKET_CARDS[0])
  })
})

// ---------- "שריקת סיום" ----------

describe('"שריקת סיום"', () => {
  const ring = () => ({
    enemies: createEnemyPool(32),
    grid: createGrid(32),
    waves: createWhistleWaves(4, 32),
  })
  type Ring = ReturnType<typeof ring>
  const BODY = TOUGH[0].radius

  function grow(w: Ring, dt: number): void {
    rebuildGrid(w.grid, w.enemies, 0, 0)
    stepWaves(w.waves, w.enemies, w.grid, TOUGH, dt, kills, NO_CRITS)
  }

  function final(w: Ring, maxRadius: number): number {
    return startWave(w.waves, 0, 0, maxRadius, FINAL_WHISTLE_SPEED, 5, FINAL_WHISTLE_BAND, FINAL_WHISTLE_PUSH)
  }

  it('its numbers', () => {
    expect(WEAPONS.whistle.final).toEqual({
      damage: FINAL_WHISTLE_DAMAGE,
      cooldown: FINAL_WHISTLE_COOLDOWN,
      radiusScale: FINAL_WHISTLE_RADIUS_SCALE,
      speed: FINAL_WHISTLE_SPEED,
      band: FINAL_WHISTLE_BAND,
      push: FINAL_WHISTLE_PUSH,
    })
    expect(FINAL_WHISTLE_RADIUS_SCALE).toBeGreaterThan(1)
    expect(FINAL_WHISTLE_BAND).toBeGreaterThan(WHISTLE_BAND)
    // Thicker than its front moves in a 50 ms frame plus a scooter walking in.
    expect(FINAL_WHISTLE_BAND).toBeGreaterThan(FINAL_WHISTLE_SPEED * 0.05 + 3.4 * 0.05)
  })

  it('pushes a shouter it hits out from where it was blown, up to its push, hitting once', () => {
    const w = ring()
    const i = spawnEnemy(w.enemies, 0, 0.6, 0.8, TOUGH) // 1 m out
    final(w, 8)
    for (let k = 0; k < 60 && liveWaves(w.waves) > 0; k++) grow(w, 20)
    expect(w.enemies.health[i]).toBe(995)
    const d = Math.hypot(w.enemies.x[i], w.enemies.y[i])
    expect(d).toBeCloseTo(1 + FINAL_WHISTLE_PUSH, 9)
    // Straight out, the same direction.
    expect(w.enemies.x[i] / w.enemies.y[i]).toBeCloseTo(0.75, 9)
  })

  it('no further than its stop (its back edge on the last front)', () => {
    const w = ring()
    const i = spawnEnemy(w.enemies, 0, 5.5, 0, TOUGH)
    final(w, 6)
    for (let k = 0; k < 60 && liveWaves(w.waves) > 0; k++) grow(w, 20)
    expect(w.enemies.x[i]).toBeCloseTo(6 + BODY, 9)
  })

  it('carries one walking in against it on 50 ms frames', () => {
    for (const start of [0.8, 1.6, 2.7]) {
      const w = ring()
      const i = spawnEnemy(w.enemies, 0, start, 0, TOUGH)
      final(w, 7)
      let furthest = start
      for (let k = 0; k < 20 && liveWaves(w.waves) > 0; k++) {
        w.enemies.x[i] -= 3.4 * 0.05
        grow(w, 50)
        furthest = Math.max(furthest, w.enemies.x[i])
      }
      expect(w.enemies.health[i], `from ${start} m`).toBe(995)
      // The push counts what it undid of the walk too, so the net gain is a little under the push.
      expect(furthest, `from ${start} m`).toBeGreaterThan(start + 1.2)
    }
  })

  it('a plain whistle ring moves nobody', () => {
    const w = ring()
    const i = spawnEnemy(w.enemies, 0, 1, 0, TOUGH)
    startWave(w.waves, 0, 0, 4, 8, 5)
    for (let k = 0; k < 60 && liveWaves(w.waves) > 0; k++) grow(w, 20)
    expect(w.enemies.health[i]).toBe(995)
    expect([w.enemies.x[i], w.enemies.y[i]]).toEqual([1, 0])
  })

  it('reaches wider than the whistle, its radius from the whistle’s level with the lungs in', () => {
    const run = armed('whistle', [['lungs', 3]])
    const def = run.stats.weapons.whistle
    const level = def.levels[WEAPON_LEVELS - 1]
    const plain = WHISTLE_LEVELS[WEAPON_LEVELS - 1].radius * LUNGS_RADIUS[2]
    expect(level.radius).toBeCloseTo(plain, 12)
    expect(finalWhistleRadius(def, level)).toBeCloseTo(plain * FINAL_WHISTLE_RADIUS_SCALE, 12)
    // A shouter past the whistle's reach but inside the final one's.
    spawnEnemy(run.enemies, KID, plain + 0.5, 0)
    expect(blowWhistle(run, level)).toBe(false)
    expect(blowFinalWhistle(run, def, level)).toBe(true)
    const wv = run.waves
    expect([wv.maxRadius[0], wv.speed[0], wv.damage[0], wv.band[0], wv.push[0]]).toEqual([
      plain * FINAL_WHISTLE_RADIUS_SCALE,
      FINAL_WHISTLE_SPEED,
      FINAL_WHISTLE_DAMAGE,
      FINAL_WHISTLE_BAND,
      FINAL_WHISTLE_PUSH,
    ])
  })

  it('an evolved whistle blows it in a run, once per its own cooldown', () => {
    const run = armed('whistle', [['lungs', 1]])
    pick(run, [{ kind: 'evolve', id: 'whistle' }])
    spawnEnemy(run.enemies, kindIndex('megaphone'), 2, 0)
    const blows: number[] = []
    for (let t = 0; t < FINAL_WHISTLE_COOLDOWN * 3; t += 20) {
      const before = run.waves.alive.slice()
      stepWeapons(run, 20)
      for (let k = 0; k < run.waves.capacity; k++) {
        if (before[k] === 0 && run.waves.alive[k] === 1) {
          blows.push(t)
          expect(run.waves.push[k]).toBe(FINAL_WHISTLE_PUSH)
        }
      }
      // Rings run their course between blows.
      run.waves.alive.fill(0)
    }
    expect(blows[0]).toBe(0)
    // The first wait is one frame short (it was ready at once and blew during that frame), then
    // exactly its cooldown, not the whistle's.
    expect(blows[1]).toBe(FINAL_WHISTLE_COOLDOWN - 20)
    for (let k = 2; k < blows.length; k++) expect(blows[k] - blows[k - 1]).toBe(FINAL_WHISTLE_COOLDOWN)
    expect(blows.length).toBeGreaterThanOrEqual(3)
  })

  it('pushes the crowd off Hagy through `step`, and the digest sees it', () => {
    const run = armed('whistle', [['lungs', 1]])
    pick(run, [{ kind: 'evolve', id: 'whistle' }])
    // The run's tough kid (a real one would fall to the first ring and never be pushed).
    const i = spawnEnemy(run.enemies, KID, 1, 0, STILL.crowd.kinds)
    const twin = createRun(1, UNARMED)
    giveWeapon(twin.weapons, 'whistle').level = WEAPON_LEVELS
    givePassive(twin.passives, 'lungs')
    twin.stats = statsFor(twin)
    pick(twin, [{ kind: 'evolve', id: 'whistle' }])
    spawnEnemy(twin.enemies, KID, 1, 0, STILL.crowd.kinds)
    for (let k = 0; k < 30; k++) {
      step(run, 20, [], FULL_LIMITS)
      step(twin, 20, [], FULL_LIMITS)
    }
    expect(run.enemies.x[i]).toBeGreaterThan(1 + FINAL_WHISTLE_PUSH / 2)
    expect(runDigest(run)).toBe(runDigest(twin))
  })
})
