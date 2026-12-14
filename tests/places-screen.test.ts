import { describe, expect, it } from 'vitest'
import { CONTENT, type PlaceText } from '../src/content.ts'
import type { PlaceId } from '../src/game/types.ts'
import { emptySave } from '../src/progress/save.ts'
import { lockLine, placesView } from '../src/ui/places.ts'

const WORDS: Record<PlaceId, PlaceText> = {
  street: { name: 'רחוב', text: 'שורה', in: 'ברחוב', beats: 'ניצח' },
  hall: { name: 'אולם', text: 'שורה', in: 'באולם', beats: 'ניצח' },
  base: { name: 'בסיס', text: 'שורה', in: 'בבסיס', beats: 'ניצח' },
  beach: { name: 'חוף', text: 'שורה', in: 'בחוף', beats: 'ניצח' },
  stadium: { name: 'אצטדיון', text: 'שורה', in: 'באצטדיון', beats: 'ניצח' },
}

describe('placesView', () => {
  it('a new save: the street open, the rest locked with what opens each', () => {
    const view = placesView(emptySave())
    expect(view.rows.map((r) => r.id)).toEqual(['street', 'hall', 'base', 'beach'])
    const [street, hall, base, beach] = view.rows
    expect(street).toMatchObject({ open: true, won: false, lock: null, name: CONTENT.places.street.name })
    expect(hall).toMatchObject({ open: false, won: false, name: CONTENT.places.hall.name })
    expect(hall.lock).toBe(lockLine('street'))
    expect(hall.lock).toContain(CONTENT.places.street.in)
    expect(base).toMatchObject({ open: false, won: false, lock: lockLine('hall'), name: CONTENT.places.base.name })
    expect(beach).toMatchObject({ open: false, won: false, lock: lockLine('base'), name: CONTENT.places.beach.name })
  })

  it('after winning the street: the hall opens too, the street marked won', () => {
    const view = placesView({ placesWon: ['street'] })
    expect(view.rows.map((r) => [r.id, r.open, r.won, r.lock])).toEqual([
      ['street', true, true, null],
      ['hall', true, false, null],
      ['base', false, false, lockLine('hall')],
      ['beach', false, false, lockLine('base')],
    ])
  })

  it('after winning the street, the hall and the base: every place open', () => {
    const view = placesView({ placesWon: ['street', 'hall', 'base'] })
    expect(view.rows.map((r) => [r.id, r.open, r.won])).toEqual([
      ['street', true, true],
      ['hall', true, true],
      ['base', true, true],
      ['beach', true, false],
    ])
    expect(placesView({ placesWon: ['street', 'hall', 'base'] }, 'beach').current).toBe('beach')
  })

  it('marks the place last played only while it is open', () => {
    expect(placesView(emptySave(), 'street').current).toBe('street')
    expect(placesView(emptySave(), 'hall').current).toBeNull()
    expect(placesView({ placesWon: ['street'] }, 'hall').current).toBe('hall')
    expect(placesView(emptySave()).current).toBeNull()
  })

  it('uses the words it is given', () => {
    const view = placesView(emptySave(), null, ['street', 'hall'], WORDS)
    expect(view.rows[0].name).toBe('רחוב')
    expect(view.rows[1].lock).toBe('נפתח אחרי ניצחון ברחוב')
  })
})
