// Sound: named slots played through Web Audio, the crowd's chant loop, and the saved mute switch.
// Ported from chagai3: clips download on page load, but the audio context isn't created (and
// nothing decoded) until the first tap, click or key anywhere, because iOS only starts audio inside
// a gesture.
//
// Each slot (`hit`, `hurt`, `level-up`, ...) plays the group's voice clip from content.ts when
// there is one, otherwise a generic sound, otherwise nothing. A voice clip that fails to download
// or decode falls back to the generic sound too: a dev server answers a missing file with the
// HTML page and a 200, so only the decode notices it. Generic sounds load at start; voice clips
// load when main calls `loadVoices`.
//
// New here: a one-shot slot plays at most SOUND_LIMITS copies of its sound at once (dozens of hits
// a second would otherwise be a wall of noise), and the `chant` slot is a loop, not a one-shot.
// The chant plays while the run is going or the cards are up (`chantOn`) and its volume follows
// the crowd (`chantGain`).
//
// The browser is injected (`AudioHost`, and the context in `webAudioEngine`), so tests run in
// plain Node with fakes.

import {
  CHANT_FULL_CROWD,
  CHANT_GAIN_EASE,
  CHANT_GAIN_MAX,
  CHANT_GAIN_MIN,
  CHANT_GAIN_STEP,
  SOUND_LATE_PLAY,
  SOUND_LIMITS,
} from './game/tuning.ts'
import type { BossMoveId, GameEvent, Ms } from './game/types.ts'
import type { LoopStatus } from './loop.ts'
import { defaultStorage } from './storage.ts'
import type { KeyValueStorage } from './storage.ts'

/**
 * The bundled fallback sounds, in `public/sounds/generic/` (see the README for credits): five
 * copied from chagai3, the rest synthesized by `scripts/make-sounds.mjs`.
 */
export type GenericSound =
  | 'whistle-short'
  | 'whistle-long'
  | 'crowd-ooh'
  | 'cheer'
  | 'hagy-burst'
  | 'chant-loop'
  | 'hit'
  | 'xp'
  | 'level-up'
  | 'evolve'
  | 'boss-warning'
  | 'break'
  | 'eat'
  | 'chest'
  | 'reel'
  | 'jackpot'
  | 'seller'

export const GENERIC_SOUNDS: readonly GenericSound[] = [
  'whistle-short',
  'whistle-long',
  'crowd-ooh',
  'cheer',
  'hagy-burst',
  'chant-loop',
  'hit',
  'xp',
  'level-up',
  'evolve',
  'boss-warning',
  'break',
  'eat',
  'chest',
  'reel',
  'jackpot',
  'seller',
]

/** A moment in the game that makes a sound once (`play`). */
export type OneShotSlot =
  /** Shouters silenced this step; also the DJ's beat and the matkot paddle (boss moves). */
  | 'hit'
  /** A shouter's touch cost Hagy health. */
  | 'hurt'
  /** Hagy picked up "שקט" tokens. */
  | 'xp'
  /** He reached a new level: the cards come up. */
  | 'level-up'
  /** A card turned a weapon into its evolved form, or merged two evolved weapons. */
  | 'evolve'
  /**
   * The crowd's next wave (a referee's whistle); also a boss's weak moment opening, and the
   * drill's march, the lifeguard's throw and climb (boss moves).
   */
  | 'whistle'
  /** The rage meter filled: Hagy Mode. */
  | 'rage'
  /** A "חגי" bubble picked up: the crowd freezes. */
  | 'hagi'
  /** A boss is coming; also a boss's big attack or call (the cone, circles, fan ring, spin). */
  | 'boss-warning'
  /** A place's final boss is beaten. */
  | 'win'
  /** Hagy's health ran out. */
  | 'lose'
  /** A street object broken. */
  | 'break'
  /** Hagy ate the food a broken object left. */
  | 'eat'
  /** Hagy opened a chest with no reel (today's gold banner only). */
  | 'chest'
  /** Hagy opened a chest with its reel: the reel spins (ticks slowing to a stop). */
  | 'reel'
  /** The reel landed on the jackpot (main.ts plays it, not an event). */
  | 'jackpot'
  /** The wandering seller arrived (his bell), or a card was bought from him. */
  | 'seller'

/** The sounds that loop (`setChant`): the crowd's "חאגאי" chant. */
export type LoopSlot = 'chant'

export type SoundSlot = OneShotSlot | LoopSlot

/**
 * What each slot plays when it has no voice clip, or its clip won't load (`null` would be silence;
 * every slot has a sound today). Hagy hurt is the crowd's "ooh"; a new wave the short whistle;
 * Hagy Mode the "חאגאי" burst; the "חגי" calm and a win the cheer; a loss the long whistle; the
 * rest, and the chant, have their own synthesized sound.
 */
export const SLOT_GENERIC: Readonly<Record<SoundSlot, GenericSound | null>> = {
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
}

/** How many copies of each one-shot slot's sound may play at once (tuning.ts). */
export const SLOT_LIMIT: Readonly<Record<OneShotSlot, number>> = SOUND_LIMITS

/** Voice clips by slot: file names under `public/sounds/voices/`, such as `'hagy-dani.m4a'`. */
export type VoicePack = Partial<Record<SoundSlot, string>>

export const MUTE_KEY = 'survivors:muted'

const withSlash = (base: string) => base.replace(/\/*$/, '/')

/** Where a generic sound is served from, under Vite's base path. */
export function genericUrl(name: GenericSound, base: string): string {
  return `${withSlash(base)}sounds/generic/${name}.wav`
}

/** Where a voice clip is served from, under Vite's base path. */
export function voiceUrl(file: string, base: string): string {
  return `${withSlash(base)}sounds/voices/${file.trim().replace(/^\/+/, '')}`
}

/**
 * Saved mute switch. Sound starts on, so anything other than a saved "true" means unmuted.
 * `undefined` storage (none available) reads as unmuted and saves nothing.
 */
export function loadMuted(storage: KeyValueStorage | undefined): boolean {
  try {
    return storage?.getItem(MUTE_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveMuted(muted: boolean, storage: KeyValueStorage | undefined): void {
  try {
    storage?.setItem(MUTE_KEY, String(muted))
  } catch {
    // ignore: the switch still works for this visit
  }
}

/** Where a clip is: downloading or decoding, ready to play, or never going to play. */
export type ClipStatus = 'loading' | 'ready' | 'failed'

/** What a slot plays. */
export type SoundSource = { kind: 'voice'; file: string } | { kind: 'generic'; name: GenericSound }

/**
 * What a slot plays right now: its voice clip unless that clip is missing from the pack, not
 * loaded or failed, then its generic sound, else nothing. A clip still loading counts as the
 * voice, so the play waits for it (and falls back if it then fails).
 */
export function resolveSlot(
  slot: SoundSlot,
  voices: VoicePack,
  voiceStatus: (file: string) => ClipStatus | undefined,
): SoundSource | null {
  const file = voices[slot]?.trim()
  if (file) {
    const status = voiceStatus(file)
    if (status === 'ready' || status === 'loading') return { kind: 'voice', file }
  }
  const name = SLOT_GENERIC[slot]
  return name ? { kind: 'generic', name } : null
}

/**
 * What each boss move sounds, reusing the bundled sounds (no file of its own): the attacks that
 * warn on the ground first (the cone, the red circles, the flare ring) and the big calls (the fan
 * ring, the dance spin, the capo's chant) the boss horn; the drill's march, the lifeguard's throw
 * and his climb a short whistle; the DJ's beat and the matkot ball's paddle the `hit` thump.
 */
const MOVE_SLOT: Readonly<Record<BossMoveId, OneShotSlot>> = {
  cone: 'boss-warning',
  'fan-ring': 'boss-warning',
  spin: 'boss-warning',
  strike: 'boss-warning',
  march: 'whistle',
  rescue: 'whistle',
  climb: 'whistle',
  beat: 'hit',
  ball: 'hit',
  chant: 'boss-warning',
  flares: 'boss-warning',
}

/**
 * The one-shot slot an event sounds, or `null` (the end of Hagy Mode or of the calm is silent; a
 * boss going down sounds through its kill, and The Choir's through `runOver`; only food's heal
 * sounds, the level-up filler's has the cards' sound; the magnet is silent, its tokens' pickup
 * sounds as `xp`; a chest with its reel sounds `reel` (the reel spinning; main plays `jackpot` when
 * it lands on the biggest size), one without it `chest`, and the heal it gives is silent under it; a reroll
 * and a block sound like a level-up, cards dealt again; a revive bursts like Hagy Mode; the hits list is
 * silent, its step sounds through `kills`; a boss's move sounds by its kind (`MOVE_SLOT`), and its
 * weak moment opening is the referee's short whistle, as is the VAR shrine's check starting (its end
 * sounds through the chest's reel); the seller's arrival and a purchase from him
 * ring his bell, `seller`, and his stall opening and his leaving are silent).
 */
function slotFor(event: GameEvent): OneShotSlot | null {
  switch (event.type) {
    case 'kills':
      return 'hit'
    case 'xp':
      return 'xp'
    case 'hurt':
      return 'hurt'
    case 'levelUp':
    case 'reroll':
    case 'block':
      return 'level-up'
    case 'evolve':
    case 'merge':
      return 'evolve'
    case 'rageStart':
    case 'revive':
      return 'rage'
    case 'hagiStart':
      return 'hagi'
    case 'wave':
      return 'whistle'
    case 'bossWarning':
      return 'boss-warning'
    case 'runOver':
      return event.result.won ? 'win' : 'lose'
    case 'objectBroken':
      return 'break'
    case 'heal':
      return event.from === 'food' ? 'eat' : null
    case 'chest':
      return event.reel ? 'reel' : 'chest'
    case 'bossMove':
      return MOVE_SLOT[event.move]
    case 'bossExposed':
    case 'shrineStart':
      return 'whistle'
    case 'sellerArrive':
    case 'sellerBuy':
      return 'seller'
    case 'rageEnd':
    case 'hagiEnd':
    case 'bossDown':
    case 'magnet':
    case 'hits':
    case 'shrineEnd':
    case 'sellerOpen':
    case 'sellerLeave':
      return null
  }
}

/**
 * The slots one game step's events sound, in the order they came, each at most once (two
 * level-ups or two "חגי" bubbles in one step are one sound). Fills and returns `out`, a list the
 * caller reuses, so a frame allocates nothing.
 */
export function slotsForStep(events: readonly GameEvent[], out: OneShotSlot[] = []): OneShotSlot[] {
  out.length = 0
  for (const event of events) {
    const slot = slotFor(event)
    if (slot !== null && !out.includes(slot)) out.push(slot)
  }
  return out
}

/**
 * Whether the chant loop plays: while the run is going and while the level-up cards are up; not
 * on the start or result screen, in a pause or its countdown, muted, or with the page hidden.
 */
export function chantOn(status: LoopStatus, muted: boolean, hidden: boolean): boolean {
  if (muted || hidden) return false
  return status.kind === 'running' || status.kind === 'choosing'
}

/** The chant's volume for `crowd` shouters on the street: from CHANT_GAIN_MIN up to CHANT_GAIN_MAX. */
export function chantGain(crowd: number): number {
  const share = Math.min(1, Math.max(0, crowd / CHANT_FULL_CROWD))
  return CHANT_GAIN_MIN + (CHANT_GAIN_MAX - CHANT_GAIN_MIN) * share
}

// ---------- Playing ----------

/** A playing loop. */
export interface LoopHandle {
  /** Eases its volume (0..1) toward `gain`. */
  setGain(gain: number): void
  /** Stops it for good; a second call does nothing. */
  stop(): void
}

/** Decodes and plays clips. The Web Audio one is `webAudioEngine`; tests pass a fake. */
export interface SoundEngine {
  decode(data: ArrayBuffer): Promise<unknown>
  /** Plays `buffer` once, unless `limit` copies of it are already playing: then it's dropped. */
  play(buffer: unknown, limit: number): void
  /** Plays `buffer` over and over, from silence (`setGain` sets its volume), until stopped. */
  loop(buffer: unknown): LoopHandle
  setMuted(muted: boolean): void
}

/** The parts of the browser the sound uses. */
export interface AudioHost {
  /** Vite's base path. */
  base: string
  storage: KeyValueStorage | undefined
  fetch(url: string): Promise<Pick<Response, 'ok' | 'status' | 'arrayBuffer'>>
  /** Runs inside the first user gesture. `undefined` when the browser has no Web Audio. */
  createEngine(): SoundEngine | undefined
  /** Calls `callback` once, inside the first user gesture. */
  onFirstGesture(callback: () => void): void
  /** iOS: play even with the silent switch on. Runs at start. */
  ignoreSilentSwitch(): void
  now(): Ms
}

export interface GameAudio {
  /** Downloads the generic sounds and waits for the first gesture to unlock audio. Call once at boot. */
  start(): void
  /** Sets the voice clips and starts downloading them. */
  loadVoices(pack: VoicePack): void
  /** Plays a slot, unless muted or audio isn't available. Never throws, never blocks. */
  play(slot: OneShotSlot): void
  /**
   * Starts or stops the chant loop (main passes `chantOn`). Muted, it never plays; asked for
   * before audio is unlocked or its clip is decoded, it starts once they are (if still wanted).
   */
  setChant(on: boolean): void
  /** The chant's volume, 0..1 (`chantGain`). Cheap to call every frame. */
  setChantGain(gain: number): void
  isMuted(): boolean
  /** Switches sound on or off (cutting off anything playing, the chant too) and saves the choice. */
  setMuted(muted: boolean): void
}

interface Clip {
  status: ClipStatus
  data: Promise<ArrayBuffer | undefined>
  buffer?: unknown
  /** Settles when the clip is ready or failed; only once an engine exists. */
  decoded?: Promise<void>
}

export function createAudio(host: AudioHost = browserAudioHost()): GameAudio {
  let muted = loadMuted(host.storage)
  let engine: SoundEngine | undefined
  let started = false
  let voices: VoicePack = {}
  const clips = new Map<string, Clip>()
  let chantWanted = false
  let chantVolume = 0
  /** The volume last sent to the playing loop. */
  let chantSent = 0
  let chant: LoopHandle | undefined

  const decode = (clip: Clip, sound: SoundEngine): void => {
    clip.decoded = clip.data.then(async (data) => {
      if (!data) return
      try {
        clip.buffer = await sound.decode(data)
        clip.status = 'ready'
      } catch (error) {
        clip.status = 'failed'
        console.warn('Sound failed to decode:', error)
      }
    })
  }

  const load = (url: string): void => {
    if (clips.has(url)) return
    const clip: Clip = { status: 'loading', data: Promise.resolve(undefined) }
    clip.data = host
      .fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status}`)
        return response.arrayBuffer()
      })
      .catch((error: unknown) => {
        clip.status = 'failed'
        console.warn('Sound failed to load:', url, error)
        return undefined
      })
    clips.set(url, clip)
    if (engine) decode(clip, engine)
  }

  const urlOf = (source: SoundSource): string =>
    source.kind === 'voice' ? voiceUrl(source.file, host.base) : genericUrl(source.name, host.base)

  const voiceStatus = (file: string) => clips.get(voiceUrl(file, host.base))?.status

  const clipFor = (slot: SoundSlot): Clip | undefined => {
    const source = resolveSlot(slot, voices, voiceStatus)
    return source ? clips.get(urlOf(source)) : undefined
  }

  /** Makes the chant loop match what's wanted: playing only when asked for, unmuted and unlocked. */
  const syncChant = (): void => {
    if (!chantWanted || muted || !engine) {
      chant?.stop()
      chant = undefined
      return
    }
    if (chant) return
    const clip = clipFor('chant')
    if (!clip) return
    if (clip.status === 'ready') {
      chant = engine.loop(clip.buffer)
      chantSent = chantVolume
      chant.setGain(chantVolume)
    } else if (clip.status === 'loading') {
      // Still loading: try again once it settles (a failed voice then falls back).
      void clip.decoded?.then(syncChant)
    }
  }

  const unlock = (): void => {
    if (engine) return
    engine = host.createEngine()
    if (!engine) return
    engine.setMuted(muted)
    for (const clip of clips.values()) decode(clip, engine)
    syncChant()
  }

  return {
    start() {
      if (started) return
      started = true
      host.ignoreSilentSwitch()
      for (const name of GENERIC_SOUNDS) load(genericUrl(name, host.base))
      host.onFirstGesture(unlock)
    },
    loadVoices(pack) {
      voices = { ...pack }
      for (const file of Object.values(voices)) {
        if (file?.trim()) load(voiceUrl(file, host.base))
      }
    },
    play(slot) {
      const askedAt = host.now()
      const attempt = (): void => {
        if (muted || !engine) return
        const clip = clipFor(slot)
        if (!clip) return
        if (clip.status === 'ready') return engine.play(clip.buffer, SLOT_LIMIT[slot])
        if (clip.status === 'loading') {
          // Still loading: try again once it settles (a failed voice then falls back).
          void clip.decoded?.then(() => {
            if (clip.status !== 'loading' && host.now() - askedAt <= SOUND_LATE_PLAY) attempt()
          })
        }
      }
      attempt()
    },
    setChant(on) {
      chantWanted = on
      syncChant()
    },
    setChantGain(gain) {
      chantVolume = Math.min(1, Math.max(0, gain))
      if (chant && Math.abs(chantVolume - chantSent) >= CHANT_GAIN_STEP) {
        chantSent = chantVolume
        chant.setGain(chantVolume)
      }
    },
    isMuted: () => muted,
    setMuted(value) {
      muted = value
      saveMuted(value, host.storage)
      engine?.setMuted(value)
      syncChant()
    },
  }
}

// ---------- Browser ----------

/**
 * Web Audio on iOS follows the silent switch unless the page says it plays real sound (Safari 17+
 * has `navigator.audioSession`; elsewhere this does nothing). Without it most iPhones hear nothing.
 */
function ignoreSilentSwitch(): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (!session) return
  try {
    session.type = 'playback'
  } catch {
    // ignore: sound still plays when the switch is off
  }
}

/**
 * The audio graph: every source into a master gain (the mute), then a compressor; a loop through
 * its own gain (its volume) into the master. Copies of one buffer playing at once are counted, so
 * `play` can drop one above its limit. `createContext` is for tests; without it, `undefined` when
 * the browser has no Web Audio. Call it inside a user gesture (iOS).
 */
export function webAudioEngine(createContext?: () => AudioContext): SoundEngine | undefined {
  if (createContext === undefined) {
    if (typeof AudioContext === 'undefined') return undefined
    createContext = () => new AudioContext()
  }
  const context = createContext()
  // A compressor keeps a pile of overlapping sounds from clipping.
  const compressor = context.createDynamicsCompressor()
  const master = context.createGain()
  master.connect(compressor).connect(context.destination)
  // Older iOS only unlocks a context that plays something inside the gesture: one silent sample.
  const silence = context.createBufferSource()
  silence.buffer = context.createBuffer(1, 1, 22050)
  silence.connect(context.destination)
  silence.start()
  // iOS suspends the context after interruptions (calls, backgrounding); a tap may resume it.
  const wake = (): void => {
    if (context.state !== 'running') void context.resume().catch(() => {})
  }
  wake()
  const playing = new Map<unknown, number>()
  return {
    decode: (data) => context.decodeAudioData(data),
    play(buffer, limit) {
      const copies = playing.get(buffer) ?? 0
      if (copies >= limit) return
      wake()
      // A fresh source node per call: sources are one-shot, and this lets sounds overlap.
      const source = context.createBufferSource()
      source.buffer = buffer as AudioBuffer
      source.connect(master)
      playing.set(buffer, copies + 1)
      source.onended = () => {
        const left = (playing.get(buffer) ?? 1) - 1
        if (left > 0) playing.set(buffer, left)
        else playing.delete(buffer)
        source.disconnect()
      }
      source.start()
    },
    loop(buffer) {
      wake()
      const volume = context.createGain()
      volume.gain.value = 0
      volume.connect(master)
      const source = context.createBufferSource()
      source.buffer = buffer as AudioBuffer
      source.loop = true
      source.connect(volume)
      source.start()
      let stopped = false
      return {
        setGain(gain) {
          if (stopped) return
          volume.gain.setTargetAtTime(gain, context.currentTime, CHANT_GAIN_EASE / 1000 / 3)
        },
        stop() {
          if (stopped) return
          stopped = true
          try {
            source.stop()
          } catch {
            // ignore: already stopped
          }
          source.disconnect()
          volume.disconnect()
        },
      }
    },
    setMuted(value) {
      master.gain.setValueAtTime(value ? 0 : 1, context.currentTime)
    },
  }
}

export function browserAudioHost(): AudioHost {
  return {
    base: import.meta.env.BASE_URL,
    storage: defaultStorage(),
    fetch: (url) => fetch(url),
    createEngine: () => webAudioEngine(),
    // Capture phase on window, so it runs before a button's own handler and that first tap can
    // already ask for its sound. `touchend` (not `touchstart`) is what iOS Safari accepts.
    onFirstGesture(callback) {
      const events = ['touchend', 'click', 'keydown'] as const
      const onGesture = (): void => {
        for (const type of events) window.removeEventListener(type, onGesture, true)
        callback()
      }
      for (const type of events) window.addEventListener(type, onGesture, true)
    },
    ignoreSilentSwitch,
    now: () => performance.now(),
  }
}
