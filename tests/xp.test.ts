import { describe, expect, it } from 'vitest'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { waveAt } from '../src/game/waves.ts'
import { HAGY_MAX_SPEED, HAGY_RADIUS, XP_TOKEN_POOL_SIZE } from '../src/game/tuning.ts'
import {
  XP_TUNING,
  clearXpTokens,
  createXpTokens,
  dropXp,
  gainXp,
  levelUp,
  liveTokens,
  oldestToken,
  stepXpTokens,
  vacuumXp,
  xpToNext,
  type LevelProgress,
  type XpTuning,
} from '../src/game/xp.ts'

const R = HAGY_RADIUS

describe('the token pool', () => {
  it('starts empty, at its fixed size', () => {
    const t = createXpTokens()
    expect(t.capacity).toBe(XP_TOKEN_POOL_SIZE)
    expect(liveTokens(t)).toBe(0)
    expect(oldestToken(t)).toBe(-1)
  })

  it('a drop rests where it fell, worth its XP', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, 3, -2, 4)
    expect(i).toBe(0)
    expect(t.alive[i]).toBe(1)
    expect([t.x[i], t.y[i], t.value[i], t.speed[i]]).toEqual([3, -2, 4, 0])
    expect(liveTokens(t)).toBe(1)
  })

  it('drops nothing for no XP', () => {
    const t = createXpTokens(4)
    expect(dropXp(t, 0, 0, 0)).toBe(-1)
    expect(dropXp(t, 0, 0, -3)).toBe(-1)
    expect(dropXp(t, 0, 0, Number.NaN)).toBe(-1)
    expect(liveTokens(t)).toBe(0)
  })

  it('never grows, and a picked-up slot is the next one reused', () => {
    const t = createXpTokens(3)
    for (let k = 0; k < 3; k++) dropXp(t, 10 * (k + 1), 0, 1)
    expect(t.x.length).toBe(3)
    // Hagy walks onto the middle one only.
    expect(stepXpTokens(t, 20, 0, R, 16)).toBe(1)
    expect(t.alive[1]).toBe(0)
    expect(dropXp(t, 50, 50, 1)).toBe(1)
    expect(liveTokens(t)).toBe(3)
  })

  it('clearing empties it, keeping the arrays', () => {
    const t = createXpTokens(3)
    const x = t.x
    dropXp(t, 1, 1, 1)
    clearXpTokens(t)
    expect(liveTokens(t)).toBe(0)
    expect(t.x).toBe(x)
    expect(dropXp(t, 0, 0, 1)).toBe(0)
  })
})

describe('the fold when full', () => {
  it('new XP folds into the oldest token, which keeps its place', () => {
    const t = createXpTokens(3)
    dropXp(t, 10, 0, 1)
    dropXp(t, 20, 0, 1)
    dropXp(t, 30, 0, 4)
    expect(dropXp(t, 99, 99, 4)).toBe(0)
    expect(liveTokens(t)).toBe(3)
    expect([t.x[0], t.y[0], t.value[0]]).toEqual([10, 0, 5])
  })

  it('keeps folding into the same oldest token, so no XP is ever lost', () => {
    const t = createXpTokens(3)
    for (let k = 0; k < 3; k++) dropXp(t, 10 * (k + 1), 0, 1)
    for (let k = 0; k < 20; k++) dropXp(t, 0, 50, 1)
    expect(t.value[0]).toBe(21)
    let total = 0
    for (let i = 0; i < t.capacity; i++) if (t.alive[i] === 1) total += t.value[i]
    expect(total).toBe(23)
  })

  it('the oldest is by drop order, not by slot', () => {
    const t = createXpTokens(3)
    dropXp(t, 10, 0, 1) // slot 0, oldest
    dropXp(t, 20, 0, 1) // slot 1
    dropXp(t, 30, 0, 1) // slot 2
    stepXpTokens(t, 10, 0, R, 16) // slot 0 picked up
    expect(dropXp(t, 40, 0, 1)).toBe(0) // slot 0 again, now the newest
    expect(oldestToken(t)).toBe(1)
    expect(dropXp(t, 0, 0, 2)).toBe(1)
    expect(t.value[1]).toBe(3)
  })
})

describe('pickup', () => {
  it('a token outside the pickup radius lies still', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, XP_TUNING.pickupRadius + 0.01, 0, 1)
    for (let k = 0; k < 50; k++) expect(stepXpTokens(t, 0, 0, R, 20)).toBe(0)
    expect([t.x[i], t.y[i], t.speed[i]]).toEqual([XP_TUNING.pickupRadius + 0.01, 0, 0])
  })

  it('one within the radius flies at Hagy and is his when it reaches his body', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, 0, XP_TUNING.pickupRadius - 0.01, 4)
    expect(stepXpTokens(t, 0, 0, R, 16)).toBe(0)
    expect(t.speed[i]).toBeGreaterThan(0)
    expect(t.y[i]).toBeLessThan(XP_TUNING.pickupRadius - 0.01)
    expect(t.x[i]).toBe(0) // straight at him
    let got = 0
    let frames = 0
    while (t.alive[i] === 1 && frames < 100) {
      got += stepXpTokens(t, 0, 0, R, 16)
      frames++
    }
    expect(got).toBe(4)
    expect(frames).toBeLessThan(20)
    expect(liveTokens(t)).toBe(0)
  })

  it('a token already touching his body is picked up at once', () => {
    const t = createXpTokens(4)
    dropXp(t, 0.2, 0.1, 1)
    expect(stepXpTokens(t, 0, 0, R, 16)).toBe(1)
  })

  it('a flying token speeds up to its top speed and catches him running away', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, -1.5, 0, 1)
    let hx = 0
    let got = 0
    for (let k = 0; k < 200 && got === 0; k++) {
      hx += HAGY_MAX_SPEED * 0.02 // full speed, straight away from it
      got = stepXpTokens(t, hx, 0, R, 20)
      if (got === 0) expect(t.speed[i]).toBeLessThanOrEqual(XP_TUNING.flyMaxSpeed)
    }
    expect(got).toBe(1)
    expect(XP_TUNING.flyMaxSpeed).toBeGreaterThan(HAGY_MAX_SPEED * 2)
  })

  it('once flying, it keeps flying even if he gets far', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, 1, 0, 1)
    stepXpTokens(t, 0, 0, R, 1) // starts flying
    expect(t.speed[i]).toBeGreaterThan(0)
    stepXpTokens(t, 30, 0, R, 16) // he's suddenly far
    expect(t.x[i]).toBeGreaterThan(1)
  })

  it('picks up several tokens in one step, adding their XP', () => {
    const t = createXpTokens(8)
    dropXp(t, 0.1, 0, 1)
    dropXp(t, -0.1, 0.1, 4)
    dropXp(t, 0, -0.2, 1)
    dropXp(t, 5, 5, 1)
    expect(stepXpTokens(t, 0, 0, R, 16)).toBe(6)
    expect(liveTokens(t)).toBe(1)
  })

  it('a 0 ms step moves nothing but still takes what touches him', () => {
    const t = createXpTokens(4)
    const far = dropXp(t, 1.2, 0, 1)
    dropXp(t, 0.1, 0, 1)
    expect(stepXpTokens(t, 0, 0, R, 0)).toBe(1)
    expect(t.x[far]).toBe(1.2)
  })

  it('reads a changed tuning copy', () => {
    const t = createXpTokens(4)
    dropXp(t, 4, 0, 1)
    const magnet: XpTuning = { ...XP_TUNING, pickupRadius: 5 }
    expect(stepXpTokens(t, 0, 0, R, 16)).toBe(0)
    expect(t.speed[0]).toBe(0)
    stepXpTokens(t, 0, 0, R, 16, magnet)
    expect(t.speed[0]).toBeGreaterThan(0)
  })
})

describe('the level curve', () => {
  it('starts at the first level’s cost and rises every level', () => {
    expect(xpToNext(1)).toBe(XP_TUNING.first)
    for (let l = 1; l < 40; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l))
  })

  it('treats a level below 1 or a fraction as whole levels from 1', () => {
    expect(xpToNext(0)).toBe(xpToNext(1))
    expect(xpToNext(-3)).toBe(xpToNext(1))
    expect(xpToNext(2.7)).toBe(xpToNext(2))
  })

  it('rises faster after the early levels', () => {
    const e = XP_TUNING.earlyLevels
    const earlyRise = xpToNext(e) - xpToNext(e - 1)
    const lateRise = xpToNext(e + 2) - xpToNext(e + 1)
    expect(lateRise).toBeGreaterThan(earlyRise)
  })

  it('never makes a level free, even with a broken copy', () => {
    expect(xpToNext(1, { ...XP_TUNING, first: 0, earlyStep: 0 })).toBe(1)
    expect(xpToNext(3, { ...XP_TUNING, first: -50 })).toBeGreaterThanOrEqual(1)
  })

  // XP a second in each row of the street's table if Hagy silences what arrives.
  const kinds = CROWD_TUNING.kinds
  const table = CROWD_TUNING.waves
  const xpPerSecond = table.map((row) => {
    let sum = 0
    for (let k = 0; k < kinds.length; k++) sum += (row.rates[k] ?? 0) * kinds[k].xp
    return sum
  })
  /** Seconds from run time `from` (s) until `xp` more has arrived, row by row. */
  function secondsToGather(xp: number, from: number): number {
    let t = from
    let left = xp
    for (;;) {
      const row = waveAt(table, t * 1000)
      const rate = xpPerSecond[row]
      const end = row + 1 < table.length ? table[row + 1].from / 1000 : Infinity
      if (rate > 0 && t + left / rate <= end) return t + left / rate - from
      left -= rate * (end - t)
      t = end
    }
  }

  it('lands the first levels 20–25 s apart against the first minutes’ spawns', () => {
    expect(xpPerSecond[0]).toBeGreaterThan(0)
    let at = 0
    for (let level = 1; level < XP_TUNING.earlyLevels + 1; level++) {
      const seconds = secondsToGather(xpToNext(level), at)
      expect(seconds).toBeGreaterThanOrEqual(20)
      expect(seconds).toBeLessThanOrEqual(25)
      at += seconds
    }
    // Those early levels fill the first two minutes.
    expect(at).toBeGreaterThan(90)
    expect(at).toBeLessThanOrEqual(125)
  })

  it('the curve itself is slower after that (at the first minute’s pace)', () => {
    for (let level = XP_TUNING.earlyLevels + 1; level < 20; level++) {
      expect(xpToNext(level) / xpPerSecond[0]).toBeGreaterThan(25)
    }
  })

  it('the table brings more XP a second every row', () => {
    for (let w = 1; w < table.length; w++) expect(xpPerSecond[w]).toBeGreaterThan(xpPerSecond[w - 1])
  })
})

describe('the XP vacuum', () => {
  it('sets every resting token flying, however far, and all of it reaches him', () => {
    const t = createXpTokens(8)
    dropXp(t, 40, 0, 2)
    dropXp(t, -15, 30, 3)
    dropXp(t, 0, 0.9, 1)
    vacuumXp(t)
    for (let i = 0; i < 3; i++) expect(t.speed[i]).toBe(XP_TUNING.flySpeed)
    let got = 0
    for (let k = 0; k < 400 && liveTokens(t) > 0; k++) got += stepXpTokens(t, 0, 0, R, 20)
    expect(liveTokens(t)).toBe(0)
    expect(got).toBe(6)
  })

  it('leaves a token already flying at its speed', () => {
    const t = createXpTokens(4)
    const i = dropXp(t, 5, 0, 1)
    t.speed[i] = 12
    vacuumXp(t)
    expect(t.speed[i]).toBe(12)
  })
})

describe('levelUp', () => {
  it('goes up one level when the XP covers it, carrying the rest', () => {
    const p: LevelProgress = { level: 1, xp: xpToNext(1) + xpToNext(2) + 2 }
    expect(levelUp(p)).toBe(true)
    expect(p).toEqual({ level: 2, xp: xpToNext(2) + 2 })
    expect(levelUp(p)).toBe(true)
    expect(p).toEqual({ level: 3, xp: 2 })
    expect(levelUp(p)).toBe(false)
    expect(p).toEqual({ level: 3, xp: 2 })
  })
})

describe('gainXp', () => {
  it('gathers XP below the next level', () => {
    const p: LevelProgress = { level: 1, xp: 0 }
    expect(gainXp(p, 10)).toBe(false)
    expect(p).toEqual({ level: 1, xp: 10 })
  })

  it('goes up a level exactly at the mark, carrying the rest', () => {
    const p: LevelProgress = { level: 1, xp: 0 }
    expect(gainXp(p, xpToNext(1))).toBe(true)
    expect(p).toEqual({ level: 2, xp: 0 })
    expect(gainXp(p, xpToNext(2) + 3)).toBe(true)
    expect(p).toEqual({ level: 3, xp: 3 })
  })

  it('stops at each level: XP covering more waits for the next levelUp', () => {
    const p: LevelProgress = { level: 1, xp: 0 }
    const three = xpToNext(1) + xpToNext(2) + xpToNext(3)
    expect(gainXp(p, three + 1)).toBe(true)
    expect(p).toEqual({ level: 2, xp: three + 1 - xpToNext(1) })
    expect(levelUp(p)).toBe(true)
    expect(levelUp(p)).toBe(true)
    expect(levelUp(p)).toBe(false)
    expect(p).toEqual({ level: 4, xp: 1 })
  })

  it('ignores no XP', () => {
    const p: LevelProgress = { level: 2, xp: 5 }
    expect(gainXp(p, 0)).toBe(false)
    expect(gainXp(p, -10)).toBe(false)
    expect(gainXp(p, Number.NaN)).toBe(false)
    expect(p).toEqual({ level: 2, xp: 5 })
  })
})
