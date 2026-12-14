// THE editable file: everything about the group that isn't game rules. Change values here, not in
// the code. Every name below is a placeholder until the group writes its own; later tasks add the
// new weapons' cards, the voice clips and the links to the other Hagy games.
//
// Consent first: a face photo goes into `public/img/` (and so into the public repo and its
// history) only once that person has agreed. Until then leave the path `null`: the game draws a
// face (Hagy, or a playable referee) or a silhouette (a boss) instead and is complete without any
// photo. The same goes for a voice clip in `public/sounds/voices/`: until that person agrees, leave
// their slot out; the game plays a generic sound (or nothing) instead.

import type { VoicePack } from './audio.ts'
import type { CharacterId } from './game/characters.ts'
import type {
  DailyTwistId,
  EvolvedWeaponId,
  FillerId,
  FoodLook,
  HatId,
  MergedWeaponId,
  PassiveId,
  PlaceId,
  ShouterKindId,
  WeaponId,
} from './game/types.ts'
import type { AchievementId } from './progress/achievements.ts'
import type { AlbumSectionId } from './progress/album.ts'
import type { UpgradeId } from './progress/upgrades.ts'

/** A boss or mini-boss with a face. Its numbers and when it comes are game rules (tasks 23–24), not here. */
export interface BossContent {
  /**
   * A stable key the game and the save file use (never shown; don't rename once players have
   * saves). It is also the boss's kind in the game (`BossKindId`).
   */
  readonly id: string
  /** The name shown in its warning banner and above its health bar. */
  readonly name: string
  /**
   * The face photo, a path under `public/` such as `'img/dani.png'`, or `null` for a drawn
   * silhouette. Crop it square to the face (chin to top of the head); it is shown in a circle.
   * If the file is missing or won't load, the silhouette is shown instead.
   */
  readonly photo: string | null
}

/** A playable character's name, as shown on the places screen's character row. */
export interface CharacterName {
  /** Short: one line on a 320 px phone, about 14 letters at most. */
  readonly name: string
}

/**
 * A playable referee (game/characters.ts): drawn by the game until the group gives him a friend's
 * face and voice, each only once that friend has agreed (see the note at the top).
 */
export interface CharacterContent extends CharacterName {
  /**
   * His face photo, a path under `public/` such as `'img/dani.jpg'`, or `null` for his drawn face
   * (render/hagy-face.ts `FACES`). Crop it like Hagy's (`hagyPhoto`); the angry brows, squint, red
   * and steam are drawn on top of it. If the file is missing or won't load, his drawn face is shown.
   */
  readonly photo: string | null
  /**
   * His own voice clips, by sound slot, as in `voices` (such as `rage: 'dani-hagay.m4a'`): played
   * instead of the group's in a run played as him. Empty until he agrees to a clip.
   */
  readonly voices: VoicePack
}

/** The playable characters' words: Hagy's name (his photo and clips are `hagyPhoto` and `voices`), and each referee's. */
export type CharactersContent = { readonly hagy: CharacterName } & Readonly<
  Record<Exclude<CharacterId, 'hagy'>, CharacterContent>
>

/**
 * A place's words on the places screen (ui/places.ts) and the result screen (ui/screens.ts).
 * Short: the name on one line and the text on two on a 320 px phone.
 */
export interface PlaceText {
  /** Its name, such as "הרחוב". */
  readonly name: string
  /** A line about it, at most about 40 characters. */
  readonly text: string
  /**
   * "In it", for the next place's lock: "נפתח אחרי ניצחון <in>", such as "ברחוב". Hebrew folds
   * "in the" into one letter, so it is written out here rather than built from the name.
   */
  readonly in: string
  /**
   * The result screen's title when the place got him, such as "הרחוב ניצח": at most 12
   * characters. Written out (not built from the name) for the short form and the verb's gender.
   */
  readonly beats: string
  /**
   * The wave banner when nobody new arrives, such as "הרחוב מתחמם!" (ui/hud.ts's waveBanner).
   * Optional: without it the street's line is used.
   */
  readonly heats?: string
  /**
   * The result screen's win line starts with this: the place's final boss silenced, such as
   * "המקהלה השתתקה." (ui/screens.ts's resultView adds "סוף סוף שקט <in>."). Written out for the
   * verb's gender; keep the whole line within 40 characters. Optional: without it the street's.
   */
  readonly silenced?: string
}

/**
 * A won place's levels on the places screen (ui/places.ts): its marks (the best level won) and
 * the picker of the levels open there. Short: the picker's row fits a 320 px phone. `{n}` is
 * replaced by a number.
 */
export interface LevelWords {
  /** Before the picker's numbers, such as "רמה". */
  readonly label: string
  /** A level's button, for screen readers, `{n}` the level: "רמה {n}". */
  readonly level: string
  /** The marks, for screen readers, `{n}` the best level won (1 and up): "ניצחתם ברמה {n}". */
  readonly marks: string
  /** Beside the picker for a level above 0, `{n}` its extra pay with its plus ("+60%"): "{n} מטבעות". */
  readonly pay: string
}

/** One level-up card's words. Keep both short: they must fit a card on a 320 px phone. */
export interface CardText {
  /** The card's title, a few words on one line. */
  readonly name: string
  /** What it does, at most about 40 characters (two short lines on a phone). */
  readonly text: string
}

/**
 * The words of the banner a mini-boss's chest puts up when Hagy opens it. A level reads
 * "+1 <item's card name>" over "<level> <n>"; an evolution `evolve` over the evolved form's card
 * name; coins "+15" under `coins`. Health puts up no banner (the heal sign under the health bar shows it). Short: one line on
 * a 320 px phone.
 */
export interface ChestWords {
  /** Over the evolved form's name, such as "אבולוציה!". */
  readonly evolve: string
  /** Over a merged weapon's name, such as "איחוד!". */
  readonly merge: string
  /** Before the new level's number, such as "רמה" ("רמה 3"). */
  readonly level: string
  /** Over the coins it gave ("+15"), such as "מטבעות". */
  readonly coins: string
  /** The reel's title (ui/chest-reel.ts), such as "קופה!". */
  readonly reel: string
  /** How a size shows on the reel, `{n}` the number: "x{n}" ("x3"). */
  readonly size: string
  /** The reel's title once it lands on the biggest size, such as "ג׳קפוט!". */
  readonly jackpot: string
  /** Under the health a reward gave on the reel ("+30"), such as "חיים". */
  readonly health: string
  /** Under the rewards once they are all shown: a tap closes the reel. */
  readonly tap: string
}

/**
 * The wandering seller's words (game/seller.ts): the banner when he arrives and his stall
 * (ui/seller.ts). Short: one line each on a 320 px phone; `{n}` is a number.
 */
export interface SellerWords {
  /** The banner's small line when he arrives, and the stall's title, such as "המוכר הנודד". */
  readonly title: string
  /** The banner's big line when he arrives: walk into him to buy. */
  readonly arrive: string
  /** The coins he takes now, `{n}` the number: "מטבעות מהריצה: {n}". */
  readonly money: string
  /** Under it: what is bought comes off the run's pay. */
  readonly note: string
  /** On a card already bought. */
  readonly bought: string
  /** On a card no longer offered (a new item past the caps). */
  readonly gone: string
  /** The button that walks on (he leaves). */
  readonly leave: string
}

/**
 * A shop upgrade's words. The shop adds the numbers from tuning.ts: "+20 <unit>" now, and what
 * the next level brings. Short: the name on one line and the text on two on a 320 px phone.
 */
export interface UpgradeText {
  /** The upgrade's name, a few words. */
  readonly name: string
  /** What it does, at most about 40 characters. */
  readonly text: string
  /**
   * After its bonus, such as "חיים" ("+20 חיים"). Health, luck, blocks and rerolls are counts
   * ("+2 חסימות"), speed, XP, area and magnet shares ("+8%"), cooldown a share taken off ("−8%").
   * For the one-time purchases (revive, reroll, the 4th card) it is the whole line, such as "פעם
   * אחת בכל ריצה".
   */
  readonly unit: string
}

/**
 * An achievement's words on the starting-weapon picker (ui/weapons.ts), under the weapon it opens
 * while that weapon is locked. Short: one line each on a 320 px phone.
 */
export interface AchievementText {
  /** Its name, a few words, such as "בלי שריטה". */
  readonly name: string
  /**
   * What it takes, at most about 34 characters. `{n}` is replaced by the rule's number from
   * tuning.ts ("להשתיק {n} צועקים" → "להשתיק 3000 צועקים"), so the words and the rule can't drift.
   */
  readonly needs: string
}

/** The words on every level-up card, by what the card gives. */
export interface CardContent {
  readonly weapons: Record<WeaponId, CardText>
  readonly passives: Record<PassiveId, CardText>
  /** A weapon's evolved form (offered once the weapon is at its top level and its partner is held). */
  readonly evolved: Record<EvolvedWeaponId, CardText>
  /** Two evolved weapons merged into one (offered once both are held evolved; it frees a slot). */
  readonly merged: Record<MergedWeaponId, CardText>
  /** The small rewards that fill a level-up when fewer than 3 real choices are left. */
  readonly fillers: Record<FillerId, CardText>
  /**
   * The secret evolution's card (game/weapons.ts `SECRET`): it gives nothing away, its name is
   * "???"; the evolved form's own name (`evolved`) shows only once it is made.
   */
  readonly secret: CardText
}

/**
 * The daily game's panel (ui/daily.ts), opened from the places screen. Short: each line fits one
 * line on a 320 px phone (about 30 characters), `{n}` replaced by a number.
 */
export interface DailyWords {
  /** The panel's title and the places screen's button, such as "המשחק של היום". */
  readonly title: string
  /** Under the title: the same game for everyone today. */
  readonly same: string
  /** Over the twist's name, such as "הטוויסט של היום". */
  readonly twist: string
  /** The day's first try, `{n}` the bonus it pays with its plus ("+50"): "ניסיון ראשון: {n} מטבעות". */
  readonly first: string
  /** A later try the same day: practice, no bonus and the streak unmoved. */
  readonly practice: string
  /** The streak, `{n}` days in a row (2 and up): "רצף: {n} ימים". */
  readonly streak: string
  /** A streak of one day. */
  readonly streakOne: string
  /** No streak (never played, or broken). */
  readonly streakNone: string
  /** Over the starting weapons' row, such as "יוצאים עם". */
  readonly weapon: string
  /** The play button. */
  readonly play: string
  /**
   * Each twist's name (a few words) and what it does (at most about 34 characters), by id
   * (game/daily.ts `applyTwist`; the numbers are in tuning.ts `DAILY_*`).
   */
  readonly twists: Record<DailyTwistId, CardText>
}

/**
 * The album (ui/album.ts), opened from the start screen: one page per section, every shouter,
 * weapon, evolution, food, boss and character, the unseen ones dark. Short: a page's name fits its
 * tab on a 320 px phone (about 10 letters).
 */
export interface AlbumWords {
  /** The album's title and the start screen's button, such as "אלבום". */
  readonly title: string
  /** Each page's name, by section (progress/album.ts `ALBUM`). */
  readonly sections: Record<AlbumSectionId, string>
  /** The name shown for anything not seen yet. */
  readonly unseen: string
  /** What a screen reader says for anything not seen yet. */
  readonly unseenLabel: string
}

/**
 * The shop's two pages (ui/shop.ts): the tabs' names, shown once the second shop opens (every
 * first-shop item at its top), and the line on the second page while it is closed again (a
 * first-shop level sold back), when its levels can only be sold. Short: a tab's name fits half of a
 * 320 px phone (about 12 letters), the line two lines.
 */
export interface ShopWords {
  /** The first page's tab, such as "חנות". */
  readonly first: string
  /** The second page's tab. */
  readonly second: string
  /** The second page's line while it is closed. */
  readonly closed: string
}

export interface Content {
  /**
   * Hagy's face photo, a path under `public/` such as `'img/hagy.jpg'`, or `null` for the drawn
   * face. Crop it to the head alone, hair to chin, in the shape of `PHOTO_OVAL` in
   * `render/hagy-face.ts` (30 wide to 43 tall), with the sunglasses (or eyes) level and about
   * halfway down; it is shown in that oval and the angry eyebrows, squint, red and steam are drawn
   * on top of it. If the file is missing or won't load, the drawn face is shown instead.
   */
  hagyPhoto: string | null
  /**
   * The group's voice clips, by sound slot: a file name under `public/sounds/voices/`, such as
   * `hurt: 'hagy-ouch.m4a'`. Empty until a person agrees to a clip. One-shot slots: `hit` (shouters
   * silenced), `hurt` (Hagy hit), `xp` (tokens picked up), `level-up`, `evolve`, `whistle` (a new
   * wave), `rage` (Hagy Mode, the "חאגאי!"), `hagi` (a "חגי" bubble), `boss-warning`, `win`, `lose`,
   * `break` (a street object broken), `eat` (Hagy eats food), `chest` (a chest opened without its reel), `reel` (a chest's reel spinning, about 2.5 s, ticks slowing to a stop), `jackpot` (the reel landing on the biggest size), `seller` (the wandering seller arrives, or a card is bought from him). And `chant`: the crowd's chant, played as a loop under the run, so its end must meet its start.
   * Keep the one-shots short (hits and XP come many times a second). A slot left out, or a clip
   * that is missing or won't play, uses the generic sound (or stays silent if the slot has none).
   */
  voices: VoicePack
  /**
   * The bosses: on the street `mini-boss` comes at 2:30, `mini-boss-2` at 5:00; in the wedding
   * hall `uncle` and `dj` at the same times, in the army base `sergeant` and `commander`, on the
   * beach `lifeguard` and `matkot`, in the hidden stadium `capo` and `steward`. The final boss at
   * 7:00: `choir` (the crowd merged into one head) on the street, `bride-mother` in the hall,
   * `chief` in the base, `beach-king` on the beach, `stadium-boss` (the club's owner) in the stadium.
   */
  bosses: BossContent[]
  /** The playable characters, by id (game/characters.ts): their names, and the referees' photos and voices. */
  characters: CharactersContent
  /**
   * The hats any character can wear, by id (game/characters.ts `HAT_IDS`), as named under the hat
   * picker's row. Short: about 12 letters at most, one line on a 320 px phone.
   */
  hats: Record<HatId, string>
  /** The places, by id, in the order they open (game/places.ts). */
  places: Record<PlaceId, PlaceText>
  /** A won place's level marks and picker on the places screen (`LevelWords`). */
  levels: LevelWords
  /**
   * The places screen's one-time banner when the secret stadium opens, `{name}` its name (places'
   * `stadium.name`). One line on a 320 px phone: about 26 letters with the name. Nothing else hints at it.
   */
  stadiumOpened: string
  /**
   * The crowd's kinds as shown in the game (the wave banner says "<name> בדרך!", the result
   * screen). Short: one line on a 320 px phone at the banner's size, about 16 letters at most.
   */
  crowdNames: Record<ShouterKindId, string>
  /** The level-up cards' names and what each does. */
  cards: CardContent
  /**
   * The food a broken street object leaves, by its look, as shown in the sign that rises from the
   * health bar when Hagy eats it ("+25 <name>"). Short: at most 8 letters, so the sign fits beside
   * the bar on a 320 px phone.
   */
  foods: Record<FoodLook, string>
  /** The chest's banner words (`ChestWords`). */
  chest: ChestWords
  /** The wandering seller's banner and stall (`SellerWords`). */
  seller: SellerWords
  /** The shop's permanent upgrades, by id (progress/upgrades.ts). */
  upgrades: Record<UpgradeId, UpgradeText>
  /** The shop's two pages (`ShopWords`). */
  shop: ShopWords
  /** The achievements, by id (progress/achievements.ts); each opens a starting weapon, a character, a hat or pays coins. */
  achievements: Record<AchievementId, AchievementText>
  /** The daily game's panel and its twists (`DailyWords`). */
  daily: DailyWords
  /** The album's title, pages and the unseen's name (`AlbumWords`). */
  album: AlbumWords
}

export const CONTENT: Content = {
  hagyPhoto: 'img/hagy.jpg',
  voices: {},
  bosses: [
    { id: 'mini-boss', name: 'ראש הצועקים', photo: null },
    { id: 'mini-boss-2', name: 'יו"ר האוהדים', photo: null },
    { id: 'choir', name: 'המקהלה', photo: null },
    { id: 'uncle', name: 'הדוד הרוקד', photo: null },
    { id: 'dj', name: 'הדי-ג׳יי', photo: null },
    { id: 'sergeant', name: 'הרס״ר', photo: null },
    { id: 'commander', name: 'המג״ד', photo: null },
    { id: 'lifeguard', name: 'המציל', photo: null },
    { id: 'matkot', name: 'אלוף המטקות', photo: null },
    { id: 'bride-mother', name: 'אמא של הכלה', photo: null },
    { id: 'chief', name: 'הרמטכ״ל', photo: null },
    { id: 'beach-king', name: 'מלך החוף', photo: null },
    { id: 'capo', name: 'הקאפו', photo: null },
    { id: 'steward', name: 'הסדרן', photo: null },
    { id: 'stadium-boss', name: 'הבעלים', photo: null },
  ],
  characters: {
    hagy: { name: 'חאגאי' },
    linesman: { name: 'הקוון', photo: null, voices: {} },
    fourth: { name: 'השופט הרביעי', photo: null, voices: {} },
    'var-ref': { name: 'שופט ה-VAR', photo: null, voices: {} },
  },
  hats: {
    cap: 'כובע מצחייה',
    crown: 'כתר',
    'party-hat': 'כובע מסיבה',
    beret: 'כומתה',
    headphones: 'אוזניות',
  },
  places: {
    street: { name: 'הרחוב', text: 'כל השכונה יצאה לצעוק עליו', in: 'ברחוב', beats: 'הרחוב ניצח', heats: 'הרחוב מתחמם!', silenced: 'המקהלה השתתקה.' },
    hall: { name: 'אולם החתונות', text: 'האורחים, הלהקה והדוד. כולם עליו', in: 'באולם', beats: 'האולם ניצח', heats: 'האולם מתחמם!', silenced: 'אמא של הכלה השתתקה.' },
    base: { name: 'הבסיס', text: 'טירונים, קצינים והרס״ר. כולם עליו', in: 'בבסיס', beats: 'הבסיס ניצח', heats: 'הבסיס מתחמם!', silenced: 'הרמטכ״ל השתתק.' },
    beach: { name: 'החוף', text: 'המציל, המטקות וכל החוף צועקים', in: 'בחוף', beats: 'החוף ניצח', heats: 'החוף מתחמם!', silenced: 'מלך החוף השתתק.' },
    stadium: { name: 'האצטדיון', text: 'הקאפו, הסדרן ואלף אולטראס', in: 'באצטדיון', beats: 'היציע ניצח', heats: 'היציע רותח!', silenced: 'הבעלים השתתק.' },
  },
  levels: {
    label: 'רמה',
    level: 'רמה {n}',
    marks: 'ניצחתם ברמה {n}',
    pay: '{n} מטבעות',
  },
  stadiumOpened: 'מקום סודי נפתח: {name}!',
  crowdNames: {
    kid: 'ילדים',
    scooter: 'רוכבי קורקינט',
    megaphone: 'אנשי מגפון',
    fan: 'אוהדים',
    bus: 'אוטובוס אוהדים',
  },
  cards: {
    weapons: {
      card: { name: 'כרטיס צהוב', text: 'נזרק על הצועק הכי קרוב' },
      whistle: { name: 'משרוקית', text: 'גל שריקה שמתפשט סביב חאגאי' },
      steam: { name: 'אדים', text: 'ענן עצבים שצורב את מי שקרוב' },
      slipper: { name: 'הכפכף של אמא', text: 'עף קדימה, חוזר, ומחטיף פעמיים' },
      var: { name: 'בדיקת VAR', text: 'קרן שסורקת פס דרך הקהל' },
      flag: { name: 'דגל נבדל', text: 'קו לבן שהקהל לא עובר' },
      penalty: { name: 'נקודת פנדל', text: 'מלכודת שנשארת מאחור' },
      stopwatch: { name: 'שעון עצר', text: 'מקפיא לרגע את כל מי שקרוב' },
      rulebook: { name: 'ספר החוקים', text: 'ספרים שמסתובבים סביב חאגאי' },
    },
    passives: {
      pocket: { name: 'כיס גדול', text: 'עוד כרטיסים בכל זריקה' },
      lungs: { name: 'ריאות חזקות', text: 'שריקות ואדים על שטח גדול יותר' },
      legs: { name: 'רגליים מהירות', text: 'חאגאי הולך מהר יותר' },
      'second-wind': { name: 'נשימה שנייה', text: 'הבריאות חוזרת לאט עם הזמן' },
      'sharp-eye': { name: 'עין חדה', text: 'כל הנשקים פוגעים חזק יותר' },
      'hot-blood': { name: 'דם חם', text: 'כל הנשקים חוזרים מהר יותר' },
      'quiet-reach': { name: 'אוזן קשבת', text: 'אוסף שקט ממרחק גדול יותר' },
      luck: { name: 'תלתן', text: 'יותר פגיעות קשות ותיבות גדולות' },
      armour: { name: 'מגני שוקיים', text: 'כל מכה על חאגאי כואבת פחות' },
      amount: { name: 'עוד אחד', text: 'כל נשק פוגע עוד פעם' },
      duration: { name: 'שעון חול', text: 'השפעות הנשקים נמשכות יותר' },
    },
    evolved: {
      'red-card': { name: 'כרטיס אדום', text: 'קופץ מצועק לצועק' },
      'final-whistle': { name: 'שריקת סיום', text: 'גל רחב שגם הודף אחורה' },
      sauna: { name: 'סאונה', text: 'אדים לוהטים שמאטים את כולם' },
      'slipper-storm': { name: 'סופת כפכפים', text: 'כפכפים מסתחררים לכל הכיוונים' },
      'all-angles': { name: 'VAR מכל הזוויות', text: 'שתי קרניים סורקות מסביב' },
      'offside-line': { name: 'קו נבדל', text: 'שני קווים ארוכים מצטלבים' },
      'penalty-kick': { name: 'פנדל!', text: 'מלכודות שמתפוצצות בטבעת' },
      'injury-time': { name: 'זמן פציעות', text: 'הקפאה רחבה וארוכה שגם כואבת' },
      'full-rulebook': { name: 'ספר החוקים המלא', text: 'פי שניים ספרים במעגל רחב' },
      'endless-var': { name: 'VAR אינסופי', text: 'הקרניים לא מפסיקות להסתובב' },
    },
    merged: {
      'full-judgement': { name: 'שיפוט מלא', text: 'כרטיס אדום ו-VAR בנשק אחד' },
      'storm-finale': { name: 'סערה וסיום', text: 'כפכפים ושריקת סיום בנשק אחד' },
    },
    fillers: {
      health: { name: 'כוס מים', text: 'מחזירה קצת בריאות' },
      rage: { name: 'עוד עצבים', text: 'ממלא חלק ממד העצבים' },
      vacuum: { name: 'שקט כללי', text: 'כל השקט ברחוב עף לחאגאי' },
      coins: { name: 'קופת מטבעות', text: 'עוד קצת מטבעות לסוף הריצה' },
    },
    secret: { name: '???', text: 'אף אחד לא יודע מה זה' },
  },
  foods: {
    falafel: 'פלאפל',
    watermelon: 'אבטיח',
    'ice-pop': 'ארטיק',
    skewer: 'שיפוד',
    cake: 'עוגה',
    bourekas: 'בורקס',
    schnitzel: 'שניצל',
    loof: 'לוף',
    wafer: 'ופל',
    corn: 'תירס',
    beigele: 'בייגלה',
    limonana: 'לימונענע',
    seeds: 'גרעינים',
    'hot-dog': 'נקניקייה',
    shawarma: 'שווארמה',
  },
  chest: {
    evolve: 'אבולוציה!',
    merge: 'איחוד!',
    level: 'רמה',
    coins: 'מטבעות',
    reel: 'קופה!',
    size: 'x{n}',
    jackpot: 'ג׳קפוט!',
    health: 'חיים',
    tap: 'הקישו להמשיך',
  },
  seller: {
    title: 'המוכר הנודד',
    arrive: 'לכו אליו לקנות!',
    money: 'מטבעות מהריצה: {n}',
    note: 'מה שקונים יורד מהתשלום בסוף',
    bought: 'נקנה',
    gone: 'אין מקום',
    leave: 'ממשיכים בדרך',
  },
  upgrades: {
    health: { name: 'לב חזק', text: 'יותר חיים בתחילת כל ריצה', unit: 'חיים' },
    speed: { name: 'נעלי ריצה', text: 'חאגאי הולך מהר יותר', unit: 'מהירות' },
    xp: { name: 'ראש פתוח', text: 'כל השקט שווה יותר, רמות מהר יותר', unit: 'שקט' },
    revive: { name: 'קם מהדשא', text: 'בחיים 0 חאגאי קם עם חצי חיים', unit: 'פעם אחת בכל ריצה' },
    reroll: { name: 'חלוקה מחדש', text: 'מחלקים שוב את קלפי הרמה', unit: 'פעם אחת בכל ריצה' },
    luck: { name: 'תלתן', text: 'יותר מכות קריטיות ותיבות גדולות יותר', unit: 'מזל' },
    area: { name: 'ריאות ברזל', text: 'השריקה והאדים מגיעים רחוק יותר', unit: 'טווח' },
    cooldown: { name: 'יד מהירה', text: 'כל הנשקים חוזרים מהר יותר', unit: 'המתנה' },
    magnet: { name: 'אוזניים גדולות', text: 'השקט עף אליו מרחוק יותר', unit: 'משיכה' },
    cards: { name: 'קלף רביעי', text: 'ארבעה קלפים בכל עליית רמה', unit: 'קלף נוסף בכל רמה' },
    blocks: { name: 'עוד חסימות', text: 'עוד קלפים לחסום בכל ריצה', unit: 'חסימות' },
    rerolls: { name: 'עוד חלוקות', text: 'עוד חלוקות מחדש בכל ריצה', unit: 'חלוקות' },
  },
  shop: {
    first: 'החנות',
    second: 'החנות הסודית',
    closed: 'סגור לקניות עד שכל החנות הראשונה במקסימום. מכירה פתוחה',
  },
  achievements: {
    silencer: { name: 'שקט בשכונה', needs: 'להשתיק {n} צועקים בסך הכל' },
    'boss-hunter': { name: 'צייד בוסים', needs: 'לנצח {n} בוסים בסך הכל' },
    'triple-evolution': { name: 'אבולוציה משולשת', needs: '{n} אבולוציות בריצה אחת' },
    untouched: { name: 'בלי שריטה', needs: 'לנצח בלי לחטוף אף מכה' },
    'meet-linesman': { name: 'דגל למעלה', needs: 'לנצח באולם' },
    'meet-fourth': { name: 'לוח החילופים', needs: 'לנצח בבסיס' },
    'meet-var-ref': { name: 'בדיקה חוזרת', needs: 'לנצח בחוף' },
    'hold-the-line': { name: 'מחזיק את הקו', needs: 'להשתיק {n} צועקים בריצה אחת' },
    'lucky-spot': { name: 'מלכודת זהב', needs: 'להפיל {n} צועקי זהב בריצה אחת' },
    'stoppage-time': { name: 'תוספת זמן', needs: 'לשרוד {n} דקות בהארכה' },
    'by-the-book': { name: 'לפי הספר', needs: '{n} אבולוציות בריצה אחת' },
    'linesman-win': { name: 'קוון מנצח', needs: 'לנצח בתור הקוון' },
    'fourth-win': { name: 'רביעי ראשון', needs: 'לנצח בתור השופט הרביעי' },
    'var-ref-win': { name: 'אחרי בדיקה', needs: 'לנצח בתור שופט ה-VAR' },
    'party-time': { name: 'מסיבת ניצחון', needs: 'לנצח {n} פעמים בסך הכל' },
    crowned: { name: 'מלך השכונה', needs: 'להשתיק {n} צועקים בסך הכל' },
    'won-street': { name: 'הרחוב שקט', needs: 'לנצח ברחוב' },
    'won-hall': { name: 'האולם שקט', needs: 'לנצח באולם' },
    'won-base': { name: 'הבסיס שקט', needs: 'לנצח בבסיס' },
    'won-beach': { name: 'החוף שקט', needs: 'לנצח בחוף' },
    'level-3': { name: 'עולים שלב', needs: 'לנצח ברמה {n} באחד המקומות' },
    'level-5': { name: 'רמה עליונה', needs: 'לנצח ברמה {n} באחד המקומות' },
    'streak-3': { name: 'רצף קטן', needs: 'רצף של {n} ימים במשחק של היום' },
    'streak-7': { name: 'רצף ארוך', needs: 'רצף של {n} ימים במשחק של היום' },
    jackpot: { name: 'ג׳קפוט!', needs: 'לפתוח תיבה שנוחתת על ג׳קפוט' },
    'elite-hunter': { name: 'צייד זהב', needs: 'להפיל {n} צועקי זהב בריצה אחת' },
    'long-extra': { name: 'הארכה ארוכה', needs: 'לשרוד {n} דקות בהארכה' },
    'first-merge': { name: 'שניים באחד', needs: 'לאחד שני נשקים לנשק אחד' },
    'untouched-daily': { name: 'יום נקי', needs: 'לנצח במשחק של היום בלי מכה' },
    everything: { name: 'הכל פתוח', needs: 'להשיג את כל שאר ההישגים' },
  },
  daily: {
    title: 'המשחק של היום',
    same: 'אותו משחק לכולם, רק היום',
    twist: 'הטוויסט של היום',
    first: 'ניסיון ראשון: {n} מטבעות',
    practice: 'כבר שיחקתם היום: זה אימון',
    streak: 'רצף: {n} ימים',
    streakOne: 'רצף: יום אחד',
    streakNone: 'עוד אין רצף',
    weapon: 'יוצאים עם',
    play: 'משחקים',
    twists: {
      'fast-crowd': { name: 'קהל בטורבו', text: 'הקהל רץ מהר, והרמות באות מהר' },
      'no-food': { name: 'בלי אוכל', text: 'שום דבר שנשבר לא משאיר אוכל' },
      'rage-full': { name: 'עצבים מההתחלה', text: 'מד העצבים מתחיל כמעט מלא' },
      glass: { name: 'חאגאי מזכוכית', text: 'חצי חיים, אבל רמות מהר יותר' },
      swarm: { name: 'נחיל', text: 'הרבה יותר צועקים, וחלשים יותר' },
      magnet: { name: 'מגנט', text: 'השקט נאסף מרחוק' },
      heavy: { name: 'כבד', text: 'חאגאי איטי, אבל מחטיף חזק' },
      feast: { name: 'סעודה', text: 'האוכל מרפא כפול וחוזר מהר' },
      'lone-wolf': { name: 'זאב בודד', text: 'רק נשק הפתיחה, בלי נשקים נוספים' },
      'early-bosses': { name: 'בוסים מוקדמים', text: 'כל הבוסים מגיעים חצי דקה קודם' },
    },
  },
  album: {
    title: 'אלבום',
    sections: {
      shouters: 'צועקים',
      weapons: 'נשקים',
      evolutions: 'אבולוציות',
      foods: 'אוכל',
      bosses: 'בוסים',
      characters: 'דמויות',
    },
    unseen: '???',
    unseenLabel: 'עוד לא נראה',
  },
}
