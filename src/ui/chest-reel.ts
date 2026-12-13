// The chest's reel: when Hagy opens a mini-boss's chest the run holds still (the loop's `choosing`,
// run.ts `held`) and this layer shows what the sim already decided (chest.ts `openChest`). A reel
// of sizes (x1, x3, x5) spins for CHEST_REEL_SPIN, slowing down, and lands on the chest's size;
// then its rewards come up one by one, one every CHEST_REVEAL_STEP, each with its card's icon and
// words (an evolution's name under "אבולוציה!", "+1 <item>" under its new level, "+30" health,
// "+15" coins). The biggest size is the jackpot: the title turns "ג׳קפוט!" and the layer flashes
// gold (style.css), and `onLand` tells main, which plays its fanfare and freezes the run
// (FREEZE_JACKPOT). Under reduced motion the reel lands at once with every reward shown, and the
// flash is a still gold glow.
//
// A tap anywhere on the layer (or Enter / Space on its button, on a laptop) skips to the result;
// a tap on the result closes it (`onClose`; main sends `closeChest` with `loop.choose`). Like the
// level-up cards, a press counts only if it *began* at least LEVEL_UP_TAP_DELAY after the reel
// appeared, and a close only if it began that long after the result did, so a steering thumb or
// the tap that skipped never closes it by accident.
//
// The layer sits where the level-up cards do (over the touch pad, under the HUD, whose pause still
// works). A pause hides it (`setShown(false)`); shown again it is at its result, the tap delay
// afresh. `chestReelView`, `reelTimes`, `reelStage` and `reelTap` are pure for tests;
// `createChestReel` touches the DOM and is checked in the dev server.

import { CONTENT, type CardContent, type ChestWords } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import { CHEST_REEL_SPIN, CHEST_REVEAL_STEP, CHEST_SIZES, LEVEL_UP_TAP_DELAY } from '../game/tuning.ts'
import type { ChestReward, Ms } from '../game/types.ts'
import { cardIconSvg, pickAllowed, type CardIcon } from './level-up.ts'

/** The chest the reel shows: the `chest` event (or anything with its size, rewards and jackpot). */
export interface ReelChest {
  readonly size: number
  readonly rewards: readonly ChestReward[]
  readonly jackpot: boolean
}

/** One reward as the reel shows it: its card's icon, a big line and a small one. */
export interface ReelRewardView {
  readonly tone: 'evolve' | 'weapon' | 'passive' | 'health' | 'coins'
  readonly icon: CardIcon
  /** The big line: the evolved (or merged) form's name, "+1 <item>", "+30" or "+15". */
  readonly name: string
  /** The small line: "אבולוציה!", "איחוד!", "רמה 3", "חיים" or "מטבעות". */
  readonly line: string
}

/** Everything the reel shows for one chest. */
export interface ChestReelView {
  /** The title while it spins ("קופה!"). */
  readonly title: string
  /** The title once it lands: the jackpot's ("ג׳קפוט!") or the same. */
  readonly landedTitle: string
  /** The sizes it spins over, as shown ("x1", "x3", "x5"). */
  readonly sizes: readonly string[]
  /** Where it lands: the chest's size, as shown ("x3"). */
  readonly size: string
  readonly jackpot: boolean
  readonly rewards: readonly ReelRewardView[]
  /** Under the rewards once they are all shown: a tap closes it. */
  readonly tap: string
}

/** Keeps a run of left-to-right text (such as "+1") in that order inside a right-to-left line. */
const LTR = (text: string): string => `⁦${text}⁩`

/** A size as the reel shows it ("x{n}" → "x3"), kept left to right. */
function sizeText(size: number, words: ChestWords): string {
  return LTR(words.size.replace('{n}', String(size)))
}

/** One reward's icon and words. A name content.ts lacks shows its id. */
export function reelRewardView(reward: ChestReward, cards: CardContent, words: ChestWords): ReelRewardView {
  const named = (text: { readonly name: string } | undefined, id: string): string => text?.name.trim() || id
  switch (reward.kind) {
    case 'evolve':
      return { tone: 'evolve', icon: reward.evolved, name: named(cards.evolved[reward.evolved], reward.evolved), line: words.evolve }
    case 'merge':
      return { tone: 'evolve', icon: reward.merged, name: named(cards.merged[reward.merged], reward.merged), line: words.merge }
    case 'weapon':
      return { tone: 'weapon', icon: reward.id, name: `${LTR('+1')} ${named(cards.weapons[reward.id], reward.id)}`, line: `${words.level} ${reward.level}` }
    case 'passive':
      return { tone: 'passive', icon: reward.id, name: `${LTR('+1')} ${named(cards.passives[reward.id], reward.id)}`, line: `${words.level} ${reward.level}` }
    case 'health':
      return { tone: 'health', icon: 'health', name: LTR(`+${reward.amount}`), line: words.health }
    case 'coins':
      return { tone: 'coins', icon: 'coins', name: LTR(`+${reward.amount}`), line: words.coins }
  }
}

/**
 * What the reel shows for `chest`: its title, the sizes it spins over (`sizes`, the run's
 * CHEST_SIZES), the size it lands on and each reward, in the order they were given.
 */
export function chestReelView(
  chest: ReelChest,
  content: Pick<typeof CONTENT, 'cards' | 'chest'> = CONTENT,
  sizes: readonly number[] = CHEST_SIZES,
): ChestReelView {
  const words = content.chest
  return {
    title: words.reel,
    landedTitle: chest.jackpot ? words.jackpot : words.reel,
    sizes: sizes.map((s) => sizeText(s, words)),
    size: sizeText(chest.size, words),
    jackpot: chest.jackpot,
    rewards: chest.rewards.map((r) => reelRewardView(r, content.cards, words)),
    tap: words.tap,
  }
}

/** When each part of the reel shows, in ms after it appeared. */
export interface ReelTimes {
  /** It lands on the size. */
  readonly land: Ms
  /** Each reward shows, in order. */
  readonly reveal: readonly Ms[]
  /** The result: every reward shown (the size landed). */
  readonly done: Ms
}

/**
 * The reel's times for `count` rewards: it lands after `spin`, then shows one reward every `step`
 * (the first a step after it lands). Under reduced motion everything is there at once.
 */
export function reelTimes(
  count: number,
  reducedMotion: boolean,
  spin: Ms = CHEST_REEL_SPIN,
  step: Ms = CHEST_REVEAL_STEP,
): ReelTimes {
  if (reducedMotion) return { land: 0, reveal: Array.from({ length: count }, () => 0), done: 0 }
  const reveal = Array.from({ length: count }, (_, k) => spin + (k + 1) * step)
  return { land: spin, reveal, done: count > 0 ? reveal[count - 1] : spin }
}

/** Where the reel is `elapsed` ms after it appeared: landed yet, how many rewards shown, at its result. */
export interface ReelStage {
  readonly landed: boolean
  readonly shown: number
  readonly done: boolean
}

export function reelStage(times: ReelTimes, elapsed: Ms): ReelStage {
  let shown = 0
  while (shown < times.reveal.length && times.reveal[shown] <= elapsed) shown++
  return { landed: elapsed >= times.land, shown, done: elapsed >= times.done }
}

/**
 * What a press that began at `pressedAt` does, the reel having appeared at `shownAt` and its result
 * at `doneAt` (`null`: not yet): nothing for a press that began within `delay` of the reel
 * appearing; before the result, `skip` to it; on the result, `close`, but only for a press that
 * began at least `delay` after the result appeared (the tap that skipped never closes it).
 */
export type ReelTap = 'skip' | 'close' | 'none'

export function reelTap(shownAt: Ms, doneAt: Ms | null, pressedAt: Ms, delay: Ms = LEVEL_UP_TAP_DELAY): ReelTap {
  if (!pickAllowed(shownAt, pressedAt, delay)) return 'none'
  if (doneAt === null) return 'skip'
  return pickAllowed(doneAt, pressedAt, delay) ? 'close' : 'none'
}

// ---------- Drawing ----------

/** How many times the reel goes round its sizes before the last round, where it stops. */
const REEL_ROUNDS = 4

export interface ChestReelHandlers {
  /** The result was tapped (late enough): the reel closes and the run goes on. */
  onClose(): void
  /** The reel landed (or was skipped to its result), once per chest: main plays and freezes a jackpot. */
  onLand(view: ChestReelView): void
}

export interface ChestReel {
  /** Add it above the touch pad and under the HUD. */
  readonly el: HTMLDivElement
  /** A new chest: shows the layer and starts its reel from the spin. */
  open(view: ChestReelView): void
  /**
   * Hides the layer (a pause, the run over) or shows the open chest again: shown again, it is at
   * its result (landing now if it hadn't), its tap delay afresh. Nothing without an open chest.
   */
  setShown(shown: boolean): void
}

export interface ChestReelOptions {
  /** The clock presses and the reel's times are measured on. */
  now?: () => Ms
  /** Touch devices get no focus ring on the button. Read each time a chest opens. */
  touch?: () => boolean
  /** Reduced motion: the reel lands at once. Read each time a chest opens. */
  reducedMotion?: () => boolean
}

export function createChestReel(handlers: ChestReelHandlers, options: ChestReelOptions = {}): ChestReel {
  const now = options.now ?? (() => performance.now())
  const touch = options.touch ?? (() => isTouchDevice())
  const reducedMotion = options.reducedMotion ?? (() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  const el = document.createElement('div')
  el.className = 'chest-reel'
  el.hidden = true
  el.style.setProperty('--tap-delay', `${LEVEL_UP_TAP_DELAY}ms`)
  el.style.setProperty('--spin', `${CHEST_REEL_SPIN}ms`)
  el.innerHTML = `
    <section class="cr-panel" role="dialog" aria-labelledby="cr-title">
      <h2 id="cr-title" class="cr-title"></h2>
      <div class="cr-window" aria-hidden="true"><div class="cr-strip"></div></div>
      <p class="cr-size" aria-live="polite"></p>
      <ol class="cr-rewards"></ol>
      <button type="button" class="cr-tap"></button>
    </section>`
  const title = el.querySelector<HTMLHeadingElement>('.cr-title')!
  const strip = el.querySelector<HTMLDivElement>('.cr-strip')!
  const sizeLine = el.querySelector<HTMLParagraphElement>('.cr-size')!
  const list = el.querySelector<HTMLOListElement>('.cr-rewards')!
  const tapButton = el.querySelector<HTMLButtonElement>('.cr-tap')!

  /** The open chest's view (null: none open). */
  let view: ChestReelView | null = null
  let times: ReelTimes = reelTimes(0, true)
  /** When the layer appeared (-Infinity while hidden). */
  let shownAt = -Infinity
  /** When the result appeared (null: not yet). */
  let doneAt: Ms | null = null
  let landed = false
  let shownCount = 0
  /** When the press on the layer began (null: none since it appeared). */
  let pressedAt: Ms | null = null
  const timers: ReturnType<typeof setTimeout>[] = []

  function clearTimers(): void {
    for (const t of timers) clearTimeout(t)
    timers.length = 0
  }

  function land(): void {
    if (view === null || landed) return
    landed = true
    strip.classList.remove('spinning')
    sizeLine.textContent = view.size
    title.textContent = view.landedTitle
    el.classList.toggle('jackpot', view.jackpot)
    handlers.onLand(view)
  }

  function reveal(count: number): void {
    const items = list.children
    for (let k = shownCount; k < count && k < items.length; k++) (items[k] as HTMLElement).hidden = false
    shownCount = Math.max(shownCount, count)
  }

  function finish(at: Ms): void {
    if (view === null) return
    clearTimers()
    land()
    reveal(view.rewards.length)
    if (doneAt === null) doneAt = at
    el.classList.add('done')
  }

  /** Schedules the land, each reveal and the result from `times`, measured from `shownAt`. */
  function schedule(): void {
    const at = (ms: Ms, run: () => void) => {
      const wait = Math.max(0, shownAt + ms - now())
      timers.push(setTimeout(run, wait))
    }
    at(times.land, land)
    times.reveal.forEach((ms, k) => at(ms, () => reveal(k + 1)))
    at(times.done, () => finish(shownAt + times.done))
  }

  // The layer takes every tap over it (style.css), so none reaches the stick under it.
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pressedAt = now()
  })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  el.addEventListener('click', (e) => {
    // Enter or Space on the focused button (detail 0) begins its press now.
    const began = e.detail === 0 ? now() : pressedAt
    pressedAt = null
    if (el.hidden || view === null || began === null) return
    const tap = reelTap(shownAt, doneAt, began)
    if (tap === 'skip') finish(now())
    else if (tap === 'close') handlers.onClose()
  })

  function render(next: ChestReelView): void {
    title.textContent = next.title
    sizeLine.textContent = ''
    // The strip: REEL_ROUNDS rounds of the sizes, then the last round up to the size it stops on.
    const cells = [...Array.from({ length: REEL_ROUNDS }, () => next.sizes).flat(), ...next.sizes]
    let stop = REEL_ROUNDS * next.sizes.length + next.sizes.indexOf(next.size)
    if (stop < REEL_ROUNDS * next.sizes.length) {
      cells.push(next.size)
      stop = cells.length - 1
    }
    strip.innerHTML = cells.map((c) => `<span class="cr-cell">${escapeHtml(c)}</span>`).join('')
    strip.style.setProperty('--stop', String(stop))
    list.innerHTML = next.rewards
      .map(
        (r, k) => `
        <li class="cr-reward" data-tone="${r.tone}" style="--i: ${k}" hidden>
          <span class="cr-icon" aria-hidden="true"><svg viewBox="0 0 48 48">${cardIconSvg(r.icon)}</svg></span>
          <span class="cr-body"><span class="cr-name">${escapeHtml(r.name)}</span><span class="cr-line">${escapeHtml(r.line)}</span></span>
        </li>`,
      )
      .join('')
    tapButton.textContent = next.tap
  }

  function appear(): void {
    shownAt = now()
    pressedAt = null
    const isTouch = touch()
    el.classList.toggle('touch', isTouch)
    el.hidden = false
    // Enter or Space skips and closes; keys only: a focus ring on a phone looks like a bug.
    if (!isTouch) tapButton.focus({ preventScroll: true })
  }

  return {
    el,
    open(next) {
      clearTimers()
      view = next
      times = reelTimes(next.rewards.length, reducedMotion())
      doneAt = null
      landed = false
      shownCount = 0
      el.classList.remove('jackpot', 'done')
      render(next)
      // Restart the spin from the top.
      strip.classList.remove('spinning')
      void strip.offsetWidth
      if (times.land > 0) strip.classList.add('spinning')
      appear()
      if (times.done <= 0) finish(shownAt)
      else schedule()
    },
    setShown(shown) {
      if (!shown) {
        if (el.hidden) return
        clearTimers()
        el.hidden = true
        shownAt = -Infinity
        pressedAt = null
        return
      }
      if (view === null || !el.hidden) return
      appear()
      // Back from a pause: at the result, whose tap delay starts now.
      doneAt = null
      finish(shownAt)
    },
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}
