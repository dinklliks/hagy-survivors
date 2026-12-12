import { describe, expect, it } from 'vitest'
import { CONTENT, type PlaceText } from '../src/content.ts'
import type { PlaceId } from '../src/game/types.ts'
import { emptySave } from '../src/progress/save.ts'
import { lockLine, placesView } from '../src/ui/places.ts'

const WORDS: Record<PlaceId, PlaceText> = {
  street: { name: 'רחוב', text: 'שורה', in: 'ברחוב' },
  hall: { name: 'אולם', text: 'שורה', in: 'באולם' },
}

describe('placesView', () => {
  it('a new save: the street open, the hall locked with what opens it', () => {
    const view = placesView(emptySave())
    expect(view.rows.map((r) => r.id)).toEqual(['street', 'hall'])
    const [street, hall] = view.rows
    expect(street).toMatchObject({ open: true, won: false, lock: null, name: CONTENT.places.street.name })
    expect(hall).toMatchObject({ open: false, won: false, name: CONTENT.places.hall.name })
    expect(hall.lock).toBe(lockLine('street'))
    expect(hall.lock).toContain(CONTENT.places.street.in)
  })

  it('after winning the street: both open, the street marked won', () => {
    const view = placesView({ placesWon: ['street'] })
    expect(view.rows.map((r) => [r.id, r.open, r.won, r.lock])).toEqual([
      ['street', true, true, null],
      ['hall', true, false, null],
    ])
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
