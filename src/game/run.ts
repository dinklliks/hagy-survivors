// One run: a single mutable object that `step` changes in place, frame by frame, plus the list of
// events the step produced (reused every step, so a frame creates no garbage). It holds Hagy, the
// crowd, his weapons and what they threw, the kills, the "שקט" tokens they dropped, his level and
// XP, the passives he picked, the rage meter and Hagy Mode (rage.ts), the "חגי" bubbles and their
// calm (pickups.ts), the street objects (objects.ts) and the food and magnets they leave and the bosses' chests (loot.ts, chest.ts), the row of the crowd's table by minute (waves.ts), the bosses' schedule
// (bosses.ts), The Choir's fight (choir.ts), the clock and how it ended, and the counts its summary
// reports (`runResult`: kills, hits taken, evolutions, bosses beaten, coins found, chests opened,
// jackpots, elites down).
// A shouter touching Hagy hurts him (then he is protected for a moment), except in Hagy Mode (and,
// during the "חגי" calm, unless it's a boss); so do a megaphone person's shout that catches him
// (shouts.ts), a letter of The Choir's rings and a boss's attack (boss-moves.ts). A fans' bus that goes down splits into its fans
// (bus.ts). From 1:00 a few new shouters are elite (events.ts, its own stream): tougher, and each
// leaves a small chest (1 reward, no hold) where it falls. Once a run, between 3:00 and 6:00, the
// VAR shrine appears near him (events.ts): touched, it doubles the crowd's spawns for 30 s, and
// surviving that opens a chest with its reel where he stands. At about 4:00 the wandering seller
// stands near him for 40 s (seller.ts): walking into him holds the run on his stall, where cards
// are bought with the coins the run has earned (`run.spent`, taken off its pay). At health 0
// the run is lost, unless the run has a revive left (revive.ts: once a run, bought in the shop),
// which brings him back instead; The Choir going down wins it. Either way nothing moves again.
// Reaching a level opens a choice of 3 cards (offers.ts): until a `choose` picks one, a step
// advances nothing; a `reroll` (once a run, bought in the shop) rolls the 3 cards again, and a
// `block` (BLOCKS_PER_RUN a run) takes a weapon or passive card off for the run and deals another. A chest
// opened with its reel holds the run the same way (chest.ts) until a `closeChest`, and the
// seller's stall until a `leaveSeller` (a `buy` keeps it open). With
// "נשימה שנייה" his health creeps back as run time advances (`stats.regen`), never past max health
// and with no event.

import { stepBossMoves, takeBossHurt } from './boss-moves.ts'
import type { CharacterId } from './characters.ts'
import { BOSS_TUNING, createBossState, stepBosses, type BossState, type BossTuning } from './bosses.ts'
import { splitFallen } from './bus.ts'
import { CHEST_TUNING, closeChest, type ChestTuning } from './chest.ts'
import {
  CHOIR_TUNING,
  burstLetters,
  choirBeaten,
  choirCame,
  createChoirState,
  stepChoir,
  type ChoirState,
  type ChoirTuning,
} from './choir.ts'
import {
  clearKills,
  createEnemyPool,
  createKillsEvent,
  fadeFlashes,
  type EnemyPool,
} from './enemies.ts'
import {
  ELITE_TUNING,
  SHRINE_TUNING,
  createShrine,
  dropEliteChests,
  rollElites,
  shrineSpawnScale,
  stepShrine,
  type EliteTuning,
  type ShrineState,
  type ShrineTuning,
} from './events.ts'
import { createGrid, forEachNear, rebuildGrid, type Grid } from './grid.ts'
import {
  SELLER_TUNING,
  buyFromSeller,
  createSeller,
  leaveSeller,
  sellerOpen,
  stepSeller,
  type SellerState,
  type SellerTuning,
} from './seller.ts'
import { clearHits, createHitsEvent, type StepHits } from './hits.ts'
import { HAGY_TUNING, createHagy, stepHagy, type Hagy, type HagyTuning } from './hagy.ts'
import { FOOD_LOOKS, LOOT_TUNING, createLoot, stepLoot, type Loot, type LootTuning } from './loot.ts'
import { runMet } from './met.ts'
import {
  OBJECT_TUNING,
  createStreetObjects,
  stepObjects,
  type ObjectTuning,
  type StreetObjects,
} from './objects.ts'
import { createProjectilePool, stepProjectiles, type ProjectilePool } from './projectiles.ts'
import { OFFER_TUNING, blockOffer, chooseOffer, offerKey, openChoice, rerollChoice, type OfferTuning } from './offers.ts'
import {
  PICKUP_TUNING,
  createHagiPickups,
  rollHagiDrop,
  stepHagi,
  type HagiPickups,
  type PickupTuning,
} from './pickups.ts'
import { PASSIVE_TUNING, statsFor, type OwnedPassive, type PassiveTuning, type RunStats } from './passives.ts'
import { RAGE_TUNING, stepRage, type RageTuning } from './rage.ts'
import { REVIVE_TUNING, reviveHagy, type ReviveTuning } from './revive.ts'
import { createRng, type Rng } from './rng.ts'
import { stepShouts } from './shouts.ts'
import {
  CROWD_TUNING,
  createSpawner,
  moveCrowd,
  spawnCrowd,
  type CrowdTuning,
  type Spawner,
} from './spawner.ts'
import {
  CRIT_CHANCE,
  CRIT_SEED_MIX,
  CROWD_SEED_MIX,
  ENEMY_CAP,
  ENEMY_POOL_SIZE,
  EVENT_SEED_MIX,
  MAX_FRAME_STEP,
} from './tuning.ts'
import { createGrownWave, stepWave, waveAt, type GrownWave } from './waves.ts'
import type {
  BossKindId,
  ChestReward,
  Choice,
  DailyRun,
  EnemyKindTuning,
  GameEvent,
  InputAction,
  KillsEvent,
  Ms,
  OpenChest,
  PlaceId,
  RunCheats,
  RunResult,
  StepInput,
  WeaponId,
  XpEvent,
} from './types.ts'
import { WEAPONS, giveWeapon, shownId, stepWeapons, type OwnedWeapon, type WeaponRegistry } from './weapons.ts'
import { createFlagLines, stepFlagLines, type FlagLines } from './weapons/flag.ts'
import { createPenaltyTraps, stepTraps, type PenaltyTraps } from './weapons/penalty.ts'
import { createRulebookOrbit, stepRulebook, type RulebookOrbit } from './weapons/rulebook.ts'
import { createStopwatchState, stepStopwatch, type StopwatchState } from './weapons/stopwatch.ts'
import { createVarBeam, stepBeam, type VarBeam } from './weapons/var.ts'
import { createWhistleWaves, stepWaves, type WhistleWaves } from './weapons/whistle.ts'
import {
  XP_TUNING,
  createXpTokens,
  stepXpTokens,
  type LevelProgress,
  type XpTokens,
  type XpTuning,
} from './xp.ts'

/**
 * The tuning a run reads, as objects, so permanent upgrades and places can pass changed copies
 * (`{ ...RUN_CONFIG, hagy: { ...HAGY_TUNING, maxSpeed: 5 } }`) without touching `tuning.ts`.
 * Hagy's and the weapons' numbers are read through `run.stats`, which folds the passives in.
 */
export interface RunConfig {
  /**
   * The place the run is in (game/places.ts `placeConfig` sets it with the place's crowd table,
   * bosses, Choir twist and objects); the scene draws its floor, and winning it opens the next.
   */
  readonly place: PlaceId
  /**
   * Extra time (places.ts `extraConfig`): no Choir, the crowd's table keeps rising
   * (`crowd.growth`) and the mini-bosses keep coming (`bosses.repeat`); the result says so.
   */
  readonly extra: boolean
  readonly hagy: HagyTuning
  /** The crowd's kinds, its table by minute and how it walks. */
  readonly crowd: CrowdTuning
  /** The bosses that come at set times, and how long ahead each is announced. */
  readonly bosses: BossTuning
  /** Every weapon's numbers. */
  readonly weapons: WeaponRegistry
  /** What Hagy holds when the run starts (the starting-weapon picker, task 39, changes it). */
  readonly startWeapons: readonly WeaponId[]
  /** Picking up tokens and the level curve (the XP-gain upgrade, task 34, changes it). */
  readonly xp: XpTuning
  /** The level-up cards: the caps, the fillers' sizes, the rerolls a run has (the shop's reroll) and its blocks. */
  readonly offers: OfferTuning
  /** What each passive level gives (passives.ts folds it into `run.stats`). */
  readonly passives: PassiveTuning
  /** The rage meter and Hagy Mode (its boss chunk and slow serve the "חגי" calm too). */
  readonly rage: RageTuning
  /** The "חגי" bubbles: how often they drop, how long they lie, the calm's length. */
  readonly pickups: PickupTuning
  /** The Choir's rings of letters and spat groups (it comes by `bosses`, as a boss kind). */
  readonly choir: ChoirTuning
  /** The street objects: their kinds, how many stand around Hagy, how soon a broken one is replaced. */
  readonly objects: ObjectTuning
  /** Food, magnets and chests on the ground: how many of each may lie there, the reach, food's heal. */
  readonly loot: LootTuning
  /** The chest's sizes, their weights, the jackpot's coins, and whether the run's first chest holds 3. */
  readonly chest: ChestTuning
  /** Coming back at health 0: how many times a run may (the shop's revive), with how much health, the clear. */
  readonly revive: ReviveTuning
  /** The chance a weapon hit is critical (hits.ts), before what the run adds (`run.stats.critChance`). */
  readonly critChance: number
  /** Every weapon's damage times this, before the passives (`statsFor`): 1, or a daily twist's. */
  readonly damageScale: number
  /**
   * Steps the chest's size weights move toward the bigger sizes before the luck passive's
   * (`statsFor` adds them): 0, or the shop's luck (which adds to `critChance` too).
   */
  readonly chestLuck: number
  /** The whistle's and the steam's radius times this, before the lungs passive (`statsFor`): 1, or the shop's area. */
  readonly areaScale: number
  /** Every weapon's cooldown times this, before the hot blood passive (`statsFor`): 1, or the shop's cooldown. */
  readonly cooldownScale: number
  /** The rage meter when the run starts, 0..1 (`run.rage`): 0, or a daily twist's nearly full meter. */
  readonly startRage: number
  /** A daily run's day and first try (game/daily.ts `dailyConfig`); the result carries it. `null`: not a daily run. */
  readonly daily: DailyRun | null
  /**
   * Who is played (characters.ts `withCharacter` folds his numbers in and sets this): `hagy` by
   * default, and always for a daily run.
   */
  readonly character: CharacterId
  /**
   * The place's level (levels.ts `withLevel` folds its effects in and sets this): 0, the base, by
   * default, and always for extra time and the daily game. The result carries it.
   */
  readonly placeLevel: number
  /** Elite shouters (events.ts): from when, how often, how much tougher. */
  readonly elites: EliteTuning
  /** The VAR shrine (events.ts): when it may come, how long its doubled crowd lasts, where it stands. */
  readonly shrine: ShrineTuning
  /** The wandering seller (seller.ts): when he comes, how long he stays, his cards and prices. */
  readonly seller: SellerTuning
  /**
   * The cheats on (ui/settings.ts): looks only, read by the scene alone, never by the sim (so a
   * seed replays the same with or without them). `NO_CHEATS` by default and always for the daily.
   */
  readonly cheats: RunCheats
}

/** No cheat on. */
export const NO_CHEATS: RunCheats = { bigHeads: false, giantHagy: false }

/** Whether any cheat is on. */
export function anyCheat(cheats: RunCheats): boolean {
  return cheats.bigHeads || cheats.giantHagy
}

export const RUN_CONFIG: RunConfig = {
  place: 'street',
  extra: false,
  hagy: HAGY_TUNING,
  crowd: CROWD_TUNING,
  bosses: BOSS_TUNING,
  weapons: WEAPONS,
  startWeapons: ['card'],
  xp: XP_TUNING,
  offers: OFFER_TUNING,
  passives: PASSIVE_TUNING,
  rage: RAGE_TUNING,
  pickups: PICKUP_TUNING,
  choir: CHOIR_TUNING,
  objects: OBJECT_TUNING,
  loot: LOOT_TUNING,
  chest: CHEST_TUNING,
  revive: REVIVE_TUNING,
  critChance: CRIT_CHANCE,
  damageScale: 1,
  chestLuck: 0,
  areaScale: 1,
  cooldownScale: 1,
  startRage: 0,
  daily: null,
  character: 'hagy',
  placeLevel: 0,
  elites: ELITE_TUNING,
  shrine: SHRINE_TUNING,
  seller: SELLER_TUNING,
  cheats: NO_CHEATS,
}

/** Limits from outside the sim that can change during a run (the quality level). */
export interface RunLimits {
  /** No new shouter spawns while this many are alive; nobody is removed when it drops. */
  readonly enemyCap: number
}

export const FULL_LIMITS: RunLimits = { enemyCap: ENEMY_CAP }

export interface Run extends LevelProgress {
  readonly seed: number
  readonly config: RunConfig
  /**
   * The cards' stream (offers.ts `drawInto`), seeded with the run's seed, so a seed and the same
   * picks replay exactly. Nothing else draws from it.
   */
  readonly rng: Rng
  /**
   * The crowd's spawns' own stream (`seed ^ CROWD_SEED_MIX`, spawner.ts `spawnCrowd`), so the cards
   * picked never shift the crowd.
   */
  readonly crowdRng: Rng
  /**
   * The events' own stream (`seed ^ EVENT_SEED_MIX`, events.ts: the shrine's time and angle and the
   * seller's angle when the run is created, then the elites' draws and the seller's cards), so the
   * events never shift the crowd, the cards or the chests.
   */
  readonly eventRng: Rng
  /** The VAR shrine (events.ts): its time, where it stands, the doubled crowd's time left. */
  readonly shrine: ShrineState
  /** The wandering seller (seller.ts): where he stands, his stay left, his stall's cards. */
  readonly seller: SellerState
  readonly hagy: Hagy
  /** The shouters (fixed-size pool, ENEMY_POOL_SIZE slots). */
  readonly enemies: EnemyPool
  /** The shouters by cell, rebuilt at the end of every step's crowd move, so hits see them where they stand. */
  readonly grid: Grid
  readonly spawner: Spawner
  /**
   * The row of `config.crowd.waves` the run is in (from 0; -1 for an empty table); in extra time it
   * goes on past the table's end, into rows grown from the last one.
   */
  wave: number
  /** The grown row the crowd spawns from once extra time is past the table (waves.ts `grownRow`). */
  readonly grown: GrownWave
  /** Where the run is in `config.bosses`, and the boss whose bar shows. */
  readonly boss: BossState
  /** The Choir's fight: when it came, its slot, its letters in flight, the crowd it pulled in. */
  readonly choir: ChoirState
  /** The weapons he holds, in the order he got them. */
  readonly weapons: OwnedWeapon[]
  /** What the weapons threw (fixed-size pool, PROJECTILE_POOL_SIZE slots): cards and slippers. */
  readonly projectiles: ProjectilePool
  /** The whistle's growing rings (fixed-size pool, WHISTLE_WAVE_POOL slots). */
  readonly waves: WhistleWaves
  /** The VAR beam's sweep, while one is on. */
  readonly beam: VarBeam
  /** The offside flag's standing lines (fixed-size pool, FLAG_LINE_POOL slots). */
  readonly flags: FlagLines
  /** The penalty spot's traps (fixed-size pool, PENALTY_TRAP_POOL slots). */
  readonly traps: PenaltyTraps
  /** The stopwatch's pulses still to come from its last use, and its last pulse. */
  readonly stopwatch: StopwatchState
  /** The rulebook's books circling Hagy, and when they last hit each crowd slot. */
  readonly rulebook: RulebookOrbit
  /** Shouters silenced so far. */
  kills: number
  /** Hits that cost Hagy health so far (`hurt` events). */
  hitsTaken: number
  /** Weapons evolved so far (by a card or a chest; offers.ts `applyOffer`). */
  evolutions: number
  /** Bosses gone down so far (bosses.ts `stepBosses`; The Choir here). */
  bossesBeaten: number
  /** Coins found so far (the coins filler, a chest's coins and jackpot); the run's pay is added when it ends (progress/economy.ts). */
  coins: number
  /** Chests opened so far (chest.ts `openChest`). */
  chestsOpened: number
  /** Coins spent at the seller so far (seller.ts); the run's pay is that much less when it ends. */
  spent: number
  /** Jackpots opened (chest.ts: a chest whose size is the biggest). */
  jackpots: number
  /** Elite shouters gone down (events.ts `dropEliteChests` counts each one's small chest). */
  elitesDown: number
  /**
   * 1 at a food look's index (loot.ts `FOOD_LOOKS`) once Hagy ate one this run (loot.ts
   * `stepLoot`), for the album (game/met.ts; the crowd it met is the pool's `spawned`).
   */
  readonly foodsEaten: Uint8Array
  /** This step's kills, refilled every step and sent as the `kills` event when any fell. */
  readonly stepKills: KillsEvent
  /**
   * This step's weapon hits, refilled every step and sent as the `hits` event when any landed,
   * with the critical hits' own stream (`seed ^ CRIT_SEED_MIX`) and chance (`stats.critChance`).
   */
  readonly stepHits: StepHits
  /** This step's XP picked up, refilled every step and sent as the `xp` event when any was. */
  readonly stepXp: XpEvent
  /** The "שקט" tokens the silenced dropped (fixed-size pool, XP_TOKEN_POOL_SIZE slots). */
  readonly tokens: XpTokens
  /** Hagy's level, from 1. */
  level: number
  /**
   * XP toward the next level: below `xpToNext(level, config.xp)`, except while a choice is open,
   * when it may cover the next level too (that choice opens right after the pick).
   */
  xp: number
  /** The passives he holds, in the order he got them. */
  readonly passives: OwnedPassive[]
  /**
   * The numbers the weapons and Hagy read: the config with the passives folded in (`statsFor`).
   * Recomputed on every pick (offers.ts `chooseOffer`), never per frame.
   */
  stats: RunStats
  /**
   * The rage meter, 0..1: kills outside Hagy Mode and the rage filler card fill it; full, it starts
   * Hagy Mode and empties (rage.ts).
   */
  rage: number
  /** ms of Hagy Mode left; 0 while it is off (`isRaging`). */
  rageLeft: Ms
  /** The "חגי" bubbles lying on the street (fixed-size pool, HAGI_POOL_SIZE slots, with their own chance). */
  readonly pickups: HagiPickups
  /** ms of the "חגי" calm left; 0 while it is off (`isHagiCalm`). */
  hagiLeft: Ms
  /** The street objects standing around Hagy (fixed-size pool, OBJECT_POOL_SIZE slots, with their own chance). */
  readonly objects: StreetObjects
  /** Food and magnets the broken objects left, and the chests the bosses left, on the ground (fixed-size pool, LOOT_POOL_SIZE slots). */
  readonly loot: Loot
  /** The open level-up (its 3 cards), or `null` while the run goes on. */
  choice: Choice | null
  /** The chest whose reel is open (its size and rewards, already given), or `null`; the run holds while it is set. */
  chest: OpenChest | null
  /** Rerolls of the level-up's cards left this run (`config.offers.rerolls` at the start). */
  rerolls: number
  /** Blocks of a level-up card left this run (`config.offers.blocks` at the start). */
  blocks: number
  /** What the run's blocks took off (`weapon:<id>` / `passive:<id>`, in order): never offered again. */
  readonly blocked: string[]
  /** Revives left this run (`config.revive.count` at the start). */
  revives: number
  /** Where the stick or keys point now (the last `move`), length 0..1. */
  readonly move: { x: number; y: number }
  /** Run time, in ms: only steps advance it, so pauses and the cards never count. */
  elapsed: Ms
  /** How the run ended, set once by the step that ended it; `null` while it goes on. */
  result: RunResult | null
  /** The last step's events. `step` empties and refills this same list. */
  readonly events: GameEvent[]
}

export function createRun(seed: number, config: RunConfig = RUN_CONFIG): Run {
  const weapons: OwnedWeapon[] = []
  for (const id of config.startWeapons) giveWeapon(weapons, id)
  const tokens = createXpTokens()
  const passives: OwnedPassive[] = []
  const stats = statsFor({ config, passives })
  const eventRng = createRng((seed ^ EVENT_SEED_MIX) >>> 0)
  // The shrine's draws come first, so the elites' (one a spawn) never move them.
  const shrine = createShrine(eventRng, config.shrine)
  // Then the seller's (his angle), also before any elite's.
  const seller = createSeller(eventRng)
  return {
    seed,
    config,
    rng: createRng(seed),
    crowdRng: createRng((seed ^ CROWD_SEED_MIX) >>> 0),
    eventRng,
    shrine,
    seller,
    hagy: createHagy(stats.hagy),
    enemies: createEnemyPool(ENEMY_POOL_SIZE, tokens),
    grid: createGrid(ENEMY_POOL_SIZE),
    spawner: createSpawner(config.crowd.kinds.length),
    wave: waveAt(config.crowd.waves, 0, config.crowd.growth),
    grown: createGrownWave(config.crowd.kinds.length),
    boss: createBossState(),
    choir: createChoirState(),
    weapons,
    projectiles: createProjectilePool(),
    waves: createWhistleWaves(),
    beam: createVarBeam(),
    flags: createFlagLines(),
    traps: createPenaltyTraps(),
    stopwatch: createStopwatchState(),
    rulebook: createRulebookOrbit(),
    kills: 0,
    hitsTaken: 0,
    evolutions: 0,
    bossesBeaten: 0,
    coins: 0,
    chestsOpened: 0,
    spent: 0,
    jackpots: 0,
    elitesDown: 0,
    foodsEaten: new Uint8Array(FOOD_LOOKS.length),
    stepKills: createKillsEvent(),
    stepHits: createHitsEvent(createRng((seed ^ CRIT_SEED_MIX) >>> 0), stats.critChance),
    stepXp: { type: 'xp', amount: 0 },
    tokens,
    level: 1,
    xp: 0,
    passives,
    stats,
    rage: Math.min(1, Math.max(0, config.startRage)),
    rageLeft: 0,
    pickups: createHagiPickups(seed),
    hagiLeft: 0,
    objects: createStreetObjects(seed),
    loot: createLoot(),
    choice: null,
    chest: null,
    rerolls: config.offers.rerolls,
    blocks: config.offers.blocks,
    blocked: [],
    revives: config.revive.count,
    move: { x: 0, y: 0 },
    elapsed: 0,
    result: null,
    events: [],
  }
}

/**
 * Advances `run` in place by `dt` ms (clamped to 0..MAX_FRAME_STEP), after applying `input` in
 * order. Returns the run's event list, refilled for this step. A 0 ms step only applies the input.
 * Once the run is over (`run.result` set) a step changes nothing and returns no events.
 *
 * The Choir going down wins the run in that step, before anything else can hurt Hagy
 * (`bossDown`, then `runOver`).
 *
 * While a level-up choice is open (`run.choice`), a step only applies the input and advances
 * nothing. A `choose` picks a card; at most one counts per step, so a second one can't pick from
 * a choice that the first one's pick opened. A `reroll` rolls the open choice's cards again (with
 * a reroll left); one counts per step, and none after that step's pick, so it never rolls a
 * choice the player hasn't seen. A `block` takes one card off and deals another in its place
 * (with a block left); a reroll or a block counts once per step between them, and neither after
 * that step's pick, so neither touches a card the player hasn't seen. If the pick leaves no choice
 * open, the step goes on with its time as usual.
 *
 * While a chest's reel is open (`run.chest`) the run holds the same way (`held`). A `closeChest`
 * closes it and opens a level-up reached meanwhile; a `choose`, `reroll` or `block` after it in
 * the same step doesn't count, so neither touches cards the player hasn't seen.
 *
 * While the seller's stall is open (`run.seller`, seller.ts) the run holds too. A `buy` buys one of
 * its cards (one a step); a `leaveSeller` sends him away and opens a level-up reached meanwhile,
 * and like `closeChest` nothing after it in the same step picks, deals or buys.
 */
export function step(run: Run, dt: Ms, input: StepInput, limits: RunLimits): readonly GameEvent[] {
  run.events.length = 0
  if (run.result !== null) return run.events
  let picked = false
  let dealt = false
  let closed = false
  for (const action of input) {
    if (action.type === 'choose') {
      if (!picked && !closed && run.choice !== null) picked = chooseOffer(run, action.index)
    } else if (action.type === 'reroll') {
      if (!picked && !dealt && !closed) dealt = rerollChoice(run)
    } else if (action.type === 'block') {
      if (!picked && !dealt && !closed) dealt = blockOffer(run, action.index)
    } else if (action.type === 'closeChest') {
      if (!closed) closed = closeChest(run)
    } else if (action.type === 'buy') {
      if (!picked && !dealt && !closed) dealt = buyFromSeller(run, action.index)
    } else if (action.type === 'leaveSeller') {
      if (!closed) closed = leaveSeller(run)
    } else {
      applyAction(run, action)
    }
  }
  if (held(run)) return run.events

  const ms = Math.min(MAX_FRAME_STEP, Math.max(0, dt))
  if (ms > 0) {
    const { hagy, config, stats } = run
    stepHagy(hagy, run.move.x, run.move.y, ms, stats.hagy)
    // Second wind: health back for the step's time, capped at max (no event: the bar just creeps up).
    if (stats.regen > 0) hagy.health = Math.min(stats.hagy.maxHealth, hagy.health + (stats.regen * ms) / 1000)
    run.elapsed += ms
    // The crowd's table by minute: this step spawns from the row its end falls in. Once The Choir
    // has come, only it brings shouters (its spat groups).
    const wave = stepWave(run)
    if (!choirCame(run)) {
      // The VAR shrine's doubled crowd, while it runs, through the same spawns (events.ts).
      const scale = shrineSpawnScale(run)
      spawnCrowd(run.spawner, run.enemies, run.crowdRng, hagy.x, hagy.y, ms, limits.enemyCap, wave, config.crowd, scale)
      // Some of the new shouters are elite (events.ts, from its own stream).
      rollElites(run)
    }
    // During the "חגי" calm the crowd stands still (bosses walk, slowed).
    moveCrowd(run.enemies, run.grid, hagy.x, hagy.y, stats.hagy.radius, ms, config.crowd, run.hagiLeft > 0, run.flags)
    rebuildGrid(run.grid, run.enemies, hagy.x, hagy.y)
    hitCrowd(run, ms)
    // The final boss (The Choir) down: the run is won, right there (a touch this step can't take
    // it back). Its `bossDown` names the fallen kind.
    if (choirBeaten(run)) {
      // Its freed slot still holds where it fell (stepBosses won't see it: the run ends here).
      const slot = run.choir.slot
      const boss = config.crowd.kinds[run.enemies.kind[slot]].id as BossKindId
      run.events.push({ type: 'bossDown', boss, x: run.enemies.x[slot], y: run.enemies.y[slot] })
      run.bossesBeaten++
      run.choir.slot = -1
      run.result = runResult(run, true)
      run.events.push({ type: 'runOver', result: run.result })
      return run.events
    }
    // After the hits, so a boss that just went down is noticed before its slot is reused.
    const arrived = stepBosses(run)
    // The bosses' twists (boss-moves.ts): their attacks, stuns and weak moments.
    stepBossMoves(run, ms)
    // Then the buses that went down bring out their fans (into slots the bosses no longer need).
    splitFallen(run)
    // The elites that went down leave their small chests (opened this step if under Hagy).
    dropEliteChests(run)
    stepChoir(run, ms, arrived)
    stepObjects(run, ms)
    // After the objects broke (their drops are down), before the tokens move (a magnet's fly now).
    stepLoot(run)
    // The VAR shrine: it appears, is touched, counts down, and pays its chest (with its reel).
    stepShrine(run, ms)
    // The wandering seller: he appears, stays a while, and walked into, opens his stall (it holds).
    stepSeller(run, ms)
    pickUpXp(run, ms)
    // A level-up, a chest's reel or the seller's stall freezes the street right there: the rest of the step waits.
    if (!held(run)) hurtHagy(run, ms)
  }
  return run.events
}

/**
 * Whether the run is held, advancing nothing until the player acts: a level-up's cards are open
 * (`run.choice`), a chest's reel is (`run.chest`) or the seller's stall is (seller.ts).
 */
export function held(run: Run): boolean {
  return run.choice !== null || run.chest !== null || sellerOpen(run)
}

/**
 * The weapons' turn, after the crowd has moved and the grid matches it: hit flashes fade, the
 * stopwatch's pending pulses go off, ready weapons are used (a steam tick hits at once), projectiles fly their sub-steps (slippers coming
 * back to Hagy where he stands now), whistle rings grow, the VAR beam turns, the flag's lines
 * count down and tick, the penalty traps count down and go off under whoever steps on them, the
 * rulebook's books turn round Hagy and hit whoever they pass. Then rage (rage.ts): the weapons' kills fill the meter, a full one starts
 * Hagy Mode and its clear, and in Hagy Mode whatever touches him is carded. Then the "חגי" pickups (pickups.ts): the weapons' kills (not Hagy Mode's) may drop a
 * bubble, the calm counts down, a bubble he touches starts it (bosses take their chunk) and, while
 * it's on, every token flies to him. Every kill goes through `damageEnemy` into `run.stepKills`;
 * when any fell, the total grows and one `kills` event is sent (after `rageStart` and `hagiStart`,
 * holding their kills too). Every weapon hit goes through `weaponHit` (hits.ts: maybe a crit) into
 * `run.stepHits`, sent as one `hits` event right after `kills` when any landed (Hagy Mode lists none). A shouter silenced here can no longer touch Hagy this step. The
 * weapons and Hagy Mode's clear also mark the street objects they touch; those break in
 * `stepObjects`, later in the step, with no kill.
 */
function hitCrowd(run: Run, ms: Ms): void {
  const kills = run.stepKills
  const hits = run.stepHits
  clearKills(kills)
  clearHits(hits)
  hits.critChance = run.stats.critChance
  fadeFlashes(run.enemies, ms)
  stepStopwatch(run, ms)
  stepWeapons(run, ms)
  const { kinds } = run.config.crowd
  const objectKinds = run.config.objects.kinds
  stepProjectiles(run.projectiles, run.enemies, run.grid, kinds, ms, kills, hits, run.hagy, run.objects, objectKinds)
  stepWaves(run.waves, run.enemies, run.grid, kinds, ms, kills, hits, run.objects, objectKinds)
  stepBeam(run, ms, kills, hits)
  stepFlagLines(run.flags, run.enemies, run.grid, kinds, run.stats.weapons.flag, ms, kills, hits)
  stepTraps(run.traps, run.enemies, run.grid, kinds, run.stats.weapons.penalty, ms, kills, hits)
  stepRulebook(run, ms)
  rollHagiDrop(run.pickups, kills, run.config.pickups)
  stepRage(run, ms, kills)
  stepHagi(run, ms, kills)
  if (kills.count > 0) {
    run.kills += kills.count
    run.events.push(kills)
  }
  if (hits.count > 0) run.events.push(hits)
}

/**
 * The tokens' turn, after this step's kills dropped theirs: those near Hagy fly at him, and what
 * reaches him raises his XP (one `xp` event with the step's total). Past the curve's mark he goes up one level and its choice opens
 * (`levelUp`); XP that covers more levels waits for the next choice, right after the pick.
 */
function pickUpXp(run: Run, ms: Ms): void {
  const { hagy, stats } = run
  // The run's XP numbers with the quiet magnet's pickup radius folded in.
  const got = stepXpTokens(run.tokens, hagy.x, hagy.y, stats.hagy.radius, ms, stats.xp)
  if (got > 0) {
    run.xp += got
    run.stepXp.amount = got
    run.events.push(run.stepXp)
    openChoice(run)
  }
}

/**
 * Counts down Hagy's protection. The megaphone people's shouts go on (shouts.ts), The Choir's
 * letters touching him burst and the bosses' attacks since the last look are taken
 * (boss-moves.ts), whatever happens. In Hagy Mode nothing hurts him. Otherwise, once the
 * protection is gone, the hardest hit on him (a shouter's touch, a shout that caught him this
 * step, a letter's or a boss's attack) costs its damage less the armour passive's (`run.stats.armour`,
 * never below 1; one hit per protection window, however many press on him), starts the protection
 * again and sends `hurt`. At health 0 a revive left brings
 * him back (revive.ts, `revive` sent); without one the run is over: `run.result` is set and
 * `runOver` sent.
 */
function hurtHagy(run: Run, ms: Ms): void {
  const { hagy, config } = run
  hagy.protection = Math.max(0, hagy.protection - ms)
  const shout = stepShouts(run, ms)
  const letters = burstLetters(run)
  const attack = takeBossHurt(run)
  if (hagy.protection > 0 || run.rageLeft > 0) return
  const hardest = Math.max(touchDamage(run, config.crowd.kinds), shout, letters, attack)
  if (hardest <= 0) return
  const damage = armoured(hardest, run.stats.armour)
  hagy.health = Math.max(0, hagy.health - damage)
  hagy.protection = run.stats.hagy.protection
  run.hitsTaken++
  run.events.push({ type: 'hurt', damage, health: hagy.health })
  if (hagy.health === 0 && !reviveHagy(run)) {
    run.result = runResult(run, false)
    run.events.push({ type: 'runOver', result: run.result })
  }
}

/** A hit of `damage` on Hagy with `armour` taken off: never below 1 (nor above the hit itself). */
export function armoured(damage: number, armour: number): number {
  return Math.max(Math.min(1, damage), damage - armour)
}

/**
 * The most damage any one shouter touching Hagy deals, or 0 when none does. Touching: the
 * centres are closer than the two radii (the crowd stops pressing in at the radii less
 * ENEMY_TOUCH_OVERLAP, so everyone pressing on him counts). During the "חגי" calm only a boss
 * hurts. Reads the grid as rebuilt this step.
 */
export function touchDamage(run: Run, kinds: readonly EnemyKindTuning[] = run.config.crowd.kinds): number {
  const { hagy, enemies, grid } = run
  const radius = run.stats.hagy.radius
  const bossesOnly = run.hagiLeft > 0
  let widest = 0
  for (const k of kinds) widest = Math.max(widest, k.radius)
  let most = 0
  forEachNear(grid, enemies, hagy.x, hagy.y, radius + widest, (i) => {
    const stats = kinds[enemies.kind[i]]
    if (bossesOnly && !stats.boss) return
    const reach = radius + stats.radius
    const dx = enemies.x[i] - hagy.x
    const dy = enemies.y[i] - hagy.y
    if (dx * dx + dy * dy < reach * reach && stats.damage > most) most = stats.damage
  })
  return most
}

/** The run's result (its summary) as it stands now. */
export function runResult(run: Run, won: boolean): RunResult {
  return {
    won,
    place: run.config.place,
    extra: run.config.extra,
    elapsed: run.elapsed,
    level: run.level,
    kills: run.kills,
    hitsTaken: run.hitsTaken,
    evolutions: run.evolutions,
    bossesBeaten: run.bossesBeaten,
    coins: run.coins,
    chests: run.chestsOpened,
    weapons: run.weapons.map((w) => shownId(w, run.config.weapons)),
    daily: run.config.daily,
    placeLevel: run.config.placeLevel,
    spent: run.spent,
    jackpots: run.jackpots,
    elites: run.elitesDown,
    character: run.config.character,
    met: runMet(run),
    cheated: anyCheat(run.config.cheats),
  }
}

/** Applies a `move` or `releaseAll` (a `choose`, `reroll`, `block`, `closeChest`, `buy` or `leaveSeller` goes through `step`, which allows one per step). */
function applyAction(run: Run, action: InputAction): void {
  switch (action.type) {
    case 'move': {
      // Longer than 1 counts as full stick.
      const len = Math.hypot(action.vector.x, action.vector.y)
      const k = len > 1 ? 1 / len : 1
      run.move.x = action.vector.x * k
      run.move.y = action.vector.y * k
      break
    }
    case 'releaseAll':
      run.move.x = 0
      run.move.y = 0
      break
    case 'choose':
    case 'reroll':
    case 'block':
    case 'closeChest':
    case 'buy':
    case 'leaveSeller':
      break
  }
}

/**
 * A string that is equal for two runs in the same state, for replay tests. Numbers are written in
 * full, so any drift shows. Later tasks add their parts of the run.
 */
export function runDigest(run: Run): string {
  const h = run.hagy
  const parts: (number | string)[] = [
    run.seed, run.elapsed, run.move.x, run.move.y, h.x, h.y, h.vx, h.vy, h.faceX, h.faceY, h.health,
    h.protection, h.pullX, h.pullY, h.pullLeft, h.slow, h.slowLeft, run.result === null ? 'on' : 'over', '|', ...run.spawner.owed, '|', run.wave,
    run.boss.next, run.boss.warned ? 1 : 0, run.boss.slot, run.boss.tracked, '|',
  ]
  const tracked = run.boss.arrival
  const bs = run.boss
  for (let i = 0; i < tracked.length; i++) {
    if (tracked[i] > 0) parts.push(i, tracked[i], bs.move[i], bs.phase[i], bs.timer[i], bs.tx[i], bs.ty[i], bs.clock[i])
  }
  parts.push(bs.hurt, '|')
  const bw = bs.waves
  for (let w = 0; w < bw.capacity; w++) {
    if (bw.alive[w] === 1) {
      parts.push(w, bw.type[w], bw.x[w], bw.y[w], bw.radius[w], bw.reach[w], bw.hit[w], bw.fuse[w])
      parts.push(bw.vx[w], bw.vy[w], bw.owner[w], bw.travel[w], bw.count[w], bw.angle[w], bw.gap[w], bw.life[w])
    }
  }
  parts.push('|')
  const e = run.enemies
  for (let i = 0; i < e.capacity; i++) {
    if (e.alive[i] === 1) {
      parts.push(i, e.kind[i], e.x[i], e.y[i], e.health[i], e.flash[i], e.xp[i], e.slow[i], e.stun[i], e.vulnerable[i])
      parts.push(e.shoutIn[i], e.shoutLeft[i], e.shoutDir[i], e.splits[i], e.elite[i])
      parts.push(e.guard[i], e.guardAngle[i], e.guardRadius[i], e.guardedBy[i], e.marchX[i], e.marchY[i], e.goX[i], e.goY[i])
    }
  }
  parts.push(e.fallCount, e.eliteFalls)
  const sh = run.shrine
  parts.push('|', sh.phase, sh.at, sh.angle, sh.x, sh.y, sh.left)
  const se = run.seller
  parts.push('|', se.phase, se.angle, se.x, se.y, se.left, run.spent)
  for (const c of se.cards) parts.push(offerKey(c.offer), c.price, c.bought ? 1 : 0)
  parts.push('|', run.kills, run.hitsTaken, run.evolutions, run.bossesBeaten, run.coins)
  for (const w of run.weapons) {
    parts.push(w.id, w.level, w.evolved ? 1 : 0, w.secret === true ? 1 : 0, w.cooldown)
    if (w.merged !== undefined) parts.push(w.merged.id, w.merged.level, w.merged.cooldown)
  }
  const p = run.projectiles
  parts.push('|', p.carry)
  for (let i = 0; i < p.capacity; i++) {
    if (p.alive[i] === 1) {
      parts.push(i, p.kind[i], p.x[i], p.y[i], p.vx[i], p.vy[i], p.travel[i], p.hitsLeft[i], p.hitCount[i], p.back[i])
      parts.push(p.bounceRange[i], p.target[i], p.turn[i])
    }
  }
  const wv = run.waves
  parts.push('|')
  for (let w = 0; w < wv.capacity; w++) {
    if (wv.alive[w] === 1) {
      let hit = 0
      let pushed = 0
      for (let e = 0; e < wv.enemySlots; e++) {
        hit += wv.hit[w * wv.enemySlots + e]
        pushed += wv.pushed[w * wv.enemySlots + e]
      }
      parts.push(w, wv.x[w], wv.y[w], wv.radius[w], wv.maxRadius[w], wv.speed[w], wv.damage[w], hit)
      parts.push(wv.band[w], wv.push[w], pushed)
    }
  }
  const bm = run.beam
  parts.push('|', bm.dir)
  if (bm.active) {
    let hit = 0
    for (let e = 0; e < bm.enemySlots; e++) hit += bm.hit[e]
    parts.push(bm.from, bm.span, bm.angle, bm.age, bm.sweep, bm.length, bm.half, bm.damage, bm.lines, hit, bm.endless ? 1 : 0)
  }
  const fl = run.flags
  parts.push('|')
  for (let k = 0; k < fl.capacity; k++) {
    if (fl.alive[k] === 1) {
      parts.push(k, fl.x[k], fl.y[k], fl.ux[k], fl.uy[k], fl.half[k], fl.band[k], fl.life[k], fl.tick[k], fl.damage[k], fl.crossed[k])
    }
  }
  const tr = run.traps
  parts.push('|', tr.dropped)
  for (let k = 0; k < tr.capacity; k++) {
    if (tr.alive[k] === 1) {
      parts.push(k, tr.x[k], tr.y[k], tr.radius[k], tr.life[k], tr.damage[k], tr.hitsLeft[k], tr.hitCount[k])
      parts.push(tr.blast[k], tr.burst[k], tr.order[k])
    }
  }
  const sw = run.stopwatch
  parts.push('|', sw.pending, sw.next, sw.radius, sw.freeze, sw.damage, sw.since, sw.lastRadius, sw.lastEvolved ? 1 : 0)
  const rb = run.rulebook
  parts.push('|', rb.clock, rb.active ? 1 : 0)
  if (rb.active) parts.push(rb.age, rb.life, rb.angle, rb.count, rb.radius, rb.damage, rb.evolved ? 1 : 0)
  for (let e = 0; e < rb.lastHit.length; e++) if (rb.lastHit[e] > -Infinity) parts.push(e, rb.lastHit[e])
  const t = run.tokens
  parts.push('|', run.level, run.xp, t.drops)
  for (let i = 0; i < t.capacity; i++) {
    if (t.alive[i] === 1) parts.push(i, t.x[i], t.y[i], t.value[i], t.speed[i], t.order[i])
  }
  const ch = run.choir
  parts.push('|', ch.since, ch.slot, ch.ringIn, ch.spitIn, ch.rings, ch.spits, ch.gathered.count)
  const cl = ch.letters
  for (let i = 0; i < cl.capacity; i++) {
    if (cl.alive[i] === 1) parts.push(i, cl.x[i], cl.y[i], cl.vx[i], cl.vy[i], cl.life[i], cl.glyph[i])
  }
  parts.push('|', run.rage, run.rageLeft, run.hagiLeft)
  const hp = run.pickups
  for (let i = 0; i < hp.capacity; i++) {
    if (hp.alive[i] === 1) parts.push(i, hp.x[i], hp.y[i], hp.life[i])
  }
  const ob = run.objects
  parts.push('|', ob.respawn)
  for (let i = 0; i < ob.capacity; i++) {
    if (ob.alive[i] === 1) parts.push(i, ob.kind[i], ob.x[i], ob.y[i], ob.hit[i])
  }
  const lt = run.loot
  parts.push('|', lt.placed)
  for (let i = 0; i < lt.capacity; i++) {
    if (lt.alive[i] === 1) parts.push(i, lt.kind[i], lt.look[i], lt.x[i], lt.y[i], lt.order[i])
  }
  parts.push('|')
  for (const p of run.passives) parts.push(p.id, p.level)
  const st = run.stats
  parts.push('|', st.extraCards, st.areaScale, st.speedScale, st.regen, st.hagy.maxSpeed)
  parts.push(st.damageScale, st.cooldownScale, st.pickupScale, st.xp.pickupRadius)
  parts.push('|', run.rerolls, run.revives, run.chestsOpened, run.blocks, ...run.blocked)
  if (run.chest === null) parts.push('|', 'no chest')
  else parts.push('|', 'chest', run.chest.size, ...run.chest.rewards.map(rewardKey))
  if (run.choice === null) parts.push('|', 'no choice')
  else parts.push('|', 'choice', run.choice.level, ...run.choice.offers.map(offerKey))
  return parts.join(' ')
}

/** A chest reward as a short string, for `runDigest`. */
function rewardKey(reward: ChestReward): string {
  switch (reward.kind) {
    case 'evolve':
      return `evolve:${reward.weapon}:${reward.evolved}`
    case 'merge':
      return `merge:${reward.merged}`
    case 'weapon':
    case 'passive':
      return `${reward.kind}:${reward.id}:${reward.level}`
    case 'health':
    case 'coins':
      return `${reward.kind}:${reward.amount}`
  }
}
