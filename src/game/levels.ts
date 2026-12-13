// A place's levels: once a place is won (level 0, the base: the game as it always was), it can be
// played again at levels 1–5, each harder than the one before. The effects add up: a level has
// its own and every one below it (tuning.ts "Place levels"):
// - level 1: the crowd is tougher (every row's health times LEVEL_CROWD_HEALTH; The Choir's spat
//   groups take the row's health, so theirs too);
// - level 2: the mini-bosses have LEVEL_MINI_BOSS_HEALTH times the health and walk
//   LEVEL_MINI_BOSS_SPEED times faster;
// - level 3: less food (its weight in a broken object's drop times LEVEL_FOOD; the XP piles and
//   magnets take the rest);
// - level 4: the final boss walks LEVEL_FINAL_SPEED times faster and its rings come
//   LEVEL_FINAL_RINGS times as often;
// - level 5: every walking shouter walks LEVEL_CROWD_SPEED times faster.
// `withLevel` folds them into a place's config. Extra time and the daily game are always played at
// level 0. Which levels are open, and the pay, are the save's business (progress/); this file is pure.

import type { RunConfig } from './run.ts'
import {
  LEVEL_CROWD_HEALTH,
  LEVEL_CROWD_SPEED,
  LEVEL_FINAL_RINGS,
  LEVEL_FINAL_SPEED,
  LEVEL_FOOD,
  LEVEL_MINI_BOSS_HEALTH,
  LEVEL_MINI_BOSS_SPEED,
  MAX_PLACE_LEVEL,
} from './tuning.ts'
import type { EnemyKindTuning } from './types.ts'

/** `level` as a whole level from 0 to MAX_PLACE_LEVEL. */
function clampLevel(level: number): number {
  return Number.isFinite(level) ? Math.min(MAX_PLACE_LEVEL, Math.max(0, Math.floor(level))) : 0
}

/** One kind of the crowd's table at `level`: the mini-bosses (2), the final (4), the walking crowd (5). */
function kindAt(kind: EnemyKindTuning, level: number): EnemyKindTuning {
  if (kind.fixed) return kind
  if (!kind.boss) return level >= 5 ? { ...kind, speed: kind.speed * LEVEL_CROWD_SPEED } : kind
  if (kind.final) return level >= 4 ? { ...kind, speed: kind.speed * LEVEL_FINAL_SPEED } : kind
  return { ...kind, health: kind.health * LEVEL_MINI_BOSS_HEALTH, speed: kind.speed * LEVEL_MINI_BOSS_SPEED }
}

/**
 * `config` at the place's `level` (clamped to 0..MAX_PLACE_LEVEL; a new object, `config` is
 * untouched): every level's effect up to `level` folded into the crowd's kinds and table, the
 * objects' food weight and the final's rings, and `placeLevel` set. Meant for a place's config at
 * level 0 (places.ts `placeConfig`, after the shop and the character); `config` itself at level 0,
 * when it is already at `level`, and for extra time or a daily run (always played at level 0).
 */
export function withLevel(config: RunConfig, level: number): RunConfig {
  const n = clampLevel(level)
  if (n === 0 || config.placeLevel === n || config.extra || config.daily !== null) return config
  const { crowd, objects, choir } = config
  const waves = crowd.waves.map((w) => ({ ...w, health: (w.health > 0 ? w.health : 1) * LEVEL_CROWD_HEALTH }))
  const kinds = n >= 2 ? crowd.kinds.map((k) => kindAt(k, n)) : crowd.kinds
  return {
    ...config,
    placeLevel: n,
    crowd: { ...crowd, kinds, waves },
    objects: n >= 3 ? { ...objects, drops: { ...objects.drops, food: objects.drops.food * LEVEL_FOOD } } : objects,
    choir: n >= 4 ? { ...choir, ringEvery: choir.ringEvery / LEVEL_FINAL_RINGS } : choir,
  }
}
