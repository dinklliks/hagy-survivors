import { describe, expect, it } from 'vitest'
import { SAVE_KEY, SAVE_VERSION, emptySave, loadSave, writeSave } from '../src/progress/save.ts'
import type { Migration, Save } from '../src/progress/save.ts'
import { CODE_PREFIX, checksum, decodeSave, encodeSave, restoreSave } from '../src/progress/savecode.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

const FULL: Save = {
  version: SAVE_VERSION,
  coins: 1240,
  upgrades: { health: 3, speed: 1, revive: 1 },
  placesWon: ['street', 'hall'],
  bestExtra: { street: 185_000 },
  achievements: ['untouched', 'silencer'],
  startWeapon: 'whistle',
  stats: { kills: 4210, hitsTaken: 88, evolutions: 7, bossesBeaten: 9, wins: 2, timePlayed: 3_400_000, bestLevel: 31 },
  runs: 17,
  openedChest: true,
  daily: { tried: '2026-12-12', streak: 4, last: '2026-12-12' },
  character: 'linesman',
  characters: ['linesman'],
  placeLevels: { street: 2 },
  hat: 'crown',
  seen: ['shouter:street:kid', 'shouter:street:scooter', 'weapon:card', 'weapon:whistle', 'evolution:red-card', 'food:falafel', 'boss:mini-boss', 'character:hagy'],
}

/** A code made by hand: `head` signed with the real checksum. */
function signed(head: string): string {
  return `${head}.${checksum(head)}`
}

function base64url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('encodeSave / decodeSave', () => {
  it('a code brings the same save back', () => {
    const code = encodeSave(FULL)
    expect(decodeSave(code)).toEqual({ ok: true, save: FULL })
  })

  it('an empty save makes a short code that reads back empty', () => {
    const code = encodeSave(emptySave())
    expect(decodeSave(code)).toEqual({ ok: true, save: emptySave() })
    expect(code.length).toBeLessThan(70)
  })

  it('a full save is still one short line', () => {
    const code = encodeSave(FULL)
    expect(code).not.toMatch(/\s/)
    expect(code.length).toBeLessThan(1000)
  })

  it('starts with the game and the save version, and ends with a checksum', () => {
    const code = encodeSave(FULL)
    expect(code.startsWith(`${CODE_PREFIX}${SAVE_VERSION}.`)).toBe(true)
    const parts = code.split('.')
    expect(parts).toHaveLength(3)
    expect(parts[1]).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(parts[2]).toBe(checksum(`${parts[0]}.${parts[1]}`))
  })

  it('leaves empty fields out of the code', () => {
    const save: Save = { ...emptySave(), coins: 5 }
    const payload = encodeSave(save).split('.')[1]
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (payload.length % 4)) % 4))
    expect(JSON.parse(json)).toEqual({ coins: 5, startWeapon: 'card', character: 'hagy' })
  })

  it('reads a code pasted with spaces and line breaks around and inside it', () => {
    const code = encodeSave(FULL)
    const wrapped = `  ${code.slice(0, 20)}\n${code.slice(20, 50)} ${code.slice(50)}\n`
    expect(decodeSave(wrapped)).toEqual({ ok: true, save: FULL })
  })

  it('a code that is cut, mistyped or empty is broken', () => {
    const code = encodeSave(FULL)
    expect(decodeSave('')).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(code.slice(0, -1))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(code.slice(0, 30) + code.slice(31))).toEqual({ ok: false, reason: 'broken' })
    const i = 12
    const swapped = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)
    expect(decodeSave(swapped)).toEqual({ ok: false, reason: 'broken' })
  })

  it("another game's code, or random text, is broken", () => {
    const code = encodeSave(FULL)
    expect(decodeSave(code.replace(CODE_PREFIX, 'XYZ'))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(signed(`XYZ1.${base64url('{"coins":5}')}`))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave('hello there')).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave('https://example.com/?x=1')).toEqual({ ok: false, reason: 'broken' })
  })

  it('a signed code whose payload is not a JSON object is broken', () => {
    expect(decodeSave(signed(`${CODE_PREFIX}1.${base64url('not json')}`))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(signed(`${CODE_PREFIX}1.${base64url('[1,2]')}`))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(signed(`${CODE_PREFIX}1.${base64url('null')}`))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(signed(`${CODE_PREFIX}1.${base64url('\xff\xfe')}`))).toEqual({ ok: false, reason: 'broken' })
  })

  it('a code from a newer version says so', () => {
    const newer = signed(`${CODE_PREFIX}${SAVE_VERSION + 1}.${base64url('{"coins":5}')}`)
    expect(decodeSave(newer)).toEqual({ ok: false, reason: 'newer' })
  })

  it('version 0 or a leading zero is not a code', () => {
    expect(decodeSave(signed(`${CODE_PREFIX}0.${base64url('{"coins":5}')}`))).toEqual({ ok: false, reason: 'broken' })
    expect(decodeSave(signed(`${CODE_PREFIX}01.${base64url('{"coins":5}')}`))).toEqual({ ok: false, reason: 'broken' })
  })

  it('a bad field in a hand-edited code reads as that field empty', () => {
    const code = signed(`${CODE_PREFIX}1.${base64url('{"coins":-3,"runs":4,"startWeapon":"bazooka"}')}`)
    expect(decodeSave(code)).toEqual({ ok: true, save: { ...emptySave(), runs: 4 } })
  })

  it('an older code is moved forward through the migrations', () => {
    // Pretend version 2 renamed `coins` to `bank` and version 3 moved it back doubled.
    const migrations: Migration[] = [
      (old) => ({ ...old, bank: old.coins }),
      (old) => ({ ...old, coins: (old.bank as number) * 2 }),
    ]
    const old = encodeSave({ ...emptySave(1), coins: 10 }, 1)
    const read = decodeSave(old, migrations)
    expect(read).toEqual({ ok: true, save: { ...emptySave(3), coins: 20 } })
    // With those migrations, a version 3 code is current and a version 4 code is newer.
    expect(decodeSave(encodeSave(emptySave(3), 3), migrations).ok).toBe(true)
    expect(decodeSave(encodeSave(emptySave(4), 4), migrations)).toEqual({ ok: false, reason: 'newer' })
  })
})

describe('restoreSave', () => {
  it('replaces the stored save with the code’s', () => {
    const storage = memoryStorage()
    writeSave(storage, { ...emptySave(), coins: 3, runs: 1 })
    const result = restoreSave(storage, encodeSave(FULL))
    expect(result).toEqual({ ok: true, save: FULL })
    expect(loadSave(storage)).toEqual(FULL)
  })

  it('changes nothing for a broken or newer code', () => {
    const before = { ...emptySave(), coins: 3, runs: 1 }
    const storage = memoryStorage()
    writeSave(storage, before)
    const stored = storage.data.get(SAVE_KEY)
    expect(restoreSave(storage, 'nonsense')).toEqual({ ok: false, reason: 'broken' })
    expect(restoreSave(storage, encodeSave(FULL).slice(0, -2))).toEqual({ ok: false, reason: 'broken' })
    const newer = signed(`${CODE_PREFIX}${SAVE_VERSION + 1}.${base64url('{"coins":5}')}`)
    expect(restoreSave(storage, newer)).toEqual({ ok: false, reason: 'newer' })
    expect(storage.data.get(SAVE_KEY)).toBe(stored)
  })

  it('a good code that storage refuses is unsaved', () => {
    expect(restoreSave(undefined, encodeSave(FULL))).toEqual({ ok: false, reason: 'unsaved' })
    const throwing: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    }
    expect(restoreSave(throwing, encodeSave(FULL))).toEqual({ ok: false, reason: 'unsaved' })
  })

  it("never writes over a newer game's save", () => {
    const newerSave = JSON.stringify({ version: SAVE_VERSION + 1, coins: 999 })
    const storage = memoryStorage({ [SAVE_KEY]: newerSave })
    expect(restoreSave(storage, encodeSave(FULL))).toEqual({ ok: false, reason: 'unsaved' })
    expect(storage.data.get(SAVE_KEY)).toBe(newerSave)
  })

  it('only ever touches the save key', () => {
    const storage = memoryStorage({ 'survivors:muted': '1', other: 'x' })
    restoreSave(storage, encodeSave(FULL))
    expect([...storage.data.keys()].sort()).toEqual(['other', SAVE_KEY, 'survivors:muted'].sort())
    expect(storage.data.get('survivors:muted')).toBe('1')
  })
})
