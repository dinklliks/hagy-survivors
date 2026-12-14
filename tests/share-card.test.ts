import { describe, expect, it } from 'vitest'
import type { PlaceText } from '../src/content.ts'
import { HAGY_MOOD_LEVELS } from '../src/game/tuning.ts'
import type { EvolvedWeaponId, PlaceId } from '../src/game/types.ts'
import { CARD_HEADING, cardAddress, cardView, weaponRows, type CardResult, type CardWords } from '../src/render/share-card.ts'

const URL_ = 'https://example.github.io/hagy/'

const place = (name: string, inside: string, beats: string): PlaceText => ({ name, text: '', in: inside, beats })
const WORDS: CardWords = {
  places: {
    street: place('הרחוב', 'ברחוב', 'הרחוב ניצח'),
    hall: place('האולם', 'באולם', 'האולם ניצח'),
    base: place('הבסיס', 'בבסיס', 'הבסיס ניצח'),
    beach: place('החוף', 'בחוף', 'החוף ניצח'),
    stadium: place('האצטדיון', 'באצטדיון', 'היציע ניצח'),
  } satisfies Record<PlaceId, PlaceText>,
  evolved: {
    'red-card': { name: 'אדום' },
    'final-whistle': { name: 'סיום' },
    sauna: { name: 'סאונה' },
    'slipper-storm': { name: 'סופה' },
    'all-angles': { name: 'זוויות' },
    'offside-line': { name: 'נבדל' },
    'penalty-kick': { name: 'פנדל' },
    'injury-time': { name: 'זמן פציעות' },
    'full-rulebook': { name: 'ספר החוקים המלא' },
    'endless-var': { name: 'אינסופי' },
  } satisfies Record<EvolvedWeaponId, { name: string }>,
}

const LOSS: CardResult = {
  won: false,
  place: 'street',
  extra: false,
  elapsed: 272_900,
  level: 1,
  weapons: ['card'],
}

describe('cardAddress', () => {
  it('drops the scheme and the trailing slash', () => {
    expect(cardAddress(URL_)).toBe('example.github.io/hagy')
    expect(cardAddress('https://example.site/')).toBe('example.site')
  })
})

describe('cardView', () => {
  it('shows a loss in the place\'s words, with its time and level', () => {
    const view = cardView({ ...LOSS, place: 'hall', level: 4 }, URL_, null, WORDS)
    expect(view).toEqual({
      heading: CARD_HEADING,
      title: 'האולם ניצח',
      subtitle: 'האולם',
      big: '4:32',
      bigLabel: 'החזיק באולם עד רמה 4',
      weapons: [],
      mood: 'annoyed',
      face: 'hagy',
      golden: false,
      address: 'example.github.io/hagy',
    })
  })

  it('shows a win in gold, with the evolved forms in the order he held them', () => {
    const view = cardView(
      { ...LOSS, won: true, elapsed: 455_000, level: 22, weapons: ['whistle', 'red-card', 'steam', 'sauna'] },
      URL_,
      null,
      WORDS,
    )
    expect(view).toMatchObject({
      title: 'חאגאי ניצח!',
      subtitle: 'הרחוב',
      big: '7:35',
      bigLabel: 'ניצח ברחוב ברמה 22',
      weapons: ['אדום', 'סאונה'],
      golden: true,
    })
  })

  it('draws his face at his final anger level, never the Hagy Mode face', () => {
    const { annoyed, angry, furious } = HAGY_MOOD_LEVELS
    const mood = (level: number) => cardView({ ...LOSS, level }, URL_, null, WORDS).mood
    expect(mood(1)).toBe('calm')
    expect(mood(annoyed)).toBe('annoyed')
    expect(mood(angry)).toBe('angry')
    expect(mood(furious)).toBe('furious')
    expect(mood(99)).toBe('furious')
  })

  it('shows extra time by its place, and a new record in gold', () => {
    const extra = { ...LOSS, place: 'beach' as const, extra: true, elapsed: 615_000, level: 30 }
    const plain = cardView(extra, URL_, { best: 700_000, record: false }, WORDS)
    expect(plain).toMatchObject({
      title: 'החוף ניצח',
      subtitle: 'תוספת זמן בחוף',
      big: '10:15',
      bigLabel: 'החזיק בתוספת הזמן עד רמה 30',
      golden: false,
    })
    const best = cardView(extra, URL_, { best: 615_000, record: true }, WORDS)
    expect(best).toMatchObject({ title: 'שיא חדש!', golden: true })
  })

  it('uses the game\'s own words by default', () => {
    const view = cardView({ ...LOSS, won: true, weapons: ['red-card'] }, URL_)
    expect(view.title).toBe('חאגאי ניצח!')
    expect(view.weapons).toEqual(['כרטיס אדום'])
  })

  it('keeps every number on a line with Hebrew words, never two numbers side by side', () => {
    const view = cardView({ ...LOSS, level: 12 }, URL_, null, WORDS)
    expect(view.big).toMatch(/^\d+:\d\d$/)
    expect(view.bigLabel).toMatch(/[א-ת]/)
    expect(view.bigLabel.match(/\d+/g)).toHaveLength(1)
  })
})

describe('weaponRows', () => {
  it('splits the names into lines of at most three', () => {
    expect(weaponRows([])).toEqual([])
    expect(weaponRows(['a', 'b', 'c'])).toEqual([['a', 'b', 'c']])
    expect(weaponRows(['a', 'b', 'c', 'd', 'e'])).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e'],
    ])
  })
})
