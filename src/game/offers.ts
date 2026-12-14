// The level-up: which cards a level offers (3, or 4 with the shop's 4th card: `offers.count`),
// opening the choice, and applying the card picked.
//
// The cards are drawn with the run's seeded generator, so a seed and the same picks replay. A
// ready evolution (a weapon at its top level whose partner passive he holds) always gets a slot,
// and so does a ready merge (both evolved weapons of a `MERGES` pair held): picking it turns the
// first into the merged weapon and takes the second off the list, so its slot is free.
// The other slots go, at random, to real choices: a new weapon (under the weapon cap), a new
// passive (under the passive cap), or the next level of something he holds (below its top level).
// When too few real choices are left, small rewards (fillers) fill the rest, so the cards are
// always `offers.count` (FILLER_IDS has 4) and never repeat. While a choice is open the run
// advances nothing; after a pick, XP that already covers the next level opens the next choice in
// the same step, before any time passes.
// With a reroll left (the shop's reroll and rerolls: that many a run), the open choice's cards can
// be rolled again by the same rules and the same generator (`rerollChoice`); the choice stays open.
// With a block left (BLOCKS_PER_RUN a run, plus the shop's blocks), a weapon or passive card can be
// blocked (`blockOffer`): that item (`weapon:<id>` / `passive:<id>`, `run.blocked`) is never
// offered again in the run, and the card is dealt again in its place by the same rules and
// generator; the choice stays open.
//
// Before a pair is complete, a card whose other half he already holds says so (`pairHint`): a
// weapon's card when he holds its partner passive, a passive's card when he holds a weapon (not yet
// evolved) that it is the partner of, an evolution's card when its evolved form merges with an
// evolved weapon he holds.
//
// The secret evolution (weapons.ts `SECRET`: "VAR מכל הזוויות" with duration at its top level →
// "VAR אינסופי") is offered like an evolution, always with a slot, but as an evolve card whose name
// is "???" (`secret` on the offer); no pair hint ever points at it, and the weapon it makes merges
// no further.

import { PASSIVE_IDS, givePassive, passiveLevel, statsFor } from './passives.ts'
import type { Run } from './run.ts'
import {
  BLOCKS_PER_RUN,
  FILLER_COINS,
  FILLER_HEALTH,
  FILLER_RAGE,
  MAX_PASSIVES,
  MAX_WEAPONS,
  OFFER_COUNT,
  PASSIVE_LEVELS,
} from './tuning.ts'
import type { EvolvedWeaponId, FillerId, MergedWeaponId, Offer, PassiveId, WeaponId } from './types.ts'
import { MERGED_IDS, MERGES, SECRET, WEAPON_IDS, giveWeapon, holdsWeapon, topLevel, type OwnedWeapon } from './weapons.ts'
import { levelUp, vacuumXp } from './xp.ts'

/** The offer numbers a run reads (`RunConfig.offers`), so places and upgrades can pass changed copies. */
export interface OfferTuning {
  /** Cards a level-up deals: OFFER_COUNT, one more with the shop's 4th card. */
  readonly count: number
  /** Most weapons he holds; at it, no new weapon is offered. */
  readonly maxWeapons: number
  /** Most passives he holds; at it, no new passive is offered. */
  readonly maxPassives: number
  /** A passive's top level. */
  readonly passiveLevels: number
  /** Health the health filler gives back (never above max). */
  readonly fillerHealth: number
  /** Share of a full rage meter the rage filler adds (capped at full). */
  readonly fillerRage: number
  /** Coins the coins filler adds to the run's coins (and a chest with nothing else to give). */
  readonly fillerCoins: number
  /** Rerolls of the cards a run starts with: 0, plus the shop's reroll and rerolls. */
  readonly rerolls: number
  /** Blocks a run starts with (`blockOffer`), plus the shop's: each takes a weapon or passive card off for the rest of the run. */
  readonly blocks: number
}

export const OFFER_TUNING: OfferTuning = {
  count: OFFER_COUNT,
  maxWeapons: MAX_WEAPONS,
  maxPassives: MAX_PASSIVES,
  passiveLevels: PASSIVE_LEVELS,
  fillerHealth: FILLER_HEALTH,
  fillerRage: FILLER_RAGE,
  fillerCoins: FILLER_COINS,
  rerolls: 0,
  blocks: BLOCKS_PER_RUN,
}

/** The fillers, in a fixed order (the draw among them is seeded). */
export const FILLER_IDS: readonly FillerId[] = ['health', 'rage', 'vacuum', 'coins']

/** A short stable key for an offer, equal for equal offers (tests, the replay digest, UI keys). */
export function offerKey(offer: Offer): string {
  switch (offer.kind) {
    case 'weapon':
    case 'passive':
      return `${offer.kind}:${offer.id}:${offer.level}`
    case 'evolve':
      return offer.secret === true ? `evolve:${offer.id}:secret` : `evolve:${offer.id}`
    case 'merge':
    case 'filler':
      return `${offer.kind}:${offer.id}`
  }
}

/**
 * The id a block puts in `run.blocked` for `offer` (`weapon:<id>` / `passive:<id>`), or `null` for
 * an evolution, a merge or a filler, which can't be blocked.
 */
export function blockId(offer: Offer): string | null {
  return offer.kind === 'weapon' || offer.kind === 'passive' ? `${offer.kind}:${offer.id}` : null
}

/**
 * Whether `weapon` is ready for the secret evolution (`SECRET`): its weapon, evolved, neither
 * merged nor already turned, with the partner passive at its top level.
 */
export function secretReady(run: Pick<Run, 'config' | 'passives'>, weapon: OwnedWeapon): boolean {
  return (
    weapon.id === SECRET.weapon &&
    weapon.evolved &&
    weapon.merged === undefined &&
    weapon.secret !== true &&
    run.config.weapons[weapon.id].evolved !== null &&
    passiveLevel(run.passives, SECRET.partner) >= run.config.offers.passiveLevels
  )
}

/**
 * Evolutions ready now, in the order he got the weapons: top level, not evolved, partner held; or,
 * for an evolved one, the secret evolution (`secretReady`, a `secret` offer). A weapon with no
 * evolution yet (`partner` or `evolved` null) is never ready.
 */
export function readyEvolutions(run: Run): Offer[] {
  const ready: Offer[] = []
  for (const weapon of run.weapons) {
    const def = run.config.weapons[weapon.id]
    if (secretReady(run, weapon)) {
      ready.push({ kind: 'evolve', id: weapon.id, secret: true })
      continue
    }
    if (weapon.evolved || weapon.level < topLevel(def)) continue
    if (def.partner === null || def.evolved === null) continue
    if (passiveLevel(run.passives, def.partner) > 0) ready.push({ kind: 'evolve', id: weapon.id })
  }
  return ready
}

/**
 * Merges ready now, in `MERGED_IDS`' order: both weapons of the pair held, both evolved (a merged
 * weapon merges no further, nor does one in its secret form).
 */
export function readyMerges(run: Pick<Run, 'weapons'>): Offer[] {
  const ready: Offer[] = []
  for (const id of MERGED_IDS) {
    const { first, second } = MERGES[id]
    const a = run.weapons.find((w) => w.id === first)
    const b = run.weapons.find((w) => w.id === second)
    if (a === undefined || b === undefined || !a.evolved || !b.evolved) continue
    if (a.merged !== undefined || b.merged !== undefined) continue
    if (a.secret === true || b.secret === true) continue
    ready.push({ kind: 'merge', id })
  }
  return ready
}

/** The cards that always get a slot: ready evolutions (the secret one among them), then ready merges. */
export function readyCards(run: Run): Offer[] {
  return [...readyEvolutions(run), ...readyMerges(run)]
}

/**
 * The real choices other than evolutions, in a fixed order (weapons by registry, then passives):
 * for each one he holds below its top level, its next level; for each one he doesn't hold, a new
 * one while he holds fewer than the cap. An evolved weapon levels no further, and a weapon merged
 * into another is held (never offered as new). Nothing blocked (`run.blocked`) is offered.
 */
export function realOffers(run: Run): Offer[] {
  const tuning = run.config.offers
  const offers: Offer[] = []
  for (const id of WEAPON_IDS) {
    if (run.blocked.includes(`weapon:${id}`)) continue
    const held = run.weapons.find((w) => w.id === id)
    if (held === undefined) {
      if (run.weapons.length < tuning.maxWeapons && !holdsWeapon(run.weapons, id)) offers.push({ kind: 'weapon', id, level: 1 })
    } else if (!held.evolved && held.level < topLevel(run.config.weapons[id])) {
      offers.push({ kind: 'weapon', id, level: held.level + 1 })
    }
  }
  for (const id of PASSIVE_IDS) {
    if (run.blocked.includes(`passive:${id}`)) continue
    const level = passiveLevel(run.passives, id)
    if (level === 0) {
      if (run.passives.length < tuning.maxPassives) offers.push({ kind: 'passive', id, level: 1 })
    } else if (level < tuning.passiveLevels) {
      offers.push({ kind: 'passive', id, level: level + 1 })
    }
  }
  return offers
}

/** Moves `count` entries drawn at random (seeded) from `from` onto `to`, while any are left. */
function drawInto(run: Run, from: Offer[], to: Offer[], count: number): void {
  for (let k = 0; k < count && from.length > 0; k++) {
    to.push(from.splice(run.rng.int(0, from.length - 1), 1)[0])
  }
}

/**
 * The cards for a level-up (`config.offers.count`: 3, or 4 with the shop's 4th card), all
 * different: ready evolutions and merges first (each gets a slot), then real choices drawn at
 * random, then fillers drawn at random for what's left. Uses the run's generator.
 */
export function rollOffers(run: Run): Offer[] {
  const count = run.config.offers.count
  const offers = readyCards(run).slice(0, count)
  drawInto(run, realOffers(run), offers, count - offers.length)
  const fillers: Offer[] = FILLER_IDS.map((id) => ({ kind: 'filler', id }))
  drawInto(run, fillers, offers, count - offers.length)
  return offers
}

/** The half of a pair Hagy already holds, and what the pair evolves (or merges) into (`pairHint`). */
export interface PairHint {
  /**
   * The passive on a weapon's card, the weapon on a passive's card, the evolved form on an
   * evolution's card that merges with it.
   */
  readonly held:
    | { readonly kind: 'weapon'; readonly id: WeaponId }
    | { readonly kind: 'passive'; readonly id: PassiveId }
    | { readonly kind: 'evolved'; readonly id: EvolvedWeaponId }
  readonly evolved: EvolvedWeaponId | MergedWeaponId
}

/**
 * The pair hint for `offer`'s card, or `null`: for a weapon whose partner passive he holds, that
 * passive; for a passive that is the partner of a weapon he holds (not yet evolved), the first such
 * weapon; for an evolution whose weapon is half of a merge, the other half when he holds it evolved
 * (not merged, not in its secret form). Merges, fillers and the secret evolution have none, and so
 * does a weapon with no evolution yet.
 */
export function pairHint(
  run: Pick<Run, 'config' | 'weapons' | 'passives'>,
  offer: Offer,
): PairHint | null {
  const registry = run.config.weapons
  switch (offer.kind) {
    case 'weapon': {
      const def = registry[offer.id]
      if (def.partner === null || def.evolved === null) return null
      if (passiveLevel(run.passives, def.partner) === 0) return null
      return { held: { kind: 'passive', id: def.partner }, evolved: def.evolved }
    }
    case 'passive': {
      for (const weapon of run.weapons) {
        const def = registry[weapon.id]
        if (weapon.evolved || def.partner !== offer.id || def.evolved === null) continue
        return { held: { kind: 'weapon', id: weapon.id }, evolved: def.evolved }
      }
      return null
    }
    case 'evolve': {
      if (offer.secret === true) return null
      for (const id of MERGED_IDS) {
        const { first, second } = MERGES[id]
        const other = offer.id === first ? second : offer.id === second ? first : null
        if (other === null) continue
        const held = run.weapons.find((w) => w.id === other)
        const form = registry[other].evolved
        if (held === undefined || !held.evolved || held.merged !== undefined || held.secret === true || form === null) continue
        return { held: { kind: 'evolved', id: form }, evolved: id }
      }
      return null
    }
    case 'merge':
    case 'filler':
      return null
  }
}

/**
 * Gives Hagy what `offer` says. An evolution counts toward the run's evolutions and sends `evolve`
 * (the secret one too, turning the evolved weapon into `SECRET.evolved`, when `secretReady`);
 * a merge turns its first weapon into the merged one (`OwnedWeapon.merged`, both forms used at
 * once), takes the second off the list and sends `merge`; the health filler sends `heal` when it gave any; the coins filler adds to the run's coins.
 */
export function applyOffer(run: Run, offer: Offer): void {
  switch (offer.kind) {
    case 'weapon': {
      const had = run.weapons.find((w) => w.id === offer.id)
      if (had === undefined) giveWeapon(run.weapons, offer.id)
      else had.level = Math.min(topLevel(run.config.weapons[offer.id]), had.level + 1)
      break
    }
    case 'passive': {
      const had = run.passives.find((p) => p.id === offer.id)
      if (had === undefined) givePassive(run.passives, offer.id)
      else had.level = Math.min(run.config.offers.passiveLevels, had.level + 1)
      break
    }
    case 'evolve': {
      const weapon = run.weapons.find((w) => w.id === offer.id)
      if (offer.secret === true) {
        if (weapon === undefined || !secretReady(run, weapon)) break
        weapon.secret = true
        run.evolutions++
        weapon.cooldown = 0
        run.events.push({ type: 'evolve', weapon: weapon.id, evolved: SECRET.evolved })
        break
      }
      const evolved = run.config.weapons[offer.id].evolved
      if (weapon === undefined || weapon.evolved || evolved === null) break
      weapon.evolved = true
      run.evolutions++
      // The new form goes at once: the pick is the big moment, so it shows right away.
      weapon.cooldown = 0
      run.events.push({ type: 'evolve', weapon: weapon.id, evolved })
      break
    }
    case 'merge':
      mergeWeapons(run, offer.id)
      break
    case 'filler':
      applyFiller(run, offer.id)
      break
  }
}

/** Merges `id`'s two evolved weapons into the first (see `applyOffer`); nothing unless it is ready. */
function mergeWeapons(run: Run, id: MergedWeaponId): void {
  const { first, second } = MERGES[id]
  const a = run.weapons.find((w) => w.id === first)
  const at = run.weapons.findIndex((w) => w.id === second)
  const b = run.weapons[at]
  if (a === undefined || b === undefined || !a.evolved || !b.evolved) return
  if (a.merged !== undefined || b.merged !== undefined) return
  // Both forms go at once, like an evolution: the pick is the big moment.
  a.merged = { id, level: b.level, cooldown: 0 }
  a.cooldown = 0
  run.weapons.splice(at, 1)
  run.events.push({ type: 'merge', weapon: first, partner: second, merged: id })
}

function applyFiller(run: Run, id: FillerId): void {
  const { hagy, config } = run
  switch (id) {
    case 'health': {
      const before = hagy.health
      hagy.health = Math.min(run.stats.hagy.maxHealth, hagy.health + config.offers.fillerHealth)
      const amount = hagy.health - before
      if (amount > 0) run.events.push({ type: 'heal', amount, health: hagy.health, from: 'filler', look: null })
      break
    }
    case 'rage':
      run.rage = Math.min(1, run.rage + config.offers.fillerRage)
      break
    case 'vacuum':
      vacuumXp(run.tokens, config.xp)
      break
    case 'coins':
      run.coins += config.offers.fillerCoins
      break
  }
}

/**
 * If the XP gathered covers the next level: goes up one level, rolls its cards, opens the choice
 * (`run.choice`) and sends `levelUp`. Returns whether a choice opened. Never while a chest's reel is
 * open (`run.chest`) or the seller's stall is (seller.ts): the XP waits, and closing the chest
 * (chest.ts `closeChest`) or walking on from the stall (seller.ts `leaveSeller`) opens it.
 */
export function openChoice(run: Run): boolean {
  if (run.choice !== null || run.chest !== null || run.seller.phase === 'open') return false
  if (!levelUp(run, run.config.xp)) return false
  const offers = rollOffers(run)
  run.choice = { level: run.level, offers }
  run.events.push({ type: 'levelUp', level: run.level, offers })
  return true
}

/**
 * Rolls the open choice's cards again (`rollOffers`, the run's generator: seeded), for the same
 * level, uses up one of the run's rerolls and sends `reroll`. The cards may come out the same (a
 * ready evolution always keeps its slot). Returns false (and changes nothing) when no choice is
 * open or no reroll is left.
 */
export function rerollChoice(run: Run): boolean {
  const choice = run.choice
  if (choice === null || run.rerolls <= 0) return false
  run.rerolls--
  const offers = rollOffers(run)
  run.choice = { level: choice.level, offers }
  run.events.push({ type: 'reroll', level: choice.level, offers })
  return true
}

/**
 * Blocks card `index` of the open choice: a weapon or passive card, with a block left. Uses up a
 * block, adds its item to `run.blocked` (never offered again this run), deals a new card in its
 * place by `rollOffers`' rules (a ready evolution or merge not on the cards first, then a real
 * choice, then a filler) from the run's generator, never one of the other cards nor anything
 * blocked, and sends `block`. The choice stays open. Returns false (and changes nothing) when no
 * choice is open, there is no such card, it is an evolution, a merge or a filler, or no block is
 * left.
 */
export function blockOffer(run: Run, index: number): boolean {
  const choice = run.choice
  if (choice === null || run.blocks <= 0) return false
  const offer = choice.offers[index]
  if (offer === undefined) return false
  const id = blockId(offer)
  if (id === null) return false
  run.blocks--
  run.blocked.push(id)
  const others = new Set(choice.offers.filter((_, k) => k !== index).map(offerKey))
  const fresh = (list: Offer[]) => list.filter((o) => !others.has(offerKey(o)))
  const drawn: Offer[] = fresh(readyCards(run)).slice(0, 1)
  drawInto(run, fresh(realOffers(run)), drawn, 1 - drawn.length)
  drawInto(run, fresh(FILLER_IDS.map((f): Offer => ({ kind: 'filler', id: f }))), drawn, 1 - drawn.length)
  const offers = choice.offers.slice()
  offers[index] = drawn[0]
  run.choice = { level: choice.level, offers }
  run.events.push({ type: 'block', level: choice.level, index, blocked: id, offers })
  return true
}

/**
 * Picks card `index` of the open choice: applies it, recomputes the run's numbers (`run.stats`),
 * closes the choice, and opens the next one at once if the XP already covers another level. Returns false (and changes nothing) when no choice
 * is open or there is no such card.
 */
export function chooseOffer(run: Run, index: number): boolean {
  const choice = run.choice
  if (choice === null) return false
  const offer = choice.offers[index]
  if (offer === undefined) return false
  applyOffer(run, offer)
  // The only place the run's numbers change: once per pick, never per frame.
  run.stats = statsFor(run)
  run.choice = null
  openChoice(run)
  return true
}
