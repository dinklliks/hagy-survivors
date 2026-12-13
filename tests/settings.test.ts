import { describe, expect, it } from 'vitest'
import { emptySave } from '../src/progress/save.ts'
import { decodeSave } from '../src/progress/savecode.ts'
import { ADDRESS_NOTE, copyNote, copyText, restoreNote, settingsView } from '../src/ui/settings.ts'

describe('settingsView', () => {
  it('shows the save code for the save, the mute setting and the note', () => {
    const save = { ...emptySave(), coins: 70, runs: 3 }
    const view = settingsView(save, true, copyNote(true))
    expect(decodeSave(view.code)).toEqual({ ok: true, save })
    expect(view.muted).toBe(true)
    expect(view.note).toEqual(copyNote(true))
    expect(settingsView(save, false).note).toBeNull()
  })
})

describe('the notes', () => {
  it('a restore that went through is good news', () => {
    expect(restoreNote({ ok: true, save: emptySave() }).tone).toBe('ok')
  })

  it('each refusal has its own words, all saying nothing changed', () => {
    const notes = (['broken', 'newer', 'unsaved'] as const).map((reason) => restoreNote({ ok: false, reason }))
    for (const note of notes) {
      expect(note.tone).toBe('error')
      expect(note.text).toContain('שום דבר לא השתנה')
    }
    expect(new Set(notes.map((n) => n.text)).size).toBe(3)
    expect(notes[0].text).toContain('לא של המשחק')
    expect(notes[1].text).toContain('עדכנו')
  })

  it('copying says whether it worked', () => {
    expect(copyNote(true).tone).toBe('ok')
    expect(copyNote(false).tone).toBe('error')
  })

  it('warns that the preview and the final address keep separate progress', () => {
    expect(ADDRESS_NOTE).toContain('גרסת הניסיון')
    expect(ADDRESS_NOTE).toContain('הכתובת הסופית')
    expect(ADDRESS_NOTE).toContain('קוד שמירה')
  })
})

describe('copyText', () => {
  it('writes the text to the clipboard', async () => {
    const written: string[] = []
    const ok = await copyText('HSV1.abc.000000', { writeText: async (t: string) => void written.push(t) })
    expect(ok).toBe(true)
    expect(written).toEqual(['HSV1.abc.000000'])
  })

  it('is false without a clipboard or when it refuses, and never throws', async () => {
    expect(await copyText('x', undefined)).toBe(false)
    expect(await copyText('x', { writeText: () => Promise.reject(new Error('denied')) })).toBe(false)
    expect(
      await copyText('x', {
        writeText: () => {
          throw new Error('sync')
        },
      }),
    ).toBe(false)
  })
})
