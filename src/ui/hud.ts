// The HUD over the street: the pause and mute buttons, the run clock and Hagy's health bar in one
// row, under it his level and the XP bar, and under that the rage meter (a flame badge and an
// orange bar that fills from kills, glows when nearly full, and in Hagy Mode reads "חאגאי!" and
// drains as it runs out). While a boss is on, a fourth row: a red badge with its name and its
// health bar. Under the HUD, between it and Hagy (never over him), a short banner: the crowd's next
// wave ("גל 3" and who's coming), a boss's warning (its name, in red, until it arrives), or what a
// mini-boss's chest gave (gold: "+1 <item>" under its new level, or, longer and larger,
// "אבולוציה!" over the evolved form's name; nothing for health, which the heal sign shows). A heal
// (food, the level-up's health filler, a chest) flashes the health bar green and floats a small
// green sign up under it, "+25 <food's name>" (or just "+30"); a second heal restarts both. Regen
// sends no heal, so its bar just creeps up. Banners run on the run's clock, so a pause or the
// level-up cards hold them, and they show only while the run is going (`setBannerShown`). It sits
// above the touch pad (style.css), so a tap on a button never reaches the stick; the rest of it
// lets taps through. While the VAR shrine's doubled crowd runs, a pulsing red border frames the
// play column (`setShrine`).
//
// The HUD and the screens are laid out in the play column, clear of the notch and the home
// indicator: main writes the camera's column and safe rect as CSS variables (`columnVars`), so on
// a laptop they sit in the centred 9:16 column, not across the whole window.
//
// `formatClock`, `healthRatio`, `healthLevel`, `xpRatio`, `rageLevel`, `columnVars`, `bossName`,
// `bossBarShare`, `waveBanner`, `bossBanner`, `chestBanner`, `bannerPhase`, `replacesBanner` and
// `healSign` are pure for tests, and `restartClass` runs on anything with a class list;
// `createHud` touches the DOM and is checked in the dev server.

import type { BossContent, CardContent, ChestWords } from '../content.ts'
import { BANNER_FADE, BOSS_BAR_STEP, HEALTH_LOW, HEALTH_MID, RAGE_HOT } from '../game/tuning.ts'
import type { ChestReward, Ms, ShouterKindId } from '../game/types.ts'
import type { Camera } from '../render/camera.ts'
import { createMuteButton } from './mute-button.ts'

/** Run time as `m:ss`, whole seconds rounded down (`0:00`, `1:05`, `12:30`). */
export function formatClock(elapsed: Ms): string {
  const seconds = Math.max(0, Math.floor(elapsed / 1000))
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Health as a share of max health, 0..1 (0 for a max of 0 or less). */
export function healthRatio(health: number, maxHealth: number): number {
  if (!(maxHealth > 0)) return 0
  return Math.min(1, Math.max(0, health / maxHealth))
}

/** The XP bar's fill: XP gathered over the XP the next level needs, 0..1 (0 for a need of 0 or less). */
export function xpRatio(xp: number, need: number): number {
  return healthRatio(xp, need)
}

/** The bar's colour: green above HEALTH_MID, yellow down to HEALTH_LOW, red (and a beating heart) below. */
export type HealthLevel = 'ok' | 'mid' | 'low'

export function healthLevel(ratio: number): HealthLevel {
  return ratio <= HEALTH_LOW ? 'low' : ratio <= HEALTH_MID ? 'mid' : 'ok'
}

/**
 * The rage meter's look: filling, `hot` from RAGE_HOT up (Hagy Mode is close: it glows and its
 * flame flickers), `rage` while Hagy Mode is on (whatever the share).
 */
export type RageLevel = 'fill' | 'hot' | 'rage'

export function rageLevel(share: number, raging: boolean, hot: number = RAGE_HOT): RageLevel {
  if (raging) return 'rage'
  return share >= hot ? 'hot' : 'fill'
}

/** A boss's shown name from content.ts, by its kind; its id if content.ts lacks it. */
export function bossName(bosses: readonly BossContent[], id: string): string {
  for (const b of bosses) if (b.id === id) return b.name.trim() || id
  return id
}

/** What the boss bar shows: the share rounded to steps of `step` (so a frame rewrites it only when that changes), 0..1. */
export function bossBarShare(share: number, step: number = BOSS_BAR_STEP): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0))
  if (!(step > 0)) return clamped
  // A boss with any health left never shows an empty bar.
  const rounded = Math.round(clamped / step) * step
  return clamped > 0 && rounded === 0 ? step : Math.min(1, rounded)
}

/**
 * A banner's words and look: a small line over a big one; `boss` is the red warning, `chest` the
 * gold one for what a chest gave. A `grand` one (a chest's evolution) is drawn larger.
 */
export interface BannerView {
  readonly tone: 'wave' | 'boss' | 'chest'
  readonly small: string
  readonly big: string
  readonly grand?: boolean
}

/**
 * The banner for the crowd's row `wave` (from 1; shown as "גל <wave + 1>", the run having started
 * in the first): who's coming, if a kind shows up for the first time, otherwise that the place is
 * heating up (`heats`, the place's own line; the street's when it has none).
 */
export function waveBanner(
  wave: number,
  arrives: ShouterKindId | null,
  names: Readonly<Record<ShouterKindId, string>>,
  heats?: string,
): BannerView {
  const name = arrives === null ? '' : names[arrives]?.trim() ?? ''
  const warm = heats?.trim() || WAVE_HEATS
  return { tone: 'wave', small: `גל ${wave + 1}`, big: name !== '' ? `${name} בדרך!` : warm }
}

/** The wave banner's line when nobody new arrives and the place has none of its own. */
export const WAVE_HEATS = 'הרחוב מתחמם!'

/**
 * The warning banner for a boss named `name` (from `bossName`); a place's final boss (`final`:
 * The Choir, the bride's mother, the chief of staff, the beach king) is announced as such.
 */
export function bossBanner(name: string, final: boolean = false): BannerView {
  return { tone: 'boss', small: final ? 'הבוס האחרון!' : 'זהירות, בוס!', big: name }
}

/** Keeps a run of left-to-right text (such as "+1") in that order inside a right-to-left line. */
const LTR = (text: string): string => `\u2066${text}\u2069`

/**
 * The banner for what an opened chest gave (`reward`), with the items' names from `cards` and the
 * banner's own `words` (content.ts): a level is "+1 <item's name>" (big) under "<level> <n>", its
 * new level; an evolution is `words.evolve` ("אבולוציה!") over the evolved form's name, `grand`,
 * and a merge `words.merge` ("איחוד!") over the merged weapon's name, `grand` too.
 * Coins are "+15" (big) under `words.coins`. Health gives `null`: no banner, the heal sign shows
 * it. A name content.ts lacks shows its id.
 */
export function chestBanner(reward: ChestReward, cards: CardContent, words: ChestWords): BannerView | null {
  const named = (text: { readonly name: string } | undefined, id: string): string => text?.name.trim() || id
  switch (reward.kind) {
    case 'evolve':
      return { tone: 'chest', small: words.evolve, big: named(cards.evolved[reward.evolved], reward.evolved), grand: true }
    case 'merge':
      return { tone: 'chest', small: words.merge, big: named(cards.merged[reward.merged], reward.merged), grand: true }
    case 'weapon':
    case 'passive': {
      const text = reward.kind === 'weapon' ? cards.weapons[reward.id] : cards.passives[reward.id]
      return { tone: 'chest', small: `${words.level} ${reward.level}`, big: `${LTR('+1')} ${named(text, reward.id)}` }
    }
    case 'coins':
      return { tone: 'chest', small: words.coins, big: LTR(`+${reward.amount}`) }
    case 'health':
      return null
  }
}

/**
 * Where a banner put up at run time `start` and up until `until` is at run time `elapsed`:
 * `shown`, `leaving` over its last `fade` ms (it fades out), or `gone` (over, or before it
 * started: a new run).
 */
export type BannerPhase = 'shown' | 'leaving' | 'gone'

export function bannerPhase(elapsed: Ms, start: Ms, until: Ms, fade: Ms = BANNER_FADE): BannerPhase {
  if (elapsed < start || elapsed >= until) return 'gone'
  return until - elapsed <= fade ? 'leaving' : 'shown'
}

/**
 * Whether a new banner of tone `next` replaces the one up (of tone `up`, at `phase`): always,
 * except that nothing but a boss's warning replaces a boss's warning still up (a wave's or a
 * chest's banner never cuts it short).
 */
export function replacesBanner(up: BannerView['tone'], phase: BannerPhase, next: BannerView['tone']): boolean {
  return !(phase !== 'gone' && up === 'boss' && next !== 'boss')
}

/** The heal sign's two parts: the amount ("+25", shown left to right) and the food's name, or ''. */
export interface HealSignView {
  readonly amount: string
  readonly name: string
}

/**
 * The sign for a heal of `amount` health from `label` (a food's name from content.ts, or '' for the
 * level-up's health filler): "+25" and the name. The amount is shown whole, and never as "+0".
 */
export function healSign(amount: number, label: string): HealSignView {
  const whole = Number.isFinite(amount) ? Math.max(1, Math.round(amount)) : 1
  return { amount: `+${whole}`, name: label.trim() }
}

/** What `restartClass` needs of an element: its class list and a layout read. */
export interface Restartable {
  readonly classList: { add(name: string): void; remove(name: string): void }
  readonly offsetWidth: number
}

/**
 * Restarts the CSS animation behind class `name` on `el`: off, a layout read (so the browser sees
 * it gone), on again. A second call while the first one's animation still runs starts it over.
 */
export function restartClass(el: Restartable, name: string): void {
  el.classList.remove(name)
  void el.offsetWidth
  el.classList.add(name)
}

/**
 * The CSS variables style.css lays the HUD and the screens out with, in CSS px: the play column's
 * left edge and width (`--col-x`, `--col-w`), and how far the safe area sits in from each of the
 * column's edges (`--inset-*`).
 */
export function columnVars(camera: Pick<Camera, 'column' | 'safe'>): Record<string, string> {
  const { column: c, safe: s } = camera
  const px = (n: number) => `${Math.max(0, Math.round(n * 100) / 100)}px`
  return {
    '--col-x': px(c.x),
    '--col-w': px(c.width),
    '--inset-top': px(s.y - c.y),
    '--inset-right': px(c.x + c.width - (s.x + s.width)),
    '--inset-bottom': px(c.y + c.height - (s.y + s.height)),
    '--inset-left': px(s.x - c.x),
  }
}

export interface HudHandlers {
  onPause(): void
  /** Main wires this to the audio's mute. */
  onMute(): void
}

export interface Hud {
  readonly el: HTMLDivElement
  /**
   * Shows the run's clock, Hagy's health, his level and his XP toward the next one (`xpShare`,
   * 0..1, from `xpRatio`), and the rage meter (`rageShare`, 0..1, from rage.ts `rageMeter`;
   * `raging` while Hagy Mode is on). Cheap to call every frame: only what changed is written. A
   * drop in health shakes the bar (a rise, like a new run, doesn't); a level up pops the level
   * badge; the start of Hagy Mode pops the rage badge. `boss` is the shown boss's name (`bossName`)
   * with its health share (0..1), or `null` to hide the boss row. The banner, if any, moves on
   * by `elapsed` (it fades and goes once its time is up).
   */
  render(
    elapsed: Ms,
    health: number,
    maxHealth: number,
    level: number,
    xpShare: number,
    rageShare: number,
    raging: boolean,
    boss: string | null,
    bossShare: number,
  ): void
  /**
   * Puts up `view` at run time `elapsed` for `duration` ms of run time, replacing the banner up
   * (but not a boss's warning with anything but another: `replacesBanner`).
   */
  banner(view: BannerView, elapsed: Ms, duration: Ms): void
  /**
   * Hagy got `amount` health back from `label` (a food's name, or '' for the health filler or a chest): the
   * health bar flashes green and the sign (`healSign`) rises under it, both started over by a
   * second heal.
   */
  heal(amount: number, label: string): void
  /** Banners show only while the run is going: not under a pause, the countdown or the cards. */
  setBannerShown(shown: boolean): void
  /** The HUD shows only while a run is on screen. */
  setVisible(visible: boolean): void
  /** The pause button shows only while there is something to pause. */
  setPausable(pausable: boolean): void
  /** Show the mute button as on or off. */
  setMuted(muted: boolean): void
  /**
   * While the VAR shrine's doubled crowd runs (game/events.ts), a pulsing red border round the
   * play column. Cheap to call every frame: only a change is written.
   */
  setShrine(on: boolean): void
}

const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.4" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.4" /></svg>`
const HEART_ICON = `<svg class="hud-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.8 3.6 4.5 7.1-1.8 4.8-9.3 9.4-9.3 9.4z" /></svg>`
const STAR_ICON = `<svg class="hud-level-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" /></svg>`
const FLAME_ICON = `<svg class="hud-rage-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 2.5c.6 3.2-1.2 5-2.8 6.8-1.5 1.7-2.9 3.3-2.9 6 0 3.4 2.6 6.2 5.6 6.2s5.9-2.4 5.9-6.1c0-2.3-1-4-2-5.3-.3 1.3-1 2.3-2 2.8.6-3.6-.4-7.6-1.8-10.4z" /></svg>`
const SKULL_ICON = `<svg class="hud-boss-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-5 0-8.5 3.4-8.5 8 0 2.7 1.2 4.6 3 5.8V19a1.5 1.5 0 0 0 1.5 1.5h1V18h1.6v2.5h2.8V18H15v2.5h1a1.5 1.5 0 0 0 1.5-1.5v-2.7c1.8-1.2 3-3.1 3-5.8 0-4.6-3.5-8-8.5-8zM8.6 14.2a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2zm6.8 0a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2z" /></svg>`
const WARNING_ICON = `<svg class="hud-banner-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 1.9 20.5h20.2z" /><path class="hud-banner-mark" d="M12 9.5v5.2M12 17.4v.1" /></svg>`
const CLOCK_ICON = `<svg class="hud-clock-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4.5l2.5 2M10 3h4" /></svg>`

export function createHud(handlers: HudHandlers): Hud {
  const el = document.createElement('div')
  el.className = 'hud'
  el.hidden = true
  el.innerHTML = `
    <div class="hud-shrine" aria-hidden="true" hidden></div>
    <div class="hud-row">
      <button type="button" class="hud-pause" aria-label="השהיה" hidden>${PAUSE_ICON}</button>
      <div class="hud-clock" role="timer" aria-label="זמן">${CLOCK_ICON}<span class="hud-clock-value" dir="ltr">0:00</span></div>
      <div class="hud-health" role="meter" aria-label="בריאות" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" data-level="ok">
        ${HEART_ICON}
        <div class="hud-health-track"><div class="hud-health-trail"></div><div class="hud-health-fill"></div></div>
        <div class="hud-heal" aria-hidden="true" hidden><span class="hud-heal-amount" dir="ltr"></span><span class="hud-heal-name"></span></div>
      </div>
    </div>
    <div class="hud-xp">
      <div class="hud-level" role="status" aria-label="רמה 1">${STAR_ICON}<span class="hud-level-label" aria-hidden="true">רמה</span><span class="hud-level-value" dir="ltr" aria-hidden="true">1</span></div>
      <div class="hud-xp-track" role="meter" aria-label="שקט עד הרמה הבאה" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="hud-xp-fill"></div></div>
    </div>
    <div class="hud-rage" data-level="fill">
      <div class="hud-rage-badge" role="status" aria-label="מד העצבים">${FLAME_ICON}<span class="hud-rage-labels" aria-hidden="true"><span class="hud-rage-label">עצבים</span><span class="hud-rage-label hud-rage-label-on">חאגאי!</span></span></div>
      <div class="hud-rage-track" role="meter" aria-label="עצבים עד מצב חאגאי" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="hud-rage-fill"></div></div>
    </div>
    <div class="hud-boss" hidden>
      <div class="hud-boss-badge">${SKULL_ICON}<span class="hud-boss-name"></span></div>
      <div class="hud-boss-track" role="meter" aria-label="הבוס" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="hud-boss-trail"></div><div class="hud-boss-fill"></div></div>
    </div>
    <div class="hud-banner" role="status" aria-live="polite" data-tone="wave" hidden>
      <span class="hud-banner-small">${WARNING_ICON}<span class="hud-banner-small-text"></span></span>
      <span class="hud-banner-big"></span>
    </div>`
  const clock = el.querySelector<HTMLSpanElement>('.hud-clock-value')!
  const pause = el.querySelector<HTMLButtonElement>('.hud-pause')!
  const healthBar = el.querySelector<HTMLDivElement>('.hud-health')!
  const xpRow = el.querySelector<HTMLDivElement>('.hud-xp')!
  const xpTrack = el.querySelector<HTMLDivElement>('.hud-xp-track')!
  const levelBadge = el.querySelector<HTMLDivElement>('.hud-level')!
  const levelValue = el.querySelector<HTMLSpanElement>('.hud-level-value')!
  const rageRow = el.querySelector<HTMLDivElement>('.hud-rage')!
  const rageBadge = el.querySelector<HTMLDivElement>('.hud-rage-badge')!
  const rageTrack = el.querySelector<HTMLDivElement>('.hud-rage-track')!
  const bossRow = el.querySelector<HTMLDivElement>('.hud-boss')!
  const bossNameEl = el.querySelector<HTMLSpanElement>('.hud-boss-name')!
  const bossTrack = el.querySelector<HTMLDivElement>('.hud-boss-track')!
  const bannerEl = el.querySelector<HTMLDivElement>('.hud-banner')!
  const bannerSmall = el.querySelector<HTMLSpanElement>('.hud-banner-small-text')!
  const bannerBig = el.querySelector<HTMLSpanElement>('.hud-banner-big')!
  const healEl = el.querySelector<HTMLDivElement>('.hud-heal')!
  const healAmount = el.querySelector<HTMLSpanElement>('.hud-heal-amount')!
  const healName = el.querySelector<HTMLSpanElement>('.hud-heal-name')!
  const shrineEl = el.querySelector<HTMLDivElement>('.hud-shrine')!
  let shrineOn = false
  pause.addEventListener('click', () => handlers.onPause())
  // Beside the pause button, in its own spot, so it never moves when the pause button hides.
  const mute = createMuteButton(() => handlers.onMute(), 'hud-mute')
  pause.after(mute.el)

  let shownHealth = -1
  let shownMax = -1

  function renderHealth(health: number, maxHealth: number): void {
    if (health === shownHealth && maxHealth === shownMax) return
    const hurt = shownMax === maxHealth && health < shownHealth
    shownHealth = health
    shownMax = maxHealth
    const ratio = healthRatio(health, maxHealth)
    healthBar.style.setProperty('--hp', String(ratio))
    healthBar.dataset.level = healthLevel(ratio)
    healthBar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
    if (hurt) {
      // Restart the shake for each hit.
      healthBar.classList.remove('hit')
      void healthBar.offsetWidth
      healthBar.classList.add('hit')
    }
  }

  let shownLevel = -1
  let shownXp = -1

  function renderXp(level: number, share: number): void {
    const ratio = Math.min(1, Math.max(0, share))
    if (level !== shownLevel) {
      const up = shownLevel > 0 && level > shownLevel
      shownLevel = level
      levelValue.textContent = String(level)
      levelBadge.setAttribute('aria-label', `רמה ${level}`)
      if (up) {
        // Restart the pop for each level up.
        levelBadge.classList.remove('up')
        void levelBadge.offsetWidth
        levelBadge.classList.add('up')
      }
    }
    if (ratio === shownXp) return
    // The fill grows smoothly but empties at once (a level up, a new run), never sliding backwards.
    xpRow.classList.toggle('instant', ratio < shownXp)
    shownXp = ratio
    xpRow.style.setProperty('--xp', String(ratio))
    xpTrack.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
  }

  let shownRage = -1
  let shownRageLevel: RageLevel | null = null

  function renderRage(share: number, raging: boolean): void {
    // Steps of 0.5%, so the draining bar in Hagy Mode isn't rewritten every frame for nothing.
    const ratio = Math.round(Math.min(1, Math.max(0, share)) * 200) / 200
    const look = rageLevel(ratio, raging)
    if (look !== shownRageLevel) {
      const started = look === 'rage' && shownRageLevel !== null
      shownRageLevel = look
      rageRow.dataset.level = look
      rageBadge.setAttribute('aria-label', look === 'rage' ? 'מצב חאגאי' : 'מד העצבים')
      if (started) {
        // Restart the pop for each Hagy Mode.
        rageBadge.classList.remove('up')
        void rageBadge.offsetWidth
        rageBadge.classList.add('up')
      }
    }
    if (ratio === shownRage) return
    shownRage = ratio
    rageRow.style.setProperty('--rage', String(ratio))
    rageTrack.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
  }

  let shownBoss: string | null = null
  let shownBossShare = -1

  function renderBoss(name: string | null, share: number): void {
    if (name !== shownBoss) {
      // A new boss (or none): its bar starts full at once, with no trail sliding in.
      shownBoss = name
      bossRow.hidden = name === null
      bossNameEl.textContent = name ?? ''
      bossTrack.setAttribute('aria-label', name ?? 'הבוס')
      bossRow.classList.add('instant')
      shownBossShare = -1
    }
    if (name === null) return
    const ratio = bossBarShare(share)
    if (ratio === shownBossShare) return
    if (shownBossShare >= 0) bossRow.classList.remove('instant')
    shownBossShare = ratio
    bossRow.style.setProperty('--boss', String(ratio))
    bossTrack.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
  }

  let bannerTone: BannerView['tone'] = 'wave'
  let bannerStart = 0
  let bannerUntil = 0
  let bannerShown: BannerPhase = 'gone'

  function renderBanner(elapsed: Ms): void {
    const phase = bannerPhase(elapsed, bannerStart, bannerUntil)
    if (phase === bannerShown) return
    bannerShown = phase
    bannerEl.hidden = phase === 'gone'
    bannerEl.classList.toggle('leaving', phase === 'leaving')
  }

  return {
    el,
    render(elapsed, health, maxHealth, level, xpShare, rageShare, raging, boss, bossShare) {
      const text = formatClock(elapsed)
      if (clock.textContent !== text) clock.textContent = text
      renderHealth(health, maxHealth)
      renderXp(level, xpShare)
      renderRage(rageShare, raging)
      renderBoss(boss, bossShare)
      renderBanner(elapsed)
    },
    banner(view, elapsed, duration) {
      if (!replacesBanner(bannerTone, bannerPhase(elapsed, bannerStart, bannerUntil), view.tone)) return
      bannerTone = view.tone
      bannerEl.dataset.tone = view.tone
      bannerEl.classList.toggle('grand', view.grand === true)
      bannerSmall.textContent = view.small
      bannerBig.textContent = view.big
      bannerStart = elapsed
      bannerUntil = elapsed + Math.max(0, duration)
      // Restart the entrance for each banner, even one replacing another.
      bannerEl.hidden = true
      bannerEl.classList.remove('leaving')
      void bannerEl.offsetWidth
      bannerShown = 'gone'
      renderBanner(elapsed)
    },
    heal(amount, label) {
      const sign = healSign(amount, label)
      healAmount.textContent = sign.amount
      healName.textContent = sign.name
      healName.hidden = sign.name === ''
      healEl.hidden = false
      restartClass(healthBar, 'healed')
      restartClass(healEl, 'rise')
    },
    setBannerShown(shown) {
      el.classList.toggle('quiet', !shown)
    },
    setVisible(visible) {
      el.hidden = !visible
    },
    setPausable(pausable) {
      pause.hidden = !pausable
    },
    setMuted: mute.setMuted,
    setShrine(on) {
      if (on === shrineOn) return
      shrineOn = on
      shrineEl.hidden = !on
    },
  }
}
