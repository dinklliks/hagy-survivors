// The wandering seller: once a run, at about 4:00 (`at`; while a boss is up or announced he waits,
// so he comes right after a fight going on then), he stands `distance` metres from Hagy, in a
// direction drawn when the run is created (from the events' stream, `run.eventRng`, right after the
// shrine's two draws), and leaves after `stay` ms of run time, or at once when a boss fight begins.
// Walking into him holds the run (`run.seller`, phase `open`, like a chest's reel): his stall
// holds `cards` cards, drawn then from the real level-up choices (offers.ts `realOffers`: nothing
// blocked, under the caps) with the events' stream, never the cards' own (`run.rng`), with the
// health card (the level-up's health filler) filling what's left when fewer are offered. Each has
// its price (`prices`: a new weapon or passive, the next level of one he holds, the health card).
//
// He sells for what the run has earned so far: the coins it would pay if it ended now as a loss
// (progress/pay.ts `coinsFor`, found coins and the place level's extra pay included) less what it
// has already spent (`sellerMoney`). A purchase (`buyFromSeller`, the `buy` input) gives the card
// at once, as a level-up pick would (offers.ts `applyOffer`, then `statsFor`), and adds its price
// to `run.spent`, which the run's result carries (`RunResult.spent`) and its pay takes off when it
// is settled. A card he can't afford, already bought, or no longer offered (a new weapon once the
// weapon cap is reached by another purchase) is refused. Walking on (`leaveSeller`) closes the
// stall: he leaves, and a level-up reached meanwhile opens its cards. One visit a run.

import { applyOffer, offerKey, openChoice, realOffers } from './offers.ts'
import { statsFor } from './passives.ts'
import { coinsFor } from '../progress/pay.ts'
import type { Rng } from './rng.ts'
import type { Run } from './run.ts'
import { SELLER_AT, SELLER_CARDS, SELLER_DISTANCE, SELLER_PRICES, SELLER_REACH, SELLER_STAY } from './tuning.ts'
import type { Ms, Offer, SellerCard } from './types.ts'

/** The seller's prices, in coins. */
export interface SellerPrices {
  /** A new weapon or passive (its level-1 card). */
  readonly new: number
  /** The next level of a weapon or passive Hagy holds. */
  readonly level: number
  /** The health card (the level-up's health filler). */
  readonly health: number
}

/** The seller's numbers a run reads (`RunConfig.seller`), so tests and later tasks can pass changed copies. */
export interface SellerTuning {
  /** He may appear from this run time on, in ms (Infinity: never; his draw is still taken). */
  readonly at: Ms
  /** How long he stands once he appears, in ms of run time. */
  readonly stay: Ms
  /** He appears this far from Hagy, in metres. */
  readonly distance: number
  /** Hagy walks into him within his body's radius plus this, in metres. */
  readonly reach: number
  /** Cards on his stall. */
  readonly cards: number
  readonly prices: SellerPrices
}

export const SELLER_TUNING: SellerTuning = {
  at: SELLER_AT,
  stay: SELLER_STAY,
  distance: SELLER_DISTANCE,
  reach: SELLER_REACH,
  cards: SELLER_CARDS,
  prices: SELLER_PRICES,
}

/** No seller (his draw is still taken, so the events' stream is the same as with him). */
export const NO_SELLER: SellerTuning = { ...SELLER_TUNING, at: Infinity }

/** Where the run's seller is: `waiting` for his time, `standing` on the street, `open` (his stall holds the run), `gone`. */
export type SellerPhase = 'waiting' | 'standing' | 'open' | 'gone'

export interface SellerState {
  phase: SellerPhase
  /** The direction from Hagy he appears in, in radians (drawn at the run's start). */
  readonly angle: number
  /** Where he stands, on the ground, in metres (while `standing` or `open`, and where he last stood after). */
  x: number
  y: number
  /** ms of his stay left while `standing` (0 otherwise). */
  left: Ms
  /** His stall's cards, drawn when Hagy walks into him (empty before). */
  cards: SellerCard[]
}

/** The run's seller: one draw from the events' stream (`rng`), the direction he will stand in. */
export function createSeller(rng: Rng): SellerState {
  const angle = rng.next() * Math.PI * 2
  return { phase: 'waiting', angle, x: 0, y: 0, left: 0, cards: [] }
}

/** Whether the seller's stall is open (the run holds on it). */
export function sellerOpen(run: Pick<Run, 'seller'>): boolean {
  return run.seller.phase === 'open'
}

/** Whether he may appear now: no boss up (`run.boss.tracked`) or announced (`run.boss.warned`). */
export function sellerFits(run: Run): boolean {
  return run.boss.tracked === 0 && !run.boss.warned
}

/** `offer`'s price at the stall: a new item's, a level's, or the health card's. */
export function sellerPrice(offer: Offer, prices: SellerPrices): number {
  switch (offer.kind) {
    case 'weapon':
    case 'passive':
      return offer.level <= 1 ? prices.new : prices.level
    // Never on his stall (he sells no evolution or merge); priced as a level if one were.
    case 'evolve':
    case 'merge':
      return prices.level
    case 'filler':
      return prices.health
  }
}

/** The health card: the level-up's health filler. */
const HEALTH_CARD: Offer = { kind: 'filler', id: 'health' }

/**
 * The stall's cards: up to `cards` real choices (`realOffers`) drawn at random from the events'
 * stream (one draw each, while any are left), then the health card when there is room. Each at its
 * price, none bought.
 */
export function drawSellerCards(run: Run): SellerCard[] {
  const tuning = run.config.seller
  const pool = realOffers(run)
  const offers: Offer[] = []
  for (let k = 0; k < tuning.cards && pool.length > 0; k++) {
    offers.push(pool.splice(run.eventRng.int(0, pool.length - 1), 1)[0])
  }
  if (offers.length < tuning.cards) offers.push(HEALTH_CARD)
  return offers.map((offer) => ({ offer, price: sellerPrice(offer, tuning.prices), bought: false }))
}

/**
 * The coins the seller takes now: what the run would pay if it ended now as a loss
 * (`coinsFor` of its counts, spending left out), less what it has spent (`run.spent`). 0 or more.
 */
export function sellerMoney(run: Run): number {
  const earned = coinsFor({
    won: false,
    elapsed: run.elapsed,
    kills: run.kills,
    bossesBeaten: run.bossesBeaten,
    coins: run.coins,
    daily: run.config.daily,
    placeLevel: run.config.placeLevel,
    spent: 0,
  })
  return Math.max(0, earned - run.spent)
}

/**
 * What card `index` of the open stall is now: `open` (it can be bought), `bought`, `short` (not
 * enough coins), `gone` (no longer offered: a new item past the caps); `null` for no such card or
 * no open stall.
 */
export type SellerCardState = 'open' | 'bought' | 'short' | 'gone'

export function sellerCardState(run: Run, index: number): SellerCardState | null {
  if (!sellerOpen(run)) return null
  const card = run.seller.cards[index]
  if (card === undefined) return null
  if (card.bought) return 'bought'
  if (card.offer.kind !== 'filler') {
    const key = offerKey(card.offer)
    if (!realOffers(run).some((o) => offerKey(o) === key)) return 'gone'
  }
  return card.price > sellerMoney(run) ? 'short' : 'open'
}

/**
 * Buys card `index` of the open stall when it can be bought (`sellerCardState` is `open`): gives
 * it at once (`applyOffer`, then the run's numbers again, as after a pick), adds its price to
 * `run.spent`, marks it bought and sends `sellerBuy`. The stall stays open. Returns false (and
 * changes nothing) otherwise.
 */
export function buyFromSeller(run: Run, index: number): boolean {
  if (sellerCardState(run, index) !== 'open') return false
  const card = run.seller.cards[index]
  applyOffer(run, card.offer)
  run.stats = statsFor(run)
  run.spent += card.price
  card.bought = true
  run.events.push({ type: 'sellerBuy', index, offer: card.offer, price: card.price })
  return true
}

/** The seller goes (`gone`) from where he stood, sending `sellerLeave`. */
function sendAway(run: Run): void {
  const seller = run.seller
  seller.phase = 'gone'
  seller.left = 0
  run.events.push({ type: 'sellerLeave', x: seller.x, y: seller.y })
}

/**
 * Walks on from the open stall: he leaves (`sellerLeave`) and a level-up reached while it was open
 * opens its cards (`openChoice`). Returns false (and changes nothing) when no stall is open.
 */
export function leaveSeller(run: Run): boolean {
  if (!sellerOpen(run)) return false
  sendAway(run)
  openChoice(run)
  return true
}

/**
 * The seller's turn, after the shrine's and before the tokens' (so a level-up reached this step
 * waits for his stall). Waiting: from his time on, as soon as he fits (`sellerFits`), he stands
 * `distance` metres from Hagy at his angle (`sellerArrive`). Standing: his stay counts down by
 * `ms`; at 0, or once a boss fight begins, he leaves (`sellerLeave`); Hagy walking into him (with
 * no chest's reel or level-up open this step) opens his stall: its cards are drawn and the run
 * holds (`sellerOpen`).
 */
export function stepSeller(run: Run, ms: Ms): void {
  const seller = run.seller
  const tuning = run.config.seller
  const hagy = run.hagy
  if (seller.phase === 'waiting') {
    if (run.elapsed < tuning.at || !sellerFits(run)) return
    seller.phase = 'standing'
    seller.x = hagy.x + Math.cos(seller.angle) * tuning.distance
    seller.y = hagy.y + Math.sin(seller.angle) * tuning.distance
    seller.left = tuning.stay
    run.events.push({ type: 'sellerArrive', x: seller.x, y: seller.y, stay: tuning.stay })
    return
  }
  if (seller.phase !== 'standing') return
  seller.left = Math.max(0, seller.left - ms)
  if (seller.left === 0 || run.boss.tracked > 0) {
    sendAway(run)
    return
  }
  if (run.chest !== null || run.choice !== null) return
  const reach = run.stats.hagy.radius + tuning.reach
  const dx = seller.x - hagy.x
  const dy = seller.y - hagy.y
  if (dx * dx + dy * dy > reach * reach) return
  seller.phase = 'open'
  seller.cards = drawSellerCards(run)
  run.events.push({ type: 'sellerOpen', cards: seller.cards })
}
