// The wandering seller's stall (game/seller.ts): when Hagy walks into him the run holds (the
// loop's `choosing`) and this layer shows his cards in the level-up cards' look (ui/level-up.ts
// `cardView`, the same `.lu-*` card, icon, name, text, pips and pair hint), each with its price in
// coins on a tag at its top corner (where the level-up's block tag goes), under his title and the coins he takes now (the run's pay so far
// less what it spent: `sellerMoney`) with a note that what is bought comes off the run's pay. A
// press on a card (or the keys 1 / 2 / 3) calls `onBuy`; main sends the `buy` action (`loop.act`)
// and shows the stall again, where the card is marked bought and the coins are fewer. A card he
// can't afford is dimmed, one no longer offered says so, and neither can be pressed. "ממשיכים
// בדרך" under the cards calls `onLeave`; main sends `leaveSeller` (`loop.choose`), he leaves and
// the run goes on.
//
// Every press counts only when it *began* at least LEVEL_UP_TAP_DELAY after the stall appeared
// (level-up.ts `pickAllowed`), so a thumb steering Hagy into him never buys by accident. Showing
// the stall again after a purchase changes the cards in place: no new entrance, no new delay.
// `sellerView` and `priceLabel` are pure for tests; `createSeller` touches the DOM and is checked
// in the dev server.

import { CONTENT, type CardContent, type SellerWords } from '../content.ts'
import type { PairHint } from '../game/offers.ts'
import type { RunConfig } from '../game/run.ts'
import type { SellerCardState } from '../game/seller.ts'
import { LEVEL_UP_TAP_DELAY } from '../game/tuning.ts'
import type { Ms, Offer, SellerCard } from '../game/types.ts'
import { cardIconSvg, cardView, pickAllowed, type CardView } from './level-up.ts'

/** One card on the stall: the level-up card's look, its price, and whether it can be bought now. */
export interface SellerCardView extends CardView {
  readonly price: number
  readonly state: SellerCardState
  /** The word on a card that can't be bought for a reason other than coins ("נקנה", "אין מקום"), or `null`. */
  readonly tag: string | null
}

/** The stall's content: its cards in order (the keys 1, 2, 3) and the coins line. */
export interface SellerView {
  readonly cards: readonly SellerCardView[]
  /** The coins he takes now. */
  readonly money: number
  /** "מטבעות מהריצה: 120". */
  readonly moneyLine: string
}

/** The price's spoken form: "40 מטבעות". */
export function priceLabel(price: number): string {
  return `${price} מטבעות`
}

/**
 * The stall's content for `cards` (`run.seller.cards`), each card's state now (`sellerCardState`),
 * the coins he takes now (`sellerMoney`). `config` gives the cards' top levels, `text` their
 * words, `pair` each offer's pair hint (main passes `(offer) => pairHint(run, offer)`), `words`
 * the seller's.
 */
export function sellerView(
  cards: readonly SellerCard[],
  states: readonly SellerCardState[],
  money: number,
  config: RunConfig,
  text: CardContent = CONTENT.cards,
  pair: (offer: Offer) => PairHint | null = () => null,
  words: SellerWords = CONTENT.seller,
): SellerView {
  return {
    cards: cards.map((card, k) => {
      const state = states[k] ?? 'gone'
      const tag = state === 'bought' ? words.bought : state === 'gone' ? words.gone : null
      return { ...cardView(card.offer, config, text, pair(card.offer)), price: card.price, state, tag }
    }),
    money,
    moneyLine: words.money.replace('{n}', String(money)),
  }
}

/** A gold coin with a dark rim, for the title and the prices. */
const COIN_ICON = `<svg class="sl-coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#ffd23f" stroke="#1d1d27" stroke-width="2.2" /><circle cx="12" cy="12" r="5.6" fill="none" stroke="#d9a514" stroke-width="1.8" /></svg>`

export interface SellerHandlers {
  /** Card `index` was pressed (one that can be bought now), by a press that began late enough. */
  onBuy(index: number): void
  /** "ממשיכים בדרך" was pressed, by a press that began late enough. */
  onLeave(): void
}

export interface SellerStall {
  /** Add it above the touch pad and under the HUD (beside the level-up cards). */
  readonly el: HTMLDivElement
  /**
   * Shows `view`'s stall, or hides the layer for `null`. From hidden, it appears (and the tap delay
   * starts); shown already, its cards and coins change in place.
   */
  show(view: SellerView | null): void
  /** A digit key went down: buys that card (1 is the first; 4, past the 3 cards, does nothing), under the same delay as a press. */
  key(digit: 1 | 2 | 3 | 4): void
}

export interface SellerOptions {
  /** The clock presses and the stall's appearance are measured on. */
  now?: () => Ms
  words?: SellerWords
}

export function createSeller(handlers: SellerHandlers, options: SellerOptions = {}): SellerStall {
  const now = options.now ?? (() => performance.now())
  const words = options.words ?? CONTENT.seller

  const el = document.createElement('div')
  el.className = 'level-up seller'
  el.hidden = true
  el.style.setProperty('--tap-delay', `${LEVEL_UP_TAP_DELAY}ms`)
  el.innerHTML = `
    <section class="lu-panel" role="dialog" aria-labelledby="sl-title" aria-describedby="sl-money">
      <header class="lu-head">
        <h2 id="sl-title" class="lu-title">${COIN_ICON}<span>${escapeHtml(words.title)}</span></h2>
        <p id="sl-money" class="lu-sub sl-money"></p>
        <p class="sl-note">${escapeHtml(words.note)}</p>
      </header>
      <div class="lu-cards"></div>
      <button type="button" class="lu-reroll sl-leave"><span>${escapeHtml(words.leave)}</span></button>
    </section>`
  const moneyText = el.querySelector<HTMLParagraphElement>('.sl-money')!
  const list = el.querySelector<HTMLDivElement>('.lu-cards')!
  const leaveButton = el.querySelector<HTMLButtonElement>('.sl-leave')!

  /** When the stall appeared (-Infinity while hidden). */
  let shownAt = -Infinity
  /** The cards on screen, in order. */
  let shown: readonly SellerCardView[] = []
  /** Per card, when the press on it began (null: none since the stall appeared). */
  const pressedAt: (Ms | null)[] = []
  let leavePressedAt: Ms | null = null

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as Element | null)?.closest('.sl-leave')) {
      leavePressedAt = now()
      return
    }
    const card = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-card')
    if (card === null || card === undefined) return
    pressedAt[Number(card.dataset.index)] = now()
  })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  list.addEventListener('click', (e) => {
    const card = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-card')
    if (card === null || card === undefined) return
    const index = Number(card.dataset.index)
    // Enter or Space on a focused card (detail 0) begins its press now.
    const began = e.detail === 0 ? now() : pressedAt[index]
    if (began !== null && began !== undefined) tryBuy(index, began)
  })
  leaveButton.addEventListener('click', (e) => {
    const began = e.detail === 0 ? now() : leavePressedAt
    if (el.hidden || began === null || !pickAllowed(shownAt, began)) return
    handlers.onLeave()
  })

  function tryBuy(index: number, began: Ms): void {
    if (el.hidden || index < 0 || index >= shown.length) return
    if (shown[index].state !== 'open' || !pickAllowed(shownAt, began)) return
    handlers.onBuy(index)
  }

  function cardHtml(view: SellerCardView, index: number): string {
    const pips =
      view.pips === null
        ? ''
        : `<span class="lu-pips" aria-hidden="true">${Array.from(
            { length: view.pips.top },
            (_, k) => `<span class="lu-pip${k < view.pips!.level ? ' on' : ''}${k === view.pips!.level - 1 ? ' new' : ''}"></span>`,
          ).join('')}</span>`
    const hint = view.hint === null ? '' : `<span class="lu-hint"><span>${escapeHtml(view.hint)}</span></span>`
    const foot = pips === '' && hint === '' ? '' : `<span class="lu-foot">${pips}${hint}</span>`
    return `
      <div class="lu-slot" style="--i: ${index}">
      <button type="button" class="lu-card sl-card" data-index="${index}" data-tone="${view.tone}">
        <span class="lu-icon" aria-hidden="true"><svg viewBox="0 0 48 48">${cardIconSvg(view.icon)}</svg></span>
        <span class="lu-body">
          <span class="lu-name-row"><span class="lu-name">${escapeHtml(view.name)}</span><span class="lu-badge">${escapeHtml(view.badge)}</span></span>
          <span class="lu-text">${escapeHtml(view.text)}</span>
          ${foot}
        </span>
        <span class="sl-price" aria-label="${priceLabel(view.price)}">${COIN_ICON}<span dir="ltr">${view.price}</span></span>
        <span class="sl-tag"></span>
      </button>
      </div>`
  }

  /** Puts each card's state on its button (dimmed, marked, pressable or not) and the coins line. */
  function refresh(view: SellerView): void {
    moneyText.textContent = view.moneyLine
    const buttons = list.querySelectorAll<HTMLButtonElement>('.sl-card')
    view.cards.forEach((card, k) => {
      const button = buttons[k]
      if (button === undefined) return
      button.dataset.state = card.state
      button.setAttribute('aria-disabled', String(card.state !== 'open'))
      const tag = button.querySelector<HTMLSpanElement>('.sl-tag')!
      tag.textContent = card.tag ?? ''
      tag.hidden = card.tag === null
    })
    shown = view.cards
  }

  return {
    el,
    show(view) {
      if (view === null) {
        el.hidden = true
        shownAt = -Infinity
        shown = []
        return
      }
      if (el.hidden) {
        shownAt = now()
        pressedAt.length = 0
        leavePressedAt = null
        list.innerHTML = view.cards.map(cardHtml).join('')
        el.hidden = false
      }
      refresh(view)
    },
    key(digit) {
      tryBuy(digit - 1, now())
    },
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}
