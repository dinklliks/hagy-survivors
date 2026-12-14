// Progress between runs, saved under `survivors:v1` as one JSON object with a version number.
// Forgiving: missing storage, a throwing storage, text that isn't JSON or a value that isn't an
// object all read as an empty save, and a bad field reads as that field's empty value. An older
// save is moved forward through `MIGRATIONS`, one version at a time. A save from a newer game
// (an old cached tab opened after an update) is read for the fields this version knows and is
// never written over, so going back to the newer game loses nothing.
// Only `survivors:` keys are ever read or written (the mute setting is audio.ts's own key).

import { CHARACTER_IDS, HAT_IDS, type CharacterId } from '../game/characters.ts'
import type { HatId, Ms, WeaponId } from '../game/types.ts'
import { WEAPON_IDS } from '../game/weapons.ts'
import type { KeyValueStorage } from '../storage.ts'

/** Every key this game keeps in storage starts with this. */
export const SAVE_PREFIX = 'survivors:'
export const SAVE_KEY = `${SAVE_PREFIX}v1`

/** Moves a save's object from one version to the next; it may change, add or drop fields. */
export type Migration = (old: Readonly<Record<string, unknown>>) => Record<string, unknown>

/**
 * `MIGRATIONS[i]` takes a version `i + 1` save to version `i + 2`, so the current version is one
 * more than the list's length. Add one when weapons, places or upgrades change what a field means;
 * a new field with an empty default needs none (the load already fills it in).
 */
export const MIGRATIONS: readonly Migration[] = [
  // 1 → 2: `openedChest`. Every chest so far came from a beaten boss, so a save with a boss beaten
  // has opened one, and one with none never has (and still gets the guaranteed first chest).
  (old) => ({ ...old, openedChest: readStats(old.stats).bossesBeaten >= 1 }),
  // 2 → 3: `daily`, nothing played yet (a value already there is kept; the reader checks it).
  (old) => ({ daily: EMPTY_DAILY, ...old }),
  // 3 → 4: `character` (Hagy) and `characters` (none opened yet). A save that already won a place
  // has its characters open at once all the same (progress/characters.ts `characterOpen` reads the
  // achievements too, and a place won is a lasting one), and the next settled run lists them.
  (old) => ({ character: DEFAULT_CHARACTER, characters: [], ...old }),
  // 4 → 5: `placeLevels`, no level won yet (a place won so far was won at level 0, the base, which
  // `placesWon` already records; a value already there is kept).
  (old) => ({ placeLevels: {}, ...old }),
  // 5 → 6 (Phase 8, shared by the hats and the album): `hat`, none worn, and `seen`, nothing in the
  // album yet (nothing recorded what a run met before; values already there are kept, the reader
  // checks them).
  (old) => ({ hat: null, seen: [], ...old }),
]

export const SAVE_VERSION = MIGRATIONS.length + 1

/** Totals over every finished run (task 33 adds to them when a run ends, never during one). */
export interface LifetimeStats {
  readonly kills: number
  readonly hitsTaken: number
  readonly evolutions: number
  readonly bossesBeaten: number
  readonly wins: number
  readonly timePlayed: Ms
  readonly bestLevel: number
}

/** The daily game ("המשחק של היום") as far as the save knows it. Day keys are `YYYY-MM-DD` (`dayKey`). */
export interface DailySave {
  /** The last day whose first try was started ('' = never); a later try that day is practice. */
  readonly tried: string
  /** Days in a row with a first try, up to `last`. */
  readonly streak: number
  /** The last day the streak counted ('' = never). */
  readonly last: string
}

export interface Save {
  readonly version: number
  readonly coins: number
  /** Bought levels by upgrade id (task 34 owns the ids); an id never bought has no entry. */
  readonly upgrades: Readonly<Record<string, number>>
  /** Ids of places won at least once, in the order they were first won. */
  readonly placesWon: readonly string[]
  /** Longest extra-time run per place id. */
  readonly bestExtra: Readonly<Record<string, Ms>>
  /** Ids of achievements earned, in the order they were earned. */
  readonly achievements: readonly string[]
  /** The weapon a run starts with (progress/achievements.ts `startWeaponFor` uses it only while it is open). */
  readonly startWeapon: WeaponId
  readonly stats: LifetimeStats
  /** Finished runs. */
  readonly runs: number
  /** A chest has ever been opened in a finished run (until then a run's first chest holds 3). */
  readonly openedChest: boolean
  readonly daily: DailySave
  /** The character the next run is played as (progress/characters.ts `characterFor` checks it is open). */
  readonly character: CharacterId
  /**
   * Ids of characters opened, in the order they were opened (Hagy is always open and never listed).
   * Once listed a character stays open, whatever later opens it (progress/characters.ts).
   */
  readonly characters: readonly string[]
  /**
   * The highest level (1–5, game/levels.ts) won per place id; a place with no level above the base
   * won has no entry (its level-0 win is in `placesWon`). Unknown ids are kept (a newer game's place).
   */
  readonly placeLevels: Readonly<Record<string, number>>
  /**
   * The hat every character wears, or `null` for none (progress/characters.ts `hatFor` checks it is
   * earned). Looks only: it is never in a run's config.
   */
  readonly hat: HatId | null
  /**
   * The album's ids met in finished runs (game/met.ts: `shouter:<place>:<kind>`, `weapon:<id>`, ...),
   * each once, in the order first met (progress/album.ts `withSeen`). Unknown ids are kept (a newer game's).
   */
  readonly seen: readonly string[]
}

export const EMPTY_STATS: LifetimeStats = {
  kills: 0,
  hitsTaken: 0,
  evolutions: 0,
  bossesBeaten: 0,
  wins: 0,
  timePlayed: 0,
  bestLevel: 0,
}

export const EMPTY_DAILY: DailySave = { tried: '', streak: 0, last: '' }

export const DEFAULT_START_WEAPON: WeaponId = 'card'

export const DEFAULT_CHARACTER: CharacterId = 'hagy'

export function emptySave(version: number = SAVE_VERSION): Save {
  return {
    version,
    coins: 0,
    upgrades: {},
    placesWon: [],
    bestExtra: {},
    achievements: [],
    startWeapon: DEFAULT_START_WEAPON,
    stats: EMPTY_STATS,
    runs: 0,
    openedChest: false,
    daily: EMPTY_DAILY,
    character: DEFAULT_CHARACTER,
    characters: [],
    placeLevels: {},
    hat: null,
    seen: [],
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0
}

function isTime(value: unknown): value is Ms {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Non-empty strings, each once, in their first order. */
function ids(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  for (const item of value) if (typeof item === 'string' && item !== '') seen.add(item)
  return [...seen]
}

/** The entries of an object whose values pass `keep`. */
function record<T>(value: unknown, keep: (item: unknown) => item is T): Record<string, T> {
  if (!isObject(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => keep(entry[1])))
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function readStats(value: unknown): LifetimeStats {
  const saved = isObject(value) ? value : {}
  return {
    kills: count(saved.kills),
    hitsTaken: count(saved.hitsTaken),
    evolutions: count(saved.evolutions),
    bossesBeaten: count(saved.bossesBeaten),
    wins: count(saved.wins),
    timePlayed: isTime(saved.timePlayed) ? saved.timePlayed : 0,
    bestLevel: count(saved.bestLevel),
  }
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** The UTC midnight of a `YYYY-MM-DD` key, or `null` when it isn't one (a real date, zero-padded). */
function dayTime(key: string): number | null {
  const match = DAY_KEY.exec(key)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? time : null
}

function readDayKey(value: unknown): string {
  return typeof value === 'string' && dayTime(value) !== null ? value : ''
}

function readDaily(value: unknown): DailySave {
  const saved = isObject(value) ? value : {}
  return { tried: readDayKey(saved.tried), streak: count(saved.streak), last: readDayKey(saved.last) }
}

/** Whether day key `before` is the calendar day just before `key` (false if either isn't a key). */
function isDayBefore(before: string, key: string): boolean {
  const a = dayTime(before)
  const b = dayTime(key)
  return a !== null && b !== null && b - a === 86_400_000
}

function readWeapon(value: unknown): WeaponId {
  return WEAPON_IDS.find((id) => id === value) ?? DEFAULT_START_WEAPON
}

function readCharacter(value: unknown): CharacterId {
  return CHARACTER_IDS.find((id) => id === value) ?? DEFAULT_CHARACTER
}

/** A known hat, else none (a newer game's hat reads as none). */
function readHat(value: unknown): HatId | null {
  return HAT_IDS.find((id) => id === value) ?? null
}

/** The version a saved object claims; a missing or bad one reads as 1, the first ever written. */
export function savedVersion(value: unknown): number {
  const version = isObject(value) ? value.version : undefined
  return typeof version === 'number' && Number.isInteger(version) && version >= 1 ? version : 1
}

/**
 * A save from a parsed JSON value: moved forward through `migrations`, then read field by field.
 * Never throws. A newer save than `migrations` reach keeps its version and the fields known here.
 */
export function readSave(value: unknown, migrations: readonly Migration[] = MIGRATIONS): Save {
  const current = migrations.length + 1
  if (!isObject(value)) return emptySave(current)
  const from = savedVersion(value)
  let saved: Readonly<Record<string, unknown>> = value
  try {
    for (let version = from; version < current; version++) saved = migrations[version - 1](saved)
  } catch {
    return emptySave(current)
  }
  if (!isObject(saved)) return emptySave(current)
  return {
    version: Math.max(from, current),
    coins: count(saved.coins),
    upgrades: record(saved.upgrades, isCount),
    placesWon: ids(saved.placesWon),
    bestExtra: record(saved.bestExtra, isTime),
    achievements: ids(saved.achievements),
    startWeapon: readWeapon(saved.startWeapon),
    stats: readStats(saved.stats),
    runs: count(saved.runs),
    openedChest: saved.openedChest === true,
    daily: readDaily(saved.daily),
    character: readCharacter(saved.character),
    characters: ids(saved.characters),
    placeLevels: record(saved.placeLevels, isCount),
    hat: readHat(saved.hat),
    seen: ids(saved.seen),
  }
}

/** The stored value parsed, or `undefined` when there is none or it can't be read. */
function readStored(storage: KeyValueStorage | undefined): unknown {
  try {
    const raw = storage?.getItem(SAVE_KEY)
    return raw ? (JSON.parse(raw) as unknown) : undefined
  } catch {
    return undefined
  }
}

export function loadSave(storage: KeyValueStorage | undefined, migrations: readonly Migration[] = MIGRATIONS): Save {
  return readSave(readStored(storage), migrations)
}

/**
 * Writes `save` at the current version. Returns false when nothing was written: no storage, a
 * storage that throws (full, blocked), or a save from a newer game already in place.
 */
export function writeSave(storage: KeyValueStorage | undefined, save: Save): boolean {
  if (!storage) return false
  const stored = readStored(storage)
  if (isObject(stored) && savedVersion(stored) > SAVE_VERSION) return false
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ ...save, version: SAVE_VERSION }))
    return true
  } catch {
    return false
  }
}

/** A daily try started (`startDailyTry`). */
export interface DailyTry {
  /** The day's first try (it counts: the bonus and the streak); false = practice. */
  readonly first: boolean
  /** The save with the try in it (what was written, or would have been). */
  readonly save: Save
  /** Whether this call wrote the save: false on practice (nothing changes) or when storage refused. */
  readonly saved: boolean
}

/**
 * Starts a try of day `key`'s daily game. The day's first call marks the day tried and moves the
 * streak (+1 when `last` was the day before `key`, otherwise back to 1) and `last` to `key`, then
 * writes; it counts as first even if the save can't be written. Any later call that day is practice
 * and writes nothing. Playing means starting, so a run left mid-way still keeps the streak.
 */
export function startDailyTry(storage: KeyValueStorage | undefined, key: string): DailyTry {
  const before = loadSave(storage)
  if (before.daily.tried === key) return { first: false, save: before, saved: false }
  const streak = isDayBefore(before.daily.last, key) ? before.daily.streak + 1 : 1
  const save: Save = { ...before, daily: { tried: key, streak, last: key } }
  return { first: true, save, saved: writeSave(storage, save) }
}

/**
 * The streak still alive on day `key`: the saved one when its last day is `key` or the day before
 * (today's first try would carry it on), otherwise 0 (it was broken, or never started).
 */
export function dailyStreak(daily: DailySave, key: string): number {
  return daily.last === key || isDayBefore(daily.last, key) ? daily.streak : 0
}
