import { describe, expect, it } from 'vitest'
import {
  BOSS_STEP_PERIOD,
  CARD_SPIN_PERIOD,
  HAGI_BLINK,
  HAGI_BLINK_PERIOD,
  HAGI_BOB_PERIOD,
  HAGI_DURATION,
  HAGI_FADE_IN,
  HAGI_FADE_OUT,
  HAGI_RIPPLE,
  HURT_BLINK_PERIOD,
  RAGE_BURST,
  RAGE_FADE_IN,
  RAGE_FADE_OUT,
  RAGE_PULSE_PERIOD,
  SHOUT_BLAST,
  STEAM_PULSE,
} from '../src/game/tuning.ts'
import type { OwnedWeapon } from '../src/game/weapons.ts'
import { fitCamera, follow, NO_INSETS, viewRect, type WorldRect } from '../src/render/camera.ts'
import { CROWD_TUNING, rimX, rimY } from '../src/game/spawner.ts'
import { OBJECT_BOXES } from '../src/render/sprites.ts'
import {
  BUBBLE_BOB,
  beamAlpha,
  bossStomp,
  shoutBlast,
  shoutWindup,
  bubbleAlpha,
  bubbleBob,
  cardAngle,
  hagiRipple,
  hagiTint,
  hagyFaint,
  heldWeapon,
  pushMarks,
  rageBurst,
  rageGlow,
  shouterVisible,
  spriteReach,
  steamSwell,
  waveAlpha,
} from '../src/render/scene.ts'

describe('spriteReach', () => {
  it('takes the largest extent on each side', () => {
    expect(
      spriteReach([
        { halfWidth: 0.4, top: 1.2, bottom: 0.3 },
        { halfWidth: 0.9, top: 1.0, bottom: 0.1 },
      ]),
    ).toEqual({ halfWidth: 0.9, top: 1.2, bottom: 0.3 })
  })

  it('is empty for no boxes', () => {
    expect(spriteReach([])).toEqual({ halfWidth: 0, top: 0, bottom: 0 })
  })
})

describe('shouterVisible', () => {
  const view: WorldRect = { minX: -6, minY: -13, maxX: 6, maxY: 13 }
  const reach = { halfWidth: 0.5, top: 1.5, bottom: 0.2 }

  it('shows one inside the view', () => {
    expect(shouterVisible(0, 0, view, reach)).toBe(true)
  })

  it('shows one whose sprite pokes in past an edge', () => {
    expect(shouterVisible(-6.3, 0, view, reach)).toBe(true)
    expect(shouterVisible(6.3, 0, view, reach)).toBe(true)
    // Its head reaches up into the view from below...
    expect(shouterVisible(0, 14.2, view, reach)).toBe(true)
    // ...and its feet and shadow reach down into it from above.
    expect(shouterVisible(0, -13.1, view, reach)).toBe(true)
  })

  it('skips one entirely outside', () => {
    expect(shouterVisible(-6.6, 0, view, reach)).toBe(false)
    expect(shouterVisible(6.6, 0, view, reach)).toBe(false)
    expect(shouterVisible(0, 14.6, view, reach)).toBe(false)
    expect(shouterVisible(0, -13.3, view, reach)).toBe(false)
  })
})

describe('hagyFaint', () => {
  const half = HURT_BLINK_PERIOD / 2

  it('is solid while unprotected', () => {
    expect(hagyFaint(0, false)).toBe(false)
  })

  it('blinks every half period while protected', () => {
    expect(hagyFaint(half * 0.5, false)).toBe(false)
    expect(hagyFaint(half * 1.5, false)).toBe(true)
    expect(hagyFaint(half * 2.5, false)).toBe(false)
    expect(hagyFaint(half * 3.5, false)).toBe(true)
  })

  it('never blinks once the run is over', () => {
    expect(hagyFaint(half * 1.5, true)).toBe(false)
  })

  it('takes its own period', () => {
    expect(hagyFaint(150, false, 200)).toBe(true)
    expect(hagyFaint(50, false, 200)).toBe(false)
  })
})

describe('cardAngle', () => {
  it('turns once every spin period', () => {
    expect(cardAngle(0, 12, 0, false)).toBe(0)
    expect(cardAngle(CARD_SPIN_PERIOD / 4, 12, 0, false)).toBeCloseTo(Math.PI / 2, 12)
    expect(cardAngle(CARD_SPIN_PERIOD / 2, 0, 5, false)).toBeCloseTo(Math.PI, 12)
    expect(cardAngle(CARD_SPIN_PERIOD * 3 + 10, 1, 1, false)).toBeCloseTo(cardAngle(10, 1, 1, false), 12)
  })

  it('calm: no spin, the long side along the flight', () => {
    expect(cardAngle(0, 1, 0, true)).toBeCloseTo(Math.PI / 2, 12)
    expect(cardAngle(500, 1, 0, true)).toBeCloseTo(Math.PI / 2, 12)
    expect(cardAngle(123, 0, 1, true)).toBeCloseTo(Math.PI, 12)
  })

  it('a period of 0 doesn’t spin', () => {
    expect(cardAngle(100, 1, 0, false, 0)).toBeCloseTo(Math.PI / 2, 12)
  })
})

describe('heldWeapon', () => {
  it('finds the weapon he holds by id, or null', () => {
    const weapons: OwnedWeapon[] = [
      { id: 'card', level: 2, evolved: false, cooldown: 0 },
      { id: 'steam', level: 1, evolved: false, cooldown: 100 },
    ]
    expect(heldWeapon(weapons, 'steam')).toBe(weapons[1])
    expect(heldWeapon(weapons, 'whistle')).toBeNull()
    expect(heldWeapon([], 'card')).toBeNull()
  })
})

describe('waveAlpha', () => {
  it('fades as the ring grows', () => {
    expect(waveAlpha(0, 4, false)).toBeCloseTo(0.95, 12)
    expect(waveAlpha(2, 4, false)).toBeCloseTo(0.65, 12)
    expect(waveAlpha(4, 4, false)).toBeCloseTo(0.35, 12)
  })

  it('calm starts gentler and ends the same', () => {
    expect(waveAlpha(0, 4, true)).toBeLessThan(waveAlpha(0, 4, false))
    expect(waveAlpha(4, 4, true)).toBeCloseTo(0.35, 12)
  })

  it('stays within 0..1 for odd input', () => {
    for (const [r, max] of [[-1, 4], [9, 4], [1, 0]]) {
      const a = waveAlpha(r, max, false)
      expect(a).toBeGreaterThanOrEqual(0)
      expect(a).toBeLessThanOrEqual(1)
    }
  })
})

describe('beamAlpha', () => {
  it('full for most of the sweep, fading over its end', () => {
    expect(beamAlpha(0, 500, false)).toBeCloseTo(0.95, 12)
    expect(beamAlpha(350, 500, false)).toBeCloseTo(0.95, 12)
    expect(beamAlpha(450, 500, false)).toBeLessThan(0.95)
    expect(beamAlpha(450, 500, false)).toBeGreaterThan(beamAlpha(500, 500, false))
    expect(beamAlpha(500, 500, false)).toBeCloseTo(0.95 * 0.35, 12)
  })

  it('calm is softer; no sweep time draws nothing; always within 0..1', () => {
    expect(beamAlpha(100, 500, true)).toBeLessThan(beamAlpha(100, 500, false))
    expect(beamAlpha(100, 0, false)).toBe(0)
    for (const age of [-50, 0, 250, 500, 900]) {
      const a = beamAlpha(age, 500, false)
      expect(a).toBeGreaterThanOrEqual(0)
      expect(a).toBeLessThanOrEqual(1)
    }
  })
})

describe('steamSwell', () => {
  it('is full at a tick and gone a pulse later', () => {
    // Right after a tick the cooldown is the whole time between ticks.
    expect(steamSwell(500, 500, false)).toBe(1)
    expect(steamSwell(500 - STEAM_PULSE / 2, 500, false)).toBeCloseTo(0.5, 12)
    expect(steamSwell(500 - STEAM_PULSE, 500, false)).toBe(0)
    expect(steamSwell(100, 500, false)).toBe(0)
  })

  it('a waiting aura (cooldown 0, nobody in it) doesn’t swell', () => {
    expect(steamSwell(0, 500, false)).toBe(0)
  })

  it('never with reduced motion', () => {
    expect(steamSwell(500, 500, true)).toBe(0)
  })
})

describe('pushMarks', () => {
  it('about one stroke every 1.2 m of the rim, between 8 and 40', () => {
    expect(pushMarks(3, false)).toBe(Math.round((2 * Math.PI * 3) / 1.2))
    expect(pushMarks(0.2, false)).toBe(8)
    expect(pushMarks(100, false)).toBe(40)
  })

  it('none with reduced motion, or before the ring has grown', () => {
    expect(pushMarks(3, true)).toBe(0)
    expect(pushMarks(0, false)).toBe(0)
    expect(pushMarks(Number.NaN, false)).toBe(0)
  })
})

describe('rageGlow', () => {
  const D = 4000

  it('is off outside Hagy Mode', () => {
    expect(rageGlow(0, D, 1234, false)).toBe(0)
    expect(rageGlow(0, D, 1234, true)).toBe(0)
  })

  it('fades in at the start and out at the end', () => {
    // Elapsed on a beat's top, so the beat is 1.
    expect(rageGlow(D, D, 0, false)).toBe(0)
    expect(rageGlow(D - RAGE_FADE_IN / 2, D, 0, false)).toBeCloseTo(0.5, 9)
    expect(rageGlow(D - RAGE_FADE_IN, D, 0, false)).toBeCloseTo(1, 9)
    expect(rageGlow(RAGE_FADE_OUT / 2, D, 0, false)).toBeCloseTo(0.5, 9)
  })

  it('beats between 0.55 and 1 once a period in the middle', () => {
    const mid = D / 2
    expect(rageGlow(mid, D, 0, false)).toBeCloseTo(1, 9)
    expect(rageGlow(mid, D, RAGE_PULSE_PERIOD / 2, false)).toBeCloseTo(0.55, 9)
    expect(rageGlow(mid, D, RAGE_PULSE_PERIOD, false)).toBeCloseTo(1, 9)
    for (let t = 0; t < 2000; t += 37) {
      const g = rageGlow(mid, D, t, false)
      expect(g).toBeGreaterThanOrEqual(0.55 - 1e-9)
      expect(g).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('calm: steady and softer, still fading in and out', () => {
    const mid = D / 2
    expect(rageGlow(mid, D, 0, true)).toBeCloseTo(0.6, 9)
    expect(rageGlow(mid, D, RAGE_PULSE_PERIOD / 2, true)).toBeCloseTo(0.6, 9)
    expect(rageGlow(RAGE_FADE_OUT / 2, D, 0, true)).toBeCloseTo(0.3, 9)
  })
})

describe('rageBurst', () => {
  const D = 4000

  it('grows from 0 to 1 over its time at the start of Hagy Mode, fast first', () => {
    expect(rageBurst(D, D, false)).toBe(0)
    const half = rageBurst(D - RAGE_BURST / 2, D, false)!
    expect(half).toBeCloseTo(0.75, 9)
    expect(rageBurst(D - RAGE_BURST + 1, D, false)!).toBeGreaterThan(0.99)
  })

  it('none after its time, outside Hagy Mode, or calm', () => {
    expect(rageBurst(D - RAGE_BURST, D, false)).toBeNull()
    expect(rageBurst(1000, D, false)).toBeNull()
    expect(rageBurst(0, D, false)).toBeNull()
    expect(rageBurst(D, D, true)).toBeNull()
  })
})

describe('hagiTint', () => {
  const D = HAGI_DURATION

  it('is nothing while the calm is off', () => {
    expect(hagiTint(0, D, false)).toBe(0)
    expect(hagiTint(-5, D, true)).toBe(0)
  })

  it('fades in at the start, holds, and fades out at the end', () => {
    expect(hagiTint(D, D, false)).toBe(0)
    expect(hagiTint(D - HAGI_FADE_IN / 2, D, false)).toBeCloseTo(0.5, 9)
    expect(hagiTint(D / 2, D, false)).toBe(1)
    expect(hagiTint(HAGI_FADE_OUT / 2, D, false)).toBeCloseTo(0.5, 9)
    expect(hagiTint(1, D, false)).toBeGreaterThan(0)
  })

  it('is softer calm (reduced motion), at most 0.7', () => {
    expect(hagiTint(D / 2, D, true)).toBeCloseTo(0.7, 9)
    expect(hagiTint(HAGI_FADE_OUT / 2, D, true)).toBeCloseTo(0.35, 9)
  })
})

describe('hagiRipple', () => {
  const D = HAGI_DURATION

  it('spreads from 0 to near 1 over its first moments, easing out', () => {
    expect(hagiRipple(D, D, false)).toBe(0)
    const early = hagiRipple(D - HAGI_RIPPLE / 4, D, false)!
    const mid = hagiRipple(D - HAGI_RIPPLE / 2, D, false)!
    expect(early).toBeGreaterThan(0.25)
    expect(mid).toBeGreaterThan(early)
    expect(hagiRipple(D - HAGI_RIPPLE + 1, D, false)!).toBeLessThan(1)
  })

  it('is gone after its time, while the calm is off, and calm (reduced motion)', () => {
    expect(hagiRipple(D - HAGI_RIPPLE, D, false)).toBeNull()
    expect(hagiRipple(0, D, false)).toBeNull()
    expect(hagiRipple(D - 10, D, true)).toBeNull()
  })
})

describe('bubbleAlpha', () => {
  it('is solid until its last moments and gone with no time left', () => {
    expect(bubbleAlpha(HAGI_BLINK + 1, false)).toBe(1)
    expect(bubbleAlpha(20000, true)).toBe(1)
    expect(bubbleAlpha(0, false)).toBe(0)
  })

  it('blinks between solid and faint in its last moments', () => {
    const half = HAGI_BLINK_PERIOD / 2
    const seen = new Set<number>()
    for (let life = 1; life < HAGI_BLINK; life += half / 2) seen.add(bubbleAlpha(life, false))
    expect([...seen].sort()).toEqual([0.3, 1])
  })

  it('fades instead, calm (reduced motion)', () => {
    expect(bubbleAlpha(HAGI_BLINK / 2, true)).toBeCloseTo(0.675, 9)
    expect(bubbleAlpha(1, true)).toBeGreaterThan(0.35)
    expect(bubbleAlpha(HAGI_BLINK - 1, true)).toBeLessThan(1)
  })
})

describe('bubbleBob', () => {
  it('floats within 0..BUBBLE_BOB, out of step between neighbours', () => {
    for (let t = 0; t < HAGI_BOB_PERIOD * 2; t += 37) {
      const h = bubbleBob(t, 0, false)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThanOrEqual(BUBBLE_BOB + 1e-12)
    }
    expect(bubbleBob(0, 0, false)).toBe(0)
    expect(bubbleBob(HAGI_BOB_PERIOD / 2, 0, false)).toBeCloseTo(BUBBLE_BOB, 9)
    expect(bubbleBob(400, 1, false)).not.toBeCloseTo(bubbleBob(400, 0, false), 6)
  })

  it('is still, calm (reduced motion)', () => {
    expect(bubbleBob(HAGI_BOB_PERIOD / 2, 0, true)).toBe(0)
  })
})

describe('bossStomp', () => {
  it('rises from a landing to the top of a step and back, once a period', () => {
    expect(bossStomp(0, 0, false)).toBeCloseTo(0, 9)
    expect(bossStomp(BOSS_STEP_PERIOD / 2, 0, false)).toBeCloseTo(1, 9)
    expect(bossStomp(BOSS_STEP_PERIOD, 0, false)).toBeCloseTo(0, 9)
    for (let t = 0; t < BOSS_STEP_PERIOD * 3; t += 23) {
      const s = bossStomp(t, 3, false)
      expect(s).toBeGreaterThanOrEqual(0)
      expect(s).toBeLessThanOrEqual(1)
    }
  })

  it('two bosses don’t stomp in step', () => {
    expect(bossStomp(100, 1, false)).not.toBeCloseTo(bossStomp(100, 0, false), 6)
  })

  it('glides, calm (reduced motion)', () => {
    expect(bossStomp(BOSS_STEP_PERIOD / 2, 0, true)).toBe(0)
  })
})

describe('culling the street objects', () => {
  const boxes = Object.values(OBJECT_BOXES)
  // Phones held upright, and a window wider than tall (its 9:16 column).
  const screens = [
    { width: 390, height: 844 },
    { width: 360, height: 800 },
    { width: 320, height: 568 },
    { width: 1280, height: 800 },
  ]

  it('never shows one standing on the spawn rectangle, on any of these screens', () => {
    for (const size of screens) {
      const hagy = { x: 3.2, y: -41.7 }
      const view = viewRect(follow(fitCamera(size, NO_INSETS), hagy))
      for (let n = 0; n < 400; n++) {
        const t = n / 400
        const x = hagy.x + rimX(t, CROWD_TUNING)
        const y = hagy.y + rimY(t, CROWD_TUNING)
        for (const box of boxes) expect(shouterVisible(x, y, view, box)).toBe(false)
      }
    }
  })

  it('shows one near Hagy, and one whose top pokes in from below the view', () => {
    const view = viewRect(fitCamera({ width: 390, height: 844 }, NO_INSETS))
    for (const box of boxes) {
      expect(shouterVisible(1, 2, view, box)).toBe(true)
      expect(shouterVisible(0, view.maxY + box.top - 0.05, view, box)).toBe(true)
      expect(shouterVisible(0, view.maxY + box.top + 0.05, view, box)).toBe(false)
      expect(shouterVisible(view.maxX + box.halfWidth - 0.05, 0, view, box)).toBe(true)
      expect(shouterVisible(view.maxX + box.halfWidth + 0.05, 0, view, box)).toBe(false)
    }
  })
})

describe('shoutWindup', () => {
  it('fills from 0 as the wind-up starts to 1 as it goes off', () => {
    expect(shoutWindup(800, 800)).toBe(0)
    expect(shoutWindup(400, 800)).toBeCloseTo(0.5, 9)
    expect(shoutWindup(1, 800)).toBeCloseTo(1, 2)
  })

  it('is 0 with no wind-up going, or none to go', () => {
    expect(shoutWindup(0, 800)).toBe(0)
    expect(shoutWindup(-5, 800)).toBe(0)
    expect(shoutWindup(100, 0)).toBe(0)
    expect(shoutWindup(900, 800)).toBe(0)
  })
})

describe('shoutBlast', () => {
  it('flashes full as the shout goes off and fades over SHOUT_BLAST', () => {
    expect(shoutBlast(0)).toBe(1)
    expect(shoutBlast(SHOUT_BLAST / 2)).toBeCloseTo(0.5, 9)
    expect(shoutBlast(SHOUT_BLAST)).toBe(0)
    expect(shoutBlast(SHOUT_BLAST * 3)).toBe(0)
  })

  it('shows nothing before a shout or with none yet', () => {
    expect(shoutBlast(-1)).toBe(0)
    expect(shoutBlast(Number.NaN)).toBe(0)
    expect(shoutBlast(10, 0)).toBe(0)
  })
})
