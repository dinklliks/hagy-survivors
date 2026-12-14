// Every tuning number in one place, so balancing the game is edits here.
// All times are in ms, all distances in metres. Later tasks add their numbers to this file.

import type {
  BallMoveTuning,
  BeatMoveTuning,
  BossMoves,
  ChantMoveTuning,
  FlareMoveTuning,
  BossSpec,
  CardLevel,
  FlagLevel,
  PenaltyLevel,
  RulebookLevel,
  ConeMoveTuning,
  EnemyKindTuning,
  FanRingMoveTuning,
  FoodLook,
  MarchMoveTuning,
  Ms,
  ObjectKindTuning,
  PlaceId,
  RescueMoveTuning,
  ShoutTuning,
  ShouterKindId,
  SlipperLevel,
  SpinMoveTuning,
  SplitTuning,
  SteamLevel,
  StopwatchLevel,
  StrikeMoveTuning,
  VarLevel,
  Wave,
  WhistleLevel,
} from './types.ts'

// ---------- Frame loop and pause ----------

/** Longest time one frame may advance the run, so a stall or background tab never jumps the clock. */
export const MAX_FRAME_STEP: Ms = 50
/** Resume countdown after a pause (3-2-1). */
export const RESUME_COUNTDOWN: Ms = 3000

// ---------- Simulation ----------

/**
 * One fixed sub-step (1/120 s). Only projectiles move in sub-steps (the crowd moves once per
 * frame), so a 50 ms frame (MAX_FRAME_STEP) runs at most 6 of them.
 */
export const SUBSTEP: Ms = 1000 / 120

// ---------- Camera and canvas ----------

/** World width the play column always shows, in metres; the height follows the screen. */
export const VIEW_WIDTH = 12
/** Width over height of the play column on a window wider than tall (a laptop): 9:16. */
export const COLUMN_ASPECT = 9 / 16
/** Canvas pixels per CSS pixel at most: sharper than 2x costs fill rate on cheap phones for little gain. */
export const MAX_DPR = 2

// ---------- Floor ----------

/**
 * The street's repeating tile, in metres: a 12 m road (two lanes each way) with a pavement and a
 * kerb on each side, so walking sideways crosses a pavement every 16 m. 8 m tall holds two of the
 * centre line's dashes. The world's origin sits on the road's centre line.
 */
export const FLOOR_TILE_WIDTH = 16
export const FLOOR_TILE_HEIGHT = 8

// ---------- Hagy ----------

/** Hagy's top speed at full stick, in m/s: the 12 m view (VIEW_WIDTH) in under 3 s. */
export const HAGY_MAX_SPEED = 4.5
/** m/s² while speeding up toward the stick: full speed in about 0.1 s, so steering feels instant. */
export const HAGY_ACCEL = 40
/** m/s² while slowing down, stopping or turning: a stop in under 0.1 s. */
export const HAGY_DECEL = 60
/** His body's radius on the ground, in metres. */
export const HAGY_RADIUS = 0.45
/**
 * A pull on Hagy (the lifeguard's rescue ring, hagy.ts `pullHagy`): walking against it cancels at
 * most this share of it (his own speed against the pull counts only up to this share of the pull's).
 */
export const HAGY_PULL_HOLD = 0.5
/** Health at the start of a run. */
export const HAGY_MAX_HEALTH = 100
/** After a shouter's touch hurts him, ms in which no touch hurts again (he blinks meanwhile). */
export const HAGY_HURT_PROTECTION: Ms = 500
/** One off-and-on cycle of his blink while protected, in ms. */
export const HURT_BLINK_PERIOD: Ms = 120

// ---------- Hagy's face ----------

/**
 * The level from which his face shows each angrier mood (render/hagy-face.ts): annoyed brows,
 * then a red face, then steam. With a level every 20–25 s early on, about 0:45, 2:00 and 4:00
 * into a run. Hagy Mode shows the rage face at any level.
 */
export const HAGY_MOOD_LEVELS: Readonly<{ annoyed: number; angry: number; furious: number }> = {
  annoyed: 3,
  angry: 6,
  furious: 10,
}

// ---------- Crowd ----------

/** Most shouters alive at once at full quality; lower quality steps pass a smaller cap (ENEMY_CAP_STEPS). */
export const ENEMY_CAP = 300
/**
 * Slots in the enemy pool, allocated once per run and never grown. Above ENEMY_CAP so bosses and
 * the Choir's spat-out groups still find a slot with the regular crowd at the cap.
 */
export const ENEMY_POOL_SIZE = 320

/**
 * The megaphone people's shout (shouts.ts): with Hagy within 4.5 m (and not pressing on him) and
 * its shout ready, it stops, aims at him and shows a cone on the ground for 0.8 s, then shouts:
 * Hagy inside the cone loses 15. One every 5 s at most (the first 5 s after it spawns). The cone
 * is about 50° wide, so a step sideways while it winds up gets him out of it.
 */
export const MEGAPHONE_SHOUT: ShoutTuning = { range: 4.5, arc: 0.9, windup: 800, every: 5000, damage: 15 }
/** The fans' bus going down: 6 fans, evenly round where it fell, 0.7 m out. */
export const BUS_SPLIT: SplitTuning = { kind: 'fan', count: 6, spread: 0.7 }
/**
 * Most splits (buses gone down) waiting for the step to bring out their fans; one step's kills fill
 * it (a Hagy Mode clear of many buses at once), so a bus beyond it leaves no fans.
 */
export const SPLIT_QUEUE_SIZE = 32

/**
 * The crowd's kinds; a kind's place in this list is the number the pool stores. Hagy walks at
 * HAGY_MAX_SPEED (4.5 m/s) with HAGY_MAX_HEALTH (100) health. The wave table (STREET_WAVES)
 * raises the ordinary kinds' health by the minute; a boss always comes with its own.
 */
export const ENEMY_KINDS: readonly EnemyKindTuning[] = [
  /** The basic shouter: slower than Hagy, dies to a card or two. */
  { id: 'kid', radius: 0.35, speed: 1.6, health: 10, damage: 8, xp: 1, boss: false },
  /** Fast and weak: nearly Hagy's speed, so they catch a careless walk. */
  { id: 'scooter', radius: 0.4, speed: 3.4, health: 6, damage: 6, xp: 1, boss: false },
  /** Slow and tough, worth more; from a few metres off it shouts (MEGAPHONE_SHOUT). */
  { id: 'megaphone', radius: 0.5, speed: 1.1, health: 35, damage: 14, xp: 4, boss: false, shout: MEGAPHONE_SHOUT },
  /**
   * A football fan: never spawned by the table, only out of a fans' bus going down (BUS_SPLIT).
   * Quick and weak, a little wider than a kid (so no card can skip it either).
   */
  { id: 'fan', radius: 0.38, speed: 2.3, health: 8, damage: 7, xp: 1, boss: false },
  /**
   * The fans' bus (from 3:00): huge, slow and tough, a wall to walk around; going down, it splits
   * into a group of fans round where it fell (BUS_SPLIT). Its token is a megaphone person's and a
   * bit; the fans bring the rest.
   */
  { id: 'bus', radius: 0.95, speed: 0.9, health: 110, damage: 18, xp: 5, boss: false, split: BUS_SPLIT },
  /**
   * The mini-boss (2:30, MINI_BOSS_AT): a huge, tough shouter, a little faster than the megaphone
   * people so walking away only buys time. At 2:30 Hagy's weapons deal very roughly 40–60 a
   * second, not all of it at the boss, so the fight lasts about half a minute; Hagy Mode or a
   * "חגי" bubble takes 10% (RAGE_BOSS_SHARE). Its token is worth about a whole level then.
   */
  { id: 'mini-boss', radius: 0.9, speed: 1.35, health: 800, damage: 25, xp: 60, boss: true },
  /**
   * The second mini-boss (5:00, MINI_BOSS_2_AT): bigger, faster and three times as tough, for a
   * Hagy who by then deals very roughly 100–150 a second, so its fight lasts about as long as the
   * first one's. Its token is again about a whole level, and it leaves a chest too.
   */
  { id: 'mini-boss-2', radius: 1.0, speed: 1.5, health: 2400, damage: 30, xp: 110, boss: true },
  /**
   * The Choir (7:00, CHOIR_AT): the crowd merged into one giant chanting head. It only drifts at
   * Hagy (a fifth of his speed), so the danger is its letter rings and the groups it spits, not
   * its touch. By 7:00 Hagy's weapons deal very roughly 150–300 a second, and its body is too big
   * to miss, so the fight lasts about half a minute; Hagy Mode or a "חגי" bubble takes 10%
   * (RAGE_BOSS_SHARE). No token: beating it ends the run.
   */
  { id: 'choir', radius: 2.2, speed: 0.8, health: 6000, damage: 30, xp: 0, boss: true, final: true },
  /**
   * The wedding hall's first mini-boss (2:30, HALL_BOSSES): the uncle who won't stop dancing at
   * Hagy. A little bigger and tougher than the street's first, as slow as a megaphone person, so
   * the second place's first fight lasts a bit longer. Its token is again about a whole level.
   */
  { id: 'uncle', radius: 0.95, speed: 1.2, health: 1000, damage: 25, xp: 65, boss: true },
  /**
   * The wedding hall's second mini-boss (5:00): the DJ, faster than the street's second and a
   * little tougher, so walking away buys less time.
   */
  { id: 'dj', radius: 1.0, speed: 1.65, health: 2700, damage: 30, xp: 120, boss: true },
  /**
   * The army base's first mini-boss (2:30, BASE_BOSSES): the sergeant major, tougher again and a
   * little quicker than the uncle (the third place).
   */
  { id: 'sergeant', radius: 0.95, speed: 1.3, health: 1200, damage: 27, xp: 70, boss: true },
  /** The army base's second mini-boss (5:00): the commander, faster and tougher than the DJ. */
  { id: 'commander', radius: 1.0, speed: 1.75, health: 3000, damage: 32, xp: 130, boss: true },
  /** The beach's first mini-boss (2:30, BEACH_BOSSES): the lifeguard, the quickest first boss. */
  { id: 'lifeguard', radius: 0.95, speed: 1.45, health: 1400, damage: 28, xp: 75, boss: true },
  /**
   * The beach's second mini-boss (5:00): the matkot champion, the fastest and toughest of the
   * mini-bosses (the last place).
   */
  { id: 'matkot', radius: 1.0, speed: 1.85, health: 3300, damage: 33, xp: 140, boss: true },
  /**
   * The other places' final bosses (7:00, in place of The Choir): the bride's mother in the hall,
   * the chief of staff in the base, the beach king on the beach. Each fights with The Choir's
   * numbers and its place's ChoirTuning (the gathering, the rings, the spat groups); only the look
   * is its own.
   */
  { id: 'bride-mother', radius: 2.2, speed: 0.8, health: 6000, damage: 30, xp: 0, boss: true, final: true },
  { id: 'chief', radius: 2.2, speed: 0.8, health: 6000, damage: 30, xp: 0, boss: true, final: true },
  { id: 'beach-king', radius: 2.2, speed: 0.8, health: 6000, damage: 30, xp: 0, boss: true, final: true },
  /**
   * The DJ's speaker stack (DJ_SPEAKERS, boss-moves.ts): no shouter and no boss, a static thing he
   * puts down beside him. It never walks or touches, is worth no XP and no kill, and goes when he
   * does; a few seconds of a 5:00 Hagy's weapons break one.
   */
  { id: 'speaker-stack', radius: 0.55, speed: 0, health: 350, damage: 0, xp: 0, boss: false, fixed: true },
  /**
   * The lifeguard's tower (LIFEGUARD_RESCUE, boss-moves.ts): static like the speakers, put down
   * behind him; while it stands he walks back to it every 20 s to heal. Tougher than a speaker:
   * a 2:30 Hagy's weapons break it in several seconds.
   */
  { id: 'lifeguard-tower', radius: 0.8, speed: 0, health: 600, damage: 0, xp: 0, boss: false, fixed: true },
  /**
   * The hidden stadium's first mini-boss (2:30, STADIUM_BOSSES): the capo who leads the ultras'
   * chants, a step past the lifeguard (the stadium comes after every place).
   */
  { id: 'capo', radius: 0.95, speed: 1.5, health: 1500, damage: 29, xp: 80, boss: true },
  /** The stadium's second mini-boss (5:00): the steward with his flares, past the matkot champion. */
  { id: 'steward', radius: 1.0, speed: 1.9, health: 3600, damage: 34, xp: 150, boss: true },
  /** The stadium's final boss (7:00): the club's owner, with The Choir's numbers like the other finals. */
  { id: 'stadium-boss', radius: 2.2, speed: 0.8, health: 6000, damage: 30, xp: 0, boss: true, final: true },
]

// ---------- Spawning and the crowd's walk ----------

/**
 * The rectangle new shouters appear on, centred on Hagy, in metres: just outside the tallest phone
 * view (12 m across, about 26 m tall on a 19.5:9 screen), so the sim doesn't depend on the screen
 * and nobody pops in on screen.
 */
export const SPAWN_WIDTH = 15
export const SPAWN_HEIGHT = 31
/**
 * A shouter this far outside the spawn rectangle (on either axis) counts as left far behind and is
 * moved to the rectangle's far side, ahead of Hagy. Kept inside the grid's window (GRID_WIDTH x
 * GRID_HEIGHT).
 */
export const STRAGGLER_MARGIN = 6
/**
 * The street's crowd by the minute, rates in ENEMY_KINDS order (kid, scooter, megaphone, fan,
 * bus; fans only come out of a bus, the bosses by STREET_BOSSES, never from here). Kids alone at
 * first, scooter riders from 1:00, megaphone people from 2:00, the fans' bus from 3:00 (one every
 * 25 s, then a little more often), then every minute more of everyone and tougher. Against the XP
 * curve: about 1.8 XP a second in the first minute and 2.1 in the second if Hagy silences what
 * arrives, so the first five levels come 20–25 s apart (tests/xp.test.ts). About 1.8 a second
 * at first fills ENEMY_CAP in under 3 minutes if nothing dies; 4.5 a second by 6:00. The Choir
 * (CHOIR_AT, choir.ts) takes over at 7:00: regular spawns stop.
 */
export const STREET_WAVES: readonly Wave[] = [
  { from: 0, rates: [1.8, 0, 0, 0, 0], health: 1 },
  { from: 60_000, rates: [1.5, 0.6, 0, 0, 0], health: 1 },
  { from: 120_000, rates: [1.5, 0.6, 0.2, 0, 0], health: 1.1 },
  { from: 180_000, rates: [1.8, 0.8, 0.3, 0, 0.04], health: 1.25 },
  { from: 240_000, rates: [2.0, 1.0, 0.4, 0, 0.06], health: 1.4 },
  { from: 300_000, rates: [2.2, 1.2, 0.5, 0, 0.07], health: 1.6 },
  { from: 360_000, rates: [2.5, 1.4, 0.6, 0, 0.09], health: 1.8 },
]
/**
 * The wedding hall's crowd by the minute (same kinds order). No scooters at first and never the
 * fans' bus: kids and the guests (the fans, quick and weak) from the start, the band's singers
 * (megaphone people) from 1:00, kids on scooters from 2:00, everyone a little tougher than on the
 * street (the second place). About 1.8 XP a second in the first minute and 2.2 in the second, as
 * on the street (1.8 and 2.1), so the level pace holds (tests/places.test.ts).
 */
export const HALL_WAVES: readonly Wave[] = [
  { from: 0, rates: [1.2, 0, 0, 0.6, 0], health: 1.15 },
  { from: 60_000, rates: [1.0, 0, 0.15, 0.6, 0], health: 1.2 },
  { from: 120_000, rates: [1.2, 0.5, 0.3, 1.0, 0], health: 1.3 },
  { from: 180_000, rates: [1.4, 0.7, 0.4, 1.1, 0], health: 1.45 },
  { from: 240_000, rates: [1.6, 0.8, 0.5, 1.3, 0], health: 1.65 },
  { from: 300_000, rates: [1.8, 1.0, 0.6, 1.4, 0], health: 1.85 },
  { from: 360_000, rates: [2.0, 1.2, 0.7, 1.6, 0], health: 2.1 },
]
/**
 * The army base's crowd by the minute (same kinds order): recruits (kids) and the officers with
 * megaphones from the start, the jeeps (scooters) from 1:00, the army bus (it splits into soldiers
 * on leave, the fans) from 2:00, a minute earlier than on the street; tougher again than the hall
 * (the third place). About 1.8 XP a second in the first minute and 2.3 in the second, so the level
 * pace holds (tests/places.test.ts).
 */
export const BASE_WAVES: readonly Wave[] = [
  { from: 0, rates: [1.0, 0, 0.2, 0, 0], health: 1.3 },
  { from: 60_000, rates: [1.0, 0.3, 0.25, 0, 0], health: 1.35 },
  { from: 120_000, rates: [1.2, 0.5, 0.3, 0, 0.04], health: 1.45 },
  { from: 180_000, rates: [1.4, 0.6, 0.4, 0, 0.06], health: 1.6 },
  { from: 240_000, rates: [1.6, 0.8, 0.5, 0, 0.07], health: 1.8 },
  { from: 300_000, rates: [1.8, 1.0, 0.6, 0, 0.09], health: 2.0 },
  { from: 360_000, rates: [2.0, 1.2, 0.7, 0, 0.1], health: 2.3 },
]
/**
 * The beach's crowd by the minute (same kinds order): kids and the bike riders (scooters, quick)
 * from the start, the sunbathers (fans) from 1:00, the lifeguards' megaphones from 2:00, never a
 * bus; the toughest crowd (the last place). About 1.8 XP a second in the first minute and 2.2 in
 * the second, so the level pace holds (tests/places.test.ts).
 */
export const BEACH_WAVES: readonly Wave[] = [
  { from: 0, rates: [0.9, 0.9, 0, 0, 0], health: 1.45 },
  { from: 60_000, rates: [0.9, 0.8, 0, 0.5, 0], health: 1.5 },
  { from: 120_000, rates: [1.0, 1.0, 0.25, 0.8, 0], health: 1.6 },
  { from: 180_000, rates: [1.2, 1.2, 0.35, 1.0, 0], health: 1.75 },
  { from: 240_000, rates: [1.4, 1.4, 0.45, 1.2, 0], health: 1.95 },
  { from: 300_000, rates: [1.6, 1.6, 0.55, 1.3, 0], health: 2.2 },
  { from: 360_000, rates: [1.8, 1.8, 0.65, 1.5, 0], health: 2.5 },
]
/**
 * The hidden stadium's crowd by the minute (same kinds order): the ultras (fans, here from the
 * table, not only out of a bus) and kids from the start, the flare-holders (megaphone people: their
 * shout's cone is the flare's smoke) from 1:00, the ultras' buses and scooters from 2:00; tougher
 * than the beach row by row (it comes after every place). About 1.8 XP a second in the first
 * minute and 2.3 in the second, so the level pace holds (tests/places.test.ts).
 */
export const STADIUM_WAVES: readonly Wave[] = [
  { from: 0, rates: [0.8, 0, 0, 1.0, 0], health: 1.52 },
  { from: 60_000, rates: [0.8, 0, 0.12, 1.0, 0], health: 1.57 },
  { from: 120_000, rates: [0.9, 0.3, 0.25, 1.1, 0.04], health: 1.66 },
  { from: 180_000, rates: [1.0, 0.5, 0.35, 1.3, 0.06], health: 1.81 },
  { from: 240_000, rates: [1.2, 0.6, 0.45, 1.5, 0.07], health: 2.0 },
  { from: 300_000, rates: [1.4, 0.8, 0.55, 1.6, 0.09], health: 2.28 },
  { from: 360_000, rates: [1.6, 1.0, 0.65, 1.8, 0.1], health: 2.57 },
]
/** Share of an overlap between two shouters undone per second (soft, so a crowd squeezes but doesn't stack). */
export const CROWD_PUSH_RATE = 8
/**
 * Most neighbours after it in its grid cell a shouter is pushed against per frame, so a packed cell
 * costs a bounded amount (pairs per frame at most this times the live count).
 */
export const CROWD_PUSH_NEIGHBOURS = 12
/**
 * How far a shouter presses into Hagy: it stops walking at the sum of the two radii less this, so a
 * touch test with `<` the sum of radii (task 11) sees everyone pressing on him.
 */
export const ENEMY_TOUCH_OVERLAP = 0.05

// ---------- Bosses ----------

/** When the street's mini-boss arrives: 2:30. */
export const MINI_BOSS_AT: Ms = 150_000
/** When the street's second mini-boss arrives: 5:00. */
export const MINI_BOSS_2_AT: Ms = 300_000
/** When The Choir arrives: 7:00, the run's fixed length. */
export const CHOIR_AT: Ms = 420_000
/**
 * The Choir forms this far straight up the street from Hagy, in metres: in sight on a portrait
 * phone (the top of the crowd round its head, about 8.6 m up, just reaches under the HUD's bottom
 * edge on a 390 x 844 phone, and it drifts down from there), and far enough that its rings have
 * gaps he can slip through by the time they reach him.
 */
export const CHOIR_AHEAD = 4.5
/** The street's bosses in order of arrival: the two mini-bosses, then The Choir. */
export const STREET_BOSSES: readonly BossSpec[] = [
  { kind: 'mini-boss', at: MINI_BOSS_AT },
  { kind: 'mini-boss-2', at: MINI_BOSS_2_AT },
  { kind: 'choir', at: CHOIR_AT, ahead: CHOIR_AHEAD },
]
/** The wedding hall's bosses: the uncle and the DJ at the street's times, then the bride's mother. */
export const HALL_BOSSES: readonly BossSpec[] = [
  { kind: 'uncle', at: MINI_BOSS_AT },
  { kind: 'dj', at: MINI_BOSS_2_AT },
  { kind: 'bride-mother', at: CHOIR_AT, ahead: CHOIR_AHEAD },
]
/** The army base's bosses: the sergeant major and the commander, then the chief of staff. */
export const BASE_BOSSES: readonly BossSpec[] = [
  { kind: 'sergeant', at: MINI_BOSS_AT },
  { kind: 'commander', at: MINI_BOSS_2_AT },
  { kind: 'chief', at: CHOIR_AT, ahead: CHOIR_AHEAD },
]
/** The beach's bosses: the lifeguard and the matkot champion, then the beach king. */
export const BEACH_BOSSES: readonly BossSpec[] = [
  { kind: 'lifeguard', at: MINI_BOSS_AT },
  { kind: 'matkot', at: MINI_BOSS_2_AT },
  { kind: 'beach-king', at: CHOIR_AT, ahead: CHOIR_AHEAD },
]
/** The hidden stadium's bosses: the capo and the steward, then the club's owner. */
export const STADIUM_BOSSES: readonly BossSpec[] = [
  { kind: 'capo', at: MINI_BOSS_AT },
  { kind: 'steward', at: MINI_BOSS_2_AT },
  { kind: 'stadium-boss', at: CHOIR_AT, ahead: CHOIR_AHEAD },
]
/** A boss is announced this long before it arrives (a `bossWarning` event and banner). */
export const BOSS_WARNING: Ms = 3000
/** As drawn: one step of a boss's heavy stomp, in ms (reduced motion: it glides). */
export const BOSS_STEP_PERIOD: Ms = 380
/**
 * ראש הצועקים's twist: a wide shout (7 m, 100°) every 6 s once Hagy is in reach, its red cone on
 * the ground for 1.2 s first, 25 damage inside; then he stands stunned and exposed for 3 s.
 */
export const HEAD_SHOUTER_CONE: ConeMoveTuning = {
  move: 'cone',
  first: 4000,
  every: 6000,
  range: 7,
  arc: (100 * Math.PI) / 180,
  windup: 1200,
  damage: 25,
  stun: 3000,
}
/**
 * יו"ר האוהדים's twist: 8 fans on a ring 2.5 m out, turning 1.2 rad/s, called every 12 s (once
 * the last ring is gone). While any stands he takes half damage; the last one down exposes him 4 s.
 */
export const CHAIRMAN_RING: FanRingMoveTuning = {
  move: 'fan-ring',
  first: 3000,
  every: 12000,
  kind: 'fan',
  count: 8,
  radius: 2.5,
  spin: 1.2,
  exposed: 4000,
}
/**
 * הדוד הרוקד's twist: every 9 s he dances for 3 s in circles 3 m wide, going round at twice his
 * walking speed as he still comes at Hagy (his touch hurts as usual); then he stands dizzy,
 * stunned and exposed, for 2.5 s.
 */
export const UNCLE_SPIN: SpinMoveTuning = {
  move: 'spin',
  first: 4000,
  every: 9000,
  duration: 3000,
  scale: 2,
  width: 3,
  dizzy: 2500,
}
/**
 * הדי-ג׳יי's twist: once Hagy comes within 7 m he puts down 2 speaker stacks (350 health each) 4 m
 * to his sides. Each standing one sends a beat wave every 2.5 s (the first 2.5 s after they go
 * down): a ring growing at 5 m/s out to 6 m, its 0.4 m front costing Hagy 15 as it passes him.
 * Both broken: no more waves (and no weak moment: he is just a plain fight then).
 */
export const DJ_SPEAKERS: BeatMoveTuning = {
  move: 'beat',
  first: 2500,
  every: 2500,
  kind: 'speaker-stack',
  count: 2,
  spread: 4,
  setup: 7,
  reach: 6,
  band: 0.4,
  speed: 5,
  damage: 15,
}
/**
 * הרס״ר's twist: every 10 s, with Hagy within 9 m (in sight), he sends a line of 8 recruits (the
 * place's kids), 1.2 m apart, marching across the street through Hagy's row at 3 m/s (from his
 * side of the street, so about 2.5 s before it reaches Hagy); then he stands alone, stunned and
 * exposed, for 4 s. The recruits are ordinary kids: silenced, each drops its token.
 */
export const SERGEANT_MARCH: MarchMoveTuning = {
  move: 'march',
  first: 3000,
  every: 10000,
  kind: 'kid',
  count: 8,
  gap: 1.2,
  speed: 3,
  range: 9,
  exposed: 4000,
}
/**
 * המג״ד's twist: every 8 s, with Hagy within 9 m, he stands still for 2 s and marks 3 red circles
 * (1.5 m radius) in a row across his line to Hagy, the middle one on Hagy, 3 m apart (touching, so
 * the way out is toward him or away); they blow up 1.5 s later, 30 damage inside.
 */
export const COMMANDER_STRIKE: StrikeMoveTuning = {
  move: 'strike',
  first: 3000,
  every: 8000,
  count: 3,
  radius: 1.5,
  spread: 3,
  fuse: 1500,
  damage: 30,
  stand: 2000,
  range: 9,
}
/**
 * המציל's twist: every 7 s, with Hagy within 8 m, he throws his rescue ring at him (9 m/s, out to
 * 8 m and back); a catch pulls Hagy 3 m toward him over 0.6 s (walking away saves at most half).
 * The first time Hagy comes within 8 m he puts his tower (600 health) down behind him; every 20 s
 * after, if it still stands, he walks back to it (for up to 8 s) and climbs it to heal 15%.
 */
export const LIFEGUARD_RESCUE: RescueMoveTuning = {
  move: 'rescue',
  first: 3000,
  every: 7000,
  range: 8,
  speed: 9,
  size: 0.45,
  pull: 3,
  hold: 600,
  tower: 'lifeguard-tower',
  setup: 8,
  climbEvery: 20000,
  climbFor: 8000,
  heal: 0.15,
}
/**
 * אלוף המטקות's twist: with Hagy within 9 m, he hits a ball at him (6 m/s) that bounces inside a
 * 12 x 20 m box around where he hit it, 20 damage on a touch (once per pass), and after 3 bounces
 * comes back to him; it stuns and exposes him for 2.5 s. The next comes 5 s after it is back.
 */
export const MATKOT_BALL: BallMoveTuning = {
  move: 'ball',
  first: 3000,
  every: 5000,
  range: 9,
  speed: 6,
  width: 12,
  height: 20,
  bounces: 3,
  size: 0.3,
  damage: 20,
  stun: 2500,
}
/**
 * הקאפו's twist: every 10 s, with Hagy within 6 m, he leads a 4 s chant, still walking at him;
 * Hagy within 6 m of him meanwhile walks at 65% of his speed (so the ultras catch up). Then the
 * capo is hoarse, stunned and exposed, for 3 s.
 */
export const CAPO_CHANT: ChantMoveTuning = {
  move: 'chant',
  first: 4000,
  every: 10000,
  range: 6,
  duration: 4000,
  slow: 0.65,
  exposed: 3000,
}
/**
 * How long the chant's slow stays on Hagy after he steps out of it (or it ends), so it fades over
 * a few frames instead of flickering at the edge.
 */
export const CHANT_LINGER: Ms = 250
/**
 * הסדרן's twist: every 11 s, with Hagy within 9 m, he lights a ring of flares 3.2 m round where
 * Hagy stands, with a 70° gap on his own side; they spark for 1.2 s (step out, or stay inside),
 * then burn for 6 s: a touch costs 9 (once per protection window). Lighting it, he stands stunned
 * and exposed for 3.5 s, so the way out through the gap leads to his weak moment.
 */
export const STEWARD_FLARES: FlareMoveTuning = {
  move: 'flares',
  first: 3000,
  every: 11000,
  range: 9,
  radius: 3.2,
  size: 0.35,
  gap: (70 * Math.PI) / 180,
  fuse: 1200,
  burn: 6000,
  damage: 9,
  exposed: 3500,
}
/**
 * The lifeguard reaches his tower (LIFEGUARD_RESCUE's climb) once his body is within this many
 * metres of touching it (the crowd's pushes keep the two just apart).
 */
export const BOSS_CLIMB_REACH = 0.3
/** The mini-bosses' twists by kind (boss-moves.ts; every place's `bosses.moves`). */
export const BOSS_MOVES: BossMoves = {
  'mini-boss': HEAD_SHOUTER_CONE,
  'mini-boss-2': CHAIRMAN_RING,
  uncle: UNCLE_SPIN,
  dj: DJ_SPEAKERS,
  sergeant: SERGEANT_MARCH,
  commander: COMMANDER_STRIKE,
  lifeguard: LIFEGUARD_RESCUE,
  matkot: MATKOT_BALL,
  capo: CAPO_CHANT,
  steward: STEWARD_FLARES,
}
/**
 * The bosses' waves, marks and thrown things in flight at once (boss-moves.ts `BossWaves`): the
 * DJ's beat waves (two speakers, a wave each every 2.5 s, each about 1.2 s long, so 2 at once),
 * the commander's strike circles (3 at a time, each about 1.8 s long, every 8 s), the lifeguard's
 * ring or the matkot champion's ball (one each), the steward's flare ring (one, 7.2 s, every 11 s),
 * with room to spare.
 */
export const BOSS_WAVE_POOL = 8
/**
 * ms a strike circle (boss-moves.ts) stays after it blows up, so the scene can show the blast; it
 * hurts only at the moment it goes off.
 */
export const BOSS_MARK_BLAST: Ms = 300
/**
 * A boss guarded by its ring (its pool slot's `guardedBy`, a twist's guard ring standing): the
 * weapons' hits do this share of their damage.
 */
export const GUARDED_SCALE = 0.5
/**
 * A boss's weak moment (its pool slot's `vulnerable`, set by a twist): the weapons' hits do this
 * many times their damage (a critical hit's doubling comes on top). Hagy Mode's chunk doesn't.
 */
export const VULNERABLE_SCALE = 2

// ---------- Extra time ----------
// The endless mode of a place already won (places.ts `extraConfig`): no Choir. Past the place's
// last row (6:00) its table keeps rising: a new row every EXTRA_WAVE_EVERY, each with the last
// row's rates times EXTRA_RATE_GROWTH once more (never above EXTRA_RATE_MAX times them; the cap on
// the crowd bites first anyway) and EXTRA_HEALTH_STEP more health. Health is what keeps it from
// being endless: with "נשימה שנייה" at its top (1.5 health a second) and no cap on time, only a
// crowd that takes longer and longer to silence brings him down. The place's two mini-bosses keep
// coming: the pair again every EXTRA_BOSS_REPEAT (the street's at 2:30, 5:00, 7:30, 10:00, ...),
// each leaving its chest. Placeholders for the checkpoint's tuning.

/** A new row of the crowd's table this often once the place's own rows run out, in ms. */
export const EXTRA_WAVE_EVERY: Ms = 60_000
/** Each new row's rates are the last row's times this once more per row. */
export const EXTRA_RATE_GROWTH = 1.08
/** ... but never above the last row's times this. */
export const EXTRA_RATE_MAX = 2
/** Each new row's health scale is this much above the one before. */
export const EXTRA_HEALTH_STEP = 0.3
/** The place's mini-bosses come again, in the same order, this long after their last time, in ms. */
export const EXTRA_BOSS_REPEAT: Ms = 300_000

// ---------- The daily game (daily.ts) ----------
// One game a day, the same for everyone: the day's key (the local date) sets the run's seed, its
// place and one twist. The twists' numbers, each a change on top of the place's base config.

/** Mixed into the day's seed for the stream that draws its place and twist (apart from the run's own streams, which the same seed feeds). */
export const DAILY_SEED_MIX = 0x165667b1
/** `fast-crowd`: the crowd (not the bosses) walks this many times faster... */
export const DAILY_FAST_CROWD_SPEED = 2
/** ...and the levels need this many times less XP (twice the "שקט"). */
export const DAILY_FAST_CROWD_XP = 2
/**
 * `rage-full`: the rage meter starts at this: just under full (it shows hot), so Hagy Mode goes off
 * at the first handful of kills, about 7-15 s in with a crowd to clear, not on the empty first step.
 */
export const DAILY_RAGE_START = 0.95
/** `glass`: Hagy's max health times this... */
export const DAILY_GLASS_HEALTH = 0.5
/** ...and the levels need this many times less XP. */
export const DAILY_GLASS_XP = 2
/** `swarm`: the crowd's spawn rates times this... */
export const DAILY_SWARM_SPAWNS = 1.5
/** ...and its health times this (the bosses' is kept). */
export const DAILY_SWARM_HEALTH = 0.7
/** `magnet`: the "שקט" tokens' pickup radius times this. */
export const DAILY_MAGNET_PICKUP = 3
/** `heavy`: Hagy's top speed times this... */
export const DAILY_HEAVY_SPEED = 0.85
/** ...and every weapon's damage times this. */
export const DAILY_HEAVY_DAMAGE = 1.3
/** `feast`: food heals this many times more... */
export const DAILY_FEAST_HEAL = 2
/** ...and a broken object's replacement comes this many times sooner. */
export const DAILY_FEAST_RESPAWN = 2
/** `lone-wolf`: the most weapons Hagy holds (the starting weapon alone). */
export const DAILY_LONE_WOLF_WEAPONS = 1
/** `early-bosses`: every boss (the final one too) comes this much earlier, in ms. */
export const DAILY_EARLY_BOSSES: Ms = 30_000

// ---------- Playable characters (characters.ts) ----------
// Who walks the street instead of Hagy: each changes a few of the run's numbers (scales on top of
// the place's and the shop's) and has a weapon of his own. Hagy himself changes nothing.

/** הקוון: Hagy's top speed times this... */
export const LINESMAN_SPEED = 1.2
/** ...and his max health times this. */
export const LINESMAN_HEALTH = 0.75
/** השופט הרביעי: the "שקט" tokens' pickup radius times this. */
export const FOURTH_PICKUP = 1.6
/** שופט ה-VAR: the rage meter starts at this (0..1). */
export const VAR_REF_START_RAGE = 0.5

// ---------- Place levels (levels.ts) ----------
// After a place is won (level 0, the base), it can be played again at levels 1–5. Each level adds
// its effect on top of the ones below it (level 3 has levels 1 and 2's too).

/** The highest level a place has. */
export const MAX_PLACE_LEVEL = 5
/** Level 1: every row's crowd health times this. */
export const LEVEL_CROWD_HEALTH = 1.3
/** Level 2: the mini-bosses' health times this... */
export const LEVEL_MINI_BOSS_HEALTH = 1.4
/** ...and their speed times this. */
export const LEVEL_MINI_BOSS_SPEED = 1.15
/** Level 3: the objects' food weight (its share of a broken object's drop) times this. */
export const LEVEL_FOOD = 0.5
/** Level 4: the final boss's speed times this... */
export const LEVEL_FINAL_SPEED = 1.3
/** ...and its rings come this many times as often. */
export const LEVEL_FINAL_RINGS = 1.2
/** Level 5: every walking shouter's (not a boss's) speed times this. */
export const LEVEL_CROWD_SPEED = 1.2
/** Each level pays this many percent more than the base (level 3: +60%), found coins included (progress/economy.ts). */
export const LEVEL_PAY_PERCENT = 20
/** The secret stadium opens once every place that opens in order has been won at this level or higher (progress/unlocks.ts). */
export const STADIUM_LEVEL = 3

// ---------- Events during the run (events.ts) ----------

/**
 * Mixed into the run's seed for the events' own stream (`seed ^ EVENT_SEED_MIX`): the elites'
 * draws, so they never shift the crowd, the cards or the chests.
 */
export const EVENT_SEED_MIX = 0x7feb352d
/** No shouter is made elite before this much run time, in ms. */
export const ELITE_FROM: Ms = 60_000
/** From then on, each new shouter of the crowd (not a boss, and not while a boss is up) is elite with this chance. */
export const ELITE_CHANCE = 1 / 60
/** An elite's health is its row's times this. */
export const ELITE_HEALTH = 8
/** Most elites gone down in a step whose small chest waits to be laid; past it, the rest leave none. */
export const ELITE_QUEUE_SIZE = 16

// ---------- The VAR shrine ----------
// Once a run, at a time drawn at the run's start, a VAR screen appears near Hagy (events.ts).
// Touching it doubles the crowd's spawns for a while; surviving that opens a chest with its reel.

/** The shrine's time is drawn between these run times, in ms (3:00 and 6:00). */
export const SHRINE_FROM: Ms = 180_000
export const SHRINE_TO: Ms = 360_000
/** How long the doubled crowd lasts once Hagy touches it, in ms. */
export const SHRINE_DURATION: Ms = 30_000
/** The crowd's spawn rates are times this while it runs. */
export const SHRINE_SPAWN_SCALE = 2
/** It appears this far from Hagy, in metres. */
export const SHRINE_DISTANCE = 6
/** Hagy touches it once his centre is within his body's radius plus this of its foot, in metres. */
export const SHRINE_REACH = 0.6

// ---------- The wandering seller ----------
// Once a run, at about 4:00 (right after a boss fight going on then), a seller stands near Hagy
// (seller.ts). Walking into him holds the run: he sells cards for the coins the run has earned.

/** He appears from this run time on, as soon as no boss is up or announced, in ms. */
export const SELLER_AT: Ms = 240_000
/** He leaves after standing this long (run time), in ms, or at once when a boss fight starts. */
export const SELLER_STAY: Ms = 40_000
/** He appears this far from Hagy, in metres. */
export const SELLER_DISTANCE = 6
/** Hagy walks into him once his centre is within his body's radius plus this of the seller's feet, in metres. */
export const SELLER_REACH = 0.6
/** Cards on his stall: drawn from the real level-up choices, the health card filling what's left. */
export const SELLER_CARDS = 3
/** His prices, in coins: a new weapon or passive, the next level of one Hagy holds, the health card. */
export const SELLER_PRICES = { new: 40, level: 25, health: 15 } as const

// ---------- The Choir ----------
// At CHOIR_AT regular spawns stop and every shouter left on the street flies into The Choir
// (choir.ts). It drifts at Hagy, chants rings of letters and spits small groups of shouters.

/**
 * The letters its rings spell, one per letter, right to left across the top of each ring (the
 * game's chant; not a placeholder name).
 */
export const CHOIR_CHANT = 'חאגאי'
/** The crowd flies in and the head forms for this long: no rings and no spitting yet. */
export const CHOIR_GATHER: Ms = 1600
/** A ring of letters every this long once it has formed (the first right then). */
export const CHOIR_RING_EVERY: Ms = 2600
/**
 * Letters per ring, evenly round it (the chant three times). Two letters' centres must be more
 * than 1.6 m apart (two letter radii and Hagy's body) for him to slip between: about 4 m out from
 * its centre. Each ring is turned half a gap from the last, so standing in one gap doesn't work.
 */
export const CHOIR_RING_LETTERS = 15
/** m/s outward: slow, a third of Hagy's top speed, so a ring can be read and walked through. */
export const CHOIR_LETTER_SPEED = 3
/** A letter's hit radius on the ground, in metres (drawn about 1 m tall). */
export const CHOIR_LETTER_RADIUS = 0.35
/** Health a letter costs Hagy (then his usual protection); it bursts on him either way. */
export const CHOIR_LETTER_DAMAGE = 12
/** A letter is gone after this long (about 13.5 m out at CHOIR_LETTER_SPEED, past the view's sides). */
export const CHOIR_LETTER_LIFE: Ms = 4500
/** A ring starts at this share of its body's radius, so the letters come out of the head. */
export const CHOIR_RING_START = 0.8
/** Slots in the letter pool (two rings live at once at most); a letter with no free slot is dropped. */
export const CHOIR_LETTER_POOL = 64
/** A group of shouters spat out every this long once it has formed (the first half that after the first ring). */
export const CHOIR_SPIT_EVERY: Ms = 4500
/** Shouters per group, in a short line across its mouth toward Hagy. */
export const CHOIR_SPIT_GROUP = 5
/** Metres between two shouters of a group. */
export const CHOIR_SPIT_SPREAD = 0.8
/** The groups' kinds, in turn (each with the last row's health, like the crowd at 6:00). */
export const CHOIR_SPIT_KINDS: readonly ShouterKindId[] = ['kid', 'scooter', 'kid', 'megaphone']
/**
 * The wedding hall's twist on The Choir, the hora: its rings come much faster but thinner (fewer
 * letters, so wider gaps, a little slower), so the fight is a rhythm of steps through ring after
 * ring; and it spits bigger groups of guests (fans) more often, like a circle dance closing in.
 * At 10 letters about 2.7 m out the gaps already pass Hagy (CHOIR_RING_LETTERS' rule). Three rings
 * live at once at most (life / every), 30 letters, inside CHOIR_LETTER_POOL.
 */
export const HALL_CHOIR_RING_EVERY: Ms = 1600
export const HALL_CHOIR_RING_LETTERS = 10
export const HALL_CHOIR_LETTER_SPEED = 2.6
export const HALL_CHOIR_SPIT_EVERY: Ms = 3600
export const HALL_CHOIR_SPIT_GROUP = 7
export const HALL_CHOIR_SPIT_KINDS: readonly ShouterKindId[] = ['fan', 'fan', 'kid', 'megaphone']
/**
 * The army base's twist on The Choir, the drill: full rings (the street's 15 letters) marching out
 * fast, at a steady beat further apart, so each ring is a wall to find the gap in quickly; and it
 * spits tight squads led by megaphone officers. Two rings live at once at most (life / every), 30
 * letters. A letter's life is shorter, so it still ends about 13.5 m out.
 */
export const BASE_CHOIR_RING_EVERY: Ms = 3000
export const BASE_CHOIR_RING_LETTERS = 15
export const BASE_CHOIR_LETTER_SPEED = 3.8
export const BASE_CHOIR_LETTER_LIFE: Ms = 3600
export const BASE_CHOIR_SPIT_EVERY: Ms = 4000
export const BASE_CHOIR_SPIT_GROUP = 6
export const BASE_CHOIR_SPIT_SPREAD = 0.6
export const BASE_CHOIR_SPIT_KINDS: readonly ShouterKindId[] = ['megaphone', 'kid', 'kid', 'megaphone']
/**
 * The beach's twist on The Choir, the waves: a steady stream of thin, slow rings (5 letters each,
 * every 0.8 s, each turned half a gap from the last), rolling out like waves to step between; and
 * it spits groups of bike riders and sunbathers. A letter lives longer, so it still ends about
 * 13.6 m out; nine rings live at once at most, 45 letters, inside CHOIR_LETTER_POOL.
 */
export const BEACH_CHOIR_RING_EVERY: Ms = 800
export const BEACH_CHOIR_RING_LETTERS = 5
export const BEACH_CHOIR_LETTER_SPEED = 2
export const BEACH_CHOIR_LETTER_LIFE: Ms = 6800
export const BEACH_CHOIR_SPIT_EVERY: Ms = 4000
export const BEACH_CHOIR_SPIT_GROUP = 6
export const BEACH_CHOIR_SPIT_KINDS: readonly ShouterKindId[] = ['scooter', 'fan', 'kid', 'fan']
/**
 * The stadium's final's twist (the stands' wave): rings a little thinner than the street's coming
 * a little more often, a little faster, and the biggest groups, of ultras and flare-holders.
 */
export const STADIUM_CHOIR_RING_EVERY: Ms = 2000
export const STADIUM_CHOIR_RING_LETTERS = 10
export const STADIUM_CHOIR_LETTER_SPEED = 3.3
export const STADIUM_CHOIR_SPIT_EVERY: Ms = 3200
export const STADIUM_CHOIR_SPIT_GROUP = 8
export const STADIUM_CHOIR_SPIT_KINDS: readonly ShouterKindId[] = ['fan', 'fan', 'megaphone', 'fan']
/** As drawn: one beat of its chant (the mouth opening and closing, the crowd round it bobbing); calm: still. */
export const CHOIR_CHANT_PERIOD: Ms = 640
/** As drawn: its mouth stays wide open this long after each ring (the shout). */
export const CHOIR_SHOUT: Ms = 450

// ---------- Spatial grid ----------

/**
 * The grid that hits and neighbour pushes query, rebuilt once per frame over a window centred on
 * Hagy. The window covers the spawn rectangle (15 x 31 m) with room to spare; a shouter outside it
 * goes into the nearest edge cell, so queries stay correct, only slower out there.
 */
export const GRID_CELL = 2
export const GRID_WIDTH = 32
export const GRID_HEIGHT = 48

// ---------- Hits and kills ----------

/** ms a shouter shows its white hit-flash frame after any damage. */
export const ENEMY_HIT_FLASH: Ms = 90
/**
 * Most kill places a step reports for effects (the `kills` event); the count is always the full
 * number. A Hagy Mode clear of 300 shouters still reports 300, with this many places.
 */
export const KILL_PLACES_MAX = 24
/** Share of the weapons' hits on a live shouter that are critical (the base of `RunStats.critChance`). */
export const CRIT_CHANCE = 0.05
/** A critical hit's damage is the hit's times this. */
export const CRIT_SCALE = 2
/** Mixed into the run's seed for the critical hits' own stream (`seed ^ CRIT_SEED_MIX`). */
export const CRIT_SEED_MIX = 0xc2b2ae35
/**
 * Mixed into the run's seed for the crowd's spawns' own stream (`seed ^ CROWD_SEED_MIX`), so the
 * cards picked never shift the crowd: one seed spawns the same crowd whatever is chosen.
 */
export const CROWD_SEED_MIX = 0x27d4eb2f
/**
 * Most hits a step lists for the damage numbers (the `hits` event). When the list is full, a new
 * hit takes the place of the smallest one if it is bigger.
 */
export const HIT_LOG_SIZE = 64

// ---------- Weapons ----------

/** Levels every weapon has (level 1 is what you get with it). */
export const WEAPON_LEVELS = 5
/** Slots in the projectile pool, allocated once per run; a throw with no free slot drops its card. */
export const PROJECTILE_POOL_SIZE = 128
/**
 * Most shouters one projectile remembers having hit, so a piercing card hits each one once. A card
 * hits at most `pierce + 1` shouters, so `pierce` is held below this.
 */
export const PROJECTILE_HIT_MEMORY = 6

// ---------- The yellow card ----------

/**
 * The yellow card's 5 levels. A kid (health 10) goes down to one card from level 1, a megaphone
 * person (35) to four. The pocket passive (POCKET_CARDS) adds cards per throw on top of `count`.
 */
export const CARD_LEVELS: readonly CardLevel[] = [
  { damage: 10, cooldown: 800, count: 1, pierce: 0, speed: 12, range: 10 },
  { damage: 12, cooldown: 750, count: 1, pierce: 1, speed: 12, range: 10 },
  { damage: 12, cooldown: 700, count: 2, pierce: 1, speed: 13, range: 11 },
  { damage: 16, cooldown: 650, count: 2, pierce: 2, speed: 13, range: 11 },
  { damage: 18, cooldown: 550, count: 3, pierce: 2, speed: 14, range: 12 },
]
/** A card is thrown only at a shouter this close to Hagy, in metres (about the view's half-height on a phone). */
export const CARD_TARGET_RANGE = 9
/** Radians between two cards of one throw, fanned around the aim. */
export const CARD_SPREAD = 0.22
/** A card's hit radius on the ground, in metres (a hit: closer than this plus the shouter's radius). */
export const CARD_RADIUS = 0.3
/** ms for one full turn of a flying card as drawn (reduced motion: no spin, it flies edge first). */
export const CARD_SPIN_PERIOD: Ms = 320

// ---------- The whistle ----------

/**
 * The whistle's 5 levels: a ring wave that grows from where Hagy blew it to `radius` and hits each
 * shouter it reaches once. Slow to come back, but it hits everyone around him at once. The lungs
 * passive (LUNGS_RADIUS) makes `radius` bigger.
 */
export const WHISTLE_LEVELS: readonly WhistleLevel[] = [
  { damage: 8, cooldown: 2400, radius: 3.0, speed: 8 },
  { damage: 10, cooldown: 2200, radius: 3.3, speed: 8.5 },
  { damage: 12, cooldown: 2000, radius: 3.6, speed: 9 },
  { damage: 14, cooldown: 1800, radius: 4.0, speed: 9.5 },
  { damage: 18, cooldown: 1500, radius: 4.5, speed: 10 },
]
/**
 * The ring's thickness as a hit, in metres: a shouter whose body overlaps the band from the front
 * back this far is hit. Thick enough that neither the front (up to 0.5 m a 50 ms frame) nor a
 * shouter walking in (0.17 m) can jump over it.
 */
export const WHISTLE_BAND = 0.6
/**
 * Rings growing at once at most (a blow with none free waits for one; an extra ring from the
 * "amount" passive with none free is dropped). Room for two blows of 1 + AMOUNT_EXTRA's top.
 */
export const WHISTLE_WAVE_POOL = 8
/** With the "amount" passive, each extra ring starts this long after the one before it, from the same spot. */
export const WHISTLE_ECHO_GAP: Ms = 250

// ---------- Steam ----------

/**
 * The steam aura's 5 levels: every `cooldown` ms, every shouter whose body reaches into `radius`
 * around Hagy loses `damage`. Weak per tick, but it never misses what presses on him. The lungs
 * passive (LUNGS_RADIUS) makes `radius` bigger.
 */
export const STEAM_LEVELS: readonly SteamLevel[] = [
  { damage: 3, cooldown: 500, radius: 1.5 },
  { damage: 4, cooldown: 480, radius: 1.65 },
  { damage: 5, cooldown: 450, radius: 1.8 },
  { damage: 6, cooldown: 420, radius: 2.0 },
  { damage: 8, cooldown: 380, radius: 2.2 },
]
/** One slow turn of the aura's puffy rim as drawn, in ms (reduced motion: it stands still). */
export const STEAM_SPIN_PERIOD: Ms = 9000
/** After a tick the aura's rim swells and fades back over this long, as drawn (reduced motion: no swell). */
export const STEAM_PULSE: Ms = 220

// ---------- Mom's slipper ----------

/**
 * The slipper's 5 levels: thrown along Hagy's facing, it flies `range` out, turns and flies back to
 * him, hitting up to `pierce + 1` shouters on each leg (so one shouter can be hit going and coming).
 */
export const SLIPPER_LEVELS: readonly SlipperLevel[] = [
  { damage: 14, cooldown: 1700, count: 1, pierce: 2, speed: 9, range: 4.5 },
  { damage: 16, cooldown: 1600, count: 1, pierce: 2, speed: 9.5, range: 5 },
  { damage: 20, cooldown: 1500, count: 1, pierce: 3, speed: 10, range: 5 },
  { damage: 22, cooldown: 1400, count: 2, pierce: 3, speed: 10.5, range: 5.5 },
  { damage: 26, cooldown: 1250, count: 2, pierce: 4, speed: 11, range: 6 },
]
/** A slipper's hit radius on the ground, in metres. */
export const SLIPPER_RADIUS = 0.35
/** It's thrown only while some shouter is this close to Hagy, in metres (else it waits, ready). */
export const SLIPPER_TARGET_RANGE = 7
/**
 * The longest a slipper flies, out and back, in ms. It returns faster than Hagy walks, so it always
 * gets back sooner; this only bounds a slot's life.
 */
export const SLIPPER_MAX_FLIGHT: Ms = 4000
/** ms for one full turn of a flying slipper as drawn (reduced motion: no spin, toe first). */
export const SLIPPER_SPIN_PERIOD: Ms = 260

// ---------- The VAR beam ----------

/**
 * The VAR beam's 5 levels: a line from Hagy, `length` long, that sweeps `arc` radians across the
 * nearest shouter within `length` in `sweep` ms, hitting each shouter its line passes once a sweep.
 * Each sweep turns the other way from the last. Slow to come back, but it cuts a slice of crowd.
 */
export const VAR_LEVELS: readonly VarLevel[] = [
  { damage: 14, cooldown: 2600, length: 5, arc: 1.2, sweep: 450 },
  { damage: 16, cooldown: 2400, length: 5.5, arc: 1.3, sweep: 450 },
  { damage: 20, cooldown: 2200, length: 6, arc: 1.45, sweep: 500 },
  { damage: 24, cooldown: 2000, length: 6.5, arc: 1.6, sweep: 500 },
  { damage: 30, cooldown: 1700, length: 7, arc: 1.8, sweep: 550 },
]
/** The beam's width as a hit, in metres (a shouter whose body touches the line's strip is hit). */
export const VAR_BEAM_WIDTH = 0.5

// ---------- The offside flag ----------

/**
 * The offside flag's 5 levels: every `cooldown` ms (while a shouter is within FLAG_TARGET_RANGE) it
 * plants a line `length` metres long across Hagy's facing, FLAG_AHEAD metres in front of him, for
 * `life` ms. No shouter but a boss can cross it, and every FLAG_TICK ms whoever touches it loses
 * `damage`. Weak per tick, but a crowd pressed against the line takes it together.
 */
export const FLAG_LEVELS: readonly FlagLevel[] = [
  { damage: 4, cooldown: 4000, length: 3.5, life: 2800 },
  { damage: 5, cooldown: 3800, length: 4, life: 3100 },
  { damage: 6, cooldown: 3600, length: 4.5, life: 3400 },
  { damage: 8, cooldown: 3400, length: 5, life: 3700 },
  { damage: 10, cooldown: 3000, length: 5.5, life: 4000 },
]
/** How far ahead of Hagy's centre a line's middle is planted, in metres. */
export const FLAG_AHEAD = 2.5
/**
 * Half the line's thickness as a wall, in metres: a shouter's body is held this far off the line
 * (its centre at its radius plus this). Nothing walks or is pushed further than a body's width in
 * one sub-step, so no shouter can step over it.
 */
export const FLAG_BAND = 0.1
/** A body this close to the wall (or closer) touches the line and is hurt on its tick, in metres. */
export const FLAG_TOUCH = 0.15
/** ms between two of a line's touch ticks (the first comes as it is planted). */
export const FLAG_TICK: Ms = 400
/** It plants only while some shouter is this close to Hagy, in metres (else it waits, ready). */
export const FLAG_TARGET_RANGE = 8
/**
 * Lines standing at once at most; a plant with none free takes the place of the line closest to
 * its end. Room for "קו נבדל"'s 2 lines from 1 + AMOUNT_EXTRA's top spots, several plants deep.
 */
export const FLAG_LINE_POOL = 32

// ---------- The penalty spot ----------

/**
 * The penalty spot's 5 levels: every `cooldown` ms it drops a trap where Hagy stands (whether or
 * not a shouter is near), lying still for `life` ms; at most `count` lie at once (a drop past that
 * takes the oldest away). The first shouter to step on one takes `damage`, and so do `pierce` more
 * after it; then it's gone. The crowd walks at Hagy, so the traps he leaves behind him as he walks
 * are where it steps.
 */
export const PENALTY_LEVELS: readonly PenaltyLevel[] = [
  { damage: 18, cooldown: 1400, count: 2, pierce: 0, life: 7000 },
  { damage: 22, cooldown: 1300, count: 3, pierce: 0, life: 7500 },
  { damage: 26, cooldown: 1200, count: 3, pierce: 1, life: 8000 },
  { damage: 32, cooldown: 1100, count: 4, pierce: 1, life: 8500 },
  { damage: 40, cooldown: 950, count: 5, pierce: 2, life: 9000 },
]
/** A trap's size on the ground, in metres: a body overlapping it (centres closer than the two radii) steps on it. */
export const PENALTY_RADIUS = 0.4
/**
 * Shouters one trap remembers having hit (it hits each once): more than the top level's pierce + 1,
 * so a trap never forgets one it hit.
 */
export const PENALTY_HIT_MEMORY = 4
/**
 * Trap slots, allocated once per run: room for the top level's count with the "amount" passive's
 * top extra, and the "פנדל!" bursts still showing.
 */
export const PENALTY_TRAP_POOL = 16

// ---------- The stopwatch ----------

/**
 * The stopwatch's 5 levels: every `cooldown` ms (once a shouter is within reach: it waits, ready,
 * like steam) a pulse round Hagy freezes every shouter whose body reaches into `radius` for
 * `freeze` ms: it stands still (the pool's `stun`) and holds its shout, but still hurts on touch.
 * Bosses aren't frozen, only slowed (SLOWED_SPEED) for the same time. The plain stopwatch hurts
 * nobody (damage 0): it buys room, the other weapons do the silencing.
 */
export const STOPWATCH_LEVELS: readonly StopwatchLevel[] = [
  { damage: 0, cooldown: 4200, radius: 3.0, freeze: 1000 },
  { damage: 0, cooldown: 4000, radius: 3.3, freeze: 1200 },
  { damage: 0, cooldown: 3800, radius: 3.6, freeze: 1400 },
  { damage: 0, cooldown: 3500, radius: 4.0, freeze: 1600 },
  { damage: 0, cooldown: 3200, radius: 4.5, freeze: 1900 },
]
/** ms between one pulse of a use and the next (the "amount" passive's extra pulses), round Hagy where he is then. */
export const STOPWATCH_PULSE_GAP: Ms = 500

// ---------- The rulebook ----------

/**
 * The rulebook's 5 levels: every `cooldown` ms (once a shouter is within RULEBOOK_TARGET_RANGE: it
 * waits, ready, like the flag) `count` books circle Hagy at `radius` for `orbit` ms, evenly spaced,
 * and every body a book passes takes `damage` (each body at most once per RULEBOOK_REHIT ms, whichever
 * book). Below the top level the orbit ends a little before the next use (the duration passive
 * closes that gap); at the top it lasts the whole cooldown, so the books never stop.
 */
export const RULEBOOK_LEVELS: readonly RulebookLevel[] = [
  { damage: 10, cooldown: 4500, count: 1, radius: 1.8, orbit: 3000 },
  { damage: 12, cooldown: 4300, count: 2, radius: 1.9, orbit: 3100 },
  { damage: 14, cooldown: 4100, count: 2, radius: 2.05, orbit: 3200 },
  { damage: 17, cooldown: 3900, count: 3, radius: 2.2, orbit: 3300 },
  { damage: 21, cooldown: 3600, count: 4, radius: 2.4, orbit: 3600 },
]
/** rad/s the books turn round Hagy (positive: clockwise on screen, +x toward +y): about one turn in 2 s. */
export const RULEBOOK_SPIN = 3.2
/** A book's hit radius, in metres: a body overlapping it (centres closer than the two radii) is hit. */
export const RULEBOOK_BOOK_RADIUS = 0.35
/** ms before the books can hit the same body again. */
export const RULEBOOK_REHIT: Ms = 600
/** It starts an orbit only while some shouter is this close to Hagy, in metres (else it waits, ready). */
export const RULEBOOK_TARGET_RANGE = 5

// ---------- Evolutions ----------
// A weapon at its top level whose partner passive he holds is offered its evolved form (offers.ts).
// The evolved form keeps the weapon's top level for what isn't listed here, read through
// `run.stats`, so the passives still feed it.

/**
 * The red card (yellow card + pocket): thrown like the top yellow card (its `count` with the
 * pocket's extra cards, its cooldown and range), but harder and faster, and after each hit it
 * turns and homes on the nearest shouter it hasn't hit within RED_CARD_BOUNCE_RANGE, up to
 * RED_CARD_BOUNCES times (so it hits `bounces + 1` shouters; held below PROJECTILE_HIT_MEMORY).
 */
export const RED_CARD_DAMAGE = 24
/** m/s. */
export const RED_CARD_SPEED = 15
export const RED_CARD_BOUNCES = 4
/** A bounce looks for its next shouter this far from where the card hit, in metres. */
export const RED_CARD_BOUNCE_RANGE = 5
/**
 * "שריקת סיום" (whistle + lungs): a ring like the top whistle's, but wider (its radius, lungs
 * included, times FINAL_WHISTLE_RADIUS_SCALE, and a thicker band), harder, faster to come back,
 * and every shouter it hits is carried on its front, pushed out up to FINAL_WHISTLE_PUSH metres.
 */
export const FINAL_WHISTLE_DAMAGE = 28
export const FINAL_WHISTLE_COOLDOWN: Ms = 1300
export const FINAL_WHISTLE_RADIUS_SCALE = 1.3
/** m/s the ring grows at. */
export const FINAL_WHISTLE_SPEED = 11
/**
 * The ring's thickness as a hit, in metres: more than its front moves in a 50 ms frame (0.55 m)
 * plus a scooter walking in (0.17 m), so a pushed shouter stays on the front frame after frame.
 */
export const FINAL_WHISTLE_BAND = 1.0
/** The most one ring pushes one shouter back, in metres. */
export const FINAL_WHISTLE_PUSH = 2.5
/**
 * The sauna (steam + hot blood): the aura of the top steam level (lungs included) times
 * SAUNA_RADIUS_SCALE, ticking harder and more often, and every shouter its tick reaches walks
 * slowed (SLOWED_SPEED) for SAUNA_SLOW ms after it: a tick comes sooner than that, so a shouter
 * standing in the heat stays slowed and keeps it for a moment after stepping out. Bosses are
 * scalded but never slowed (the boss fight stays a fight, as with "שריקת סיום"'s push).
 */
export const SAUNA_DAMAGE = 12
export const SAUNA_COOLDOWN: Ms = 340
export const SAUNA_RADIUS_SCALE = 1.45
export const SAUNA_SLOW: Ms = 600
/**
 * The slipper storm (slipper + legs): SLIPPER_STORM_COUNT big slippers thrown at once evenly all
 * round Hagy (the first along his facing), each curling SLIPPER_STORM_TURN radians a second on its
 * way out, so the ring whirls, then flying straight back to him like any slipper. Its pierce, range
 * and cooldown are the top slipper level's.
 */
export const SLIPPER_STORM_COUNT = 6
export const SLIPPER_STORM_DAMAGE = 34
/** m/s, out and back. */
export const SLIPPER_STORM_SPEED = 12
/** rad/s its flight turns by on the way out (positive: clockwise on screen, +x toward +y). */
export const SLIPPER_STORM_TURN = 2.4
/** A storm slipper's hit radius, in metres (bigger than a slipper's). */
export const SLIPPER_STORM_RADIUS = 0.45
/**
 * "VAR מכל הזוויות" (VAR + sharp eye): ALL_ANGLES_LINES beams evenly round Hagy, each sweeping
 * ALL_ANGLES_ARC radians, so together they cover the whole circle in one sweep; longer and wider
 * than the top VAR beam and harder. Each shouter is still hit once a sweep. It fires at the nearest
 * shouter within its length (else the nearest object that close); its cooldown is the top VAR level's.
 */
export const ALL_ANGLES_DAMAGE = 40
export const ALL_ANGLES_LINES = 2
export const ALL_ANGLES_ARC = Math.PI
export const ALL_ANGLES_LENGTH = 8.5
/** Each beam's width as a hit, in metres. */
export const ALL_ANGLES_WIDTH = 0.8
/** One sweep's time, in ms. */
export const ALL_ANGLES_SWEEP: Ms = 700
/**
 * "VAR אינסופי", the secret evolution ("VAR מכל הזוויות" + duration at its top level, weapons.ts
 * `SECRET`): ENDLESS_VAR_LINES beams evenly round Hagy that never stop turning, ENDLESS_VAR_TURN
 * rad/s one way, as long and wide as "VAR מכל הזוויות". A shouter in reach is hit once each time a
 * beam reaches it: with 3 beams, one full turn in ~2.4 s, every ~0.8 s (~40 a second, about twice
 * "VAR מכל הזוויות"). "Amount" adds beams (more hits), the cooldown upgrades turn it faster.
 */
export const ENDLESS_VAR_DAMAGE = 32
export const ENDLESS_VAR_LINES = 3
/** rad/s the beams turn at (one full turn in 2.4 s). */
export const ENDLESS_VAR_TURN = (Math.PI * 2) / 2.4
export const ENDLESS_VAR_LENGTH = 8.5
/** Each beam's width as a hit, in metres. */
export const ENDLESS_VAR_WIDTH = 0.8
/**
 * "קו נבדל" (offside flag + armour): two lines crossing at the spot ahead (each OFFSIDE_ANGLE / 2
 * off the plain line, so they cross square), each the top flag level's length times
 * OFFSIDE_LENGTH_SCALE, hurting OFFSIDE_DAMAGE a touch tick. Its life and cooldown are the top
 * flag level's. A shouter walking at Hagy meets one of its arms and slides out along it.
 */
export const OFFSIDE_DAMAGE = 16
export const OFFSIDE_LENGTH_SCALE = 1.4
/** The angle between the two crossing lines, in radians. */
export const OFFSIDE_ANGLE = Math.PI / 2
/**
 * "פנדל!" (penalty spot + luck): the top level's traps (its count, life and cooldown), but the first
 * shouter to step on one sets it off: it explodes in a ring, and every body within PENALTY_KICK_BLAST
 * metres of it (bosses and static things too) takes PENALTY_KICK_DAMAGE once. The burst shows for
 * PENALTY_KICK_BURST ms, setting nothing else off.
 */
export const PENALTY_KICK_DAMAGE = 45
export const PENALTY_KICK_BLAST = 2.2
export const PENALTY_KICK_BURST: Ms = 350
/**
 * "זמן פציעות" (stopwatch + duration): the top level's pulse (its cooldown), wider (its radius
 * times INJURY_TIME_RADIUS_SCALE) and longer (its freeze, duration included, times
 * INJURY_TIME_FREEZE_SCALE), and every body it reaches (bosses too, not a static thing) also takes
 * INJURY_TIME_DAMAGE.
 */
export const INJURY_TIME_DAMAGE = 30
export const INJURY_TIME_RADIUS_SCALE = 1.3
export const INJURY_TIME_FREEZE_SCALE = 1.4
/**
 * "ספר החוקים המלא" (rulebook + amount): FULL_RULEBOOK_COUNT books (twice the top level's, plus the
 * "amount" passive's extra) on an orbit FULL_RULEBOOK_RADIUS_SCALE times the top level's radius,
 * each pass costing FULL_RULEBOOK_DAMAGE. Its orbit time (duration included), cooldown and rehit
 * are the top level's.
 */
export const FULL_RULEBOOK_DAMAGE = 28
export const FULL_RULEBOOK_COUNT = 8
export const FULL_RULEBOOK_RADIUS_SCALE = 1.35

// ---------- XP and levels ----------

/**
 * Slots in the "שקט" token pool, allocated once per run. When it's full, a new drop folds its XP
 * into the oldest token (which grows), so XP is never lost.
 */
export const XP_TOKEN_POOL_SIZE = 160
/** A token starts flying at Hagy once he is this close, in metres (centre to centre). */
export const XP_PICKUP_RADIUS = 1.6
/** A token's speed when it starts flying, in m/s... */
export const XP_FLY_SPEED = 5
/** ...speeding up by this much per second (m/s²)... */
export const XP_FLY_ACCEL = 40
/** ...to this, about 4x Hagy's top speed, so it catches him however he runs. */
export const XP_FLY_MAX_SPEED = 18
/**
 * The level curve (xp.ts `xpToNext`): level 1 to 2 costs XP_FIRST_LEVEL, each level up to
 * XP_EARLY_LEVELS adds XP_EARLY_STEP, each one after adds XP_LATE_STEP. Against the first
 * minutes' spawns (STREET_WAVES by the kinds' XP: about 1.8 then 2.1 XP a second if Hagy silences
 * what arrives), levels 1 to 5 cost 40–48 XP, about 21–24 s each (level 6 at about 1:53); after
 * that 56, 64, 72, ..., while the rising waves bring more XP a second, so levels keep coming.
 */
export const XP_FIRST_LEVEL = 40
export const XP_EARLY_STEP = 2
export const XP_EARLY_LEVELS = 5
export const XP_LATE_STEP = 8
/** A token worth at least this much XP is drawn bigger (a megaphone person's drop)... */
export const XP_TOKEN_MID = 4
/** ...and at least this much, bigger still and white (drops folded into an old token). */
export const XP_TOKEN_BIG = 12
/** One rise-and-fall of a resting token's bob, in ms (reduced motion: no bob). */
export const XP_TOKEN_BOB_PERIOD: Ms = 1400

// ---------- Offers and the choice ----------

/** Cards a level-up shows (`OfferTuning.count`; the shop's 4th card adds one). */
export const OFFER_COUNT = 3
/** Most weapons Hagy holds; past it no new weapon is offered (an evolved one keeps its slot). */
export const MAX_WEAPONS = 4
/** Most passives Hagy holds; past it no new passive is offered. */
export const MAX_PASSIVES = 4
/** Levels every passive has (each level's numbers are the tables under "Passives"). */
export const PASSIVE_LEVELS = 5
/** The health filler card heals this much (never above max health). */
export const FILLER_HEALTH = 30
/** The rage filler card adds this share of a full meter (capped at full). */
export const FILLER_RAGE = 0.35
/** The coins filler card adds this many coins to the run's pay; a chest with nothing else to give, the same. */
export const FILLER_COINS = 15
/**
 * Blocks a run starts with: each one takes a weapon or passive card off the open level-up (that
 * item is never offered again in the run) and deals a new card in its place (offers.ts `blockOffer`).
 */
export const BLOCKS_PER_RUN = 3

// ---------- Coins (progress/economy.ts) ----------
// Paid when a run ends, win or lose, on top of the coins found during it. Tuned with the shop's
// prices (task 34). Rough guide: 350 kills in a lost 3-minute run with one mini-boss pay about 90.

/** One coin per this many shouters silenced (rounded down). */
export const KILLS_PER_COIN = 10
/** Coins per full minute survived. */
export const COINS_PER_MINUTE = 10
/** Coins per boss beaten (the mini-bosses and The Choir). */
export const COINS_PER_BOSS = 25
/** Beating The Choir adds this. */
export const COINS_WIN_BONUS = 150
/** The daily game's first try of the day adds this, win or lose (a practice try doesn't). */
export const DAILY_FIRST_BONUS = 50

// ---------- Shop upgrades (progress/upgrades.ts) ----------
// Permanent, bought between runs with coins: 5 levels each, each level dearer than the last (a
// list's length is the upgrade's top level). Everything about the first three costs about 4200 coins:
// some 10 wins, or 40-odd lost 3-minute runs. Tune with the coins above.

/** Max health added per level of "max health" (food still heals FOOD_HEAL, the filler FILLER_HEALTH). */
export const UPGRADE_HEALTH_STEP = 10
export const UPGRADE_HEALTH_PRICES: readonly number[] = [60, 120, 200, 300, 450]
/** Share of top speed added per level of "speed" (multiplies with the legs passive). */
export const UPGRADE_SPEED_STEP = 0.04
export const UPGRADE_SPEED_PRICES: readonly number[] = [80, 150, 250, 380, 550]
/** Share of XP gained added per level of "XP gain" (every level costs that much less XP). */
export const UPGRADE_XP_STEP = 0.06
export const UPGRADE_XP_PRICES: readonly number[] = [100, 180, 300, 450, 650]
// Two one-time purchases (one level each): bought once, they work once in every run after.
/** "Revive": once a run, health 0 brings Hagy back (REVIVE_* below). */
export const UPGRADE_REVIVE_PRICES: readonly number[] = [400]
/** "Reroll": once a run, the level-up's 3 cards are rolled again. */
export const UPGRADE_REROLL_PRICES: readonly number[] = [250]
// The second shop (opens once every item above is at its top; upgrades.ts `secondShopOpen`). Its
// items cost more: all of it is 13,280 coins, about 30 street wins at level 0 (a win pays ~435) or
// 15 at level 5 (~870), the bigger levels' pay being where a player with the first shop full is.
// Priced by how much each does: the 4th card and cooldown dearest, luck (1% crit a level) like area.
// Its steps stay well inside the cap below: in simulated street runs at level 5 with a slow build,
// both shops full won 2 of 3 seeds (the first shop alone 1 of 3); with the steps raised to the cap
// (cooldown 0.12, health 20 a level) all 3 won with Hagy barely touched, so the shop decided the run.
/**
 * "Luck": each level adds UPGRADE_LUCK_CRIT to the crit chance and UPGRADE_LUCK_CHEST steps to the
 * chest's size weights, as a level of the luck passive does (both add up in a run).
 */
export const UPGRADE_LUCK_CRIT = 0.01
export const UPGRADE_LUCK_CHEST = 1
export const UPGRADE_LUCK_PRICES: readonly number[] = [150, 250, 400, 600, 850]
/** Share of the whistle's and the steam's radius added per level of "area" (multiplies with the lungs passive). */
export const UPGRADE_AREA_STEP = 0.05
export const UPGRADE_AREA_PRICES: readonly number[] = [150, 250, 400, 600, 850]
/** Share of every weapon's cooldown taken off per level of "cooldown" (multiplies with hot blood). */
export const UPGRADE_COOLDOWN_STEP = 0.04
export const UPGRADE_COOLDOWN_PRICES: readonly number[] = [250, 400, 600, 850, 1200]
/** Share of the "שקט" tokens' pickup radius added per level of "magnet" (the quiet magnet multiplies on top). */
export const UPGRADE_MAGNET_STEP = 0.15
export const UPGRADE_MAGNET_PRICES: readonly number[] = [100, 180, 300, 450, 650]
/** "A 4th card" (one-time): every level-up deals one more card (OFFER_COUNT + 1). */
export const UPGRADE_CARDS_PRICES: readonly number[] = [2000]
/** "Blocks": one more block a run per level, on top of BLOCKS_PER_RUN. */
export const UPGRADE_BLOCKS_PRICES: readonly number[] = [300, 600]
/** "Rerolls": one more reroll a run per level, on top of the one-time reroll's. */
export const UPGRADE_REROLLS_PRICES: readonly number[] = [300, 600]
// The cap on both shops together (upgrades.ts `shopTotals`, clamped in `applyUpgrades`): the shops'
// permanent bonuses only, not the passives picked in a run. Both full today give 1.25× effective
// damage (cooldown 5) and 1.5× health (health 5 on HAGY_MAX_HEALTH), inside both: the cap is a
// ceiling for any item added later, not a target (the fairness note above the second shop).
/** Most effective damage the shops give: the damage scale ÷ the cooldown scale (no shop item scales damage). */
export const SHOP_DAMAGE_CAP = 2.5
/** Most max health the shops give, as a share of the health without them. */
export const SHOP_HEALTH_CAP = 2

// ---------- Achievements (progress/achievements.ts) ----------
// Each opens something: a starting weapon, a character, a hat or coins. The four that open the
// first starting weapons: two are totals over every run (a few runs' work), two are feats in one
// run. Rough guide: a won street run silences about 1500 and beats 3 bosses.

/** Shouters silenced over every run, for the whistle. */
export const ACHIEVEMENT_TOTAL_KILLS = 3000
/** Bosses beaten over every run (mini-bosses and The Choir), for the steam. */
export const ACHIEVEMENT_TOTAL_BOSSES = 10
/** Weapons evolved in one run, for the slipper. */
export const ACHIEVEMENT_RUN_EVOLUTIONS = 3

// The four that open the new weapons, each a feat in that weapon's kind of play: holding the crowd
// back (the flag), catching the rare gold ones (the penalty spot, partnered with luck), lasting
// out the clock (the stopwatch), and knowing every rule (the rulebook).
/** Shouters silenced in one run, for the offside flag (a won street run is about 1500). */
export const ACHIEVEMENT_RUN_KILLS = 2000
/** Elite shouters down in one run, for the penalty spot. */
export const ACHIEVEMENT_PENALTY_ELITES = 5
/** An extra-time run this long, for the stopwatch. */
export const ACHIEVEMENT_STOPWATCH_EXTRA: Ms = 5 * 60_000
/** Weapons evolved in one run, for the rulebook (one more than the slipper's). */
export const ACHIEVEMENT_RULEBOOK_EVOLUTIONS = 4

// The hats (looks only): a win as each new character (his own hat), and two lifetime totals.
/** Runs won over every run, for the party hat. */
export const ACHIEVEMENT_TOTAL_WINS = 10
/** Shouters silenced over every run, for the crown. */
export const ACHIEVEMENT_CROWN_KILLS = 20_000

// Coins, paid once when the achievement is earned (50–200).
/** A place won at these levels (any place). */
export const ACHIEVEMENT_LEVEL_LOW = 3
export const ACHIEVEMENT_LEVEL_HIGH = 5
/** Daily game streaks, in days. */
export const ACHIEVEMENT_STREAK_SHORT = 3
export const ACHIEVEMENT_STREAK_LONG = 7
/** Elite shouters down in one run, for coins. */
export const ACHIEVEMENT_RUN_ELITES = 10
/** An extra-time run this long, for coins. */
export const ACHIEVEMENT_LONG_EXTRA: Ms = 10 * 60_000
/** The coins each place's first win pays, harder places more (the hidden stadium has no such achievement). */
export const ACHIEVEMENT_PLACE_COINS: Readonly<Record<Exclude<PlaceId, 'stadium'>, number>> = { street: 50, hall: 100, base: 150, beach: 200 }
export const ACHIEVEMENT_LEVEL_LOW_COINS = 100
export const ACHIEVEMENT_LEVEL_HIGH_COINS = 200
export const ACHIEVEMENT_STREAK_SHORT_COINS = 50
export const ACHIEVEMENT_STREAK_LONG_COINS = 150
export const ACHIEVEMENT_JACKPOT_COINS = 50
export const ACHIEVEMENT_RUN_ELITES_COINS = 100
export const ACHIEVEMENT_LONG_EXTRA_COINS = 150
export const ACHIEVEMENT_MERGE_COINS = 100
export const ACHIEVEMENT_UNTOUCHED_DAILY_COINS = 100
/** Every other achievement had. */
export const ACHIEVEMENT_EVERYTHING_COINS = 200

// ---------- Revive (game/revive.ts) ----------

/** Share of max health Hagy comes back with. */
export const REVIVE_HEALTH = 0.5
/** Ordinary shouters whose body reaches within this many metres of him are gone (no XP, no kill); bosses stay. */
export const REVIVE_CLEAR_RADIUS = 3
/** He is protected this long after coming back (instead of the usual HAGY_HURT_PROTECTION), to walk clear of a boss. */
export const REVIVE_PROTECTION: Ms = 2000

// ---------- Rage and Hagy Mode ----------

/**
 * Share of a full rage meter each kill adds outside Hagy Mode: full after 100 kills, about a
 * minute of the first minutes' spawns (STREET_WAVES, about 1.8 a second), sooner as the crowd
 * thickens. Kills during Hagy Mode (its own clear included) add nothing.
 */
export const RAGE_PER_KILL = 0.01
/** How long Hagy Mode lasts after the clear: no damage, and whatever touches him is carded. */
export const RAGE_DURATION: Ms = 4000
/**
 * The "view" Hagy Mode clears, in metres, centred on Hagy: the camera's width (VIEW_WIDTH) by the
 * tallest phone view (about 26 m on a 19.5:9 screen), so the sim doesn't depend on the screen. A
 * shorter screen loses a few shouters just past its top and bottom edges too. Inside the spawn
 * rectangle (15 x 31 m), so a shouter appearing that frame isn't cleared.
 */
export const RAGE_CLEAR_WIDTH = 12
export const RAGE_CLEAR_HEIGHT = 26
/** A boss in view at the start of Hagy Mode loses this share of its full health (a fixed chunk)... */
export const RAGE_BOSS_SHARE = 0.1
/** ...and is slowed for this long (to SLOWED_SPEED of its speed). */
export const RAGE_BOSS_SLOW: Ms = 2000
/** A slowed shouter (a boss after Hagy Mode or "חגי") walks at this share of its speed. */
export const SLOWED_SPEED = 0.4
/** As drawn: one beat of Hagy Mode's pulsing glow, in ms (reduced motion: a steady glow). */
export const RAGE_PULSE_PERIOD: Ms = 480
/** As drawn: the clear's shockwave grows from Hagy past the screen's corners in this long (reduced motion: none). */
export const RAGE_BURST: Ms = 420
/** As drawn: the glow fades in over this long at the start of Hagy Mode, and out over RAGE_FADE_OUT at its end. */
export const RAGE_FADE_IN: Ms = 200
export const RAGE_FADE_OUT: Ms = 600

// ---------- The "חגי" pickup ----------

/**
 * Chance that one shouter silenced by a weapon drops a "חגי" bubble (Hagy Mode's clear and its
 * contact carding never do). Against the first minutes' ~1.8 kills a second, about one every
 * 100 s; more often as the crowd thickens. One draw per step with kills, from the pickups' own
 * seeded stream (pickups.ts).
 */
export const HAGI_DROP_CHANCE = 0.006
/** Most "חגי" bubbles lying on the street at once; while it's full, no new one drops. */
export const HAGI_POOL_SIZE = 2
/** How long a bubble lies there before it's gone, in ms. */
export const HAGI_LIFE: Ms = 20000
/** Hagy picks a bubble up once its centre is this much past his body's radius from his centre, in metres. */
export const HAGI_RADIUS = 0.55
/**
 * How long the calm lasts once he picks one up: shouters stand still and don't hurt him, and every
 * "שקט" token flies to him. Bosses aren't frozen: they lose Hagy Mode's chunk (RAGE_BOSS_SHARE) and
 * walk slowed for RAGE_BOSS_SLOW instead.
 */
export const HAGI_DURATION: Ms = 3000
/** As drawn: a bubble blinks (reduced motion: fades) for this long before it's gone. */
export const HAGI_BLINK: Ms = 3000
/** As drawn: one off-and-on cycle of that blink, in ms. */
export const HAGI_BLINK_PERIOD: Ms = 320
/** As drawn: one rise-and-fall of a bubble's float, in ms (reduced motion: still). */
export const HAGI_BOB_PERIOD: Ms = 1600
/** As drawn: the calm's soft blue tint fades in over this long, and out over HAGI_FADE_OUT at its end. */
export const HAGI_FADE_IN: Ms = 250
export const HAGI_FADE_OUT: Ms = 700
/** As drawn: the calm's soft ripple spreads from Hagy past the screen's corners in this long (reduced motion: none). */
export const HAGI_RIPPLE: Ms = 1100

// ---------- Street objects ----------

/**
 * The breakable things on the street (objects.ts); a kind's place in this list is the number the
 * pool stores. One touch from a weapon breaks any of them (no health).
 */
export const OBJECT_KINDS: readonly ObjectKindTuning[] = [
  /** A green wheelie bin. */
  { id: 'bin', radius: 0.45 },
  /** A small kiosk with an awning. */
  { id: 'kiosk', radius: 0.8 },
  /** A stack of white plastic chairs. */
  { id: 'chairs', radius: 0.55 },
]
/**
 * The wedding hall's objects (same rules, its own drawings): a round guest table, a DJ's speaker
 * and a bunch of balloons tied to a weight.
 */
export const HALL_OBJECT_KINDS: readonly ObjectKindTuning[] = [
  /** A round table in a white cloth, a vase of flowers on it. */
  { id: 'round-table', radius: 0.75 },
  /** A tall black speaker on its stand. */
  { id: 'speaker', radius: 0.4 },
  /** Balloons on strings, tied to a little weight. */
  { id: 'balloons', radius: 0.4 },
]
/**
 * The army base's objects: a low wall of sandbags, a wooden supply crate and a row of olive water
 * jerrycans.
 */
export const BASE_OBJECT_KINDS: readonly ObjectKindTuning[] = [
  /** Sandbags piled three high. */
  { id: 'sandbags', radius: 0.7 },
  /** A pine supply crate with a stencilled lid, a smaller one on top. */
  { id: 'crate', radius: 0.55 },
  /** Three olive jerrycans side by side. */
  { id: 'jerrycans', radius: 0.5 },
]
/** The beach's objects: a striped umbrella, a cooler box and a folding deckchair. */
export const BEACH_OBJECT_KINDS: readonly ObjectKindTuning[] = [
  /** A beach umbrella stuck in the sand (its pole's footprint and a bit). */
  { id: 'umbrella', radius: 0.5 },
  /** A blue-and-white cooler box. */
  { id: 'cooler', radius: 0.45 },
  /** A wooden deckchair with a striped cloth seat. */
  { id: 'deckchair', radius: 0.55 },
]
/**
 * The hidden stadium's objects: a pitch-side ad board, the ultras' big drum and a row of folding
 * stadium seats.
 */
export const STADIUM_OBJECT_KINDS: readonly ObjectKindTuning[] = [
  /** A long, low ad board on its feet. */
  { id: 'ad-board', radius: 0.8 },
  /** The ultras' big bass drum on its stand. */
  { id: 'drum', radius: 0.45 },
  /** A short row of folding plastic seats. */
  { id: 'seats', radius: 0.6 },
]
/** The food the street's objects leave, picked by the drop's draw (loot.ts FOOD_LOOKS holds every look). */
export const STREET_FOODS: readonly FoodLook[] = ['falafel', 'watermelon', 'ice-pop']
/** The food the wedding hall's objects leave. */
export const HALL_FOODS: readonly FoodLook[] = ['skewer', 'cake', 'bourekas']
/** The food the army base's objects leave. */
export const BASE_FOODS: readonly FoodLook[] = ['schnitzel', 'loof', 'wafer']
/** The food the beach's objects leave. */
export const BEACH_FOODS: readonly FoodLook[] = ['corn', 'beigele', 'limonana']
/** The food the stadium's objects leave. */
export const STADIUM_FOODS: readonly FoodLook[] = ['seeds', 'hot-dog', 'shawarma']
/**
 * How many objects stand around Hagy. They appear on the crowd's spawn rectangle (off every
 * phone's screen) and, like a straggler, one left behind moves to the far side at a new spot, so a
 * Hagy who walks has about one on screen (tests/objects.test.ts).
 */
export const OBJECT_COUNT = 2
/** After one breaks, ms before the next appears. */
export const OBJECT_RESPAWN: Ms = 8000
/**
 * Mixed into the run's seed for the objects' own stream (where they appear, their kinds; later
 * their drops and the chest), so they never shift the crowd's spawns or the cards. Not the "חגי"
 * bubble's (pickups.ts).
 */
export const OBJECT_SEED_MIX = 0x85ebca6b
/** Slots in the objects' pool, allocated once per run; `count` above this stands at this. */
export const OBJECT_POOL_SIZE = 4
/**
 * As drawn: no object is wider than this (metres), so one standing on a side of the spawn
 * rectangle (7.5 m from Hagy) stays off the 12 m view (render/sprites.ts `OBJECT_BOXES`).
 */
export const OBJECT_MAX_WIDTH = 2.8
/**
 * As drawn: no object reaches higher than this above its ground point (metres), so one standing
 * on the spawn rectangle's near end (15.5 m below Hagy) stays off a 20:9 phone's view (360 x 800:
 * about 26.7 m tall, 13.3 m below him).
 */
export const OBJECT_MAX_HEIGHT = 2.1
/**
 * What a broken object leaves, as shares of one draw from the objects' stream: food, a pile of
 * "שקט" tokens, or a magnet. With 2 objects around a walking Hagy, food about every 12 s.
 */
export const OBJECT_DROPS: { readonly food: number; readonly xp: number; readonly magnet: number } = {
  food: 0.5,
  xp: 0.42,
  magnet: 0.08,
}
/** XP in the pile a broken object leaves, split evenly over OBJECT_XP_TOKENS tokens. */
export const OBJECT_XP = 12
/** Tokens in that pile. */
export const OBJECT_XP_TOKENS = 4
/** The pile's tokens are scattered (seeded) within this many metres of where the object stood. */
export const OBJECT_XP_SCATTER = 0.6

// ---------- Loot: food, magnets and chests on the ground ----------

/** Most food lying on the street at once; one more removes the oldest food. Food never times out. */
export const LOOT_FOOD_LIMIT = 6
/** Most magnets lying on the street at once; one more removes the oldest magnet. */
export const LOOT_MAGNET_LIMIT = 2
/**
 * Most chests (left where a mini-boss fell) lying on the street at once; one more removes the
 * oldest chest. A chest never times out.
 */
export const LOOT_CHEST_LIMIT = 3
/**
 * Most small chests (left where an elite fell, events.ts) lying on the street at once; one more
 * removes the oldest. A small chest never times out.
 */
export const LOOT_SMALL_CHEST_LIMIT = 4
/** Slots in the loot pool, allocated once per run: food, magnets and both chests at their limits. */
export const LOOT_POOL_SIZE = 15
/** Hagy picks up food, a magnet or a chest once its centre is within his body's radius plus this, in metres. */
export const LOOT_RADIUS = 0.5
/** Health one food gives back (fixed; never past max health). */
export const FOOD_HEAL = 25
/**
 * Food is eaten only when at least this much health is missing; otherwise it stays on the ground
 * (so a crumb of regen never uses one up).
 */
export const FOOD_MIN_MISSING = 1
/** As drawn: a chest's slow shine sweeps over it once per this-long, in ms (reduced motion: no shine). */
export const CHEST_SHINE_PERIOD: Ms = 2400

// ---------- The chest's gamble (chest.ts) ----------

/** How many rewards a chest can hold; one draw from the objects' stream picks one (CHEST_WEIGHTS). */
export const CHEST_SIZES: readonly number[] = [1, 3, 5]
/** Each size's share of the draw, in CHEST_SIZES' order (they add up to 1). */
export const CHEST_WEIGHTS: readonly number[] = [0.75, 0.2, 0.05]
/** The biggest size (the jackpot) also adds this many coins to the run's coins. */
export const CHEST_JACKPOT_COINS = 50
/**
 * How far one step of luck (LUCK_CHEST) moves each of CHEST_WEIGHTS: 5 points off the 1, 4 onto
 * the 3 and 1 onto the 5 (a weight never goes below 0).
 */
export const CHEST_LUCK_SHIFT: readonly number[] = [-0.05, 0.04, 0.01]
/** The size the first chest ever gets, with no draw (`ChestTuning.first`, set from the save in 1.6). */
export const CHEST_FIRST_SIZE = 3
/**
 * The chest's reel on screen (ui/chest-reel.ts): it spins over the sizes for this long, then lands
 * on the chest's size (at once under reduced motion)...
 */
export const CHEST_REEL_SPIN: Ms = 2500
/** ...then shows its rewards one at a time, one every this-long. */
export const CHEST_REVEAL_STEP: Ms = 400

// ---------- Passives ----------
// Each table has one entry per passive level (PASSIVE_LEVELS), level 1 first. passives.ts
// `statsFor` folds them into the numbers the weapons and Hagy read, once per pick.

/**
 * The bigger card pocket: extra cards per throw of the yellow card (on top of the card level's
 * `count`, fanned CARD_SPREAD apart). A top card (3) with a full pocket throws a fan of 8.
 */
export const POCKET_CARDS: readonly number[] = [1, 2, 3, 4, 5]
/**
 * Stronger lungs: the whistle's ring radius and the steam aura's radius are multiplied by this.
 * At the top, a full whistle ring reaches 6.75 m (past the 12 m view's sides) and steam 3.3 m.
 */
export const LUNGS_RADIUS: readonly number[] = [1.1, 1.2, 1.3, 1.4, 1.5]
/**
 * Faster legs: Hagy's top speed is multiplied by this (4.5 m/s becomes 5.85 m/s at the top; the
 * acceleration stays, so he still reaches it in a blink).
 */
export const LEGS_SPEED: readonly number[] = [1.06, 1.12, 1.18, 1.24, 1.3]
/**
 * "נשימה שנייה" (second wind): health Hagy gets back each second while run time advances (not under
 * the cards or a pause), never past max health. 1.5 a second at the top: food (FOOD_HEAL) stays the
 * main way back.
 */
export const SECOND_WIND_REGEN: readonly number[] = [0.3, 0.6, 0.9, 1.2, 1.5]
/** Sharp eye (the VAR's partner): every weapon's damage, evolved forms included, is multiplied by this. */
export const SHARP_EYE_DAMAGE: readonly number[] = [1.08, 1.16, 1.24, 1.32, 1.4]
/**
 * Hot blood (steam's partner): every weapon's time between uses (a steam tick's included, and
 * "שריקת סיום"'s) is multiplied by this.
 */
export const HOT_BLOOD_COOLDOWN: readonly number[] = [0.94, 0.88, 0.82, 0.76, 0.7]
/**
 * The quiet magnet ("quiet-reach"): the radius at which a resting "שקט" token starts flying to Hagy
 * (XP_PICKUP_RADIUS) is multiplied by this, 1.6 m becoming 3.84 m at the top. Food, magnets and
 * chests keep their own reach: they never fly.
 */
export const QUIET_REACH_PICKUP: readonly number[] = [1.25, 1.5, 1.75, 2, 2.4]
/**
 * Luck: added to the chance a weapon hit is critical (CRIT_CHANCE 0.05 becomes 0.10 at the top)...
 */
export const LUCK_CRIT: readonly number[] = [0.01, 0.02, 0.03, 0.04, 0.05]
/**
 * ...and how many steps the chest's size weights move (CHEST_LUCK_SHIFT each step): at the top a
 * chest is a 1 half the time, a 3 four times in ten and a 5 one time in ten.
 */
export const LUCK_CHEST: readonly number[] = [1, 2, 3, 4, 5]
/** Armour: taken off every hit on Hagy (a shouter's touch, a shout, a letter, a boss's attack), never below 1. */
export const ARMOUR_BLOCK: readonly number[] = [1, 2, 3, 4, 5]
/**
 * "Amount": one more of every weapon's things per point. The card and the slipper throw that many
 * more (their evolved forms too), the VAR sweeps that many more lines (evenly round Hagy), the
 * whistle blows that many more rings, WHISTLE_ECHO_GAP after each other, and steam ticks that many
 * more times a cooldown (its cooldown is divided by 1 + the points). The top gives 3, not 5: each
 * point is a whole extra card, slipper, line, ring or tick for every weapon at once.
 */
export const AMOUNT_EXTRA: readonly number[] = [1, 1, 2, 2, 3]
/**
 * Duration: the weapons' own effects last this many times longer (today the sauna's slow; the
 * later weapons' lines, traps, freezes and orbits too). Never Hagy Mode, the "חגי" calm or his
 * protection.
 */
export const DURATION_SCALE: readonly number[] = [1.1, 1.2, 1.3, 1.4, 1.5]

// ---------- Sprites ----------

/**
 * Most device pixels per metre the shouters' sprites are painted at. A phone at 2x paints about
 * 65; a bigger window stretches the sprites a little instead of painting huge ones.
 */
export const MAX_SPRITE_PPM = 160
/**
 * ms each of a shouter's two walk frames shows, by kind: kids trot, scooter riders kick fast,
 * megaphone people stomp slowly, fans jog with their scarves up, the bus rocks along.
 */
export const WALK_FRAME_MS: Readonly<Record<ShouterKindId, Ms>> = {
  kid: 170,
  scooter: 120,
  megaphone: 240,
  fan: 150,
  bus: 300,
}
/** As drawn: a shout's cone flashes this long after it goes off (the megaphone people, shouts.ts). */
export const SHOUT_BLAST: Ms = 220
/**
 * A shouter turns to face Hagy only once he is this far to its other side, in metres, so one
 * walking straight up or down at him doesn't flip back and forth every frame.
 */
export const FACING_DEAD_BAND = 0.15

// ---------- Render quality (ms, frames) ----------
// A frame-time monitor (render/quality.ts) cuts the eye candy first, then the crowd, one step at a
// time when frames run slow, and never climbs back in that page load (no flicker on a phone on the
// edge). The crowd's cap has its own, lower bar: an iPhone in Low Power Mode draws 30 frames a
// second, past the particles' line, and should lose particles, not half the crowd.

/** Frames averaged for each judgement (about a second at 60 frames a second). */
export const QUALITY_WINDOW = 60
/** A window whose frames average longer than this (below about 45 frames a second) drops the particles one level. */
export const QUALITY_SLOW_FRAME: Ms = 22
/**
 * Once the particles are off, a window whose frames average longer than this (below 25 frames a
 * second) lowers the crowd's cap one step.
 */
export const QUALITY_CAP_SLOW_FRAME: Ms = 40
/** Frames ignored first after the page loads (start-up and decoding hitches). */
export const QUALITY_WARMUP = 30
/** The crowd's cap at each quality step, best first (the first is ENEMY_CAP). */
export const ENEMY_CAP_STEPS: readonly number[] = [ENEMY_CAP, 220, 150]

// ---------- Particles (render/particles.ts) ----------

/**
 * Particles in the fixed pool, made once per page. A big burst (a boss going down, an evolution)
 * with a Hagy Mode clear's kill bursts still in the air fits.
 */
export const PARTICLE_POOL = 384
/**
 * Kill bursts (dozens a step in a thick crowd) leave this many slots free, so the bursts that
 * matter (a level-up, an evolution, Hagy Mode, a boss going down) always find room.
 */
export const PARTICLE_KILL_RESERVE = 120
/** Kill places a step bursts at, at most (the `kills` event reports up to KILL_PLACES_MAX). */
export const PARTICLE_KILL_BURSTS = 12
/** How long a burst's tint over the street takes to fade, in ms. */
export const PARTICLE_FLASH_TIME: Ms = 450
/** A screen shake dies away over this long, in ms (reduced motion: no shake). */
export const SHAKE_TIME: Ms = 320

// ---------- Damage numbers (render/damage-numbers.ts) ----------

/** Damage numbers on the street at once, at most: the pool's size (the cap at particle level high). */
export const DAMAGE_NUMBERS_MAX = 30
/** The numbers' cap at each particle level, best first (high, medium, low, off). */
export const DAMAGE_NUMBER_CAPS: readonly number[] = [DAMAGE_NUMBERS_MAX, 20, 12, 12]
/** How long a number stays up, rising and fading, in ms. */
export const DAMAGE_NUMBER_TIME: Ms = 600
/** How far a number rises over its time, in metres (reduced motion: none, it fades in place). */
export const DAMAGE_NUMBER_RISE = 0.8
/** How high over the shouter's ground point a number starts, in metres. */
export const DAMAGE_NUMBER_LIFT = 0.7
/** A number starts up to this far left or right of the hit, in metres, so a stack of hits stays readable. */
export const DAMAGE_NUMBER_SPREAD = 0.25
/** A plain number's height, in metres (the view is always VIEW_WIDTH across). */
export const DAMAGE_NUMBER_SIZE = 0.42
/** A critical hit's number is this times the size (and yellow). */
export const DAMAGE_NUMBER_CRIT_SIZE = 1.6
/** Whole numbers below this have their text made once and kept; bigger ones are made when they show. */
export const DAMAGE_NUMBER_TEXT_CACHE = 1000

// ---------- Freezes on big moments (freeze.ts) ----------

/**
 * How long the sim stands still after a big moment, in ms: a boss going down, an evolution, Hagy
 * Mode starting, and the chest's jackpot (1.5). Overlapping freezes take the longest, never the sum.
 * Only the run stops: particles, damage numbers and drawing go on. None under reduced motion.
 */
export const FREEZE_BOSS_DOWN: Ms = 100
export const FREEZE_EVOLVE: Ms = 80
export const FREEZE_RAGE: Ms = 70
export const FREEZE_JACKPOT: Ms = 100

// ---------- Debug (?debug, ?stress) ----------

/** The `?debug` panel's frames-per-second reading is the average over this long. */
export const DEBUG_FPS_WINDOW: Ms = 500
/** `?stress` places its shouters no closer to Hagy than this, in metres, so the run doesn't end at once. */
export const STRESS_CLEAR_RADIUS = 2.5

// ---------- Sound (audio.ts) ----------

/**
 * At most this many copies of one slot's sound play at once; a request above it is dropped, so a
 * screen full of hits is a few overlapping thuds, not a wall of noise. Every one-shot slot has one.
 */
export const SOUND_LIMITS = {
  hit: 3,
  hurt: 1,
  xp: 2,
  'level-up': 1,
  evolve: 1,
  whistle: 1,
  rage: 1,
  hagi: 1,
  'boss-warning': 1,
  win: 1,
  lose: 1,
  break: 2,
  eat: 1,
  chest: 1,
  reel: 1,
  jackpot: 1,
  seller: 1,
} as const satisfies Readonly<Record<string, number>>
/**
 * A sound asked for while its clip is still loading plays late, but only this late; after that
 * it's dropped. Generous because the first tap waits on decoding, and maybe on the download too.
 */
export const SOUND_LATE_PLAY: Ms = 1000
/** The chant loop's volume (0..1) with no crowd on the street... */
export const CHANT_GAIN_MIN = 0.15
/** ...rising with the crowd to this at CHANT_FULL_CROWD shouters or more. */
export const CHANT_GAIN_MAX = 0.6
export const CHANT_FULL_CROWD = 150
/** The chant's volume eases toward a new crowd size over about this long (and fades in as it starts). */
export const CHANT_GAIN_EASE: Ms = 400
/** A change in the chant's volume smaller than this isn't sent to the audio graph (it's asked every frame). */
export const CHANT_GAIN_STEP = 0.01

// ---------- HUD and screens ----------

/** The health bar turns yellow at or below this share of max health... */
export const HEALTH_MID = 0.6
/** ...and red, with a beating heart, at or below this one. */
export const HEALTH_LOW = 0.3
/** The rage meter glows and its flame flickers from this share up: Hagy Mode is close. */
export const RAGE_HOT = 0.8
/** How long a `wave` banner stays up, in run time (a boss warning stays until the boss arrives). */
export const WAVE_BANNER: Ms = 2200
/** How long a chest's banner for a level ("+1 <item>") stays up, in run time. */
export const CHEST_BANNER: Ms = 2200
/** ...and for an evolution ("אבולוציה!" over the evolved form's name): longer, and drawn larger. */
export const CHEST_EVOLVE_BANNER: Ms = 3400
/** A banner fades out over its last this-long (reduced motion too: a fade isn't motion). */
export const BANNER_FADE: Ms = 350
/** The boss's health bar shows its health in steps of this share, so a frame rewrites it only when that changes. */
export const BOSS_BAR_STEP = 0.005
/**
 * The result screen's button ignores presses for this long after the screen appears, so a tap
 * meant for the run (a thumb still tapping as Hagy goes down) doesn't start the next one.
 */
export const RESULT_TAP_DELAY: Ms = 600
/** The install chip (ui/install.ts) shows from this many finished runs on: after the second. */
export const INSTALL_AFTER_RUNS = 2
/**
 * A level-up card (a tap, a click or the keys 1 / 2 / 3) counts only for a press that began at
 * least this long after the cards appeared, so a thumb or key already busy steering never picks
 * one by accident. The cards' entrance takes the same time (style.css).
 */
export const LEVEL_UP_TAP_DELAY: Ms = 400

// ---------- Touch controls (CSS px) ----------

/** A stick thumb this close to where it landed counts as standing still. */
export const STICK_DEAD_ZONE = 8
/** A stick thumb this far from where it landed (or further) is full speed. The drawn ring's radius. */
export const STICK_MAX_RADIUS = 56
/**
 * Where a stick can't start, measured inward from the safe area (the camera's `safe` rect, already
 * clear of the notch and the home indicator). The bottom strip keeps clear of the system's swipe-up
 * gesture (Android's gesture bar reports no inset), the top one is the HUD (a 44 px row with the
 * pause button, the clock and the health bar, then the level and the XP bar under it, then the
 * rage meter, then the boss's health bar while a boss is on, ending 120 px below the safe top),
 * and the side strips are the back-swipe edges.
 */
export const STICK_EDGE_BOTTOM = 32
export const STICK_EDGE_TOP = 132
export const STICK_EDGE_SIDE = 20
