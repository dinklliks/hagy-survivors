// Builds the synthesized generic sounds in public/sounds/generic/. Not part of the app or the build;
// run by hand when the sounds need remaking:
//
//   node scripts/make-sounds.mjs
//
// Based on chagai3's script of the same name (its WAV writer, filters and seeded PRNG). Every sound
// here is made from scratch (oscillators, filtered noise, a seeded PRNG), so each run writes the
// same files and there are no third-party rights. The five WAVs copied from chagai3
// (whistle-short, whistle-long, crowd-ooh, cheer, hagy-burst) aren't touched; see the README for
// where they come from.
//
// Output: 24 kHz mono 16-bit WAV, which every browser (iOS Safari included) decodes. Kept short so
// the whole set loads fast on mobile data, with the deep bass filtered out (phone speakers can't
// play it, and it only eats loudness) and peaks scaled, never clipped.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 24000
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sounds', 'generic')

// ---------- WAV output ----------

function writeWav(name, samples) {
  const n = samples.length
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0, 'ascii')
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVEfmt ', 8, 'ascii')
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20) // PCM
  b.writeUInt16LE(1, 22) // mono
  b.writeUInt32LE(RATE, 24)
  b.writeUInt32LE(RATE * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36, 'ascii')
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, name), b)
  console.log(`${name}: ${(n / RATE).toFixed(2)}s, ${b.length} bytes`)
}

// ---------- helpers ----------

const sec = (s) => Math.round(s * RATE)

/** Scales so the loudest sample is `peak` (below 1: no clipping). */
function normalize(samples, peak) {
  let max = 0
  for (const v of samples) max = Math.max(max, Math.abs(v))
  return max === 0 ? samples : samples.map((v) => (v * peak) / max)
}

/** Linear fades at both ends (fade lengths in seconds). */
function fade(samples, fadeIn, fadeOut) {
  const out = Float64Array.from(samples)
  const a = sec(fadeIn)
  const b = sec(fadeOut)
  for (let i = 0; i < a && i < out.length; i++) out[i] *= i / a
  for (let i = 0; i < b && i < out.length; i++) out[out.length - 1 - i] *= i / b
  return out
}

/** RBJ band-pass biquad (constant 0 dB peak gain). `setFreq` retunes it, for sweeps. */
function bandpass(freq, q) {
  let b0, b2, a1, a2
  const tune = (f) => {
    const w = (2 * Math.PI * f) / RATE
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    b0 = alpha / a0
    b2 = -alpha / a0
    a1 = (-2 * Math.cos(w)) / a0
    a2 = (1 - alpha) / a0
  }
  tune(freq)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  const filter = (x) => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y
    return y
  }
  filter.setFreq = tune
  return filter
}

/** One-pole low-pass. */
function lowpass(freq) {
  const k = 1 - Math.exp((-2 * Math.PI * freq) / RATE)
  let y = 0
  return (x) => (y += k * (x - y))
}

/** One-pole high-pass. */
function highpass(freq) {
  const low = lowpass(freq)
  return (x) => x - low(x)
}

/**
 * Takes out what a phone speaker can't play (two one-pole high-passes, 12 dB an octave below
 * ~200 Hz), so the sound's loudness goes into what you hear.
 */
function forPhones(samples, freq = 200) {
  const a = highpass(freq)
  const b = highpass(freq)
  return samples.map((v) => b(a(v)))
}

/** Seeded PRNG (mulberry32) so every run writes the same files. */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Adds a soft bell/marimba note (a sine with a few quieter partials) into `out` at `at` seconds. */
function bell(out, at, freq, decay, gain, phase0 = 0) {
  const partials = [
    [1, 1],
    [2, 0.3],
    [3, 0.08],
  ]
  const start = sec(at)
  for (const [k, g] of partials) {
    let phase = phase0
    // Higher partials die away faster, like a struck bar.
    const tau = decay / k
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / RATE
      if (t > tau * 9) break
      phase += (freq * k) / RATE
      const env = Math.min(1, t / 0.003) * Math.exp(-t / tau)
      out[i] += Math.sin(2 * Math.PI * phase) * env * g * gain
    }
  }
}

// ---------- hit: a shouter silenced ----------

/**
 * A short, soft "pap": a dull tap with a small falling pitch and a click on contact. Many play a
 * second (at most three at once), so it is quick, quiet and not tiring.
 */
function hit() {
  const random = rng(101)
  const length = sec(0.13)
  const out = new Float64Array(length)
  const click = bandpass(3200, 1.5)
  const body = bandpass(1100, 1.3)
  let phase = 0
  for (let i = 0; i < length; i++) {
    const t = i / RATE
    const f = 280 + 320 * Math.exp(-t / 0.015)
    phase += f / RATE
    const tap = Math.sin(2 * Math.PI * phase) * Math.exp(-t / 0.035)
    const n = random() * 2 - 1
    out[i] = tap * 0.8 + body(n) * Math.exp(-t / 0.018) * 1.6 + click(n) * Math.exp(-t / 0.003) * 1.2
  }
  writeWav('hit.wav', normalize(fade(forPhones(out), 0.001, 0.04), 0.55))
}

// ---------- xp: "שקט" tokens picked up ----------

/** A tiny bright "pling": two quick bell notes a fourth apart (D6, G6). */
function xp() {
  const length = sec(0.22)
  const out = new Float64Array(length)
  bell(out, 0, 1174.7, 0.05, 0.8)
  bell(out, 0.045, 1568, 0.07, 1)
  writeWav('xp.wav', normalize(fade(out, 0.001, 0.05), 0.45))
}

// ---------- level-up: the cards come up ----------

/** A rising C major arpeggio of bell notes (C5 E5 G5 C6), the last one ringing, with a little sparkle. */
function levelUp() {
  const random = rng(131)
  const length = sec(0.9)
  const out = new Float64Array(length)
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((f, k) => {
    const last = k === notes.length - 1
    const at = k * 0.075
    // Two slightly detuned copies: a warmer, chorused note.
    bell(out, at, f * 0.998, last ? 0.4 : 0.18, last ? 0.75 : 0.6, random())
    bell(out, at, f * 1.002, last ? 0.4 : 0.18, last ? 0.75 : 0.6, random())
  })
  const sparkle = bandpass(6500, 2)
  const from = sec(0.225)
  for (let i = from; i < length; i++) {
    const t = (i - from) / RATE
    out[i] += sparkle(random() * 2 - 1) * Math.min(1, t / 0.01) * Math.exp(-t / 0.15) * 0.5
  }
  writeWav('level-up.wav', normalize(fade(forPhones(out), 0.002, 0.15), 0.8))
}

// ---------- evolve: a weapon turns into its evolved form ----------

/**
 * Bigger than a level-up: a fast run up two octaves (C5 to C7), then a wide shimmering chord
 * with twinkles on top. Clean tones, so it doesn't sound like the "חאגאי" burst's whoosh and buzz.
 */
function evolve() {
  const random = rng(151)
  const length = sec(1.3)
  const out = new Float64Array(length)
  const run = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093]
  const STEP = 0.045
  run.forEach((f, k) => bell(out, k * STEP, f, 0.12, 0.45 + k * 0.03, random()))
  // The chord: C5 G5 C6 E6 G6, each a detuned pair, swelling in and shimmering (a slow tremolo).
  const at = run.length * STEP
  const chord = [523.25, 783.99, 1046.5, 1318.5, 1568]
  for (const [k, f] of chord.entries()) {
    for (const detune of [0.996, 1.004]) {
      let phase = random()
      for (let i = sec(at); i < length; i++) {
        const t = i / RATE - at
        phase += (f * detune) / RATE
        const shimmer = 1 - 0.25 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 7 * t + k))
        const env = Math.min(1, t / 0.03) * Math.exp(-t / 0.5)
        out[i] += (Math.sin(2 * Math.PI * phase) + 0.2 * Math.sin(4 * Math.PI * phase)) * env * shimmer * 0.2
      }
    }
  }
  // Twinkles: short high pings scattered over the chord.
  for (let k = 0; k < 14; k++) {
    const when = at + 0.02 + random() * 0.6
    bell(out, when, 2400 + random() * 2200, 0.035, 0.15 + random() * 0.15, random())
  }
  writeWav('evolve.wav', normalize(fade(forPhones(out), 0.002, 0.25), 0.85))
}

// ---------- boss-warning: a boss is coming ----------

/**
 * Two blasts of a stadium horn, "BWAAM... BWAAM": a buzzy chord a half step apart (Bb3 and B3, so
 * it's tense), softened, each sagging a little at its end. Its body sits in the mids, where a
 * phone speaker plays it; the fundamentals only colour it.
 */
function bossWarning() {
  const random = rng(171)
  const length = sec(1.6)
  const out = new Float64Array(length)
  const BLAST = 0.6
  const tones = [233.08, 246.94, 466.16]
  for (const start of [0, 0.78]) {
    for (const [k, f0] of tones.entries()) {
      const soften = [lowpass(1600), lowpass(1600)]
      const brass = bandpass(900, 1)
      let phase = random()
      const from = sec(start)
      for (let i = from; i < from + sec(BLAST + 0.12) && i < length; i++) {
        const t = (i - from) / RATE
        // The sag: down a semitone over the last 0.15 s.
        const sag = t > BLAST - 0.15 ? 2 ** (-Math.min(1, (t - (BLAST - 0.15)) / 0.15) / 12) : 1
        const wobble = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t)
        phase += (f0 * sag * wobble) / RATE
        phase -= Math.floor(phase)
        const saw = 2 * phase - 1
        const env =
          Math.min(1, t / 0.03) * (t < BLAST ? 1 : Math.max(0, 1 - (t - BLAST) / 0.12)) * (1 - 0.15 * (t / BLAST))
        const tone = soften[1](soften[0](saw)) * 0.8 + brass(saw) * 0.5
        out[i] += tone * env * (k === 2 ? 0.35 : 0.5)
      }
    }
  }
  writeWav('boss-warning.wav', normalize(fade(forPhones(out), 0.002, 0.1), 0.8))
}

// ---------- break: a street object knocked over and broken ----------

/**
 * A short clatter: a hollow knock and a crack as it goes over, then a few bits skittering away,
 * each a little ping quieter and quicker than the last. Two may overlap, so it stays brief.
 */
function breakSound() {
  const random = rng(211)
  const length = sec(0.4)
  const out = new Float64Array(length)
  // The knock: a hollow body with a quick pitch drop, and the crack on top.
  const body = bandpass(700, 2.5)
  const crack = bandpass(2600, 1.2)
  let phase = 0
  for (let i = 0; i < sec(0.12); i++) {
    const t = i / RATE
    phase += (380 + 260 * Math.exp(-t / 0.012)) / RATE
    const n = random() * 2 - 1
    out[i] +=
      Math.sin(2 * Math.PI * phase) * Math.exp(-t / 0.03) * 0.7 +
      body(n) * Math.exp(-t / 0.025) * 2 +
      crack(n) * Math.exp(-t / 0.006) * 1.5
  }
  // The bits: short resonant ticks at rising gaps, fading as they settle.
  let at = 0.045
  for (let k = 0; k < 7; k++) {
    const ring = bandpass(1400 + random() * 3200, 8)
    const gain = 0.9 * Math.exp(-k / 3) * (0.6 + random() * 0.4)
    const from = sec(at)
    for (let i = 0; i < sec(0.04) && from + i < length; i++) {
      const t = i / RATE
      out[from + i] += ring(random() * 2 - 1) * Math.exp(-t / 0.007) * gain * 3
    }
    at += 0.025 + random() * 0.04
  }
  writeWav('break.wav', normalize(fade(forPhones(out), 0.001, 0.06), 0.55))
}

// ---------- eat: Hagy eats the food a broken object left ----------

/**
 * A quick bite: a crunchy "chomp" (crackling noise over a short falling tone, the jaw closing),
 * then a smaller second crunch as he chews.
 */
function eat() {
  const random = rng(231)
  const length = sec(0.3)
  const out = new Float64Array(length)
  for (const [at, size] of [
    [0, 1],
    [0.13, 0.55],
  ]) {
    const crunch = bandpass(2200, 1.1)
    const jaw = bandpass(900, 2)
    const from = sec(at)
    const dur = 0.09 * (0.6 + 0.4 * size)
    let phase = 0
    for (let i = 0; i < sec(dur) && from + i < length; i++) {
      const t = i / RATE
      const env = Math.min(1, t / 0.004) * Math.exp(-t / (0.035 * size + 0.01))
      // The crackle: noise whose loudness jumps from grain to grain.
      const grain = random() < 0.2 ? 1 : 0.25
      const n = (random() * 2 - 1) * grain
      phase += (520 - 200 * Math.min(1, t / dur)) / RATE
      out[from + i] +=
        (crunch(n) * 2.2 + jaw(n) * 1.2 + Math.sin(2 * Math.PI * phase) * 0.35) * env * size
    }
  }
  writeWav('eat.wav', normalize(fade(forPhones(out), 0.001, 0.05), 0.55))
}

// ---------- chest: Hagy opens the chest a mini-boss left ----------

/**
 * Adds a brassy note into `out` at `at` seconds: a softened saw with vibrato, swelling in quickly
 * and let go at its end (`random` starts its phase).
 */
function brassNote(out, random, at, dur, freq, gain) {
  const soften = lowpass(3200)
  const brass = bandpass(1800, 0.9)
  let phase = random()
  const from = sec(at)
  const release = 0.06
  for (let i = from; i < from + sec(dur + release) && i < out.length; i++) {
    const t = (i - from) / RATE
    const vibrato = 1 + 0.006 * Math.sin(2 * Math.PI * 6 * t) * Math.min(1, t / 0.15)
    phase += (freq * vibrato) / RATE
    phase -= Math.floor(phase)
    const saw = 2 * phase - 1
    const env = Math.min(1, t / 0.012) * (t < dur ? 1 - 0.25 * (t / dur) : Math.max(0, 0.75 * (1 - (t - dur) / release)))
    out[i] += (soften(saw) * 0.6 + brass(saw) * 0.8) * env * gain
  }
}

/**
 * A short bright fanfare: a brassy "ta-da-DAAA" (G5, C6, then E6 held over a C major chord),
 * softened saws through a brass band-pass, with a little bell sparkle on the last note. Brighter
 * and shorter than the boss horn, and brassier than the level-up's bells, so it reads apart.
 */
function chest() {
  const random = rng(251)
  const length = sec(0.85)
  const out = new Float64Array(length)
  const horn = (at, dur, freq, gain) => brassNote(out, random, at, dur, freq, gain)
  horn(0, 0.08, 783.99, 0.7)
  horn(0.1, 0.08, 1046.5, 0.75)
  // The held last note over its chord.
  for (const [f, g] of [
    [1318.5, 0.85],
    [1046.5, 0.4],
    [783.99, 0.35],
    [523.25, 0.3],
  ]) {
    horn(0.2, 0.5, f * (0.998 + random() * 0.004), g)
  }
  // The sparkle: a few high pings as the lid opens.
  for (let k = 0; k < 6; k++) bell(out, 0.22 + k * 0.05 + random() * 0.03, 2600 + random() * 1800, 0.05, 0.25, random())
  writeWav('chest.wav', normalize(fade(forPhones(out), 0.002, 0.12), 0.75))
}

// ---------- reel: the chest's reel spins over its sizes ----------

/**
 * A ratchet slowing to a stop: short wooden ticks, quick at first and further apart as the reel
 * slows, over about the reel's spin (CHEST_REEL_SPIN, 2.5 s), then a heavier "clack" as it lands.
 * Each tick is a burst of band-passed noise over a tiny pitched click, a little uneven.
 */
function reel() {
  const random = rng(271)
  const SPIN = 2.45
  const length = sec(SPIN + 0.25)
  const out = new Float64Array(length)
  const tick = (at, freq, gain, decay) => {
    const body = bandpass(freq, 3)
    const from = sec(at)
    let phase = random()
    for (let i = from; i < from + sec(decay * 8) && i < length; i++) {
      const t = (i - from) / RATE
      phase += (freq * 1.5) / RATE
      const env = Math.exp(-t / decay)
      out[i] += (body(random() * 2 - 1) * 2.2 + Math.sin(2 * Math.PI * phase) * 0.35) * env * gain
    }
  }
  // The gap between ticks grows from 45 ms to about 330 ms: the reel slowing down.
  let at = 0
  while (at < SPIN - 0.2) {
    const share = at / SPIN
    tick(at, 2300 + random() * 300, 0.55 + random() * 0.1, 0.006)
    at += 0.045 + 0.29 * share * share
  }
  // The landing: a lower, louder clack with a short ring.
  tick(SPIN, 1300, 1, 0.012)
  bell(out, SPIN, 1046.5, 0.08, 0.35)
  writeWav('reel.wav', normalize(fade(forPhones(out, 400), 0.001, 0.08), 0.6))
}

// ---------- jackpot: the reel lands on the biggest size ----------

/**
 * A short fanfare, bigger than the chest's: three quick brass notes up a C major chord (G5, C6,
 * E6), then G6 held over the whole chord, with a cascade of bell sparkles falling over it.
 */
function jackpot() {
  const random = rng(291)
  const length = sec(1.35)
  const out = new Float64Array(length)
  const horn = (at, dur, freq, gain) => brassNote(out, random, at, dur, freq, gain)
  horn(0, 0.07, 783.99, 0.65)
  horn(0.09, 0.07, 1046.5, 0.7)
  horn(0.18, 0.07, 1318.5, 0.75)
  // The held last note over its chord.
  for (const [f, g] of [
    [1568, 0.85],
    [1318.5, 0.4],
    [1046.5, 0.4],
    [783.99, 0.35],
    [523.25, 0.3],
  ]) {
    horn(0.28, 0.8, f * (0.998 + random() * 0.004), g)
  }
  // The cascade: bell pings falling from high to lower over the held chord.
  for (let k = 0; k < 12; k++) {
    bell(out, 0.3 + k * 0.06 + random() * 0.02, 3800 - k * 180 + random() * 200, 0.06, 0.22, random())
  }
  writeWav('jackpot.wav', normalize(fade(forPhones(out), 0.002, 0.2), 0.8))
}

// ---------- seller: the wandering seller's bell ----------

/**
 * A shop-door bell and a few coins: two quick high bell strikes a major third apart (E6 then C6),
 * the second ringing on, over a short jingle of small metallic pings falling into a pile. Lighter
 * and shorter than the chest's brass, so it reads as a shop, not a reward.
 */
function seller() {
  const random = rng(311)
  const length = sec(0.75)
  const out = new Float64Array(length)
  // The bell: each strike two slightly detuned copies, a warmer ring.
  bell(out, 0, 1318.5 * 0.999, 0.12, 0.8, random())
  bell(out, 0, 1318.5 * 1.001, 0.12, 0.8, random())
  bell(out, 0.11, 1046.5 * 0.999, 0.3, 0.85, random())
  bell(out, 0.11, 1046.5 * 1.001, 0.3, 0.85, random())
  // The coins: short, bright, uneven pings, closer together as they settle.
  let at = 0.2
  for (let k = 0; k < 7; k++) {
    bell(out, at, 3200 + random() * 1600, 0.025, 0.3 - k * 0.025, random())
    at += 0.05 - k * 0.004 + random() * 0.015
  }
  writeWav('seller.wav', normalize(fade(forPhones(out), 0.002, 0.12), 0.7))
}

// ---------- chant-loop: the crowd chanting "חאגאי" ----------

/** Vowel formants (F1, F2, F3 in Hz, with their weights). */
const VOWELS = {
  a: [
    [750, 1],
    [1200, 0.6],
    [2600, 0.18],
  ],
  i: [
    [300, 0.7],
    [2300, 0.7],
    [3000, 0.25],
  ],
}

/**
 * A stand chanting "חא-גא-י!" then three claps, over a murmuring crowd bed: a loop of 2.56 s (four
 * beats of 640 ms, The Choir's beat), its end meeting its start. Synthesized voices (a sawtooth
 * and breath through vowel formants), no recording. Everything is rendered a little past the
 * loop's length and the overhang is folded back onto its start, so sounds ringing over the seam
 * carry on into the next time round, and the bed crossfades into itself.
 */
function chantLoop() {
  const random = rng(191)
  const LOOP = 2.56
  const TAIL = 0.6
  const loopLength = sec(LOOP)
  const length = loopLength + sec(TAIL)
  const chant = new Float64Array(length)
  // "חא", "גא", "י": the last one higher and held, falling as it ends.
  const syllables = [
    { at: 0, dur: 0.24, vowel: 'a', consonant: 'ch', pitch: 2, fall: 0 },
    { at: 0.32, dur: 0.24, vowel: 'a', consonant: 'g', pitch: 0, fall: 0 },
    { at: 0.64, dur: 0.5, vowel: 'i', consonant: null, pitch: 5, fall: 3 },
  ]
  const VOICES = 26
  for (let v = 0; v < VOICES; v++) {
    const female = random() < 0.4
    const base = (female ? 235 : 140) * 2 ** ((random() - 0.5) * 0.5)
    const gain = 0.5 + random() * 0.5
    const spread = 1 + (random() - 0.5) * 0.1
    const vibRate = 4.5 + random() * 2
    for (const s of syllables) {
      const start = s.at + random() * 0.035
      const dur = s.dur * (0.9 + random() * 0.2)
      const filters = VOWELS[s.vowel].map(([f]) => bandpass(f * spread, 5))
      const weights = VOWELS[s.vowel].map(([, w]) => w)
      const from = sec(start)
      // The consonant: a breathy "ch" or a quick "g" burst just before the vowel.
      if (s.consonant) {
        const noise = bandpass(s.consonant === 'ch' ? 2200 : 1500, s.consonant === 'ch' ? 1 : 2)
        const consLength = sec(s.consonant === 'ch' ? 0.06 : 0.018)
        for (let i = 0; i < consLength; i++) {
          const t = i / consLength
          chant[from + i] += noise(random() * 2 - 1) * Math.sin(Math.PI * t) * gain * (s.consonant === 'ch' ? 0.5 : 0.7)
        }
      }
      const vowelFrom = from + sec(s.consonant === 'ch' ? 0.04 : 0.012)
      let phase = random()
      const vowelLength = sec(dur)
      for (let i = 0; i < vowelLength; i++) {
        const t = i / RATE
        const progress = i / vowelLength
        const semitones = s.pitch - s.fall * Math.max(0, (progress - 0.5) * 2)
        const f0 = base * 2 ** (semitones / 12) * (1 + 0.015 * Math.sin(2 * Math.PI * vibRate * t + v))
        phase += f0 / RATE
        phase -= Math.floor(phase)
        const source = 2 * phase - 1 + (random() - 0.5) * 0.4
        let voiced = 0
        for (let k = 0; k < filters.length; k++) voiced += filters[k](source) * weights[k]
        // A shouted syllable: quick to start, held, then let go.
        const env = Math.min(1, t / 0.025) * (progress < 0.7 ? 1 : Math.cos(((progress - 0.7) / 0.3) * (Math.PI / 2)))
        chant[vowelFrom + i] += voiced * env * gain * (s.vowel === 'i' ? 1.3 : 1)
      }
    }
  }
  // Three claps on the next beats, each one many hands, slightly apart.
  const clapFilter = bandpass(1500, 1.2)
  const claps = new Float64Array(length)
  for (const beat of [1.28, 1.6, 1.92]) {
    for (let h = 0; h < 30; h++) {
      const at = sec(beat + random() * 0.03)
      const gain = 0.4 + random() * 0.6
      for (let i = 0; i < sec(0.03); i++) claps[at + i] += (random() * 2 - 1) * Math.exp(-i / sec(0.006)) * gain
    }
  }
  for (let i = 0; i < length; i++) chant[i] += clapFilter(claps[i]) * 2.5

  // The bed: the stand's murmur, band-passed noise drifting slowly in loudness.
  const bed = new Float64Array(length)
  const murmur = [bandpass(600, 0.7), bandpass(1600, 1)]
  const drift = lowpass(2)
  for (let i = 0; i < length; i++) {
    const n = random() * 2 - 1
    const swell = 0.75 + Math.min(0.25, Math.abs(drift(random() * 2 - 1)) * 6)
    bed[i] = (murmur[0](n) * 0.7 + murmur[1](n) * 0.35) * swell
  }
  // Equal-power fades over the overhang: folded back, the bed's end crossfades into its start.
  const overhang = sec(TAIL)
  for (let i = 0; i < overhang; i++) {
    bed[i] *= Math.sqrt(i / overhang)
    bed[loopLength + i] *= Math.sqrt(1 - i / overhang)
  }
  // The bed sits under the chant: about a third of its loudness.
  const rms = (a) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length)
  const bedGain = (0.35 * rms(chant)) / rms(bed)
  const mixed = new Float64Array(length)
  for (let i = 0; i < length; i++) mixed[i] = chant[i] + bed[i] * bedGain

  // Filter before folding (the filters are linear, so what rings past the seam folds back too).
  const filtered = forPhones(mixed)
  const out = new Float64Array(loopLength)
  for (let i = 0; i < length; i++) out[i % loopLength] += filtered[i]
  writeWav('chant-loop.wav', normalize(out, 0.7))
}

chantLoop()
hit()
xp()
levelUp()
evolve()
bossWarning()
breakSound()
eat()
chest()
reel()
jackpot()
seller()
