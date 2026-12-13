import { describe, expect, it } from 'vitest'
import { CONTENT } from '../src/content.ts'
import { ENEMY_KINDS, HAGY_MOOD_LEVELS } from '../src/game/tuning.ts'
import type { ShouterKindId } from '../src/game/types.ts'
import {
  MOOD_EFFECTS,
  loadPhoto,
  moodFor,
  photoUrl,
  type Mood,
  type PhotoImage,
} from '../src/render/hagy-face.ts'

describe('moodFor', () => {
  const { annoyed, angry, furious } = HAGY_MOOD_LEVELS

  it('is calm at the start of a run', () => {
    expect(moodFor({ level: 1, raging: false })).toBe('calm')
  })

  it('gets angrier at each threshold, and not a level before', () => {
    expect(moodFor({ level: annoyed - 1, raging: false })).toBe('calm')
    expect(moodFor({ level: annoyed, raging: false })).toBe('annoyed')
    expect(moodFor({ level: angry - 1, raging: false })).toBe('annoyed')
    expect(moodFor({ level: angry, raging: false })).toBe('angry')
    expect(moodFor({ level: furious - 1, raging: false })).toBe('angry')
    expect(moodFor({ level: furious, raging: false })).toBe('furious')
    expect(moodFor({ level: 99, raging: false })).toBe('furious')
  })

  it('shows the rage face in Hagy Mode at any level', () => {
    for (const level of [1, annoyed, angry, furious, 99]) expect(moodFor({ level, raging: true })).toBe('rage')
  })

  it('has its thresholds in order, above the first level', () => {
    expect(annoyed).toBeGreaterThan(1)
    expect(angry).toBeGreaterThan(annoyed)
    expect(furious).toBeGreaterThan(angry)
  })

  it('takes its own thresholds', () => {
    const levels = { annoyed: 2, angry: 3, furious: 4 }
    expect(moodFor({ level: 2, raging: false }, levels)).toBe('annoyed')
    expect(moodFor({ level: 3, raging: false }, levels)).toBe('angry')
    expect(moodFor({ level: 4, raging: false }, levels)).toBe('furious')
  })
})

describe('MOOD_EFFECTS', () => {
  const order: Mood[] = ['calm', 'annoyed', 'angry', 'furious', 'rage']

  it('shows nothing extra when calm', () => {
    expect(MOOD_EFFECTS.calm).toEqual([])
  })

  it('adds the plan\'s layers: brows, then red, then steam, then the squint', () => {
    expect([...MOOD_EFFECTS.annoyed].sort()).toEqual(['browsAngry'])
    expect([...MOOD_EFFECTS.angry].sort()).toEqual(['browsAngry', 'red'])
    expect([...MOOD_EFFECTS.furious].sort()).toEqual(['browsAngry', 'red', 'steam'])
    expect([...MOOD_EFFECTS.rage].sort()).toEqual(['browsAngry', 'red', 'squint', 'steam'])
  })

  it('keeps every layer of the mood before and adds at least one, so each mood looks different', () => {
    for (let i = 1; i < order.length; i++) {
      const before = MOOD_EFFECTS[order[i - 1]]
      const now = MOOD_EFFECTS[order[i]]
      expect(now).toEqual(expect.arrayContaining([...before]))
      expect(now.length).toBeGreaterThan(before.length)
    }
  })
})

describe('photoUrl', () => {
  it('draws the face when there is no photo path', () => {
    expect(photoUrl(null, '/')).toBeNull()
    expect(photoUrl('', '/')).toBeNull()
    expect(photoUrl('   ', '/')).toBeNull()
  })

  it('puts a public/ path under the base path', () => {
    expect(photoUrl('img/hagy.png', '/')).toBe('/img/hagy.png')
    expect(photoUrl('/img/hagy.png', '/hagy-survivors/')).toBe('/hagy-survivors/img/hagy.png')
    expect(photoUrl('img/hagy.png', '/hagy-survivors')).toBe('/hagy-survivors/img/hagy.png')
    expect(photoUrl('  img/hagy.png  ', '/')).toBe('/img/hagy.png')
  })

  it('keeps a full URL as it is', () => {
    expect(photoUrl('https://example.com/h.png', '/x/')).toBe('https://example.com/h.png')
    expect(photoUrl('//example.com/h.png', '/x/')).toBe('//example.com/h.png')
    expect(photoUrl('data:image/png;base64,AAAA', '/x/')).toBe('data:image/png;base64,AAAA')
  })
})

describe('content.ts', () => {
  const isPath = (p: string | null) => p === null || /^[^/].*\.\w+$/.test(p.trim())

  it('has no Hagy photo or a relative path under public/', () => {
    expect(isPath(CONTENT.hagyPhoto)).toBe(true)
  })

  /** Every picture under public/, as a data URL (keyed `../public/<path>`), so a test can see its size. */
  const pictures = import.meta.glob<string>('../public/**/*.{jpg,jpeg,png,webp,avif,gif}', {
    query: '?inline',
    import: 'default',
    eager: true,
  })
  const named = [CONTENT.hagyPhoto, ...CONTENT.bosses.map((b) => b.photo)]
    .map((p) => p?.trim().replace(/^\/+/, '') ?? '')
    .filter((p) => p !== '' && !/^(?:[a-z]+:)?\/\//i.test(p) && !p.startsWith('data:'))
  const bytes = (dataUrl: string) => {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
    return (b64.length * 3) / 4 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)
  }

  it('names only face photos that are in public/', () => {
    for (const path of named) expect(Object.keys(pictures)).toContain(`../public/${path}`)
  })

  it('keeps each face photo under 60 KB', () => {
    for (const path of named) {
      const picture = pictures[`../public/${path}`]
      expect(picture).toBeDefined()
      expect(bytes(picture)).toBeGreaterThan(0)
      expect(bytes(picture)).toBeLessThan(60 * 1024)
    }
  })

  it('has the mini-boss and The Choir, each with a name, a unique id and no photo or a relative path', () => {
    const ids = CONTENT.bosses.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['mini-boss', 'choir']))
    expect(new Set(ids).size).toBe(ids.length)
    for (const b of CONTENT.bosses) {
      expect(b.id.trim()).not.toBe('')
      expect(b.name.trim()).not.toBe('')
      expect(isPath(b.photo)).toBe(true)
    }
  })

  it('names every kind of shouter, none blank', () => {
    for (const kind of ENEMY_KINDS) {
      if (!kind.boss && !kind.fixed) expect(CONTENT.crowdNames[kind.id as ShouterKindId]?.trim()).toBeTruthy()
    }
  })

  it('has a face and a name for every boss kind (its id is the kind’s)', () => {
    for (const kind of ENEMY_KINDS) {
      if (kind.boss) expect(CONTENT.bosses.find((b) => b.id === kind.id)?.name.trim()).toBeTruthy()
    }
  })
})

/** An image whose load result the test decides. */
function fakeImage() {
  const listeners: Record<string, (() => void)[]> = { load: [], error: [] }
  const img = {
    src: '',
    naturalWidth: 0,
    addEventListener(type: 'load' | 'error', listener: () => void) {
      listeners[type].push(listener)
    },
    fire(type: 'load' | 'error') {
      for (const l of listeners[type]) l()
    },
  }
  return img satisfies PhotoImage
}

describe('loadPhoto', () => {
  function start() {
    const img = fakeImage()
    const results: boolean[] = []
    loadPhoto(img, '/img/hagy.png', (ok) => results.push(ok))
    return { img, results }
  }

  it('sets the source and reports a picture that loaded', () => {
    const { img, results } = start()
    expect(img.src).toBe('/img/hagy.png')
    expect(results).toEqual([])
    img.naturalWidth = 400
    img.fire('load')
    expect(results).toEqual([true])
  })

  it('falls back when the file is missing or broken', () => {
    const { img, results } = start()
    img.fire('error')
    expect(results).toEqual([false])
  })

  it('falls back when it "loads" with no picture in it', () => {
    const { img, results } = start()
    img.fire('load')
    expect(results).toEqual([false])
  })

  it('answers only once', () => {
    const { img, results } = start()
    img.naturalWidth = 400
    img.fire('load')
    img.fire('error')
    img.fire('load')
    expect(results).toEqual([true])
  })
})
