// The revive, a one-time purchase from the shop (progress/upgrades.ts): once a run, the hit that
// takes Hagy's health to 0 doesn't end it. He comes back at half his max health, every ordinary
// shouter whose body reaches within a few metres of him is gone (no XP, no kill, no rage, like
// the crowd The Choir pulls in), and he is protected for a while, long enough to walk clear of a
// boss (bosses, and the static things they put down, are left where they are). `revive` is sent
// right after that `hurt`, instead of `runOver`. No draw from any generator, so replays are untouched.

import { killEnemy } from './enemies.ts'
import type { Run } from './run.ts'
import { REVIVE_CLEAR_RADIUS, REVIVE_HEALTH, REVIVE_PROTECTION } from './tuning.ts'
import type { Ms } from './types.ts'

/** The revive's numbers (`RunConfig.revive`); the shop's purchase sets `count`. */
export interface ReviveTuning {
  /** Revives a run starts with: 0 until bought, then 1. */
  readonly count: number
  /** Share of max health he comes back with. */
  readonly health: number
  /** Ordinary shouters whose body reaches within this many metres of him are gone. */
  readonly radius: number
  /** ms he is protected after coming back. */
  readonly protection: Ms
}

export const REVIVE_TUNING: ReviveTuning = {
  count: 0,
  health: REVIVE_HEALTH,
  radius: REVIVE_CLEAR_RADIUS,
  protection: REVIVE_PROTECTION,
}

/**
 * Hagy's health just reached 0: if the run has a revive left, uses it (he comes back, the clear,
 * the protection, `revive` sent) and returns true; otherwise changes nothing and returns false.
 */
export function reviveHagy(run: Run): boolean {
  if (run.revives <= 0) return false
  const tuning = run.config.revive
  const { hagy, enemies } = run
  run.revives--
  hagy.health = Math.max(1, run.stats.hagy.maxHealth * tuning.health)
  hagy.protection = Math.max(run.stats.hagy.protection, tuning.protection)
  const kinds = run.config.crowd.kinds
  let cleared = 0
  for (let i = 0; i < enemies.capacity; i++) {
    if (enemies.alive[i] === 0) continue
    const stats = kinds[enemies.kind[i]]
    if (stats.boss || stats.fixed === true) continue
    const reach = tuning.radius + stats.radius
    const dx = enemies.x[i] - hagy.x
    const dy = enemies.y[i] - hagy.y
    if (dx * dx + dy * dy < reach * reach && killEnemy(enemies, i)) cleared++
  }
  run.events.push({ type: 'revive', health: hagy.health, cleared, radius: tuning.radius })
  return true
}
