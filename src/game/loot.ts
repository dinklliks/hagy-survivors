// What lies on the street until Hagy walks over it: food and magnets, left by the broken street
// objects (objects.ts `breakMarked`), chests, left where a mini-boss fell (bosses.ts), and small
// chests, left where an elite fell (events.ts). Nothing here ever times out, flies or moves: food he can't eat
// yet (at full health) stays where it is and is eaten when he comes back hurt. Past a kind's limit
// the oldest of that kind goes, so the street never fills up.
//
// - Food heals a fixed amount (never past max health), sending `heal`, and only when at least
//   `foodMinMissing` health is missing.
// - A magnet sets every resting "שקט" token on the street flying to him (`vacuumXp`) and sends
//   `magnet`. It moves no food.
// - A chest gives what chest.ts `openChest` picks (1, 3 or 5 rewards: evolutions, levels, health
//   or coins) and sends `chest`. It always opens, at most one a step (a second waits on the ground).
// - A small chest gives exactly 1 reward (chest.ts `openChest` with size 1 and no reel: the run
//   doesn't hold, the HUD's banner shows it) and sends `chest`. It shares the chest's one a step.
//
// The items live in one small fixed pool of typed arrays; nothing here allocates per frame (an
// event object per heal is fine: a few a minute).

import { openChest } from './chest.ts'
import type { Run } from './run.ts'
import {
  FOOD_HEAL,
  FOOD_MIN_MISSING,
  LOOT_CHEST_LIMIT,
  LOOT_FOOD_LIMIT,
  LOOT_MAGNET_LIMIT,
  LOOT_POOL_SIZE,
  LOOT_RADIUS,
  LOOT_SMALL_CHEST_LIMIT,
} from './tuning.ts'
import type { FoodLook, GameEvent, LootKindId } from './types.ts'
import { vacuumXp } from './xp.ts'

/** The loot kinds; a kind's place in this list is the number the pool stores. */
export const LOOT_KINDS: readonly LootKindId[] = ['food', 'magnet', 'chest', 'small-chest']
export const LOOT_FOOD = 0
export const LOOT_MAGNET = 1
export const LOOT_CHEST = 2
export const LOOT_SMALL_CHEST = 3

/**
 * Every food look, in every place; a look's place in this list is the number the pool stores
 * (`look`). A place's objects leave only their own (`ObjectTuning.foods`).
 */
export const FOOD_LOOKS: readonly FoodLook[] = [
  'falafel',
  'watermelon',
  'ice-pop',
  'skewer',
  'cake',
  'bourekas',
  'schnitzel',
  'loof',
  'wafer',
  'corn',
  'beigele',
  'limonana',
  'seeds',
  'hot-dog',
  'shawarma',
]

/** The loot's numbers a run reads (`RunConfig.loot`), so upgrades and places can pass changed copies. */
export interface LootTuning {
  /** Most of each kind lying on the street at once; one more removes the oldest of that kind. */
  readonly limits: Readonly<Record<LootKindId, number>>
  /** Hagy picks one up once its centre is within his body's radius plus this, in metres. */
  readonly radius: number
  /** Health one food gives back (never past max health). */
  readonly foodHeal: number
  /** Food is eaten (and a chest with nothing but a filler to give heals rather than pays coins) only when at least this much health is missing. */
  readonly foodMinMissing: number
}

export const LOOT_TUNING: LootTuning = {
  limits: {
    food: LOOT_FOOD_LIMIT,
    magnet: LOOT_MAGNET_LIMIT,
    chest: LOOT_CHEST_LIMIT,
    'small-chest': LOOT_SMALL_CHEST_LIMIT,
  },
  radius: LOOT_RADIUS,
  foodHeal: FOOD_HEAL,
  foodMinMissing: FOOD_MIN_MISSING,
}

/**
 * The items on the ground, by slot. Slot `i` is in use while `alive[i]` is 1; a free slot's other
 * entries are stale. Loops go over `0..capacity` in slot order, so a seeded run replays the same way.
 */
export interface Loot {
  readonly capacity: number
  /** Where it lies, on the ground, in metres. */
  readonly x: Float64Array
  readonly y: Float64Array
  /** Its kind, by place in `LOOT_KINDS`. */
  readonly kind: Uint8Array
  /** Food's look, by place in `FOOD_LOOKS` (0 for anything else). */
  readonly look: Uint8Array
  /** When it was laid, as a count of items laid: the lowest live one of a kind is its oldest. */
  readonly order: Float64Array
  readonly alive: Uint8Array
  /** The next item's `order`. */
  placed: number
}

/** An empty pool with `capacity` slots. */
export function createLoot(capacity: number = LOOT_POOL_SIZE): Loot {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    kind: new Uint8Array(capacity),
    look: new Uint8Array(capacity),
    order: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    placed: 0,
  }
}

/** How many items of kind `kind` (every kind when -1) lie on the street. */
export function liveLoot(loot: Loot, kind: number = -1): number {
  let n = 0
  for (let i = 0; i < loot.capacity; i++) {
    if (loot.alive[i] === 1 && (kind < 0 || loot.kind[i] === kind)) n++
  }
  return n
}

/** The slot of the oldest live item of kind `kind` (every kind when -1), or -1 when there is none. */
export function oldestLoot(loot: Loot, kind: number = -1): number {
  let best = -1
  let bestOrder = Infinity
  for (let i = 0; i < loot.capacity; i++) {
    if (loot.alive[i] === 0 || (kind >= 0 && loot.kind[i] !== kind)) continue
    if (loot.order[i] < bestOrder) {
      best = i
      bestOrder = loot.order[i]
    }
  }
  return best
}

/**
 * Lays an item of kind `kind` (with food's `look`) at (`x`, `y`). When that kind is at its limit,
 * its oldest goes first; when the pool itself is full, the oldest item of any kind goes. Returns
 * its slot, or -1 when the kind's limit is 0 (nothing laid).
 */
export function placeLoot(
  loot: Loot,
  x: number,
  y: number,
  kind: number,
  look: number = 0,
  tuning: LootTuning = LOOT_TUNING,
): number {
  const limit = tuning.limits[LOOT_KINDS[kind]]
  if (!(limit > 0)) return -1
  if (liveLoot(loot, kind) >= limit) loot.alive[oldestLoot(loot, kind)] = 0
  let slot = loot.alive.indexOf(0)
  if (slot < 0) {
    slot = oldestLoot(loot)
    if (slot < 0) return -1
  }
  loot.alive[slot] = 1
  loot.x[slot] = x
  loot.y[slot] = y
  loot.kind[slot] = kind
  loot.look[slot] = look
  loot.order[slot] = loot.placed++
  return slot
}

const MAGNET: GameEvent = { type: 'magnet' }

/**
 * The loot's turn in a step, after the objects broke (so this step's drops are already down) and
 * before the tokens move (so a magnet's tokens start flying this step). In slot order, each item
 * whose centre is within Hagy's body radius plus `radius` of his:
 * - food is eaten when at least `foodMinMissing` health is missing: he gets `foodHeal` back (capped
 *   at max health), `heal` is sent and its look is marked in `run.foodsEaten`; otherwise it stays;
 * - a magnet is picked up: every resting token flies to him and `magnet` is sent;
 * - a chest is opened (chest.ts `openChest`, with its reel): it always has something to give. At
 *   most one opens a step; another under him waits on the ground for a later step.
 *   This runs before the tokens' turn, so a level-up later in the step waits for the chest to
 *   close and rolls its cards after the chest's rewards; and never while a choice or a chest is
 *   open (`step` returns before it);
 * - a small chest is opened the same way (and shares that one a step), with exactly 1 reward and no
 *   reel (`openChest(run, x, y, false, 1)`): nothing holds, the HUD's banner shows what it gave.
 */
export function stepLoot(run: Run): void {
  const l = run.loot
  const tuning = run.config.loot
  const hagy = run.hagy
  const reach = run.stats.hagy.radius + tuning.radius
  const reach2 = reach * reach
  let opened = false
  for (let i = 0; i < l.capacity; i++) {
    if (l.alive[i] === 0) continue
    const dx = l.x[i] - hagy.x
    const dy = l.y[i] - hagy.y
    if (dx * dx + dy * dy > reach2) continue
    if (l.kind[i] === LOOT_FOOD) {
      const max = run.stats.hagy.maxHealth
      const missing = max - hagy.health
      if (!(missing >= tuning.foodMinMissing)) continue
      l.alive[i] = 0
      const before = hagy.health
      hagy.health = Math.min(max, hagy.health + tuning.foodHeal)
      const look = FOOD_LOOKS[l.look[i]] ?? FOOD_LOOKS[0]
      run.foodsEaten[FOOD_LOOKS.indexOf(look)] = 1
      run.events.push({ type: 'heal', amount: hagy.health - before, health: hagy.health, from: 'food', look })
    } else if (l.kind[i] === LOOT_MAGNET) {
      l.alive[i] = 0
      vacuumXp(run.tokens, run.config.xp)
      run.events.push(MAGNET)
    } else if (l.kind[i] === LOOT_CHEST && !opened) {
      opened = true
      openChest(run, l.x[i], l.y[i])
      l.alive[i] = 0
    } else if (l.kind[i] === LOOT_SMALL_CHEST && !opened) {
      opened = true
      openChest(run, l.x[i], l.y[i], false, 1)
      l.alive[i] = 0
    }
  }
}
