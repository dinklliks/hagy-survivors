// Everything the camera sees, in one fixed order, bottom to top: the floor (the run's place's,
// floor.ts), the "שקט" tokens, the
// "חגי" bubbles' ground glow, the loot's ground glow and shadow (food, magnets and chests), the steam aura
// (on the ground, so it never covers a shouter), the shouters, the place's objects (the street's
// bin, kiosk and chairs, the hall's tables, speakers and balloons, the base's and the beach's own: stamped from their sheets in
// sprites.ts, each shadow then each body, culled by its own kind's box), the VAR shrine (a screen on a stand), the wandering seller (a pushcart under a striped umbrella), the megaphone people's shout cones (over the crowd, so none hides in
// it), the crowd flying into the final boss as it forms, the bosses and The Choir
// (over the crowd, under everything Hagy does, so he is never hidden behind one), the loot's
// bodies and the "חגי" bubbles (over the crowd, so none is ever hidden in it), the weapons'
// effects (the whistle's rings, the VAR beam, the flying cards and slippers), Hagy Mode's glow and shockwave,
// the "חגי" calm's ripple, The Choir's letters (under Hagy, so a ring passing over him never hides
// him), Hagy, the calm's and Hagy Mode's tints. The particles (particles.ts) go over all of it;
// main draws them right after the scene.
// Later tasks fill their layer in `draw`.
//
// A boss is a huge bobblehead (bobblehead.ts at BOSS_FIGURE_SCALE times Hagy's size: about 4 m,
// some 130 CSS px tall on a 390 px phone, its head about 90 px across; a final, FINAL_FIGURE_SCALE:
// about 5 m) dressed as its character
// (boss-props.ts `BOSS_LOOKS`: its own dark shirt, with a hat, glasses, a scarf, a held prop and
// so on from the shared kit of props), its face from content.ts (the photo in a circle, or
// the drawn silhouette), with a thick dark outline and a red glowing halo that swells on each heavy
// step, over a red danger ring on the ground the size of its body. A hit turns the halo white for a
// moment. Calm (reduced motion): no stomp and a steady halo. The Choir, the final boss, is no
// bobblehead but one giant chanting head with its rings of letters (render/choir-head.ts). As a
// final forms, every shouter left on the street flies into it (into The Choir's head, or a
// bobblehead final's face: `gatherLift`), from where it stood, speeding up and shrinking (calm:
// they fade where they stood).
// The cheats (`run.config.cheats`, looks only): `bobble` draws every bobblehead's head (and its hat)
// BIG_HEAD_SCALE times bigger, `giant` draws whoever is played GIANT_HAGY_SCALE times his size from
// the same feet (his body in the sim, and so his hits, unchanged).
// The bosses' twists (boss-moves.ts): ראש הצועקים's wide shout shows as a megaphone person's cone at
// his reach; a stunned boss has gold stars circling over its head (still, calm); in its weak moment
// (double damage) its halo turns gold and glows wider; the fans on יו"ר האוהדים's guard ring wear
// his colours (sprites.ts `guardFan`). הדוד הרוקד's spin leaves a gold trail on the ground along the
// circle he is dancing round (pale over a dark edge, under him; calm: shorter and fainter). הדי-ג׳יי's speaker stacks are
// stamped with the crowd (sprites.ts), each with a faint magenta circle on the ground at its waves'
// reach that brightens toward the next beat (calm: steady), and the beat waves are magenta rings
// on the ground, true to their reach (no squash), fading as they near it (drawn over the crowd,
// like the cones). הרס״ר's marching recruits all step together (one walk frame for the whole
// line) and face the way they march. המג״ד's strike circles are red rings on the ground with a
// red disc filling in from the middle as the blast comes (full as it goes off) and a cross at the
// centre, then a white-hot flash fading out (drawn over the crowd, like the cones). המציל's tower
// is stamped with the crowd (sprites.ts); his thrown ring flies over the ground on its rope from
// his hand (his hand is empty meanwhile), its shadow under it; the matkot ball flies with its
// shadow under it and a short trail behind it (calm: shorter). Both are drawn over the bosses.
// The stadium's: הקאפו's chant washes the ground within its reach rose, with a bold rim and rings
// running out from him on the chant's beat (a faint rim at its reach brightens as one comes), and
// Hagy, slowed by it, has two rose notes circling his head; הסדרן's flare ring is a ring of flare
// sticks round where Hagy stood, open toward the steward: sparking first (white sparks, a faint red
// band where the fire will be, growing stronger), then burning (a flickering flame on every stick
// over a red-orange band as wide as the fire reaches), fading at its end.
//
// The shouters are stamped from their kinds' sprite sheets (sprites.ts) in slot order: nothing is
// sorted per frame, and one off the view is skipped. Each stamp lands on whole device pixels, at
// the sheet's own pixel size, so the sprites stay crisp at any pixel ratio. Hagy is drawn above
// the whole crowd as a bobblehead (bobblehead.ts, his face from hagy-face.ts by his mood), with a
// dark outline and a light halo, so he reads in a packed street. A run played as another character
// (game/characters.ts) draws that referee instead: his own drawn face (or photo) under the same
// mood layers, dressed in his kit (boss-props.ts `CHARACTER_LOOKS`). Whoever is played wears the
// hat picked (`SceneOptions.hat`, boss-props.ts `characterLook`): looks only, the run never sees it.
//
// The "שקט" tokens are stamped from their sheets (sprites.ts) by size, every shadow first and then
// every sign, so no shadow lies over a sign; a resting one bobs gently over its still shadow.
//
// A flying yellow card is drawn at chest height over a small shadow on its ground point, spinning,
// with a dark outline, a white glint and a pale streak behind it, so it reads against the asphalt
// and the shirts alike at phone size.
//
// The whistle's ring is a crisp pale-cyan line on the ground with a dark edge, fading as it grows,
// with a fainter echo just inside it (none with reduced motion). The steam aura is a warm, see-through
// disc around Hagy with a rim of white puffs that turns slowly and swells for a moment on each tick
// (still, and no swell, with reduced motion). The stopwatch is a thin ice-blue ring on the ground
// round Hagy whose 12 tick marks light one by one toward the next freeze, flashing a frost disc on
// each pulse; a shouter it froze stands tinted ice blue (sprites.ts's frost frame). The rulebook's
// books circle Hagy at chest height over their shadows, small navy books whose loose page flaps,
// each with a pale trail along the orbit ("ספר החוקים המלא": red books with a gold rim). Mom's slipper is an orange sole with a white strap,
// at chest height over a shadow, spinning like the card (reduced motion: toe first, no spin).
// The VAR beam is a violet line on the ground from Hagy, as wide as it hits, with a white-hot core,
// a dark edge and a bright tip, over a see-through violet fan of the arc it has swept so far; it
// fades over the end of its sweep (calm: fainter, no fan).
// They read apart at phone size: a thin growing ring, a filled warm patch, a solid object, a
// turning line.
//
// The evolved forms look upgraded at a glance. The red card is bigger than the yellow one, red with
// a white rim outside its dark outline, a gold star on its face and a longer, hotter streak, so its
// turns from shouter to shouter read as a red flash zig-zagging through the crowd. "שריקת סיום" is
// a hot orange ring instead of the pale cyan: a wide see-through band behind a thick white-hot
// front, short outward strokes ahead of it (the push), and two echoes inside (calm: no strokes or
// echoes, a gentler fade). The sauna is a wider, hotter, denser red patch than the steam, with a
// thick red rim and two rims of puffs turning opposite ways (calm: still). A storm slipper is a
// bigger hot-pink slipper with a longer streak, so the whirling ring reads apart from Mom's orange
// pair. "VAR מכל הזוויות" is two beams at once, opposite each other, each with its own fan, gold
// tips, and a faint circle at their reach.
//
// Hagy Mode reads at a glance on a phone: his rage face (hagy-face.ts) with a doubled orange halo, a
// hot orange glow on the ground around him that beats, an orange-white shockwave that runs from him
// past the screen's corners as the street is cleared, and a red-orange tint creeping in from the
// screen's edges for as long as it lasts. Calm (reduced motion): no shockwave and no beat, a
// steady, softer glow and tint that fade in and out.
//
// A "חגי" bubble is the calmest thing on the street, so it stands out from the angry crowd: a white
// speech bubble with a dark outline and a soft sky-blue halo, the name in calm blue (about 55 x 31
// CSS px with 19 px letters on a 390 px phone, 45 x 25 with 16 px on a 320 px one; bigger than the
// biggest token), drawn over the crowd and floating gently over a soft blue glow on the ground that
// breathes. In its last seconds it blinks (calm: fades). Picked
// up, the street calms down for a moment: the crowd freezes mid-step (no walk frames), a soft pale
// ripple runs from Hagy past the screen's corners, and a soft sky-blue tint creeps in from the
// edges for as long as it lasts. Calm (reduced motion): no ripple and no float or breathing, a
// softer tint that fades in and out.
//
// Food and magnets lying on the street are stamped from their sheets (sprites.ts): the warm glow
// and the shadow under the crowd, marking the spot without covering anyone, and the body over the
// crowd, bobbing gently like a resting token (still under reduced motion). A mini-boss's chest is
// stamped the same way, bigger and golden, but it sits still on the ground and a slow shine sweeps
// across it now and then (none under reduced motion).
//
// `shouterVisible` (also the tokens', the objects', the loot's and the bosses' culling), `spriteReach`, `hagyFaint`,
// `cardAngle`, `heldWeapon`, `waveAlpha`, `beamAlpha`, `steamSwell`, `pushMarks`, `rageGlow`, `rageBurst`,
// A megaphone person winding up a shout shows its cone on the ground (its true reach, no squash):
// a faint warning-red cone with a stronger rim, filling in from its point as the shout comes, then
// a white-hot flash over it as it goes off.
//
// `hagiTint`, `hagiRipple`, `bubbleAlpha`, `bubbleBob`, `bossStomp`, `shoutWindup`, `shoutBlast`,
// `flareCount`, `flareAngle` and `flareGlow` are pure and tested; drawing touches the canvas and is
// checked in the dev server.

import {
  PROJECTILE_CARD,
  PROJECTILE_RED_CARD,
  PROJECTILE_SLIPPER,
  PROJECTILE_STORM_SLIPPER,
  type ProjectilePool,
} from '../game/projectiles.ts'
import { choirAge } from '../game/choir.ts'
import type { CharacterId } from '../game/characters.ts'
import type { Run } from '../game/run.ts'
import {
  BOSS_MARK_BLAST,
  BOSS_STEP_PERIOD,
  CARD_SPIN_PERIOD,
  CHANT_LINGER,
  FACING_DEAD_BAND,
  HAGI_BLINK,
  HAGI_BLINK_PERIOD,
  HAGI_BOB_PERIOD,
  HAGI_FADE_IN,
  HAGI_FADE_OUT,
  HAGI_RIPPLE,
  HURT_BLINK_PERIOD,
  RAGE_BURST,
  RAGE_FADE_IN,
  RAGE_FADE_OUT,
  RAGE_PULSE_PERIOD,
  SHOUT_BLAST,
  SLIPPER_SPIN_PERIOD,
  STEAM_PULSE,
  STEAM_SPIN_PERIOD,
  WALK_FRAME_MS,
} from '../game/tuning.ts'
import type { BossKindId, EnemyKindTuning, FixedKindId, HatId, Ms, RunCheats, ShouterKindId, WeaponId } from '../game/types.ts'
import { RESCUE_HOLD, WAVE_BALL, WAVE_FLARES, WAVE_MARK, WAVE_RESCUE, WAVE_RING, spinTurn } from '../game/boss-moves.ts'
import { FOOD_LOOKS, LOOT_CHEST, LOOT_FOOD, LOOT_SMALL_CHEST } from '../game/loot.ts'
import { isHagiCalm } from '../game/pickups.ts'
import { placeById } from '../game/places.ts'
import { isRaging } from '../game/rage.ts'
import { levelOf, type OwnedWeapon } from '../game/weapons.ts'
import { saunaRadius } from '../game/weapons/steam.ts'
import { bookAngle, bookOffsetX, bookOffsetY } from '../game/weapons/rulebook.ts'
import { injuryRadius } from '../game/weapons/stopwatch.ts'
import {
  bobbleLayout,
  circleHeadPath,
  friendHead,
  type BobbleLayout,
  type DrawHead,
  type HeadPath,
} from './bobblehead.ts'
import { BOSS_LOOKS, FIGURE_BOX, characterLook, createLookDrawer, type BossLook } from './boss-props.ts'
import { viewRect, worldToScreen, type Camera, type WorldRect } from './camera.ts'
import { CHOIR_HEAD_LIFT, createChoirDrawer, createLetterDrawer, gatherFlight } from './choir-head.ts'
import { createFloor } from './floor.ts'
import { MOOD_EFFECTS, hagyHead, hagyHeadPath, moodFor, type FaceEffect } from './hagy-face.ts'
import {
  CHEST_BOX,
  ELITE_RIM,
  FLASH_FRAME,
  FROST_FRAME,
  LOOT_BODY_FRAME,
  LOOT_BOX,
  LOOT_SHADOW_FRAME,
  LOOT_SHINE_FRAME,
  OBJECT_BODY_FRAME,
  OBJECT_BOXES,
  OBJECT_SHADOW_FRAME,
  SMALL_CHEST_BOX,
  SPEAKER_STACK_GLOW,
  SPRITE_BOXES,
  TOKEN_BOB,
  TOKEN_BODY_FRAME,
  TOKEN_BOXES,
  TOKEN_SHADOW_FRAME,
  chestShine,
  createLootSprites,
  createObjectSprites,
  createSprites,
  createTokenSprites,
  faceRight,
  frameColumn,
  spritePpm,
  tokenBob,
  tokenTier,
  walkStep,
  type SpriteBox,
  type SpriteSheet,
} from './sprites.ts'

// ---------- Pure helpers ----------

/** The largest extent of any of `boxes` on each side: a box that holds every one of them. */
export function spriteReach(boxes: readonly SpriteBox[]): SpriteBox {
  let halfWidth = 0
  let top = 0
  let bottom = 0
  for (const b of boxes) {
    halfWidth = Math.max(halfWidth, b.halfWidth)
    top = Math.max(top, b.top)
    bottom = Math.max(bottom, b.bottom)
  }
  return { halfWidth, top, bottom }
}

/**
 * Whether a shouter at (`x`, `y`) whose sprite reaches `reach` around its ground point can show
 * any pixel in `view` (metres). Touching an edge doesn't count.
 */
export function shouterVisible(x: number, y: number, view: WorldRect, reach: SpriteBox): boolean {
  return (
    x + reach.halfWidth > view.minX &&
    x - reach.halfWidth < view.maxX &&
    y + reach.bottom > view.minY &&
    y - reach.top < view.maxY
  )
}

/**
 * Whether Hagy is in the faint half of his blink: while protected after a hit (`protection` ms
 * left), faint every other half `period`. Never once the run is over, so he lies still and solid.
 */
export function hagyFaint(protection: Ms, over: boolean, period: Ms = HURT_BLINK_PERIOD): boolean {
  if (over || !(protection > 0) || !(period > 0)) return false
  return Math.floor(protection / (period / 2)) % 2 === 1
}

/**
 * The angle a flying card is drawn at, in radians: a full turn every `period` ms of its `age`;
 * calm (reduced motion), no spin, its long side along its flight (`vx`, `vy`).
 */
export function cardAngle(age: Ms, vx: number, vy: number, calm: boolean, period: Ms = CARD_SPIN_PERIOD): number {
  if (calm || !(period > 0)) return Math.atan2(vy, vx) + Math.PI / 2
  return ((age % period) / period) * Math.PI * 2
}

/** The weapon `id` Hagy holds, or `null`. A plain loop over his few weapons: no allocation. */
export function heldWeapon(weapons: readonly OwnedWeapon[], id: WeaponId): OwnedWeapon | null {
  for (const w of weapons) if (w.id === id) return w
  return null
}

/**
 * How opaque the VAR beam is drawn, 0..1, `age` ms into a sweep of `sweep` ms: full for most of it,
 * fading over its last fifth. Calm (reduced motion): softer throughout. 0 for a sweep with no time.
 */
export function beamAlpha(age: Ms, sweep: Ms, calm: boolean): number {
  if (!(sweep > 0)) return 0
  const t = Math.min(1, Math.max(0, age / sweep))
  const fade = t < 0.8 ? 1 : 0.35 + (0.65 * (1 - t)) / 0.2
  return (calm ? 0.7 : 0.95) * fade
}

/**
 * How much of an offside line is drawn, 0..1 of its length, `life` ms before its end of `full`: it
 * draws itself out from its middle over `drawIn` ms. Calm (reduced motion): all of it at once.
 */
export function flagGrow(life: Ms, full: Ms, calm: boolean, drawIn: Ms = FLAG_DRAW_IN): number {
  if (calm || !(drawIn > 0)) return 1
  return Math.min(1, Math.max(0, (full - life) / drawIn))
}

/** How opaque an offside line is drawn, 0..1, `life` ms before it's gone: fading over its last `fade` ms. */
export function flagAlpha(life: Ms, fade: Ms = FLAG_FADE): number {
  if (!(life > 0)) return 0
  return fade > 0 ? Math.min(1, life / fade) : 1
}

/**
 * How opaque a whistle ring is drawn, 0..1: strong as it leaves Hagy, fading as it nears its
 * stop. Calm (reduced motion): a gentler start, so the ring doesn't flash.
 */
export function waveAlpha(radius: number, maxRadius: number, calm: boolean): number {
  const t = maxRadius > 0 ? Math.min(1, Math.max(0, radius / maxRadius)) : 1
  return calm ? 0.75 - 0.4 * t : 0.95 - 0.6 * t
}

/**
 * How many short push strokes "שריקת סיום"'s ring shows ahead of its front at `radius` metres: about
 * one every `spacing` metres of its rim, at least 8, at most `most` (so a huge ring stays cheap).
 * None calm (reduced motion) or before it has grown.
 */
export function pushMarks(radius: number, calm: boolean, spacing: number = 1.2, most: number = 40): number {
  if (calm || !(radius > 0) || !(spacing > 0)) return 0
  return Math.max(8, Math.min(most, Math.round((2 * Math.PI * radius) / spacing)))
}

/**
 * How much the steam aura's rim swells right after a tick, 0..1: 1 at the tick, down to 0 over
 * `pulse` ms. `cooldown` is the weapon's ms left, `every` its level's time between ticks, so the
 * time since the tick is `every - cooldown`. A waiting aura (nobody in it) and calm (reduced
 * motion) don't swell.
 */
export function steamSwell(cooldown: Ms, every: Ms, calm: boolean, pulse: Ms = STEAM_PULSE): number {
  if (calm || !(pulse > 0)) return 0
  const since = every - cooldown
  if (!(since >= 0) || since >= pulse) return 0
  return 1 - since / pulse
}

/**
 * How many of the stopwatch ring's `marks` tick marks are lit: one more each `every / marks` ms
 * of the cooldown run down (`cooldown` ms left of `every`), all of them once it is ready (0 or
 * less left), so the ring ticks round like a clock toward the next freeze.
 */
export function stopwatchTicks(cooldown: Ms, every: Ms, marks: number = STOPWATCH_MARKS): number {
  if (!(every > 0) || !(cooldown > 0)) return marks
  const done = 1 - Math.min(1, cooldown / every)
  return Math.max(0, Math.min(marks, Math.floor(done * marks)))
}

/** How strong the stopwatch's pulse flash is, 0..1: 1 at the pulse, down to 0 over `flash` ms (`since` the pulse). */
export function stopwatchFlash(since: Ms, flash: Ms = STOPWATCH_FLASH): number {
  if (!(flash > 0) || !(since >= 0) || since >= flash) return 0
  return 1 - since / flash
}

/**
 * How big a rulebook book is drawn, 0..1, `age` ms into an orbit of `life` ms: it pops in over the
 * first `pop` ms and shrinks away over the last `pop` ms. 0 outside the orbit or with no time.
 */
export function bookScale(age: Ms, life: Ms, pop: Ms = BOOK_POP): number {
  if (!(life > 0) || !(age >= 0) || age >= life) return 0
  if (!(pop > 0)) return 1
  return Math.min(1, age / pop, (life - age) / pop)
}

/**
 * How far book `k`'s loose page is lifted, 0..1, at `clock` ms: each book flutters on its own beat
 * (a full flap every `period` ms). Calm (reduced motion): half open, still.
 */
export function bookFlutter(clock: Ms, k: number, calm: boolean, period: Ms = BOOK_FLUTTER_PERIOD): number {
  if (calm || !(period > 0)) return 0.5
  return 0.5 + 0.5 * Math.sin(((clock / period + k * 0.37) % 1) * Math.PI * 2)
}

/**
 * How strong Hagy Mode's glow and edge tint are, 0..1, with `rageLeft` ms of its `duration` left
 * at run time `elapsed`: 0 while it's off; fading in over `fadeIn` at the start and out over
 * `fadeOut` at the end; in between it beats between 0.55 and 1 once a `period`. Calm (reduced
 * motion): a steady 0.6, no beat.
 */
export function rageGlow(
  rageLeft: Ms,
  duration: Ms,
  elapsed: Ms,
  calm: boolean,
  period: Ms = RAGE_PULSE_PERIOD,
  fadeIn: Ms = RAGE_FADE_IN,
  fadeOut: Ms = RAGE_FADE_OUT,
): number {
  if (!(rageLeft > 0)) return 0
  const since = Math.max(0, duration - rageLeft)
  const enter = fadeIn > 0 ? Math.min(1, since / fadeIn) : 1
  const leave = fadeOut > 0 ? Math.min(1, rageLeft / fadeOut) : 1
  const envelope = Math.min(enter, leave)
  if (calm || !(period > 0)) return 0.6 * envelope
  const beat = 0.5 + 0.5 * Math.cos(((elapsed % period) / period) * Math.PI * 2)
  return (0.55 + 0.45 * beat) * envelope
}

/**
 * How far the clear's shockwave has grown, 0..1 (0 at Hagy, 1 past the screen's corners), in the
 * first `burst` ms of Hagy Mode; `null` after that, while it's off, and calm (reduced motion).
 */
export function rageBurst(rageLeft: Ms, duration: Ms, calm: boolean, burst: Ms = RAGE_BURST): number | null {
  if (calm || !(rageLeft > 0) || !(burst > 0)) return null
  const since = duration - rageLeft
  if (!(since >= 0) || since >= burst) return null
  const t = since / burst
  // Fast out, easing as it reaches the edges.
  return 1 - (1 - t) * (1 - t)
}

/**
 * How strong the "חגי" calm's tint is, 0..1, with `hagiLeft` ms of its `duration` left: 0 while it's
 * off; fading in over `fadeIn` at the start and out over `fadeOut` at the end, steady in between.
 * Calm (reduced motion): softer, at most 0.7.
 */
export function hagiTint(
  hagiLeft: Ms,
  duration: Ms,
  calm: boolean,
  fadeIn: Ms = HAGI_FADE_IN,
  fadeOut: Ms = HAGI_FADE_OUT,
): number {
  if (!(hagiLeft > 0)) return 0
  const since = Math.max(0, duration - hagiLeft)
  const enter = fadeIn > 0 ? Math.min(1, since / fadeIn) : 1
  const leave = fadeOut > 0 ? Math.min(1, hagiLeft / fadeOut) : 1
  return Math.min(enter, leave) * (calm ? 0.7 : 1)
}

/**
 * How far the calm's soft ripple has spread, 0..1 (0 at Hagy, 1 past the screen's corners), in the
 * first `ripple` ms of the calm; `null` after that, while it's off, and calm (reduced motion).
 */
export function hagiRipple(hagiLeft: Ms, duration: Ms, calm: boolean, ripple: Ms = HAGI_RIPPLE): number | null {
  if (calm || !(hagiLeft > 0) || !(ripple > 0)) return null
  const since = duration - hagiLeft
  if (!(since >= 0) || since >= ripple) return null
  const t = since / ripple
  // Slow and even, easing out: a calm spread, not a blast.
  return 1 - (1 - t) * (1 - t) * (1 - t)
}

/**
 * How opaque a "חגי" bubble with `life` ms left is drawn, 0..1: solid until its last `blink` ms,
 * then blinking between 1 and 0.3 every half `period`; calm (reduced motion): fading to 0.35
 * instead of blinking.
 */
export function bubbleAlpha(
  life: Ms,
  calm: boolean,
  blink: Ms = HAGI_BLINK,
  period: Ms = HAGI_BLINK_PERIOD,
): number {
  if (!(life > 0)) return 0
  if (!(blink > 0) || life >= blink) return 1
  if (calm || !(period > 0)) return 0.35 + 0.65 * (life / blink)
  return Math.floor(life / (period / 2)) % 2 === 1 ? 0.3 : 1
}

/** How high a "חגי" bubble floats at most above its rest height, in metres. */
export const BUBBLE_BOB = 0.1

/**
 * How far above its rest height bubble `slot` floats at run time `elapsed`, 0..`BUBBLE_BOB` metres;
 * 0 calm (reduced motion).
 */
export function bubbleBob(elapsed: Ms, slot: number, calm: boolean, period: Ms = HAGI_BOB_PERIOD): number {
  if (calm || !(period > 0)) return 0
  const phase = Math.max(0, elapsed) / period + slot * 0.37
  return (BUBBLE_BOB * (1 - Math.cos(phase * Math.PI * 2))) / 2
}

/**
 * How far into its heavy step boss `slot` is at run time `elapsed`, 0..1: 0 as a foot lands, 1 at
 * the top of the step, once every `period` ms (the figure is lifted by this share of its stomp
 * height, and its halo swells as the foot lands). 0 calm (reduced motion).
 */
export function bossStomp(elapsed: Ms, slot: number, calm: boolean, period: Ms = BOSS_STEP_PERIOD): number {
  if (calm || !(period > 0)) return 0
  const phase = Math.max(0, elapsed) / period + slot * 0.5
  return Math.abs(Math.sin(phase * Math.PI))
}

/**
 * How far a shout's wind-up has come, 0..1, with `left` ms of a `windup` ms wind-up to go: the
 * share of the cone filled in from its point (full as it goes off). 0 while it isn't winding up.
 */
export function shoutWindup(left: Ms, windup: Ms): number {
  if (!(left > 0) || !(windup > 0)) return 0
  return Math.min(1, Math.max(0, 1 - left / windup))
}

/**
 * The flash of a shout that went off `since` ms ago, 1..0 over `blast` ms; 0 after (or before:
 * a negative `since`, or none yet, `NaN`).
 */
export function shoutBlast(since: Ms, blast: Ms = SHOUT_BLAST): number {
  if (!(since >= 0) || !(blast > 0) || since >= blast) return 0
  return 1 - since / blast
}

// ---------- The scene ----------

export interface GameScene {
  /** Draws `run` through `camera`, in CSS pixels (canvas.ts sets the pixel ratio's transform). */
  draw(ctx: CanvasRenderingContext2D, camera: Camera, run: Run): void
}

/** Every kind's sprite fits in this around its ground point (for culling). */
const REACH = (() => {
  // An elite's sheet is ELITE_RIM bigger every way.
  const r = spriteReach(Object.values(SPRITE_BOXES))
  return { halfWidth: r.halfWidth + ELITE_RIM, top: r.top + ELITE_RIM, bottom: r.bottom + ELITE_RIM }
})()
/** Every token's sprite, bobbing included, fits in this around its ground point. */
const TOKEN_REACH: SpriteBox = (() => {
  const r = spriteReach(TOKEN_BOXES)
  return { ...r, top: r.top + TOKEN_BOB }
})()

/** Every loot sheet, bobbing included, fits in this around its ground point. */
const LOOT_REACH: SpriteBox = { ...LOOT_BOX, top: LOOT_BOX.top + TOKEN_BOB }

/** Where the scene reads what isn't in the run. */
export interface SceneOptions {
  /** The played character's photo (Hagy's, or a referee's) once it has loaded, or `null` for his drawn face. */
  readonly facePhoto?: (character: CharacterId) => HTMLImageElement | null
  /** Reduced motion: his steam stands still. */
  readonly calm?: () => boolean
  /** A boss's face photo once it has loaded, or `null` for the silhouette. */
  readonly bossPhoto?: (boss: BossKindId) => HTMLImageElement | null
  /** The hat the played character wears (the save's, looks only: the run never knows it), or `null`. */
  readonly hat?: () => HatId | null
}

export function createScene(options: SceneOptions = {}): GameScene {
  const floor = createFloor()
  const drawHagy = createHagyDrawer(options.facePhoto ?? (() => null), options.calm ?? (() => false), options.hat ?? (() => null))
  const bossPhoto = options.bossPhoto ?? (() => null)
  const drawBosses = createBossDrawer(bossPhoto)
  const drawChoir = createChoirDrawer(() => bossPhoto('choir'))
  const drawLetters = createLetterDrawer()
  const sprites = createSprites()
  const tokenSprites = createTokenSprites()
  const objectSprites = createObjectSprites()
  const lootSprites = createLootSprites()
  const calm = options.calm ?? (() => false)
  /** Per slot, 1 while the shouter faces right; render state only, kept so turning has a dead band. */
  let facing = new Uint8Array(0)
  let facingRun: Run | null = null
  // Per kind (its place in the run's kinds table): its sheet and its walk frame time, this frame.
  const sheetOf: SpriteSheet[] = []
  /** Per kind: its elite sheet (gold rim), or `undefined` for a static thing. */
  const eliteSheetOf: (SpriteSheet | undefined)[] = []
  const periodOf: Ms[] = []
  const bossOf: boolean[] = []
  const fixedOf: boolean[] = []
  // Per object kind (its place in the run's objects table): its sheet and its box, this frame.
  const objectSheetOf: SpriteSheet[] = []
  const objectBoxOf: SpriteBox[] = []
  // Per food look (its place in FOOD_LOOKS): its sheet, this frame.
  const foodSheetOf: SpriteSheet[] = []

  function drawShouters(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number): void {
    const pool = run.enemies
    if (facingRun !== run || facing.length !== pool.capacity) {
      facing = new Uint8Array(pool.capacity)
      facingRun = run
    }
    const ppm = spritePpm(camera.scale, dpr)
    const sheets = sprites.at(ppm)
    const kinds = run.config.crowd.kinds
    for (let k = 0; k < kinds.length; k++) {
      // A boss has no sheet: it's drawn in its own layer (createBossDrawer).
      bossOf[k] = kinds[k].boss
      if (bossOf[k]) continue
      const id = kinds[k].id as ShouterKindId | FixedKindId
      sheetOf[k] = sheets[id]
      eliteSheetOf[k] = kinds[k].fixed === true ? undefined : sheets.elite[id as ShouterKindId]
      // A static thing (the DJ's speakers) doesn't walk: frame 0, always facing right.
      fixedOf[k] = kinds[k].fixed === true
      periodOf[k] = fixedOf[k] ? 0 : WALK_FRAME_MS[id as ShouterKindId]
    }
    // The "חגי" calm: everyone but a boss stands still, mid-step.
    const frozen = isHagiCalm(run)
    // CSS px per sheet pixel: 1 / dpr unless the sheet's ppm was capped.
    const px = camera.scale / ppm
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const hx = run.hagy.x
    const { x, y, alive, kind, flash, stun, guard, marchX, marchY, elite } = pool

    for (let i = 0; i < pool.capacity; i++) {
      if (alive[i] === 0) continue
      const ex = x[i]
      const ey = y[i]
      const k = kind[i]
      if (bossOf[k] || !shouterVisible(ex, ey, view, REACH)) continue
      // A guard-ring fan wears its boss's colours.
      // An elite (events.ts) wears a gold rim.
      const sheet =
        guard[i] > 0 && kinds[k].id === 'fan'
          ? sheets.guardFan
          : elite[i] === 1
            ? (eliteSheetOf[k] ?? sheetOf[k])
            : sheetOf[k]
      const m = sheet.metrics
      // A marcher (a boss's marching line) faces its march and steps with the whole line.
      const marching = marchX[i] !== 0 || marchY[i] !== 0
      const right = marching
        ? marchX[i] > 0 || (marchX[i] === 0 && facing[i] === 1)
        : fixedOf[k] || faceRight(facing[i] === 1, hx - ex, FACING_DEAD_BAND)
      facing[i] = right ? 1 : 0
      // Frozen by the stopwatch (a shouter's `stun`): standing, tinted ice blue.
      const frame =
        flash[i] > 0
          ? FLASH_FRAME
          : stun[i] > 0
            ? FROST_FRAME
            : frozen && !bossOf[k]
              ? 0
              : walkStep(run.elapsed, marching ? 0 : i, periodOf[k])
      // The ground point snapped to a device pixel; the anchor is a whole sheet pixel.
      const sx = Math.round((ox + ex * scale) * dpr) / dpr - m.anchorX * px
      const sy = Math.round((oy + ey * scale) * dpr) / dpr - m.anchorY * px
      ctx.drawImage(
        sheet.canvas,
        frameColumn(frame, right) * m.width, 0, m.width, m.height,
        sx, sy, m.width * px, m.height * px,
      )
    }
  }

  /**
   * While a final forms: every shouter it pulled in, flying from where it stood into its head,
   * speeding up and shrinking, in a little arc (calm: fading where it stood). Reads the sheets
   * `drawShouters` picked this frame.
   */
  function drawGathering(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, still: boolean): void {
    const g = run.choir.gathered
    const age = choirAge(run)
    const gather = run.config.choir.gather
    const slot = run.choir.slot
    if (g.count === 0 || age < 0 || age >= gather || slot < 0 || run.enemies.alive[slot] === 0) return
    const ppm = spritePpm(camera.scale, dpr)
    const px = camera.scale / ppm
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const tx = run.enemies.x[slot]
    const ty = run.enemies.y[slot] - gatherLift(run.config.crowd.kinds[run.enemies.kind[slot]])
    ctx.save()
    for (let i = 0; i < g.count; i++) {
      const k = g.kind[i]
      const sheet = sheetOf[k]
      if (bossOf[k] || sheet === undefined) continue
      const t = gatherFlight(age, gather, i)
      if (t >= 1) continue
      const m = sheet.metrics
      let wx = g.x[i]
      let wy = g.y[i]
      let size = 1
      if (still) {
        ctx.globalAlpha = 1 - t
      } else {
        wx += (tx - wx) * t
        wy += (ty - wy) * t - Math.sin(Math.PI * t) * 1.5
        size = 1 - 0.6 * t
        ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1
      }
      const s = px * size
      const sx = ox + wx * scale - m.anchorX * s
      const sy = oy + wy * scale - m.anchorY * s
      ctx.drawImage(
        sheet.canvas,
        frameColumn(0, tx > g.x[i]) * m.width, 0, m.width, m.height,
        sx, sy, m.width * s, m.height * s,
      )
    }
    ctx.restore()
  }

  /**
   * The street objects, stamped from their kinds' sheets (sprites.ts): every shadow, then every
   * body, in slot order; one off the view (by its own kind's box) is skipped. They never move or
   * animate.
   */
  function drawObjects(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number): void {
    const o = run.objects
    const kinds = run.config.objects.kinds
    if (kinds.length === 0) return
    const ppm = spritePpm(camera.scale, dpr)
    const sheets = objectSprites.at(ppm, kinds)
    for (let k = 0; k < kinds.length; k++) {
      objectSheetOf[k] = sheets[kinds[k].id]!
      objectBoxOf[k] = OBJECT_BOXES[kinds[k].id]
    }
    const px = camera.scale / ppm
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const { x, y, kind, alive } = o
    for (let frame = OBJECT_SHADOW_FRAME; frame <= OBJECT_BODY_FRAME; frame++) {
      for (let i = 0; i < o.capacity; i++) {
        if (alive[i] === 0) continue
        const k = kind[i]
        if (k >= kinds.length || !shouterVisible(x[i], y[i], view, objectBoxOf[k])) continue
        const sheet = objectSheetOf[k]
        const m = sheet.metrics
        const sx = Math.round((ox + x[i] * scale) * dpr) / dpr - m.anchorX * px
        const sy = Math.round((oy + y[i] * scale) * dpr) / dpr - m.anchorY * px
        ctx.drawImage(sheet.canvas, frame * m.width, 0, m.width, m.height, sx, sy, m.width * px, m.height * px)
      }
    }
  }

  /**
   * The food and magnets on the street, stamped from their sheets (sprites.ts) in slot order: the
   * glow and shadow frame (`LOOT_SHADOW_FRAME`, under the crowd) or the body (`LOOT_BODY_FRAME`,
   * over it, bobbing like a resting token; still when calm). One off the view is skipped.
   */
  function drawLoot(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, frame: number, still: boolean): void {
    const l = run.loot
    if (l.alive.indexOf(1) < 0) return
    const ppm = spritePpm(camera.scale, dpr)
    const sheets = lootSprites.at(ppm)
    for (let f = 0; f < FOOD_LOOKS.length; f++) foodSheetOf[f] = sheets.foods[FOOD_LOOKS[f]]
    const px = camera.scale / ppm
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const { x, y, kind, look, alive } = l
    for (let i = 0; i < l.capacity; i++) {
      const big = kind[i] === LOOT_CHEST
      const small = kind[i] === LOOT_SMALL_CHEST
      const chest = big || small
      if (alive[i] === 0 || !shouterVisible(x[i], y[i], view, big ? CHEST_BOX : small ? SMALL_CHEST_BOX : LOOT_REACH)) continue
      const sheet = big
        ? sheets.chest
        : small
          ? sheets.smallChest
          : kind[i] === LOOT_FOOD
            ? foodSheetOf[look[i]] ?? foodSheetOf[0]
            : sheets.magnet
      const m = sheet.metrics
      // A chest sits on the ground; food and magnets bob.
      const lift = frame === LOOT_BODY_FRAME && !chest ? tokenBob(run.elapsed, i, false, still) * scale : 0
      const sx = Math.round((ox + x[i] * scale) * dpr) / dpr - m.anchorX * px
      const sy = Math.round((oy + y[i] * scale - lift) * dpr) / dpr - m.anchorY * px
      ctx.drawImage(sheet.canvas, frame * m.width, 0, m.width, m.height, sx, sy, m.width * px, m.height * px)
      if (chest && frame === LOOT_BODY_FRAME) {
        const shine = chestShine(run.elapsed, i, still)
        if (shine >= 0) {
          const col = LOOT_SHINE_FRAME + shine
          ctx.drawImage(sheet.canvas, col * m.width, 0, m.width, m.height, sx, sy, m.width * px, m.height * px)
        }
      }
    }
  }

  function drawTokens(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, still: boolean): void {
    const t = run.tokens
    if (t.freeCount === t.capacity) return
    const ppm = spritePpm(camera.scale, dpr)
    const sheets = tokenSprites.at(ppm)
    const px = camera.scale / ppm
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const { x, y, value, speed, alive } = t
    // Every shadow (frame 0), then every sign (frame 1); a plain loop, so a frame allocates nothing.
    for (let frame = TOKEN_SHADOW_FRAME; frame <= TOKEN_BODY_FRAME; frame++) {
      for (let i = 0; i < t.capacity; i++) {
        if (alive[i] === 0 || !shouterVisible(x[i], y[i], view, TOKEN_REACH)) continue
        const sheet = sheets[tokenTier(value[i])]
        const m = sheet.metrics
        const lift = frame === TOKEN_BODY_FRAME ? tokenBob(run.elapsed, i, speed[i] > 0, still) * scale : 0
        const sx = Math.round((ox + x[i] * scale) * dpr) / dpr - m.anchorX * px
        const sy = Math.round((oy + y[i] * scale - lift) * dpr) / dpr - m.anchorY * px
        ctx.drawImage(sheet.canvas, frame * m.width, 0, m.width, m.height, sx, sy, m.width * px, m.height * px)
      }
    }
  }

  return {
    draw(ctx, camera, run) {
      // canvas.ts draws in CSS pixels through a transform of the device pixel ratio.
      const dpr = ctx.getTransform().a || 1
      floor.draw(ctx, camera, placeById(run.config.place).floor)
      const still = calm()
      drawTokens(ctx, camera, run, dpr, still)
      drawBubbleGlows(ctx, camera, run, still)
      drawLoot(ctx, camera, run, dpr, LOOT_SHADOW_FRAME, still)
      drawSteam(ctx, camera, run, still)
      drawStopwatch(ctx, camera, run, still)
      drawFlags(ctx, camera, run, still, false)
      drawTraps(ctx, camera, run, still, false)
      drawShouters(ctx, camera, run, dpr)
      drawObjects(ctx, camera, run, dpr)
      drawShrine(ctx, camera, run, still)
      drawSeller(ctx, camera, run, still)
      drawFlags(ctx, camera, run, still, true)
      drawTraps(ctx, camera, run, still, true)
      drawShouts(ctx, camera, run)
      drawBeats(ctx, camera, run, still)
      drawStrikes(ctx, camera, run)
      drawChants(ctx, camera, run, still)
      drawFlares(ctx, camera, run, still)
      drawGathering(ctx, camera, run, dpr, still)
      drawSpinTrails(ctx, camera, run, still)
      drawBosses(ctx, camera, run, dpr, still)
      drawRescueRings(ctx, camera, run, still)
      drawBalls(ctx, camera, run, still)
      drawChoir(ctx, camera, run, still)
      drawLoot(ctx, camera, run, dpr, LOOT_BODY_FRAME, still)
      drawBubbles(ctx, camera, run, dpr, still)
      drawWaves(ctx, camera, run, still)
      drawBeam(ctx, camera, run, still)
      drawFlights(ctx, camera, run.projectiles)
      drawCards(ctx, camera, run, dpr, still)
      drawSlippers(ctx, camera, run, dpr, still)
      drawRulebook(ctx, camera, run, dpr, still)
      drawRageGlow(ctx, camera, run, still)
      drawHagiRipple(ctx, camera, run, still)
      drawLetters(ctx, camera, run, dpr)
      drawHagy(ctx, camera, run, dpr)
      drawSlowNotes(ctx, camera, run, still)
      drawHagiTint(ctx, camera, run, still)
      drawRageEdges(ctx, camera, run, still)
    },
  }
}

// ---------- Flying cards ----------

/** The football yellow card, a touch warmer than Hagy's shirt so the two don't merge. */
const CARD_FILL = '#ffcc00'
const CARD_INK = '#1b1b1f'
const CARD_GLINT = 'rgba(255, 255, 255, 0.7)'
const CARD_STREAK = 'rgba(255, 236, 140, 0.45)'
const CARD_SHADOW = 'rgba(0, 0, 0, 0.28)'
/** A card's size as drawn, in metres (about 16 x 22 CSS px on a phone): a bit bigger than its hit circle, so it reads. */
const CARD_WIDTH = 0.5
const CARD_HEIGHT = 0.7
/** Drawn this far above its ground point, in metres: chest height on a shouter, from Hagy's hand. */
const CARD_LIFT = 0.75
/** The streak behind a card, in seconds of its flight (so a faster card leaves a longer one). */
const CARD_STREAK_TIME = 0.07
/** Off-view slack for a card and its streak, in metres. */
const CARD_REACH = 1.6

/** The red card: referee red (no shouter wears it this bright), a white rim, a gold star. */
const RED_CARD_FILL = '#ff2b3a'
const RED_CARD_RIM = '#fff4e0'
const RED_CARD_STAR = '#ffd23f'
const RED_CARD_STREAK = 'rgba(255, 110, 70, 0.6)'
/** Bigger than the yellow card (about 18 x 25 CSS px on a phone), so the upgrade shows. */
const RED_CARD_WIDTH = 0.56
const RED_CARD_HEIGHT = 0.78
/** A longer streak than the yellow card's, in seconds of its flight. */
const RED_CARD_STREAK_TIME = 0.11

/**
 * Every flying card's and slipper's ground shadow and the pale streak behind it, before any of
 * them is drawn, so no card or slipper sits under another's streak.
 */
function drawFlights(ctx: CanvasRenderingContext2D, camera: Camera, p: ProjectilePool): void {
  if (p.freeCount === p.capacity) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const lift = CARD_LIFT * scale
  const { x, y, vx, vy, age, alive, kind } = p
  for (let i = 0; i < p.capacity; i++) {
    if (alive[i] === 0 || !cardInView(x[i], y[i], view)) continue
    const storm = kind[i] === PROJECTILE_STORM_SLIPPER
    const slipper = storm || kind[i] === PROJECTILE_SLIPPER
    const red = kind[i] === PROJECTILE_RED_CARD
    const big = storm ? STORM_SLIPPER_SCALE : 1
    const sx = ox + x[i] * scale
    const sy = oy + y[i] * scale
    ctx.fillStyle = CARD_SHADOW
    ctx.beginPath()
    ctx.ellipse(
      sx,
      sy,
      (slipper ? 0.26 * big : red ? 0.23 : 0.2) * scale,
      (slipper ? 0.09 * big : 0.08) * scale,
      0,
      0,
      Math.PI * 2,
    )
    ctx.fill()
    // A tapering streak from it back along its flight, no longer than it has flown.
    const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
    if (speed <= 0) continue
    const time = red || storm ? RED_CARD_STREAK_TIME : CARD_STREAK_TIME
    const back = Math.min(time * speed, (speed * age[i]) / 1000) * scale
    const ux = vx[i] / speed
    const uy = vy[i] / speed
    const half = (slipper ? 0.2 * big : red ? 0.22 : 0.17) * scale
    const cy = sy - lift
    ctx.fillStyle = storm ? STORM_SLIPPER_STREAK : slipper ? SLIPPER_STREAK : red ? RED_CARD_STREAK : CARD_STREAK
    ctx.beginPath()
    ctx.moveTo(sx - uy * half, cy + ux * half)
    ctx.lineTo(sx + uy * half, cy - ux * half)
    ctx.lineTo(sx - ux * back, cy - uy * back)
    ctx.closePath()
    ctx.fill()
  }
}

/**
 * Every yellow and red card in flight, from the run's projectile pool, in slot order (nothing is
 * sorted). One `setTransform` per card for its turn; the layer restores the pixel-ratio transform
 * after. A red card is bigger, with a white rim outside its outline and a gold star on its face.
 */
function drawCards(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, calm: boolean): void {
  const p = run.projectiles
  if (p.freeCount === p.capacity) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const w = CARD_WIDTH * scale
  const h = CARD_HEIGHT * scale
  const ink = Math.max(1.5, 0.05 * scale)
  const lift = CARD_LIFT * scale
  const { x, y, vx, vy, age, alive, kind } = p

  ctx.save()
  ctx.lineWidth = ink
  ctx.lineJoin = 'round'
  ctx.strokeStyle = CARD_INK
  const rw = RED_CARD_WIDTH * scale
  const rh = RED_CARD_HEIGHT * scale
  const star = rw * 0.26
  for (let i = 0; i < p.capacity; i++) {
    if (alive[i] === 0) continue
    const red = kind[i] === PROJECTILE_RED_CARD
    if (!red && kind[i] !== PROJECTILE_CARD) continue
    if (!cardInView(x[i], y[i], view)) continue
    const a = cardAngle(age[i], vx[i], vy[i], calm)
    const c = Math.cos(a) * dpr
    const s = Math.sin(a) * dpr
    ctx.setTransform(c, s, -s, c, (ox + x[i] * scale) * dpr, (oy + y[i] * scale - lift) * dpr)
    if (!red) {
      ctx.fillStyle = CARD_FILL
      ctx.fillRect(-w / 2, -h / 2, w, h)
      ctx.strokeRect(-w / 2, -h / 2, w, h)
      ctx.fillStyle = CARD_GLINT
      ctx.fillRect(-w / 2 + ink, -h / 2 + ink, w * 0.22, h - 2 * ink)
      continue
    }
    // The white rim first, wider than the outline, so the red reads on the dark asphalt too.
    ctx.strokeStyle = RED_CARD_RIM
    ctx.lineWidth = ink * 3
    ctx.strokeRect(-rw / 2, -rh / 2, rw, rh)
    ctx.lineWidth = ink
    ctx.strokeStyle = CARD_INK
    ctx.fillStyle = RED_CARD_FILL
    ctx.fillRect(-rw / 2, -rh / 2, rw, rh)
    ctx.strokeRect(-rw / 2, -rh / 2, rw, rh)
    ctx.fillStyle = CARD_GLINT
    ctx.fillRect(-rw / 2 + ink, -rh / 2 + ink, rw * 0.2, rh - 2 * ink)
    // A four-point gold star in the middle.
    ctx.fillStyle = RED_CARD_STAR
    ctx.beginPath()
    ctx.moveTo(0, -star)
    ctx.lineTo(star * 0.3, -star * 0.3)
    ctx.lineTo(star, 0)
    ctx.lineTo(star * 0.3, star * 0.3)
    ctx.lineTo(0, star)
    ctx.lineTo(-star * 0.3, star * 0.3)
    ctx.lineTo(-star, 0)
    ctx.lineTo(-star * 0.3, -star * 0.3)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

// ---------- Mom's slipper ----------

/** An orange plastic sole (no shouter wears orange) with a white strap and a dark outline. */
const SLIPPER_SOLE = '#ff7b29'
const SLIPPER_STRAP = '#f4f2ea'
const SLIPPER_GLINT = 'rgba(255, 255, 255, 0.5)'
const SLIPPER_STREAK = 'rgba(255, 190, 140, 0.45)'
/** Half the sole's width and length as drawn, in metres (about 14 x 27 CSS px on a phone). */
const SLIPPER_HALF_WIDTH = 0.21
const SLIPPER_HALF_LENGTH = 0.41
/** The storm slipper: hot pink (Mom's best pair), drawn this much bigger, with a hotter streak. */
const STORM_SLIPPER_SOLE = '#ff4fa3'
const STORM_SLIPPER_STREAK = 'rgba(255, 120, 200, 0.55)'
const STORM_SLIPPER_SCALE = 1.3

/**
 * Every slipper in flight, like the cards: at chest height, one `setTransform` each for its spin
 * (`cardAngle` with SLIPPER_SPIN_PERIOD; calm: toe first along its flight). The toe is local -y. A
 * storm slipper is the same drawing in pink, scaled up by STORM_SLIPPER_SCALE.
 */
function drawSlippers(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, calm: boolean): void {
  const p = run.projectiles
  if (p.freeCount === p.capacity) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const rx = SLIPPER_HALF_WIDTH * scale
  const ry = SLIPPER_HALF_LENGTH * scale
  const ink = Math.max(1.5, 0.05 * scale)
  const lift = CARD_LIFT * scale
  // The strap across the front third: its band's edges, and the sole's half-width there.
  const strapTop = -0.62 * ry
  const strapBottom = -0.25 * ry
  const strapHalf = rx * 0.97
  const { x, y, vx, vy, age, alive, kind } = p

  ctx.save()
  ctx.lineWidth = ink
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = CARD_INK
  for (let i = 0; i < p.capacity; i++) {
    if (alive[i] === 0) continue
    const storm = kind[i] === PROJECTILE_STORM_SLIPPER
    if (!storm && kind[i] !== PROJECTILE_SLIPPER) continue
    if (!cardInView(x[i], y[i], view)) continue
    const a = cardAngle(age[i], vx[i], vy[i], calm, SLIPPER_SPIN_PERIOD)
    const k = storm ? STORM_SLIPPER_SCALE : 1
    const c = Math.cos(a) * dpr * k
    const s = Math.sin(a) * dpr * k
    ctx.setTransform(c, s, -s, c, (ox + x[i] * scale) * dpr, (oy + y[i] * scale - lift) * dpr)
    ctx.lineWidth = ink / k
    ctx.fillStyle = storm ? STORM_SLIPPER_SOLE : SLIPPER_SOLE
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = SLIPPER_STRAP
    ctx.fillRect(-strapHalf, strapTop, strapHalf * 2, strapBottom - strapTop)
    ctx.strokeRect(-strapHalf, strapTop, strapHalf * 2, strapBottom - strapTop)
    // A short glint along the heel.
    ctx.strokeStyle = SLIPPER_GLINT
    ctx.beginPath()
    ctx.moveTo(-rx * 0.45, ry * 0.15)
    ctx.lineTo(-rx * 0.45, ry * 0.6)
    ctx.stroke()
    ctx.strokeStyle = CARD_INK
  }
  ctx.restore()
}

// ---------- The whistle's rings ----------

/** The ring: pale cyan (no shouter or token is this colour at full strength), on a dark edge. */
const WAVE_LINE = '#dff8ff'
const WAVE_EDGE = '#14202e'
const WAVE_ECHO = '#9fe8ff'
/** The ring's line, in metres (about 5 CSS px on a phone), and the echo's gap behind it. */
const WAVE_WIDTH = 0.15
const WAVE_ECHO_GAP = 0.4

/** "שריקת סיום": hot orange around a white-hot core, a see-through band behind it. */
const FINAL_GLOW = '#ff7a3d'
const FINAL_CORE = '#fff1c2'
const FINAL_BAND = 'rgba(255, 128, 56, 0.3)'
const FINAL_ECHO = '#ffb15c'
/** Its front line, in metres (about 8 CSS px on a phone, the core half of it). */
const FINAL_WIDTH = 0.24
/** The push strokes' length ahead of the front, in metres. */
const FINAL_MARK = 0.4

/**
 * Every growing whistle ring, on the ground around where it was blown, over the crowd's feet; a
 * pushing ring ("שריקת סיום") in its own hot look (`drawFinalRing`).
 */
function drawWaves(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const wv = run.waves
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const line = Math.max(3, WAVE_WIDTH * scale)
  let saved = false
  for (let w = 0; w < wv.capacity; w++) {
    if (wv.alive[w] === 0) continue
    const r = wv.radius[w]
    if (r <= 0) continue
    const cx = wv.x[w]
    const cy = wv.y[w]
    if (cx + r < view.minX || cx - r > view.maxX || cy + r < view.minY || cy - r > view.maxY) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const sx = ox + cx * scale
    const sy = oy + cy * scale
    const alpha = waveAlpha(r, wv.maxRadius[w], calm)
    if (wv.push[w] > 0) {
      drawFinalRing(ctx, sx, sy, r, wv.band[w], scale, alpha, calm)
      continue
    }
    // The echo, a thin fainter ring just inside, so it reads as a sound wave and not a hoop.
    const echo = r - WAVE_ECHO_GAP
    if (!calm && echo > 0) {
      ctx.globalAlpha = alpha * 0.5
      ctx.strokeStyle = WAVE_ECHO
      ctx.lineWidth = line * 0.5
      ctx.beginPath()
      ctx.arc(sx, sy, echo * scale, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = alpha * 0.55
    ctx.strokeStyle = WAVE_EDGE
    ctx.lineWidth = line + 3
    ctx.beginPath()
    ctx.arc(sx, sy, r * scale, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = WAVE_LINE
    ctx.lineWidth = line
    ctx.stroke()
  }
  if (saved) ctx.restore()
}

/**
 * One "שריקת סיום" ring at (`sx`, `sy`) CSS px, `r` metres: the band (`band` metres behind the
 * front) as a see-through orange fill, two orange echoes inside, a dark edge, an orange line with a
 * white-hot core, and short strokes pointing out ahead of it. Leaves `globalAlpha` and the stroke
 * settings changed (the caller's save/restore covers them).
 */
function drawFinalRing(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  r: number,
  band: number,
  scale: number,
  alpha: number,
  calm: boolean,
): void {
  const line = Math.max(5, FINAL_WIDTH * scale)
  const inner = Math.max(0, r - band)
  // The band: a thick see-through stroke between the front and its back edge.
  if (r - inner > 0) {
    ctx.globalAlpha = alpha
    ctx.strokeStyle = FINAL_BAND
    ctx.lineWidth = (r - inner) * scale
    ctx.beginPath()
    ctx.arc(sx, sy, ((r + inner) / 2) * scale, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (!calm) {
    ctx.strokeStyle = FINAL_ECHO
    ctx.lineWidth = line * 0.4
    for (let k = 1; k <= 2; k++) {
      const echo = r - k * WAVE_ECHO_GAP * 1.2
      if (echo <= 0) break
      ctx.globalAlpha = alpha * (0.6 - 0.2 * k)
      ctx.beginPath()
      ctx.arc(sx, sy, echo * scale, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = alpha * 0.6
  ctx.strokeStyle = WAVE_EDGE
  ctx.lineWidth = line + 3
  ctx.beginPath()
  ctx.arc(sx, sy, r * scale, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = FINAL_GLOW
  ctx.lineWidth = line
  ctx.stroke()
  ctx.strokeStyle = FINAL_CORE
  ctx.lineWidth = line * 0.45
  ctx.stroke()
  // The push: short strokes just ahead of the front, pointing out.
  const marks = pushMarks(r, calm)
  if (marks === 0) return
  const from = r * scale + line * 0.7
  const to = from + FINAL_MARK * scale
  ctx.strokeStyle = FINAL_CORE
  ctx.lineWidth = Math.max(2, line * 0.35)
  ctx.lineCap = 'round'
  ctx.globalAlpha = alpha * 0.8
  ctx.beginPath()
  for (let k = 0; k < marks; k++) {
    const a = (k / marks) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    ctx.moveTo(sx + c * from, sy + s * from)
    ctx.lineTo(sx + c * to, sy + s * to)
  }
  ctx.stroke()
}

// ---------- The VAR beam ----------

const BEAM_GLOW = '#b68cff'
const BEAM_CORE = '#f6f0ff'
const BEAM_EDGE = '#1a1030'
const BEAM_FAN = 'rgba(182, 140, 255, 0.16)'
/** "VAR מכל הזוויות": gold tips and a faint violet circle at the beams' reach. */
const BEAM_TIP_GOLD = '#ffd23f'
const BEAM_REACH = 'rgba(214, 190, 255, 0.45)'
/** "VAR אינסופי": the circle at its reach is gold, and each beam trails a fan this wide, in radians. */
const ENDLESS_REACH = 'rgba(255, 210, 63, 0.5)'
const ENDLESS_TRAIL = 0.6

/**
 * The VAR beam while a sweep is on: each of its lines (one; two opposite for "VAR מכל הזוויות")
 * from Hagy's ground point at its angle now, its length, the strip as wide as it hits; behind each
 * the fan of arc swept so far (not calm). With more than one line, a faint circle at their reach
 * and gold tips. "VAR אינסופי" (`beam.endless`) never fades between its back-to-back sweeps: it is
 * drawn at full strength, its fans a fixed trail behind each line, its circle gold.
 */
function drawBeam(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const beam = run.beam
  if (!beam.active) return
  const alpha = beam.endless ? beamAlpha(0, 1, calm) : beamAlpha(beam.age, beam.sweep, calm)
  if (alpha <= 0) return
  const scale = camera.scale
  const p = worldToScreen(camera, run.hagy)
  const length = beam.length * scale
  const width = Math.max(4, beam.half * 2 * scale)
  const lines = Math.max(1, beam.lines)
  ctx.save()
  if (lines > 1) {
    ctx.globalAlpha = alpha
    ctx.strokeStyle = beam.endless ? ENDLESS_REACH : BEAM_REACH
    ctx.lineWidth = Math.max(1.5, 0.05 * scale)
    ctx.beginPath()
    ctx.arc(p.x, p.y, length, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.lineCap = 'round'
  for (let k = 0; k < lines; k++) {
    const turn = (k * Math.PI * 2) / lines
    const angle = beam.angle + turn
    const from = beam.endless ? angle - Math.sign(beam.span) * ENDLESS_TRAIL : beam.from + turn
    const tx = p.x + Math.cos(angle) * length
    const ty = p.y + Math.sin(angle) * length
    if (!calm && angle !== from) {
      ctx.globalAlpha = alpha
      ctx.fillStyle = BEAM_FAN
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.arc(p.x, p.y, length, from, angle, angle < from)
      ctx.closePath()
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(tx, ty)
    ctx.globalAlpha = alpha * 0.55
    ctx.strokeStyle = BEAM_EDGE
    ctx.lineWidth = width + 3
    ctx.stroke()
    ctx.globalAlpha = alpha * 0.8
    ctx.strokeStyle = BEAM_GLOW
    ctx.lineWidth = width
    ctx.stroke()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = BEAM_CORE
    ctx.lineWidth = Math.max(2, width * 0.3)
    ctx.stroke()
    ctx.fillStyle = lines > 1 ? BEAM_TIP_GOLD : BEAM_CORE
    ctx.beginPath()
    ctx.arc(tx, ty, width * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// ---------- The offside flag's lines ----------

/** A chalk line: white on a dark edge, so it reads on every floor. "קו נבדל"'s glow red under it. */
const FLAG_LINE = '#ffffff'
const FLAG_LINE_EDGE = 'rgba(20, 20, 30, 0.45)'
const OFFSIDE_GLOW = 'rgba(255, 75, 75, 0.5)'
/** The linesman's flag: red and yellow squares on a grey pole, inked like the level-up card's. */
const FLAG_INK = '#1d1d27'
const FLAG_POLE = '#c9ccd6'
const FLAG_RED = '#ff4b4b'
const FLAG_YELLOW = '#ffd23f'
/** The line's width as drawn, in metres (a bit wider than the wall, so it reads). */
const FLAG_LINE_WIDTH = 0.16
/** The pole's height and the flag's size as drawn, in metres. */
const FLAG_POLE_HEIGHT = 1.3
const FLAG_WIDTH = 0.62
const FLAG_HEIGHT = 0.44
/** ms a new line takes to draw itself out (reduced motion: at once), and fades over at its end. */
const FLAG_DRAW_IN: Ms = 180
const FLAG_FADE: Ms = 300

/**
 * The offside flag's standing lines: each a white chalk line on the ground ("קו נבדל"'s in a red
 * glow), drawn under the shouters so it never hides one; or (`poles`) a pole with the linesman's
 * flag standing at one end of each, drawn over the shouters (the crowd it holds stands behind it).
 */
function drawFlags(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean, poles: boolean): void {
  const fl = run.flags
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const width = Math.max(2.5, FLAG_LINE_WIDTH * scale)
  let saved = false
  for (let k = 0; k < fl.capacity; k++) {
    if (fl.alive[k] === 0) continue
    const half = fl.half[k] * flagGrow(fl.life[k], fl.full[k], calm)
    const ux = fl.ux[k]
    const uy = fl.uy[k]
    const ax = fl.x[k] - ux * half
    const ay = fl.y[k] - uy * half
    const bx = fl.x[k] + ux * half
    const by = fl.y[k] + uy * half
    const minX = Math.min(ax, bx)
    const maxX = Math.max(ax, bx) + FLAG_WIDTH
    const minY = Math.min(ay, by) - FLAG_POLE_HEIGHT
    const maxY = Math.max(ay, by)
    if (maxX < view.minX || minX > view.maxX || maxY < view.minY || minY > view.maxY) continue
    if (!saved) {
      ctx.save()
      ctx.lineCap = 'round'
      saved = true
    }
    ctx.globalAlpha = flagAlpha(fl.life[k])
    if (poles) {
      drawLinesmanFlag(ctx, ox + bx * scale, oy + by * scale, scale)
      continue
    }
    ctx.beginPath()
    ctx.moveTo(ox + ax * scale, oy + ay * scale)
    ctx.lineTo(ox + bx * scale, oy + by * scale)
    if (fl.crossed[k] === 1) {
      ctx.strokeStyle = OFFSIDE_GLOW
      ctx.lineWidth = width * 2.8
      ctx.stroke()
    }
    ctx.strokeStyle = FLAG_LINE_EDGE
    ctx.lineWidth = width + 3
    ctx.stroke()
    ctx.strokeStyle = FLAG_LINE
    ctx.lineWidth = width
    ctx.stroke()
  }
  if (saved) ctx.restore()
}

/**
 * A pole standing at (`sx`, `sy`) CSS px with the linesman's flag at its top (2 x 2 squares, red and
 * yellow), `scale` px a metre. Leaves the fill and stroke settings changed.
 */
function drawLinesmanFlag(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const top = sy - FLAG_POLE_HEIGHT * scale
  const pole = Math.max(1.5, 0.06 * scale)
  ctx.beginPath()
  ctx.moveTo(sx, sy)
  ctx.lineTo(sx, top)
  ctx.strokeStyle = FLAG_INK
  ctx.lineWidth = pole + 2
  ctx.stroke()
  ctx.strokeStyle = FLAG_POLE
  ctx.lineWidth = pole
  ctx.stroke()
  const w = FLAG_WIDTH * scale
  const h = FLAG_HEIGHT * scale
  const fx = sx + pole / 2
  ctx.fillStyle = FLAG_YELLOW
  ctx.fillRect(fx, top, w, h)
  ctx.fillStyle = FLAG_RED
  ctx.fillRect(fx, top, w / 2, h / 2)
  ctx.fillRect(fx + w / 2, top + h / 2, w / 2, h / 2)
  ctx.strokeStyle = FLAG_INK
  ctx.lineWidth = Math.max(1, 0.035 * scale)
  ctx.strokeRect(fx, top, w, h)
}

// ---------- The penalty spot's traps ----------

/** The spot: chalk white on a dark edge, like the flag's line. "פנדל!"'s glows orange round it. */
const TRAP_SPOT = '#ffffff'
const TRAP_EDGE = 'rgba(20, 20, 30, 0.45)'
const KICK_GLOW = 'rgba(255, 122, 61, 0.45)'
/** The ball: white with black patches, inked like the level-up card's. */
const SPOT_BALL_WHITE = '#f7f7f2'
const SPOT_BALL_INK = '#1d1d27'
/** The burst's ring and its fill. */
const BURST_RING = 'rgba(255, 150, 70, 0.9)'
const BURST_FILL = 'rgba(255, 200, 90, 0.25)'
/** The spot's and the ball's radius as drawn, in metres (the ball sits a little up from the spot's middle). */
const TRAP_SPOT_RADIUS = 0.3
const SPOT_BALL_RADIUS = 0.2
const SPOT_BALL_LIFT = 0.12
/** ms a dropped trap takes to grow to its size (reduced motion: at once). */
const TRAP_DROP_IN: Ms = 150

/**
 * The penalty spot's traps: each a white spot on the ground with a ball on it ("פנדל!"'s in an
 * orange glow), drawn under the shouters, popping in as dropped and fading at the end of its life;
 * or (`bursts`) each "פנדל!" burst, a ring growing out to its blast, over the shouters (reduced
 * motion: the whole ring at once, fading).
 */
function drawTraps(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean, bursts: boolean): void {
  const tr = run.traps
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const burstFull = run.stats.weapons.penalty.kick.burst
  let saved = false
  for (let k = 0; k < tr.capacity; k++) {
    if (tr.alive[k] === 0 || (tr.burst[k] > 0) !== bursts) continue
    const reach = bursts ? tr.blast[k] : TRAP_SPOT_RADIUS
    const x = tr.x[k]
    const y = tr.y[k]
    if (x + reach < view.minX || x - reach > view.maxX || y + reach < view.minY || y - reach > view.maxY) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const sx = ox + x * scale
    const sy = oy + y * scale
    if (bursts) {
      const t = burstFull > 0 ? Math.min(1, Math.max(0, 1 - tr.burst[k] / burstFull)) : 1
      const r = tr.blast[k] * scale * (calm ? 1 : 0.35 + 0.65 * t)
      ctx.globalAlpha = 1 - t * t
      ctx.beginPath()
      ctx.arc(sx, sy, r, 0, Math.PI * 2)
      ctx.fillStyle = BURST_FILL
      ctx.fill()
      ctx.strokeStyle = BURST_RING
      ctx.lineWidth = Math.max(2, 0.14 * scale)
      ctx.stroke()
      continue
    }
    const grow = flagGrow(tr.life[k], tr.full[k], calm, TRAP_DROP_IN)
    if (grow <= 0) continue
    ctx.globalAlpha = flagAlpha(tr.life[k])
    const spot = TRAP_SPOT_RADIUS * scale * grow
    if (tr.blast[k] > 0) {
      ctx.beginPath()
      ctx.arc(sx, sy, spot * 1.7, 0, Math.PI * 2)
      ctx.fillStyle = KICK_GLOW
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(sx, sy, spot, 0, Math.PI * 2)
    ctx.fillStyle = TRAP_SPOT
    ctx.fill()
    ctx.strokeStyle = TRAP_EDGE
    ctx.lineWidth = Math.max(1.5, 0.05 * scale)
    ctx.stroke()
    drawSpotBall(ctx, sx, sy - SPOT_BALL_LIFT * scale * grow, SPOT_BALL_RADIUS * scale * grow)
  }
  if (saved) ctx.restore()
}

/** A football at (`sx`, `sy`) CSS px, `r` px round: white, inked, a black patch in the middle. */
function drawSpotBall(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number): void {
  ctx.beginPath()
  ctx.arc(sx, sy, r, 0, Math.PI * 2)
  ctx.fillStyle = SPOT_BALL_WHITE
  ctx.fill()
  ctx.strokeStyle = SPOT_BALL_INK
  ctx.lineWidth = Math.max(1, r * 0.16)
  ctx.stroke()
  ctx.beginPath()
  for (let p = 0; p < 5; p++) {
    const a = -Math.PI / 2 + (p * Math.PI * 2) / 5
    const px = sx + Math.cos(a) * r * 0.4
    const py = sy + Math.sin(a) * r * 0.4
    if (p === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = SPOT_BALL_INK
  ctx.fill()
}

// ---------- The steam aura ----------

/** A warm, see-through patch: hot, angry air, not a hit ring. */
const STEAM_FILL = 'rgba(255, 112, 72, 0.16)'
const STEAM_EDGE = 'rgba(255, 140, 100, 0.55)'
const STEAM_PUFF = 'rgba(250, 246, 240, 0.55)'
/** Puffs along the rim, and each one's radius in metres. */
const STEAM_PUFFS = 14
const STEAM_PUFF_RADIUS = 0.2
/** How much bigger the rim swells right after a tick (share of the radius). */
const STEAM_SWELL = 0.08
/** The sauna: a denser, redder patch with a thick red rim and more puffs, in two rims. */
const SAUNA_FILL = 'rgba(255, 64, 40, 0.24)'
const SAUNA_EDGE = 'rgba(255, 82, 54, 0.85)'
const SAUNA_PUFFS = 22

/**
 * The steam aura around Hagy, when he holds it: a warm disc of the level's radius, and a rim of
 * puffs that turns slowly and swells on each tick. Drawn under the shouters, so it never hides one.
 * Its radius is the one the ticks use (`run.stats`, so the lungs grow both).
 */
function drawSteam(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const weapon = heldWeapon(run.weapons, 'steam')
  if (weapon === null) return
  const def = run.stats.weapons.steam
  const level = levelOf(def, weapon.level)
  const sauna = weapon.evolved
  const scale = camera.scale
  const p = worldToScreen(camera, run.hagy)
  const swell = steamSwell(weapon.cooldown, sauna ? def.sauna.cooldown : level.cooldown, calm)
  const r = (sauna ? saunaRadius(def, level) : level.radius) * scale
  const rim = r * (1 + STEAM_SWELL * swell)
  const turn = calm ? 0 : ((run.elapsed % STEAM_SPIN_PERIOD) / STEAM_SPIN_PERIOD) * Math.PI * 2
  const puff = STEAM_PUFF_RADIUS * scale * (sauna ? 1.25 : 1)

  ctx.save()
  ctx.fillStyle = sauna ? SAUNA_FILL : STEAM_FILL
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = sauna ? SAUNA_EDGE : STEAM_EDGE
  ctx.lineWidth = Math.max(1.5, (sauna ? 0.12 : 0.05) * scale)
  ctx.stroke()
  ctx.globalAlpha = 0.75 + 0.25 * swell
  ctx.fillStyle = STEAM_PUFF
  ctx.beginPath()
  steamPuffs(ctx, p.x, p.y, rim, turn, puff, sauna ? SAUNA_PUFFS : STEAM_PUFFS)
  // The sauna's second rim, inside the first and turning the other way.
  if (sauna) steamPuffs(ctx, p.x, p.y, rim * 0.72, -turn, puff * 0.8, Math.round(SAUNA_PUFFS * 0.7))
  ctx.fill()
  ctx.restore()
}

// ---------- The rulebook ----------

/** ms a book takes to pop in (and to shrink away at the orbit's end), and one flap of its page. */
const BOOK_POP: Ms = 160
const BOOK_FLUTTER_PERIOD: Ms = 360
/** A book's size as drawn, in metres (about 17 x 21 CSS px on a phone), and its height over the ground. */
const BOOK_WIDTH = 0.52
const BOOK_HEIGHT = 0.66
const BOOK_LIFT = 0.7
/** The referee's navy book with a gold band; "ספר החוקים המלא"'s is red, with a gold rim. */
const BOOK_COVER = '#2f55d4'
const FULL_BOOK_COVER = '#d42b3d'
const BOOK_BAND = '#ffd23f'
const BOOK_PAGE = '#f4f2ea'
/** A pale rim outside the outline, so the navy reads on the dark asphalt; gold for the full rulebook. */
const BOOK_RIM = 'rgba(244, 242, 234, 0.85)'
const BOOK_GLOW = 'rgba(255, 210, 63, 0.95)'
const BOOK_TRAIL = 'rgba(236, 242, 255, 0.3)'
const FULL_BOOK_TRAIL = 'rgba(255, 170, 90, 0.4)'
/** The trail behind each book along its orbit, in radians. */
const BOOK_TRAIL_ARC = 0.55

/**
 * The rulebook's books while they circle Hagy: each over a small shadow on its ground point, at
 * chest height, a closed book (cover with a pale rim, dark spine, gold band) with its loose top page flapping open
 * and shut, behind it a pale trail along the orbit (calm: no trail, the page still and half open).
 * Each pops in as the orbit starts and shrinks away as it ends. "ספר החוקים המלא"'s books are red
 * with a gold rim, their trail warmer. Drawn over the crowd, with the cards and slippers.
 */
function drawRulebook(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, calm: boolean): void {
  const o = run.rulebook
  if (!o.active || o.count < 1) return
  const size = bookScale(o.age, o.life)
  if (size <= 0) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const hx = ox + run.hagy.x * scale
  const hy = oy + run.hagy.y * scale
  const lift = BOOK_LIFT * scale
  const w = BOOK_WIDTH * scale * size
  const h = BOOK_HEIGHT * scale * size
  const ink = Math.max(1.3, 0.045 * scale)
  const full = o.evolved

  ctx.save()
  // Shadows and trails first, so no book sits under another's trail.
  for (let k = 0; k < o.count; k++) {
    const bx = run.hagy.x + bookOffsetX(o, k)
    const by = run.hagy.y + bookOffsetY(o, k)
    if (!cardInView(bx, by, view)) continue
    ctx.fillStyle = CARD_SHADOW
    ctx.beginPath()
    ctx.ellipse(ox + bx * scale, oy + by * scale, 0.22 * scale * size, 0.08 * scale * size, 0, 0, Math.PI * 2)
    ctx.fill()
    if (calm) continue
    const a = bookAngle(o, k)
    ctx.strokeStyle = full ? FULL_BOOK_TRAIL : BOOK_TRAIL
    ctx.lineWidth = Math.max(2, 0.2 * scale * size)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(hx, hy - lift, o.radius * scale, a - BOOK_TRAIL_ARC, a)
    ctx.stroke()
  }
  ctx.lineJoin = 'round'
  for (let k = 0; k < o.count; k++) {
    const bx = run.hagy.x + bookOffsetX(o, k)
    const by = run.hagy.y + bookOffsetY(o, k)
    if (!cardInView(bx, by, view)) continue
    // A slight lean along its way round (none when calm).
    const tilt = calm ? 0 : 0.28 * Math.cos(bookAngle(o, k))
    const c = Math.cos(tilt) * dpr
    const sn = Math.sin(tilt) * dpr
    ctx.setTransform(c, sn, -sn, c, (ox + bx * scale) * dpr, (oy + by * scale - lift) * dpr)
    ctx.strokeStyle = full ? BOOK_GLOW : BOOK_RIM
    ctx.lineWidth = ink * 3
    ctx.strokeRect(-w / 2, -h / 2, w, h)
    ctx.lineWidth = ink
    ctx.strokeStyle = CARD_INK
    ctx.fillStyle = full ? FULL_BOOK_COVER : BOOK_COVER
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.strokeRect(-w / 2, -h / 2, w, h)
    // The spine on the left, the gold band across the cover.
    ctx.beginPath()
    ctx.moveTo(-w / 2 + w * 0.2, -h / 2)
    ctx.lineTo(-w / 2 + w * 0.2, h / 2)
    ctx.stroke()
    ctx.fillStyle = BOOK_BAND
    ctx.fillRect(-w / 2 + w * 0.32, -h / 2 + h * 0.26, w * 0.46, h * 0.18)
    // The loose page: hinged at the spine's top, its free corner lifting up and out.
    const lift01 = bookFlutter(run.rulebook.clock, k, calm)
    const px = -w / 2 + w * 0.2
    const py = -h / 2
    const tipX = px + w * (0.75 - 0.35 * lift01)
    const tipY = py - h * 0.55 * lift01
    ctx.fillStyle = BOOK_PAGE
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(tipX, tipY)
    ctx.lineTo(px + w * 0.15, py + h * 0.5 * (1 - lift01))
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

// ---------- The stopwatch ----------

/** Tick marks round the stopwatch's ring, and the pulse's flash time. */
const STOPWATCH_MARKS = 12
const STOPWATCH_FLASH: Ms = 450
/** An ice-blue ring with dark-ish unlit marks and bright lit ones. */
const STOPWATCH_RING = 'rgba(140, 210, 255, 0.55)'
const STOPWATCH_EDGE = 'rgba(16, 32, 52, 0.35)'
const STOPWATCH_MARK = 'rgba(200, 235, 255, 0.35)'
const STOPWATCH_LIT = '#e6f7ff'
const STOPWATCH_FROST = '140, 210, 255'
/** "זמן פציעות": a deeper blue ring, its lit marks red-hot (it hurts). */
const INJURY_RING = 'rgba(80, 170, 255, 0.85)'
const INJURY_LIT = '#ff6b5e'
/** A mark's length along the radius, as a share of the radius (at most STOPWATCH_MARK_MAX metres). */
const STOPWATCH_MARK_SHARE = 0.12
const STOPWATCH_MARK_MAX = 0.45

/**
 * The stopwatch round Hagy, when he holds it: a thin ice-blue ring at the pulse's radius with 12
 * tick marks that light one by one as the cooldown runs down (all lit while it waits, ready), and
 * on each pulse a frost disc flashing out from the ring (calm: it only fades, no growth). Drawn on
 * the ground under the shouters, like the steam aura. "זמן פציעות"'s ring is wider and deeper blue,
 * its marks red-hot.
 */
function drawStopwatch(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const weapon = heldWeapon(run.weapons, 'stopwatch')
  if (weapon === null) return
  const def = run.stats.weapons.stopwatch
  const level = levelOf(def, weapon.level)
  const injury = weapon.evolved
  const scale = camera.scale
  const p = worldToScreen(camera, run.hagy)
  const r = (injury ? injuryRadius(def, level) : level.radius) * scale
  const lit = stopwatchTicks(weapon.cooldown, level.cooldown)
  const sw = run.stopwatch

  ctx.save()
  const flash = stopwatchFlash(sw.since)
  if (flash > 0) {
    const fr = sw.lastRadius * scale * (calm ? 1 : 1 - 0.25 * flash)
    ctx.fillStyle = `rgba(${STOPWATCH_FROST}, ${0.35 * flash})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, fr, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.lineWidth = Math.max(1, 0.05 * scale) + 2
  ctx.strokeStyle = STOPWATCH_EDGE
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = Math.max(1, (injury ? 0.09 : 0.05) * scale)
  ctx.strokeStyle = injury ? INJURY_RING : STOPWATCH_RING
  ctx.stroke()
  // The marks, clockwise from the top (12 o'clock); the lit ones a little longer and brighter.
  const len = Math.min(STOPWATCH_MARK_MAX * scale, r * STOPWATCH_MARK_SHARE)
  ctx.lineCap = 'round'
  for (const on of [false, true]) {
    ctx.strokeStyle = on ? (injury ? INJURY_LIT : STOPWATCH_LIT) : STOPWATCH_MARK
    ctx.lineWidth = Math.max(1.5, (on ? 0.08 : 0.05) * scale)
    ctx.beginPath()
    for (let k = 0; k < STOPWATCH_MARKS; k++) {
      const isLit = k < lit
      if (isLit !== on) continue
      const a = -Math.PI / 2 + (k / STOPWATCH_MARKS) * Math.PI * 2
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const inner = r - len * (on ? 1.3 : 1)
      ctx.moveTo(p.x + c * inner, p.y + sn * inner)
      ctx.lineTo(p.x + c * r, p.y + sn * r)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Adds `count` puffs round a rim of radius `rim` CSS px, turned by `turn`, to the current path. */
function steamPuffs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rim: number,
  turn: number,
  puff: number,
  count: number,
): void {
  for (let k = 0; k < count; k++) {
    const a = turn + (k / count) * Math.PI * 2
    // Every other puff a little smaller, so the rim looks like steam and not beads.
    const size = puff * (k % 2 === 0 ? 1 : 0.7)
    const px = x + Math.cos(a) * rim
    const py = y + Math.sin(a) * rim
    ctx.moveTo(px + size, py)
    ctx.arc(px, py, size, 0, Math.PI * 2)
  }
}

function cardInView(x: number, y: number, view: WorldRect): boolean {
  return (
    x + CARD_REACH > view.minX &&
    x - CARD_REACH < view.maxX &&
    y + CARD_REACH > view.minY &&
    y - CARD_REACH - CARD_LIFT < view.maxY
  )
}

// ---------- Hagy ----------

/** A light ring outside his dark outline, so he stands off dark shirts and the asphalt alike. */
const HAGY_HALO = '#f4f2ea'
/** In Hagy Mode the ring glows orange and doubles, so the rage reads at a glance. */
const HAGY_RAGE_HALO = '#ff7a3d'
const HAGY_SHADOW = 'rgba(0, 0, 0, 0.3)'
/** His feet stand this far below his ground point (the centre of his body's circle), in metres. */
const HAGY_FEET_DROP = 0.15

/** The `giant` cheat (`RunConfig.cheats`): whoever is played is drawn this many times his size. */
export const GIANT_HAGY_SCALE = 2.2
/** The `bobble` cheat: every bobblehead's head (and what is worn on it) is this many times its size. */
export const BIG_HEAD_SCALE = 1.7

/** How many times his size whoever is played is drawn: looks only, his body in the sim is unchanged. */
export function playedFigureScale(cheats: RunCheats): number {
  return cheats.giantHagy ? GIANT_HAGY_SCALE : 1
}

/** How many times its size every bobblehead's head is drawn. */
export function headScaleFor(cheats: RunCheats): number {
  return cheats.bigHeads ? BIG_HEAD_SCALE : 1
}

/**
 * Hagy's bobblehead at his place (or the run's character's, in his kit: `CHARACTER_LOOKS`, and the
 * hat worn: `characterLook`), his face by his mood, over a shadow, with a dark outline and a light halo. While protected after a hit he
 * blinks (`hagyFaint`), not once the run is over. Made once per scene; `draw` fills the same look
 * and edge every frame.
 */
function createHagyDrawer(
  photo: (character: CharacterId) => HTMLImageElement | null,
  calm: () => boolean,
  hat: () => HatId | null,
) {
  const look: {
    photo: HTMLImageElement | null
    effects: readonly FaceEffect[]
    time: Ms
    calm: boolean
    face: CharacterId
  } = {
    photo: null,
    effects: MOOD_EFFECTS.calm,
    time: 0,
    calm: false,
    face: 'hagy',
  }
  const looks = createLookDrawer()
  const drawnPath: HeadPath = (ctx, head, radius) => hagyHeadPath(ctx, head, radius, false)
  const photoPath: HeadPath = (ctx, head, radius) => hagyHeadPath(ctx, head, radius, true)
  const edge: { ink: number; halo: number; haloColour: string; headPath: HeadPath } = {
    ink: 2,
    halo: 1.5,
    haloColour: HAGY_HALO,
    headPath: drawnPath,
  }
  const head = hagyHead(() => look)

  return (ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number): void => {
    const h = run.hagy
    const character = run.config.character
    // The cheats (looks only) make the whole figure bigger, or its head, from the same feet.
    const scale = camera.scale * playedFigureScale(run.config.cheats)
    const p = worldToScreen(camera, h)
    const feet = { x: p.x, y: p.y + HAGY_FEET_DROP * camera.scale }
    const mood = moodFor({ level: run.level, raging: isRaging(run) })
    look.photo = photo(character)
    look.face = character
    look.effects = MOOD_EFFECTS[mood]
    look.time = run.elapsed
    look.calm = calm()
    const raging = mood === 'rage'
    edge.ink = Math.max(2, 0.065 * scale)
    edge.halo = Math.max(1.5, 0.045 * scale) * (raging ? 2 : 1)
    edge.haloColour = raging ? HAGY_RAGE_HALO : HAGY_HALO
    edge.headPath = look.photo !== null ? photoPath : drawnPath

    ctx.save()
    if (hagyFaint(h.protection, run.result !== null)) ctx.globalAlpha = 0.3
    ctx.fillStyle = HAGY_SHADOW
    ctx.beginPath()
    ctx.ellipse(feet.x, feet.y, 0.45 * scale, 0.17 * scale, 0, 0, Math.PI * 2)
    ctx.fill()
    looks.draw(ctx, feet, scale, dpr, characterLook(character, hat()), head, edge, headScaleFor(run.config.cheats))
    ctx.restore()
  }
}

// ---------- Bosses ----------

// ---------- The megaphone people's shouts ----------

/** A shout's cone: a see-through warning red, a stronger rim, a white-hot flash as it goes off. */
const SHOUT_FILL = '255, 48, 64'
const SHOUT_RIM = 'rgba(255, 70, 80, 0.75)'
const SHOUT_BLAST_FILL = '255, 244, 236'

/**
 * Every shout in view (shouts.ts), and ראש הצועקים's wide one (boss-moves.ts `cone`, at his
 * size): while one winds up, its whole cone faintly with its rim, filling in from its point toward
 * the end as the shout comes (full as it goes off), so a player sees where and when; as it goes
 * off, a white-hot flash over the cone. Drawn over the crowd, so a cone never hides in it, and true
 * to the shout's reach (no squash).
 */
function drawShouts(ctx: CanvasRenderingContext2D, camera: Camera, run: Run): void {
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const moves = run.config.bosses.moves
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const { x, y, alive, kind, shoutIn, shoutLeft, shoutDir } = pool
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0) continue
    const dir = shoutDir[i]
    if (dir !== dir) continue // NaN: it has never aimed
    const stats = kinds[kind[i]]
    let reach: number
    let half: number
    let fill: number
    let blast: number
    const shout = stats.shout
    if (shout !== undefined) {
      reach = shout.range
      half = shout.arc / 2
      fill = shoutWindup(shoutLeft[i], shout.windup)
      blast = shoutLeft[i] > 0 ? 0 : shoutBlast(shout.every - shoutIn[i])
    } else {
      // A boss's wide shout: its wind-up in `shoutLeft`, its next one its timer away.
      const move = stats.boss ? moves?.[stats.id as BossKindId] : undefined
      if (move?.move !== 'cone') continue
      reach = move.range
      half = move.arc / 2
      fill = shoutWindup(shoutLeft[i], move.windup)
      blast = shoutLeft[i] > 0 || run.boss.move[i] !== 0 ? 0 : shoutBlast(move.every - run.boss.timer[i])
    }
    if (fill === 0 && blast === 0) continue
    if (x[i] + reach < view.minX || x[i] - reach > view.maxX) continue
    if (y[i] + reach < view.minY || y[i] - reach > view.maxY) continue
    const sx = ox + x[i] * scale
    const sy = oy + y[i] * scale
    const r = reach * scale
    ctx.save()
    if (blast > 0) {
      cone(ctx, sx, sy, r, dir, half)
      ctx.fillStyle = `rgba(${SHOUT_BLAST_FILL}, ${0.6 * blast})`
      ctx.fill()
    } else {
      cone(ctx, sx, sy, r, dir, half)
      ctx.fillStyle = `rgba(${SHOUT_FILL}, 0.14)`
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, 0.05 * scale)
      ctx.strokeStyle = SHOUT_RIM
      ctx.stroke()
      cone(ctx, sx, sy, r * fill, dir, half)
      ctx.fillStyle = `rgba(${SHOUT_FILL}, ${0.2 + 0.25 * fill})`
      ctx.fill()
    }
    ctx.restore()
  }
}

// ---------- The hall's twists ----------

/** The spin's trail: a pale cream sparkle over a dark edge, so it reads on the hall's wood floor. */
const SPIN_TRAIL = '255, 248, 220'
const SPIN_TRAIL_EDGE = '40, 20, 10'
/** How far back round the circle the trail reaches, in radians (calm: shorter). */
const SPIN_TRAIL_ARC = 2.4
const SPIN_TRAIL_ARC_CALM = 1.2
/** The trail is drawn as this many pieces, fading toward its tail. */
const SPIN_TRAIL_PIECES = 6

/**
 * Every boss in view dancing its spin (boss-moves.ts `spin`): a thick pale trail on the ground
 * along the circle it is going round, from where it is now back SPIN_TRAIL_ARC, fading toward its
 * tail. The circle's centre and his place on it come from his slot and `spinTurn` (pure), so
 * nothing is kept between frames. Calm (reduced motion): a shorter, steady, fainter trail.
 */
function drawSpinTrails(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const moves = run.config.bosses.moves
  if (moves === undefined || run.boss.tracked === 0) return
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const state = run.boss
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  for (let i = 0; i < state.arrival.length; i++) {
    if (state.arrival[i] === 0 || pool.alive[i] === 0 || state.move[i] === 0) continue
    const stats = kinds[pool.kind[i]]
    const move = stats.boss ? moves[stats.id as BossKindId] : undefined
    if (move?.move !== 'spin') continue
    const r = move.width / 2
    const a = spinTurn(move, stats.speed, move.duration - state.timer[i])
    const cx = pool.x[i] - Math.cos(a) * r
    const cy = pool.y[i] - Math.sin(a) * r
    if (cx + r < view.minX || cx - r > view.maxX || cy + r < view.minY || cy - r > view.maxY) continue
    const sx = ox + cx * scale
    const sy = oy + cy * scale
    const arc = Math.min(a, calm ? SPIN_TRAIL_ARC_CALM : SPIN_TRAIL_ARC)
    if (!(arc > 0)) continue
    ctx.save()
    ctx.lineCap = 'butt'
    const width = Math.max(3, stats.radius * 0.5 * scale)
    for (let p = 0; p < SPIN_TRAIL_PIECES; p++) {
      const near = 1 - p / SPIN_TRAIL_PIECES
      const end = a - (arc * p) / SPIN_TRAIL_PIECES
      const start = a - (arc * (p + 1)) / SPIN_TRAIL_PIECES
      ctx.beginPath()
      ctx.arc(sx, sy, r * scale, start, end)
      ctx.lineWidth = width + 3
      ctx.strokeStyle = `rgba(${SPIN_TRAIL_EDGE}, ${(calm ? 0.2 : 0.35) * near})`
      ctx.stroke()
      ctx.lineWidth = width
      ctx.strokeStyle = `rgba(${SPIN_TRAIL}, ${(calm ? 0.4 : 0.7) * near})`
      ctx.stroke()
    }
    ctx.restore()
  }
}

/**
 * The DJ's speakers' beats (boss-moves.ts `beat`): around each standing speaker stack whose boss
 * beats, a faint magenta circle at its waves' reach, brightening as the next beat comes (calm:
 * steady), so a player sees how far to stand; then every beat wave in flight, a magenta ring on the
 * ground as thick as its band (at least 3 px), with a white-hot edge on its front, fading as it
 * nears its reach. True to their reach (no squash).
 */
function drawBeats(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const moves = run.config.bosses.moves
  const waves = run.boss.waves
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  ctx.save()
  if (moves !== undefined && run.boss.tracked > 0) {
    const { alive, guard, fixed, x, y } = pool
    ctx.lineWidth = Math.max(1.5, 0.05 * scale)
    for (let j = 0; j < pool.capacity; j++) {
      if (alive[j] === 0 || fixed[j] === 0 || guard[j] === 0) continue
      const g = guard[j] - 1
      const boss = kinds[pool.kind[g]]
      const move = boss.boss ? moves[boss.id as BossKindId] : undefined
      if (move?.move !== 'beat' || run.boss.phase[g] !== 1) continue
      const reach = move.reach
      if (x[j] + reach < view.minX || x[j] - reach > view.maxX || y[j] + reach < view.minY || y[j] - reach > view.maxY) continue
      const coming = calm || !(move.every > 0) ? 0 : Math.max(0, 1 - run.boss.timer[g] / move.every)
      ctx.beginPath()
      ctx.arc(ox + x[j] * scale, oy + y[j] * scale, reach * scale, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(${SPEAKER_STACK_GLOW}, ${0.22 + 0.3 * coming * coming})`
      ctx.stroke()
    }
  }
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0 || waves.type[w] !== WAVE_RING) continue
    const wx = waves.x[w]
    const wy = waves.y[w]
    const r = waves.radius[w]
    if (wx + r < view.minX || wx - r > view.maxX || wy + r < view.minY || wy - r > view.maxY) continue
    const t = waves.reach[w] > 0 ? Math.min(1, r / waves.reach[w]) : 1
    const alpha = (calm ? 0.7 : 0.9) * (1 - 0.6 * t)
    const band = Math.max(3, waves.band[w] * scale)
    const sx = ox + wx * scale
    const sy = oy + wy * scale
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(0, r * scale - band / 2), 0, Math.PI * 2)
    ctx.lineWidth = band
    ctx.strokeStyle = `rgba(${SPEAKER_STACK_GLOW}, ${alpha * 0.6})`
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(sx, sy, r * scale, 0, Math.PI * 2)
    ctx.lineWidth = Math.max(1.5, 0.05 * scale)
    ctx.strokeStyle = `rgba(255, 240, 252, ${alpha})`
    ctx.stroke()
  }
  ctx.restore()
}

// ---------- The base's twists ----------

/** The strike circles' red (as the shouts' cones: red on the ground means "step out"). */
const STRIKE_FILL = '255, 48, 64'
const STRIKE_RIM = 'rgba(255, 70, 80, 0.85)'
const STRIKE_EDGE = 'rgba(40, 6, 10, 0.45)'
const STRIKE_BLAST_FILL = '255, 244, 236'

/**
 * המג״ד's strike circles (boss-moves.ts `strike`, the `WAVE_MARK`s in `run.boss.waves`): while one's
 * fuse burns, the whole circle faintly with a bold red rim over a dark edge and a small cross at
 * its centre, and a red disc filling in from the middle (`shoutWindup`'s pace) until it is full as
 * it blows up; then a white-hot flash over the circle, fading over BOSS_MARK_BLAST. Nothing moves
 * but the fill, so it reads the same under reduced motion.
 */
function drawStrikes(ctx: CanvasRenderingContext2D, camera: Camera, run: Run): void {
  const waves = run.boss.waves
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  let saved = false
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0 || waves.type[w] !== WAVE_MARK) continue
    const wx = waves.x[w]
    const wy = waves.y[w]
    const r = waves.radius[w]
    if (wx + r < view.minX || wx - r > view.maxX || wy + r < view.minY || wy - r > view.maxY) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const sx = ox + wx * scale
    const sy = oy + wy * scale
    const rp = r * scale
    const fuse = waves.fuse[w]
    if (fuse <= 0) {
      const blast = Math.max(0, 1 + fuse / BOSS_MARK_BLAST)
      ctx.beginPath()
      ctx.arc(sx, sy, rp, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${STRIKE_BLAST_FILL}, ${0.7 * blast})`
      ctx.fill()
      continue
    }
    const fill = shoutWindup(fuse, waves.warning[w])
    ctx.beginPath()
    ctx.arc(sx, sy, rp, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${STRIKE_FILL}, 0.14)`
    ctx.fill()
    const line = Math.max(1.5, 0.06 * scale)
    ctx.lineWidth = line + 2
    ctx.strokeStyle = STRIKE_EDGE
    ctx.stroke()
    ctx.lineWidth = line
    ctx.strokeStyle = STRIKE_RIM
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(sx, sy, rp * fill, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${STRIKE_FILL}, ${0.2 + 0.25 * fill})`
    ctx.fill()
    const c = rp * 0.22
    ctx.beginPath()
    ctx.moveTo(sx - c, sy)
    ctx.lineTo(sx + c, sy)
    ctx.moveTo(sx, sy - c)
    ctx.lineTo(sx, sy + c)
    ctx.strokeStyle = STRIKE_RIM
    ctx.stroke()
  }
  if (saved) ctx.restore()
}

// ---------- The stadium's twists ----------

/** One flare every this many metres along a flare ring's burning arc (about 30 on the steward's). */
export const FLARE_SPACING = 0.55
/** A flare's stick, its flame (height and width) and its sparks, in metres. */
const FLARE_STICK_HEIGHT = 0.22
const FLARE_FLAME_HEIGHT = 0.42
const FLARE_FLAME_WIDTH = 0.16
const FLARE_SPARK = 0.05
/** The flames flicker over this period (ms); the sparks jump to new places this often. */
const FLARE_FLICKER_PERIOD: Ms = 260
const FLARE_SPARK_EVERY: Ms = 90
/** A burning ring fades out over its last this many ms. */
const FLARE_FADE: Ms = 400
/** The fire's colours: red-orange on the ground (as the cones: red means "step out"), a hot core. */
const FLARE_FIRE = '255, 92, 36'
const FLARE_CORE = '255, 226, 150'
const FLARE_EDGE = 'rgba(40, 8, 4, 0.5)'
const FLARE_STICK_COLOUR = '#c0262f'
const FLARE_SPARK_COLOUR = '#fff3c4'

/**
 * How many flares stand along a flare ring of `radius` m open on a gap of `gap` radians either
 * side: one about every `spacing` m of its burning arc, one at each end of the gap (at least 2);
 * none for a ring with no arc. Pure.
 */
export function flareCount(radius: number, gap: number, spacing: number = FLARE_SPACING): number {
  const arc = Math.max(0, 2 * Math.PI - 2 * Math.max(0, gap)) * Math.max(0, radius)
  if (!(spacing > 0) || !(arc > 0)) return 0
  return Math.max(2, Math.round(arc / spacing) + 1)
}

/**
 * Flare `k` of `count`'s direction from the ring's centre, for a ring open on `gap` radians either
 * side of `angle`: the first at one end of the gap, the last at the other, evenly between. Pure.
 */
export function flareAngle(angle: number, gap: number, count: number, k: number): number {
  if (count <= 1) return angle + Math.PI
  const g = Math.max(0, gap)
  return angle + g + (k * (2 * Math.PI - 2 * g)) / (count - 1)
}

/**
 * How bright a flare ring is: while it sparks, its warning grows from 0 to 1 toward the fire
 * (`shoutWindup`'s pace); burning, 1, fading to 0 over its last FLARE_FADE ms. `fuse` is the
 * ring's (below 0 while burning), `warning` its whole fuse, `life` how long it burns. Pure.
 */
export function flareGlow(fuse: Ms, warning: Ms, life: Ms, fade: Ms = FLARE_FADE): number {
  if (fuse > 0) return shoutWindup(fuse, warning)
  const left = life + fuse
  if (!(left > 0)) return 0
  return fade > 0 ? Math.min(1, left / fade) : 1
}

/**
 * הסדרן's flare rings (boss-moves.ts `flares`, the `WAVE_FLARES` in `run.boss.waves`), true to their
 * size (no squash), open on their gap. Sparking: a faint red band where the fire will be with a
 * thin rim, both growing stronger toward the fire, and a ring of flare sticks round it spitting
 * white sparks; burning: the band as wide as the fire reaches (`band` each side of the line),
 * red-orange over a dark edge with a hot core line, and a flickering flame on every stick, all
 * fading out at its end. Calm (reduced motion): no flicker, the sparks still.
 */
function drawFlares(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const waves = run.boss.waves
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  let saved = false
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0 || waves.type[w] !== WAVE_FLARES) continue
    const wx = waves.x[w]
    const wy = waves.y[w]
    const r = waves.radius[w] + waves.band[w]
    if (wx + r < view.minX || wx - r > view.maxX || wy + r < view.minY || wy - r - 1 > view.maxY) continue
    if (!saved) {
      ctx.save()
      ctx.lineCap = 'round'
      saved = true
    }
    const fuse = waves.fuse[w]
    const burning = fuse <= 0
    const glow = flareGlow(fuse, waves.warning[w], waves.life[w])
    const sx = ox + wx * scale
    const sy = oy + wy * scale
    const rp = waves.radius[w] * scale
    const angle = waves.angle[w]
    const gap = waves.gap[w]
    const from = angle + gap
    const to = angle + 2 * Math.PI - gap
    const band = Math.max(3, 2 * waves.band[w] * scale)
    const line = Math.max(1.5, 0.05 * scale)
    // The band on the ground.
    ctx.beginPath()
    ctx.arc(sx, sy, rp, from, to)
    ctx.lineWidth = band + 2
    ctx.strokeStyle = burning ? FLARE_EDGE : 'rgba(40, 8, 4, 0.2)'
    ctx.globalAlpha = burning ? glow : 1
    ctx.stroke()
    ctx.lineWidth = band
    ctx.strokeStyle = `rgba(${FLARE_FIRE}, ${burning ? 0.5 * glow : 0.1 + 0.2 * glow})`
    ctx.globalAlpha = 1
    ctx.stroke()
    ctx.lineWidth = burning ? line * 1.4 : line
    ctx.strokeStyle = burning ? `rgba(${FLARE_CORE}, ${0.9 * glow})` : `rgba(${FLARE_FIRE}, ${0.35 + 0.5 * glow})`
    ctx.stroke()
    // The flares standing round it.
    const count = flareCount(waves.radius[w], gap)
    const stick = FLARE_STICK_HEIGHT * scale
    const tick = Math.floor(run.elapsed / FLARE_SPARK_EVERY)
    ctx.globalAlpha = burning ? glow : 1
    for (let k = 0; k < count; k++) {
      const a = flareAngle(angle, gap, count, k)
      const fx = sx + Math.cos(a) * rp
      const fy = sy + Math.sin(a) * rp
      ctx.beginPath()
      ctx.moveTo(fx, fy)
      ctx.lineTo(fx, fy - stick)
      ctx.strokeStyle = FLARE_EDGE
      ctx.lineWidth = Math.max(2.5, 0.09 * scale)
      ctx.stroke()
      ctx.strokeStyle = FLARE_STICK_COLOUR
      ctx.lineWidth = Math.max(1.5, 0.06 * scale)
      ctx.stroke()
      const tipY = fy - stick
      if (burning) {
        const flicker = calm ? 1 : 0.85 + 0.15 * Math.sin((run.elapsed / FLARE_FLICKER_PERIOD) * Math.PI * 2 + k * 1.7)
        flame(ctx, fx, tipY, FLARE_FLAME_WIDTH * scale, FLARE_FLAME_HEIGHT * scale * flicker, `rgb(${FLARE_FIRE})`)
        flame(ctx, fx, tipY, FLARE_FLAME_WIDTH * scale * 0.5, FLARE_FLAME_HEIGHT * scale * flicker * 0.55, `rgb(${FLARE_CORE})`)
      } else {
        // Two sparks jumping about the tip (still, calm).
        ctx.fillStyle = FLARE_SPARK_COLOUR
        const spark = Math.max(1.5, FLARE_SPARK * scale)
        for (let j = 0; j < 2; j++) {
          const seed = calm ? k * 7 + j * 3 : (k * 7 + j * 3 + tick * 13) % 29
          const dx = (((seed * 37) % 11) / 10 - 0.5) * 0.3 * scale
          const dy = -(((seed * 53) % 7) / 6) * 0.25 * scale
          ctx.fillRect(fx + dx - spark / 2, tipY + dy - spark / 2, spark, spark)
        }
      }
    }
    ctx.globalAlpha = 1
  }
  if (saved) ctx.restore()
}

/** A flame's path and fill: a teardrop `w` px wide standing `h` px tall on (`x`, `y`). */
function flame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.beginPath()
  ctx.moveTo(x - w / 2, y)
  ctx.quadraticCurveTo(x - w / 2, y - h * 0.55, x, y - h)
  ctx.quadraticCurveTo(x + w / 2, y - h * 0.55, x + w / 2, y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/** The chant's colour: a loud rose, apart from the fire's red-orange and the weak moment's gold. */
const CHANT = '255, 92, 160'
const CHANT_EDGE = 'rgba(50, 10, 30, 0.45)'
/** The chant's beat: a ring runs out from the capo to its reach once a beat (ms). */
const CHANT_BEAT: Ms = 600
/** Before a chant is due, its reach shows faintly over this many ms, brightening toward it. */
const CHANT_WARN: Ms = 1500

/**
 * הקאפו's chant (boss-moves.ts `chant`): while he leads one, the ground within its reach (where it
 * slows Hagy) is washed rose with a bold rim over a dark edge, and rings run out from him to it on
 * the chant's beat (calm: no rings). In the last CHANT_WARN ms before one is due (and while he
 * waits for Hagy to come near), a faint rim at its reach brightens toward it. True to the reach
 * (no squash).
 */
function drawChants(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const moves = run.config.bosses.moves
  if (moves === undefined || run.boss.tracked === 0) return
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const { alive, kind, x, y } = pool
  let saved = false
  for (let i = 0; i < pool.capacity; i++) {
    if (alive[i] === 0) continue
    const stats = kinds[kind[i]]
    if (!stats.boss) continue
    const move = moves[stats.id as BossKindId]
    if (move?.move !== 'chant') continue
    const chanting = run.boss.move[i] === 1
    const coming = chanting ? 1 : Math.max(0, 1 - run.boss.timer[i] / CHANT_WARN)
    if (coming <= 0) continue
    const reach = move.range
    if (x[i] + reach < view.minX || x[i] - reach > view.maxX || y[i] + reach < view.minY || y[i] - reach > view.maxY) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const sx = ox + x[i] * scale
    const sy = oy + y[i] * scale
    const rp = reach * scale
    const line = Math.max(1.5, 0.06 * scale)
    ctx.beginPath()
    ctx.arc(sx, sy, rp, 0, Math.PI * 2)
    if (!chanting) {
      ctx.lineWidth = line
      ctx.strokeStyle = `rgba(${CHANT}, ${0.2 + 0.35 * coming * coming})`
      ctx.stroke()
      continue
    }
    ctx.fillStyle = `rgba(${CHANT}, 0.16)`
    ctx.fill()
    ctx.lineWidth = line + 2
    ctx.strokeStyle = CHANT_EDGE
    ctx.stroke()
    ctx.lineWidth = line
    ctx.strokeStyle = `rgba(${CHANT}, 0.85)`
    ctx.stroke()
    if (calm) continue
    ctx.lineWidth = Math.max(1.5, 0.05 * scale)
    for (let j = 0; j < 2; j++) {
      const t = (run.elapsed / CHANT_BEAT + j / 2) % 1
      ctx.beginPath()
      ctx.arc(sx, sy, rp * t, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(${CHANT}, ${0.6 * (1 - t)})`
      ctx.stroke()
    }
  }
  if (saved) ctx.restore()
}

/** The notes circling Hagy's head: one turn, in ms. */
const NOTE_PERIOD: Ms = 1400

/**
 * Hagy slowed (the capo's chant, `slowHagy`): two rose notes circle over his head, like a stunned
 * boss's stars, fading as the slow wears off (CHANT_LINGER after he steps out). Calm: still.
 */
function drawSlowNotes(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const h = run.hagy
  if (!(h.slowLeft > 0)) return
  const scale = camera.scale
  const p = worldToScreen(camera, h)
  const cheats = run.config.cheats
  const layout = bobbleLayout(
    { x: p.x, y: p.y + HAGY_FEET_DROP * scale },
    scale * playedFigureScale(cheats),
    headScaleFor(cheats),
  )
  const r = layout.headRadius
  const cx = layout.head.x
  const cy = layout.head.y - r * 1.55
  const turn = calm ? 0 : (run.elapsed / NOTE_PERIOD) * Math.PI * 2
  ctx.save()
  ctx.globalAlpha = Math.min(1, h.slowLeft / CHANT_LINGER)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (let k = 0; k < 2; k++) {
    const a = turn + k * Math.PI
    note(ctx, cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.25, r * 0.7)
  }
  ctx.restore()
}

/** A musical note `size` px tall, its head's centre at (`x`, `y`): rose with a dark outline. */
function note(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const rx = size * 0.3
  const ry = size * 0.22
  const stemX = x + rx * 0.85
  const ink = Math.max(1.5, size * 0.12)
  ctx.beginPath()
  ctx.moveTo(stemX, y)
  ctx.lineTo(stemX, y - size)
  ctx.quadraticCurveTo(stemX + size * 0.45, y - size * 0.75, stemX + size * 0.3, y - size * 0.4)
  ctx.strokeStyle = STUN_STAR_INK
  ctx.lineWidth = ink * 2
  ctx.stroke()
  ctx.strokeStyle = `rgb(${CHANT})`
  ctx.lineWidth = ink
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, -0.4, 0, Math.PI * 2)
  ctx.fillStyle = `rgb(${CHANT})`
  ctx.fill()
  ctx.strokeStyle = STUN_STAR_INK
  ctx.lineWidth = ink * 0.8
  ctx.stroke()
}

/** A cone's path from (`sx`, `sy`), `r` px long, along `dir`, `half` radians to either side. */
function cone(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, dir: number, half: number): void {
  ctx.beginPath()
  ctx.moveTo(sx, sy)
  ctx.arc(sx, sy, Math.max(0, r), dir - half, dir + half)
  ctx.closePath()
}

/** A boss's bobblehead is this many times Hagy's (bobblehead.ts sizes): about 4 m tall. */
const BOSS_FIGURE_SCALE = 2.1
/** A final boss's (a bobblehead one: not The Choir): about 5 m tall. */
const FINAL_FIGURE_SCALE = 2.6
/** The bobblehead's head centre above its feet, at Hagy's size (metres). */
const BOBBLE_HEAD_CENTRE = -bobbleLayout({ x: 0, y: 0 }, 1).head.y
/** The glowing ring outside its dark outline; white for a moment after a hit. */
const BOSS_HALO = '#ff3d2e'
const BOSS_HIT_HALO = '#ffffff'
/** Its weak moment (a twist exposed it: double damage): the halo turns gold and glows wider. */
const BOSS_WEAK_HALO = '#ffd23f'
/** A stunned boss's stars circling over its head: gold with a dark outline. */
const STUN_STAR = '#ffe066'
const STUN_STAR_INK = '#1b1b1f'
/** How many stars circle a stunned boss's head, and one turn of theirs, in ms. */
const STUN_STARS = 3
const STUN_STAR_PERIOD: Ms = 1100
const BOSS_SHADOW = 'rgba(0, 0, 0, 0.4)'
/** The danger ring on the ground, the size of its body: a see-through red fill and a stronger rim. */
const BOSS_RING_FILL = 'rgba(255, 45, 35, 0.2)'
const BOSS_RING_RIM = 'rgba(255, 70, 50, 0.7)'
/** How high a heavy step lifts the figure, in metres. */
const BOSS_STOMP_LIFT = 0.14
/** Its feet stand this share of its body's radius below its ground point. */
const BOSS_FEET_DROP = 0.35
/**
 * The figure's reach around its ground point, in metres, for culling: the bobblehead with its
 * widest and tallest props (boss-props.ts `FIGURE_BOX`) at the biggest figure scale, lifted by a
 * step, with its halo; below, a final's danger ring and shadow (radius 2.2 m).
 */
const BOSS_REACH: SpriteBox = {
  halfWidth: FIGURE_BOX.halfWidth * FINAL_FIGURE_SCALE + 0.2,
  top: FIGURE_BOX.top * FINAL_FIGURE_SCALE + BOSS_STOMP_LIFT + 0.2,
  bottom: 1.6,
}

/** How much higher a head reaches under the `bobble` cheat, at Hagy's size (metres). */
const BIG_HEAD_RISE = (() => {
  const top = (k: number) => {
    const l = bobbleLayout({ x: 0, y: 0 }, 1, k)
    return l.headRadius - l.head.y
  }
  return top(BIG_HEAD_SCALE) - top(1)
})()

/** `BOSS_REACH` with the `bobble` cheat's heads (and hats) at the biggest figure scale. */
const BIG_HEAD_BOSS_REACH: SpriteBox = {
  halfWidth: Math.max(BOSS_REACH.halfWidth, FIGURE_BOX.halfWidth * BIG_HEAD_SCALE * FINAL_FIGURE_SCALE + 0.2),
  top: BOSS_REACH.top + BIG_HEAD_RISE * BIG_HEAD_SCALE * FINAL_FIGURE_SCALE,
  bottom: BOSS_REACH.bottom,
}

/** How many times Hagy's size a bobblehead boss of `kind` is drawn: a final is bigger. */
export function bossFigureScale(kind: EnemyKindTuning): number {
  return kind.final === true ? FINAL_FIGURE_SCALE : BOSS_FIGURE_SCALE
}

/**
 * How high above a final's ground point (metres) the crowd flies to as it gathers: The Choir's
 * hovering head, or a bobblehead final's head centre (its feet stand below its ground point).
 */
export function gatherLift(kind: EnemyKindTuning): number {
  if (kind.id === 'choir') return CHOIR_HEAD_LIFT
  return BOBBLE_HEAD_CENTRE * bossFigureScale(kind) - BOSS_FEET_DROP * kind.radius
}

/**
 * Every live boss in view, in slot order: its danger ring and shadow on the ground, then the huge
 * bobblehead stomping over them. Made once per scene; the edge object is reused every frame, and
 * a boss's head drawer is made again only when its photo changes (it loads).
 */
function createBossDrawer(photo: (boss: BossKindId) => HTMLImageElement | null) {
  const edge: { ink: number; halo: number; haloColour: string; headPath: HeadPath } = {
    ink: 3,
    halo: 3,
    haloColour: BOSS_HALO,
    headPath: circleHeadPath,
  }
  let headPhoto: HTMLImageElement | null = null
  let head: DrawHead = friendHead(null)
  const feet = { x: 0, y: 0 }
  const looks = createLookDrawer()

  return (ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, calm: boolean): void => {
    const pool = run.enemies
    const kinds = run.config.crowd.kinds
    const view = viewRect(camera)
    const scale = camera.scale
    const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
    const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
    const { x, y, alive, kind, flash, stun, vulnerable } = pool
    const headK = headScaleFor(run.config.cheats)
    const reach = headK > 1 ? BIG_HEAD_BOSS_REACH : BOSS_REACH
    for (let i = 0; i < pool.capacity; i++) {
      if (alive[i] === 0) continue
      const stats = kinds[kind[i]]
      // The Choir is no bobblehead: it has its own layer (render/choir-head.ts).
      if (!stats.boss || stats.id === 'choir' || !shouterVisible(x[i], y[i], view, reach)) continue
      const sx = ox + x[i] * scale
      const sy = oy + y[i] * scale
      const r = stats.radius * scale
      const stomp = bossStomp(run.elapsed, i, calm)

      ctx.save()
      // The danger ring: where its body is, so a player sees how close is too close.
      ctx.beginPath()
      ctx.ellipse(sx, sy, r, r * 0.55, 0, 0, Math.PI * 2)
      ctx.fillStyle = BOSS_RING_FILL
      ctx.fill()
      ctx.lineWidth = Math.max(2, 0.06 * scale)
      ctx.strokeStyle = BOSS_RING_RIM
      ctx.stroke()
      // Its shadow shrinks a little as a step lifts it.
      const feetY = sy + BOSS_FEET_DROP * r
      ctx.beginPath()
      ctx.ellipse(sx, feetY, r * (0.78 - 0.08 * stomp), r * (0.3 - 0.03 * stomp), 0, 0, Math.PI * 2)
      ctx.fillStyle = BOSS_SHADOW
      ctx.fill()
      ctx.restore()

      const face = photo(stats.id as BossKindId)
      if (face !== headPhoto) {
        headPhoto = face
        head = friendHead(face)
      }
      const hit = flash[i] > 0
      const weak = vulnerable[i] > 0
      edge.ink = Math.max(3, 0.1 * scale)
      // The halo swells as each foot lands (a steady one, calm); gold and wider in its weak moment.
      edge.halo =
        Math.max(2.5, 0.08 * scale) * (hit ? 1.8 : 1 + 0.6 * (1 - stomp) * (calm ? 0 : 1)) * (weak ? 1.6 : 1)
      edge.haloColour = hit ? BOSS_HIT_HALO : weak ? BOSS_WEAK_HALO : BOSS_HALO
      feet.x = sx
      feet.y = feetY - BOSS_STOMP_LIFT * stomp * scale
      // The lifeguard's hand is empty while his ring is out (drawRescueRings draws it on its rope).
      const look =
        stats.id === 'lifeguard' && ringOut(run, i)
          ? LIFEGUARD_THROWING
          : BOSS_LOOKS[stats.id as Exclude<BossKindId, 'choir'>]
      const figure = scale * bossFigureScale(stats)
      looks.draw(ctx, feet, figure, dpr, look, head, edge, headK)
      if (stun[i] > 0) drawStunStars(ctx, bobbleLayout(feet, figure, headK), run.elapsed, i, calm)
    }
  }
}

/** The lifeguard with his ring thrown: his look with an empty hand. */
const LIFEGUARD_THROWING: BossLook = { ...BOSS_LOOKS.lifeguard, hand: null }

/** Whether the boss in pool slot `i` has a rescue ring out (boss-moves.ts `rescue`). */
function ringOut(run: Run, i: number): boolean {
  const waves = run.boss.waves
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 1 && waves.type[w] === WAVE_RESCUE && waves.owner[w] === i) return true
  }
  return false
}

// ---------- The beach's twists ----------

/** The rescue ring as thrown: red with white bands (boss-props.ts's ring), a dark rim. */
const RESCUE_RING = '#e63946'
const RESCUE_RING_BAND = '#f1faee'
const RESCUE_INK = 'rgba(29, 29, 39, 0.9)'
/** Its rope: pale hemp over a dark edge, so it reads on sand. */
const RESCUE_ROPE = '#efe2bd'
const RESCUE_ROPE_EDGE = 'rgba(40, 28, 12, 0.6)'
/** How high the ring flies (and hangs round Hagy) above its ground point, in metres. */
const RESCUE_LIFT = 0.55
/** The ring's outer radius as drawn, in metres (a little smaller than in his hand, boss-props.ts, at his size). */
const RESCUE_DRAW_RADIUS = 0.5
/** The rope's sag at its middle, in metres. */
const RESCUE_SAG = 0.35
const THROWN_SHADOW = 'rgba(0, 0, 0, 0.3)'

/**
 * Every rescue ring out (boss-moves.ts `rescue`, the `WAVE_RESCUE`s in `run.boss.waves`): its
 * shadow on the ground, the rope sagging from the lifeguard's right hand to it, and the ring itself
 * RESCUE_LIFT above its ground point (round Hagy while it holds him). His hand is found as the boss
 * layer finds it (his stomp included), so the rope stays on it.
 */
function drawRescueRings(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const waves = run.boss.waves
  const pool = run.enemies
  const kinds = run.config.crowd.kinds
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  let saved = false
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0 || waves.type[w] !== WAVE_RESCUE) continue
    const owner = waves.owner[w]
    if (owner < 0 || pool.alive[owner] === 0) continue
    const wx = waves.x[w]
    const wy = waves.y[w]
    const bx = pool.x[owner]
    const by = pool.y[owner]
    // Both ends off the view (a rope never crosses it then: the ring flies 8 m at most).
    if (!shouterVisible(wx, wy, view, BOSS_REACH) && !shouterVisible(bx, by, view, BOSS_REACH)) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const stats = kinds[pool.kind[owner]]
    const r = stats.radius * scale
    const feetX = ox + bx * scale
    const feetY = oy + by * scale + BOSS_FEET_DROP * r - BOSS_STOMP_LIFT * bossStomp(run.elapsed, owner, calm) * scale
    const hand = bobbleLayout({ x: feetX, y: feetY }, scale * bossFigureScale(stats)).hands[1]
    const gx = ox + wx * scale
    const gy = oy + wy * scale
    const rx = RESCUE_DRAW_RADIUS * scale
    const ry = rx * 0.6
    const lift = (waves.count[w] === RESCUE_HOLD ? 0.45 : RESCUE_LIFT) * scale
    // Its shadow on the ground.
    ctx.beginPath()
    ctx.ellipse(gx, gy, rx, ry * 0.7, 0, 0, Math.PI * 2)
    ctx.fillStyle = THROWN_SHADOW
    ctx.fill()
    // The rope, from his hand to the ring's near rim, sagging toward the ground.
    const ex = gx
    const ey = gy - lift
    const cx = (hand.x + ex) / 2
    const cy = (hand.y + ey) / 2 + RESCUE_SAG * scale
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(hand.x, hand.y)
    ctx.quadraticCurveTo(cx, cy, ex, ey)
    ctx.lineWidth = Math.max(3, 0.08 * scale)
    ctx.strokeStyle = RESCUE_ROPE_EDGE
    ctx.stroke()
    ctx.lineWidth = Math.max(1.5, 0.045 * scale)
    ctx.strokeStyle = RESCUE_ROPE
    ctx.stroke()
    // The ring: a thick red ellipse with four white bands and a dark rim.
    const thick = 0.17 * scale
    ctx.beginPath()
    ctx.ellipse(ex, ey, rx - thick / 2, ry - thick / 2, 0, 0, Math.PI * 2)
    ctx.lineWidth = thick + Math.max(2, 0.04 * scale)
    ctx.strokeStyle = RESCUE_INK
    ctx.stroke()
    ctx.lineWidth = thick
    ctx.strokeStyle = RESCUE_RING
    ctx.stroke()
    ctx.strokeStyle = RESCUE_RING_BAND
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx - thick / 2, ry - thick / 2, 0, a - 0.25, a + 0.25)
      ctx.stroke()
    }
  }
  if (saved) ctx.restore()
}

/** The matkot ball: a hot orange rubber ball with a dark rim and a white glint; its trail paler. */
const BALL_FILL = '#ff6a1a'
const BALL_INK = '#1d1d27'
const BALL_GLINT = 'rgba(255, 255, 255, 0.85)'
const BALL_TRAIL = '255, 160, 90'
/** How high the ball flies above its ground point, and its radius as drawn, in metres. */
const BALL_LIFT = 0.6
const BALL_DRAW_RADIUS = 0.25
/** The trail behind it: this many fading puffs, each this many seconds of its flight back (calm: half as many). */
const BALL_TRAIL_PUFFS = 5
const BALL_TRAIL_STEP = 0.035

/**
 * Every matkot ball in flight (boss-moves.ts `ball`, the `WAVE_BALL`s in `run.boss.waves`): its
 * shadow on its ground point (where it touches), a trail of fading puffs back along its flight
 * (from its velocity: nothing kept between frames; calm: shorter), and the ball BALL_LIFT above.
 */
function drawBalls(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const waves = run.boss.waves
  const view = viewRect(camera)
  const scale = camera.scale
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  let saved = false
  const puffs = calm ? Math.ceil(BALL_TRAIL_PUFFS / 2) : BALL_TRAIL_PUFFS
  for (let w = 0; w < waves.capacity; w++) {
    if (waves.alive[w] === 0 || waves.type[w] !== WAVE_BALL) continue
    const wx = waves.x[w]
    const wy = waves.y[w]
    if (wx + 2 < view.minX || wx - 2 > view.maxX || wy + 2 < view.minY || wy - 2 > view.maxY) continue
    if (!saved) {
      ctx.save()
      saved = true
    }
    const gx = ox + wx * scale
    const gy = oy + wy * scale
    const r = BALL_DRAW_RADIUS * scale
    const lift = BALL_LIFT * scale
    ctx.beginPath()
    ctx.ellipse(gx, gy, r * 1.1, r * 0.45, 0, 0, Math.PI * 2)
    ctx.fillStyle = THROWN_SHADOW
    ctx.fill()
    for (let k = puffs; k >= 1; k--) {
      const back = k * BALL_TRAIL_STEP
      const near = 1 - k / (BALL_TRAIL_PUFFS + 1)
      ctx.beginPath()
      ctx.arc(gx - waves.vx[w] * back * scale, gy - lift - waves.vy[w] * back * scale, r * (0.45 + 0.5 * near), 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${BALL_TRAIL}, ${0.55 * near})`
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(gx, gy - lift, r, 0, Math.PI * 2)
    ctx.fillStyle = BALL_FILL
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, 0.04 * scale)
    ctx.strokeStyle = BALL_INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(gx - r * 0.35, gy - lift - r * 0.35, r * 0.25, 0, Math.PI * 2)
    ctx.fillStyle = BALL_GLINT
    ctx.fill()
  }
  if (saved) ctx.restore()
}

/**
 * A stunned boss's stars: STUN_STARS small gold stars circling over its head (`layout`'s), the
 * near ones a little bigger; calm (reduced motion), they stand still.
 */
function drawStunStars(ctx: CanvasRenderingContext2D, layout: BobbleLayout, elapsed: Ms, slot: number, calm: boolean): void {
  const r = layout.headRadius
  const cx = layout.head.x
  const cy = layout.head.y - r * 1.3
  const turn = calm ? 0 : (elapsed / STUN_STAR_PERIOD + slot * 0.3) * Math.PI * 2
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.5, r * 0.05)
  ctx.strokeStyle = STUN_STAR_INK
  ctx.fillStyle = STUN_STAR
  for (let k = 0; k < STUN_STARS; k++) {
    const a = turn + (k * Math.PI * 2) / STUN_STARS
    const near = (Math.sin(a) + 1) / 2
    const size = r * (0.22 + 0.08 * near)
    star(ctx, cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.25, size)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/** A five-pointed star's path round (`x`, `y`), `size` px to its points. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.beginPath()
  for (let p = 0; p < 10; p++) {
    const a = -Math.PI / 2 + (p * Math.PI) / 5
    const d = p % 2 === 0 ? size : size * 0.45
    if (p === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
    else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  ctx.closePath()
}

// ---------- Hagy Mode ----------

/** The glow's hot centre and its orange body; the shockwave's white-hot front and orange edge. */
const RAGE_CORE = '255, 214, 120'
const RAGE_BODY = '255, 110, 40'
const RAGE_FRONT = '#fff1d6'
const RAGE_WAVE = '#ff6a2b'
/** The tint at the screen's edges: red-orange, so it reads as heat, not as Hagy's hurt blink. */
const RAGE_EDGE = '255, 72, 24'
/** The glow's radius around Hagy, in metres (beating 12% wider at the top of each beat). */
const RAGE_GLOW_RADIUS = 1.9

/**
 * In Hagy Mode: a hot glow on the ground around Hagy (under him, over the crowd), and in its first
 * moments the clear's shockwave, a thick ring running from him past the screen's corners. Nothing
 * while it's off.
 */
function drawRageGlow(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  if (!isRaging(run)) return
  const duration = run.config.rage.duration
  const glow = rageGlow(run.rageLeft, duration, run.elapsed, calm)
  const p = worldToScreen(camera, run.hagy)
  const scale = camera.scale
  ctx.save()
  if (glow > 0) {
    const r = RAGE_GLOW_RADIUS * scale * (calm ? 1 : 0.88 + 0.12 * glow)
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
    g.addColorStop(0, `rgba(${RAGE_CORE}, ${0.75 * glow})`)
    g.addColorStop(0.45, `rgba(${RAGE_BODY}, ${0.45 * glow})`)
    g.addColorStop(1, `rgba(${RAGE_BODY}, 0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const burst = rageBurst(run.rageLeft, duration, calm)
  if (burst !== null) {
    const c = camera.column
    // Far enough to pass the column's farthest corner from Hagy.
    const reach = Math.hypot(Math.max(p.x - c.x, c.x + c.width - p.x), Math.max(p.y - c.y, c.y + c.height - p.y))
    const radius = Math.max(1, burst * reach)
    const width = Math.max(6, 0.45 * scale) * (1 - 0.5 * burst)
    ctx.globalAlpha = 1 - burst * burst
    ctx.lineWidth = width * 2
    ctx.strokeStyle = RAGE_WAVE
    ctx.beginPath()
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = width
    ctx.strokeStyle = RAGE_FRONT
    ctx.stroke()
  }
  ctx.restore()
}

/** In Hagy Mode, a red-orange tint creeping in from the play column's edges, beating with the glow. */
function drawRageEdges(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  if (!isRaging(run)) return
  const glow = rageGlow(run.rageLeft, run.config.rage.duration, run.elapsed, calm)
  if (!(glow > 0)) return
  const c = camera.column
  const cx = c.x + c.width / 2
  const cy = c.y + c.height / 2
  const outer = Math.hypot(c.width, c.height) / 2
  const g = ctx.createRadialGradient(cx, cy, outer * 0.45, cx, cy, outer)
  g.addColorStop(0, `rgba(${RAGE_EDGE}, 0)`)
  g.addColorStop(1, `rgba(${RAGE_EDGE}, ${(calm ? 0.35 : 0.5) * glow})`)
  ctx.save()
  ctx.fillStyle = g
  ctx.fillRect(c.x, c.y, c.width, c.height)
  ctx.restore()
}

// ---------- The "חגי" pickup ----------

/** The bubble: white, a dark outline, a soft sky-blue halo; the name in calm blue. */
const BUBBLE_FILL = '#ffffff'
const BUBBLE_INK = '#1b1b1f'
const BUBBLE_HALO = 'rgba(140, 205, 255, 0.9)'
const BUBBLE_TEXT = '#1d5fa8'
const BUBBLE_SHADOW = 'rgba(0, 0, 0, 0.28)'
const BUBBLE_GLOW = '140, 205, 255'
const BUBBLE_FONT = "800 {px}px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
const BUBBLE_WORD = 'חגי'
/** The bubble's size and corner, in metres (about 55 x 31 CSS px on a 390 px phone). */
const BUBBLE_WIDTH = 1.7
const BUBBLE_HEIGHT = 0.95
const BUBBLE_CORNER = 0.4
/** Its centre floats this far above its ground point, in metres; the tail ends TAIL_LIFT above it. */
const BUBBLE_LIFT = 1.25
const BUBBLE_TAIL_LIFT = 0.3
/** The ground glow's radius, in metres. */
const BUBBLE_GLOW_RADIUS = 1.05
/** The name's letters: this share of the bubble's height, never below this many CSS px. */
const BUBBLE_TEXT_SHARE = 0.62
const BUBBLE_TEXT_MIN = 14
/** Off-view slack for a bubble, its float and its glow, in metres. */
const BUBBLE_REACH = 1.6

function bubbleInView(x: number, y: number, view: WorldRect): boolean {
  return (
    x + BUBBLE_REACH > view.minX &&
    x - BUBBLE_REACH < view.maxX &&
    y + BUBBLE_REACH > view.minY &&
    y - BUBBLE_REACH - BUBBLE_LIFT < view.maxY
  )
}

/**
 * Under every "חגי" bubble, on the ground: a soft blue glow that breathes with its float (still,
 * calm) and its shadow. Drawn under the crowd, so it marks the spot without covering anyone.
 */
function drawBubbleGlows(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const p = run.pickups
  if (p.alive.indexOf(1) < 0) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  ctx.save()
  for (let i = 0; i < p.capacity; i++) {
    if (p.alive[i] === 0 || !bubbleInView(p.x[i], p.y[i], view)) continue
    const alpha = bubbleAlpha(p.life[i], calm)
    const breathe = bubbleBob(run.elapsed, i, calm) / BUBBLE_BOB
    const sx = ox + p.x[i] * scale
    const sy = oy + p.y[i] * scale
    const r = BUBBLE_GLOW_RADIUS * scale * (0.9 + 0.15 * breathe)
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r)
    g.addColorStop(0, `rgba(${BUBBLE_GLOW}, ${0.6 * alpha})`)
    g.addColorStop(1, `rgba(${BUBBLE_GLOW}, 0)`)
    ctx.globalAlpha = 1
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(sx, sy, r, r * 0.6, 0, 0, Math.PI * 2)
    ctx.fill()
    // The shadow shrinks a little as the bubble floats up.
    ctx.globalAlpha = alpha
    ctx.fillStyle = BUBBLE_SHADOW
    ctx.beginPath()
    ctx.ellipse(sx, sy, 0.42 * scale * (1 - 0.15 * breathe), 0.13 * scale, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/**
 * The rounded bubble with its tail as one path (so the outline runs round both), centre (`cx`,
 * `cy`), `w` x `h`, corner `r`, the tail's tip at (`tx`, `ty`), all in CSS px.
 */
function bubblePath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number,
  tx: number,
  ty: number,
): void {
  const l = cx - w / 2
  const rt = cx + w / 2
  const t = cy - h / 2
  const b = cy + h / 2
  // The tail's base on the bottom edge, a little toward the start side (right, in RTL).
  const b1 = cx + w * 0.2
  const b2 = cx - w * 0.02
  ctx.beginPath()
  ctx.moveTo(l + r, t)
  ctx.lineTo(rt - r, t)
  ctx.arcTo(rt, t, rt, t + r, r)
  ctx.lineTo(rt, b - r)
  ctx.arcTo(rt, b, rt - r, b, r)
  ctx.lineTo(b1, b)
  ctx.lineTo(tx, ty)
  ctx.lineTo(b2, b)
  ctx.lineTo(l + r, b)
  ctx.arcTo(l, b, l, b - r, r)
  ctx.lineTo(l, t + r)
  ctx.arcTo(l, t, l + r, t, r)
  ctx.closePath()
}

/**
 * Every "חגי" bubble, over the crowd: a halo, a white bubble with a dark outline and its tail down
 * to the ground point, and the name in calm blue, painted in CSS px on whole device pixels (crisp
 * at any pixel ratio), right to left.
 */
function drawBubbles(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, dpr: number, calm: boolean): void {
  const p = run.pickups
  if (p.alive.indexOf(1) < 0) return
  const scale = camera.scale
  const view = viewRect(camera)
  const ox = camera.column.x + camera.column.width / 2 - camera.centre.x * scale
  const oy = camera.column.y + camera.column.height / 2 - camera.centre.y * scale
  const w = BUBBLE_WIDTH * scale
  const h = BUBBLE_HEIGHT * scale
  const corner = Math.min(h / 2, BUBBLE_CORNER * scale)
  const ink = Math.max(2, 0.06 * scale)
  // The name: as big as the bubble allows, shrunk only if it would touch the rim.
  let px = Math.max(BUBBLE_TEXT_MIN, BUBBLE_TEXT_SHARE * h)
  ctx.save()
  ctx.font = BUBBLE_FONT.replace('{px}', px.toFixed(1))
  const room = w - 0.3 * scale
  const wide = ctx.measureText(BUBBLE_WORD).width
  if (wide > room && wide > 0) {
    px = Math.max(10, (px * room) / wide)
    ctx.font = BUBBLE_FONT.replace('{px}', px.toFixed(1))
  }
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (let i = 0; i < p.capacity; i++) {
    if (p.alive[i] === 0 || !bubbleInView(p.x[i], p.y[i], view)) continue
    const sx = ox + p.x[i] * scale
    const sy = oy + p.y[i] * scale
    const lift = (BUBBLE_LIFT + bubbleBob(run.elapsed, i, calm)) * scale
    // The centre on a whole device pixel, so the outline and the letters stay crisp.
    const cx = Math.round(sx * dpr) / dpr
    const cy = Math.round((sy - lift) * dpr) / dpr
    const tx = sx + 0.12 * scale
    const ty = sy - BUBBLE_TAIL_LIFT * scale
    ctx.globalAlpha = bubbleAlpha(p.life[i], calm)
    bubblePath(ctx, cx, cy, w, h, corner, tx, ty)
    ctx.strokeStyle = BUBBLE_HALO
    ctx.lineWidth = ink * 3.5
    ctx.stroke()
    ctx.fillStyle = BUBBLE_FILL
    ctx.fill()
    ctx.strokeStyle = BUBBLE_INK
    ctx.lineWidth = ink
    ctx.stroke()
    ctx.fillStyle = BUBBLE_TEXT
    ctx.fillText(BUBBLE_WORD, cx, cy + px * 0.04)
  }
  ctx.restore()
}

/** The calm's tint: sky blue, soft, from the edges, so it reads as quiet, not as Hagy Mode's heat. */
const HAGI_EDGE = '120, 190, 255'
const HAGI_WASH = '190, 225, 255'
const HAGI_RIPPLE_LINE = '225, 242, 255'

/** In the calm's first moments, two soft pale rings spreading from Hagy past the screen's corners. */
function drawHagiRipple(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  if (!isHagiCalm(run)) return
  const spread = hagiRipple(run.hagiLeft, run.config.pickups.duration, calm)
  if (spread === null) return
  const p = worldToScreen(camera, run.hagy)
  const c = camera.column
  const reach = Math.hypot(Math.max(p.x - c.x, c.x + c.width - p.x), Math.max(p.y - c.y, c.y + c.height - p.y))
  const line = Math.max(3, 0.12 * camera.scale)
  ctx.save()
  ctx.lineWidth = line
  rippleRing(ctx, p.x, p.y, spread, reach, 1)
  rippleRing(ctx, p.x, p.y, spread, reach, 0.66)
  ctx.restore()
}

/** One ripple ring, `share` of the way out (the inner one fainter). */
function rippleRing(ctx: CanvasRenderingContext2D, x: number, y: number, spread: number, reach: number, share: number): void {
  const r = spread * share * reach
  if (r <= 1) return
  ctx.strokeStyle = `rgba(${HAGI_RIPPLE_LINE}, ${0.7 * (1 - spread) * share})`
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
}

/** For the calm's length, a soft sky-blue wash over the column and a deeper blue from its edges. */
function drawHagiTint(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  if (!isHagiCalm(run)) return
  const tint = hagiTint(run.hagiLeft, run.config.pickups.duration, calm)
  if (!(tint > 0)) return
  const c = camera.column
  const cx = c.x + c.width / 2
  const cy = c.y + c.height / 2
  const outer = Math.hypot(c.width, c.height) / 2
  const g = ctx.createRadialGradient(cx, cy, outer * 0.35, cx, cy, outer)
  g.addColorStop(0, `rgba(${HAGI_EDGE}, 0)`)
  g.addColorStop(1, `rgba(${HAGI_EDGE}, ${0.45 * tint})`)
  ctx.save()
  ctx.fillStyle = `rgba(${HAGI_WASH}, ${0.1 * tint})`
  ctx.fillRect(c.x, c.y, c.width, c.height)
  ctx.fillStyle = g
  ctx.fillRect(c.x, c.y, c.width, c.height)
  ctx.restore()
}

// ---------- The VAR shrine ----------

/** The shrine's stand: a dark post on a flat foot, its screen on top (sizes in metres). */
const SHRINE_POST_HEIGHT = 1.3
const SHRINE_POST_WIDTH = 0.12
const SHRINE_FOOT_WIDTH = 0.7
const SHRINE_FOOT_HEIGHT = 0.12
const SHRINE_SCREEN_WIDTH = 1.7
const SHRINE_SCREEN_HEIGHT = 1.05
const SHRINE_FRAME = '#1d1d27'
const SHRINE_POST = '#3a3d4a'
const SHRINE_GLASS = '#14325c'
const SHRINE_GLASS_ON = '#8a0f1c'
const SHRINE_GLOW = '90, 170, 255'
const SHRINE_GLOW_ON = '255, 60, 60'
const SHRINE_WORD = 'VAR'
const SHRINE_FONT = "900 {px}px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
/** The ground glow's pulse and the running screen's blink, in ms. */
const SHRINE_PULSE = 1200
const SHRINE_BLINK = 500
/** Off-view slack round its foot, in metres (the screen's half width and its height). */
const SHRINE_REACH_X = 1.2
const SHRINE_REACH_Y = 2.6

/**
 * The VAR shrine (game/events.ts) while it stands or runs: a pulsing blue glow on the ground round
 * its foot, a dark post and a screen reading "VAR". Touched (running), the glow and the screen
 * turn red and the word blinks; calm (reduced motion): no pulse, no blink. Not drawn before it
 * appears or once it is done. Nothing kept between frames.
 */
function drawShrine(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const shrine = run.shrine
  if (shrine.phase !== 'standing' && shrine.phase !== 'running') return
  const view = viewRect(camera)
  const wx = shrine.x
  const wy = shrine.y
  if (wx + SHRINE_REACH_X < view.minX || wx - SHRINE_REACH_X > view.maxX) return
  if (wy + 0.5 < view.minY || wy - SHRINE_REACH_Y > view.maxY) return
  const on = shrine.phase === 'running'
  const scale = camera.scale
  const gx = camera.column.x + camera.column.width / 2 + (wx - camera.centre.x) * scale
  const gy = camera.column.y + camera.column.height / 2 + (wy - camera.centre.y) * scale
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin((run.elapsed / SHRINE_PULSE) * Math.PI * 2)
  ctx.save()
  // The ground glow.
  const glow = on ? SHRINE_GLOW_ON : SHRINE_GLOW
  const gr = (0.9 + 0.25 * pulse) * scale
  const gradient = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr)
  gradient.addColorStop(0, `rgba(${glow}, ${0.45 + 0.2 * pulse})`)
  gradient.addColorStop(1, `rgba(${glow}, 0)`)
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.ellipse(gx, gy, gr, gr * 0.45, 0, 0, Math.PI * 2)
  ctx.fill()
  // The foot and the post.
  const ink = Math.max(1.5, 0.04 * scale)
  ctx.lineWidth = ink
  ctx.strokeStyle = SHRINE_FRAME
  ctx.fillStyle = SHRINE_POST
  const footW = SHRINE_FOOT_WIDTH * scale
  const footH = SHRINE_FOOT_HEIGHT * scale
  ctx.beginPath()
  ctx.rect(gx - footW / 2, gy - footH, footW, footH)
  ctx.fill()
  ctx.stroke()
  const postW = SHRINE_POST_WIDTH * scale
  const postTop = gy - SHRINE_POST_HEIGHT * scale
  ctx.beginPath()
  ctx.rect(gx - postW / 2, postTop, postW, gy - footH - postTop)
  ctx.fill()
  ctx.stroke()
  // The screen: a dark frame round the glass, the word in the middle.
  const sw = SHRINE_SCREEN_WIDTH * scale
  const sh = SHRINE_SCREEN_HEIGHT * scale
  const sx = gx - sw / 2
  const sy = postTop - sh
  ctx.fillStyle = SHRINE_FRAME
  ctx.beginPath()
  ctx.rect(sx, sy, sw, sh)
  ctx.fill()
  const pad = 0.07 * scale
  ctx.fillStyle = on ? SHRINE_GLASS_ON : SHRINE_GLASS
  ctx.fillRect(sx + pad, sy + pad, sw - pad * 2, sh - pad * 2)
  const lit = !on || calm || Math.floor(run.elapsed / SHRINE_BLINK) % 2 === 0
  if (lit) {
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = SHRINE_FONT.replace('{px}', (sh * 0.5).toFixed(1))
    ctx.fillText(SHRINE_WORD, gx, sy + sh / 2)
  }
  ctx.restore()
}

// ---------- The wandering seller ----------

/** The seller's cart and umbrella (sizes in metres). */
const SELLER_CART_WIDTH = 1.7
const SELLER_CART_HEIGHT = 0.75
const SELLER_CART_LIFT = 0.3
const SELLER_WHEEL = 0.22
const SELLER_POLE = 2.3
const SELLER_SHADE_WIDTH = 2.4
const SELLER_SHADE_HEIGHT = 0.55
const SELLER_INK = '#1d1d27'
const SELLER_WOOD = '#c9844a'
const SELLER_WOOD_DARK = '#8a5530'
const SELLER_STRIPES = ['#ff4b4b', '#f4f2ea'] as const
const SELLER_GLOW = '255, 210, 63'
const SELLER_COIN = '#ffd23f'
/** The ground glow's pulse and the sign's bob, in ms. */
const SELLER_PULSE = 1000
/** Off-view slack round his feet, in metres (the umbrella's half width and its height). */
const SELLER_REACH_X = 1.3
const SELLER_REACH_Y = 3

/**
 * The wandering seller (game/seller.ts) while he stands or his stall is open: a pulsing gold glow
 * on the ground, a wooden pushcart on two wheels with a stack of coins on it, and a red-and-white
 * striped umbrella on a pole. In the last quarter of his stay (the last 10 s) the glow blinks,
 * so the player sees he is about to go. Calm (reduced motion): no pulse, no blink.
 * Not drawn before he comes or once he is gone. Nothing kept between frames.
 */
function drawSeller(ctx: CanvasRenderingContext2D, camera: Camera, run: Run, calm: boolean): void {
  const seller = run.seller
  if (seller.phase !== 'standing' && seller.phase !== 'open') return
  const view = viewRect(camera)
  const wx = seller.x
  const wy = seller.y
  if (wx + SELLER_REACH_X < view.minX || wx - SELLER_REACH_X > view.maxX) return
  if (wy + 0.5 < view.minY || wy - SELLER_REACH_Y > view.maxY) return
  const scale = camera.scale
  const gx = camera.column.x + camera.column.width / 2 + (wx - camera.centre.x) * scale
  const gy = camera.column.y + camera.column.height / 2 + (wy - camera.centre.y) * scale
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin((run.elapsed / SELLER_PULSE) * Math.PI * 2)
  const leaving = seller.phase === 'standing' && seller.left < run.config.seller.stay / 4
  const shown = !leaving || calm || Math.floor(run.elapsed / (SELLER_PULSE / 2)) % 2 === 0
  ctx.save()
  // The ground glow.
  if (shown) {
    const gr = (1 + 0.25 * pulse) * scale
    const gradient = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr)
    gradient.addColorStop(0, `rgba(${SELLER_GLOW}, ${0.4 + 0.2 * pulse})`)
    gradient.addColorStop(1, `rgba(${SELLER_GLOW}, 0)`)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.ellipse(gx, gy, gr, gr * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const ink = Math.max(1.5, 0.04 * scale)
  ctx.lineWidth = ink
  ctx.strokeStyle = SELLER_INK
  ctx.lineJoin = 'round'
  // The pole, behind the cart.
  const poleTop = gy - SELLER_POLE * scale
  ctx.beginPath()
  ctx.moveTo(gx, gy - SELLER_CART_LIFT * scale)
  ctx.lineTo(gx, poleTop)
  ctx.stroke()
  // The cart: a wooden box on two wheels.
  const cw = SELLER_CART_WIDTH * scale
  const ch = SELLER_CART_HEIGHT * scale
  const cx = gx - cw / 2
  const cy = gy - (SELLER_CART_LIFT + SELLER_CART_HEIGHT) * scale
  ctx.fillStyle = SELLER_WOOD
  ctx.beginPath()
  ctx.rect(cx, cy, cw, ch)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = SELLER_WOOD_DARK
  ctx.lineWidth = ink * 0.7
  ctx.beginPath()
  ctx.moveTo(cx + ink, cy + ch / 2)
  ctx.lineTo(cx + cw - ink, cy + ch / 2)
  ctx.stroke()
  ctx.strokeStyle = SELLER_INK
  ctx.lineWidth = ink
  const wr = SELLER_WHEEL * scale
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3a3d4a'
    ctx.beginPath()
    ctx.arc(gx + side * cw * 0.32, gy - wr, wr, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // A stack of coins on the cart.
  const coinW = 0.44 * scale
  const coinH = 0.11 * scale
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = SELLER_COIN
    ctx.beginPath()
    ctx.ellipse(gx - cw * 0.18, cy - coinH * (0.6 + k * 1.1), coinW / 2, coinH, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // The umbrella: a striped dome over the pole.
  const sw = SELLER_SHADE_WIDTH * scale
  const sh = SELLER_SHADE_HEIGHT * scale
  const stripes = 6
  for (let k = 0; k < stripes; k++) {
    const a0 = Math.PI + (k / stripes) * Math.PI
    const a1 = Math.PI + ((k + 1) / stripes) * Math.PI
    ctx.fillStyle = SELLER_STRIPES[k % 2]
    ctx.beginPath()
    ctx.moveTo(gx, poleTop + sh * 0.35)
    ctx.ellipse(gx, poleTop + sh * 0.35, sw / 2, sh, 0, a0, a1)
    ctx.closePath()
    ctx.fill()
  }
  ctx.beginPath()
  ctx.ellipse(gx, poleTop + sh * 0.35, sw / 2, sh, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}
