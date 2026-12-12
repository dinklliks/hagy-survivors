import { describe, expect, it } from 'vitest'
import { NO_INSETS, fitCamera } from '../src/render/camera.ts'
import { CONTENT } from '../src/content.ts'
import { BANNER_FADE, BOSS_BAR_STEP, HEALTH_LOW, HEALTH_MID, RAGE_HOT, WAVE_BANNER } from '../src/game/tuning.ts'
import {
  bannerPhase,
  bossBanner,
  bossBarShare,
  bossName,
  columnVars,
  formatClock,
  healSign,
  healthLevel,
  healthRatio,
  rageLevel,
  replacesBanner,
  restartClass,
  waveBanner,
  xpRatio,
} from '../src/ui/hud.ts'
import { xpToNext } from '../src/game/xp.ts'
import { FOOD_LOOKS } from '../src/game/loot.ts'

describe('formatClock', () => {
  it('shows minutes and two-digit seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(65_000)).toBe('1:05')
    expect(formatClock(420_000)).toBe('7:00')
    expect(formatClock(750_000)).toBe('12:30')
  })

  it('rounds down to whole seconds', () => {
    expect(formatClock(999)).toBe('0:00')
    expect(formatClock(59_999)).toBe('0:59')
    expect(formatClock(60_000)).toBe('1:00')
  })

  it('never shows a negative time', () => {
    expect(formatClock(-500)).toBe('0:00')
  })
})

describe('healthRatio', () => {
  it('is health over max health', () => {
    expect(healthRatio(100, 100)).toBe(1)
    expect(healthRatio(46, 100)).toBeCloseTo(0.46, 10)
    expect(healthRatio(0, 100)).toBe(0)
    expect(healthRatio(70, 140)).toBe(0.5)
  })

  it('stays within 0..1', () => {
    expect(healthRatio(-8, 100)).toBe(0)
    expect(healthRatio(130, 100)).toBe(1)
    expect(healthRatio(10, 0)).toBe(0)
  })
})

describe('xpRatio', () => {
  it('is the XP gathered over what the next level needs', () => {
    expect(xpRatio(0, xpToNext(1))).toBe(0)
    expect(xpRatio(xpToNext(1) / 2, xpToNext(1))).toBe(0.5)
    expect(xpRatio(30, 40)).toBe(0.75)
  })

  it('stays within 0..1', () => {
    expect(xpRatio(-1, 40)).toBe(0)
    expect(xpRatio(90, 40)).toBe(1)
    expect(xpRatio(5, 0)).toBe(0)
  })
})

describe('healthLevel', () => {
  it('green above the middle mark, yellow down to the low mark, red below', () => {
    expect(healthLevel(1)).toBe('ok')
    expect(healthLevel(HEALTH_MID + 0.01)).toBe('ok')
    expect(healthLevel(HEALTH_MID)).toBe('mid')
    expect(healthLevel(HEALTH_LOW + 0.01)).toBe('mid')
    expect(healthLevel(HEALTH_LOW)).toBe('low')
    expect(healthLevel(0)).toBe('low')
  })
})

describe('rageLevel', () => {
  it('fills, then glows from the hot mark up', () => {
    expect(rageLevel(0, false)).toBe('fill')
    expect(rageLevel(RAGE_HOT - 0.01, false)).toBe('fill')
    expect(rageLevel(RAGE_HOT, false)).toBe('hot')
    expect(rageLevel(1, false)).toBe('hot')
    expect(RAGE_HOT).toBeGreaterThan(0)
    expect(RAGE_HOT).toBeLessThan(1)
  })

  it('in Hagy Mode, whatever the share (it drains)', () => {
    expect(rageLevel(1, true)).toBe('rage')
    expect(rageLevel(0.1, true)).toBe('rage')
    expect(rageLevel(0, true)).toBe('rage')
  })
})

describe('columnVars', () => {
  it('on a phone: the whole width, and the notch and home indicator as insets', () => {
    const camera = fitCamera({ width: 390, height: 844 }, { top: 47, right: 0, bottom: 34, left: 0 })
    expect(columnVars(camera)).toEqual({
      '--col-x': '0px',
      '--col-w': '390px',
      '--inset-top': '47px',
      '--inset-right': '0px',
      '--inset-bottom': '34px',
      '--inset-left': '0px',
    })
  })

  it('on a laptop: the centred 9:16 column, no insets', () => {
    // 960 tall: a 540 px column, 530 px in from each side.
    const camera = fitCamera({ width: 1600, height: 960 }, NO_INSETS)
    const vars = columnVars(camera)
    expect(vars['--col-w']).toBe('540px')
    expect(vars['--col-x']).toBe('530px')
    expect(vars['--inset-left']).toBe('0px')
    expect(vars['--inset-right']).toBe('0px')
  })

  it('counts only the part of a side inset that reaches into the column', () => {
    // A side inset on a wide window lies outside the centred column.
    const camera = fitCamera({ width: 1600, height: 900 }, { top: 0, right: 40, bottom: 0, left: 40 })
    expect(columnVars(camera)['--inset-left']).toBe('0px')
    expect(columnVars(camera)['--inset-right']).toBe('0px')
  })
})

describe('the boss bar', () => {
  it('names a boss from content.ts, by its kind', () => {
    expect(bossName(CONTENT.bosses, 'mini-boss')).toBe(CONTENT.bosses.find((b) => b.id === 'mini-boss')!.name)
    expect(bossName([{ id: 'x', name: '  ', photo: null }], 'x')).toBe('x')
    expect(bossName([], 'mini-boss')).toBe('mini-boss')
  })

  it('shows the share in small steps, within 0..1', () => {
    expect(bossBarShare(1)).toBe(1)
    expect(bossBarShare(0)).toBe(0)
    expect(bossBarShare(0.5)).toBeCloseTo(0.5, 9)
    expect(bossBarShare(0.5 + BOSS_BAR_STEP / 4)).toBeCloseTo(0.5, 9)
    expect(bossBarShare(1.4)).toBe(1)
    expect(bossBarShare(-0.2)).toBe(0)
    expect(bossBarShare(Number.NaN)).toBe(0)
  })

  it('a boss with any health left never shows an empty bar', () => {
    expect(bossBarShare(BOSS_BAR_STEP / 10)).toBe(BOSS_BAR_STEP)
  })
})

describe('banners', () => {
  const names = CONTENT.crowdNames

  it('a wave: its number (the run starts in the first) and who’s coming', () => {
    expect(waveBanner(1, 'scooter', names)).toEqual({ tone: 'wave', small: 'גל 2', big: `${names.scooter} בדרך!` })
    expect(waveBanner(2, 'megaphone', names).big).toBe(`${names.megaphone} בדרך!`)
  })

  it('a wave with nobody new: the street heats up', () => {
    expect(waveBanner(3, null, names)).toEqual({ tone: 'wave', small: 'גל 4', big: 'הרחוב מתחמם!' })
  })

  it('a boss’s warning: red, with its name', () => {
    expect(bossBanner('ראש הצועקים')).toEqual({ tone: 'boss', small: 'זהירות, בוס!', big: 'ראש הצועקים' })
  })

  it('The Choir’s warning says it is the last boss', () => {
    expect(bossBanner('המקהלה', true)).toEqual({ tone: 'boss', small: 'הבוס האחרון!', big: 'המקהלה' })
    expect(bossBanner('המקהלה', false).small).toBe('זהירות, בוס!')
  })

  it('shows, fades over its last moments, then goes', () => {
    const start = 60_000
    const until = start + WAVE_BANNER
    expect(bannerPhase(start, start, until)).toBe('shown')
    expect(bannerPhase(until - BANNER_FADE - 1, start, until)).toBe('shown')
    expect(bannerPhase(until - BANNER_FADE, start, until)).toBe('leaving')
    expect(bannerPhase(until - 1, start, until)).toBe('leaving')
    expect(bannerPhase(until, start, until)).toBe('gone')
  })

  it('is gone before it started (a new run’s clock)', () => {
    expect(bannerPhase(0, 60_000, 62_200)).toBe('gone')
  })

  it('is short: a wave’s banner doesn’t sit over the street for long', () => {
    expect(WAVE_BANNER).toBeGreaterThanOrEqual(1500)
    expect(WAVE_BANNER).toBeLessThanOrEqual(3000)
    expect(BANNER_FADE).toBeLessThan(WAVE_BANNER / 2)
  })

  it('a wave’s banner never cuts a boss’s warning short', () => {
    expect(replacesBanner('boss', 'shown', 'wave')).toBe(false)
    expect(replacesBanner('boss', 'leaving', 'wave')).toBe(false)
    expect(replacesBanner('boss', 'gone', 'wave')).toBe(true)
    expect(replacesBanner('wave', 'shown', 'boss')).toBe(true)
    expect(replacesBanner('wave', 'shown', 'wave')).toBe(true)
    expect(replacesBanner('boss', 'shown', 'boss')).toBe(true)
  })
})

describe('the heal sign', () => {
  it('shows "+25" and the food’s name from content.ts', () => {
    expect(healSign(25, CONTENT.foods.falafel)).toEqual({ amount: '+25', name: CONTENT.foods.falafel })
    expect(healSign(25, CONTENT.foods['ice-pop']).name).toBe(CONTENT.foods['ice-pop'])
  })

  it('shows just the amount for the health filler (no name)', () => {
    expect(healSign(30, '')).toEqual({ amount: '+30', name: '' })
    expect(healSign(30, '   ')).toEqual({ amount: '+30', name: '' })
  })

  it('shows a whole number, never "+0"', () => {
    expect(healSign(24.6, 'x').amount).toBe('+25')
    expect(healSign(7.2, 'x').amount).toBe('+7')
    expect(healSign(0.3, 'x').amount).toBe('+1')
    expect(healSign(Number.NaN, 'x').amount).toBe('+1')
  })
})

describe('the heal flash', () => {
  /** A stand-in element that records what happens to its classes and when its layout is read. */
  function fakeElement() {
    const log: string[] = []
    const classes = new Set<string>()
    return {
      log,
      classes,
      classList: {
        add(name: string) {
          log.push(`add ${name}`)
          classes.add(name)
        },
        remove(name: string) {
          log.push(`remove ${name}`)
          classes.delete(name)
        },
      },
      get offsetWidth() {
        log.push('layout')
        return 100
      },
    }
  }

  it('starts the flash: the class is put on after a layout read', () => {
    const el = fakeElement()
    restartClass(el, 'healed')
    expect(el.log).toEqual(['remove healed', 'layout', 'add healed'])
    expect(el.classes.has('healed')).toBe(true)
  })

  it('a second heal restarts it: off, a layout read, on again', () => {
    const el = fakeElement()
    restartClass(el, 'healed')
    el.log.length = 0
    restartClass(el, 'healed')
    expect(el.log).toEqual(['remove healed', 'layout', 'add healed'])
    expect(el.classes.has('healed')).toBe(true)
  })

  it('leaves the element’s other classes alone (a hit’s shake)', () => {
    const el = fakeElement()
    el.classes.add('hit')
    restartClass(el, 'healed')
    expect([...el.classes].sort()).toEqual(['healed', 'hit'])
  })
})

describe('content: food names', () => {
  it('names every food look, at most 8 letters each', () => {
    for (const look of FOOD_LOOKS) {
      const name = CONTENT.foods[look]
      expect(name.trim()).toBeTruthy()
      expect([...name.trim()].length).toBeLessThanOrEqual(8)
    }
    expect(Object.keys(CONTENT.foods).sort()).toEqual([...FOOD_LOOKS].sort())
  })
})
