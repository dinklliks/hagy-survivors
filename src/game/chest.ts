// What an opened chest gives. Every mini-boss leaves one where it fell (bosses.ts); Hagy opens it
// by walking over it (loot.ts `stepLoot`). The run doesn't pause and no choice opens: the chest
// picks for him, in this order:
//
// 1. a ready evolution (the first of `readyEvolutions`, in the order he got the weapons; no draw),
//    applied through `applyOffer` like the card, so the weapon is used at once and `evolve` is sent;
// 2. otherwise one level on something he holds that isn't full: a weapon below its top level and
//    not evolved, or a passive below its top level, picked with one draw from the objects' stream
//    (`run.objects.rng`, never `run.rng`, so a chest never shifts the cards), also through
//    `applyOffer`;
// 3. otherwise health, as much as the level-up health filler gives, with a `heal` from `chest`. If
//    less than `loot.foodMinMissing` health is missing (food's rule, so a crumb of regen can't use
//    one up) the chest isn't opened and stays on the ground until he is hurt.
//
// After 1 or 2 the run's numbers are recomputed (`run.stats = statsFor(run)`), as after a pick.
// Opening sends `{ type: 'chest', reward, x, y }` (where the chest lay) after what the reward itself sent.

import { applyOffer, readyEvolutions } from './offers.ts'
import { statsFor } from './passives.ts'
import type { Run } from './run.ts'
import type { ChestReward } from './types.ts'
import { topLevel } from './weapons.ts'

/** A chest's one level on a weapon or passive he holds (also the card that would give it). */
export type ChestLevel = Extract<ChestReward, { kind: 'weapon' | 'passive' }>

/**
 * The levels a chest can give now (each the card that would give it, at its new level), in a fixed order (weapons
 * in the order he got them, then passives in the order he got them): each weapon he holds below
 * its top level and not evolved, each passive he holds below the top passive level.
 */
export function chestLevels(run: Run): ChestLevel[] {
  const levels: ChestLevel[] = []
  for (const w of run.weapons) {
    if (!w.evolved && w.level < topLevel(run.config.weapons[w.id])) {
      levels.push({ kind: 'weapon', id: w.id, level: w.level + 1 })
    }
  }
  for (const p of run.passives) {
    if (p.level < run.config.offers.passiveLevels) levels.push({ kind: 'passive', id: p.id, level: p.level + 1 })
  }
  return levels
}

/**
 * What a chest opened now would give, by the order above, or `null` when it would give nothing
 * (everything full and not enough health missing). Picking a level takes one draw from the
 * objects' stream, so call this only to open a chest (`openChest`); the other rules draw nothing.
 */
export function chestReward(run: Run): ChestReward | null {
  const evolution = readyEvolutions(run)[0]
  if (evolution !== undefined && evolution.kind === 'evolve') {
    const evolved = run.config.weapons[evolution.id].evolved
    if (evolved !== null) return { kind: 'evolve', weapon: evolution.id, evolved }
  }
  const levels = chestLevels(run)
  if (levels.length > 0) {
    return levels[Math.min(levels.length - 1, Math.floor(run.objects.rng.next() * levels.length))]
  }
  const { hagy } = run
  const max = run.stats.hagy.maxHealth
  if (!(max - hagy.health >= run.config.loot.foodMinMissing)) return null
  const amount = Math.min(max, hagy.health + run.config.offers.fillerHealth) - hagy.health
  return { kind: 'health', amount }
}

/**
 * Opens a chest lying at (`x`, `y`; Hagy's feet if not given): decides its reward (`chestReward`),
 * gives it and sends `chest` with that place. Returns the reward, or `null` when there was nothing
 * to give (the chest stays where it lies).
 */
export function openChest(run: Run, x: number = run.hagy.x, y: number = run.hagy.y): ChestReward | null {
  const reward = chestReward(run)
  if (reward === null) return null
  switch (reward.kind) {
    case 'evolve':
      applyOffer(run, { kind: 'evolve', id: reward.weapon })
      run.stats = statsFor(run)
      break
    case 'weapon':
    case 'passive':
      applyOffer(run, reward)
      run.stats = statsFor(run)
      break
    case 'health': {
      const { hagy } = run
      hagy.health += reward.amount
      run.events.push({ type: 'heal', amount: reward.amount, health: hagy.health, from: 'chest', look: null })
      break
    }
  }
  run.events.push({ type: 'chest', reward, x, y })
  return reward
}
