import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { RUN_CONFIG, createRun } from '../src/game/run.ts'
import { ACHIEVEMENT_RUN_EVOLUTIONS, ACHIEVEMENT_TOTAL_BOSSES, ACHIEVEMENT_TOTAL_KILLS } from '../src/game/tuning.ts'
import type { RunResult } from '../src/game/types.ts'
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  achievementFor,
  chooseStartWeapon,
  hasAchievement,
  openStartWeapons,
  pickStartWeapon,
  ruleMet,
  startWeaponFor,
  startWeaponIds,
  startWeaponOpen,
  totalProgress,
  withAchievements,
  withStartWeapon,
  type Achievement,
} from '../src/progress/achievements.ts'
import { recordRun, settleRun } from '../src/progress/economy.ts'
import { EMPTY_STATS, SAVE_KEY, emptySave, loadSave, type Save } from '../src/progress/save.ts'
import type { KeyValueStorage } from '../src/storage.ts'
import { needsLine, startWeaponsView } from '../src/ui/start-weapon.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

/** A lost street run that earns nothing. */
const LOSS: RunResult = {
  won: false,
  place: 'street',
  extra: false,
  elapsed: 185_000,
  level: 9,
  kills: 347,
  hitsTaken: 11,
  evolutions: 0,
  bossesBeaten: 1,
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
  weapons: ['card', 'whistle'],
}
const WIN: RunResult = { ...LOSS, won: true, elapsed: 430_000, level: 24, kills: 1500, hitsTaken: 7, evolutions: 2, bossesBeaten: 3 }

function byId(id: Achievement['id']): Achievement {
  return ACHIEVEMENTS.find((a) => a.id === id)!
}

describe('the achievements', () => {
  it('open every weapon but the card, one each, with words for each', () => {
    const weapons = ACHIEVEMENTS.flatMap((a) => ('weapon' in a.unlock ? [a.unlock.weapon] : []))
    expect(weapons.sort()).toEqual(startWeaponIds().filter((w) => w !== 'card').sort())
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENTS.length)
    expect(Object.keys(CONTENT.achievements).sort()).toEqual([...ACHIEVEMENT_IDS].sort())
    expect(achievementFor('card')).toBeNull()
    for (const a of ACHIEVEMENTS) if ('weapon' in a.unlock) expect(achievementFor(a.unlock.weapon)).toBe(a)
  })

  it('name their numbers from tuning.ts in their words', () => {
    expect(needsLine(byId('silencer'))).toContain(String(ACHIEVEMENT_TOTAL_KILLS))
    expect(needsLine(byId('boss-hunter'))).toContain(String(ACHIEVEMENT_TOTAL_BOSSES))
    expect(needsLine(byId('triple-evolution'))).toContain(String(ACHIEVEMENT_RUN_EVOLUTIONS))
    for (const a of ACHIEVEMENTS) {
      expect(needsLine(a)).not.toContain('{n}')
      expect(needsLine(a).length).toBeLessThanOrEqual(34)
    }
  })
})

describe('win without taking a hit', () => {
  const rule = byId('untouched').rule

  it('needs a win with no hit at all', () => {
    expect(ruleMet(rule, { ...WIN, hitsTaken: 0 }, EMPTY_STATS)).toBe(true)
    expect(ruleMet(rule, { ...WIN, hitsTaken: 1 }, EMPTY_STATS)).toBe(false)
    expect(ruleMet(rule, { ...LOSS, hitsTaken: 0 }, EMPTY_STATS)).toBe(false)
  })

  it('extra time never earns it (it always ends at health 0)', () => {
    expect(ruleMet(rule, { ...LOSS, extra: true, hitsTaken: 0 }, EMPTY_STATS)).toBe(false)
  })

  it('counts hits, not health: a healed hit still spoils it', () => {
    // The summary has no health at all; one hit healed back to full is still one hit.
    expect(ruleMet(rule, { ...WIN, hitsTaken: 1, coins: 999 }, { ...EMPTY_STATS, hitsTaken: 0 })).toBe(false)
  })
})

describe('evolve 3 weapons in one run', () => {
  const rule = byId('triple-evolution').rule

  it('counts this run’s evolutions, win or lose', () => {
    expect(ruleMet(rule, { ...LOSS, evolutions: ACHIEVEMENT_RUN_EVOLUTIONS }, EMPTY_STATS)).toBe(true)
    expect(ruleMet(rule, { ...WIN, evolutions: ACHIEVEMENT_RUN_EVOLUTIONS - 1 }, EMPTY_STATS)).toBe(false)
  })

  it('lifetime evolutions don’t add up to it', () => {
    expect(ruleMet(rule, { ...LOSS, evolutions: 1 }, { ...EMPTY_STATS, evolutions: 50 })).toBe(false)
  })
})

describe('totals over every run', () => {
  it('silencer: lifetime kills reach the number', () => {
    const rule = byId('silencer').rule
    expect(ruleMet(rule, LOSS, { ...EMPTY_STATS, kills: ACHIEVEMENT_TOTAL_KILLS - 1 })).toBe(false)
    expect(ruleMet(rule, LOSS, { ...EMPTY_STATS, kills: ACHIEVEMENT_TOTAL_KILLS })).toBe(true)
    expect(totalProgress(rule, { ...EMPTY_STATS, kills: 1240 })).toEqual({ have: 1240, need: ACHIEVEMENT_TOTAL_KILLS })
    expect(totalProgress(rule, { ...EMPTY_STATS, kills: 99_999 })).toEqual({ have: ACHIEVEMENT_TOTAL_KILLS, need: ACHIEVEMENT_TOTAL_KILLS })
    expect(totalProgress(byId('untouched').rule, EMPTY_STATS)).toBeNull()
  })

  it('are earned by the run that crosses them, counted in the save once', () => {
    let save = emptySave()
    const runs = Math.ceil(ACHIEVEMENT_TOTAL_BOSSES / WIN.bossesBeaten)
    for (let i = 0; i < runs - 1; i++) save = recordRun(save, WIN)
    expect(save.achievements).not.toContain('boss-hunter')
    save = recordRun(save, WIN)
    expect(save.stats.bossesBeaten).toBeGreaterThanOrEqual(ACHIEVEMENT_TOTAL_BOSSES)
    expect(save.achievements.filter((id) => id === 'boss-hunter')).toHaveLength(1)
    save = recordRun(save, WIN)
    expect(save.achievements.filter((id) => id === 'boss-hunter')).toHaveLength(1)
  })

  it('count as had when the stats already reach them, listed or not (an older save)', () => {
    const save = { ...emptySave(), stats: { ...EMPTY_STATS, kills: ACHIEVEMENT_TOTAL_KILLS } }
    expect(hasAchievement(save, byId('silencer'))).toBe(true)
    expect(startWeaponOpen(save, 'whistle')).toBe(true)
    // A one-run feat is had only when it was earned.
    expect(hasAchievement({ ...save, stats: { ...save.stats, evolutions: 99 } }, byId('triple-evolution'))).toBe(false)
  })
})

describe('withAchievements', () => {
  it('adds what a run earns in order after what was had, keeping unknown ids', () => {
    const before: Save = { ...emptySave(), achievements: ['moon-landing'] }
    const run: RunResult = { ...WIN, hitsTaken: 0, evolutions: 3 }
    const { save, earned } = withAchievements(before, run)
    expect(earned).toEqual(['triple-evolution', 'untouched'])
    expect(save.achievements).toEqual(['moon-landing', 'triple-evolution', 'untouched'])
    expect(before.achievements).toEqual(['moon-landing'])
    expect(withAchievements(save, run)).toEqual({ save, earned: [] })
  })

  it('a run that earns nothing gives the same save back', () => {
    const before = emptySave()
    expect(withAchievements(before, LOSS).save).toBe(before)
  })
})

describe('settling a run', () => {
  it('saves the achievements it earned and says which', () => {
    const storage = memoryStorage()
    const first = settleRun(storage, { ...WIN, hitsTaken: 0 }, 'street')
    // The street's first win also lists its coin achievement.
    expect(first.earned).toEqual(['untouched', 'won-street'])
    expect(loadSave(storage).achievements).toEqual(['untouched', 'won-street'])
    expect(settleRun(storage, LOSS, 'street').earned).toEqual([])
    // The run that takes the lifetime kills over the line earns the total (with the kills the
    // two runs before it had, so it doesn't also reach the one-run kills feat).
    const crossing = settleRun(storage, { ...LOSS, kills: ACHIEVEMENT_TOTAL_KILLS - WIN.kills - LOSS.kills }, 'street')
    expect(crossing.earned).toEqual(['silencer'])
    expect(loadSave(storage).achievements).toEqual(['untouched', 'won-street', 'silencer'])
  })
})

describe('the starting weapon', () => {
  it('a new save starts with the card, and only the card is open', () => {
    expect(openStartWeapons(emptySave())).toEqual(['card'])
    expect(startWeaponFor(emptySave())).toBe('card')
  })

  it('each achievement opens its weapon', () => {
    const save = { ...emptySave(), achievements: ['untouched', 'triple-evolution'] }
    expect(openStartWeapons(save)).toEqual(['card', 'slipper', 'var'])
  })

  it('a picked weapon that isn’t open (a hand-edited or newer save) starts with the card', () => {
    expect(startWeaponFor({ ...emptySave(), startWeapon: 'var' })).toBe('card')
    expect(startWeaponFor({ ...emptySave(), startWeapon: 'var', achievements: ['untouched'] })).toBe('var')
  })

  it('a run starts holding the picked weapon alone', () => {
    const config = withStartWeapon(RUN_CONFIG, 'whistle')
    expect(config.startWeapons).toEqual(['whistle'])
    expect(createRun(1, config).weapons.map((w) => w.id)).toEqual(['whistle'])
    expect(withStartWeapon(RUN_CONFIG, 'card')).toBe(RUN_CONFIG)
  })

  it('choosing a locked weapon is refused; an open one is kept', () => {
    expect(chooseStartWeapon(emptySave(), 'steam')).toEqual({ ok: false, reason: 'locked' })
    const open: Save = { ...emptySave(), achievements: ['boss-hunter'] }
    const chosen = chooseStartWeapon(open, 'steam')
    expect(chosen.ok && chosen.save.startWeapon).toBe('steam')
    const same = chooseStartWeapon(open, 'card')
    expect(same.ok && same.save).toBe(open)
  })

  it('pickStartWeapon saves an open pick, and a refused one changes nothing', () => {
    const storage = memoryStorage()
    settleRun(storage, { ...WIN, hitsTaken: 0 }, 'street')
    expect(pickStartWeapon(storage, 'var').ok).toBe(true)
    expect(loadSave(storage).startWeapon).toBe('var')

    const locked = pickStartWeapon(storage, 'steam')
    expect(locked).toMatchObject({ ok: false, reason: 'locked' })
    expect(loadSave(storage).startWeapon).toBe('var')

    const newer = JSON.stringify({ ...emptySave(), version: 99, achievements: ['untouched'] })
    const blocked = memoryStorage({ [SAVE_KEY]: newer })
    expect(pickStartWeapon(blocked, 'var')).toMatchObject({ ok: false, reason: 'unsaved' })
    expect(blocked.data.get(SAVE_KEY)).toBe(newer)
  })
})

describe('startWeaponsView', () => {
  it('a new save: the card open and picked, the rest locked with what opens each', () => {
    const view = startWeaponsView(emptySave())
    expect(view.chosen).toBe('card')
    expect(view.rows.map((r) => r.id)).toEqual(startWeaponIds())
    const [card, ...locked] = view.rows
    expect(card).toMatchObject({ open: true, chosen: true, achievement: null, needs: null, progress: null })
    expect(card.name).toBe(CONTENT.cards.weapons.card.name)
    for (const row of locked) {
      const a = achievementFor(row.id)!
      expect(row).toMatchObject({ open: false, chosen: false, achievement: CONTENT.achievements[a.id].name, needs: needsLine(a) })
    }
    expect(view.rows.find((r) => r.id === 'whistle')!.progress).toBe(`0 / ${ACHIEVEMENT_TOTAL_KILLS}`)
    expect(view.rows.find((r) => r.id === 'var')!.progress).toBeNull()
  })

  it('shows a total’s progress and the weapon picked once open', () => {
    const save: Save = {
      ...emptySave(),
      achievements: ['untouched'],
      startWeapon: 'var',
      stats: { ...EMPTY_STATS, kills: 1240 },
    }
    const view = startWeaponsView(save)
    expect(view.chosen).toBe('var')
    expect(view.rows.find((r) => r.id === 'var')).toMatchObject({ open: true, chosen: true, needs: null })
    expect(view.rows.find((r) => r.id === 'card')).toMatchObject({ open: true, chosen: false })
    expect(view.rows.find((r) => r.id === 'whistle')!.progress).toBe(`1240 / ${ACHIEVEMENT_TOTAL_KILLS}`)
  })
})
