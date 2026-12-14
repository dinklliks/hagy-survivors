import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GENERIC_SOUNDS,
  MUTE_KEY,
  SLOT_GENERIC,
  SLOT_LIMIT,
  chantGain,
  chantOn,
  createAudio,
  genericUrl,
  loadMuted,
  resolveSlot,
  saveMuted,
  slotsForStep,
  voiceUrl,
  webAudioEngine,
} from '../src/audio.ts'
import type { AudioHost, ClipStatus, LoopHandle, OneShotSlot, SoundEngine, VoicePack } from '../src/audio.ts'
import { CONTENT } from '../src/content.ts'
import {
  CHANT_FULL_CROWD,
  CHANT_GAIN_MAX,
  CHANT_GAIN_MIN,
  SOUND_LATE_PLAY,
  SOUND_LIMITS,
} from '../src/game/tuning.ts'
import type { GameEvent, KillsEvent, RunResult } from '../src/game/types.ts'
import type { LoopStatus } from '../src/loop.ts'
import type { KeyValueStorage } from '../src/storage.ts'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const brokenStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('denied')
  },
  setItem: () => {
    throw new Error('quota')
  },
  removeItem: () => {},
}

const ONE_SHOTS: readonly OneShotSlot[] = [
  'hit',
  'hurt',
  'xp',
  'level-up',
  'evolve',
  'whistle',
  'rage',
  'hagi',
  'boss-warning',
  'win',
  'lose',
  'break',
  'eat',
  'chest',
  'reel',
  'jackpot',
  'seller',
]

describe('mute setting', () => {
  it('defaults to unmuted, with or without storage', () => {
    expect(loadMuted(memoryStorage())).toBe(false)
    expect(loadMuted(undefined)).toBe(false)
  })

  it('round-trips under survivors:muted', () => {
    const storage = memoryStorage()
    expect(MUTE_KEY).toBe('survivors:muted')
    saveMuted(true, storage)
    expect(storage.data.get(MUTE_KEY)).toBe('true')
    expect(loadMuted(storage)).toBe(true)
    saveMuted(false, storage)
    expect(loadMuted(storage)).toBe(false)
  })

  it('treats junk as unmuted and leaves the other games alone', () => {
    expect(loadMuted(memoryStorage({ [MUTE_KEY]: 'yes' }))).toBe(false)
    expect(loadMuted(memoryStorage({ 'chase:muted': 'true' }))).toBe(false)
    expect(loadMuted(memoryStorage({ 'chagai:muted': 'true' }))).toBe(false)
    expect(loadMuted(memoryStorage({ 'hagy:muted': 'true' }))).toBe(false)
  })

  it('survives storage that throws or is missing', () => {
    expect(loadMuted(brokenStorage)).toBe(false)
    expect(() => saveMuted(true, brokenStorage)).not.toThrow()
    expect(() => saveMuted(true, undefined)).not.toThrow()
  })
})

describe('URLs', () => {
  it('builds generic and voice URLs under the base path', () => {
    expect(genericUrl('whistle-short', '/')).toBe('/sounds/generic/whistle-short.wav')
    expect(genericUrl('crowd-ooh', '/hagy-survivors/')).toBe('/hagy-survivors/sounds/generic/crowd-ooh.wav')
    expect(voiceUrl('hagy-dani.m4a', '/x')).toBe('/x/sounds/voices/hagy-dani.m4a')
    expect(voiceUrl(' /mom.mp3 ', '/')).toBe('/sounds/voices/mom.mp3')
  })
})

describe('resolveSlot', () => {
  const pack: VoicePack = { hurt: 'hagy-ouch.m4a', rage: 'hagy.m4a', chant: 'chant.m4a' }
  const status =
    (value: ClipStatus | undefined) =>
    (_file: string): ClipStatus | undefined =>
      value

  it('plays the voice clip when it is ready or still loading', () => {
    expect(resolveSlot('hurt', pack, status('ready'))).toEqual({ kind: 'voice', file: 'hagy-ouch.m4a' })
    expect(resolveSlot('hurt', pack, status('loading'))).toEqual({ kind: 'voice', file: 'hagy-ouch.m4a' })
    expect(resolveSlot('chant', pack, status('ready'))).toEqual({ kind: 'voice', file: 'chant.m4a' })
  })

  it('falls back to the generic sound when the clip failed or was never loaded', () => {
    expect(resolveSlot('hurt', pack, status('failed'))).toEqual({ kind: 'generic', name: 'crowd-ooh' })
    expect(resolveSlot('hurt', pack, status(undefined))).toEqual({ kind: 'generic', name: 'crowd-ooh' })
    expect(resolveSlot('rage', pack, status('failed'))).toEqual({ kind: 'generic', name: 'hagy-burst' })
  })

  it('uses the generic sound for a slot with no clip', () => {
    expect(resolveSlot('whistle', pack, status('ready'))).toEqual({ kind: 'generic', name: 'whistle-short' })
    expect(resolveSlot('lose', {}, status('ready'))).toEqual({ kind: 'generic', name: 'whistle-long' })
    expect(resolveSlot('win', {}, status('ready'))).toEqual({ kind: 'generic', name: 'cheer' })
    expect(resolveSlot('hit', {}, status('ready'))).toEqual({ kind: 'generic', name: 'hit' })
    expect(resolveSlot('chant', {}, status('ready'))).toEqual({ kind: 'generic', name: 'chant-loop' })
  })

  it('falls back to the generic chant loop when the chant clip failed', () => {
    expect(resolveSlot('chant', pack, status('failed'))).toEqual({ kind: 'generic', name: 'chant-loop' })
  })

  it('ignores a blank file name', () => {
    expect(resolveSlot('whistle', { whistle: '  ' }, status('ready'))).toEqual({
      kind: 'generic',
      name: 'whistle-short',
    })
  })
})

describe('slotsForStep', () => {
  const kills = (count: number): KillsEvent => ({
    type: 'kills',
    count,
    shown: 0,
    x: new Float64Array(4),
    y: new Float64Array(4),
  })
  const result = (won: boolean): RunResult => ({
    won,
    place: 'street',
    extra: false,
    elapsed: 90_000,
    level: 4,
    kills: 30,
    hitsTaken: 2,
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
    weapons: ['card'],
  })

  it('a quiet step sounds nothing', () => {
    expect(slotsForStep([])).toEqual([])
  })

  it('maps each event to its slot', () => {
    const cases: [GameEvent, OneShotSlot][] = [
      [kills(12), 'hit'],
      [{ type: 'xp', amount: 9 }, 'xp'],
      [{ type: 'hurt', damage: 8, health: 92 }, 'hurt'],
      [{ type: 'levelUp', level: 2, offers: [] }, 'level-up'],
      [{ type: 'evolve', weapon: 'card', evolved: 'red-card' }, 'evolve'],
      [{ type: 'rageStart', cleared: 5 }, 'rage'],
      [{ type: 'hagiStart' }, 'hagi'],
      [{ type: 'wave', wave: 2, arrives: 'scooter' }, 'whistle'],
      [{ type: 'bossWarning', boss: 'mini-boss', lead: 3000 }, 'boss-warning'],
      [{ type: 'runOver', result: result(true) }, 'win'],
      [{ type: 'runOver', result: result(false) }, 'lose'],
      [{ type: 'objectBroken', object: 'bin', x: 1, y: 2, drop: 'food' }, 'break'],
      [{ type: 'heal', amount: 25, health: 80, from: 'food', look: 'falafel' }, 'eat'],
      [{ type: 'chest', size: 1, rewards: [{ kind: 'weapon', id: 'card', level: 3 }], jackpot: false, x: 1, y: 2, reel: true }, 'reel'],
      [{ type: 'chest', size: 1, rewards: [{ kind: 'weapon', id: 'card', level: 3 }], jackpot: false, x: 1, y: 2, reel: false }, 'chest'],
      [{ type: 'reroll', level: 2, offers: [] }, 'level-up'],
      [{ type: 'revive', health: 50, cleared: 4, radius: 3 }, 'rage'],
      [{ type: 'sellerArrive', x: 1, y: 2, stay: 40_000 }, 'seller'],
    ]
    for (const [event, slot] of cases) expect(slotsForStep([event])).toEqual([slot])
    // Every one-shot slot has an event that sounds it, but the jackpot (main plays it as the reel lands).
    expect(new Set(cases.map(([, slot]) => slot))).toEqual(new Set(ONE_SHOTS.filter((slot) => slot !== 'jackpot')))
  })

  it('the end of Hagy Mode and of the calm are silent, and so is a boss going down (its kill sounds)', () => {
    expect(slotsForStep([{ type: 'rageEnd' }, { type: 'hagiEnd' }])).toEqual([])
    expect(slotsForStep([{ type: 'bossDown', boss: 'mini-boss', x: 1, y: 2 }])).toEqual([])
  })

  it('a broken object sounds `break` whatever it drops', () => {
    for (const drop of ['food', 'xp', 'magnet'] as const) {
      expect(slotsForStep([{ type: 'objectBroken', object: 'bin', x: 1, y: 2, drop }])).toEqual(['break'])
    }
  })

  it('eating food sounds `eat`; the filler\'s heal and the magnet are silent', () => {
    expect(slotsForStep([{ type: 'heal', amount: 25, health: 80, from: 'food', look: 'watermelon' }])).toEqual([
      'eat',
    ])
    const silent: GameEvent[] = [{ type: 'heal', amount: 30, health: 100, from: 'filler', look: null }, { type: 'magnet' }]
    expect(slotsForStep(silent)).toEqual([])
  })

  it('a chest without its reel sounds `chest` whatever it gives; the heal it gives is silent under it', () => {
    const health: GameEvent[] = [
      { type: 'heal', amount: 30, health: 80, from: 'chest', look: null },
      { type: 'chest', size: 1, rewards: [{ kind: 'health', amount: 30 }], jackpot: false, x: 1, y: 2, reel: false },
    ]
    expect(slotsForStep(health)).toEqual(['chest'])
    expect(slotsForStep([{ type: 'heal', amount: 30, health: 80, from: 'chest', look: null }])).toEqual([])
    expect(slotsForStep([{ type: 'chest', size: 1, rewards: [{ kind: 'passive', id: 'legs', level: 2 }], jackpot: false, x: 1, y: 2, reel: false }])).toEqual([
      'chest',
    ])
    // An evolution from a chest: the evolve's own sound, then the chest's.
    const evolution: GameEvent[] = [
      { type: 'evolve', weapon: 'card', evolved: 'red-card' },
      { type: 'chest', size: 1, rewards: [{ kind: 'evolve', weapon: 'card', evolved: 'red-card' }], jackpot: false, x: 1, y: 2, reel: false },
    ]
    expect(slotsForStep(evolution)).toEqual(['evolve', 'chest'])
  })

  it('two objects broken in one step are one `break`', () => {
    const events: GameEvent[] = [
      { type: 'objectBroken', object: 'bin', x: 1, y: 2, drop: 'xp' },
      { type: 'heal', amount: 25, health: 60, from: 'food', look: 'falafel' },
      { type: 'objectBroken', object: 'bin', x: 3, y: 4, drop: 'food' },
    ]
    expect(slotsForStep(events)).toEqual(['break', 'eat'])
  })

  it('keeps the order the events came in, each slot at most once', () => {
    const events: GameEvent[] = [
      { type: 'rageStart', cleared: 3 },
      kills(40),
      { type: 'xp', amount: 4 },
      { type: 'levelUp', level: 5, offers: [] },
      { type: 'hagiStart' },
      { type: 'hagiStart' },
      { type: 'levelUp', level: 6, offers: [] },
    ]
    expect(slotsForStep(events)).toEqual(['rage', 'hit', 'xp', 'level-up', 'hagi'])
  })

  it('a fatal touch is the hurt, then the loss', () => {
    expect(
      slotsForStep([
        { type: 'hurt', damage: 10, health: 0 },
        { type: 'runOver', result: result(false) },
      ]),
    ).toEqual(['hurt', 'lose'])
  })

  it('refills the list it is given, so a frame allocates nothing', () => {
    const out: OneShotSlot[] = []
    expect(slotsForStep([kills(1), { type: 'xp', amount: 1 }], out)).toBe(out)
    expect(out).toEqual(['hit', 'xp'])
    slotsForStep([{ type: 'hurt', damage: 1, health: 50 }], out)
    expect(out).toEqual(['hurt'])
    slotsForStep([], out)
    expect(out).toEqual([])
  })
})

describe('slots', () => {
  it('has every slot the plan names, each with a known generic sound or silence', () => {
    expect(Object.keys(SLOT_GENERIC).sort()).toEqual([...ONE_SHOTS, 'chant'].sort())
    for (const name of Object.values(SLOT_GENERIC)) if (name !== null) expect(GENERIC_SOUNDS).toContain(name)
  })

  it('maps each slot to its generic sound; no slot is silent', () => {
    expect(SLOT_GENERIC).toEqual({
      hit: 'hit',
      hurt: 'crowd-ooh',
      xp: 'xp',
      'level-up': 'level-up',
      evolve: 'evolve',
      whistle: 'whistle-short',
      rage: 'hagy-burst',
      hagi: 'cheer',
      'boss-warning': 'boss-warning',
      win: 'cheer',
      lose: 'whistle-long',
      break: 'break',
      eat: 'eat',
      chest: 'chest',
      reel: 'reel',
      jackpot: 'jackpot',
      seller: 'seller',
      chant: 'chant-loop',
    })
    for (const name of Object.values(SLOT_GENERIC)) expect(name).not.toBeNull()
  })

  it('bundles the 5 copied and 12 synthesized sounds, each once and each used by a slot', () => {
    expect([...GENERIC_SOUNDS].sort()).toEqual(
      [
        // Copied from chagai3.
        'cheer',
        'crowd-ooh',
        'hagy-burst',
        'whistle-long',
        'whistle-short',
        // Synthesized by scripts/make-sounds.mjs.
        'boss-warning',
        'break',
        'chant-loop',
        'chest',
        'eat',
        'evolve',
        'hit',
        'level-up',
        'xp',
        'reel',
        'jackpot',
        'seller',
      ].sort(),
    )
    expect(GENERIC_SOUNDS).toHaveLength(17)
    expect(new Set(GENERIC_SOUNDS).size).toBe(GENERIC_SOUNDS.length)
    const used = new Set(Object.values(SLOT_GENERIC))
    for (const name of GENERIC_SOUNDS) expect(used).toContain(name)
  })

  it('every bundled sound is used by exactly one slot, except the cheer (the calm and a win)', () => {
    const uses = new Map<string, number>()
    for (const name of Object.values(SLOT_GENERIC)) if (name !== null) uses.set(name, (uses.get(name) ?? 0) + 1)
    for (const name of GENERIC_SOUNDS) expect(uses.get(name)).toBe(name === 'cheer' ? 2 : 1)
  })

  it('a broken object may overlap one other; eating and a chest play one at a time', () => {
    expect(SLOT_LIMIT.break).toBe(2)
    expect(SLOT_LIMIT.eat).toBe(1)
    expect(SLOT_LIMIT.chest).toBe(1)
  })

  it('the chant loop is only the chant: no one-shot slot plays it', () => {
    for (const slot of ONE_SHOTS) expect(SLOT_GENERIC[slot]).not.toBe('chant-loop')
  })

  it('every one-shot slot, and only those, has a copy limit of at least 1', () => {
    expect(Object.keys(SOUND_LIMITS).sort()).toEqual([...ONE_SHOTS].sort())
    expect(SLOT_LIMIT).toBe(SOUND_LIMITS)
    for (const slot of ONE_SHOTS) {
      expect(Number.isInteger(SLOT_LIMIT[slot])).toBe(true)
      expect(SLOT_LIMIT[slot]).toBeGreaterThanOrEqual(1)
    }
    // Hits come many times a second: they may overlap, but only a few.
    expect(SLOT_LIMIT.hit).toBeGreaterThan(1)
    expect(SLOT_LIMIT.hit).toBeLessThanOrEqual(4)
  })
})

describe('content voices', () => {
  it('is empty until someone agrees to a clip, and only ever names known slots', () => {
    expect(CONTENT.voices).toEqual({})
    for (const slot of Object.keys(CONTENT.voices)) expect(Object.keys(SLOT_GENERIC)).toContain(slot)
  })
})

describe('chantOn', () => {
  const statuses: [LoopStatus, boolean][] = [
    [{ kind: 'stopped' }, false],
    [{ kind: 'running' }, true],
    [{ kind: 'choosing' }, true],
    [{ kind: 'paused' }, false],
    [{ kind: 'countdown', count: 3 }, false],
  ]

  it('plays while the run is going and while the cards are up; not stopped, paused or counting down', () => {
    for (const [status, on] of statuses) expect(chantOn(status, false, false)).toBe(on)
  })

  it('never muted, and never with the page hidden', () => {
    for (const [status] of statuses) {
      expect(chantOn(status, true, false)).toBe(false)
      expect(chantOn(status, false, true)).toBe(false)
    }
  })
})

describe('chantGain', () => {
  it('rises with the crowd from the quiet floor to the full volume, and stays in that range', () => {
    expect(chantGain(0)).toBe(CHANT_GAIN_MIN)
    expect(chantGain(CHANT_FULL_CROWD)).toBe(CHANT_GAIN_MAX)
    expect(chantGain(CHANT_FULL_CROWD * 3)).toBe(CHANT_GAIN_MAX)
    expect(chantGain(-5)).toBe(CHANT_GAIN_MIN)
    expect(chantGain(CHANT_FULL_CROWD / 2)).toBeCloseTo((CHANT_GAIN_MIN + CHANT_GAIN_MAX) / 2, 9)
    let last = -1
    for (let crowd = 0; crowd <= CHANT_FULL_CROWD; crowd += 10) {
      expect(chantGain(crowd)).toBeGreaterThan(last)
      last = chantGain(crowd)
    }
    expect(CHANT_GAIN_MIN).toBeGreaterThan(0)
    expect(CHANT_GAIN_MAX).toBeLessThanOrEqual(1)
  })
})

// ---------- createAudio with a fake browser ----------

const encode = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

interface FakeLoop {
  buffer: string
  gains: number[]
  stopped: boolean
}

/** A fake host: `files` is what the server answers (missing means 404); decoding fails on HTML. */
function fakeHost(files: Record<string, string>, storage: KeyValueStorage | undefined) {
  const played: string[] = []
  const limits: number[] = []
  const loops: FakeLoop[] = []
  const muteCalls: boolean[] = []
  let gesture: (() => void) | undefined
  let time = 0
  const decodeGates: Promise<void>[] = []
  const engine: SoundEngine = {
    async decode(data) {
      await Promise.all(decodeGates)
      const text = new TextDecoder().decode(data)
      if (text.startsWith('<!doctype html>')) throw new Error('not audio')
      return text
    },
    play(buffer, limit) {
      played.push(String(buffer))
      limits.push(limit)
    },
    loop(buffer): LoopHandle {
      const loop: FakeLoop = { buffer: String(buffer), gains: [], stopped: false }
      loops.push(loop)
      return {
        setGain: (gain) => void loop.gains.push(gain),
        stop: () => void (loop.stopped = true),
      }
    },
    setMuted: (muted) => void muteCalls.push(muted),
  }
  const host: AudioHost = {
    base: '/',
    storage,
    fetch: async (url) => {
      const body = files[url]
      return { ok: body !== undefined, status: body === undefined ? 404 : 200, arrayBuffer: async () => encode(body ?? '') }
    },
    createEngine: () => engine,
    onFirstGesture: (callback) => void (gesture = callback),
    ignoreSilentSwitch: () => {},
    now: () => time,
  }
  return {
    host,
    played,
    limits,
    loops,
    /** The loops still playing. */
    playing: () => loops.filter((l) => !l.stopped),
    muteCalls,
    tap: () => gesture?.(),
    advance: (ms: number) => void (time += ms),
    holdDecoding: (gate: Promise<void>) => void decodeGates.push(gate),
  }
}

const GENERIC_FILES: Record<string, string> = Object.fromEntries(
  GENERIC_SOUNDS.map((name) => [`/sounds/generic/${name}.wav`, name]),
)
const CHANT_FILES: Record<string, string> = { ...GENERIC_FILES, '/sounds/voices/chant.m4a': 'the chant' }
const HTML_PAGE = '<!doctype html><html lang="he"></html>'

describe('createAudio', () => {
  beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))
  afterEach(() => void vi.restoreAllMocks())

  function started(files: Record<string, string> = GENERIC_FILES, storage?: KeyValueStorage) {
    const fake = fakeHost(files, storage ?? memoryStorage())
    const audio = createAudio(fake.host)
    audio.start()
    return { ...fake, audio }
  }

  it('plays nothing before the first gesture, then the generic sound', async () => {
    const { audio, played, tap } = started()
    await flush()
    audio.play('whistle')
    expect(played).toEqual([])
    tap()
    await flush()
    audio.play('whistle')
    audio.play('hurt')
    audio.play('hit')
    expect(played).toEqual(['whistle-short', 'crowd-ooh', 'hit'])
  })

  it('asks the engine for each slot’s copy limit', async () => {
    const { audio, limits, tap } = started()
    tap()
    await flush()
    audio.play('hurt')
    audio.play('win')
    audio.play('lose')
    expect(limits).toEqual([SLOT_LIMIT.hurt, SLOT_LIMIT.win, SLOT_LIMIT.lose])
  })

  it('downloads every generic sound at start', () => {
    const requested: string[] = []
    const fake = fakeHost(GENERIC_FILES, memoryStorage())
    const audio = createAudio({ ...fake.host, fetch: (url) => (requested.push(url), fake.host.fetch(url)) })
    audio.start()
    expect(requested.sort()).toEqual(GENERIC_SOUNDS.map((name) => genericUrl(name, '/')).sort())
  })

  it('plays a voice clip when the pack has one', async () => {
    const { audio, played, tap } = started({ ...GENERIC_FILES, '/sounds/voices/ouch.m4a': 'hagy says ouch' })
    tap()
    audio.loadVoices({ hurt: 'ouch.m4a' })
    await flush()
    audio.play('hurt')
    audio.play('whistle')
    expect(played).toEqual(['hagy says ouch', 'whistle-short'])
  })

  it('falls back to the generic sound when a voice clip is missing (404)', async () => {
    const { audio, played, tap } = started()
    tap()
    audio.loadVoices({ hurt: 'missing.m4a' })
    await flush()
    audio.play('hurt')
    expect(played).toEqual(['crowd-ooh'])
  })

  it('falls back when the server answers a missing clip with the HTML page', async () => {
    const { audio, played, tap } = started({ ...GENERIC_FILES, '/sounds/voices/missing.m4a': HTML_PAGE })
    audio.loadVoices({ hurt: 'missing.m4a', rage: 'missing.m4a' })
    tap()
    await flush()
    audio.play('hurt')
    audio.play('rage')
    expect(played).toEqual(['crowd-ooh', 'hagy-burst'])
  })

  it('plays a sound asked for while decoding once ready, unless too late', async () => {
    let release = () => {}
    const fake = fakeHost({ ...GENERIC_FILES, '/sounds/voices/ouch.m4a': HTML_PAGE }, memoryStorage())
    fake.holdDecoding(new Promise<void>((resolve) => (release = resolve)))
    const audio = createAudio(fake.host)
    audio.start()
    audio.loadVoices({ hurt: 'ouch.m4a' })
    fake.tap()
    audio.play('whistle') // still decoding, and ready too late: dropped
    fake.advance(SOUND_LATE_PLAY / 2)
    audio.play('hurt') // the voice is still decoding; it then fails, so the generic sound plays
    fake.advance(SOUND_LATE_PLAY / 2 + 1)
    release()
    await flush()
    expect(fake.played).toEqual(['crowd-ooh'])
  })

  it('starts muted from the saved setting and saves changes', async () => {
    const storage = memoryStorage({ [MUTE_KEY]: 'true' })
    const { audio, played, muteCalls, tap } = started(GENERIC_FILES, storage)
    expect(audio.isMuted()).toBe(true)
    tap()
    await flush()
    expect(muteCalls).toEqual([true])
    audio.play('whistle')
    expect(played).toEqual([])
    audio.setMuted(false)
    expect(storage.getItem(MUTE_KEY)).toBe('false')
    expect(muteCalls).toEqual([true, false])
    audio.play('whistle')
    expect(played).toEqual(['whistle-short'])
  })

  it('works with no storage and with storage that throws', () => {
    for (const storage of [undefined, brokenStorage]) {
      const fake = fakeHost(GENERIC_FILES, storage)
      const audio = createAudio(fake.host)
      expect(audio.isMuted()).toBe(false)
      expect(() => audio.setMuted(true)).not.toThrow()
      expect(audio.isMuted()).toBe(true)
    }
  })

  it('plays nothing when the browser has no Web Audio', async () => {
    const fake = fakeHost(CHANT_FILES, memoryStorage())
    const audio = createAudio({ ...fake.host, createEngine: () => undefined })
    audio.start()
    audio.loadVoices({ chant: 'chant.m4a' })
    fake.tap()
    await flush()
    for (const slot of ['whistle', 'hurt'] as const) expect(() => audio.play(slot)).not.toThrow()
    expect(() => audio.setChant(true)).not.toThrow()
    expect(fake.played).toEqual([])
    expect(fake.loops).toEqual([])
  })
})

describe('the chant loop', () => {
  beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))
  afterEach(() => void vi.restoreAllMocks())

  /** Unlocked, with a chant clip decoded. */
  async function ready(storage: KeyValueStorage = memoryStorage()) {
    const fake = fakeHost(CHANT_FILES, storage)
    const audio = createAudio(fake.host)
    audio.start()
    audio.loadVoices({ chant: 'chant.m4a' })
    fake.tap()
    await flush()
    /** What main does on every status change and page hide. */
    const sync = (status: LoopStatus, hidden = false) => audio.setChant(chantOn(status, audio.isMuted(), hidden))
    return { ...fake, audio, sync }
  }

  it('starts and stops across the start, the run, the cards, a pause, the countdown and the result', async () => {
    const { loops, playing, sync } = await ready()
    sync({ kind: 'stopped' })
    expect(loops).toEqual([])
    sync({ kind: 'countdown', count: 3 })
    expect(loops).toEqual([])
    sync({ kind: 'running' })
    expect(playing().map((l) => l.buffer)).toEqual(['the chant'])
    sync({ kind: 'choosing' }) // the cards: the same loop goes on
    sync({ kind: 'running' })
    expect(loops).toHaveLength(1)
    expect(playing()).toHaveLength(1)
    sync({ kind: 'paused' })
    expect(playing()).toEqual([])
    sync({ kind: 'countdown', count: 2 })
    expect(playing()).toEqual([])
    sync({ kind: 'running' }) // starts again after the countdown
    expect(loops).toHaveLength(2)
    expect(playing()).toHaveLength(1)
    sync({ kind: 'stopped' }) // the run is over
    expect(playing()).toEqual([])
  })

  it('a paused card choice stops it; back to the cards starts it again', async () => {
    const { playing, sync } = await ready()
    sync({ kind: 'choosing' })
    expect(playing()).toHaveLength(1)
    sync({ kind: 'paused' })
    expect(playing()).toEqual([])
    sync({ kind: 'choosing' })
    expect(playing()).toHaveLength(1)
  })

  it('stops when muted, at once, and stays off until unmuted', async () => {
    const { audio, loops, playing, sync } = await ready()
    sync({ kind: 'running' })
    audio.setMuted(true)
    expect(playing()).toEqual([])
    sync({ kind: 'running' })
    audio.setChant(true) // even asked for directly
    expect(playing()).toEqual([])
    audio.setMuted(false)
    sync({ kind: 'running' })
    expect(playing()).toHaveLength(1)
    expect(loops).toHaveLength(2)
  })

  it('never starts when the saved setting is muted', async () => {
    const { loops, sync } = await ready(memoryStorage({ [MUTE_KEY]: 'true' }))
    sync({ kind: 'running' })
    expect(loops).toEqual([])
  })

  it('stops when the page is hidden, and starts again once it is back and the run goes on', async () => {
    const { playing, sync } = await ready()
    sync({ kind: 'running' })
    sync({ kind: 'running' }, true)
    expect(playing()).toEqual([])
    sync({ kind: 'paused' }, true) // the loop pauses a hidden page
    sync({ kind: 'paused' })
    expect(playing()).toEqual([])
    sync({ kind: 'countdown', count: 1 })
    sync({ kind: 'running' })
    expect(playing()).toHaveLength(1)
  })

  it('asked for before the first gesture or the decode, it starts once both are done', async () => {
    const fake = fakeHost(CHANT_FILES, memoryStorage())
    const audio = createAudio(fake.host)
    audio.start()
    audio.loadVoices({ chant: 'chant.m4a' })
    audio.setChant(true)
    expect(fake.loops).toEqual([])
    fake.tap()
    expect(fake.loops).toEqual([]) // still decoding
    await flush()
    expect(fake.playing()).toHaveLength(1)
  })

  it('not started if it is no longer wanted by the time its clip is ready', async () => {
    const fake = fakeHost(CHANT_FILES, memoryStorage())
    const audio = createAudio(fake.host)
    audio.start()
    audio.loadVoices({ chant: 'chant.m4a' })
    fake.tap()
    audio.setChant(true)
    audio.setChant(false)
    await flush()
    expect(fake.loops).toEqual([])
  })

  it('plays the generic chant loop with no chant clip', async () => {
    const fake = fakeHost(GENERIC_FILES, memoryStorage())
    const audio = createAudio(fake.host)
    audio.start()
    fake.tap()
    await flush()
    audio.setChant(true)
    expect(fake.playing().map((l) => l.buffer)).toEqual(['chant-loop'])
  })

  it('falls back to the generic chant loop when the chant clip is missing', async () => {
    const fake = fakeHost(GENERIC_FILES, memoryStorage())
    const audio = createAudio(fake.host)
    audio.start()
    audio.loadVoices({ chant: 'chant.m4a' }) // 404
    fake.tap()
    audio.setChant(true)
    await flush()
    await flush()
    expect(fake.playing().map((l) => l.buffer)).toEqual(['chant-loop'])
  })

  it('starts at the volume asked for and follows it, skipping changes too small to hear', async () => {
    const { audio, loops, sync } = await ready()
    audio.setChantGain(0.3)
    sync({ kind: 'running' })
    expect(loops[0].gains).toEqual([0.3])
    audio.setChantGain(0.303)
    expect(loops[0].gains).toEqual([0.3])
    audio.setChantGain(0.5)
    audio.setChantGain(2)
    expect(loops[0].gains).toEqual([0.3, 0.5, 1])
    sync({ kind: 'paused' })
    audio.setChantGain(0.2) // remembered for the next start
    sync({ kind: 'running' })
    expect(loops[1].gains).toEqual([0.2])
    expect(loops[0].gains).toEqual([0.3, 0.5, 1])
  })
})

// ---------- webAudioEngine with a fake AudioContext ----------

interface FakeSource {
  buffer: unknown
  loop: boolean
  started: number
  stopped: number
  onended: (() => void) | null
  connect(node: unknown): unknown
  disconnect(): void
  start(): void
  stop(): void
}

interface FakeGain {
  gain: { value: number; targets: number[]; setTargetAtTime(value: number): void; setValueAtTime(value: number): void }
  connect(node: unknown): unknown
  disconnect(): void
}

function fakeContext() {
  const sources: FakeSource[] = []
  const gains: FakeGain[] = []
  const resumes: number[] = []
  const state = { value: 'running' }
  const context = {
    get state() {
      return state.value
    },
    currentTime: 0,
    destination: {},
    createDynamicsCompressor: () => ({ connect: (node: unknown) => node }),
    createGain: (): FakeGain => {
      const param = {
        value: 1,
        targets: [] as number[],
        setTargetAtTime: (value: number) => void param.targets.push(value),
        setValueAtTime: (value: number) => void (param.value = value),
      }
      const gain: FakeGain = { gain: param, connect: (node) => node, disconnect: () => {} }
      gains.push(gain)
      return gain
    },
    createBufferSource: (): FakeSource => {
      const source: FakeSource = {
        buffer: null,
        loop: false,
        started: 0,
        stopped: 0,
        onended: null,
        connect: (node) => node,
        disconnect: () => {},
        start: () => void source.started++,
        stop: () => void source.stopped++,
      }
      sources.push(source)
      return source
    },
    createBuffer: () => ({ silent: true }),
    resume: () => (resumes.push(1), Promise.resolve()),
    decodeAudioData: async (data: ArrayBuffer) => data,
  }
  return {
    context: context as unknown as AudioContext,
    sources,
    gains,
    resumes,
    suspend: () => void (state.value = 'suspended'),
    /** The sources made for `buffer` (not the unlocking silence). */
    of: (buffer: unknown) => sources.filter((s) => s.buffer === buffer),
  }
}

describe('webAudioEngine', () => {
  it('plays one silent sample at once, inside the gesture, to unlock iOS', () => {
    const fake = fakeContext()
    webAudioEngine(() => fake.context)
    expect(fake.sources).toHaveLength(1)
    expect(fake.sources[0].started).toBe(1)
  })

  it('plays at most `limit` copies of one sound at once; a copy ending makes room', () => {
    const fake = fakeContext()
    const engine = webAudioEngine(() => fake.context)!
    const hit = { name: 'hit' }
    for (let i = 0; i < 5; i++) engine.play(hit, 3)
    expect(fake.of(hit)).toHaveLength(3)
    expect(fake.of(hit).every((s) => s.started === 1)).toBe(true)
    fake.of(hit)[0].onended?.()
    engine.play(hit, 3)
    engine.play(hit, 3)
    expect(fake.of(hit)).toHaveLength(4)
    for (const source of fake.of(hit)) source.onended?.()
    engine.play(hit, 3)
    expect(fake.of(hit)).toHaveLength(5)
  })

  it('counts each sound on its own', () => {
    const fake = fakeContext()
    const engine = webAudioEngine(() => fake.context)!
    const a = { name: 'a' }
    const b = { name: 'b' }
    engine.play(a, 1)
    engine.play(a, 1)
    engine.play(b, 1)
    expect(fake.of(a)).toHaveLength(1)
    expect(fake.of(b)).toHaveLength(1)
  })

  it('wakes a suspended context when it plays', () => {
    const fake = fakeContext()
    const engine = webAudioEngine(() => fake.context)!
    const before = fake.resumes.length
    engine.play({}, 1)
    expect(fake.resumes.length).toBe(before)
    fake.suspend()
    engine.play({}, 1)
    engine.loop({})
    expect(fake.resumes.length).toBe(before + 2)
  })

  it('a loop repeats from silence, eases to its volume, and stops once', () => {
    const fake = fakeContext()
    const engine = webAudioEngine(() => fake.context)!
    const chant = { name: 'chant' }
    const loop = engine.loop(chant)
    const [source] = fake.of(chant)
    expect(source.loop).toBe(true)
    expect(source.started).toBe(1)
    const volume = fake.gains[fake.gains.length - 1]
    expect(volume.gain.value).toBe(0)
    loop.setGain(0.4)
    expect(volume.gain.targets).toEqual([0.4])
    loop.stop()
    loop.stop()
    expect(source.stopped).toBe(1)
    loop.setGain(0.9) // stopped: ignored
    expect(volume.gain.targets).toEqual([0.4])
  })

  it('mute silences the master gain, unmute brings it back', () => {
    const fake = fakeContext()
    const engine = webAudioEngine(() => fake.context)!
    const master = fake.gains[0]
    engine.setMuted(true)
    expect(master.gain.value).toBe(0)
    engine.setMuted(false)
    expect(master.gain.value).toBe(1)
  })
})
