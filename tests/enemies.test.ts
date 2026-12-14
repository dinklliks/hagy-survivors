import { describe, expect, it } from 'vitest'
import {
  clearEnemies,
  clearKills,
  createEnemyPool,
  createKillsEvent,
  damageEnemy,
  fadeFlashes,
  kindIndex,
  killEnemy,
  liveCount,
  spawnEnemy,
} from '../src/game/enemies.ts'
import { createRng } from '../src/game/rng.ts'
import {
  ENEMY_CAP,
  ENEMY_HIT_FLASH,
  ENEMY_KINDS,
  ENEMY_POOL_SIZE,
  KILL_PLACES_MAX,
} from '../src/game/tuning.ts'
import type { EnemyKindTuning } from '../src/game/types.ts'
import { createXpTokens, liveTokens } from '../src/game/xp.ts'

const KINDS: readonly EnemyKindTuning[] = [
  { id: 'kid', radius: 0.3, speed: 1, health: 10, damage: 5, xp: 1, boss: false },
  { id: 'megaphone', radius: 0.5, speed: 1, health: 40, damage: 10, xp: 3, boss: false },
]

describe('the kinds table', () => {
  it('has the crowd (the fans and their bus too), the street\'s two mini-bosses, The Choir and the other places\' two each, each with sane numbers', () => {
    expect(ENEMY_KINDS.map((k) => k.id)).toEqual([
      'kid',
      'scooter',
      'megaphone',
      'fan',
      'bus',
      'mini-boss',
      'mini-boss-2',
      'choir',
      'uncle',
      'dj',
      'sergeant',
      'commander',
      'lifeguard',
      'matkot',
      'bride-mother',
      'chief',
      'beach-king',
      'speaker-stack',
      'lifeguard-tower',
      'capo',
      'steward',
      'stadium-boss',
    ])
    expect(ENEMY_KINDS.map((k) => k.boss)).toEqual([
      false, false, false, false, false, true, true, true, true, true, true, true, true, true, true, true, true, false, false,
      true, true, true,
    ])
    for (const k of ENEMY_KINDS) {
      expect(k.radius).toBeGreaterThan(0)
      // A static thing a boss puts down (the DJ's speakers) doesn't walk, touch or drop.
      if (k.fixed) {
        expect([k.speed, k.damage, k.xp, k.boss]).toEqual([0, 0, 0, false])
        expect(k.health).toBeGreaterThan(0)
        continue
      }
      expect(k.speed).toBeGreaterThan(0)
      expect(k.health).toBeGreaterThan(0)
      expect(k.damage).toBeGreaterThan(0)
      // A final boss drops nothing: beating it ends the run.
      if (k.final) expect(k.xp).toBe(0)
      else expect(k.xp).toBeGreaterThan(0)
    }
  })

  it('fits a kind in a byte and leaves room above the cap', () => {
    expect(ENEMY_KINDS.length).toBeLessThanOrEqual(256)
    expect(ENEMY_POOL_SIZE).toBeGreaterThanOrEqual(ENEMY_CAP)
  })

  it('finds a kind by name', () => {
    expect(kindIndex('kid')).toBe(0)
    expect(kindIndex('megaphone')).toBe(2)
    expect(kindIndex('megaphone', KINDS)).toBe(1)
    expect(() => kindIndex('scooter', KINDS)).toThrow()
  })
})

describe('createEnemyPool', () => {
  it('starts empty, with the default size', () => {
    const pool = createEnemyPool()
    expect(pool.capacity).toBe(ENEMY_POOL_SIZE)
    expect(liveCount(pool)).toBe(0)
    expect(pool.alive.every((a) => a === 0)).toBe(true)
  })
})

describe('spawnEnemy', () => {
  it('fills a slot with the kind, the place and full health', () => {
    const pool = createEnemyPool(4)
    const i = spawnEnemy(pool, 1, 2.5, -3, KINDS)
    expect(i).toBe(0)
    expect(pool.alive[i]).toBe(1)
    expect(pool.kind[i]).toBe(1)
    expect(pool.x[i]).toBe(2.5)
    expect(pool.y[i]).toBe(-3)
    expect(pool.health[i]).toBe(40)
    expect(pool.flash[i]).toBe(0)
    expect(liveCount(pool)).toBe(1)
  })

  it('hands out slots in order', () => {
    const pool = createEnemyPool(3)
    expect([0, 1, 2].map(() => spawnEnemy(pool, 0, 0, 0, KINDS))).toEqual([0, 1, 2])
  })

  it('refuses a spawn when full, and the pool never grows', () => {
    const pool = createEnemyPool(5)
    const arrays = [pool.x, pool.y, pool.health, pool.kind, pool.alive, pool.flash, pool.free]
    for (let k = 0; k < 5; k++) expect(spawnEnemy(pool, 0, k, k, KINDS)).toBe(k)
    expect(spawnEnemy(pool, 0, 9, 9, KINDS)).toBe(-1)
    expect(spawnEnemy(pool, 1, 9, 9, KINDS)).toBe(-1)
    expect(liveCount(pool)).toBe(5)
    expect(pool.capacity).toBe(5)
    // The same arrays, the same lengths: nothing was reallocated.
    expect([pool.x, pool.y, pool.health, pool.kind, pool.alive, pool.flash, pool.free]).toEqual(arrays)
    for (const a of arrays) expect(a.length).toBe(5)
    expect(pool.x[4]).toBe(4) // the refused spawn changed nothing
  })

  it('throws for a kind the table lacks', () => {
    const pool = createEnemyPool(2)
    expect(() => spawnEnemy(pool, 7, 0, 0, KINDS)).toThrow()
    expect(liveCount(pool)).toBe(0)
  })
})

describe('killEnemy', () => {
  it('frees the slot, and the next spawn reuses it', () => {
    const pool = createEnemyPool(4)
    for (let k = 0; k < 3; k++) spawnEnemy(pool, 0, k, 0, KINDS)
    pool.flash[1] = 80
    pool.slow[1] = 900
    expect(killEnemy(pool, 1)).toBe(true)
    expect(pool.alive[1]).toBe(0)
    expect(liveCount(pool)).toBe(2)
    const again = spawnEnemy(pool, 1, 7, 8, KINDS)
    expect(again).toBe(1)
    expect(pool.health[1]).toBe(40)
    expect(pool.flash[1]).toBe(0)
    expect(pool.slow[1]).toBe(0)
    expect(pool.x[1]).toBe(7)
  })

  it('reuses a slot freed from a full pool', () => {
    const pool = createEnemyPool(3)
    for (let k = 0; k < 3; k++) spawnEnemy(pool, 0, 0, 0, KINDS)
    killEnemy(pool, 2)
    expect(spawnEnemy(pool, 0, 0, 0, KINDS)).toBe(2)
    expect(spawnEnemy(pool, 0, 0, 0, KINDS)).toBe(-1)
  })

  it('frees a slot once, however often it is killed', () => {
    const pool = createEnemyPool(3)
    spawnEnemy(pool, 0, 0, 0, KINDS)
    expect(killEnemy(pool, 0)).toBe(true)
    expect(killEnemy(pool, 0)).toBe(false)
    expect(killEnemy(pool, 2)).toBe(false) // never used
    expect(killEnemy(pool, -1)).toBe(false)
    expect(killEnemy(pool, 3)).toBe(false)
    expect(liveCount(pool)).toBe(0)
    // Two spawns get two different slots: the double kill didn't push slot 0 twice.
    const a = spawnEnemy(pool, 0, 0, 0, KINDS)
    const b = spawnEnemy(pool, 0, 0, 0, KINDS)
    expect(a).not.toBe(b)
  })

  it('keeps the count right through seeded churn, never above capacity', () => {
    const pool = createEnemyPool(50)
    const rng = createRng(11)
    const live = new Set<number>()
    for (let n = 0; n < 5000; n++) {
      if (rng.chance(0.55)) {
        const i = spawnEnemy(pool, rng.int(0, 1), rng.range(-10, 10), rng.range(-10, 10), KINDS)
        if (live.size === 50) expect(i).toBe(-1)
        else {
          expect(live.has(i)).toBe(false)
          live.add(i)
        }
      } else {
        const i = rng.int(0, 49)
        expect(killEnemy(pool, i)).toBe(live.delete(i))
      }
      expect(liveCount(pool)).toBe(live.size)
    }
    for (let i = 0; i < 50; i++) expect(pool.alive[i]).toBe(live.has(i) ? 1 : 0)
  })
})

describe('clearEnemies', () => {
  it('empties the pool and hands out slot 0 first again', () => {
    const pool = createEnemyPool(4)
    for (let k = 0; k < 4; k++) spawnEnemy(pool, 0, 0, 0, KINDS)
    killEnemy(pool, 2)
    clearEnemies(pool)
    expect(liveCount(pool)).toBe(0)
    expect(spawnEnemy(pool, 0, 0, 0, KINDS)).toBe(0)
  })
})

describe('shouts and splits at spawn', () => {
  it('a reused slot starts its kind\u2019s shout timer over and takes its kind\u2019s split', () => {
    const pool = createEnemyPool(2)
    const megaphone = kindIndex('megaphone')
    const bus = kindIndex('bus')
    const i = spawnEnemy(pool, megaphone, 0, 0)
    expect(pool.shoutIn[i]).toBe(ENEMY_KINDS[megaphone].shout!.every)
    expect(pool.splits[i]).toBe(0)
    pool.shoutIn[i] = 0
    pool.shoutLeft[i] = 300
    pool.shoutDir[i] = 1
    killEnemy(pool, i)
    expect(spawnEnemy(pool, bus, 0, 0)).toBe(i)
    expect(pool.shoutIn[i]).toBe(0)
    expect(pool.shoutLeft[i]).toBe(0)
    expect(Number.isNaN(pool.shoutDir[i])).toBe(true)
    expect(pool.splits[i]).toBe(ENEMY_KINDS[bus].split!.count)
  })

  it('clearing the pool empties the split queue', () => {
    const pool = createEnemyPool(2)
    damageEnemy(pool, spawnEnemy(pool, kindIndex('bus'), 0, 0), 1e9, createKillsEvent())
    expect(pool.fallCount).toBe(1)
    clearEnemies(pool)
    expect(pool.fallCount).toBe(0)
  })
})

describe('damageEnemy', () => {
  it('takes health and starts the white flash, without killing', () => {
    const pool = createEnemyPool(4)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 1, 2, 3, KINDS) // health 40
    expect(damageEnemy(pool, i, 15, kills)).toBe(false)
    expect(pool.health[i]).toBe(25)
    expect(pool.flash[i]).toBe(ENEMY_HIT_FLASH)
    expect(pool.alive[i]).toBe(1)
    expect(kills.count).toBe(0)
  })

  it('the hit that brings health to 0 kills: frees the slot and reports where it fell', () => {
    const pool = createEnemyPool(4)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 0, 2, 3, KINDS) // health 10
    expect(damageEnemy(pool, i, 10, kills)).toBe(true)
    expect(pool.alive[i]).toBe(0)
    expect(liveCount(pool)).toBe(0)
    expect(kills).toMatchObject({ type: 'kills', count: 1, shown: 1 })
    expect([kills.x[0], kills.y[0]]).toEqual([2, 3])
  })

  it('a second hit on a shouter already down this step changes nothing', () => {
    const pool = createEnemyPool(4)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 0, 0, 0, KINDS)
    expect(damageEnemy(pool, i, 50, kills)).toBe(true)
    expect(damageEnemy(pool, i, 50, kills)).toBe(false)
    expect(kills.count).toBe(1)
    expect(pool.freeCount).toBe(4) // freed once
  })

  it('ignores no damage, negative damage and slots out of range', () => {
    const pool = createEnemyPool(4)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 0, 0, 0, KINDS)
    expect(damageEnemy(pool, i, 0, kills)).toBe(false)
    expect(damageEnemy(pool, i, -5, kills)).toBe(false)
    expect(damageEnemy(pool, i, Number.NaN, kills)).toBe(false)
    expect(damageEnemy(pool, -1, 99, kills)).toBe(false)
    expect(damageEnemy(pool, 9, 99, kills)).toBe(false)
    expect(pool.health[i]).toBe(10)
    expect(pool.flash[i]).toBe(0)
  })

  it('counts every kill but keeps only the first few places', () => {
    const pool = createEnemyPool(100)
    const kills = createKillsEvent(3)
    for (let k = 0; k < 10; k++) spawnEnemy(pool, 0, k, 2 * k, KINDS)
    for (let k = 0; k < 10; k++) damageEnemy(pool, k, 100, kills)
    expect(kills.count).toBe(10)
    expect(kills.shown).toBe(3)
    expect([...kills.x]).toEqual([0, 1, 2])
    expect([...kills.y]).toEqual([0, 2, 4])
  })

  it('a report starts empty with KILL_PLACES_MAX places, and clears for the next step', () => {
    const kills = createKillsEvent()
    expect(kills).toMatchObject({ type: 'kills', count: 0, shown: 0 })
    expect(kills.x.length).toBe(KILL_PLACES_MAX)
    const pool = createEnemyPool(2)
    damageEnemy(pool, spawnEnemy(pool, 0, 0, 0, KINDS), 99, kills)
    const x = kills.x
    clearKills(kills)
    expect(kills).toMatchObject({ count: 0, shown: 0 })
    expect(kills.x).toBe(x) // same arrays
  })
})

describe('XP drops', () => {
  it('a shouter keeps its kind’s XP from its spawn', () => {
    const pool = createEnemyPool(4)
    expect(pool.xp[spawnEnemy(pool, 0, 0, 0, KINDS)]).toBe(1)
    expect(pool.xp[spawnEnemy(pool, 1, 0, 0, KINDS)]).toBe(3)
  })

  it('the kill drops a resting token worth its XP where it fell', () => {
    const tokens = createXpTokens(8)
    const pool = createEnemyPool(4, tokens)
    expect(pool.drops).toBe(tokens)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 1, 2, -3, KINDS) // health 40, XP 3
    damageEnemy(pool, i, 39, kills)
    expect(liveTokens(tokens)).toBe(0) // a hit that doesn't kill drops nothing
    damageEnemy(pool, i, 1, kills)
    expect(liveTokens(tokens)).toBe(1)
    expect([tokens.x[0], tokens.y[0], tokens.value[0], tokens.speed[0]]).toEqual([2, -3, 3, 0])
  })

  it('every kill drops, even past the kill places the report keeps', () => {
    const tokens = createXpTokens(64)
    const pool = createEnemyPool(40, tokens)
    const kills = createKillsEvent(3)
    for (let k = 0; k < 30; k++) spawnEnemy(pool, 0, k, 0, KINDS)
    for (let k = 0; k < 30; k++) damageEnemy(pool, k, 100, kills)
    expect(kills.shown).toBe(3)
    expect(liveTokens(tokens)).toBe(30)
  })

  it('a shouter hit again after it went down drops nothing more', () => {
    const tokens = createXpTokens(8)
    const pool = createEnemyPool(4, tokens)
    const kills = createKillsEvent()
    const i = spawnEnemy(pool, 0, 0, 0, KINDS)
    damageEnemy(pool, i, 50, kills)
    damageEnemy(pool, i, 50, kills)
    expect(liveTokens(tokens)).toBe(1)
  })

  it('a pool without drops drops nothing (and doesn’t mind)', () => {
    const pool = createEnemyPool(4)
    expect(pool.drops).toBeNull()
    expect(damageEnemy(pool, spawnEnemy(pool, 0, 0, 0, KINDS), 99, createKillsEvent())).toBe(true)
  })
})

describe('fadeFlashes', () => {
  it('counts each live flash down to 0', () => {
    const pool = createEnemyPool(4)
    const kills = createKillsEvent()
    const a = spawnEnemy(pool, 1, 0, 0, KINDS)
    const b = spawnEnemy(pool, 1, 0, 0, KINDS)
    damageEnemy(pool, a, 1, kills)
    fadeFlashes(pool, 30)
    expect(pool.flash[a]).toBe(ENEMY_HIT_FLASH - 30)
    expect(pool.flash[b]).toBe(0)
    fadeFlashes(pool, 10_000)
    expect(pool.flash[a]).toBe(0)
  })

  it('a new shouter in a reused slot starts without a flash', () => {
    const pool = createEnemyPool(1)
    const kills = createKillsEvent()
    damageEnemy(pool, spawnEnemy(pool, 0, 0, 0, KINDS), 99, kills)
    const i = spawnEnemy(pool, 0, 0, 0, KINDS)
    expect(pool.flash[i]).toBe(0)
  })
})
