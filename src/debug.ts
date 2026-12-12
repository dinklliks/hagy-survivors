// Developer switches in the address: `?debug` shows a small panel with frames per second, the
// live shouters against the cap, the quality level and the street objects standing; `?stress` fills the crowd to the cap the
// moment a run is made, to see the worst case at once (with CPU throttling in the dev tools).
// Neither changes the game otherwise.
//
// `debugFlags`, `createFpsMeter`, `debugText` and `fillCrowd` are pure (or touch only the pool)
// and tested; the panel touches the DOM and is checked in the dev server.

import { liveCount, spawnEnemy, type EnemyPool } from './game/enemies.ts'
import { createRng } from './game/rng.ts'
import { CROWD_TUNING, type CrowdTuning } from './game/spawner.ts'
import { DEBUG_FPS_WINDOW, STRESS_CLEAR_RADIUS } from './game/tuning.ts'
import type { Ms } from './game/types.ts'
import { waveRow } from './game/waves.ts'

// ---------- Flags ----------

export interface DebugFlags {
  /** `?debug`: the panel. */
  readonly debug: boolean
  /** `?stress`: every new run starts with the crowd at the cap. */
  readonly stress: boolean
}

/** The flags in a page address's query (`location.search`); a flag counts with or without a value. */
export function debugFlags(search: string): DebugFlags {
  const params = new URLSearchParams(search)
  return { debug: params.has('debug'), stress: params.has('stress') }
}

// ---------- Frames per second ----------

export interface FpsMeter {
  /** Call once per drawn frame with its time (ms); returns the average fps when a window closes, else null. */
  frame(now: Ms): number | null
}

/**
 * Averages frames over windows of `windowMs`, so the reading is steady enough to read. A gap
 * longer than a window (a pause, the cards, a hidden tab) starts a new window instead of counting.
 */
export function createFpsMeter(windowMs: Ms = DEBUG_FPS_WINDOW): FpsMeter {
  let start = -1
  let last = -1
  let frames = 0
  return {
    frame(now) {
      if (start < 0 || now < last || now - last > windowMs) {
        start = now
        last = now
        frames = 0
        return null
      }
      last = now
      frames++
      const span = now - start
      if (span < windowMs) return null
      const fps = (frames * 1000) / span
      start = now
      frames = 0
      return fps
    },
  }
}

/** The panel's line: `60 fps · 300/300 · full · obj 2` (the last, the street objects standing). */
export function debugText(fps: number, live: number, cap: number, quality: string, objects: number): string {
  return `${Math.round(fps)} fps · ${live}/${cap} · ${quality} · obj ${objects}`
}

// ---------- Stress ----------

/**
 * Spawns shouters into `pool` until `cap` are alive (or the pool is full), spread over the spawn
 * rectangle around (`cx`, `cy`) but no closer than STRESS_CLEAR_RADIUS, the kinds mixed by the
 * last row of the crowd's table by minute (the thickest crowd; never a boss, whose rate is 0).
 * Its own rng from `seed`, so the run's rng is untouched. Returns how many it placed.
 */
export function fillCrowd(
  pool: EnemyPool,
  cap: number,
  cx: number,
  cy: number,
  seed: number,
  tuning: CrowdTuning = CROWD_TUNING,
): number {
  const rng = createRng(seed)
  const rates = waveRow(tuning.waves, tuning.waves.length - 1).rates
  let total = 0
  for (let k = 0; k < tuning.kinds.length; k++) total += Math.max(0, rates[k] ?? 0)
  const halfW = tuning.spawnWidth / 2
  const halfH = tuning.spawnHeight / 2
  const clear2 = STRESS_CLEAR_RADIUS * STRESS_CLEAR_RADIUS
  let placed = 0
  while (liveCount(pool) < cap && pool.freeCount > 0) {
    // A few tries for a spot clear of Hagy (a rectangle too small for that takes the last one).
    let dx = 0
    let dy = 0
    for (let tries = 0; tries < 32; tries++) {
      dx = rng.range(-halfW, halfW)
      dy = rng.range(-halfH, halfH)
      if (dx * dx + dy * dy >= clear2) break
    }
    let kind = 0
    if (total > 0) {
      let pick = rng.next() * total
      for (let k = 0; k < tuning.kinds.length; k++) {
        pick -= Math.max(0, rates[k] ?? 0)
        if (pick < 0) {
          kind = k
          break
        }
      }
    }
    spawnEnemy(pool, kind, cx + dx, cy + dy, tuning.kinds)
    placed++
  }
  return placed
}

// ---------- The panel ----------

export interface DebugPanel {
  readonly el: HTMLDivElement
  update(text: string): void
}

/** A small read-only line under the HUD (its row, the level and the XP bar), in the play column's safe area (style.css). */
export function createDebugPanel(): DebugPanel {
  const el = document.createElement('div')
  el.className = 'debug-panel'
  el.dir = 'ltr'
  el.setAttribute('aria-hidden', 'true')
  return {
    el,
    update(text) {
      if (el.textContent !== text) el.textContent = text
    },
  }
}
