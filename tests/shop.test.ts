import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import {
  UPGRADE_HEALTH_PRICES,
  UPGRADE_HEALTH_STEP,
  UPGRADE_REROLL_PRICES,
  UPGRADE_REVIVE_PRICES,
  UPGRADE_SPEED_PRICES,
  UPGRADE_XP_PRICES,
} from '../src/game/tuning.ts'
import { emptySave } from '../src/progress/save.ts'
import { FIRST_SHOP_IDS, UPGRADE_IDS, type UpgradeTable } from '../src/progress/upgrades.ts'
import { bonusLabel, refusalNote, shopView } from '../src/ui/shop.ts'

/** Strips the LTR isolates around the number, for readable expectations. */
function plain(text: string | null): string | null {
  return text === null ? null : text.replace(/[⁦⁩]/g, '')
}

const TABLE: UpgradeTable = {
  health: { prices: [10, 20, 30], step: 10 },
  speed: { prices: [15, 25], step: 0.04 },
  xp: { prices: [50], step: 0.06 },
  revive: { prices: [40], step: 1 },
  reroll: { prices: [30, 60], step: 1 },
  luck: { prices: [70], step: 1 },
  area: { prices: [70], step: 0.05 },
  cooldown: { prices: [70], step: 0.04 },
  magnet: { prices: [70], step: 0.15 },
  cards: { prices: [70], step: 1 },
  blocks: { prices: [70], step: 1 },
  rerolls: { prices: [70], step: 1 },
}

describe('the upgrade words', () => {
  it('every upgrade has a short name, text and unit', () => {
    expect(Object.keys(CONTENT.upgrades).sort()).toEqual([...UPGRADE_IDS].sort())
    for (const id of UPGRADE_IDS) {
      const words = CONTENT.upgrades[id]
      expect(words.name.length).toBeGreaterThan(0)
      expect(words.name.length).toBeLessThanOrEqual(16)
      expect(words.text.length).toBeLessThanOrEqual(40)
      expect(words.unit.length).toBeGreaterThan(0)
    }
  })
})

describe('bonusLabel', () => {
  it('health in points, speed and XP as a whole percent, the number isolated LTR', () => {
    expect(bonusLabel('health', 2)).toBe(`⁦+${2 * UPGRADE_HEALTH_STEP}⁩ ${CONTENT.upgrades.health.unit}`)
    expect(plain(bonusLabel('speed', 2, TABLE))).toBe(`+8% ${CONTENT.upgrades.speed.unit}`)
    expect(plain(bonusLabel('xp', 1, TABLE))).toBe(`+6% ${CONTENT.upgrades.xp.unit}`)
  })

  it('a one-time purchase reads its unit alone ("once a run"), with a count past one', () => {
    expect(bonusLabel('revive', 1)).toBe(CONTENT.upgrades.revive.unit)
    expect(bonusLabel('reroll', 1)).toBe(CONTENT.upgrades.reroll.unit)
    expect(plain(bonusLabel('reroll', 2, TABLE))).toBe(`×2 ${CONTENT.upgrades.reroll.unit}`)
  })
})

describe('shopView', () => {
  it('a fresh save: the bank, every upgrade at 0 with its first price and next bonus', () => {
    const view = shopView({ ...emptySave(), coins: 70 })
    expect(view.bank).toBe(70)
    expect(view.bought).toBeNull()
    expect(view.note).toBeNull()
    expect(view.rows.map((r) => r.id)).toEqual(FIRST_SHOP_IDS)
    const [health, speed, xp, revive, reroll] = view.rows
    expect(health).toMatchObject({ level: 0, top: 5, now: null, price: UPGRADE_HEALTH_PRICES[0] })
    expect(plain(health.next)).toBe(`+${UPGRADE_HEALTH_STEP} ${CONTENT.upgrades.health.unit}`)
    expect(health.name).toBe(CONTENT.upgrades.health.name)
    expect(health.text).toBe(CONTENT.upgrades.health.text)
    expect(health.affordable).toBe(70 >= UPGRADE_HEALTH_PRICES[0])
    expect(speed.price).toBe(UPGRADE_SPEED_PRICES[0])
    expect(xp.price).toBe(UPGRADE_XP_PRICES[0])
    expect(revive).toMatchObject({ level: 0, top: 1, now: null, next: CONTENT.upgrades.revive.unit, price: UPGRADE_REVIVE_PRICES[0] })
    expect(reroll).toMatchObject({ level: 0, top: 1, now: null, next: CONTENT.upgrades.reroll.unit, price: UPGRADE_REROLL_PRICES[0] })
  })

  it('a one-time purchase bought: its line, no price, not buyable again', () => {
    const view = shopView({ coins: 5000, upgrades: { revive: 1 } })
    const revive = view.rows.find((r) => r.id === 'revive')!
    expect(revive).toMatchObject({ level: 1, top: 1, now: CONTENT.upgrades.revive.unit, next: null, price: null, affordable: false })
    expect(view.rows.find((r) => r.id === 'reroll')).toMatchObject({ level: 0, affordable: true })
  })

  it('shows what is bought, what the next level brings, and only affordable levels as buyable', () => {
    const view = shopView({ coins: 20, upgrades: { health: 1, speed: 2, xp: 0 } }, {}, TABLE)
    const [health, speed, xp] = view.rows
    expect(health).toMatchObject({ level: 1, top: 3, price: 20, affordable: true })
    expect(plain(health.now)).toBe(`+10 ${CONTENT.upgrades.health.unit}`)
    expect(plain(health.next)).toBe(`+20 ${CONTENT.upgrades.health.unit}`)
    // At the top: no price, no next, not buyable.
    expect(speed).toMatchObject({ level: 2, top: 2, price: null, next: null, affordable: false })
    expect(plain(speed.now)).toBe(`+8% ${CONTENT.upgrades.speed.unit}`)
    expect(xp).toMatchObject({ level: 0, price: 50, affordable: false })
  })

  it('unknown ids in the save are ignored and levels past the top read as the top', () => {
    const view = shopView({ coins: 0, upgrades: { future: 1, health: 99, revive: 7 } }, {}, TABLE)
    expect(view.rows.map((r) => r.level)).toEqual([3, 0, 0, 1, 0])
  })

  it('carries the row just bought and the reason a purchase was refused', () => {
    expect(shopView(emptySave(), { bought: 'speed' }).bought).toBe('speed')
    expect(shopView(emptySave(), { refusal: 'unsaved' }).note).toBe(refusalNote('unsaved'))
  })
})

describe('refusalNote', () => {
  it('has words for every reason', () => {
    for (const reason of ['coins', 'top', 'unsaved'] as const) expect(refusalNote(reason).length).toBeGreaterThan(0)
  })
})
