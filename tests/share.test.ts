import { describe, expect, it } from 'vitest'
import type { PlaceText } from '../src/content.ts'
import type { EvolvedWeaponId, PlaceId } from '../src/game/types.ts'
import {
  share,
  shareLabel,
  shareNote,
  shareResultOf,
  shareRoute,
  shareText,
  siteUrl,
  type ShareContent,
  type ShareResult,
  type ShareWords,
  type Sharer,
} from '../src/share.ts'

const URL_ = 'https://example.github.io/hagy/'

const place = (name: string, inside: string, beats: string): PlaceText => ({ name, text: '', in: inside, beats })
const WORDS: ShareWords = {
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

const RUN = {
  won: false,
  place: 'street' as PlaceId,
  extra: false,
  elapsed: 272_900,
  level: 9,
  weapons: ['card', 'whistle'] as const,
}

/** No two numbers with only spaces or signs between them: right-to-left text would run them together. */
const NUMBERS_APART = /\d[\s\p{P}\p{S}]*\s[\s\p{P}\p{S}]*\d/u

function fakeSharer(opts: {
  share?: () => Promise<void>
  canShare?: (data: ShareData) => boolean
  copy?: () => Promise<void>
}): Sharer & { shared: ShareData[]; copied: string[] } {
  const shared: ShareData[] = []
  const copied: string[] = []
  return {
    shared,
    copied,
    share: opts.share
      ? (data) => {
          shared.push(data)
          return opts.share!()
        }
      : undefined,
    canShare: opts.canShare,
    clipboard: opts.copy
      ? {
          writeText: (text) => {
            copied.push(text)
            return opts.copy!()
          },
        }
      : undefined,
  }
}

const named = (name: string): Error => Object.assign(new Error(name), { name })
const card = new File(['png'], 'hagy-result.png', { type: 'image/png' })
const withCard: ShareContent = { text: 'hi', file: card }
const textOnly: ShareContent = { text: 'hi', file: null }
const acceptsFiles = (data: ShareData) => (data.files?.length ?? 0) > 0

describe('shareResultOf', () => {
  it('tells a loss, a win and extra time apart, keeping only the evolved forms in held order', () => {
    expect(shareResultOf(RUN, null, WORDS)).toEqual({ kind: 'loss', place: 'street', time: 272_900, level: 9, evolved: [] })
    const won = shareResultOf(
      { ...RUN, won: true, place: 'hall', weapons: ['sauna', 'card', 'red-card'] },
      null,
      WORDS,
    )
    expect(won).toEqual({ kind: 'win', place: 'hall', time: 272_900, level: 9, evolved: ['sauna', 'red-card'] })
  })

  it('marks an extra-time run as a record only when the settled record says so', () => {
    const extra = { ...RUN, extra: true, place: 'beach' as PlaceId }
    expect(shareResultOf(extra, { best: 272_900, record: true }, WORDS)).toMatchObject({ kind: 'extra', record: true })
    expect(shareResultOf(extra, { best: 400_000, record: false }, WORDS)).toMatchObject({ kind: 'extra', record: false })
    expect(shareResultOf(extra, null, WORDS)).toMatchObject({ kind: 'extra', record: false })
  })

  it('counts his level from 1, whole', () => {
    expect(shareResultOf({ ...RUN, level: 0 }, null, WORDS).level).toBe(1)
    expect(shareResultOf({ ...RUN, level: 4.7 }, null, WORDS).level).toBe(4)
  })
})

describe('shareText', () => {
  const result = (over: Partial<ShareResult>): ShareResult =>
    ({ kind: 'loss', place: 'street', time: 272_900, level: 9, evolved: [], ...over }) as ShareResult

  it('tells a loss in the place\'s words, with the time and level, then the link', () => {
    expect(shareText(result({ place: 'hall' }), URL_, WORDS)).toBe(
      `האולם ניצח הפעם: החזקתי 4:32 עם חאגאי והגעתי לרמה 9. מי יחזיק יותר?\n${URL_}`,
    )
  })

  it('tells a win with the evolved forms', () => {
    expect(shareText(result({ kind: 'win', time: 455_000, level: 22, evolved: ['red-card'] }), URL_, WORDS)).toBe(
      `ניצחתי את כולם ברחוב עם חאגאי: החזקתי 7:35 והגעתי לרמה 22, עם אדום. מי עוד מצליח?\n${URL_}`,
    )
    expect(
      shareText(result({ kind: 'win', evolved: ['red-card', 'sauna', 'final-whistle'] }), URL_, WORDS).split('\n')[0],
    ).toContain(', עם אדום, סאונה וסיום.')
  })

  it('tells extra time by its time, and a new best', () => {
    const extra = (record: boolean): ShareResult => ({
      kind: 'extra',
      place: 'beach',
      time: 735_000,
      level: 31,
      evolved: [],
      record,
    })
    expect(shareText(extra(false), URL_, WORDS)).toBe(`החזקתי 12:15 בתוספת הזמן בחוף עם חאגאי והגעתי לרמה 31\n${URL_}`)
    expect(shareText(extra(true), URL_, WORDS)).toBe(
      `שיא חדש! החזקתי 12:15 בתוספת הזמן בחוף עם חאגאי והגעתי לרמה 31\n${URL_}`,
    )
  })

  it('falls back to the street for an unknown place', () => {
    expect(shareText(result({ place: 'moon' as PlaceId }), URL_, WORDS)).toMatch(/^הרחוב ניצח/)
  })

  it('starts with Hebrew and keeps every two numbers apart with words', () => {
    const results: ShareResult[] = [
      result({ time: 0, level: 1 }),
      result({ kind: 'win', time: 420_000, level: 18, evolved: ['sauna', 'all-angles'] }),
      { kind: 'extra', place: 'base', time: 0, level: 1, evolved: [], record: true },
      { kind: 'extra', place: 'hall', time: 61_000, level: 7, evolved: ['red-card'], record: false },
    ]
    for (const r of results) {
      const [line, link] = shareText(r, URL_, WORDS).split('\n')
      expect(line).toMatch(/^[֐-׿]/)
      expect(line).not.toMatch(NUMBERS_APART)
      expect(link).toBe(URL_)
    }
  })

  it('reads the game\'s own words by default', () => {
    const [line] = shareText(shareResultOf({ ...RUN, place: 'hall' }), URL_).split('\n')
    expect(line).toMatch(/^[֐-׿]/)
    expect(line).not.toMatch(NUMBERS_APART)
  })
})

describe('siteUrl', () => {
  it('joins the origin and an absolute base', () => {
    expect(siteUrl('https://example.github.io', '/hagy/')).toBe(URL_)
    expect(siteUrl('http://localhost:5173', '/')).toBe('http://localhost:5173/')
  })

  it('resolves a relative base against the origin', () => {
    expect(siteUrl('https://example.github.io', './')).toBe('https://example.github.io/')
  })
})

describe('shareRoute', () => {
  const sheet = fakeSharer({ share: async () => {}, canShare: acceptsFiles })

  it('shares the image on a touch device whose share sheet takes the file', () => {
    expect(shareRoute(withCard, true, sheet)).toBe('image')
  })

  it('copies the text with a mouse or trackpad, even where files could be shared', () => {
    expect(shareRoute(withCard, false, sheet)).toBe('text')
  })

  it('copies the text while the card is still being drawn', () => {
    expect(shareRoute(textOnly, true, sheet)).toBe('text')
  })

  it('copies the text when the share sheet refuses files, or there is none', () => {
    expect(shareRoute(withCard, true, fakeSharer({ share: async () => {}, canShare: () => false }))).toBe('text')
    expect(shareRoute(withCard, true, fakeSharer({ share: async () => {} }))).toBe('text')
    expect(shareRoute(withCard, true, fakeSharer({ canShare: acceptsFiles }))).toBe('text')
    expect(shareRoute(withCard, true, undefined)).toBe('text')
  })

  it('copies the text when canShare throws', () => {
    const throwing = fakeSharer({
      share: async () => {},
      canShare: () => {
        throw new TypeError('bad data')
      },
    })
    expect(shareRoute(withCard, true, throwing)).toBe('text')
  })
})

describe('share', () => {
  it('sends the card and the text line through the share sheet', async () => {
    const sharer = fakeSharer({ share: async () => {}, canShare: acceptsFiles, copy: async () => {} })
    expect(await share(withCard, true, sharer)).toBe('shared')
    expect(sharer.shared).toEqual([{ files: [card], text: 'hi' }])
    expect(sharer.copied).toEqual([])
  })

  it('does nothing more when the user cancels the sheet', async () => {
    const sharer = fakeSharer({
      share: () => Promise.reject(named('AbortError')),
      canShare: acceptsFiles,
      copy: async () => {},
    })
    expect(await share(withCard, true, sharer)).toBe('cancelled')
    expect(sharer.copied).toEqual([])
  })

  it('copies the text line when the image share fails otherwise', async () => {
    const sharer = fakeSharer({
      share: () => Promise.reject(named('NotAllowedError')),
      canShare: acceptsFiles,
      copy: async () => {},
    })
    expect(await share(withCard, true, sharer)).toBe('copied')
    expect(sharer.copied).toEqual(['hi'])
  })

  it('copies the text line on the text route without opening the share sheet', async () => {
    const sharer = fakeSharer({ share: async () => {}, canShare: acceptsFiles, copy: async () => {} })
    expect(await share(withCard, false, sharer)).toBe('copied')
    expect(await share(textOnly, true, sharer)).toBe('copied')
    expect(sharer.shared).toEqual([])
    expect(sharer.copied).toEqual(['hi', 'hi'])
  })

  it('reports failure when neither works, without throwing', async () => {
    expect(await share(textOnly, false, fakeSharer({ copy: () => Promise.reject(new Error('denied')) }))).toBe(
      'failed',
    )
    const broken = fakeSharer({ share: () => Promise.reject(named('DataError')), canShare: acceptsFiles })
    expect(await share(withCard, true, broken)).toBe('failed')
    expect(await share(textOnly, true, {})).toBe('failed')
    expect(await share(textOnly, true, undefined)).toBe('failed')
  })
})

describe('shareLabel and shareNote', () => {
  it('names the button by what it does', () => {
    expect(shareLabel(true)).toBe('שתפו')
    expect(shareLabel(false)).toBe('העתיקו את התוצאה')
  })

  it('notes a copy or a failure, and nothing after the share sheet', () => {
    expect(shareNote('copied')).toContain('הועתק')
    expect(shareNote('failed')).not.toBe('')
    expect(shareNote('shared')).toBe('')
    expect(shareNote('cancelled')).toBe('')
  })
})
