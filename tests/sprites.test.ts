import { describe, expect, it } from 'vitest'
import { CHEST_SHINE_PERIOD, MAX_SPRITE_PPM } from '../src/game/tuning.ts'
import {
  CHEST_BOX,
  CHEST_SHINE_STEPS,
  FLASH_FRAME,
  FROST_FRAME,
  FRAMES_PER_FACING,
  LOOT_BOX,
  OBJECT_BOXES,
  SPRITE_BOXES,
  TOKEN_BOB,
  TOKEN_BOXES,
  chestShine,
  faceRight,
  frameColumn,
  spriteMetrics,
  spritePpm,
  tokenBob,
  tokenTier,
  walkStep,
} from '../src/render/sprites.ts'
import { XP_TOKEN_BIG, XP_TOKEN_BOB_PERIOD, XP_TOKEN_MID } from '../src/game/tuning.ts'
import { fitCamera } from '../src/render/camera.ts'
import { ENEMY_KINDS, OBJECT_KINDS, OBJECT_MAX_HEIGHT, OBJECT_MAX_WIDTH } from '../src/game/tuning.ts'
import type { ObjectKindId, ShouterKindId } from '../src/game/types.ts'

describe('spriteMetrics', () => {
  it('rounds up, keeps the width even and the anchor in its middle', () => {
    const m = spriteMetrics({ halfWidth: 0.44, top: 1.26, bottom: 0.14 }, 65)
    expect(m.width % 2).toBe(0)
    expect(m.anchorX).toBe(m.width / 2)
    expect(m.width).toBeGreaterThanOrEqual(0.88 * 65)
    expect(m.anchorY).toBeGreaterThanOrEqual(1.26 * 65)
    expect(m.height - m.anchorY).toBeGreaterThanOrEqual(0.14 * 65)
  })

  it('gives whole pixels', () => {
    for (const ppm of [10, 32.5, 65, 77.3, 160]) {
      const m = spriteMetrics({ halfWidth: 0.6, top: 1.3, bottom: 0.2 }, ppm)
      for (const v of [m.width, m.height, m.anchorX, m.anchorY]) expect(Number.isInteger(v)).toBe(true)
    }
  })

  it('is never empty', () => {
    const m = spriteMetrics({ halfWidth: 0, top: 0, bottom: 0 }, 0)
    expect(m.width).toBeGreaterThanOrEqual(2)
    expect(m.height).toBeGreaterThanOrEqual(1)
  })

  it('grows with the scale', () => {
    const box = SPRITE_BOXES.kid
    const small = spriteMetrics(box, 30)
    const big = spriteMetrics(box, 60)
    expect(big.width).toBeGreaterThan(small.width)
    expect(big.height).toBeGreaterThan(small.height)
  })
})

describe('SPRITE_BOXES', () => {
  it('has a box for every kind, wider than its body and above its head', () => {
    for (const kind of ENEMY_KINDS) {
      // A boss has no sheet: it's drawn as a big bobblehead (scene.ts).
      if (kind.boss) continue
      const box = SPRITE_BOXES[kind.id as ShouterKindId]
      expect(box).toBeDefined()
      expect(box.halfWidth).toBeGreaterThanOrEqual(kind.radius)
      expect(box.top).toBeGreaterThan(2 * kind.radius)
    }
  })

  it('tells the kinds apart by size: kids smallest, megaphone people biggest', () => {
    expect(SPRITE_BOXES.kid.top).toBeLessThan(SPRITE_BOXES.scooter.top)
    expect(SPRITE_BOXES.scooter.top).toBeLessThan(SPRITE_BOXES.megaphone.top)
  })
})

describe('spritePpm', () => {
  it('is the camera scale times the pixel ratio', () => {
    expect(spritePpm(32.5, 2)).toBe(65)
    expect(spritePpm(32.5, 1)).toBe(32.5)
  })

  it('is capped', () => {
    expect(spritePpm(120, 2)).toBe(MAX_SPRITE_PPM)
  })

  it('treats a missing pixel ratio as 1 and never goes below 1', () => {
    expect(spritePpm(30, 0)).toBe(30)
    expect(spritePpm(0.001, 1)).toBe(1)
  })
})

describe('frameColumn', () => {
  it('puts the right-facing frames first, then the mirrored ones', () => {
    expect(frameColumn(0, true)).toBe(0)
    expect(frameColumn(1, true)).toBe(1)
    expect(frameColumn(FLASH_FRAME, true)).toBe(2)
    expect(frameColumn(0, false)).toBe(FRAMES_PER_FACING)
    expect(frameColumn(FLASH_FRAME, false)).toBe(FRAMES_PER_FACING + 2)
  })

  it('gives every frame its own column', () => {
    const cols = new Set<number>()
    for (const right of [true, false]) for (const f of [0, 1, FLASH_FRAME, FROST_FRAME] as const) cols.add(frameColumn(f, right))
    expect(cols.size).toBe(2 * FRAMES_PER_FACING)
  })
})

describe('walkStep', () => {
  it('alternates every period', () => {
    const a = walkStep(0, 0, 100)
    expect(walkStep(50, 0, 100)).toBe(a)
    expect(walkStep(100, 0, 100)).toBe(1 - a)
    expect(walkStep(200, 0, 100)).toBe(a)
  })

  it('keeps neighbours out of step', () => {
    const steps = new Set<number>()
    for (let slot = 0; slot < 8; slot++) steps.add(walkStep(0, slot, 100))
    expect(steps.size).toBe(2)
  })

  it('stands still while the clock does (pause, run over)', () => {
    expect(walkStep(12_345, 7, 170)).toBe(walkStep(12_345, 7, 170))
  })

  it('is 0 or 1 even for odd input', () => {
    for (const [t, slot, p] of [[-5, 0, 100], [100, 3, 0], [1e9, 319, 240]] as const) {
      expect([0, 1]).toContain(walkStep(t, slot, p))
    }
  })
})

describe('faceRight', () => {
  it('faces Hagy once he is past the dead band', () => {
    expect(faceRight(false, 0.5, 0.15)).toBe(true)
    expect(faceRight(true, -0.5, 0.15)).toBe(false)
  })

  it('keeps its facing inside the dead band', () => {
    expect(faceRight(true, -0.1, 0.15)).toBe(true)
    expect(faceRight(false, 0.1, 0.15)).toBe(false)
    expect(faceRight(true, 0, 0.15)).toBe(true)
  })
})

describe('tokenTier', () => {
  it('a token grows with what it is worth', () => {
    expect(tokenTier(1)).toBe(0)
    expect(tokenTier(XP_TOKEN_MID - 0.01)).toBe(0)
    expect(tokenTier(XP_TOKEN_MID)).toBe(1)
    expect(tokenTier(XP_TOKEN_BIG - 0.01)).toBe(1)
    expect(tokenTier(XP_TOKEN_BIG)).toBe(2)
    expect(tokenTier(500)).toBe(2)
  })

  it('a megaphone person’s drop is bigger than a kid’s', () => {
    const kid = ENEMY_KINDS.find((k) => k.id === 'kid')!
    const megaphone = ENEMY_KINDS.find((k) => k.id === 'megaphone')!
    expect(tokenTier(kid.xp)).toBe(0)
    expect(tokenTier(megaphone.xp)).toBeGreaterThan(0)
  })
})

describe('tokenBob', () => {
  it('rises and falls between 0 and TOKEN_BOB over one period', () => {
    expect(tokenBob(0, 0, false, false)).toBeCloseTo(0, 10)
    expect(tokenBob(XP_TOKEN_BOB_PERIOD / 2, 0, false, false)).toBeCloseTo(TOKEN_BOB, 10)
    expect(tokenBob(XP_TOKEN_BOB_PERIOD, 0, false, false)).toBeCloseTo(0, 10)
    for (let t = 0; t < 3000; t += 37) {
      const b = tokenBob(t, 3, false, false)
      expect(b).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThanOrEqual(TOKEN_BOB + 1e-12)
    }
  })

  it('neighbours bob out of step', () => {
    expect(tokenBob(400, 0, false, false)).not.toBeCloseTo(tokenBob(400, 1, false, false), 3)
  })

  it('a flying token, reduced motion and a broken period don’t bob', () => {
    expect(tokenBob(700, 0, true, false)).toBe(0)
    expect(tokenBob(700, 0, false, true)).toBe(0)
    expect(tokenBob(700, 0, false, false, 0)).toBe(0)
  })
})

describe('the chest', () => {
  it('is bigger than any food or the magnet, every way', () => {
    expect(CHEST_BOX.halfWidth).toBeGreaterThan(LOOT_BOX.halfWidth)
    expect(CHEST_BOX.top).toBeGreaterThan(LOOT_BOX.top)
    expect(CHEST_BOX.bottom).toBeGreaterThan(LOOT_BOX.bottom)
  })

  it('its shine sweeps across in order, then rests until the next period', () => {
    const shown: number[] = []
    for (let t = 0; t < CHEST_SHINE_PERIOD; t += 10) {
      const k = chestShine(t, 0, false)
      expect(k).toBeGreaterThanOrEqual(-1)
      expect(k).toBeLessThan(CHEST_SHINE_STEPS)
      if (k >= 0 && shown[shown.length - 1] !== k) shown.push(k)
    }
    // Every frame once, left to right, in one sweep a period.
    expect(shown).toEqual(Array.from({ length: CHEST_SHINE_STEPS }, (_, k) => k))
    expect(chestShine(0, 0, false)).toBe(0)
    expect(chestShine(CHEST_SHINE_PERIOD * 0.9, 0, false)).toBe(-1)
    expect(chestShine(CHEST_SHINE_PERIOD, 0, false)).toBe(0)
  })

  it('neighbours shine out of step', () => {
    expect(chestShine(0, 0, false)).not.toBe(chestShine(0, 1, false))
  })

  it('no shine under reduced motion or with a broken period', () => {
    for (let t = 0; t < CHEST_SHINE_PERIOD; t += 50) expect(chestShine(t, 0, true)).toBe(-1)
    expect(chestShine(0, 0, false, 0)).toBe(-1)
  })
})

describe('token sizes', () => {
  it('each tier is bigger than the one before', () => {
    expect(TOKEN_BOXES).toHaveLength(3)
    for (let k = 1; k < TOKEN_BOXES.length; k++) {
      expect(TOKEN_BOXES[k].halfWidth).toBeGreaterThan(TOKEN_BOXES[k - 1].halfWidth)
      expect(TOKEN_BOXES[k].top).toBeGreaterThan(TOKEN_BOXES[k - 1].top)
    }
  })

  it('the smallest still reads on a small phone (at least ~26 CSS px wide)', () => {
    const camera = fitCamera({ width: 320, height: 568 }, { top: 20, right: 0, bottom: 0, left: 0 })
    expect(2 * TOKEN_BOXES[0].halfWidth * camera.scale).toBeGreaterThanOrEqual(26)
  })
})

describe('OBJECT_BOXES', () => {
  it('has a box for every kind, at least as wide as its footprint', () => {
    for (const kind of OBJECT_KINDS) {
      const box = OBJECT_BOXES[kind.id]
      expect(box).toBeDefined()
      expect(box.halfWidth).toBeGreaterThanOrEqual(kind.radius)
      expect(box.top).toBeGreaterThan(0)
      expect(box.bottom).toBeGreaterThan(0)
    }
  })

  it('keeps every kind within the size limit', () => {
    for (const id of Object.keys(OBJECT_BOXES) as ObjectKindId[]) {
      const box = OBJECT_BOXES[id]
      expect(2 * box.halfWidth).toBeLessThanOrEqual(OBJECT_MAX_WIDTH)
      expect(box.top).toBeLessThanOrEqual(OBJECT_MAX_HEIGHT)
    }
  })

  it('makes the kiosk the biggest', () => {
    expect(OBJECT_BOXES.kiosk.top).toBeGreaterThan(OBJECT_BOXES.chairs.top)
    expect(OBJECT_BOXES.kiosk.top).toBeGreaterThan(OBJECT_BOXES.bin.top)
    expect(OBJECT_BOXES.kiosk.halfWidth).toBeGreaterThan(OBJECT_BOXES.chairs.halfWidth)
  })
})
