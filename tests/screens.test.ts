import { describe, expect, it } from 'vitest'
import type { Choice, RunResult } from '../src/game/types.ts'
import { payView, resultView, screenFor, unlockLines } from '../src/ui/screens.ts'
import { CONTENT } from '../src/content.ts'

const LOSS: RunResult = {
  won: false,
  place: 'street',
  extra: false,
  elapsed: 154_000,
  level: 1,
  kills: 0,
  hitsTaken: 4,
  evolutions: 0,
  bossesBeaten: 0,
  coins: 0,
  chests: 0,
  daily: null,
  placeLevel: 0,
  spent: 0,
  jackpots: 0,
  elites: 0,
  character: 'hagy',
  met: [],
  cheated: false,
  weapons: [],
}
const CHOICE: Choice = {
  level: 4,
  offers: [
    { kind: 'weapon', id: 'card', level: 2 },
    { kind: 'passive', id: 'legs', level: 1 },
    { kind: 'filler', id: 'health' },
  ],
}

describe('screenFor', () => {
  it('shows the start screen before a run', () => {
    expect(screenFor({ kind: 'stopped' })).toEqual({ kind: 'start' })
    expect(screenFor({ kind: 'stopped' }, null)).toEqual({ kind: 'start' })
  })

  it('shows the result once the run is over', () => {
    expect(screenFor({ kind: 'stopped' }, LOSS)).toEqual({ kind: 'result', result: LOSS })
  })

  it('a result only matters once the loop has stopped', () => {
    expect(screenFor({ kind: 'running' }, LOSS)).toEqual({ kind: 'none' })
    expect(screenFor({ kind: 'paused' }, LOSS)).toEqual({ kind: 'pause' })
  })

  it('shows the pause screen while paused', () => {
    expect(screenFor({ kind: 'paused' })).toEqual({ kind: 'pause' })
  })

  it('shows the countdown number', () => {
    expect(screenFor({ kind: 'countdown', count: 3 })).toEqual({ kind: 'countdown', count: 3 })
    expect(screenFor({ kind: 'countdown', count: 1 })).toEqual({ kind: 'countdown', count: 1 })
  })

  it('shows nothing while running', () => {
    expect(screenFor({ kind: 'running' })).toEqual({ kind: 'none' })
  })

  it('shows the level-up cards for the open choice while choosing', () => {
    expect(screenFor({ kind: 'choosing' }, null, CHOICE)).toEqual({ kind: 'levelUp', choice: CHOICE })
  })

  it('shows nothing while choosing with no open choice', () => {
    expect(screenFor({ kind: 'choosing' })).toEqual({ kind: 'none' })
    expect(screenFor({ kind: 'choosing' }, null, null)).toEqual({ kind: 'none' })
  })

  it('a choice shows only while choosing', () => {
    expect(screenFor({ kind: 'running' }, null, CHOICE)).toEqual({ kind: 'none' })
    expect(screenFor({ kind: 'countdown', count: 2 }, null, CHOICE)).toEqual({ kind: 'countdown', count: 2 })
  })

  it('leaving the page with the cards up shows the pause screen, not the cards', () => {
    expect(screenFor({ kind: 'paused' }, null, CHOICE)).toEqual({ kind: 'pause' })
  })
})

describe('resultView', () => {
  const WIN: RunResult = {
    won: true,
    place: 'street',
    extra: false,
    elapsed: 452_000,
    level: 21,
    kills: 1840,
    hitsTaken: 12,
    evolutions: 2,
    bossesBeaten: 3,
    coins: 15,
    chests: 0,
    daily: null,
    placeLevel: 0,
    spent: 0,
    jackpots: 0,
    elites: 0,
    character: 'hagy',
    met: [],
    cheated: false,
    weapons: ['red-card', 'final-whistle'],
  }

  it('a loss: the street won, this time', () => {
    expect(resultView(LOSS)).toEqual({ won: false, record: false, title: 'הרחוב ניצח', tagline: 'הפעם. חאגאי עוד יחזור.' })
  })

  it('a win over The Choir has its own form and words', () => {
    const view = resultView(WIN)
    expect(view.won).toBe(true)
    expect(view.title).toBe('חאגאי ניצח!')
    expect(view.tagline).toContain('המקהלה')
    expect(view.title).not.toBe(resultView(LOSS).title)
  })

  it('the result screen shows for a win like for a loss', () => {
    expect(screenFor({ kind: 'stopped' }, WIN)).toEqual({ kind: 'result', result: WIN })
  })

  it('the words are short enough for a 320 px phone', () => {
    for (const result of [LOSS, WIN]) {
      const view = resultView(result)
      expect(view.title.length).toBeLessThanOrEqual(12)
      expect(view.tagline.length).toBeLessThanOrEqual(40)
    }
  })
})

describe('payView', () => {
  it('the coins a run paid, with a plus, and the bank after it', () => {
    expect(payView({ coins: 85, bank: 1240 })).toEqual({ earned: '+85', bank: 'בקופה: 1240' })
  })

  it('a run that paid nothing still shows +0', () => {
    expect(payView({ coins: 0, bank: 0 })).toEqual({ earned: '+0', bank: 'בקופה: 0' })
  })
})

describe('unlockLines', () => {
  it('nothing earned: no lines', () => {
    expect(unlockLines([])).toEqual([])
  })

  it('one line per earned achievement, naming it and the weapon it opened', () => {
    const lines = unlockLines(['untouched', 'silencer'])
    expect(lines).toEqual([
      `הישג חדש: ${CONTENT.achievements.untouched.name} · אפשר לצאת עם ${CONTENT.cards.weapons.var.name}`,
      `הישג חדש: ${CONTENT.achievements.silencer.name} · אפשר לצאת עם ${CONTENT.cards.weapons.whistle.name}`,
    ])
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(48)
  })

  it('an unknown id is skipped', () => {
    expect(unlockLines(['nope' as never, 'boss-hunter'])).toHaveLength(1)
  })
})
