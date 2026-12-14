// The level-up cards: when Hagy reaches a level the run holds still (the loop's `choosing`) and
// this layer shows the choice's 3 cards, stacked on a phone held upright (4 with the shop's 4th
// card: two rows of two, each card's icon over its words), each one big tap target
// with its icon, name, what it does, its level pips and the pair hint ("אבולוציה עם ...": the
// other half of an evolution he already holds, or "איחוד עם ..." on an evolution that merges with an
// evolved weapon he holds, from offers.ts `pairHint`). A pick
// (a tap, a click, or the keys 1 / 2 / 3, and 4) calls `onPick`; main turns it into `loop.choose`. With
// a reroll left (the shop's one-time purchase, and the second shop's "more rerolls"), a "חלוקה מחדש"
// button under the cards, with how many are left, calls `onReroll`; main sends the `reroll` action
// (`loop.act`) and shows the new cards.
// While the run has a block left, each weapon or passive card has a small block button by it (with
// the blocks left): it calls `onBlock`, main sends the `block` action (`loop.act`) and shows the
// cards with the new one in the blocked one's place.
//
// A pick, the reroll and a block count only for a press that *began* at least LEVEL_UP_TAP_DELAY after
// the cards appeared (`pickAllowed`), so a thumb that was steering, or a key already down, never
// picks by accident, even when it lifts over a card. The cards' entrance takes the same time
// (style.css). Cards dealt again by a reroll or a block appear afresh, so the delay starts over.
//
// The layer covers the play column above the touch pad and under the HUD (so the pause button
// still works), and takes every tap over it, so no stick starts under the cards. Its content sits
// below the HUD and clear of the home indicator. `pickAllowed`, `cardView` and `levelUpView` are
// pure for tests (with `hintText`); `createLevelUp` touches the DOM and is checked in the dev server.

import { CONTENT, type CardContent } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { RunConfig } from '../game/run.ts'
import { LEVEL_UP_TAP_DELAY } from '../game/tuning.ts'
import type { Choice, EvolvedWeaponId, FillerId, MergedWeaponId, Ms, Offer, PassiveId, WeaponId } from '../game/types.ts'
import { blockId, offerKey, type PairHint } from '../game/offers.ts'
import { topLevel } from '../game/weapons.ts'

/**
 * Whether a press that began at `pressedAt` may pick a card shown at `shownAt` (both on the same
 * clock, in ms): only one that began at least `delay` after the cards appeared. A press with no
 * known start (or cards never shown) picks nothing.
 */
export function pickAllowed(shownAt: Ms, pressedAt: Ms, delay: Ms = LEVEL_UP_TAP_DELAY): boolean {
  return Number.isFinite(shownAt) && Number.isFinite(pressedAt) && pressedAt - shownAt >= delay
}

/** A card's colour family: yellow weapons, mint passives, a glowing red evolution (or merge), plain fillers. */
export type CardTone = 'weapon' | 'passive' | 'evolve' | 'filler'

/**
 * Which drawing a card shows (the weapon, passive, evolved or merged form or filler it gives;
 * `mystery`, a question mark, for the secret evolution's card, which gives nothing away).
 */
export type CardIcon = WeaponId | PassiveId | EvolvedWeaponId | MergedWeaponId | FillerId | 'mystery'

/** Everything one card shows. */
export interface CardView {
  /** `offerKey` of its offer. */
  readonly key: string
  readonly tone: CardTone
  readonly icon: CardIcon
  /** The small label by the name: new, an upgrade, an evolution, a bonus. */
  readonly badge: string
  readonly name: string
  readonly text: string
  /** Level pips: `level` of `top` filled (the last filled one is the level this card gives); none for evolutions, merges and fillers. */
  readonly pips: { readonly level: number; readonly top: number } | null
  /** The pair hint ("אבולוציה עם כיס גדול", from `pairHint` via `hintText`); `null` hides it. */
  readonly hint: string | null
  /** Whether a block can take it off (a weapon or passive card; evolutions, merges and fillers can't be blocked). */
  readonly blockable: boolean
}

/** The layer's content: the level reached and its cards, in order (the keys 1, 2, 3, 4). */
export interface LevelUpView {
  readonly level: number
  readonly cards: readonly CardView[]
  /** Whether the reroll button shows (the run has a reroll left). */
  readonly reroll: boolean
  /** The run's rerolls left (the shop's one-time reroll plus its "more rerolls"), said under the button. */
  readonly rerolls: number
  /** The run's blocks left: the blockable cards' block buttons show while any is. */
  readonly blocks: number
}

const BADGES = {
  newWeapon: 'נשק חדש',
  newPassive: 'חדש',
  upgrade: 'שדרוג',
  evolve: 'אבולוציה!',
  merge: 'איחוד!',
  filler: 'בונוס',
} as const

/**
 * The pair hint's words: "אבולוציה עם" and the name of the half he holds, or "איחוד עם" and the
 * evolved form he holds that this evolution merges with. Short, so it fits the card's foot on a
 * 320 px phone (the names are a few words, content.ts).
 */
export function hintText(hint: PairHint, text: CardContent = CONTENT.cards): string {
  const { held } = hint
  if (held.kind === 'evolved') return `איחוד עם ${text.evolved[held.id].name}`
  const words = held.kind === 'weapon' ? text.weapons[held.id] : text.passives[held.id]
  return `אבולוציה עם ${words.name}`
}

/**
 * What `offer`'s card shows. `config` gives the top levels (weapons may differ), `text` the words,
 * `pair` the pair hint (offers.ts `pairHint`), if any.
 */
export function cardView(
  offer: Offer,
  config: RunConfig,
  text: CardContent = CONTENT.cards,
  pair: PairHint | null = null,
): CardView {
  const key = offerKey(offer)
  const hint = pair === null ? null : hintText(pair, text)
  const blockable = blockId(offer) !== null
  switch (offer.kind) {
    case 'weapon': {
      const words = text.weapons[offer.id]
      return {
        key,
        tone: 'weapon',
        icon: offer.id,
        badge: offer.level <= 1 ? BADGES.newWeapon : BADGES.upgrade,
        name: words.name,
        text: words.text,
        pips: { level: offer.level, top: topLevel(config.weapons[offer.id]) },
        hint,
        blockable,
      }
    }
    case 'passive': {
      const words = text.passives[offer.id]
      return {
        key,
        tone: 'passive',
        icon: offer.id,
        badge: offer.level <= 1 ? BADGES.newPassive : BADGES.upgrade,
        name: words.name,
        text: words.text,
        pips: { level: offer.level, top: config.offers.passiveLevels },
        hint,
        blockable,
      }
    }
    case 'evolve': {
      // The secret evolution: "???", no picture of it and no hint; its name shows once picked.
      if (offer.secret === true) {
        const words = text.secret
        return { key, tone: 'evolve', icon: 'mystery', badge: BADGES.evolve, name: words.name, text: words.text, pips: null, hint: null, blockable }
      }
      // A weapon with no evolved form yet is never offered one; if it were, its own card stands in.
      const evolved = config.weapons[offer.id].evolved
      const words = evolved === null ? text.weapons[offer.id] : text.evolved[evolved]
      const icon = evolved ?? offer.id
      return { key, tone: 'evolve', icon, badge: BADGES.evolve, name: words.name, text: words.text, pips: null, hint, blockable }
    }
    case 'merge': {
      const words = text.merged[offer.id]
      return { key, tone: 'evolve', icon: offer.id, badge: BADGES.merge, name: words.name, text: words.text, pips: null, hint: null, blockable }
    }
    case 'filler': {
      const words = text.fillers[offer.id]
      return { key, tone: 'filler', icon: offer.id, badge: BADGES.filler, name: words.name, text: words.text, pips: null, hint: null, blockable }
    }
  }
}

/**
 * The layer's content for an open choice. `pair` gives each offer's pair hint (main passes
 * `(offer) => pairHint(run, offer)`); without it no card shows one. `rerolls` is the run's rerolls
 * left (`run.rerolls`): the reroll button shows while any is. `blocks` is the run's blocks left
 * (`run.blocks`): the blockable cards' block buttons show while any is.
 */
export function levelUpView(
  choice: Choice,
  config: RunConfig,
  text: CardContent = CONTENT.cards,
  pair: (offer: Offer) => PairHint | null = () => null,
  rerolls = 0,
  blocks = 0,
): LevelUpView {
  return {
    level: choice.level,
    cards: choice.offers.map((offer) => cardView(offer, config, text, pair(offer))),
    reroll: rerolls > 0,
    rerolls: Math.max(0, rerolls),
    blocks,
  }
}

/** The line under the reroll button: how many the run has left ("נשארה אחת", "נשארו 3"). */
export function rerollNote(rerolls: number): string {
  return rerolls === 1 ? 'נשארה אחת' : `נשארו ${rerolls}`
}

/**
 * Equal for two views of the same cards dealt the same way (level, cards, rerolls and blocks left),
 * so showing them again changes nothing, while a reroll's or a block's new deal (even of the same
 * cards: its count is down) shows afresh.
 */
export function dealKey(view: LevelUpView): string {
  return [view.level, view.rerolls, view.blocks, ...view.cards.map((c) => c.key)].join(' ')
}

/** The block button's spoken form: "חסימה, נשארו 3". */
export function blockLabel(blocks: number): string {
  return `חסימה, נשארו ${blocks}`
}

/** The pips' spoken form: "רמה 3 מתוך 5". */
export function pipsLabel(level: number, top: number): string {
  return `רמה ${level} מתוך ${top}`
}

// ---------- Drawing ----------

// Each card's art, in a 48 × 48 box. Plain SVG, so it is crisp at any pixel ratio.
const INK = '#1d1d27'
const card = (fill: string, angle: number) => `
  <g transform="rotate(${angle} 24 24)">
    <rect x="13.5" y="7.5" width="22" height="32" rx="4" fill="rgb(0 0 0 / 0.35)" transform="translate(2.5 3)" />
    <rect x="13.5" y="7.5" width="22" height="32" rx="4" fill="${fill}" stroke="${INK}" stroke-width="2.5" />
    <path d="M18 12h6l-6 10z" fill="rgb(255 255 255 / 0.6)" />
  </g>`
const spark = (x: number, y: number, r: number) =>
  `<path d="M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}z" fill="#fff6c9" />`

/**
 * A football at (`cx`, `cy`), `r` units round: white, with a black patch in the middle and seams
 * out to the rim.
 */
const football = (cx: number, cy: number, r: number) => {
  const at = (k: number, d: number) => {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 5
    return `${(cx + Math.cos(a) * d).toFixed(2)} ${(cy + Math.sin(a) * d).toFixed(2)}`
  }
  const patch = [0, 1, 2, 3, 4].map((k) => at(k, r * 0.38)).join('L')
  const seams = [0, 1, 2, 3, 4].map((k) => `M${at(k, r * 0.38)}L${at(k, r)}`).join('')
  return `
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2.4" />
  <path d="${seams}" stroke="${INK}" stroke-width="1.5" />
  <path d="M${patch}z" fill="${INK}" />`
}

/** The whistle: a silver referee's whistle on its cord, blowing sound rings. */
const whistle = (rings: string) => `
  ${rings}
  <path d="M30 31c3 4 7 7 12 8" fill="none" stroke="#ff4b4b" stroke-width="2.4" stroke-linecap="round" />
  <path d="M6 21h14v-5h9v5a10 10 0 1 1-17.3 6.8H6z" fill="#d9dde8" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
  <circle cx="22" cy="29" r="4" fill="#9aa3b5" stroke="${INK}" stroke-width="2" />
  <path d="M9 23.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round" />`
const WHISTLE_RINGS = `
  <g fill="none" stroke="#9fe8ff" stroke-linecap="round">
    <path d="M33 11a9 9 0 0 1 6 6" stroke-width="2.6" />
    <path d="M35 4a16 16 0 0 1 10 10" stroke-width="2.4" opacity="0.6" />
  </g>`

/** A small slipper (sole and strap), toe up, centred on (24, 24) before `transform`. */
const smallSlipper = (transform: string) => `
  <g transform="${transform}">
    <path d="M24 13c4 0 6 3.4 6 8v7c0 4.6-2.7 8-6 8s-6-3.4-6-8v-7c0-4.6 2-8 6-8z" fill="#ff4fa3" stroke="${INK}" stroke-width="2.2" />
    <path d="M18.3 19.5h11.4v4.5H18.3z" fill="#f4f2ea" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
  </g>`

/**
 * A closed book centred on (`cx`, `cy`), `w` × `h` units, turned `angle` degrees: a `cover` with a
 * dark spine on the left, cream page edges on the right and a gold band.
 */
const book = (cx: number, cy: number, w: number, h: number, angle: number, cover: string) => {
  const x = cx - w / 2
  const y = cy - h / 2
  const ink = Math.max(1.4, w * 0.11)
  return `
  <g transform="rotate(${angle} ${cx} ${cy})">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.1}" fill="${cover}" stroke="${INK}" stroke-width="${ink}" />
    <path d="M${x + w * 0.2} ${y}v${h}" stroke="${INK}" stroke-width="${ink * 0.7}" />
    <path d="M${x + w - ink} ${y + h * 0.1}v${h * 0.8}" stroke="#f4f2ea" stroke-width="${ink}" />
    <rect x="${x + w * 0.32}" y="${y + h * 0.28}" width="${w * 0.44}" height="${h * 0.2}" fill="#ffd23f" stroke="${INK}" stroke-width="${ink * 0.6}" />
  </g>`
}

const BASE_ICONS: Record<Exclude<CardIcon, MergedWeaponId>, string> = {
  card: card('#ffd23f', -12),
  'red-card': `${card('#ff4b4b', 10)}${spark(9, 12, 6)}${spark(40, 36, 5)}${spark(39, 9, 3.5)}`,
  whistle: whistle(WHISTLE_RINGS),
  'final-whistle': `
    <g fill="none" stroke="#ff7a3d" stroke-linecap="round">
      <circle cx="22" cy="28" r="19" stroke-width="2.6" opacity="0.5" />
      <path d="M33 11a9 9 0 0 1 6 6" stroke-width="3" />
      <path d="M35 4a16 16 0 0 1 10 10" stroke-width="2.6" />
    </g>
    ${whistle('')}
    ${spark(8, 9, 5)}`,
  steam: `
    <circle cx="24" cy="27" r="19" fill="rgb(255 120 80 / 0.28)" stroke="#ff8a5c" stroke-width="2" stroke-dasharray="4 3" />
    <g fill="#f4f2ea" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round">
      <path d="M11 30a6 6 0 0 1 3-11 8 8 0 0 1 14-4 7 7 0 0 1 11 5 6 6 0 0 1-1 11z" />
    </g>
    <g fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round">
      <path d="M16 41c-2-2 2-4 0-6" />
      <path d="M24 44c-2-2 2-4 0-6" />
      <path d="M32 41c-2-2 2-4 0-6" />
    </g>`,
  // A wooden sauna bucket in a hot red ring, steam curling up out of it.
  sauna: `
    <circle cx="24" cy="26" r="20" fill="rgb(255 70 40 / 0.32)" stroke="#ff5a36" stroke-width="2.6" stroke-dasharray="5 3" />
    <g fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round">
      <path d="M17 15c-2.5-3 2.5-5 0-9" />
      <path d="M24 13c-2.5-3 2.5-5 0-9" />
      <path d="M31 15c-2.5-3 2.5-5 0-9" />
    </g>
    <path d="M11 19h26l-3 19a4 4 0 0 1-4 3.4H18a4 4 0 0 1-4-3.4z" fill="#c9844a" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M12.5 26h23M13.6 33h20.8" stroke="${INK}" stroke-width="2" />
    <path d="M37 22l8-8" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" />
    <path d="M17 22v14" stroke="rgb(255 255 255 / 0.4)" stroke-width="2.2" stroke-linecap="round" />`,
  // Three pink slippers whirling round a centre, swirl strokes behind them.
  'slipper-storm': `
    <g fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.7">
      <path d="M24 4a20 20 0 0 1 18 12" />
      <path d="M41 34a20 20 0 0 1-19 10" />
      <path d="M6 32a20 20 0 0 1 0-16" />
    </g>
    ${smallSlipper('translate(0 -11) rotate(70 24 24)')}
    ${smallSlipper('translate(10 7) rotate(190 24 24)')}
    ${smallSlipper('translate(-10 7) rotate(310 24 24)')}`,
  slipper: `
    <path d="M3 30c4-6 6-12 7-20M8 36c5-4 8-8 10-14" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.6" />
    <g transform="rotate(32 28 24)">
      <path d="M28 4c6 0 9 5 9 12v16c0 7-4 12-9 12s-9-5-9-12V16c0-7 3-12 9-12z" fill="#ff7b29" stroke="${INK}" stroke-width="2.4" />
      <path d="M19.5 15h17v7h-17z" fill="#f4f2ea" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <path d="M24 30v9" stroke="rgb(255 255 255 / 0.45)" stroke-width="2.4" stroke-linecap="round" />
    </g>`,
  // A review monitor with a violet beam fanning out of it across the card.
  var: `
    <path d="M24 30L46 8v22z" fill="rgb(190 150 255 / 0.35)" />
    <path d="M24 30L46 8" stroke="#e9dcff" stroke-width="2.6" stroke-linecap="round" />
    <rect x="3" y="20" width="24" height="17" rx="3" fill="#2b2f45" stroke="${INK}" stroke-width="2.4" />
    <rect x="6.5" y="23.5" width="17" height="10" rx="1.5" fill="#b68cff" />
    <text x="15" y="31.6" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7.5" font-weight="900" fill="#fff">VAR</text>
    <path d="M11 37l-2 6h12l-2-6" fill="#2b2f45" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />`,
  // The review monitor with two beams going out opposite ways inside a full circle.
  'all-angles': `
    <circle cx="24" cy="24" r="21" fill="rgb(190 150 255 / 0.18)" stroke="#d8c4ff" stroke-width="2" stroke-dasharray="3 3" />
    <path d="M24 24L45 3M24 24L3 45" stroke="#f6f0ff" stroke-width="3" stroke-linecap="round" />
    <path d="M24 24L45 3M24 24L3 45" stroke="#b68cff" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="44" cy="4" r="2.6" fill="#ffd23f" />
    <circle cx="4" cy="44" r="2.6" fill="#ffd23f" />
    <rect x="12" y="16" width="24" height="17" rx="3" fill="#2b2f45" stroke="${INK}" stroke-width="2.4" />
    <rect x="15.5" y="19.5" width="17" height="10" rx="1.5" fill="#b68cff" />
    <text x="24" y="27.6" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7.5" font-weight="900" fill="#fff">VAR</text>
    ${spark(40, 38, 4.5)}`,
  // "VAR אינסופי": the review monitor with three beams round it in a gold ring, turning arrows
  // between them.
  'endless-var': `
    <circle cx="24" cy="24" r="21" fill="rgb(190 150 255 / 0.22)" stroke="#ffd23f" stroke-width="2" stroke-dasharray="3 3" />
    <g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.75">
      <path d="M39.97 29.81A17 17 0 0 1 32.5 38.72" />
      <path d="M10.98 34.93A17 17 0 0 1 7 24" />
      <path d="M21.05 7.26A17 17 0 0 1 32.5 9.28" />
    </g>
    <path d="M24 24L45 24M24 24L13.5 42.2M24 24L13.5 5.8" stroke="#f6f0ff" stroke-width="3" stroke-linecap="round" />
    <path d="M24 24L45 24M24 24L13.5 42.2M24 24L13.5 5.8" stroke="#b68cff" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="44" cy="24" r="2.6" fill="#ffd23f" />
    <circle cx="14" cy="41.4" r="2.6" fill="#ffd23f" />
    <circle cx="14" cy="6.6" r="2.6" fill="#ffd23f" />
    <rect x="12" y="16" width="24" height="17" rx="3" fill="#2b2f45" stroke="${INK}" stroke-width="2.4" />
    <rect x="15.5" y="19.5" width="17" height="10" rx="1.5" fill="#b68cff" />
    <text x="24" y="27.6" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7.5" font-weight="900" fill="#fff">VAR</text>`,
  // The secret evolution's card: a big question mark in a dashed gold ring.
  mystery: `
    <circle cx="24" cy="24" r="20" fill="rgb(255 75 75 / 0.18)" stroke="#ffd23f" stroke-width="2.4" stroke-dasharray="4 3" />
    <text x="24" y="34" text-anchor="middle" font-family="system-ui, sans-serif" font-size="30" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="2.4" paint-order="stroke">?</text>
    ${spark(40, 9, 5)}
    ${spark(9, 39, 4)}`,
  // The linesman's flag up (red and yellow squares) over a white chalk line.
  flag: `
    <path d="M3 40h42" stroke="rgb(0 0 0 / 0.35)" stroke-width="6" stroke-linecap="round" />
    <path d="M3 40h42" stroke="#fff" stroke-width="3.6" stroke-linecap="round" />
    <path d="M13 44V5" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" />
    <path d="M13 44V5" stroke="#c9ccd6" stroke-width="1.6" stroke-linecap="round" />
    <path d="M14 6h14v10H14zM28 16h14v10H28z" fill="#ff4b4b" />
    <path d="M28 6h14v10H28zM14 16h14v10H14z" fill="#ffd23f" />
    <path d="M14 6h28v20H14z" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />`,
  // Two chalk lines crossing in a red glow, the flag up over them.
  'offside-line': `
    <g stroke-linecap="round">
      <path d="M3 27l42 18M3 45l42-18" stroke="#ff4b4b" stroke-width="6.5" opacity="0.6" />
      <path d="M3 27l42 18M3 45l42-18" stroke="#fff" stroke-width="3.2" />
    </g>
    <path d="M22 37V4" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" />
    <path d="M22 37V4" stroke="#c9ccd6" stroke-width="1.6" stroke-linecap="round" />
    <path d="M23 5h11v8H23zM34 13h11v8H34z" fill="#ff4b4b" />
    <path d="M34 5h11v8H34zM23 13h11v8H23z" fill="#ffd23f" />
    <path d="M23 5h22v16H23z" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
    ${spark(9, 11, 5)}`,
  // The white penalty spot on a patch of grass, the ball on it.
  penalty: `
    <ellipse cx="24" cy="37" rx="21" ry="8" fill="#3fae5a" stroke="${INK}" stroke-width="2.2" />
    <ellipse cx="24" cy="37" rx="10" ry="4" fill="#fff" stroke="${INK}" stroke-width="1.6" />
    ${football(24, 22, 12)}`,
  // The ball on its spot inside an orange blast ring, sparks flying.
  'penalty-kick': `
    <circle cx="24" cy="26" r="21" fill="rgb(255 122 61 / 0.28)" stroke="#ff7a3d" stroke-width="2.6" stroke-dasharray="5 3" />
    <ellipse cx="24" cy="37" rx="12" ry="4.5" fill="#fff" stroke="${INK}" stroke-width="1.8" />
    ${football(24, 23, 11)}
    ${spark(8, 10, 5)}
    ${spark(41, 11, 4)}`,
  // A silver stopwatch in an ice-blue frost ring, its hand stopped at the top.
  stopwatch: `
    <circle cx="24" cy="27" r="20" fill="rgb(150 215 255 / 0.25)" stroke="#8fd3ff" stroke-width="2" stroke-dasharray="3 3" />
    <rect x="20.5" y="3" width="7" height="5" rx="1.5" fill="#c9ccd6" stroke="${INK}" stroke-width="2" />
    <path d="M34 9.5l3.5-3.5" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" />
    <circle cx="24" cy="27" r="15" fill="#c9ccd6" stroke="${INK}" stroke-width="2.4" />
    <circle cx="24" cy="27" r="11.5" fill="#f4fbff" stroke="${INK}" stroke-width="1.4" />
    <path d="M24 17.5v2.5M33.5 27H31M24 36.5V34M14.5 27H17" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" />
    <path d="M24 27V19.5" stroke="#e63946" stroke-width="2.4" stroke-linecap="round" />
    <circle cx="24" cy="27" r="2" fill="${INK}" />`,
  // The stopwatch, frosted and burning at the edge, with the fourth official's "+" board.
  'injury-time': `
    <circle cx="20" cy="27" r="19" fill="rgb(150 215 255 / 0.3)" stroke="#5fc0ff" stroke-width="2.6" />
    <rect x="16.5" y="4" width="7" height="5" rx="1.5" fill="#c9ccd6" stroke="${INK}" stroke-width="2" />
    <circle cx="20" cy="27" r="14" fill="#c9ccd6" stroke="${INK}" stroke-width="2.4" />
    <circle cx="20" cy="27" r="10.5" fill="#f4fbff" stroke="${INK}" stroke-width="1.4" />
    <path d="M20 27l6-5" stroke="#e63946" stroke-width="2.4" stroke-linecap="round" />
    <circle cx="20" cy="27" r="2" fill="${INK}" />
    <rect x="27" y="29" width="19" height="14" rx="2.5" fill="#1d1d27" stroke="${INK}" stroke-width="2" />
    <text x="36.5" y="40" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="#ff4b4b">+5</text>
    ${spark(40, 9, 5)}`,
  // The referee's rulebook, with a smaller one flying round it on a dashed orbit.
  rulebook: `
    <circle cx="24" cy="25" r="19" fill="none" stroke="#ffd98a" stroke-width="2" stroke-dasharray="3 3" />
    ${book(24, 25, 18, 23, -10, '#2f55d4')}
    ${book(39, 9, 9, 11, 25, '#2f55d4')}
    <path d="M30 4a19 19 0 0 0-11 2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.6" />`,
  // The rulebook in red and gold, four books round it on a wider glowing orbit.
  'full-rulebook': `
    <circle cx="24" cy="24" r="21" fill="rgb(255 210 63 / 0.18)" stroke="#ffd23f" stroke-width="2.4" />
    ${book(24, 24, 16, 20, -8, '#d42b3d')}
    ${book(24, 4.5, 7, 9, 0, '#d42b3d')}
    ${book(43.5, 24, 7, 9, 90, '#d42b3d')}
    ${book(24, 43.5, 7, 9, 180, '#d42b3d')}
    ${book(4.5, 24, 7, 9, 270, '#d42b3d')}
    ${spark(39, 9, 5)}`,
  pocket: `
    <g stroke="${INK}" stroke-width="2.2">
      <rect x="13" y="5" width="13" height="19" rx="2.5" fill="#ffd23f" transform="rotate(-14 19 14)" />
      <rect x="23" y="4" width="13" height="19" rx="2.5" fill="#ffd23f" transform="rotate(10 29 13)" />
      <path d="M8 19h32v13a9 9 0 0 1-9 9H17a9 9 0 0 1-9-9z" fill="#4d7cff" />
      <path d="M8 19h32l-3 7H11z" fill="#3a63d8" />
    </g>
    <path d="M14 30h20" stroke="rgb(255 255 255 / 0.45)" stroke-width="2" stroke-dasharray="3 3" />`,
  lungs: `
    <g fill="none" stroke="#66e8c2" stroke-linecap="round">
      <circle cx="24" cy="24" r="19" stroke-width="2.5" opacity="0.45" />
      <circle cx="24" cy="24" r="13" stroke-width="3" opacity="0.75" />
    </g>
    <circle cx="24" cy="24" r="7" fill="#66e8c2" stroke="${INK}" stroke-width="2.2" />
    <path d="M38 8l4-4M41 14l5-1M34 5l1-4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" />`,
  legs: `
    <path d="M3 20h9M1 27h9M4 34h7" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.8" />
    <path d="M14 33c0-3 2-5 4-5h4l3-10h7l2 7c5 1 9 3 11 6 1 2 0 5-2 5H16c-1 0-2-1-2-3z" fill="#ff8a3d" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
    <path d="M14 36h31" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" />
    <path d="M14 36c0 2 1 3 3 3h25c2 0 3-1 3-3" fill="#fff" stroke="${INK}" stroke-width="2.2" />
    <path d="M27 24h5M26 28h6" stroke="#fff" stroke-width="2" stroke-linecap="round" />`,
  // A mint heart with a breath of wind curling past it and a small plus: health creeping back.
  'second-wind': `
    <path d="M2 14c6-3 11 2 16-1M1 22c5-2 8 1 12 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.7" />
    <path d="M27 43s-14-8.5-17.2-17.4C7.4 19.2 11.4 12.6 18 12.6c3.7 0 6.6 2 9 5.2 2.4-3.2 5.3-5.2 9-5.2 6.6 0 10.6 6.6 8.2 13C41 34.5 27 43 27 43z" fill="#66e8c2" stroke="${INK}" stroke-width="2.4" />
    <path d="M15 20c1-2.6 2.8-3.6 4.6-3.6" stroke="rgb(255 255 255 / 0.7)" stroke-width="2.4" stroke-linecap="round" fill="none" />
    <path d="M39 3v10M34 8h10" stroke="#fff" stroke-width="3" stroke-linecap="round" />`,
  // An eye with a mint iris and a crosshair: every hit lands where it hurts.
  'sharp-eye': `
    <path d="M3 24c5-9 12-14 21-14s16 5 21 14c-5 9-12 14-21 14S8 33 3 24z" fill="#fff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <circle cx="24" cy="24" r="8" fill="#66e8c2" stroke="${INK}" stroke-width="2.2" />
    <circle cx="24" cy="24" r="3.4" fill="${INK}" />
    <path d="M24 2v6M24 40v6M41 6l-3 4" stroke="#fff" stroke-width="2.6" stroke-linecap="round" />`,
  // A thermometer in the red, with heat curling off it: everything comes back sooner.
  'hot-blood': `
    <path d="M33 10c-2 3 2 5 0 8M40 14c-2 3 2 5 0 8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.8" />
    <path d="M18 8a6 6 0 0 1 12 0v20a9.5 9.5 0 1 1-12 0z" fill="#f4f2ea" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M24 12v20" stroke="#ff4b4b" stroke-width="4.4" stroke-linecap="round" />
    <circle cx="24" cy="35.5" r="5.6" fill="#ff4b4b" />
    <path d="M30 14h4M30 20h4" stroke="${INK}" stroke-width="2" stroke-linecap="round" />`,
  // A big mint ear with "שקט" tokens drifting in to it from far away.
  'quiet-reach': `
    <path d="M14 26c0-11 6-18 15-18 8 0 14 6 14 14 0 6-3 9-6 12-3 3-3 6-4 8-1 3-4 4-6 4-4 0-6-3-6-6" fill="#66e8c2" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M22 24c0-5 3-9 7-9s7 3 7 7c0 3-2 4-4 5" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" />
    <g fill="#d9f8ee" stroke="${INK}" stroke-width="1.6">
      <circle cx="4" cy="12" r="2.6" />
      <circle cx="5" cy="34" r="2.2" />
      <circle cx="9" cy="23" r="1.8" />
    </g>`,
  // A four-leaf clover with a gold spark: luck.
  luck: `
    <path d="M24 30c2 6 3 10 1 15" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" />
    <g fill="#5fd36a" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round">
      <path d="M24 24c-3-6-12-9-14-3s6 8 14 3z" />
      <path d="M24 24c6-3 9-12 3-14s-8 6-3 14z" />
      <path d="M24 24c3 6 12 9 14 3s-6-8-14-3z" />
      <path d="M24 24c-6 3-9 12-3 14s8-6 3-14z" />
    </g>
    <circle cx="24" cy="24" r="2.4" fill="#3aa848" />
    ${spark(40, 8, 5)}`,
  // A white shin guard with a blue band, a dent of a hit bouncing off it.
  armour: `
    <path d="M15 6h18c2 0 3 1 3 3v19c0 9-5 15-12 15S12 37 12 28V9c0-2 1-3 3-3z" fill="#f4f2ea" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M12.5 17h23v7h-23z" fill="#4d7cff" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
    <path d="M19 30v6" stroke="rgb(0 0 0 / 0.18)" stroke-width="2.4" stroke-linecap="round" />
    <path d="M4 34l5-2M3 26l6 1M40 34l5-2" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.8" />`,
  // Two yellow cards behind a gold "+1" badge: one more of everything.
  amount: `
    <g stroke="${INK}" stroke-width="2.2">
      <rect x="6" y="8" width="14" height="20" rx="2.5" fill="#ffd23f" transform="rotate(-12 13 18)" />
      <rect x="15" y="6" width="14" height="20" rx="2.5" fill="#ffd23f" transform="rotate(8 22 16)" />
    </g>
    <circle cx="32" cy="32" r="12" fill="#ff7a3d" stroke="${INK}" stroke-width="2.4" />
    <path d="M24.5 32h7M28 28.5v7" stroke="#fff" stroke-width="2.8" stroke-linecap="round" />
    <path d="M35 27.5l2.5-1.5v12" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />`,
  // An hourglass, sand running down: the effects last longer.
  duration: `
    <path d="M11 5h26M11 43h26" stroke="${INK}" stroke-width="3" stroke-linecap="round" />
    <path d="M14 6h20c0 9-6 13-8 18 2 5 8 9 8 18H14c0-9 6-13 8-18-2-5-8-9-8-18z" fill="#d9f2ff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M17 11h14c-1 4-5 7-7 9-2-2-6-5-7-9zM16.5 40c1-5 5-8 7.5-9.5 2.5 1.5 6.5 4.5 7.5 9.5z" fill="#ffc94a" />
    <path d="M24 20v11" stroke="#ffc94a" stroke-width="1.8" stroke-dasharray="1.6 2" />`,
  health: `
    <path d="M24 41s-15-9.2-18.6-18.8C2.8 15.2 7.2 8 14.4 8c4 0 7.2 2.2 9.6 5.6C26.4 10.2 29.6 8 33.6 8c7.2 0 11.6 7.2 9 14.2C39 31.8 24 41 24 41z" fill="#ff5a5f" stroke="${INK}" stroke-width="2.4" />
    <path d="M12 16c1-3 3-4 5-4" stroke="rgb(255 255 255 / 0.7)" stroke-width="2.6" stroke-linecap="round" fill="none" />
    <path d="M24 19v12M18 25h12" stroke="#fff" stroke-width="3.4" stroke-linecap="round" />`,
  rage: `
    <path d="M24 43c-9 0-15-6-15-14 0-7 5-11 7-17 1 4 3 6 5 7 0-6 3-11 8-15 0 7 5 10 8 15 2 3 3 6 3 10 0 8-7 14-16 14z" fill="#ff4b4b" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M24 43c-5 0-8-3-8-8 0-4 3-6 4-9 1 2 2 3 4 4 0-3 2-6 4-8 1 4 4 6 4 10 0 6-3 11-8 11z" fill="#ffd23f" />`,
  vacuum: `
    <path d="M10 8v16a14 14 0 0 0 28 0V8h-9v16a5 5 0 0 1-10 0V8z" fill="#ff4b4b" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M10 8h9v7h-9zM29 8h9v7h-9z" fill="#d9dde8" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" />
    <g fill="#66e8c2" stroke="${INK}" stroke-width="1.6">
      <circle cx="24" cy="44" r="3" />
      <circle cx="9" cy="40" r="2.4" />
      <circle cx="39" cy="40" r="2.4" />
    </g>`,
  coins: `
    <ellipse cx="20" cy="33" rx="13" ry="5" fill="#d9a514" stroke="${INK}" stroke-width="2.2" />
    <ellipse cx="20" cy="29" rx="13" ry="5" fill="#ffd23f" stroke="${INK}" stroke-width="2.2" />
    <ellipse cx="20" cy="25" rx="13" ry="5" fill="#ffd23f" stroke="${INK}" stroke-width="2.2" />
    <circle cx="31" cy="17" r="11" fill="#ffd23f" stroke="${INK}" stroke-width="2.4" />
    <circle cx="31" cy="17" r="6.5" fill="none" stroke="#d9a514" stroke-width="2" />
    <path d="M25 11c2-2 4-2.6 6-2.6" stroke="rgb(255 255 255 / 0.8)" stroke-width="2.4" stroke-linecap="round" fill="none" />`,
}

// A merged weapon: its two evolved forms' drawings, smaller and overlapping corner to corner, in a
// gold ring.
const mergedIcon = (a: string, b: string) => `
  <circle cx="24" cy="24" r="22" fill="rgb(255 210 63 / 0.16)" stroke="#ffd23f" stroke-width="2.4" />
  <g transform="translate(1 1) scale(0.62)">${a}</g>
  <g transform="translate(17 17) scale(0.62)">${b}</g>
  ${spark(41, 7, 5)}`

const ICONS: Record<CardIcon, string> = {
  ...BASE_ICONS,
  'full-judgement': mergedIcon(BASE_ICONS['red-card'], BASE_ICONS['all-angles']),
  'storm-finale': mergedIcon(BASE_ICONS['slipper-storm'], BASE_ICONS['final-whistle']),
}

/** A card's drawing (the inside of a 48 × 48 `<svg>`), for other screens that show the same item. */
export function cardIconSvg(icon: CardIcon): string {
  return ICONS[icon]
}

const STAR_ICON = `<svg class="lu-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" /></svg>`
const REROLL_ICON = `<svg class="lu-reroll-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 9a7.5 7.5 0 0 0-13.4-2.2M5 15a7.5 7.5 0 0 0 13.4 2.2" /><path d="M5 3v4.5h4.5M19 21v-4.5h-4.5" /></g></svg>`
const BLOCK_ICON = `<svg class="lu-block-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M6 6l12 12" /></g></svg>`
const LINK_ICON = `<svg class="lu-hint-icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6" /></g></svg>`

export interface LevelUpHandlers {
  /** A card was picked (by its place, 0..3), by a press that began late enough. */
  onPick(index: number): void
  /** The reroll button was pressed (shown only with a reroll left), by a press that began late enough. */
  onReroll(): void
  /** Card `index`'s block button was pressed (shown only with a block left), by a press that began late enough. */
  onBlock(index: number): void
}

export interface LevelUp {
  /** Add it above the touch pad and under the HUD. */
  readonly el: HTMLDivElement
  /**
   * Shows `view`'s cards, or hides the layer for `null`. Cards that appear (from hidden, for a new
   * level, or dealt again by a reroll or a block) start the LEVEL_UP_TAP_DELAY afresh; showing the same deal
   * again (`dealKey`) changes nothing.
   */
  show(view: LevelUpView | null): void
  /** A digit key went down: picks that card (1 is the first), under the same delay as a tap. */
  key(digit: 1 | 2 | 3 | 4): void
}

export interface LevelUpOptions {
  /** The clock presses and the cards' appearance are measured on. */
  now?: () => Ms
  /** Touch devices hide the key numbers. Read each time the cards appear. */
  touch?: () => boolean
}

export function createLevelUp(handlers: LevelUpHandlers, options: LevelUpOptions = {}): LevelUp {
  const now = options.now ?? (() => performance.now())
  const touch = options.touch ?? (() => isTouchDevice())

  const el = document.createElement('div')
  el.className = 'level-up'
  el.hidden = true
  el.style.setProperty('--tap-delay', `${LEVEL_UP_TAP_DELAY}ms`)
  el.innerHTML = `
    <section class="lu-panel" role="dialog" aria-labelledby="lu-title" aria-describedby="lu-sub">
      <header class="lu-head">
        <h2 id="lu-title" class="lu-title">${STAR_ICON}<span>רמה <span class="lu-level" dir="ltr">2</span>!</span></h2>
        <p id="lu-sub" class="lu-sub">בחרו קלף אחד<span class="lu-sub-keys"></span></p>
      </header>
      <div class="lu-cards"></div>
      <button type="button" class="lu-reroll" hidden>${REROLL_ICON}<span>חלוקה מחדש</span><span class="lu-reroll-note"></span></button>
    </section>`
  const levelText = el.querySelector<HTMLSpanElement>('.lu-level')!
  const subKeys = el.querySelector<HTMLSpanElement>('.lu-sub-keys')!
  const list = el.querySelector<HTMLDivElement>('.lu-cards')!
  const rerollButton = el.querySelector<HTMLButtonElement>('.lu-reroll')!
  const rerollNoteText = el.querySelector<HTMLSpanElement>('.lu-reroll-note')!

  /** When the cards on screen appeared (-Infinity while hidden). */
  let shownAt = -Infinity
  /** `dealKey` of the cards on screen ('' while hidden). */
  let shownDeal = ''
  let count = 0
  /** Per card, when the press on it began (null: no press began on it since it appeared). */
  const pressedAt: (Ms | null)[] = []
  /** When the press on the reroll button began (null: none since the cards appeared). */
  let rerollPressedAt: Ms | null = null
  /** Per card, when the press on its block button began (null: none since it appeared). */
  const blockPressedAt: (Ms | null)[] = []

  // The layer itself takes every tap over it (style.css), so none reaches the stick under it. A
  // press on a card notes when it began.
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as Element | null)?.closest('.lu-reroll')) {
      rerollPressedAt = now()
      return
    }
    const block = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-block')
    if (block !== null && block !== undefined) {
      blockPressedAt[Number(block.dataset.index)] = now()
      return
    }
    const card = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-card')
    if (card === null || card === undefined) return
    const index = Number(card.dataset.index)
    pressedAt[index] = now()
  })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  list.addEventListener('click', (e) => {
    const block = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-block')
    if (block !== null && block !== undefined) {
      const index = Number(block.dataset.index)
      // Enter or Space on the focused button (detail 0) begins its press now.
      const began = e.detail === 0 ? now() : blockPressedAt[index]
      if (el.hidden || began === null || began === undefined || index < 0 || index >= count) return
      if (pickAllowed(shownAt, began)) handlers.onBlock(index)
      return
    }
    const card = (e.target as Element | null)?.closest<HTMLButtonElement>('.lu-card')
    if (card === null || card === undefined) return
    const index = Number(card.dataset.index)
    // Enter or Space on a focused card (detail 0) begins its press now.
    const began = e.detail === 0 ? now() : pressedAt[index]
    if (began !== null && began !== undefined) tryPick(index, began)
  })

  rerollButton.addEventListener('click', (e) => {
    // Enter or Space on the focused button (detail 0) begins its press now.
    const began = e.detail === 0 ? now() : rerollPressedAt
    if (el.hidden || rerollButton.hidden || began === null || !pickAllowed(shownAt, began)) return
    handlers.onReroll()
  })

  function tryPick(index: number, began: Ms): void {
    if (el.hidden || index < 0 || index >= count) return
    if (!pickAllowed(shownAt, began)) return
    handlers.onPick(index)
  }

  function cardHtml(view: CardView, index: number, blocks: number): string {
    const pips =
      view.pips === null
        ? ''
        : `<span class="lu-pips" role="img" aria-label="${pipsLabel(view.pips.level, view.pips.top)}">${Array.from(
            { length: view.pips.top },
            (_, k) => `<span class="lu-pip${k < view.pips!.level ? ' on' : ''}${k === view.pips!.level - 1 ? ' new' : ''}"></span>`,
          ).join('')}</span>`
    const hint = view.hint === null ? '' : `<span class="lu-hint">${LINK_ICON}<span>${escapeHtml(view.hint)}</span></span>`
    const foot = pips === '' && hint === '' ? '' : `<span class="lu-foot">${pips}${hint}</span>`
    const blockable = view.blockable && blocks > 0
    // A sibling of the card (a button can't hold a button), on its top inline-end corner.
    const block = blockable
      ? `<button type="button" class="lu-block" data-index="${index}" aria-label="${blockLabel(blocks)}">${BLOCK_ICON}<span class="lu-block-count" dir="ltr">${blocks}</span></button>`
      : ''
    return `
      <div class="lu-slot" style="--i: ${index}">
      <button type="button" class="lu-card" data-index="${index}" data-tone="${view.tone}">
        <span class="lu-icon" aria-hidden="true"><svg viewBox="0 0 48 48">${ICONS[view.icon]}</svg></span>
        <span class="lu-body">
          <span class="lu-name-row"><span class="lu-name">${escapeHtml(view.name)}</span><span class="lu-badge">${escapeHtml(view.badge)}</span></span>
          <span class="lu-text">${escapeHtml(view.text)}</span>
          ${foot}
        </span>
        <kbd class="lu-key" aria-hidden="true">${index + 1}</kbd>
      </button>
      ${block}
      </div>`
  }

  return {
    el,
    show(view) {
      if (view === null) {
        el.hidden = true
        shownAt = -Infinity
        shownDeal = ''
        return
      }
      const deal = dealKey(view)
      if (!el.hidden && deal === shownDeal) return
      shownAt = now()
      shownDeal = deal
      count = view.cards.length
      pressedAt.length = 0
      blockPressedAt.length = 0
      rerollPressedAt = null
      levelText.textContent = String(view.level)
      // 4 cards (the shop's 4th) sit in two rows of two (style.css `.level-up.four`).
      el.classList.toggle('four', count === 4)
      subKeys.innerHTML = ` · מקשים ${view.cards.map((_, k) => `<kbd>${k + 1}</kbd>`).join(' ')}`
      list.innerHTML = view.cards.map((card, k) => cardHtml(card, k, view.blocks)).join('')
      rerollButton.hidden = !view.reroll
      rerollNoteText.textContent = rerollNote(view.rerolls)
      // Read each time: a laptop with a touch screen may switch.
      const isTouch = touch()
      el.classList.toggle('touch', isTouch)
      subKeys.hidden = isTouch
      el.hidden = false
    },
    key(digit) {
      tryPick(digit - 1, now())
    },
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}
