// How much the phone can take. A frame-time monitor: frames are averaged in windows, and a slow
// window first drops the particle level one step; once the particles are off, a window slower
// still (below 25 frames a second) lowers the crowd's cap one step (ENEMY_CAP_STEPS), which main
// passes to `step` as `limits.enemyCap`. Neither climbs back in that page load, so a phone on the
// edge doesn't flicker between levels. The cap's own, lower bar keeps a phone at 30 frames a
// second (an iPhone in Low Power Mode) at the full crowd: it loses only the particles.
//
// `effectsFor` turns the particle level, and the player's `prefers-reduced-motion`, into what the
// effects do: fewer and slower particles, a softer tint, and no screen shake. The level also caps
// the damage numbers on the street (DAMAGE_NUMBER_CAPS); reduced motion doesn't change that cap.
//
// Pure apart from the `Quality` it changes in place (once per frame, allocating nothing): main
// feeds it each frame's time (the loop's clamped step) and reads the media query.

import type { RunLimits } from '../game/run.ts'
import {
  DAMAGE_NUMBER_CAPS,
  ENEMY_CAP_STEPS,
  QUALITY_CAP_SLOW_FRAME,
  QUALITY_SLOW_FRAME,
  QUALITY_WARMUP,
  QUALITY_WINDOW,
} from '../game/tuning.ts'
import type { Ms } from '../game/types.ts'

/** Particle levels, best first. */
export const PARTICLE_LEVELS = ['high', 'medium', 'low', 'off'] as const
export type ParticleLevel = (typeof PARTICLE_LEVELS)[number]

export interface QualityTuning {
  /** Frames averaged for each judgement. */
  readonly window: number
  /** A window averaging longer frames than this drops the particles one level. */
  readonly slowFrame: Ms
  /** With the particles off, a window averaging longer frames than this lowers the cap one step. */
  readonly capSlowFrame: Ms
  /** Frames ignored first. */
  readonly warmup: number
  /** The crowd's cap at each step, best first. */
  readonly caps: readonly number[]
}

export const QUALITY_TUNING: QualityTuning = {
  window: QUALITY_WINDOW,
  slowFrame: QUALITY_SLOW_FRAME,
  capSlowFrame: QUALITY_CAP_SLOW_FRAME,
  warmup: QUALITY_WARMUP,
  caps: ENEMY_CAP_STEPS,
}

export interface Quality {
  level: ParticleLevel
  /** The step in `tuning.caps` the crowd's cap is at, from 0. */
  capStep: number
  /** The limits to pass to `step`; a new object only when the cap steps down. */
  limits: RunLimits
  /** Frames seen so far, warm-up included (counts only up to the end of the warm-up). */
  seen: number
  /** Frames in the current window, and their total time. */
  frames: number
  total: Ms
}

export function createQuality(
  level: ParticleLevel = 'high',
  capStep: number = 0,
  tuning: QualityTuning = QUALITY_TUNING,
): Quality {
  const step = Math.min(Math.max(0, capStep), tuning.caps.length - 1)
  return { level, capStep: step, limits: { enemyCap: tuning.caps[step] }, seen: 0, frames: 0, total: 0 }
}

/** One level down, or the same at the bottom. */
export function lowerLevel(level: ParticleLevel): ParticleLevel {
  const i = PARTICLE_LEVELS.indexOf(level)
  return PARTICLE_LEVELS[Math.min(PARTICLE_LEVELS.length - 1, i + 1)]
}

/**
 * Counts one frame that took `dt`, changing `q` in place. Steps of 0 (the first frame after a
 * start or resume, a pause's release) aren't frames and are skipped, as are the first `warmup`
 * frames. Each full window is judged on its average: slower than `slowFrame` drops the particles
 * one level; with the particles already off, slower than `capSlowFrame` lowers the cap one step
 * instead (one drop per window). Then a new window starts. Returns whether anything dropped.
 */
export function observeFrame(q: Quality, dt: Ms, tuning: QualityTuning = QUALITY_TUNING): boolean {
  if (!(dt > 0)) return false
  if (q.seen < tuning.warmup) {
    q.seen++
    return false
  }
  q.frames++
  q.total += dt
  if (q.frames < tuning.window) return false
  const average = q.total / q.frames
  q.frames = 0
  q.total = 0
  if (q.level !== 'off') {
    if (average <= tuning.slowFrame) return false
    q.level = lowerLevel(q.level)
    return true
  }
  if (average <= tuning.capSlowFrame || q.capStep >= tuning.caps.length - 1) return false
  q.capStep++
  q.limits = { enemyCap: tuning.caps[q.capStep] }
  return true
}

/** The `?debug` panel's word for it: the particle level, and the cap step once it has dropped. */
export function qualityLabel(q: Quality): string {
  return q.capStep === 0 ? q.level : `${q.level} · cap ${q.limits.enemyCap}`
}

// ---------- What the effects do ----------

export interface Effects {
  /** Share of each burst's particles that are emitted (0: none). */
  readonly particles: number
  /** Particle speeds (and how fast they fall and spin) are multiplied by this. */
  readonly speed: number
  /** A burst's tint over the street is this times its own strength (0: no tint). */
  readonly flash: number
  /** A burst's screen shake is this times its own size (0: none). */
  readonly shake: number
  /** Damage numbers on the street at once, at most (render/damage-numbers.ts). */
  readonly numbers: number
}

const LEVEL_SHARE: Readonly<Record<ParticleLevel, number>> = {
  high: 1,
  medium: 0.5,
  low: 0.25,
  off: 0,
}

/** Reduced motion: at most this share of particles, this much of their speed, a softer tint, no shake. */
const CALM = { particles: 0.3, speed: 0.4, flash: 0.5, shake: 0 }

/** Every level's effects, made once, so a frame's lookup allocates nothing. */
const TABLE: Readonly<Record<ParticleLevel, readonly [Effects, Effects]>> = (() => {
  const table = {} as Record<ParticleLevel, readonly [Effects, Effects]>
  PARTICLE_LEVELS.forEach((level, i) => {
    const share = LEVEL_SHARE[level]
    const numbers = DAMAGE_NUMBER_CAPS[i]
    table[level] = [
      { particles: share, speed: 1, flash: 1, shake: 1, numbers },
      { particles: Math.min(share, CALM.particles), speed: CALM.speed, flash: CALM.flash, shake: CALM.shake, numbers },
    ]
  })
  return table
})()

/** The effects for a particle level, calmer when the player asked the system for reduced motion. */
export function effectsFor(level: ParticleLevel, reducedMotion: boolean): Effects {
  return TABLE[level][reducedMotion ? 1 : 0]
}
