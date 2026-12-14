// What an opened chest gives. Every mini-boss leaves one where it fell (bosses.ts), and every elite
// a small one that holds 1 (events.ts); Hagy opens it by walking over it (loot.ts `stepLoot`). First its size: how many rewards it holds, one draw
// from the objects' stream over `ChestTuning.sizes` by their `weights`, moved toward the bigger
// sizes by the luck passive (`run.stats.chestLuck` steps of `luckShift`) (no draw, CHEST_FIRST_SIZE,
// for the first chest of a run with `first`, which the save sets until a chest has ever been
// opened). Then that many rewards, each picked after the one before was given (so what is left to
// level is checked each time), in this order:
//
// 1. a ready evolution (the first of `readyEvolutions`, in the order he got the weapons; no draw),
//    applied through `applyOffer` like the card, so the weapon is used at once and `evolve` is sent
//    (the secret one, weapons.ts `SECRET`, too: the reel names it, as it is already made);
//    with none, a ready merge (the first of `readyMerges`; no draw), the same way, sending `merge`;
// 2. otherwise one level on something he holds that isn't full and isn't blocked: a weapon below
//    its top level and not evolved, or a passive below its top level, picked with one draw from
//    the objects' stream (`run.objects.rng`, never `run.rng`, so a chest never shifts the cards),
//    also through `applyOffer`;
// 3. otherwise health, as much as the level-up health filler gives, with a `heal` from `chest`,
//    when at least `loot.foodMinMissing` health is missing (food's rule);
// 4. otherwise coins, as many as the level-up coins filler gives, added to the run's coins. So a
//    chest always opens: it never stays on the ground.
//
// After 1 or 2 the run's numbers are recomputed (`run.stats = statsFor(run)`), as after a pick.
// The biggest size is the jackpot: its `jackpotCoins` go to the run's coins as well. Opening sends
// `{ type: 'chest', size, rewards, jackpot, x, y, reel }` (where the chest lay) after what the
// rewards themselves sent. With its reel, the run then holds (`run.chest`, run.ts `held`) until a
// `closeChest`, which lets a level-up reached meanwhile open its cards (`openChoice` waits for it).

import { applyOffer, openChoice, readyCards } from './offers.ts'
import { statsFor } from './passives.ts'
import type { Run } from './run.ts'
import { CHEST_FIRST_SIZE, CHEST_JACKPOT_COINS, CHEST_LUCK_SHIFT, CHEST_SIZES, CHEST_WEIGHTS } from './tuning.ts'
import type { ChestReward } from './types.ts'
import { SECRET, topLevel } from './weapons.ts'

/** The chest's numbers a run reads (`RunConfig.chest`), so the save and later luck can pass changed copies. */
export interface ChestTuning {
  /** How many rewards a chest can hold, smallest first; the last (the biggest) is the jackpot. */
  readonly sizes: readonly number[]
  /** Each size's share of the draw, in `sizes`' order. */
  readonly weights: readonly number[]
  /**
   * How far one step of luck (`RunStats.chestLuck`) moves each weight, in `sizes`' order (a weight
   * never goes below 0; a missing entry doesn't move).
   */
  readonly luckShift: readonly number[]
  /** Coins the jackpot adds to the run's coins, on top of its rewards. */
  readonly jackpotCoins: number
  /** The run's first chest holds CHEST_FIRST_SIZE, with no draw (the first chest ever, from the save). */
  readonly first: boolean
}

export const CHEST_TUNING: ChestTuning = {
  sizes: CHEST_SIZES,
  weights: CHEST_WEIGHTS,
  luckShift: CHEST_LUCK_SHIFT,
  jackpotCoins: CHEST_JACKPOT_COINS,
  first: false,
}

/** A chest's one level on a weapon or passive he holds (also the card that would give it). */
export type ChestLevel = Extract<ChestReward, { kind: 'weapon' | 'passive' }>

/**
 * The levels a chest can give now (each the card that would give it, at its new level), in a fixed order (weapons
 * in the order he got them, then passives in the order he got them): each weapon he holds below
 * its top level and not evolved, each passive he holds below the top passive level. Nothing
 * blocked (`run.blocked`) is levelled: a block holds for the chest as for the cards.
 */
export function chestLevels(run: Run): ChestLevel[] {
  const levels: ChestLevel[] = []
  for (const w of run.weapons) {
    if (run.blocked.includes(`weapon:${w.id}`)) continue
    if (!w.evolved && w.level < topLevel(run.config.weapons[w.id])) {
      levels.push({ kind: 'weapon', id: w.id, level: w.level + 1 })
    }
  }
  for (const p of run.passives) {
    if (run.blocked.includes(`passive:${p.id}`)) continue
    if (p.level < run.config.offers.passiveLevels) levels.push({ kind: 'passive', id: p.id, level: p.level + 1 })
  }
  return levels
}

/**
 * What a chest opened now would give, by the order above. Picking a level takes one draw from the
 * objects' stream, so call this only to open a chest (`openChest`); the other rules draw nothing.
 */
export function chestReward(run: Run): ChestReward {
  const ready = readyCards(run)[0]
  if (ready !== undefined && ready.kind === 'evolve') {
    if (ready.secret === true) return { kind: 'evolve', weapon: ready.id, evolved: SECRET.evolved }
    const evolved = run.config.weapons[ready.id].evolved
    if (evolved !== null) return { kind: 'evolve', weapon: ready.id, evolved }
  }
  if (ready !== undefined && ready.kind === 'merge') return { kind: 'merge', merged: ready.id }
  const levels = chestLevels(run)
  if (levels.length > 0) {
    return levels[Math.min(levels.length - 1, Math.floor(run.objects.rng.next() * levels.length))]
  }
  const { hagy } = run
  const max = run.stats.hagy.maxHealth
  if (!(max - hagy.health >= run.config.loot.foodMinMissing)) return { kind: 'coins', amount: run.config.offers.fillerCoins }
  const amount = Math.min(max, hagy.health + run.config.offers.fillerHealth) - hagy.health
  return { kind: 'health', amount }
}

/** Size `k`'s weight with `luck` steps of luck: its weight plus `luck` of its shift, never below 0. */
export function chestWeight(tuning: ChestTuning, k: number, luck: number): number {
  return Math.max(0, (tuning.weights[k] ?? 0) + luck * (tuning.luckShift[k] ?? 0))
}

/**
 * The size of the chest opened now: CHEST_FIRST_SIZE with no draw for the run's first chest with
 * `first`, otherwise one draw from the objects' stream over `sizes` by `weights`, with luck's
 * steps (`run.stats.chestLuck`) moved in (`chestWeight`).
 */
export function chestSize(run: Run): number {
  const tuning = run.config.chest
  if (tuning.first && run.chestsOpened === 0) return CHEST_FIRST_SIZE
  const luck = run.stats.chestLuck
  let total = 0
  for (let k = 0; k < tuning.sizes.length; k++) total += chestWeight(tuning, k, luck)
  let roll = run.objects.rng.next() * total
  for (let k = 0; k < tuning.sizes.length; k++) {
    roll -= chestWeight(tuning, k, luck)
    if (roll < 0) return tuning.sizes[k]
  }
  return tuning.sizes[tuning.sizes.length - 1]
}

/** Gives one reward (what `chestReward` picked), sending what it sends. */
function giveReward(run: Run, reward: ChestReward): void {
  switch (reward.kind) {
    case 'evolve':
      applyOffer(run, reward.evolved === SECRET.evolved ? { kind: 'evolve', id: reward.weapon, secret: true } : { kind: 'evolve', id: reward.weapon })
      run.stats = statsFor(run)
      break
    case 'merge':
      applyOffer(run, { kind: 'merge', id: reward.merged })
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
    case 'coins':
      run.coins += reward.amount
      break
  }
}

/**
 * Opens a chest lying at (`x`, `y`; Hagy's feet if not given): draws its size (`chestSize`), gives
 * that many rewards one after another (`chestReward` each time), adds the jackpot's coins for the
 * biggest size, counts it (`run.chestsOpened`) and sends `chest` with that place. With `reel`, the
 * run then holds on it (`run.chest`) until `closeChest`. Returns the rewards, in order.
 *
 * With a `fixed` size (an elite's small chest, events.ts: 1), there is no draw for the size, it is
 * never the jackpot and it isn't counted in `run.chestsOpened`, so the run's first boss chest
 * still holds CHEST_FIRST_SIZE (`ChestTuning.first`) and the save's "a chest was ever opened" is
 * about the bosses' chests.
 */
export function openChest(
  run: Run,
  x: number = run.hagy.x,
  y: number = run.hagy.y,
  reel: boolean = true,
  fixed: number | null = null,
): readonly ChestReward[] {
  const { sizes, jackpotCoins } = run.config.chest
  const size = fixed ?? chestSize(run)
  const rewards: ChestReward[] = []
  for (let k = 0; k < size; k++) {
    const reward = chestReward(run)
    giveReward(run, reward)
    rewards.push(reward)
  }
  const jackpot = fixed === null && sizes.length > 0 && size === sizes[sizes.length - 1]
  if (jackpot) {
    run.coins += jackpotCoins
    run.jackpots++
  }
  if (fixed === null) run.chestsOpened++
  run.events.push({ type: 'chest', size, rewards, jackpot, x, y, reel })
  if (reel) run.chest = { size, rewards }
  return rewards
}

/**
 * Closes the open chest's reel: the run goes on, and a level-up its tokens reached while it was
 * open opens now (`openChoice`), so the cards follow the chest. Returns false (and changes
 * nothing) when no chest is open.
 */
export function closeChest(run: Run): boolean {
  if (run.chest === null) return false
  run.chest = null
  openChoice(run)
  return true
}
