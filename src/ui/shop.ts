// The shop: the permanent upgrades (progress/upgrades.ts) bought with the coins runs pay, and the
// two one-time purchases (revive, reroll: one level, one pip, "פעם אחת בכל ריצה"). Reached
// from the start screen and the result screen ("חנות", with the coins in the bank); "חזרה" or Esc
// goes back to the screen it came from. Each upgrade is one row: its name and level pips, what it
// does, what it gives now and what the next level brings ("+20 חיים" → "+30 חיים"), and a buy
// button with the next level's price, greyed out without the coins, "מקסימום" at the top. A level
// bought pops its row; a purchase that couldn't be saved says so and changes nothing. Every row
// with a level bought also has a smaller "מכירה" button under the buy one: it sells the top level
// back for its full price (free refunds), pops the row the same way, and says so when it can't be
// saved.
//
// The layer covers the play column over the screens (and under the rotate overlay) and takes
// every tap. `shopView`, `bonusLabel`, `refusalNote` and `sellRefusalNote` are pure for tests; `createShop` touches
// the DOM and is checked in the dev server. Buttons only call back; main.ts buys and sells through
// the save.

import { CONTENT, type UpgradeText } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { Save } from '../progress/save.ts'
import {
  FIRST_SHOP_IDS,
  UPGRADE_IDS,
  UPGRADES,
  isOneTime,
  nextPrice,
  refundPrice,
  topUpgradeLevel,
  upgradeBonus,
  upgradeLevels,
  type BuyRefusal,
  type SellRefusal,
  type UpgradeId,
  type UpgradeTable,
} from '../progress/upgrades.ts'

/** One upgrade's row. */
export interface ShopRow {
  readonly id: UpgradeId
  readonly name: string
  readonly text: string
  readonly level: number
  readonly top: number
  /** What the bought levels give ("+20 חיים"), or `null` before the first. */
  readonly now: string | null
  /** What the next level would make it, or `null` at the top. */
  readonly next: string | null
  /** The next level's price, or `null` at the top. */
  readonly price: number | null
  /** Whether the bank covers `price`. */
  readonly affordable: boolean
  /** What selling the top bought level gives back (its full price), or `null` before the first. */
  readonly refund: number | null
}

export interface ShopView {
  /** Coins in the bank. */
  readonly bank: number
  readonly rows: readonly ShopRow[]
  /** The upgrade a level was just bought of (its row pops), or `null`. */
  readonly bought: UpgradeId | null
  /** The upgrade a level was just sold of (its row pops too), or `null`. */
  readonly sold: UpgradeId | null
  /** A line under the rows, such as why a purchase or a sale didn't happen, or `null`. */
  readonly note: string | null
}

/**
 * What `level` levels give, in words: "+20 חיים" for health, "+8% מהירות" for a share. The number
 * is wrapped in an LTR isolate so "+8%" reads the right way round in the Hebrew line. A one-time
 * purchase reads its unit alone ("פעם אחת בכל ריצה"), or "×2 ..." past one level.
 */
export function bonusLabel(
  id: UpgradeId,
  level: number,
  table: UpgradeTable = UPGRADES,
  words: Readonly<Record<UpgradeId, UpgradeText>> = CONTENT.upgrades,
): string {
  const bonus = upgradeBonus(id, level, table)
  if (isOneTime(id)) return bonus <= 1 ? words[id].unit : `⁦×${Math.round(bonus)}⁩ ${words[id].unit}`
  const amount = id === 'health' ? `+${Math.round(bonus)}` : `+${Math.round(bonus * 100)}%`
  return `⁦${amount}⁩ ${words[id].unit}`
}

/** Why a purchase didn't happen, for the note under the rows. */
export function refusalNote(reason: BuyRefusal): string {
  switch (reason) {
    case 'coins':
      return 'אין מספיק מטבעות'
    case 'top':
      return 'כבר ברמה המקסימלית'
    case 'unsaved':
      return 'לא הצלחנו לשמור. שום דבר לא נקנה'
  }
}

/** Why a sale didn't happen, for the note under the rows. */
export function sellRefusalNote(reason: SellRefusal): string {
  switch (reason) {
    case 'none':
      return 'אין מה למכור'
    case 'unsaved':
      return 'לא הצלחנו לשמור. שום דבר לא נמכר'
  }
}

/** What happened last in the shop: a level bought or sold, or why one wasn't. */
export interface ShopOptions {
  readonly bought?: UpgradeId | null
  readonly refusal?: BuyRefusal | null
  readonly sold?: UpgradeId | null
  readonly sellRefusal?: SellRefusal | null
}

/** The shop for a save: the bank and a row per first-shop upgrade, in the shop's order (the second shop's page is 9.4's). */
export function shopView(
  save: Pick<Save, 'coins' | 'upgrades'>,
  options: ShopOptions = {},
  table: UpgradeTable = UPGRADES,
  words: Readonly<Record<UpgradeId, UpgradeText>> = CONTENT.upgrades,
): ShopView {
  const levels = upgradeLevels(save, table)
  const rows = FIRST_SHOP_IDS.map((id): ShopRow => {
    const level = levels[id]
    const top = topUpgradeLevel(id, table)
    const price = nextPrice(id, level, table)
    return {
      id,
      name: words[id].name,
      text: words[id].text,
      level,
      top,
      now: level > 0 ? bonusLabel(id, level, table, words) : null,
      next: level < top ? bonusLabel(id, level + 1, table, words) : null,
      price,
      affordable: price !== null && save.coins >= price,
      refund: refundPrice(id, level, table),
    }
  })
  const refusal = options.refusal ?? null
  const sellRefusal = options.sellRefusal ?? null
  const note = refusal !== null ? refusalNote(refusal) : sellRefusal !== null ? sellRefusalNote(sellRefusal) : null
  return { bank: save.coins, rows, bought: options.bought ?? null, sold: options.sold ?? null, note }
}

export interface ShopHandlers {
  /** A buy button was pressed (only enabled ones: affordable, not at the top). */
  onBuy(id: UpgradeId): void
  /** A sell button was pressed (only on rows with a level bought). */
  onSell(id: UpgradeId): void
  /** "חזרה": back to the screen the shop came from. */
  onClose(): void
}

export interface Shop {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view`, or hides the layer for `null` (focus goes back to where it was before). */
  show(view: ShopView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`
// A heart, a running shoe's wing, an open mind's spark, a heart coming back round its arrow and
// three cards dealt again: one drawing per first-shop upgrade (the second shop's come with its page).
const ICONS: Partial<Record<UpgradeId, string>> = {
  health: `<path d="M24 40C12 31 6 25 6 17.5 6 12 10 8 15 8c4 0 7 2.4 9 5.6C26 10.4 29 8 33 8c5 0 9 4 9 9.5C42 25 36 31 24 40z" fill="#ff5a5f" stroke="#1d1d27" stroke-width="3" stroke-linejoin="round" /><path d="M13 15a4 4 0 0 1 4-3" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="2.6" stroke-linecap="round" />`,
  speed: `<path d="M8 33h22l8-6c3-2 4 4 1 6l-4 4H10c-3 0-4-4-2-4z" fill="#ffd23f" stroke="#1d1d27" stroke-width="3" stroke-linejoin="round" /><path d="M14 20h12M10 26h10M18 14h12" stroke="#fff" stroke-width="3" stroke-linecap="round" />`,
  xp: `<circle cx="24" cy="24" r="15" fill="#6ee7c5" stroke="#1d1d27" stroke-width="3" /><path d="M24 14v20M14 24h20" stroke="#1d1d27" stroke-width="3.4" stroke-linecap="round" /><circle cx="35" cy="12" r="3" fill="#fff" />`,
  revive: `<path d="M38 13a17 17 0 1 0 4 15" fill="none" stroke="#ffd23f" stroke-width="3.4" stroke-linecap="round" /><path d="M43 6l-4 9-9-3" fill="none" stroke="#ffd23f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" /><path d="M24 35c-7-5-10-8.5-10-12.5 0-3 2.2-5 4.8-5 2.2 0 3.8 1.2 5.2 3 1.4-1.8 3-3 5.2-3 2.6 0 4.8 2 4.8 5 0 4-3 7.5-10 12.5z" fill="#ff5a5f" stroke="#1d1d27" stroke-width="2.6" stroke-linejoin="round" />`,
  reroll: `<rect x="6" y="12" width="15" height="22" rx="3" fill="#6ee7c5" stroke="#1d1d27" stroke-width="2.6" transform="rotate(-14 13 23)" /><rect x="27" y="12" width="15" height="22" rx="3" fill="#ff8a3d" stroke="#1d1d27" stroke-width="2.6" transform="rotate(14 35 23)" /><rect x="16.5" y="9" width="15" height="22" rx="3" fill="#ffd23f" stroke="#1d1d27" stroke-width="2.6" /><path d="M14 40a12 6 0 0 0 20 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" /><path d="M30 36l4 4-5 2" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`,
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

function rowHtml(row: ShopRow, popped: boolean): string {
  const pips = Array.from({ length: row.top }, (_, k) => `<span class="shop-pip${k < row.level ? ' on' : ''}"></span>`).join('')
  const change =
    row.next === null
      ? `<span class="shop-now">${escapeHtml(row.now ?? '')}</span>`
      : row.now === null
        ? `<span class="shop-next">${escapeHtml(row.next)}</span>`
        : `<span class="shop-now">${escapeHtml(row.now)}</span><span class="shop-arrow" aria-hidden="true">←</span><span class="shop-next">${escapeHtml(row.next)}</span>`
  const button =
    row.price === null
      ? `<button type="button" class="shop-buy top" disabled>מקסימום</button>`
      : `<button type="button" class="shop-buy" data-id="${row.id}"${row.affordable ? '' : ' disabled'} aria-label="קנייה: ${escapeHtml(row.name)}, ${row.price} מטבעות"><span class="coin-icon" aria-hidden="true"></span><span dir="ltr">${row.price}</span></button>`
  const sell =
    row.refund === null
      ? ''
      : `<button type="button" class="shop-sell" data-id="${row.id}" aria-label="מכירה: ${escapeHtml(row.name)}, ${row.refund} מטבעות בחזרה">מכירה <span dir="ltr">+${row.refund}</span></button>`
  return `
    <li class="shop-row${popped ? ' bought' : ''}${row.price === null ? ' full' : ''}" data-id="${row.id}">
      <span class="shop-icon" aria-hidden="true"><svg viewBox="0 0 48 48">${ICONS[row.id] ?? ''}</svg></span>
      <span class="shop-body">
        <span class="shop-name-row"><span class="shop-name">${escapeHtml(row.name)}</span><span class="shop-pips" role="img" aria-label="רמה ${row.level} מתוך ${row.top}">${pips}</span></span>
        <span class="shop-text">${escapeHtml(row.text)}</span>
        <span class="shop-change">${change}</span>
      </span>
      <span class="shop-actions">${button}${sell}</span>
    </li>`
}

export function createShop(handlers: ShopHandlers, touch: () => boolean = () => isTouchDevice()): Shop {
  const el = document.createElement('div')
  el.className = 'shop'
  el.hidden = true
  el.innerHTML = `
    <section class="shop-panel" role="dialog" aria-modal="true" aria-labelledby="shop-title">
      <header class="shop-head">
        <h2 id="shop-title" class="shop-title">חנות</h2>
        <p class="shop-bank"><span class="coin-icon" aria-hidden="true"></span><span>בקופה:</span><span class="shop-bank-coins" dir="ltr">0</span></p>
      </header>
      <ul class="shop-rows"></ul>
      <p class="shop-note" role="status" hidden></p>
      <button type="button" class="screen-button shop-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const bank = el.querySelector<HTMLSpanElement>('.shop-bank-coins')!
  const list = el.querySelector<HTMLUListElement>('.shop-rows')!
  const note = el.querySelector<HTMLParagraphElement>('.shop-note')!
  const close = el.querySelector<HTMLButtonElement>('.shop-close')!
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())
  list.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.shop-buy, .shop-sell')
    const id = UPGRADE_IDS.find((u) => u === button?.dataset.id)
    if (button === null || button === undefined || button.disabled || id === undefined) return
    if (button.classList.contains('shop-sell')) handlers.onSell(id)
    else handlers.onBuy(id)
  })

  /** Where focus was when the shop opened, to give it back on close. */
  let returnFocus: HTMLElement | null = null

  return {
    el,
    show(view) {
      if (view === null) {
        if (el.hidden) return
        el.hidden = true
        returnFocus?.focus({ preventScroll: true })
        returnFocus = null
        return
      }
      const opening = el.hidden
      if (opening) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      // A keyboard buyer or seller keeps focus on the same row's button after the rows are redrawn
      // (the other one of the row when it's gone: the last level sold, or the top bought).
      const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.shop-buy, .shop-sell')
      const focusedId = focused?.dataset.id
      const sellFocused = focused?.classList.contains('shop-sell') === true
      bank.textContent = String(view.bank)
      list.innerHTML = view.rows.map((row) => rowHtml(row, row.id === view.bought || row.id === view.sold)).join('')
      note.hidden = view.note === null
      note.textContent = view.note ?? ''
      el.hidden = false
      // Keys only: a focus ring on a phone looks like a bug.
      if (touch()) return
      if (opening) {
        close.focus({ preventScroll: true })
      } else if (focusedId !== undefined) {
        const order = sellFocused ? ['.shop-sell', '.shop-buy'] : ['.shop-buy', '.shop-sell']
        const again = order
          .map((kind) => list.querySelector<HTMLButtonElement>(`${kind}[data-id="${focusedId}"]`))
          .find((b) => b !== null && !b.disabled)
        if (again !== undefined && again !== null) again.focus({ preventScroll: true })
        else close.focus({ preventScroll: true })
      }
    },
    isOpen: () => !el.hidden,
  }
}
