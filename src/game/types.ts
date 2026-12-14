// Shared game types. Pure data, no logic. Later tasks add the run's events and results here.
// The run itself (`Run`) lives in run.ts, Hagy's body in hagy.ts.

import type { CharacterId } from './characters.ts'

/** Milliseconds. Every time in the game is in ms. */
export type Ms = number

/** A point or direction in the world, in metres (top-down; +y points down the screen). */
export interface Vec {
  readonly x: number
  readonly y: number
}

// ---------- Crowd ----------

/**
 * The crowd's ordinary kinds, drawn from sprite sheets. Their display names live in content.ts.
 * `bus` is the fans' bus, which splits into a group of `fan`s when it goes down.
 */
export type ShouterKindId = 'kid' | 'scooter' | 'megaphone' | 'fan' | 'bus'

/**
 * The bosses' kinds (`boss` set in their tuning). A boss kind's id is also its key in content.ts
 * `bosses` (its name and face). On the street `mini-boss` comes at 2:30, `mini-boss-2` at 5:00;
 * the wedding hall has its own two (`uncle`, `dj`) at the same times, the army base its own
 * (`sergeant`, `commander`) and the beach its own (`lifeguard`, `matkot`). The final boss comes at
 * 7:00 (choir.ts; each place has its own twist on its fight): `choir` (The Choir) on the street,
 * `bride-mother` in the hall, `chief` in the base and `beach-king` on the beach. The hidden stadium
 * has its own two (`capo`, `steward`) and its final `stadium-boss`.
 */
export type BossKindId =
  | 'mini-boss'
  | 'mini-boss-2'
  | 'choir'
  | 'uncle'
  | 'dj'
  | 'sergeant'
  | 'commander'
  | 'lifeguard'
  | 'matkot'
  | 'bride-mother'
  | 'chief'
  | 'beach-king'
  | 'capo'
  | 'steward'
  | 'stadium-boss'

/**
 * The static things a boss brings along (`EnemyKindTuning.fixed`): the DJ's `speaker-stack`s and
 * the lifeguard's `lifeguard-tower`. Neither shouters nor bosses: they stand where they were put,
 * worth no XP and no kill.
 */
export type FixedKindId = 'speaker-stack' | 'lifeguard-tower'

/** Every kind the enemy pool holds. */
export type EnemyKindId = ShouterKindId | BossKindId | FixedKindId

/** One kind of shouter's numbers (the table is `ENEMY_KINDS` in tuning.ts). */
export interface EnemyKindTuning {
  readonly id: EnemyKindId
  /** Body radius on the ground, in metres. */
  readonly radius: number
  /** Walking speed toward Hagy, in m/s. */
  readonly speed: number
  /** Health at spawn. */
  readonly health: number
  /** Health Hagy loses on contact. */
  readonly damage: number
  /** XP its token is worth when it goes down. */
  readonly xp: number
  /**
   * A boss (the mini-bosses, the Choir): Hagy Mode and the "חגי" pickup don't silence or freeze it,
   * they take a fixed share of its health and slow it for a moment instead, so neither skips a boss
   * fight; "שריקת סיום" doesn't push it.
   */
  readonly boss: boolean
  /**
   * A final boss (The Choir): beating it wins the run, it leaves no chest, it starts the
   * gathering fight (choir.ts) and extra time leaves it out. Its look is separate (by its id).
   */
  readonly final?: true
  /**
   * A static thing a boss's twist puts down (the DJ's speakers, the lifeguard's tower; boss-moves.ts): it never walks, the
   * crowd and the whistle don't push it and it is never moved as a straggler; any weapon hurts it,
   * but its fall drops no XP and counts as no kill (not in the kills, the rage or the "חגי" roll).
   * It goes when its boss does. Its `speed`, `damage` and `xp` are 0.
   */
  readonly fixed?: true
  /** It shouts (the megaphone people): a cone drawn on the ground, then it hurts (shouts.ts). */
  readonly shout?: ShoutTuning
  /** Going down (through damage, not The Choir's pull) it splits into a group (the fans' bus; bus.ts). */
  readonly split?: SplitTuning
}

/**
 * A shouter's shout: once it is ready and Hagy is within `range` (not touching it), it stops,
 * aims at him and winds up for `windup` ms with its cone drawn on the ground; then it shouts, and
 * Hagy inside the cone takes `damage` (his usual protection, none in Hagy Mode).
 */
export interface ShoutTuning {
  /** The cone's length from its centre, in metres. */
  readonly range: number
  /** The cone's full angle, in radians. */
  readonly arc: number
  /** ms from aiming to the shout: the warning on the ground, while it stands still. */
  readonly windup: Ms
  /** ms from one shout (or its spawn) until it may aim the next. */
  readonly every: Ms
  /** Health Hagy loses to a shout that catches him. */
  readonly damage: number
}

/** What a kind splits into when it goes down (the bus into its fans). */
export interface SplitTuning {
  /** The kind that comes out. */
  readonly kind: ShouterKindId
  /** How many, evenly round where it fell. */
  readonly count: number
  /** How far from where it fell they stand, in metres. */
  readonly spread: number
}

/**
 * One row of a place's crowd table by minute (the street's is `STREET_WAVES` in tuning.ts): from
 * run time `from` until the next row, each kind arrives at its rate, with its health scaled.
 */
export interface Wave {
  /** Run time this row starts at, in ms. Rows are in order of `from`, the first at 0. */
  readonly from: Ms
  /** Spawns per second of each kind, by place in the kinds table (a missing entry is 0; a boss's is 0). */
  readonly rates: readonly number[]
  /** A shouter spawned in this row starts with its kind's health times this. */
  readonly health: number
}

/** A boss coming at a set run time (the street's mini-bosses at 2:30 and 5:00, The Choir at 7:00). */
export interface BossSpec {
  /** Its kind in the kinds table (and its name and face in content.ts). */
  readonly kind: BossKindId
  /** Run time it arrives at, in ms; its warning goes out BOSS_WARNING before. */
  readonly at: Ms
  /**
   * How far straight up the street from Hagy it appears, in metres. Unset: on the spawn
   * rectangle's top edge (off screen), so it walks in. The Choir forms in sight instead.
   */
  readonly ahead?: number
}

/**
 * A boss's signature move (boss-moves.ts): the attack or call a mini-boss's twist makes. The
 * twists (tasks 2.6–2.9) give them their steps: the head shouter's wide `cone`, the fans' chairman's
 * `fan-ring`, the uncle's dance `spin`, the DJ's speakers' `beat`, the sergeant major's `march`,
 * the commander's `strike` circles, the lifeguard's `rescue` ring and his tower `climb`, and the
 * matkot champion's `ball`; in the stadium the capo's `chant` and the steward's `flares`.
 */
export type BossMoveId =
  | 'cone'
  | 'fan-ring'
  | 'spin'
  | 'beat'
  | 'march'
  | 'strike'
  | 'rescue'
  | 'climb'
  | 'ball'
  | 'chant'
  | 'flares'

/** What every twist has: which move it makes, when the first comes and how often the next. */
interface BossMoveBase {
  /** The move (its step in boss-moves.ts). */
  readonly move: BossMoveId
  /** ms from the boss's arrival to its first move. */
  readonly first: Ms
  /** ms from one move to the next. */
  readonly every: Ms
}

/**
 * The head shouter's wide shout (`cone`): once it is due and Hagy is within `range`, he stands,
 * aims at Hagy and winds up for `windup` ms with the cone red on the ground; then it goes off
 * (`damage` to Hagy inside it) and he stands stunned and exposed for `stun` ms. `every` counts
 * from the shout.
 */
export interface ConeMoveTuning extends BossMoveBase {
  readonly move: 'cone'
  /** The cone's length from his centre, in metres. */
  readonly range: number
  /** The cone's full angle, in radians. */
  readonly arc: number
  /** ms from aiming to the shout: the warning on the ground, while he stands still. */
  readonly windup: Ms
  /** Health Hagy loses inside the cone. */
  readonly damage: number
  /** ms he stands stunned after the shout, taking double damage (his weak moment). */
  readonly stun: Ms
}

/**
 * The fans' chairman's guard ring (`fan-ring`): `count` shouters of `kind` called onto a ring
 * `radius` m around him, turning `spin` rad/s and keeping their place on it (the pool's `guard`,
 * honoured by `moveCrowd`). While any of them stands he takes GUARDED_SCALE of the weapons'
 * damage; when the last falls he is exposed for `exposed` ms. A new ring comes `every` ms after a
 * call, once no ring stands and his weak moment is over.
 */
export interface FanRingMoveTuning extends BossMoveBase {
  readonly move: 'fan-ring'
  /** The kind called onto the ring. */
  readonly kind: ShouterKindId
  /** How many, evenly round the ring. */
  readonly count: number
  /** The ring's radius around his centre, in metres. */
  readonly radius: number
  /** How fast the ring turns, in radians a second. */
  readonly spin: number
  /** ms of his weak moment once the ring is broken. */
  readonly exposed: Ms
}

/**
 * The dancing uncle's spin (`spin`): for `duration` ms he dances round in circles `width` m
 * across, going round at `scale` times his walking speed while he still walks at Hagy (so the
 * circles travel across the floor; his touch hurts as usual), then stands dizzy, stunned and
 * exposed, for `dizzy` ms. `every` counts from the spin's start.
 */
export interface SpinMoveTuning extends BossMoveBase {
  readonly move: 'spin'
  /** ms of dancing. */
  readonly duration: Ms
  /** His speed round the circle as a share of his walking speed. */
  readonly scale: number
  /** The circles' width (diameter), in metres. */
  readonly width: number
  /** ms he stands dizzy after it, taking double damage (his weak moment). */
  readonly dizzy: Ms
}

/**
 * The DJ's speakers (`beat`): the first time Hagy comes within `setup` m of him, he puts down
 * `count` of `kind` (a static kind), `spread` m to his sides. From `first` ms after that, every
 * `every` ms each one still standing sends a beat wave: a ring growing at `speed` m/s out to
 * `reach` m, hurting Hagy for `damage` once as its `band`-thick front passes him. With every
 * speaker broken there are no more waves. No weak moment.
 */
export interface BeatMoveTuning extends BossMoveBase {
  readonly move: 'beat'
  /** The static kind put down. */
  readonly kind: FixedKindId
  /** How many (the first to his right, the second to his left; more alternate further out). */
  readonly count: number
  /** How far to his sides each stands, in metres. */
  readonly spread: number
  /** How near Hagy must come before the speakers go down, in metres from the DJ's centre. */
  readonly setup: number
  /** How far a beat wave grows from its speaker's centre, in metres. */
  readonly reach: number
  /** The wave front's thickness as a hit, in metres (back from the front). */
  readonly band: number
  /** How fast the wave grows, in m/s. */
  readonly speed: number
  /** Health Hagy loses to one wave. */
  readonly damage: number
}

/**
 * The sergeant major's march (`march`): once it is due and Hagy is within `range` m, he sends a
 * line of `count` shouters of `kind` (recruits), `gap` m apart one above the other, across the
 * street through Hagy's row: from the spawn rectangle's side he stands on to the other, walking
 * straight at `speed` m/s (the pool's `marchX`, `marchY`), each leaving once past the rectangle.
 * Then he stands alone, stunned and exposed, for `exposed` ms. `every` counts from the call.
 */
export interface MarchMoveTuning extends BossMoveBase {
  readonly move: 'march'
  /** The kind sent marching (the place's look of it: the base's recruits). */
  readonly kind: ShouterKindId
  /** How many in the line. */
  readonly count: number
  /** How far apart their centres are along the line, in metres. */
  readonly gap: number
  /** How fast the line marches, in m/s. */
  readonly speed: number
  /** How near Hagy must be for him to call a line, in metres from his centre. */
  readonly range: number
  /** ms he stands alone after calling, stunned and taking double damage (his weak moment). */
  readonly exposed: Ms
}

/**
 * The commander's strikes (`strike`): once it is due and Hagy is within `range` m, he stands
 * still for `stand` ms calling them in (his weak moment: no double damage, but he holds still) and
 * marks `count` red circles `radius` m wide on the ground near Hagy: one where Hagy stands, the
 * others `spread` m out on either side, across the commander's line to him. Each blows up `fuse`
 * ms later: Hagy (any part of him) inside one then loses `damage`. `every` counts from the call.
 */
export interface StrikeMoveTuning extends BossMoveBase {
  readonly move: 'strike'
  /** How many circles (the first on Hagy, then alternating to his sides, further out for more). */
  readonly count: number
  /** Each circle's radius, in metres. */
  readonly radius: number
  /** How far apart the circles' centres are, in metres. */
  readonly spread: number
  /** ms from marking to the blast: the warning on the ground. */
  readonly fuse: Ms
  /** Health Hagy loses inside a circle as it blows up (once, however many catch him). */
  readonly damage: number
  /** ms he stands still while calling them in. */
  readonly stand: Ms
  /** How near Hagy must be for him to call them, in metres from his centre. */
  readonly range: number
}

/**
 * The lifeguard's rescue ring (`rescue`) and his tower (its `climb`s are only announced). Once it
 * is due and Hagy is within `range` m, he throws his ring at Hagy at `speed` m/s, out to `range`
 * and back to him. If it catches Hagy (any part of him within `size` m of it) it pulls him `pull`
 * m toward the lifeguard over `hold` ms (never closer than touching him), and walking against it
 * cancels at most HAGY_PULL_HOLD of it. `every` counts from the throw. The first time Hagy comes
 * within `setup` m he puts his tower (`tower`, a static kind) down behind him; then every
 * `climbEvery` ms, if it still stands, he walks back to it (giving up after `climbFor` ms) and,
 * reaching it, climbs it and heals `heal` of his full health.
 */
export interface RescueMoveTuning extends BossMoveBase {
  readonly move: 'rescue'
  /** How far the ring flies, and how near Hagy must be for a throw, in metres from his centre. */
  readonly range: number
  /** The ring's speed, out and back, in m/s. */
  readonly speed: number
  /** The ring's catch radius, in metres. */
  readonly size: number
  /** How far a catch pulls Hagy toward him, in metres. */
  readonly pull: number
  /** ms the pull takes. */
  readonly hold: Ms
  /** The static kind he puts down as his tower. */
  readonly tower: FixedKindId
  /** How near Hagy must come before the tower goes down, in metres from his centre. */
  readonly setup: number
  /** ms from the tower going down (and from each climb) to his next walk back to it. */
  readonly climbEvery: Ms
  /** ms he walks back to it at most before giving up. */
  readonly climbFor: Ms
  /** The share of his full health a climb heals. */
  readonly heal: number
}

/**
 * The matkot champion's ball (`ball`): once it is due and Hagy is within `range` m, he hits a
 * ball at Hagy at `speed` m/s. It bounces off the edges of a `width` x `height` m box centred on
 * where he hit it, costing Hagy `damage` once per pass (each leg between bounces) if it touches
 * him (any part of him within `size` m of it); after `bounces` bounces it comes back to him. When
 * it reaches him he is stunned and exposed for `stun` ms (his weak moment). `every` counts from
 * its return.
 */
export interface BallMoveTuning extends BossMoveBase {
  readonly move: 'ball'
  /** How near Hagy must be for a hit, in metres from his centre. */
  readonly range: number
  /** The ball's speed, in m/s. */
  readonly speed: number
  /** The box's width (across the street) and height (along it), in metres. */
  readonly width: number
  readonly height: number
  /** Bounces before it comes back. */
  readonly bounces: number
  /** The ball's touch radius, in metres. */
  readonly size: number
  /** Health Hagy loses to it, once per pass. */
  readonly damage: number
  /** ms he stands stunned once it is back, taking double damage. */
  readonly stun: Ms
}

/**
 * The capo's chant (`chant`): once it is due and Hagy is within `range` m, he leads the stands in a
 * chant for `duration` ms, still walking at Hagy; Hagy (any part of him) within `range` m of him
 * meanwhile walks at `slow` of his speed (hagy.ts `slowHagy`, lingering CHANT_LINGER after he
 * leaves it). As it ends the capo is hoarse: stunned and exposed for `exposed` ms. `every` counts
 * from the chant's start.
 */
export interface ChantMoveTuning extends BossMoveBase {
  readonly move: 'chant'
  /** How near Hagy must be for a chant, and how far it slows him, in metres from his centre. */
  readonly range: number
  /** ms of chanting. */
  readonly duration: Ms
  /** Hagy's speed inside the chant, as a share of his own. */
  readonly slow: number
  /** ms he stands hoarse after it, taking double damage (his weak moment). */
  readonly exposed: Ms
}

/**
 * The steward's flare ring (`flares`): once it is due and Hagy is within `range` m, he lights a
 * ring of flares `radius` m round where Hagy stands, open on a gap `gap` radians wide on the side
 * toward the steward. The flares spark for `fuse` ms (the warning: they don't burn yet), then burn
 * for `burn` ms: Hagy (any part of him) touching the ring outside its gap, within `size` m of its
 * line, loses `damage` (a touch: once per protection window). Lighting it, he stands stunned and
 * exposed for `exposed` ms (his weak moment, through the gap). `every` counts from the lighting.
 */
export interface FlareMoveTuning extends BossMoveBase {
  readonly move: 'flares'
  /** How near Hagy must be for a ring, in metres from his centre. */
  readonly range: number
  /** The ring's radius round where Hagy stood, in metres. */
  readonly radius: number
  /** How far from the ring's line the flames reach, in metres. */
  readonly size: number
  /** The gap's full angle, in radians, centred on the steward's side. */
  readonly gap: number
  /** ms of sparking before it burns: the warning. */
  readonly fuse: Ms
  /** ms it burns. */
  readonly burn: Ms
  /** Health Hagy loses to a touch of the burning ring. */
  readonly damage: number
  /** ms he stands stunned after lighting it, taking double damage (his weak moment). */
  readonly exposed: Ms
}

/**
 * A move with no step of its own: only its timing. `climb` is the lifeguard's tower climb, part of
 * his `rescue` twist (only its `bossMove` event carries the id).
 */
export interface PlainMoveTuning extends BossMoveBase {
  readonly move: Exclude<
    BossMoveId,
    'cone' | 'fan-ring' | 'spin' | 'beat' | 'march' | 'strike' | 'rescue' | 'ball' | 'chant' | 'flares'
  >
}

/**
 * One boss kind's twist (`RunConfig.bosses.moves`, by kind), by its move: when the first comes,
 * how often the next, and the move's own numbers (all in tuning.ts).
 */
export type BossMoveTuning =
  | ConeMoveTuning
  | FanRingMoveTuning
  | SpinMoveTuning
  | BeatMoveTuning
  | MarchMoveTuning
  | StrikeMoveTuning
  | RescueMoveTuning
  | BallMoveTuning
  | ChantMoveTuning
  | FlareMoveTuning
  | PlainMoveTuning

/** The bosses' twists by kind; a kind left out makes no moves (boss-moves.ts `NO_MOVES` has none). */
export type BossMoves = { readonly [K in BossKindId]?: BossMoveTuning }

// ---------- Places ----------

/**
 * The places a run can be in, in the order they open (game/places.ts): each is opened by winning
 * the one before (progress/unlocks.ts), except the hidden `stadium`, opened by a secret. A place's
 * id is also its key in content.ts `places` and in the save (`placesWon`, `bestExtra`): don't
 * rename one once players have saves.
 */
export type PlaceId = 'street' | 'hall' | 'base' | 'beach' | 'stadium'

/** The floor a place is drawn on (render/floor.ts paints each). */
export type FloorId = 'street' | 'hall' | 'base' | 'beach' | 'stadium'

// ---------- The daily game ----------

/**
 * The daily game's twists (game/daily.ts `DAILY_TWISTS`, `applyTwist`): one a day, drawn with the
 * place. A day's twist is drawn by its place in that list: don't reorder or rename one.
 */
export type DailyTwistId =
  | 'fast-crowd'
  | 'no-food'
  | 'rage-full'
  | 'glass'
  | 'swarm'
  | 'magnet'
  | 'heavy'
  | 'feast'
  | 'lone-wolf'
  | 'early-bosses'

/** A daily run (game/daily.ts `dailyConfig`): the day it counts for and whether it is that day's first try. */
export interface DailyRun {
  /** The day's key, the local date as `YYYY-MM-DD` (`dayKey`), taken when the run started. */
  readonly day: string
  /** The day's first try (it pays the bonus); a later one is practice. */
  readonly first: boolean
}

/**
 * The fun modes cheat words turn on (ui/settings.ts: a device setting, never in the save): looks
 * only, read by the scene and never by the sim. A run with any of them on is settled for its coins
 * alone (progress/economy.ts `recordRun`), and the daily game never has them.
 */
export interface RunCheats {
  /** `bobble`: every bobblehead (whoever is played, the bosses) wears a much bigger head. */
  readonly bigHeads: boolean
  /** `giant`: whoever is played is drawn GIANT_HAGY_SCALE times his size (his body in the sim is unchanged). */
  readonly giantHagy: boolean
}

/** A cheat's id: one of `RunCheats`' switches. */
export type CheatId = keyof RunCheats

// ---------- Street objects ----------

/**
 * The breakable things standing around Hagy (objects.ts). Drawn, not named. Each place has its own
 * (`ObjectTuning.kinds`): the street's bin, kiosk and chairs; the wedding hall's round table,
 * speaker and balloons; the army base's sandbags, crate and jerrycans; the beach's umbrella,
 * cooler and deckchair; the stadium's ad board, drum and seats.
 */
export type ObjectKindId =
  | 'bin'
  | 'kiosk'
  | 'chairs'
  | 'round-table'
  | 'speaker'
  | 'balloons'
  | 'sandbags'
  | 'crate'
  | 'jerrycans'
  | 'umbrella'
  | 'cooler'
  | 'deckchair'
  | 'ad-board'
  | 'drum'
  | 'seats'

/** One kind of street object's numbers (the table is `OBJECT_KINDS` in tuning.ts). */
export interface ObjectKindTuning {
  readonly id: ObjectKindId
  /** Its footprint's radius on the ground, in metres (what a weapon must touch to break it). */
  readonly radius: number
}

/**
 * What a broken object leaves (one seeded draw per break, objects.ts): food or a magnet on the
 * ground where it stood (loot.ts), or a pile of "שקט" tokens scattered around that spot.
 */
export type ObjectDrop = 'food' | 'xp' | 'magnet'

// ---------- Loot ----------

/**
 * What lies on the ground until Hagy walks over it (loot.ts). Never times out, never flies. A
 * `chest` is left where a mini-boss fell (bosses.ts), a `small-chest` (one reward, no reel) where
 * an elite fell (events.ts); what they give is chest.ts's.
 */
export type LootKindId = 'food' | 'magnet' | 'chest' | 'small-chest'

/**
 * Food's looks, picked by the drop's draw from the place's own (`ObjectTuning.foods`); all heal
 * the same. Their shown names live in content.ts.
 */
export type FoodLook =
  | 'falafel'
  | 'watermelon'
  | 'ice-pop'
  | 'skewer'
  | 'cake'
  | 'bourekas'
  | 'schnitzel'
  | 'loof'
  | 'wafer'
  | 'corn'
  | 'beigele'
  | 'limonana'
  | 'seeds'
  | 'hot-dog'
  | 'shawarma'

/** Where a heal came from: food eaten off the street, the level-up health filler, or a chest. */
export type HealSource = 'food' | 'filler' | 'chest'

/**
 * What an opened chest gave (chest.ts): a ready evolution (`weapon` turned into `evolved`), a ready
 * merge (two evolved weapons turned into `merged`), one level on a weapon or passive he holds
 * (`level` is its new level), health (`amount` given), or, with no health to give, coins (`amount`
 * added to the run's coins).
 */
export type ChestReward =
  | { readonly kind: 'evolve'; readonly weapon: WeaponId; readonly evolved: EvolvedWeaponId }
  | { readonly kind: 'merge'; readonly merged: MergedWeaponId }
  | { readonly kind: 'weapon'; readonly id: WeaponId; readonly level: number }
  | { readonly kind: 'passive'; readonly id: PassiveId; readonly level: number }
  | { readonly kind: 'health'; readonly amount: number }
  | { readonly kind: 'coins'; readonly amount: number }

// ---------- Weapons ----------

/** The weapons a run can hold. */
export type WeaponId = 'card' | 'whistle' | 'steam' | 'slipper' | 'var' | 'flag' | 'penalty' | 'stopwatch' | 'rulebook'

/**
 * The passives (passives.ts folds their numbers into `run.stats`); a weapon's partner is one of them.
 * `quiet-reach` is the "quiet magnet" (a wider "שקט" pickup), named so it never reads like the
 * `magnet` drop. `luck` (more critical hits, bigger chests), `armour` (less from each hit), `amount`
 * (one more of every weapon's things) and `duration` (the weapons' effects last longer) are the
 * partners of the weapons Phase 4 adds.
 */
export type PassiveId =
  | 'pocket'
  | 'lungs'
  | 'legs'
  | 'second-wind'
  | 'sharp-eye'
  | 'hot-blood'
  | 'quiet-reach'
  | 'luck'
  | 'armour'
  | 'amount'
  | 'duration'

/**
 * A weapon's evolved form: the red card (bounces between shouters), "שריקת סיום" (a wider ring
 * that pushes back), the sauna (steam's: a wider, hotter aura that slows whoever stands in it), the
 * slipper storm (a ring of big slippers whirling out all round Hagy and back) and "VAR מכל הזוויות"
 * (the VAR's: two longer beams sweeping the whole circle round him), "קו נבדל" (the flag's: two
 * longer lines crossing ahead of him), "פנדל!" (the penalty spot's: traps that explode in a ring),
 * "זמן פציעות" (the stopwatch's: a wider, longer freeze that also hurts) and "ספר החוקים המלא" (the
 * rulebook's: twice the books on a wider orbit). "VAR אינסופי" (`endless-var`) is the secret one:
 * "VAR מכל הזוויות" evolving again (weapons.ts `SECRET`), its beams turning without a stop.
 */
export type EvolvedWeaponId =
  | 'red-card'
  | 'final-whistle'
  | 'sauna'
  | 'slipper-storm'
  | 'all-angles'
  | 'offside-line'
  | 'penalty-kick'
  | 'injury-time'
  | 'full-rulebook'
  | 'endless-var'

/**
 * Two evolved weapons merged into one (`MERGES`, weapons.ts): "שיפוט מלא" (the red card
 * with "VAR מכל הזוויות") and "סערה וסיום" (the slipper storm with "שריקת סיום"). It fires both
 * evolved forms, each at its own numbers, from one slot.
 */
export type MergedWeaponId = 'full-judgement' | 'storm-finale'

/** What every weapon's level has: what one hit costs a shouter, and the time between uses. */
export interface WeaponLevel {
  readonly damage: number
  readonly cooldown: Ms
}

/** One level of the yellow card (the table is `CARD_LEVELS` in tuning.ts). */
export interface CardLevel extends WeaponLevel {
  /** Cards per throw, fanned around the aim. */
  readonly count: number
  /** Shouters a card passes through after the first it hits (0: it stops at the first). */
  readonly pierce: number
  /** m/s. */
  readonly speed: number
  /** How far a card flies before it's gone, in metres. */
  readonly range: number
}

/** One level of the whistle (the table is `WHISTLE_LEVELS` in tuning.ts). */
export interface WhistleLevel extends WeaponLevel {
  /** How far the ring wave grows from where it was blown before it's gone, in metres. */
  readonly radius: number
  /** How fast the ring grows, in m/s. */
  readonly speed: number
}

/** One level of the steam aura (the table is `STEAM_LEVELS` in tuning.ts); `cooldown` is the time between ticks. */
export interface SteamLevel extends WeaponLevel {
  /** The aura's radius around Hagy's centre, in metres (a shouter whose body reaches into it is hurt). */
  readonly radius: number
}

/** One level of Mom's slipper (the table is `SLIPPER_LEVELS` in tuning.ts). */
export interface SlipperLevel extends WeaponLevel {
  /** Slippers per throw: the first along his facing, a second straight behind him. */
  readonly count: number
  /** Shouters it passes through after the first, on each leg (out, then back). */
  readonly pierce: number
  /** m/s, out and back. */
  readonly speed: number
  /** How far it flies out before it turns back to Hagy, in metres. */
  readonly range: number
}

/**
 * One level of the VAR beam (the table is `VAR_LEVELS` in tuning.ts): a line from Hagy that sweeps
 * an arc across the nearest shouter, hitting each shouter it passes once per sweep.
 */
export interface VarLevel extends WeaponLevel {
  /** How far the beam reaches from Hagy's centre, in metres (it fires only at something this close). */
  readonly length: number
  /** The angle one sweep turns through, in radians, centred on the target. */
  readonly arc: number
  /** How long one sweep takes, in ms (well under `cooldown`). */
  readonly sweep: Ms
}

/**
 * One level of the offside flag (the table is `FLAG_LEVELS` in tuning.ts): a line planted across
 * Hagy's facing that the crowd can't cross, hurting whoever touches it on a tick (`damage` a tick).
 */
export interface FlagLevel extends WeaponLevel {
  /** The line's length, in metres. */
  readonly length: number
  /** How long a line stays, in ms. */
  readonly life: Ms
}

/**
 * One level of the penalty spot (the table is `PENALTY_LEVELS` in tuning.ts): a trap dropped where
 * Hagy stands every cooldown, lying still until shouters step on it (`damage` each).
 */
export interface PenaltyLevel extends WeaponLevel {
  /** Traps lying at once at most; a drop past it takes the oldest away. */
  readonly count: number
  /** Shouters it hits after the first before it's gone (0: the first one sets it off). */
  readonly pierce: number
  /** How long a trap lies before it's gone untouched, in ms. */
  readonly life: Ms
}

/**
 * One level of the stopwatch (the table is `STOPWATCH_LEVELS` in tuning.ts): every cooldown, a pulse
 * round Hagy freezes every shouter in `radius` for `freeze` ms (bosses only walk slowed). The plain
 * stopwatch hurts nobody: its `damage` is 0.
 */
export interface StopwatchLevel extends WeaponLevel {
  /** The pulse's radius round Hagy's centre, in metres (a shouter whose body reaches in is frozen). */
  readonly radius: number
  /** How long a shouter it reaches stands frozen (a boss walks slowed), in ms. */
  readonly freeze: Ms
}

/**
 * One level of the rulebook (the table is `RULEBOOK_LEVELS` in tuning.ts): every cooldown, `count`
 * books circle Hagy at `radius` for `orbit` ms, each body they pass taking `damage` (at most once
 * per the rulebook's `rehit` ms).
 */
export interface RulebookLevel extends WeaponLevel {
  /** Books on the orbit, evenly round Hagy. */
  readonly count: number
  /** The orbit's radius round Hagy's centre, in metres. */
  readonly radius: number
  /** How long one use's books circle, in ms. */
  readonly orbit: Ms
}

// ---------- Offers ----------

/** The small rewards that fill a level-up with fewer than 3 real choices. */
export type FillerId = 'health' | 'rage' | 'vacuum' | 'coins'

/** One level-up card. */
export type Offer =
  /** A weapon: new (`level` 1, under the weapon cap) or the next level of one he holds. */
  | { readonly kind: 'weapon'; readonly id: WeaponId; readonly level: number }
  /** A passive: new (`level` 1, under the passive cap) or the next level of one he holds. */
  | { readonly kind: 'passive'; readonly id: PassiveId; readonly level: number }
  /**
   * A weapon at its top level whose partner passive he holds turns into its evolved form; with
   * `secret`, an evolved weapon turns into the secret form (weapons.ts `SECRET`), its card unnamed.
   */
  | { readonly kind: 'evolve'; readonly id: WeaponId; readonly secret?: true }
  /** Both evolved weapons of a merge (`MERGES`) held: they become one merged weapon, freeing a slot. */
  | { readonly kind: 'merge'; readonly id: MergedWeaponId }
  /** A small reward: some health, a rage top-up, every "שקט" token on the street flying to him, or a few coins. */
  | { readonly kind: 'filler'; readonly id: FillerId }

/** An open level-up: the level just reached and its 3 different cards, until one is picked. */
export interface Choice {
  readonly level: number
  readonly offers: readonly Offer[]
}

/**
 * A chest opened with its reel (chest.ts `openChest`): its size and the rewards it already gave,
 * in order. The run holds while it is open, until a `closeChest`.
 */
export interface OpenChest {
  readonly size: number
  readonly rewards: readonly ChestReward[]
}

/**
 * A card on the wandering seller's stall (game/seller.ts): a level-up card (a weapon or passive,
 * new or its next level, or the health filler) and its price in coins; `bought` once Hagy bought it.
 */
export interface SellerCard {
  readonly offer: Offer
  readonly price: number
  bought: boolean
}

// ---------- Input ----------

/** What the player did since the last step, in order. */
export type InputAction =
  /** Where the stick or keys point now; length 0 (standing) to 1 (full speed). */
  | { type: 'move'; vector: Vec }
  /** Let go of everything (pause, level-up cards): stop moving. */
  | { type: 'releaseAll' }
  /** Pick one of the level-up cards, by its place (0 to 2, or 3 with the shop's 4th card). */
  | { type: 'choose'; index: 0 | 1 | 2 | 3 }
  /** Roll the open level-up's cards again (only with a reroll left this run; offers.ts `rerollChoice`). */
  | { type: 'reroll' }
  /**
   * Block card `index` of the open level-up (a weapon or passive card, with a block left this run;
   * offers.ts `blockOffer`): its item is never offered again and a new card takes its place.
   */
  | { type: 'block'; index: 0 | 1 | 2 | 3 }
  /** Close the open chest's reel (chest.ts `closeChest`): the run goes on, or a level-up reached meanwhile opens. */
  | { type: 'closeChest' }
  /**
   * Buy card `index` of the wandering seller's open stall (game/seller.ts `buyFromSeller`): only
   * with the coins for it, and while it is still offered; the stall stays open.
   */
  | { type: 'buy'; index: 0 | 1 | 2 }
  /** Walk on from the seller's stall (game/seller.ts `leaveSeller`): he leaves, and the run goes on (or a level-up reached meanwhile opens). */
  | { type: 'leaveSeller' }

export type StepInput = readonly InputAction[]

// ---------- Looks ----------

/**
 * A hat any character can wear: looks only, it changes no number (it is never in the run's config;
 * the scene reads the save's pick). Each is opened by an achievement (progress/achievements.ts),
 * listed in `HAT_IDS` (game/characters.ts), drawn from the props' kit (render/boss-props.ts
 * `HAT_PROPS`) and picked under the characters (ui/characters.ts, progress/characters.ts `pickHat`).
 */
export type HatId = 'cap' | 'crown' | 'party-hat' | 'beret' | 'headphones'

// ---------- Results ----------

/**
 * How a run ended: its summary, for the result screen, the coins and the lifetime stats
 * (progress/economy.ts) and later the share card.
 */
export interface RunResult {
  /** True only for beating The Choir (choir.ts); health 0 is a loss (and how extra time always ends). */
  readonly won: boolean
  /** The place it was played in. */
  readonly place: PlaceId
  /** An extra-time run (no Choir; its time is its score, the best one per place kept in the save). */
  readonly extra: boolean
  /** Run time when it ended, in ms. */
  readonly elapsed: Ms
  /** Hagy's level when it ended, from 1. */
  readonly level: number
  /** Shouters he silenced. */
  readonly kills: number
  /** Hits that cost him health (a touch, a shout, a letter), however much each cost. Healing doesn't undo one. */
  readonly hitsTaken: number
  /** Weapons that evolved, by a card or a chest. */
  readonly evolutions: number
  /** Bosses that went down (the mini-bosses and The Choir). */
  readonly bossesBeaten: number
  /** Coins found during the run (the coins filler, a chest's coins and its jackpot), before the run's own pay. */
  readonly coins: number
  /** Chests he opened. */
  readonly chests: number
  /**
   * The weapons he held, by id, in the order he got them (an evolved one by its evolved id, a merged
   * one by its merged id; the weapon merged into it is not listed apart).
   */
  readonly weapons: readonly (WeaponId | EvolvedWeaponId | MergedWeaponId)[]
  /** A daily run's day and first try (`RunConfig.daily`); `null` for any other run. */
  readonly daily: DailyRun | null
  /** The place's level it was played at (`RunConfig.placeLevel`): 0, the base, for extra time and the daily. */
  readonly placeLevel: number
  /** Coins spent at the wandering seller (game/seller.ts); the run's pay is that much less (progress/pay.ts `coinsFor`). */
  readonly spent: number
  /** Jackpots: chests whose reel landed on the biggest size (chest.ts). */
  readonly jackpots: number
  /** Elite shouters that went down (events.ts; each left a small chest). */
  readonly elites: number
  /** Who was played (`RunConfig.character`): `hagy` for the daily game. */
  readonly character: CharacterId
  /**
   * What the run met, for the album, as ids in a fixed order (game/met.ts `runMet`:
   * `shouter:<place>:<kind>`, `weapon:<id>`, `evolution:<id>`, `merge:<id>`, `food:<look>`,
   * `boss:<id>`, `character:<id>`); settling adds the new ones to the save (progress/album.ts).
   */
  readonly met: readonly string[]
  /** A cheat was on (`RunConfig.cheats`): the run pays its coins and counts for nothing else. */
  readonly cheated: boolean
}

// ---------- Events ----------

/**
 * The shouters silenced in one step, however many: a count, plus where the first few went down
 * (`x[0..shown)`, `y[0..shown)`, at most the arrays' length) for effects. A run makes one of these
 * and refills it every step, so it is never one event per shouter and never a new object.
 */
export interface KillsEvent {
  readonly type: 'kills'
  count: number
  shown: number
  readonly x: Float64Array
  readonly y: Float64Array
}

/**
 * The weapons' hits in one step: `count` of them listed (`x`, `y` where the shouter stood, the
 * `amount` dealt, `crit` 1 for a critical hit), at most the arrays' length. A run makes one and
 * refills it every step, so it is never one event per hit and never a new object.
 */
export interface HitsEvent {
  readonly type: 'hits'
  count: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly amount: Float64Array
  readonly crit: Uint8Array
}

/**
 * The XP Hagy picked up in one step, however many tokens reached him: their total. A run makes
 * one of these and refills it every step (sent only when he picked any up), so it is never one
 * event per token and never a new object.
 */
export interface XpEvent {
  readonly type: 'xp'
  amount: number
}

/**
 * What a step produced, for sound, effects and the HUD. `step` returns them in a list it reuses
 * every step, so read them before the next step. Later tasks add the rest.
 */
export type GameEvent =
  /** Shouters silenced this step (the run's one reused `KillsEvent`). */
  | KillsEvent
  /**
   * The weapons' hits this step, the biggest kept when there were more than fit (the run's one
   * reused `HitsEvent`, game/hits.ts), sent right after `kills`. Hagy Mode's clear lists none.
   */
  | HitsEvent
  /** XP picked up this step (the run's one reused `XpEvent`), before any `levelUp` it brings. */
  | XpEvent
  /**
   * Hagy reached `level`: the run holds the choice (`run.choice`, the same `offers`) and advances
   * nothing until a `choose` picks one. Two level-ups in a row send this once per level.
   */
  | { type: 'levelUp'; level: number; offers: readonly Offer[] }
  /**
   * The open level-up's cards were rolled again (the run's one reroll): the choice for `level`
   * now holds these `offers` and stays open.
   */
  | { type: 'reroll'; level: number; offers: readonly Offer[] }
  /**
   * Card `index` of the open level-up was blocked: `blocked` (`weapon:<id>` / `passive:<id>`) is
   * never offered again this run, and the choice for `level` now holds these `offers` (a new card
   * at `index`) and stays open.
   */
  | { type: 'block'; level: number; index: number; blocked: string; offers: readonly Offer[] }
  /**
   * A level-up card turned weapon `weapon` into its evolved form `evolved` (it keeps its slot and
   * is used at once in its new form).
   */
  | { type: 'evolve'; weapon: WeaponId; evolved: EvolvedWeaponId }
  /**
   * A level-up card or a chest merged evolved weapon `partner` into evolved weapon `weapon`, which
   * became `merged` (it keeps its slot, `partner`'s is free, and both forms are used at once).
   */
  | { type: 'merge'; weapon: WeaponId; partner: WeaponId; merged: MergedWeaponId }
  /** A shouter's touch cost Hagy `damage`, leaving `health`; he is protected for a moment. */
  | { type: 'hurt'; damage: number; health: number }
  /**
   * Health 0, but the run's revive brought Hagy back (right after the `hurt` that took it, instead
   * of `runOver`): `health` is what he has now, and `cleared` ordinary shouters within `radius`
   * metres of him are gone (no XP, no kill). He is protected for a while. One made per revive.
   */
  | { type: 'revive'; health: number; cleared: number; radius: number }
  /**
   * The rage meter filled and Hagy Mode began: every shouter in view was carded at once (`cleared`
   * of them, each dropping its XP; bosses lost a share of their health and slowed instead), and for
   * a few seconds nothing hurts Hagy and whatever touches him is carded.
   */
  | { type: 'rageStart'; cleared: number }
  /** Hagy Mode is over: touches hurt again and the meter fills from kills again. */
  | { type: 'rageEnd' }
  /**
   * Hagy picked up a "חגי" bubble: for a few seconds every shouter stands still and can't hurt him,
   * and every "שקט" token flies to him; bosses lost a share of their health and slowed instead.
   * Another bubble picked up meanwhile sends this again and starts the calm over.
   */
  | { type: 'hagiStart' }
  /** The "חגי" calm is over: the crowd walks and hurts again. */
  | { type: 'hagiEnd' }
  /**
   * The crowd's table moved on to row `wave` (1 or more; the run starts in row 0 with no event):
   * more shouters and tougher ones from now on. `arrives` is a kind showing up for the first time
   * in this row, or `null`. Drives a short banner.
   */
  | { type: 'wave'; wave: number; arrives: ShouterKindId | null }
  /**
   * Boss `boss` arrives in `lead` ms (BOSS_WARNING, less if the step overshot): a warning banner.
   * It then walks in from up the street (The Choir forms in sight), with its health bar in the HUD.
   */
  | { type: 'bossWarning'; boss: BossKindId; lead: Ms }
  /**
   * Boss `boss` went down at (`x`, `y`), its ground point, for effects. The Choir's comes in the
   * step that wins the run, right before `runOver`. One made per boss, never per frame.
   */
  | { type: 'bossDown'; boss: BossKindId; x: number; y: number }
  /**
   * Boss `boss` makes move `move` (one per attack or call, never per frame), aimed at (`x`, `y`)
   * on the ground (where its warning shows), for the warning effects and sounds (no banner).
   */
  | { type: 'bossMove'; boss: BossKindId; move: BossMoveId; x: number; y: number }
  /**
   * A twist opened boss `boss`'s weak moment: it takes double damage from the weapons for a while
   * (its pool slot's `vulnerable`). One made per weak moment.
   */
  | { type: 'bossExposed'; boss: BossKindId }
  /**
   * A weapon (or Hagy Mode's clear) broke street object `object` standing at (`x`, `y`), its
   * ground point, and it left `drop` there. No kill: it adds nothing to the kills, the rage or the
   * "חגי" roll. One made per broken object, never per frame.
   */
  | { type: 'objectBroken'; object: ObjectKindId; x: number; y: number; drop: ObjectDrop }
  /**
   * Hagy got `amount` health back, leaving `health`: from food he walked over (`look` is its look),
   * the level-up health filler or a chest (`look` null). Regen sends nothing. One made per heal.
   */
  | { type: 'heal'; amount: number; health: number; from: HealSource; look: FoodLook | null }
  /** Hagy walked over a magnet: every resting "שקט" token on the street flies to him. */
  | { type: 'magnet' }
  /**
   * Hagy touched the VAR shrine standing at (`x`, `y`) (game/events.ts): for `duration` ms of run
   * time the crowd spawns twice as fast. Once a run at most.
   */
  | { type: 'shrineStart'; x: number; y: number; duration: Ms }
  /**
   * The shrine's time ran out with Hagy standing at (`x`, `y`): sent right before the `chest` it
   * pays (with its reel, opened where he stands). A loss meanwhile sends none.
   */
  | { type: 'shrineEnd'; x: number; y: number }
  /**
   * The wandering seller (game/seller.ts) appeared at (`x`, `y`): he stands there for `stay` ms of
   * run time. Once a run at most.
   */
  | { type: 'sellerArrive'; x: number; y: number; stay: Ms }
  /**
   * Hagy walked into the seller: the run holds on his stall (`run.seller`, phase `open`, the same
   * `cards`) until a `leaveSeller`.
   */
  | { type: 'sellerOpen'; cards: readonly SellerCard[] }
  /** Card `index` of the seller's stall was bought for `price` coins (given at once); the stall stays open. */
  | { type: 'sellerBuy'; index: number; offer: Offer; price: number }
  /** The seller left from (`x`, `y`): Hagy walked on from his stall, his time ran out, or a boss fight began. */
  | { type: 'sellerLeave'; x: number; y: number }
  /**
   * Hagy opened a chest that lay at (`x`, `y`): it held `size` rewards, all already given, in
   * order (`rewards`); `jackpot` for the biggest size (its coins are added too). Sent after what
   * the rewards themselves send (`evolve` for an evolution, `heal` from `chest` for health). With
   * `reel` the run holds (`run.chest`) until a `closeChest`. One made per chest.
   */
  | {
      type: 'chest'
      size: number
      rewards: readonly ChestReward[]
      jackpot: boolean
      x: number
      y: number
      reel: boolean
    }
  /**
   * The run is over (`run.result` holds the same result); from now on `step` changes nothing.
   * `result.won` is true when The Choir went down, false when Hagy's health ran out.
   */
  | { type: 'runOver'; result: RunResult }
