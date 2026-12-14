// Boot and wiring only: the street canvas and its follow camera, the scene (render/scene.ts) with
// Hagy's photo from content.ts, the touch stick and the keys, the HUD, the screens and the level-up
// cards, the frame loop and the run. Layers, bottom to top: canvas, touch pad, level-up cards and the chest's reel, HUD
// (and the `?debug` panel), screens, rotate overlay. When a step ends the run (`runOver`), the loop
// stops and the result screen shows over the frozen street. A level-up (`levelUp`) holds the run
// still (`loop.offer()`) under the cards until one is picked (`loop.choose`); the reroll button
// (with the run's reroll left) deals them again (`loop.act`, then `reroll` redraws them), and a
// card's block button (with a block left) swaps that card (`loop.act`, then `block`). A revive
// (`revive`: the shop's one-time purchase) needs nothing here: its burst and sound come from the
// events and the health bar follows the run. The crowd's next
// wave (`wave`) and a boss's warning (`bossWarning`) put up the HUD's banner; the boss's bar
// follows the run (The Choir's too, in the same row). A chest opened with its reel (`chest` with
// `reel`) holds the run (`loop.offer()`) under the reel (ui/chest-reel.ts), which spins, lands on
// its size and shows what it gave; the tap that closes it sends `closeChest` (`loop.choose`), so
// the cards of a level-up reached meanwhile follow it. Landing on the jackpot plays its fanfare
// and freezes the run (FREEZE_JACKPOT, none under reduced motion). A chest without its reel puts
// up its gold banner for its first reward instead, a level or an evolution (a longer, larger one).
// The secret evolution picked from its "???" card (`evolve` into weapons.ts `SECRET.evolved`) puts
// up that same larger banner, so its name shows only now (a chest's reel or banner names it itself).
// The wandering seller arriving (`sellerArrive`) puts up a gold banner; walking into him
// (`sellerOpen`) holds the run (`loop.offer()`) under his stall (ui/seller.ts): a card pressed
// buys it (`loop.act`, then `buy`; `sellerBuy` shows the stall again with fewer coins), and
// "ממשיכים בדרך" sends `leaveSeller` (`loop.choose`), so the run goes on (or a level-up's cards open).
// A heal (`heal`: food, the health filler, a chest) flashes the health bar and floats its
// "+25 <food>" sign. Beating The Choir ends the run with
// `runOver` like a loss, and the result screen shows its win form. Either way, right then and only
// then, the run is settled into the save (progress/economy.ts: its coins, the lifetime stats, one
// more run, and a win opens the next place) and the result screen shows the coins it paid. The
// start screen's button and the result screen's "עוד פעם" open the places screen (ui/places.ts):
// picking an open place starts the run there (game/places.ts `placeConfig`: its crowd, bosses,
// Choir, floor and objects), and a won place's "תוספת זמן" starts its extra time (`extraConfig`:
// no Choir, the crowd rising, the mini-bosses coming again), whose time is settled as the place's
// best when longer, the result screen marking a new record. A won place's row also has a level
// picker (levels 1–5 open one by one as each is won, progress/unlocks.ts `levelOpen`): the run
// starts at the level picked (game/levels.ts `withLevel`: harder, and it pays more); extra time is
// always the base. The places screen also shows the weapon
// the run starts with and opens the starting-weapon picker (ui/start-weapon.ts): the card, or any
// weapon an achievement opened (progress/achievements.ts, earned when a run is settled); the pick
// is saved and every new run starts with it alone. Beside it, the character the run is played as
// opens the character picker (ui/characters.ts): Hagy, or a referee a place's win opened
// (progress/characters.ts); his pick is saved and may set the starting weapon to his own. Under the
// characters, a hat earned by an achievement can be put on (`pickHat`): whoever is played wears it,
// the daily included; looks only (the scene reads `wornHat`, the run's config never has it). Once the street is won, the places screen's
// "המשחק של היום" opens the daily game's panel (ui/daily.ts): its play starts the day's run
// (`startDaily`: the day's key taken right then, the try marked in the save, the day's seed and its
// config from game/daily.ts, no upgrades, Hagy with the weapon picked there); the run keeps that key,
// so a run across midnight counts for the day it started. The start and result screens open the
// shop (ui/shop.ts), which buys upgrades through the save (progress/upgrades.ts); every new run is
// created with the bought levels folded into its config (`applyUpgrades`). The start screen also
// opens the album (ui/album.ts): everything finished runs met (settled into the save's `seen`,
// progress/album.ts), the rest as dark silhouettes. Their gear chip opens the
// settings (ui/settings.ts): sound, the damage numbers, and the save code (progress/savecode.ts) to copy, or to paste
// back, which replaces the save only when the code is whole, ours and not newer, and a secret
// word's field: a cheat word found there adds its switch (kept on this device), and every new run
// but the daily's takes the cheats on into its config (the scene draws them; such a run pays its
// coins and counts for nothing else). The result screen's
// share button (share.ts) sends the score card (render/share-card.ts, drawn on a touch device as
// soon as the run is settled, so the tap never waits) through the phone's share sheet, or copies
// the text line and the link (laptops, a card not drawn yet, a sheet that won't take it). In a
// build, the service worker (pwa/register.ts, pwa/sw.ts) is registered once the page has loaded,
// so the next visit plays offline. A new version found later waits; the start and result screens
// offer it (never a run, its pause or the cards), and accepted, the page reloads into it once the
// new worker is in charge, still between runs. After the second finished run, the same corner
// offers to install the game (ui/install.ts): the browser's own dialog where there is one
// (`beforeinstallprompt`, held until then), or on an iPhone the save code copied and the steps to
// add it to the home screen; either answer ends the offer. The installed app with no run on it yet
// offers "שחזור" there instead, which opens the settings' restore box. Each step's events sound their
// slots (audio.ts); the crowd's chant loops while the run goes on or the cards are up, as loud as
// the crowd is big. The HUD's and the screens' mute buttons switch the same saved setting.
// Each step's events also burst particles (particles.ts), drawn over the scene, with a small
// screen shake for the big ones; as many as the frame-time monitor (quality.ts) allows, which also
// lowers the crowd's cap passed to `step` on a phone that can't keep up, and calmer under reduced
// motion. When the run ends, its last bursts (The Choir going down) play out under the result.
// While the player's switch is on (a device setting, like the mute), each step's weapon hits put up
// damage numbers (render/damage-numbers.ts) over the particles, as many as the same level allows.
// A big moment (a boss down, an evolution, Hagy Mode starting) freezes the run for a few dozen ms
// (freeze.ts) while the particles, numbers and drawing go on; never under reduced motion.

import './style.css'
import { chantGain, chantOn, createAudio, slotsForStep, type OneShotSlot, type VoicePack } from './audio.ts'
import { createDebugPanel, createFpsMeter, debugFlags, debugText, fillCrowd } from './debug.ts'
import { bossHealthShare, shownBoss } from './game/bosses.ts'
import { isFinal, liveCount } from './game/enemies.ts'
import { liveObjects } from './game/objects.ts'
import { randomSeed } from './game/rng.ts'
import { pairHint } from './game/offers.ts'
import { SECRET } from './game/weapons.ts'
import { sellerCardState, sellerMoney } from './game/seller.ts'
import { isRaging, rageMeter } from './game/rage.ts'
import { extraConfig, placeConfig } from './game/places.ts'
import { withLevel } from './game/levels.ts'
import { dailyConfig, dayKey, daySeed } from './game/daily.ts'
import { createRun, step, type Run, type RunConfig } from './game/run.ts'
import { CHARACTER_IDS, withCharacter, type CharacterId } from './game/characters.ts'
import { freezeFor, frozenStep, thaw } from './freeze.ts'
import { CHEST_BANNER, CHEST_EVOLVE_BANNER, FREEZE_JACKPOT, MAX_FRAME_STEP, WAVE_BANNER } from './game/tuning.ts'
import type { BossKindId, CheatId, ChestReward, Choice, GameEvent, HatId, PlaceId, RunResult, WeaponId } from './game/types.ts'
import { xpToNext } from './game/xp.ts'
import { bindKeyboard } from './input/keyboard.ts'
import { createLoop, type LoopStatus } from './loop.ts'
import { isTouchDevice } from './device.ts'
import { CONTENT } from './content.ts'
import { createCanvas, type Scene } from './render/canvas.ts'
import { createPhoto, photoUrl } from './render/hagy-face.ts'
import {
  busy,
  clearParticles,
  createParticles,
  drawParticles,
  emitEvents,
  shakeOffset,
  stepParticles,
} from './render/particles.ts'
import { createQuality, effectsFor, observeFrame, qualityLabel, type Effects } from './render/quality.ts'
import {
  clearDamageNumbers,
  createDamageNumbers,
  drawDamageNumbers,
  feedDamageEvents,
  loadNumbersOn,
  saveNumbersOn,
  stepDamageNumbers,
} from './render/damage-numbers.ts'
import { createScene } from './render/scene.ts'
import { cardView, drawCardFile } from './render/share-card.ts'
import { settleRun } from './progress/economy.ts'
import type { ExtraRecord } from './progress/records.ts'
import { dailyStreak, loadSave, startDailyTry } from './progress/save.ts'
import { applyUpgrades, purchase, refund, upgradeLevels, type UpgradeId } from './progress/upgrades.ts'
import { pickStartWeapon, startWeaponFor, withStartWeapon } from './progress/achievements.ts'
import { characterFor, hatFor, pickCharacter, pickHat } from './progress/characters.ts'
import { levelOpen, shownPlaces } from './progress/unlocks.ts'
import { encodeSave, restoreSave } from './progress/savecode.ts'
import { betweenRuns, registerWorker, watchUpdates, type Updates } from './pwa/register.ts'
import { share, shareNote, shareResultOf, shareText, siteUrl, type ShareContent } from './share.ts'
import { defaultStorage } from './storage.ts'
import { createTouchControls } from './ui/controls.ts'
import { bossBanner, bossName, chestBanner, columnVars, createHud, waveBanner, xpRatio } from './ui/hud.ts'
import {
  createIosInstall,
  installOffer,
  isIos,
  isStandalone,
  promptInstall,
  readAnswered,
  writeAnswered,
  type InstallOffer,
  type InstallPromptEvent,
} from './ui/install.ts'
import { createRotateOverlay } from './ui/rotate.ts'
import { chestReelView, createChestReel, type ChestReelView } from './ui/chest-reel.ts'
import { createLevelUp, levelUpView, type LevelUpView } from './ui/level-up.ts'
import { createSeller, sellerView, type SellerView } from './ui/seller.ts'
import { albumView, createAlbum } from './ui/album.ts'
import { charactersView, createCharacters } from './ui/characters.ts'
import { createPlaces, placesView, readStadiumSeen, writeStadiumSeen } from './ui/places.ts'
import { createDaily, dailyView } from './ui/daily.ts'
import { createScreens, screenFor } from './ui/screens.ts'
import {
  cheatsOf,
  copyNote,
  copyText,
  createSettings,
  loadCheats,
  restoreNote,
  saveCheats,
  settingsView,
  withToggle,
  withWord,
} from './ui/settings.ts'
import { createShop, shopView } from './ui/shop.ts'
import { createStartWeapons, startWeaponsView } from './ui/start-weapon.ts'

const app = document.querySelector<HTMLDivElement>('#app')!
const flags = debugFlags(location.search)

/** Generic sounds download now; nothing plays until the first tap or key unlocks audio. */
const audio = createAudio()
audio.start()
audio.loadVoices(CONTENT.voices)
/** The slots of the step just run, a list reused every frame. */
const stepSlots: OneShotSlot[] = []

/** The particle pool (made once per page) and the frame-time monitor that sets the effects and the crowd's cap. */
const particles = createParticles()
const quality = createQuality()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const effects = (): Effects => effectsFor(quality.level, reducedMotion.matches)
/** The damage numbers' pool (made once per page), and the player's switch for them. */
const damageNumbers = createDamageNumbers()
let numbersOn = loadNumbersOn(defaultStorage())
/** The cheats found on this device and which are on (ui/settings.ts, `survivors:cheats`); each new run reads them. */
let cheats = loadCheats(defaultStorage())
/**
 * What is left of the freeze after a big moment (freeze.ts), in ms: while it lasts the run steps 0 ms
 * (input still applies, no run time passes) and the particles, numbers and drawing go on.
 */
let freezeLeft = 0

/** The place picked last (the street before any pick): the next run goes there. */
let place: PlaceId = 'street'
/** Whether that pick was the place's extra time. */
let extra = false
/** The level picked for the place (0, the base, before any pick); extra time ignores it. */
let level = 0

/**
 * The run's config for the place at the level picked while it is open (or its extra time, always
 * the base), with the upgrades bought in the shop, the
 * starting weapon picked and the character picked (his scales on top of the upgraded numbers), read
 * from the save each time; until a chest has ever been opened, its first chest holds 3
 * (`chest.first`), and the cheats switched on in the settings (looks only; such a run pays its
 * coins and counts for nothing else). The daily game never comes through here, so it is always
 * played as Hagy, without cheats.
 */
function upgradedConfig(): RunConfig {
  const save = loadSave(defaultStorage())
  const placed = extra ? extraConfig(place) : withLevel(placeConfig(place), levelOpen(save, place, level) ? level : 0)
  const upgraded = applyUpgrades(placed, upgradeLevels(save))
  const base = { ...upgraded, chest: { ...upgraded.chest, first: !save.openedChest } }
  const config = withCharacter(withStartWeapon(base, startWeaponFor(save)), characterFor(save))
  return { ...config, cheats: cheatsOf(cheats) }
}

/**
 * A new run with `seed` and `config` (by default a random seed in the place picked, with the bought
 * upgrades); under `?stress` its crowd starts at the cap.
 */
function newRun(seed: number = randomSeed(), config: RunConfig = upgradedConfig()): Run {
  const r = createRun(seed, config)
  if (flags.stress) fillCrowd(r.enemies, quality.limits.enemyCap, r.hagy.x, r.hagy.y, r.seed, r.config.crowd)
  return r
}

/** The run being played, or Hagy standing on the street behind the start screen. */
let run: Run = newRun()

/** The hat whoever is played wears (the save's while earned), read again on each run and pick. */
let wornHat: HatId | null = hatFor(loadSave(defaultStorage()))

/** The new version waiting behind this page's worker, once the worker is registered (a build only). */
let updates: Updates | null = null
/**
 * The new version took over while a run went on (the offer is between runs, but the switch comes
 * a moment after the tap): reload once the run is over.
 */
let reloadDue = false

const loop = createLoop(
  (dt, input) => {
    const events = step(run, frozenStep(freezeLeft, dt), input, quality.limits)
    freezeLeft = Math.max(thaw(freezeLeft, dt), freezeFor(events, reducedMotion.matches))
    observeFrame(quality, dt)
    stepParticles(particles, dt)
    emitEvents(particles, events, run, effects())
    stepDamageNumbers(damageNumbers, dt)
    if (numbersOn) feedDamageEvents(damageNumbers, events, effects().numbers)
    draw()
    if (debug !== null) {
      const fps = fpsMeter.frame(performance.now())
      if (fps !== null) {
        debug.update(
          debugText(fps, liveCount(run.enemies), quality.limits.enemyCap, qualityLabel(quality), liveObjects(run.objects)),
        )
      }
    }
    for (const slot of slotsForStep(events, stepSlots)) audio.play(slot)
    audio.setChantGain(chantGain(liveCount(run.enemies)))
    for (const event of events) {
      if (event.type === 'runOver') endRun(event.result)
      else if (event.type === 'levelUp') offerCards()
      else if (event.type === 'reroll' || event.type === 'block') showCards()
      else if (event.type === 'wave' || event.type === 'bossWarning') showBanner(event)
      else if (event.type === 'chest') {
        if (event.reel) openChest(event)
        else showChestBanner(event.rewards[0])
      }
      else if (event.type === 'sellerArrive') showSellerBanner()
      else if (event.type === 'sellerOpen') openStall()
      else if (event.type === 'sellerBuy') showStall()
      else if (event.type === 'evolve') showSecretBanner(event, events)
      else if (event.type === 'heal') hud.heal(event.amount, event.look === null ? '' : CONTENT.foods[event.look])
    }
  },
  { onStatus },
)

const canvas = createCanvas()
/** The face photo content.ts names for `id` (Hagy's `hagyPhoto`, or a referee's own), or `null`. */
function facePhotoPath(id: CharacterId): string | null {
  return id === 'hagy' ? CONTENT.hagyPhoto : CONTENT.characters[id].photo
}

/** The voice clips for a run played as `id`: the group's, with a referee's own over them. */
function voicesFor(id: CharacterId): VoicePack {
  return id === 'hagy' ? CONTENT.voices : { ...CONTENT.voices, ...CONTENT.characters[id].voices }
}

// Each character's photo, for those content.ts names one; the street is redrawn once it loads (it may be standing still).
const facePhotos = new Map(
  CHARACTER_IDS.map((id) => [id, createPhoto(photoUrl(facePhotoPath(id), import.meta.env.BASE_URL), () => draw())]),
)
const facePhoto = (id: CharacterId) => facePhotos.get(id)?.image() ?? null
// The bosses' photos, by kind, for those content.ts names one.
const bossPhotos = new Map(
  CONTENT.bosses.map((b) => [b.id, createPhoto(photoUrl(b.photo, import.meta.env.BASE_URL), () => draw())]),
)
const scene = createScene({
  facePhoto,
  calm: () => reducedMotion.matches,
  bossPhoto: (boss: BossKindId) => bossPhotos.get(boss)?.image() ?? null,
  hat: () => wornHat,
})
const controls = createTouchControls(loop.input, () => canvas.camera())
const keyboard = bindKeyboard(loop.input, {
  onPause: togglePause,
  onDigit: (digit) => {
    levelUp.key(digit)
    stall.key(digit)
  },
})
const hud = createHud({ onPause: () => loop.pause(), onMute: toggleMute })
const screens = createScreens({
  onStart: openPlaces,
  onResume: resume,
  onMute: toggleMute,
  onShop: openShop,
  onSettings: openSettings,
  onAlbum: openAlbum,
  onShare: shareRun,
  onUpdate: acceptUpdate,
  onInstall: install,
})
const settings = createSettings({
  onCopy: copyCode,
  onRestore: restoreCode,
  onMute: toggleMute,
  onNumbers: toggleNumbers,
  onCheatWord: typeCheatWord,
  onCheat: toggleCheat,
  onClose: closeSettings,
})
const iosInstall = createIosInstall({ onClose: closeIosInstall })
const shop = createShop({ onBuy: buy, onSell: sell, onClose: closeShop })
const album = createAlbum(
  { onClose: closeAlbum },
  { face: facePhoto, boss: (boss: BossKindId) => bossPhotos.get(boss)?.image() ?? null },
)
const places = createPlaces(
  { onPick: pickPlace, onExtra: pickExtra, onCharacter: openCharacters, onWeapon: openWeapons, onDaily: openDaily, onClose: closePlaces },
  undefined,
  facePhoto,
)
const daily = createDaily({ onPlay: startDaily, onClose: closeDaily })
const weapons = createStartWeapons({ onPick: pickWeapon, onClose: closeWeapons })
const characters = createCharacters({ onPick: pickCharacterFor, onHat: pickHatFor, onClose: closeCharacters }, facePhoto)
const levelUp = createLevelUp({ onPick: pick, onReroll: reroll, onBlock: block })
const stall = createSeller({ onBuy: buyFromStall, onLeave: leaveStall })
const chestReel = createChestReel(
  { onClose: closeChest, onLand: landChest },
  { reducedMotion: () => reducedMotion.matches },
)
const rotate = createRotateOverlay()
const debug = flags.debug ? createDebugPanel() : null
const fpsMeter = createFpsMeter()
app.append(
  canvas.el,
  controls.el,
  levelUp.el,
  stall.el,
  chestReel.el,
  hud.el,
  ...(debug !== null ? [debug.el] : []),
  screens.el,
  shop.el,
  album.el,
  settings.el,
  iosInstall.el,
  places.el,
  weapons.el,
  characters.el,
  daily.el,
  rotate.el,
)

// ---------- Drawing ----------

/** Made once, so a frame allocates no closure; it always draws the current run, particles and numbers on top. */
const drawScene: Scene = (ctx, camera) => {
  scene.draw(ctx, camera, run)
  drawParticles(ctx, camera, particles)
  drawDamageNumbers(ctx, camera, damageNumbers, reducedMotion.matches)
}
/** The point the camera follows (Hagy, pushed by the screen shake), reused every frame. */
const focus = { x: 0, y: 0 }
const shake = { x: 0, y: 0 }

function draw(): void {
  shakeOffset(particles, shake)
  focus.x = run.hagy.x + shake.x
  focus.y = run.hagy.y + shake.y
  canvas.follow(focus)
  canvas.draw(drawScene)
  const xpShare = xpRatio(run.xp, xpToNext(run.level, run.config.xp))
  const rageShare = rageMeter(run.rage, run.rageLeft, run.config.rage.duration)
  const boss = shownBoss(run)
  hud.render(
    run.elapsed,
    run.hagy.health,
    run.stats.hagy.maxHealth,
    run.level,
    xpShare,
    rageShare,
    isRaging(run),
    boss === null ? null : bossName(CONTENT.bosses, boss),
    bossHealthShare(run),
  )
  hud.setShrine(run.shrine.left > 0 && run.result === null)
}

/**
 * The run is over: settle it into the save (its coins, the lifetime stats, the run count, a win in
 * its place, an extra-time best; never during a run) and show what it paid, and how an extra-time
 * run stands against the place's best, on the result screen, which the loop's stop brings up.
 */
function endRun(result: RunResult): void {
  const settled = settleRun(defaultStorage(), result, run.config.place)
  screens.setPay({ coins: settled.coins, bank: settled.save.coins })
  screens.setRecord(settled.record)
  screens.setStreak(result.daily === null ? 0 : dailyStreak(settled.save.daily, result.daily.day))
  screens.setCharacter(run.config.character)
  screens.setEarned(settled.earned)
  screens.setBank(settled.save.coins)
  prepareShare(result, settled.record, run.config.character)
  syncInstall()
  loop.stop()
}

// ---------- Sharing ----------

/** The site's own address, for the text line and the card. */
const siteAddress = siteUrl(location.origin, import.meta.env.BASE_URL)
/** What the share button sends for the result on screen. */
let shareContent: ShareContent | null = null
/** One share at a time: a second navigator.share() while the sheet is open would reject. */
let sharing = false

/**
 * The text line now, and on a touch device the card image, drawn in the background as the result
 * screen opens so it is ready by the time the share button is tapped (until then the tap copies
 * the text line). Laptops only ever copy, so they draw no card.
 */
function prepareShare(result: RunResult, record: ExtraRecord | null, character: CharacterId): void {
  const content: ShareContent = { text: shareText(shareResultOf({ ...result, character }, record), siteAddress), file: null }
  shareContent = content
  if (!isTouchDevice()) return
  // A card finished after the next run's result only fills its own, stale, content.
  void drawCardFile(cardView({ ...result, character }, siteAddress, record), facePhoto(character)).then((file) => {
    content.file = file
  })
}

async function shareRun(): Promise<void> {
  if (sharing || shareContent === null) return
  sharing = true
  try {
    screens.setShareNote(shareNote(await share(shareContent, isTouchDevice())))
  } finally {
    sharing = false
  }
}

/** The crowd's next wave (a short banner) or a boss's warning (until it arrives). */
function showBanner(event: Extract<GameEvent, { type: 'wave' | 'bossWarning' }>): void {
  if (event.type === 'wave') hud.banner(waveBanner(event.wave, event.arrives, CONTENT.crowdNames, CONTENT.places[run.config.place]?.heats), run.elapsed, WAVE_BANNER)
  else hud.banner(bossBanner(bossName(CONTENT.bosses, event.boss), isFinal(run.config.crowd.kinds, event.boss)), run.elapsed, event.lead)
}

/** What a chest gave: a level's banner, or an evolution's longer, larger one; none for health. */
function showChestBanner(reward: ChestReward | undefined): void {
  if (reward === undefined) return
  const view = chestBanner(reward, CONTENT.cards, CONTENT.chest)
  if (view !== null) hud.banner(view, run.elapsed, view.grand === true ? CHEST_EVOLVE_BANNER : CHEST_BANNER)
}

/**
 * The secret evolution picked from its "???" card: its name shows now, in a chest evolution's
 * banner. Not when a chest in `events` gave it (its reel or banner names it).
 */
function showSecretBanner(event: Extract<GameEvent, { type: 'evolve' }>, events: readonly GameEvent[]): void {
  if (event.evolved !== SECRET.evolved) return
  const fromChest = events.some((e) => e.type === 'chest' && e.rewards.some((r) => r.kind === 'evolve' && r.evolved === SECRET.evolved))
  if (fromChest) return
  const view = chestBanner({ kind: 'evolve', weapon: event.weapon, evolved: event.evolved }, CONTENT.cards, CONTENT.chest)
  if (view !== null) hud.banner(view, run.elapsed, CHEST_EVOLVE_BANNER)
}

// ---------- Status ----------

function onStatus(status: LoopStatus): void {
  if (status.kind === 'paused' || status.kind === 'stopped') {
    // Paused, the loop's `releaseAll` already stopped Hagy; stopped, the run is over. Forget what
    // the keys and fingers held, so a finger still down must lift before it steers again.
    keyboard.clear()
    controls.clear()
  }
  if (status.kind === 'running') resendMove()
  if (status.kind === 'stopped') startAfterglow()
  const screen = screenFor(status, run.result, run.choice, run.chest, run.seller)
  if (reloadDue && betweenRuns(screen.kind)) location.reload()
  screens.show(screen)
  levelUp.show(screen.kind === 'levelUp' ? cardsView(screen.choice) : null)
  stall.show(screen.kind === 'seller' ? stallView() : null)
  chestReel.setShown(screen.kind === 'chest')
  hud.setVisible(status.kind !== 'stopped')
  hud.setPausable(status.kind === 'running' || status.kind === 'countdown' || status.kind === 'choosing')
  hud.setBannerShown(status.kind === 'running')
  syncChant(status)
}

/**
 * The loop drops actions until the run is going, so a thumb or key held through the countdown (or
 * the start screen) lost its `move`. Send the current direction again.
 */
function resendMove(): void {
  const pad = controls.view()
  const vector = pad.stick !== null ? pad.vector : keyboard.vector()
  if (vector.x !== 0 || vector.y !== 0) loop.input({ type: 'move', vector })
}

/** A touch device held sideways shows the rotate overlay and nothing starts under it. */
function sideways(): boolean {
  return rotate.update(window.innerWidth, window.innerHeight)
}

/** Starts `next` (by default a new run in the place picked). */
function startRun(next: () => Run = () => newRun()): void {
  if (sideways()) return
  run = next()
  wornHat = hatFor(loadSave(defaultStorage()))
  // A referee's own clips (if content.ts names any) play in a run as him; the group's otherwise.
  audio.loadVoices(voicesFor(run.config.character))
  freezeLeft = 0
  clearParticles(particles)
  draw()
  // The chant starts at this crowd's volume, not the last run's.
  audio.setChantGain(chantGain(liveCount(run.enemies)))
  loop.start()
}

function resume(): void {
  if (sideways()) return
  loop.resume()
}

/**
 * A level-up: the run holds still under the cards. The stick is forgotten (a thumb still down must
 * lift before it steers again), but the keys held stay held, so a move key kept down carries on
 * after the pick (`resendMove` when the run goes on).
 */
function offerCards(): void {
  loop.offer()
  controls.clear()
}

/** The level-up layer's content for `choice`, with the pair hints and the run's reroll and blocks. */
function cardsView(choice: Choice): LevelUpView {
  return levelUpView(choice, run.config, CONTENT.cards, (o) => pairHint(run, o), run.rerolls, run.blocks)
}

/** The cards were dealt again (`reroll`, `block`): the layer shows the new ones, its tap delay afresh. */
function showCards(): void {
  if (run.choice !== null) levelUp.show(cardsView(run.choice))
}

/** The reroll button (late enough): the run rolls the open choice's cards again, staying on them. */
function reroll(): void {
  loop.act({ type: 'reroll' })
}

/** A card's block button (late enough): the run blocks that card and deals another, staying on them. */
function block(index: number): void {
  if (index !== 0 && index !== 1 && index !== 2 && index !== 3) return
  loop.act({ type: 'block', index })
}

/** A card was picked (a tap or 1 / 2 / 3 / 4, late enough): the run goes on at once with it. */
function pick(index: number): void {
  if (index !== 0 && index !== 1 && index !== 2 && index !== 3) return
  loop.choose({ type: 'choose', index })
}

/**
 * A chest opened with its reel: the run holds still under it, the stick forgotten as for the
 * cards (`offerCards`).
 */
function openChest(event: Extract<GameEvent, { type: 'chest' }>): void {
  chestReel.open(chestReelView(event, CONTENT, run.config.chest.sizes))
  loop.offer()
  controls.clear()
}

/** The reel landed: the jackpot's fanfare, and its freeze once the run goes on (none under reduced motion). */
function landChest(view: ChestReelView): void {
  if (!view.jackpot) return
  audio.play('jackpot')
  freezeLeft = Math.max(freezeLeft, reducedMotion.matches ? 0 : FREEZE_JACKPOT)
}

/** The reel's result was tapped (late enough): the run goes on, or the cards of a level-up reached meanwhile open. */
function closeChest(): void {
  loop.choose({ type: 'closeChest' })
}

/** The seller arrived: a gold banner says so. */
function showSellerBanner(): void {
  hud.banner({ tone: 'chest', small: CONTENT.seller.title, big: CONTENT.seller.arrive }, run.elapsed, CHEST_BANNER)
}

/** The seller's stall as it stands now: its cards, which can be bought, and the coins he takes. */
function stallView(): SellerView {
  const cards = run.seller.cards
  const states = cards.map((_, k) => sellerCardState(run, k) ?? 'gone')
  return sellerView(cards, states, sellerMoney(run), run.config, CONTENT.cards, (o) => pairHint(run, o))
}

/** Hagy walked into the seller: the run holds still under his stall, the stick forgotten as for the cards. */
function openStall(): void {
  loop.offer()
  controls.clear()
}

/** A card was bought (`sellerBuy`): the stall shows it bought, and the coins left. */
function showStall(): void {
  if (run.seller.phase === 'open') stall.show(stallView())
}

/** A stall card was pressed (late enough, one that can be bought): the run buys it, staying on the stall. */
function buyFromStall(index: number): void {
  if (index !== 0 && index !== 1 && index !== 2) return
  loop.act({ type: 'buy', index })
}

/** "ממשיכים בדרך" (late enough): the seller leaves and the run goes on, or a level-up's cards open. */
function leaveStall(): void {
  loop.choose({ type: 'leaveSeller' })
}

/**
 * After the run ends the loop draws no more frames, so the last bursts (The Choir going down, the
 * hit that ended him) play out here, under the result screen, until nothing is left in the air.
 */
let afterglowFrame = 0
let afterglowLast = -1

function startAfterglow(): void {
  if (afterglowFrame !== 0 || !busy(particles)) return
  afterglowLast = -1
  afterglowFrame = requestAnimationFrame(afterglow)
}

function afterglow(now: number): void {
  afterglowFrame = 0
  // A new run took over, or the page went out of view: stop.
  if (loop.status().kind !== 'stopped' || document.hidden) return
  const dt = afterglowLast < 0 ? 0 : Math.min(MAX_FRAME_STEP, Math.max(0, now - afterglowLast))
  afterglowLast = now
  stepParticles(particles, dt)
  draw()
  if (busy(particles)) afterglowFrame = requestAnimationFrame(afterglow)
}

// ---------- Places ----------

/** Over the start or result screen, which stops taking taps and keys until it closes. */
function openPlaces(): void {
  if (sideways()) return
  screens.el.inert = true
  const save = loadSave(defaultStorage())
  places.setWeapon(startWeaponFor(save))
  const view = placesView(save, place, shownPlaces(save), CONTENT.places, level, readStadiumSeen(defaultStorage()))
  places.show(view)
  // The stadium's banner shows once: from now on it is seen on this device.
  if (view.banner) writeStadiumSeen(defaultStorage())
}

function closePlaces(): void {
  closeCharacters()
  closeWeapons()
  closeDaily()
  screens.el.inert = false
  places.show(null)
}

// ---------- Starting weapon ----------

/** Over the places screen, which stops taking taps and keys until it closes. */
function openWeapons(): void {
  places.el.inert = true
  weapons.show(startWeaponsView(loadSave(defaultStorage())))
}

function closeWeapons(): void {
  places.el.inert = false
  weapons.show(null)
}

/**
 * An open weapon was picked: saved as the starting weapon, the places screen shows it. A pick that
 * couldn't be saved changes nothing (the button still shows what the next run starts with).
 */
function pickWeapon(id: WeaponId): void {
  const picked = pickStartWeapon(defaultStorage(), id)
  places.setWeapon(startWeaponFor(picked.save))
  closeWeapons()
}

// ---------- Character ----------

/** Over the places screen, which stops taking taps and keys until it closes. */
function openCharacters(): void {
  places.el.inert = true
  characters.show(charactersView(loadSave(defaultStorage())))
}

function closeCharacters(): void {
  places.el.inert = false
  characters.show(null)
}

/**
 * An open character was picked: saved as the one played, the places screen shows him and the
 * starting weapon (his pick may have set it to his own). A pick that couldn't be saved changes nothing.
 */
function pickCharacterFor(id: CharacterId): void {
  const picked = pickCharacter(defaultStorage(), id)
  places.setCharacter(characterFor(picked.save))
  places.setWeapon(startWeaponFor(picked.save))
  closeCharacters()
}

/** An earned hat (or none) was put on: saved and worn at once (Hagy behind the screen too); the list stays open. */
function pickHatFor(id: HatId | null): void {
  const picked = pickHat(defaultStorage(), id)
  wornHat = hatFor(picked.save)
  characters.show(charactersView(picked.save))
  draw()
}

/** An open place was picked: the run starts there, at the level picked under its row. */
function pickPlace(id: PlaceId, picked: number): void {
  place = id
  extra = false
  level = picked
  closePlaces()
  startRun()
}

/**
 * A won place's extra time was picked: the run starts there, with no Choir and no end but his (at
 * the base: the level picked stays for the place's next run).
 */
function pickExtra(id: PlaceId): void {
  place = id
  extra = true
  closePlaces()
  startRun()
}

// ---------- The daily game ----------

/** Over the places screen, which stops taking taps and keys until it closes. */
function openDaily(): void {
  places.el.inert = true
  daily.show(dailyView(loadSave(defaultStorage()), dayKey(new Date())))
}

function closeDaily(): void {
  places.el.inert = false
  daily.show(null)
}

/**
 * The daily panel's play: the day's key taken now, the try marked in the save (the day's first, or
 * practice), and the day's run with `weapon` (its seed and config from the key alone). Held
 * sideways, nothing starts and no try is used.
 */
function startDaily(weapon: WeaponId): void {
  if (sideways()) return
  const key = dayKey(new Date())
  const { first } = startDailyTry(defaultStorage(), key)
  closePlaces()
  startRun(() => newRun(daySeed(key), dailyConfig(key, weapon, first)))
}

// ---------- Shop ----------

/** Over the start or result screen, which stops taking taps and keys until it closes. */
function openShop(): void {
  screens.el.inert = true
  shop.show(shopView(loadSave(defaultStorage())))
}

/** One more level of `id`, saved; the shop shows the new bank and levels, or why nothing changed. */
function buy(id: UpgradeId): void {
  const bought = purchase(defaultStorage(), id)
  const ok = bought.result.ok
  shop.show(shopView(bought.save, { bought: ok ? id : null, refusal: ok ? null : bought.result.reason }))
  screens.setBank(bought.save.coins)
}

/** The top level of `id` sold back for its full price, saved; the shop shows the new bank and levels, or why nothing changed. */
function sell(id: UpgradeId): void {
  const sold = refund(defaultStorage(), id)
  const ok = sold.result.ok
  shop.show(shopView(sold.save, { sold: ok ? id : null, sellRefusal: ok ? null : sold.result.reason }))
  screens.setBank(sold.save.coins)
}

function closeShop(): void {
  screens.el.inert = false
  shop.show(null)
}

// ---------- Album ----------

/** Over the start screen, which stops taking taps and keys until it closes. */
function openAlbum(): void {
  screens.el.inert = true
  album.show(albumView(loadSave(defaultStorage())))
}

function closeAlbum(): void {
  screens.el.inert = false
  album.show(null)
}

// ---------- Settings ----------

/** Over the start or result screen, which stops taking taps and keys until it closes. */
function openSettings(): void {
  screens.el.inert = true
  settings.show(settingsView(loadSave(defaultStorage()), audio.isMuted(), null, numbersOn, cheats))
}

/** The save code to the clipboard; where that's refused, the code is selected for a long press. */
function copyCode(): void {
  const view = settingsView(loadSave(defaultStorage()), audio.isMuted(), null, numbersOn, cheats)
  void copyText(view.code).then((copied) => {
    if (!settings.isOpen()) return
    settings.show({ ...view, note: copyNote(copied) })
    if (!copied) settings.selectCode()
  })
}

/** A pasted code replaces the save, or says why it can't and changes nothing. */
function restoreCode(code: string): void {
  const restored = restoreSave(defaultStorage(), code)
  const save = loadSave(defaultStorage())
  if (restored.ok) settings.clearRestore()
  wornHat = hatFor(save)
  settings.show(settingsView(save, audio.isMuted(), restoreNote(restored), numbersOn, cheats))
  screens.setBank(save.coins)
  syncInstall()
}

function closeSettings(): void {
  screens.el.inert = false
  settings.show(null)
}

/** The damage numbers on or off, kept on this device; off takes any still up off the street. */
function toggleNumbers(): void {
  numbersOn = !numbersOn
  saveNumbersOn(numbersOn, defaultStorage())
  if (!numbersOn) clearDamageNumbers(damageNumbers)
  settings.setNumbers(numbersOn)
}

/** A secret word: a known one finds its cheat (switched on, kept on this device); any other does nothing. */
function typeCheatWord(word: string): void {
  const next = withWord(cheats, word)
  if (next === cheats) return
  cheats = next
  saveCheats(cheats, defaultStorage())
  settings.clearCheatWord()
  settings.show(settingsView(loadSave(defaultStorage()), audio.isMuted(), null, numbersOn, cheats))
}

/** A found cheat on or off, kept on this device; the next run reads it. */
function toggleCheat(id: CheatId): void {
  cheats = withToggle(cheats, id)
  saveCheats(cheats, defaultStorage())
  settings.show(settingsView(loadSave(defaultStorage()), audio.isMuted(), null, numbersOn, cheats))
}

// ---------- Sound ----------

function toggleMute(): void {
  audio.setMuted(!audio.isMuted())
  syncMute()
  syncChant()
}

/** The HUD's and the screens' mute buttons show the same setting. */
function syncMute(): void {
  hud.setMuted(audio.isMuted())
  screens.setMuted(audio.isMuted())
  settings.setMuted(audio.isMuted())
}

/**
 * The chant plays while the run goes on or the cards are up, unmuted, with the page in view. The
 * loop pauses a hidden page itself; this also covers the moment between hiding and that pause.
 */
function syncChant(status: LoopStatus = loop.status()): void {
  audio.setChant(chantOn(status, audio.isMuted(), document.hidden))
}

document.addEventListener('visibilitychange', () => syncChant())
window.addEventListener('pagehide', () => audio.setChant(false))

/** Esc: close the shop, the album, the settings, the install steps, the weapon or character picker, the daily panel or the places; pause a run that's going (or the cards), resume a paused one. */
function togglePause(): void {
  if (shop.isOpen()) closeShop()
  else if (album.isOpen()) closeAlbum()
  else if (settings.isOpen()) closeSettings()
  else if (iosInstall.isOpen()) closeIosInstall()
  else if (weapons.isOpen()) closeWeapons()
  else if (characters.isOpen()) closeCharacters()
  else if (daily.isOpen()) closeDaily()
  else if (places.isOpen()) closePlaces()
  else if (loop.status().kind === 'paused') resume()
  else loop.pause()
}

// ---------- Layout ----------

/** The HUD and the screens follow the play column and its safe area (style.css). */
function layout(): void {
  const camera = canvas.camera()
  // Not measured yet (before the first resize, a hidden tab): keep the CSS defaults.
  if (camera.column.width <= 0) return
  const vars = columnVars(camera)
  for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value)
}

// A resize clears the canvas, so redraw. Turned sideways, the overlay covers everything: pause.
const refresh = () => {
  if (sideways()) loop.pause()
  layout()
  draw()
}
canvas.onResize(refresh)
refresh()
screens.show(screenFor(loop.status(), run.result))
screens.setBank(loadSave(defaultStorage()).coins)
syncMute()

// ---------- Install ----------

/** The browser's install dialog, held from its `beforeinstallprompt` until the chip is tapped (one use). */
let installEvent: InstallPromptEvent | null = null
/** What the install chip offers now. */
let offer: InstallOffer = null

/** The install chip follows the save's run count, the held dialog and the answer kept on this device. */
function syncInstall(): void {
  const storage = defaultStorage()
  offer = installOffer({
    runs: loadSave(storage).runs,
    standalone: isStandalone(),
    ios: isIos(),
    canPrompt: installEvent !== null,
    answered: readAnswered(storage),
  })
  screens.setInstallOffer(offer)
}

/** The install chip was tapped: the browser's dialog, the iPhone steps, or (installed) the restore box. */
function install(): void {
  if (offer === 'restore') openSettings()
  else if (offer === 'prompt' && installEvent !== null) {
    const event = installEvent
    installEvent = null
    void promptInstall(event).then((outcome) => {
      if (outcome === 'dismissed') writeAnswered(defaultStorage())
      syncInstall()
    })
    syncInstall()
  } else if (offer === 'ios') openIosInstall()
}

/**
 * The save code goes to the clipboard first (this tap is the gesture the clipboard needs), then
 * the steps show over the screen; shown once, the offer is answered.
 */
function openIosInstall(): void {
  const code = encodeSave(loadSave(defaultStorage()))
  const copying = copyText(code)
  writeAnswered(defaultStorage())
  screens.el.inert = true
  iosInstall.show({ code, note: null })
  void copying.then((copied) => {
    if (!iosInstall.isOpen()) return
    iosInstall.show({ code, note: copyNote(copied) })
    if (!copied) iosInstall.selectCode()
  })
}

function closeIosInstall(): void {
  screens.el.inert = false
  iosInstall.show(null)
  syncInstall()
}

window.addEventListener('beforeinstallprompt', (e) => {
  // No mini-infobar on the first visit: the chip offers it, after the second run.
  e.preventDefault()
  installEvent = e as unknown as InstallPromptEvent
  syncInstall()
})
window.addEventListener('appinstalled', () => {
  installEvent = null
  syncInstall()
})
syncInstall()

// ---------- Updates ----------

/** The update chip was tapped: the waiting worker takes over, then `reloadBetweenRuns`. */
function acceptUpdate(): void {
  if (updates === null || !updates.accept()) screens.setUpdateReady(false)
}

/** The new version is in charge: load it now if between runs, otherwise when the run is over. */
function reloadBetweenRuns(): void {
  if (betweenRuns(screenFor(loop.status(), run.result, run.choice, run.chest, run.seller).kind)) location.reload()
  else reloadDue = true
}

// The service worker, in a build only (the dev server has none), once the page's own loads are done.
if (import.meta.env.PROD) {
  const register = async (): Promise<void> => {
    const container = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined
    const registration = await registerWorker(container, import.meta.env.BASE_URL)
    if (container === undefined || registration === null) return
    updates = watchUpdates(registration, container, {
      onReady: (ready) => screens.setUpdateReady(ready),
      reload: reloadBetweenRuns,
    })
  }
  if (document.readyState === 'complete') void register()
  else window.addEventListener('load', () => void register(), { once: true })
}
