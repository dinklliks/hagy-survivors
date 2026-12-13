import { describe, expect, it } from 'vitest'
import { CONTENT, type CardContent } from '../src/content.ts'
import { RUN_CONFIG, type RunConfig } from '../src/game/run.ts'
import { LEVEL_UP_TAP_DELAY, PASSIVE_LEVELS, WEAPON_LEVELS } from '../src/game/tuning.ts'
import type { Choice, Offer } from '../src/game/types.ts'
import { cardView, dealKey, levelUpView, pickAllowed, pipsLabel } from '../src/ui/level-up.ts'

describe('pickAllowed', () => {
  it('waits 0.4 s', () => {
    expect(LEVEL_UP_TAP_DELAY).toBe(400)
  })

  it('takes a press that began at least the delay after the cards appeared', () => {
    expect(pickAllowed(1000, 1400)).toBe(true)
    expect(pickAllowed(1000, 1000 + LEVEL_UP_TAP_DELAY)).toBe(true)
    expect(pickAllowed(1000, 9000)).toBe(true)
  })

  it('ignores a press that began sooner, however late it ends', () => {
    expect(pickAllowed(1000, 1399)).toBe(false)
    expect(pickAllowed(1000, 1000)).toBe(false)
  })

  it('ignores a press that began before the cards appeared (a thumb held from the run)', () => {
    expect(pickAllowed(1000, 200)).toBe(false)
    expect(pickAllowed(1000, -5000)).toBe(false)
  })

  it('picks nothing with no cards shown or no known press start', () => {
    expect(pickAllowed(-Infinity, 1000)).toBe(false)
    expect(pickAllowed(1000, Number.NaN)).toBe(false)
    expect(pickAllowed(1000, Infinity)).toBe(false)
  })

  it('takes another delay', () => {
    expect(pickAllowed(0, 100, 100)).toBe(true)
    expect(pickAllowed(0, 99, 100)).toBe(false)
  })
})

describe('cardView', () => {
  it('a new weapon: its words, the first pip of its top level, a "new weapon" badge', () => {
    const view = cardView({ kind: 'weapon', id: 'card', level: 1 }, RUN_CONFIG)
    expect(view).toEqual({
      key: 'weapon:card:1',
      tone: 'weapon',
      icon: 'card',
      badge: 'נשק חדש',
      name: CONTENT.cards.weapons.card.name,
      text: CONTENT.cards.weapons.card.text,
      pips: { level: 1, top: WEAPON_LEVELS },
      hint: null,
      blockable: true,
    })
  })

  it('a weapon upgrade: the level it gives, an upgrade badge', () => {
    const view = cardView({ kind: 'weapon', id: 'card', level: 4 }, RUN_CONFIG)
    expect(view.pips).toEqual({ level: 4, top: WEAPON_LEVELS })
    expect(view.badge).toBe('שדרוג')
  })

  it("a weapon's pips follow its own table's length", () => {
    const short: RunConfig = {
      ...RUN_CONFIG,
      weapons: {
        ...RUN_CONFIG.weapons,
        card: { ...RUN_CONFIG.weapons.card, levels: RUN_CONFIG.weapons.card.levels.slice(0, 3) },
      },
    }
    expect(cardView({ kind: 'weapon', id: 'card', level: 2 }, short).pips).toEqual({ level: 2, top: 3 })
  })

  it('passives: mint, their top level from the config', () => {
    const fresh = cardView({ kind: 'passive', id: 'legs', level: 1 }, RUN_CONFIG)
    expect(fresh.tone).toBe('passive')
    expect(fresh.icon).toBe('legs')
    expect(fresh.badge).toBe('חדש')
    expect(fresh.name).toBe(CONTENT.cards.passives.legs.name)
    expect(fresh.pips).toEqual({ level: 1, top: PASSIVE_LEVELS })
    const up = cardView({ kind: 'passive', id: 'pocket', level: 3 }, RUN_CONFIG)
    expect(up.badge).toBe('שדרוג')
    const fewer: RunConfig = { ...RUN_CONFIG, offers: { ...RUN_CONFIG.offers, passiveLevels: 3 } }
    expect(cardView({ kind: 'passive', id: 'pocket', level: 3 }, fewer).pips).toEqual({ level: 3, top: 3 })
  })

  it('second wind: a mint passive card with its own words and icon, no pair hint', () => {
    const view = cardView({ kind: 'passive', id: 'second-wind', level: 1 }, RUN_CONFIG)
    expect(view).toEqual({
      key: 'passive:second-wind:1',
      tone: 'passive',
      icon: 'second-wind',
      badge: 'חדש',
      name: CONTENT.cards.passives['second-wind'].name,
      text: CONTENT.cards.passives['second-wind'].text,
      pips: { level: 1, top: PASSIVE_LEVELS },
      hint: null,
      blockable: true,
    })
    expect(view.name).toBe('נשימה שנייה')
    expect(view.text.length).toBeLessThan(40)
  })

  it("an evolution shows the evolved form's words and art, no pips", () => {
    const view = cardView({ kind: 'evolve', id: 'card' }, RUN_CONFIG)
    expect(view.tone).toBe('evolve')
    expect(view.icon).toBe('red-card')
    expect(view.name).toBe(CONTENT.cards.evolved['red-card'].name)
    expect(view.text).toBe(CONTENT.cards.evolved['red-card'].text)
    expect(view.pips).toBeNull()
    expect(view.key).toBe('evolve:card')
  })

  it('the new weapons: their own words and art, new at level 1', () => {
    for (const id of ['whistle', 'steam', 'slipper'] as const) {
      const view = cardView({ kind: 'weapon', id, level: 1 }, RUN_CONFIG)
      expect(view.tone).toBe('weapon')
      expect(view.icon).toBe(id)
      expect(view.badge).toBe('נשק חדש')
      expect(view.name).toBe(CONTENT.cards.weapons[id].name)
      expect(view.pips).toEqual({ level: 1, top: 5 })
    }
  })

  it("the whistle's evolution shows the final whistle", () => {
    const view = cardView({ kind: 'evolve', id: 'whistle' }, RUN_CONFIG)
    expect(view.icon).toBe('final-whistle')
    expect(view.name).toBe(CONTENT.cards.evolved['final-whistle'].name)
  })

  it('a weapon with no evolved form falls back to its own words and art', () => {
    const bare = { ...RUN_CONFIG, weapons: { ...RUN_CONFIG.weapons, steam: { ...RUN_CONFIG.weapons.steam, evolved: null } } }
    const view = cardView({ kind: 'evolve', id: 'steam' }, bare)
    expect(view.tone).toBe('evolve')
    expect(view.icon).toBe('steam')
    expect(view.name).toBe(CONTENT.cards.weapons.steam.name)
  })

  it('fillers: a bonus badge, no pips', () => {
    for (const id of ['health', 'rage', 'vacuum', 'coins'] as const) {
      const view = cardView({ kind: 'filler', id }, RUN_CONFIG)
      expect(view.tone).toBe('filler')
      expect(view.icon).toBe(id)
      expect(view.badge).toBe('בונוס')
      expect(view.name).toBe(CONTENT.cards.fillers[id].name)
      expect(view.pips).toBeNull()
    }
  })

  it('has no pair hint yet (task 20)', () => {
    expect(cardView({ kind: 'passive', id: 'pocket', level: 1 }, RUN_CONFIG).hint).toBeNull()
  })

  it('takes its words from the content given', () => {
    const text: CardContent = {
      ...CONTENT.cards,
      fillers: { ...CONTENT.cards.fillers, health: { name: 'מים', text: 'שתו' } },
    }
    const view = cardView({ kind: 'filler', id: 'health' }, RUN_CONFIG, text)
    expect(view.name).toBe('מים')
    expect(view.text).toBe('שתו')
  })
})

describe('content', () => {
  it('every card has a short name and a short text', () => {
    const all = [
      ...Object.values(CONTENT.cards.weapons),
      ...Object.values(CONTENT.cards.passives),
      ...Object.values(CONTENT.cards.evolved),
      ...Object.values(CONTENT.cards.fillers),
    ]
    for (const words of all) {
      expect(words.name.length).toBeGreaterThan(0)
      expect(words.name.length).toBeLessThanOrEqual(16)
      expect(words.text.length).toBeGreaterThan(0)
      expect(words.text.length).toBeLessThanOrEqual(40)
    }
  })
})

describe('levelUpView', () => {
  it('the level and one card per offer, in order', () => {
    const offers: Offer[] = [
      { kind: 'passive', id: 'lungs', level: 1 },
      { kind: 'weapon', id: 'card', level: 2 },
      { kind: 'filler', id: 'vacuum' },
    ]
    const choice: Choice = { level: 7, offers }
    const view = levelUpView(choice, RUN_CONFIG)
    expect(view.level).toBe(7)
    expect(view.cards.map((c) => c.key)).toEqual(['passive:lungs:1', 'weapon:card:2', 'filler:vacuum'])
    expect(view.reroll).toBe(false)
  })

  it('shows the reroll button only with a reroll left', () => {
    const choice: Choice = { level: 3, offers: [{ kind: 'filler', id: 'rage' }] }
    expect(levelUpView(choice, RUN_CONFIG, CONTENT.cards, () => null, 1).reroll).toBe(true)
    expect(levelUpView(choice, RUN_CONFIG, CONTENT.cards, () => null, 0).reroll).toBe(false)
  })
})

describe('dealKey', () => {
  const offers: Offer[] = [
    { kind: 'weapon', id: 'card', level: 2 },
    { kind: 'filler', id: 'health' },
  ]
  const view = (level: number, list: Offer[], rerolls: number) =>
    levelUpView({ level, offers: list }, RUN_CONFIG, CONTENT.cards, () => null, rerolls)

  it('is equal for the same deal shown again', () => {
    expect(dealKey(view(4, offers, 1))).toBe(dealKey(view(4, offers, 1)))
  })

  it('differs for a new level, new cards, or the same cards dealt again by the reroll (its button gone)', () => {
    const shown = dealKey(view(4, offers, 1))
    expect(dealKey(view(5, offers, 1))).not.toBe(shown)
    expect(dealKey(view(4, [offers[1], offers[0]], 1))).not.toBe(shown)
    expect(dealKey(view(4, offers, 0))).not.toBe(shown)
  })
})

describe('pipsLabel', () => {
  it('reads the level out of the top', () => {
    expect(pipsLabel(3, 5)).toBe('רמה 3 מתוך 5')
  })
})
