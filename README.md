# חאגאי נגד כולם

A small arcade "survivors" game for the phone, held upright. This time you are Hagy, the referee. Crowds come at him from every side shouting "חאגאי!", and he cards them on his own while you steer him through the street. Touching a shouter costs health; when it runs out, the run is lost. Silenced shouters drop "שקט" tokens, and every level-up pauses the run for a choice of 3 cards: a new weapon or passive, or the next level of one you have. A weapon at full level with its partner passive evolves: yellow card + big pocket → red card; whistle + strong lungs → "שריקת סיום"; steam + hot blood → "סאונה"; slipper + quick legs → "סופת כפכפים"; VAR beam + sharp eye → "VAR מכל הזוויות" (four more weapons, four more passives, combined evolutions and blocking cards: see Weapons and passives). About one weapon hit in 20 is critical and does double damage. Each weapon hit's damage floats up from the shouter as a number (a critical hit's bigger and yellow); fewer show at once on a slow phone, they fade in place under reduced motion, and the settings turn them off. A boss going down, an evolution and Hagy Mode starting freeze the run for a split second (not under reduced motion). Hagy's face gets angrier as he levels, kills fill a rage meter that sets off Hagy Mode on its own, and a rare "חגי" pickup calms the whole street for 3 seconds. Street objects (a wheelie bin, a kiosk, a stack of plastic chairs) stand around the street, and any weapon that touches one breaks it: it leaves food (which heals 25 when he walks over it, and waits on the ground while his health is full), a small pile of "שקט" tokens, or now and then a magnet that pulls in every token on the street. The passive "נשימה שנייה" brings health back slowly. The crowd changes every minute: megaphone people stop to shout (a red cone on the ground warns where, step out of it), and a fans' bus splits into a group of fans when it goes down. A mini-boss comes at 2:30 and another at 5:00, and each leaves a golden chest where it falls: walking over it holds the run while a reel spins and lands on how many rewards it holds (usually 1, sometimes 3, rarely 5, a jackpot that also pays 50 coins, with a fanfare and a gold flash; a player's very first chest always holds 3), then shows them one by one (a tap skips to the result, another closes it; under reduced motion it lands at once), and each reward evolves a weapon that is ready, or else raises one of his items a level, or else heals him, or else pays coins. From 1:00 about one new shouter in 60 is an elite (never while a boss is up): a gold outline and 8 times the health, and where it falls it leaves a small chest that gives 1 reward as soon as he walks over it, with a banner and no reel. Once a run, at a random time between 3:00 and 6:00 (only when no boss is up or announced and its 30 seconds would end before the next boss's warning; otherwise it waits), a VAR screen on a stand appears near Hagy: touching it doubles the crowd for 30 seconds, with a red border round the screen, and surviving them opens a golden chest with its reel where he stands. At about 4:00 (or right after a boss fight going on then) a wandering seller with a pushcart stands near Hagy for 40 seconds, with a bell and a gold banner: walking into him holds the run on his stall, 3 cards from the level-up's choices (a health card fills in when fewer are left), each bought with the coins the run has earned so far (a new item 40, a level 25, health 15); what is spent comes off the run's pay at the end, and walking on sends him away. At 7:00 the final boss comes (on the street the crowd merges into The Choir, a giant chanting head; each other place has its own): beat it to win the run. Every run, won or lost, pays coins (for its kills, time and bosses, more for a win), shown on the result screen and kept in `localStorage` with lifetime stats. The shop (from the start or the result screen) spends them on permanent upgrades, 5 levels each: max health, speed and XP gain, and on two one-time purchases that then work once in every run: a revive (health 0 brings Hagy back at half health and clears the shouters around him) and a reroll (a button under the level-up cards deals them again). Refunds are free: any bought level can be sold back ("מכירה" under its buy button) for its full price, top level first. With every item there at its top, a second shop opens beside it (luck, area, cooldown, magnet, a 4th level-up card, more blocks and more rerolls: see The second shop). Before each run a places screen picks where it goes: the street first, and beating the final boss in a place opens the next. The wedding hall has its own crowd (guests and kids, the band, no bus), its own two mini-bosses (the dancing uncle, the DJ), the bride's mother as its final boss (a giant in an evening dress and a towering hairdo, waving a handkerchief) with the hora (quicker, thinner rings and bigger groups of guests), a dance floor, and tables, speakers and balloons that leave skewers, cake and bourekas. The army base brings recruits and megaphone officers from the start and the army bus early, the sergeant major and the commander, the chief of staff as its final boss (a giant in uniform, a general's cap and ribbons) with the drill (full rings marching out fast, and squads led by officers), a parade ground lined with whitewashed stones, and sandbags, crates and jerrycans that leave schnitzel, loof and wafers. The beach brings quick bike riders from the start and the toughest crowd, the lifeguard and the matkot champion, the beach king as its final boss (a giant in swim shorts, a crown and sunglasses) with the waves (a steady stream of thin, slow rings), sand with a boardwalk, and umbrellas, coolers and deckchairs that leave corn, beigele and limonana. Once a place is won, its extra time opens there: no final boss, the crowd keeps rising minute by minute and the two mini-bosses keep coming (each with its chest), and the time survived is the score, the best per place kept and a new one marked as a record on the result screen. Once the street is won, the places screen also opens "המשחק של היום", the daily game: one run a day, the same for everyone (see Daily game). Achievements open things: more starting weapons (silencing enough shouters over all runs opens the whistle, beating enough bosses the steam, evolving 3 weapons in one run the slipper, and winning without taking a hit the VAR beam), the other referees (see Characters), hats (see Characters) and coins (a coins achievement pays once, into the bank, when it is earned); the result screen names each one a run earns and what it opened, and the places screen shows the weapon a run starts with and opens a picker that says what each locked one needs. The album ("אלבום", beside the shop on the start screen) has a page each for the shouters, weapons, evolutions (the combined ones too), foods, bosses and characters, with how many of each have been seen: whatever a finished run met (a shouter that came out, a weapon held, a form it took, a food eaten, a boss that came, who played; extra time and the daily game count too) is drawn as in the game with its name, everything else as a dark silhouette named "???". Its words are in `src/content.ts` (`album`). Settings (the gear on the start and result screens) turn the sound and the damage numbers on or off and give a save code: the whole save as one line to copy, and to paste back on another phone (a broken or foreign code, or one from a newer version, is refused and changes nothing). The preview address and the final address keep separate progress; a save code moves it between them.

The game also hides a few secrets. Finding them is part of the game, so this file doesn't say what they are or how to get to them.

Everything runs in the browser: no server, no account. A static site (Vite and TypeScript, no framework), one canvas for the street and plain DOM for the HUD, the cards and the screens.

## Controls

Steering is all you do: the weapons fire on their own.

| | Phone (upright, one thumb) | Laptop |
|---|---|---|
| Move | Put your thumb down anywhere on the street: a joystick appears under it and follows it until you lift. Not in the strips along the edges (the HUD at the top, the gesture bar at the bottom, a thin strip at each side) | WASD or the arrow keys |
| Pick a card | Tap one of the 3 cards | 1 / 2 / 3 (top row or numpad), or click |
| Pause | The pause button, or leave the page | Esc |
| Mute | The mute button | The mute button |
| Drawing | n/a | n/a |

Held sideways, a phone (or a tablet) shows a "turn it upright" screen and pauses. On a laptop the game plays in an upright 9:16 column in the middle of the window.

## Bosses

Each place has two mini-bosses (at 2:30 and 5:00, each leaving a chest) and a final boss (at 7:00; beating it wins the run). Every mini-boss has a signature move, warned before it hurts, and a twist that opens a weak moment (double damage, a gold glow; a stunned boss shows stars). The twists are bonuses: the weapons fire on their own, so every boss also falls to plain damage while Hagy keeps his distance and steps out of the warnings. The numbers are in `src/game/tuning.ts` (`BOSS_MOVES`).

| Place | Boss | Move | Weak moment |
|---|---|---|---|
| Street | ראש הצועקים (scarf, giant megaphone) | Once Hagy is within 7 m, a wide shout cone every 6 s: its red cone shows on the ground for 1.2 s first, 25 damage inside | Stunned for 3 s after each shout |
| Street | יו"ר האוהדים (team shirt, flag) | Calls a ring of 8 fans turning around him; while any stands he takes half damage. A new ring 12 s after the last call, once the old one is gone | Break the ring: exposed for 4 s |
| Street | המקהלה (final) | The crowd merges into one giant chanting head: rings of letters and spat groups | none |
| Hall | הדוד הרוקד (suit, tie on his head) | Every 9 s he dances in circles across the floor for 3 s, at twice his speed | Dizzy (stunned) for 2.5 s after each dance |
| Hall | הדי-ג׳יי (headphones, turntable) | Once Hagy is within 7 m, puts down 2 speakers (350 health) beside him; each sends a beat ring every 2.5 s (15 damage as it passes) | none: break both speakers and the waves stop |
| Hall | אמא של הכלה (final) | Leads the hora: quicker, thinner rings and bigger groups of guests | none |
| Base | הרס״ר (beret, clipboard) | Every 10 s, with Hagy within 9 m, marches a line of 8 recruits across the street through Hagy's row (they can be silenced for tokens) | Stands alone, stunned, for 4 s after each call |
| Base | המג״ד (uniform, sunglasses) | Every 8 s, with Hagy within 9 m, stands still for 2 s and marks 3 red circles across his line to Hagy, which blow up 1.5 s later (30 damage inside) | Stands still while he calls them (no double damage) |
| Base | הרמטכ״ל (final) | Leads the drill: full rings marching out fast, and squads led by officers | none |
| Beach | המציל (red shorts, whistle, rescue ring) | Every 7 s, with Hagy within 8 m, throws his ring: a catch pulls Hagy 3 m toward him (walking away saves at most half). Puts his tower (600 health) down behind him, and every 20 s walks back to it to heal 15% | none: break the tower and he can't heal |
| Beach | אלוף המטקות (cap, paddle) | With Hagy within 9 m, hits a ball that bounces in a 12 × 20 m box (20 damage a pass through Hagy) and comes back after 3 bounces | Stunned for 2.5 s when the ball comes back |
| Beach | מלך החוף (final) | Leads the waves: a steady stream of thin, slow rings | none |

## Weapons and passives

Hagy holds at most 4 weapons and 4 passives, each with 5 levels. A weapon at level 5 whose partner passive he holds is offered its evolution (a card, or a chest's first reward). The numbers are in `src/game/tuning.ts`, the names and card texts in `src/content.ts`.

| Weapon | What it does | Partner | Evolution |
|---|---|---|---|
| כרטיס צהוב (`card`) | Thrown at the nearest shouter, piercing more by level | כיס גדול (`pocket`) | כרטיס אדום: bounces from shouter to shouter |
| משרוקית (`whistle`) | A ring growing round Hagy, hitting each shouter once | ריאות חזקות (`lungs`) | שריקת סיום: wider, harder, pushes them back |
| אדים (`steam`) | An aura that burns whoever presses on him | דם חם (`hot-blood`) | סאונה: hotter and wider, and slows them |
| הכפכף של אמא (`slipper`) | Flies ahead and back, hitting on both legs | רגליים מהירות (`legs`) | סופת כפכפים: big slippers whirling out all round |
| בדיקת VAR (`var`) | A line that sweeps across the nearest shouter | עין חדה (`sharp-eye`) | VAR מכל הזוויות: two long beams sweep the whole circle |
| דגל נבדל (`flag`) | Plants a chalk line ahead of him: no shouter but a boss can cross it, and touching it hurts | מגני שוקיים (`armour`) | קו נבדל: two long lines crossing |
| נקודת פנדל (`penalty`) | Drops a trap where he stands; the shouters walking after him step on it | תלתן (`luck`) | פנדל!: the first to step on one sets it off, blasting everyone around |
| שעון עצר (`stopwatch`) | A pulse round him freezes the shouters in reach: they stand still and hold their shouts (touching one still hurts). Bosses are only slowed. It does no damage | שעון חול (`duration`) | זמן פציעות: a wider, longer freeze that also hurts, bosses too |
| ספר החוקים (`rulebook`) | Books circle him, hitting each body they pass at most once every 0.6 s | עוד אחד (`amount`) | ספר החוקים המלא: twice the books on a wider orbit |

The four new weapons (flag, penalty spot, stopwatch, rulebook) are found on the level-up cards and in chests; they can't be picked as the starting weapon yet.

The passives besides the partners' own: נשימה שנייה (`second-wind`, health comes back slowly) and אוזן קשבת (`quiet-reach`, "שקט" tokens fly in from further). Four of them work on every weapon:

- **תלתן (luck):** +1 to +5 points of critical-hit chance, and bigger chests: at level 5 a chest holds 1 reward half the time, 3 four times in ten and 5 one time in ten.
- **מגני שוקיים (armour):** 1 to 5 off every hit on Hagy (a touch, a shout, a boss's attack), never below 1.
- **עוד אחד (amount):** +1, +1, +2, +2, +3 of each weapon's things: cards and slippers per throw, VAR lines, whistle rings (one after another), steam ticks, flag lines, traps lying at once, stopwatch pulses, books. Levels 2 and 4 add nothing on their own; a whole extra of everything at every level was far too strong.
- **שעון חול (duration):** ×1.1 to ×1.5 on how long the weapons' effects last: the sauna's slow, the flag's lines, the traps, the freeze, the books' orbit. Never Hagy Mode or the "חגי" calm.

**Combined evolutions.** With both evolved weapons of a pair held, a "איחוד!" card is offered (always given a slot, like an evolution; a chest gives it too): כרטיס אדום + VAR מכל הזוויות → שיפוט מלא, סופת כפכפים + שריקת סיום → סערה וסיום. The merged weapon fires both forms, each at its own numbers, from one slot, so the other slot is free for a new weapon. An evolution card whose form merges with one he holds says so ("איחוד עם ...").

**Blocking cards.** Every run has 3 blocks (the daily game too): the small tag on a weapon or passive card's corner, with the count left. A block takes that item out of the run for good: the card is dealt again at once (the other two stay), and the item is never offered again, nor levelled by a chest, even if he already holds it (blocking the starting weapon's upgrade stops it levelling). Evolutions, combined evolutions and the filler cards can't be blocked.

## Daily game

"המשחק של היום" opens once the street is won: a button at the top of the places screen opens its panel, with the day's place, its twist, whether this is the first try or practice, the streak, and the starting weapon to go with. Rules:

- **One game a day, the same for everyone.** The day is the phone's local date. Its key alone sets the run's seed and draws the day's place (any of the 4, open or not) and one twist, so everyone who plays that day meets the same crowd at the same times, whatever weapon they pick. A run that crosses midnight counts for the day it started.
- **Everyone starts equal.** The shop's upgrades don't apply (base health, speed and XP, no revive, no reroll) and Hagy plays; the only choice is the starting weapon, from the open ones (for that run only, the saved one is kept).
- **The first try counts.** It is used up when it starts (closing the tab mid-run uses it), and it pays 50 coins on top of the run's own, win or lose, and moves the streak: +1 if the last daily played was yesterday, otherwise back to 1. Every later try that day is practice: its usual coins, stats and achievements, but no bonus, no streak, and "אימון" on the result and the share card.
- **A daily win opens nothing**: no place, no extra-time record.
- **The result** shows when the final boss fell (a win) or how long Hagy held (a loss), with the bonus and the streak or "אימון", and shares as "המשחק של 13.12 · ניצחתי ב-6:12" or "המשחק של 13.12 · החזקתי 4:32" ("(אימון)" after practice).

The twists (numbers in `src/game/tuning.ts`, `DAILY_*`; words in `src/content.ts`):

| Twist | What changes |
|---|---|
| קהל בטורבו (`fast-crowd`) | The crowd walks twice as fast, and levels need half the XP |
| בלי אוכל (`no-food`) | Broken objects never leave food |
| עצבים מההתחלה (`rage-full`) | The rage meter starts at 95%, so the first few kills set off Hagy Mode |
| חאגאי מזכוכית (`glass`) | Half the max health, and levels need half the XP |
| נחיל (`swarm`) | 1.5× the shouters, at 0.7× their health (bosses keep theirs) |
| מגנט (`magnet`) | "שקט" tokens are picked up from 3× as far |
| כבד (`heavy`) | Hagy walks at 0.85× speed, and every weapon does 1.3× damage |
| סעודה (`feast`) | Food heals twice as much, and broken objects come back twice as soon |
| זאב בודד (`lone-wolf`) | Only the starting weapon: no other weapon is offered |
| בוסים מוקדמים (`early-bosses`) | Every boss, the final one too, comes 30 s earlier |

## Characters

Hagy isn't the only referee. The places screen has a character pill beside the starting weapon's; it opens a list of the four, each with his face, his traits and his own weapon. An open one is picked with a tap; a locked one says what opens it. Each is opened by an achievement, winning a place (beating its final boss); the result screen names it ("דמות חדשה"), and he stays open for good, even if that rule changes later:

| Character | Opens after | Traits | His weapon |
|---|---|---|---|
| חאגאי (`hagy`) | always open | the original | כרטיס צהוב |
| הקוון (`linesman`) | a win in the wedding hall | 1.2× speed, 0.75× max health | משרוקית |
| השופט הרביעי (`fourth`) | a win in the army base | "שקט" tokens picked up from 1.6× as far | כרטיס צהוב |
| שופט ה-VAR (`var-ref`) | a win on the beach | the rage meter starts half full | בדיקת VAR |

The traits work on top of the shop's upgrades. Picking a character also makes his weapon the starting weapon when that weapon is open (the weapon picker can still change it afterwards). The pick is saved and used for every run in the places, extra time too; the daily game is always played as Hagy. Each is drawn in his own kit (the linesman's flag, the fourth official's number board, the VAR referee's headset and tablet), and the result screen, the share line and the share card name and show the one played. The crowd still shouts "חאגאי!" whoever is played. The numbers are in `src/game/tuning.ts` (`LINESMAN_*`, `FOURTH_PICKUP`, `VAR_REF_START_RAGE`), the names in `src/content.ts` (`characters`).

**Hats.** Under the characters, the same list has a row of hats: a cap (a win as the linesman), a crown (20,000 shouters silenced over all runs), a party hat (10 wins over all runs), a beret (a win as the fourth official) and headphones (a win as the VAR referee), each earned by its achievement (the result screen says "כובע חדש" and names it). An earned hat is put on with a tap (the list stays open; "no hat" takes it off) and whoever is played wears it, in the daily game too; a locked one is greyed, and a tap on it says what earns it. A hat is looks only: it changes nothing in a run. The names are in `src/content.ts` (`hats`).

## Place levels

The game as it always was is level 0 of a place. Winning a place there opens its level 1, and winning level N opens level N+1, up to 5. A won place on the places screen shows 5 stars beside its "ניצחתם" badge (gold up to the best level won there) and, under its row, a small "רמה" picker with a button for each open level and what the level picked pays ("+60% מטבעות"); tapping a level only picks it, and the place's own button starts the run at that level. The picker starts on the level last played in that place (until the page is reloaded), otherwise on 0.

Each level is harder than the one below it, and keeps every effect below it:

| Level | What gets harder |
|---|---|
| 1 | The crowd has 1.3× the health (The Choir's spat groups too) |
| 2 | The mini-bosses have 1.4× the health and walk 1.15× faster |
| 3 | Half as much food from the street objects (more "שקט" piles and magnets instead) |
| 4 | The final boss walks 1.3× faster and sends its rings 1.2× as often |
| 5 | Every walking shouter is 1.2× faster |

Each level pays 20% more than the base, found coins included (level 3: ×1.6, level 5: ×2), win or lose, and the result screen says the level played and its extra pay ("רמה 3 ברחוב · +60% מטבעות"). Only a win records the level, and only a higher one than the place's best. Extra time and the daily game are always played at level 0, and their wins never record a level. A good build still wins at level 5: in a simulated run with two weapons evolved by 5:00 and the shop's health, speed and XP upgrades at their top, every seed won; without the upgrades a crude autopilot lost level 5 every time, so the shop matters there. The numbers are in `src/game/tuning.ts` ("Place levels": `LEVEL_*`, `MAX_PLACE_LEVEL`, `LEVEL_PAY_PERCENT`), the words in `src/content.ts` (`levels`).

## Events during the run

Three things come from the run's own seeded stream of events (`run.eventRng`, the run's seed mixed with `EVENT_SEED_MIX`), so they never shift the crowd, the cards or the chests, a seed replays them, and the daily game has the same ones for everyone. Extra time and the daily game have all three; none comes while a boss is up or announced.

| Event | When | What it does |
|---|---|---|
| Elite shouter | From 1:00, each new shouter of the crowd has a 1 in 60 chance | A gold outline and 8× its health. Where it falls it leaves a small chest (at most 4 lying at once): walking over it gives 1 reward at once, with a banner and no reel, no hold. Small chests don't count as the run's chests (the first-chest rule and the chest achievement are about the bosses' chests) |
| VAR shrine | Once, at a random time between 3:00 and 6:00, when its 30 s would end before the next boss's warning (otherwise it waits for the next gap) | A VAR screen on a stand 6 m from Hagy. Touching it blows the whistle and doubles the crowd's spawns for 30 s, with a pulsing red border round the screen; surviving them opens a golden chest with its reel where he stands (losing during them gives nothing) |
| Wandering seller | At 4:00 (or right after a boss fight going on then), for 40 s | A pushcart under a striped umbrella 6 m from Hagy, with a bell and a gold banner, blinking in his last 10 s. Walking into him holds the run on his stall: 3 cards from the level-up's choices (health only when fewer are left), a new item 40 coins, a level 25, health 15, paid from the coins the run has earned so far (its pay as if it ended now, at its place level). What is spent comes off the run's pay at the end (never below 0). "ממשיכים בדרך" sends him away; one visit a run |

How often: in simulated 7-minute runs (Hagy kept alive) a weak build met 2 to 5 elites and a strong one, which kills faster and so brings more of the crowd, 12 to 24. The shrine and the seller come only in the gaps between bosses, so a run that takes long over the 2:30 mini-boss can miss the shrine (and meet the seller later), and a run with the shrine at about 4:00 can meet the seller during its 30 s (his stall holds the shrine's clock too). With the crowd at the cap (`?debug&stress`) the shrine's doubling changes nothing on screen (the cap holds); with a killable crowd and every weapon evolved, the shouters standing at 3:20 went from about 20 to about 60 during it, and a frame still took about 1.5 ms (2.3 ms at the slowest 5%) in a desktop browser at phone size. The numbers are in `src/game/tuning.ts` (`ELITE_*`, `SHRINE_*`, `SELLER_*`), the seller's words in `src/content.ts` (`seller`).

## Achievements

30 in all, each earned once and kept for good. A run that earns any names each on the result screen, under the coins line, with what it opened ("הישג חדש: מלך השכונה · כובע חדש: כתר", "הישג חדש: הרחוב שקט · +50 מטבעות"); several at once scroll in their own short list on a small phone, so the buttons under them stay on screen. The ones counted over all runs, or by places won, are checked at every settled run, so a save from before them earns them (and their coins) at its next run, won or lost.

| Opens | Achievements (what earns each) |
| --- | --- |
| A starting weapon | whistle: 3,000 silenced over all runs · steam: 10 bosses beaten over all runs · slipper: 3 evolutions in one run · VAR: a win without a hit · flag: 2,000 silenced in one run · penalty spot: 5 elites down in one run · stopwatch: 5:00 in extra time · rulebook: 4 evolutions in one run |
| A character | the linesman: win the hall · the fourth official: win the base · the VAR referee: win the beach |
| A hat | cap: a win as the linesman · beret: a win as the fourth official · headphones: a win as the VAR referee · party hat: 10 wins over all runs · crown: 20,000 silenced over all runs |
| Coins, paid once into the bank | win the street 50, the hall 100, the base 150, the beach 200 · win at level 3 anywhere 100, level 5 200 · a daily streak of 3 days 50, of 7 days 150 · a jackpot chest 50 · 10 elites down in one run 100 · 10:00 in extra time 150 · a combined evolution 100 · a daily win without a hit 100 · every other achievement 200 |

The coins line's "+N" is the run's own pay; an achievement's coins show in its own line and are already in the bank beside it. Winning the hall, the base or the beach earns two at once (the character and the coins). The numbers are in `src/game/tuning.ts` (`ACHIEVEMENT_*`), the names and what each needs in `src/content.ts` (`achievements`).

## The second shop

Once every item in the first shop is at its top level, the shop shows two tabs under the bank: "החנות" and "החנות הסודית". The second one sells:

| Item | Levels | What each level gives | Prices |
|---|---|---|---|
| תלתן (luck) | 5 | +1% critical hits and a step toward bigger chests, like a level of the luck passive | 150, 250, 400, 600, 850 |
| ריאות ברזל (area) | 5 | +5% to the whistle's and the steam's reach | 150, 250, 400, 600, 850 |
| יד מהירה (cooldown) | 5 | Every weapon comes back 4% sooner | 250, 400, 600, 850, 1200 |
| אוזניים גדולות (magnet) | 5 | +15% to the "שקט" tokens' pickup reach | 100, 180, 300, 450, 650 |
| קלף רביעי (a 4th card) | 1 | Every level-up deals 4 cards, in two rows of two (key 4 picks the 4th) | 2000 |
| עוד חסימות (blocks) | 2 | One more block a run | 300, 600 |
| עוד חלוקות (rerolls) | 2 | One more reroll a run, on top of the first shop's | 300, 600 |

All of it costs 13,280 coins: about 30 street wins at level 0 (a win pays about 435) or 15 at level 5 (about 870). Its bonuses add to the passives picked in a run, and the reroll button says how many the run has left ("נשארו 3"). Selling a first-shop level below its top closes the second shop for buying, but what was bought there keeps working and can still be sold back. The daily game ignores both shops.

**The cap.** Both shops together may give Hagy at most 2.5× damage and 2× health (`SHOP_DAMAGE_CAP`, `SHOP_HEALTH_CAP`): the shops' own bonuses only, not the passives picked in a run. No item scales damage, so damage here is what cooldown gives (1 ÷ the cooldown scale). With both shops full today Hagy has 1.25× damage and 1.5× health, inside the cap, which is a ceiling for later items rather than a target. In simulated street runs at level 5 with a slow build, the first shop alone won 1 of 3 seeds and both shops full 2 of 3; with the steps raised to the cap every seed won with Hagy barely touched, so the shop, not the build, decided the run. A crude autopilot (walking a square, always the first card) with both shops full still lost the street to the 5:00 mini-boss: the shop alone doesn't carry a run. The numbers are in `src/game/tuning.ts` (`UPGRADE_*` after the first shop's, `SHOP_*_CAP`), the words in `src/content.ts` (`upgrades`, `shop`).

## Develop

Node 24 (the version the deploy uses).

```sh
npm install
npm run dev       # dev server with hot reload
npm test          # Vitest, plain Node (no browser)
npm run build     # tsc (it's also the lint: unused locals and parameters fail it), then vite build into dist/
npm run preview   # serve dist/
```

`BASE_PATH` sets the path the built site is served from (default `/`), e.g. `BASE_PATH=/hagy-survivors/ npm run build`.

Switches in the address, for checking the game (they change nothing else):

- `?debug`: a small panel with frames per second, the live shouters against the cap, the quality level, and the street objects standing.
- `?stress`: every new run starts with the crowd already at the cap, to see the worst case at once (try it with CPU throttling in the dev tools). Both together: `?debug&stress`.

To try it on a phone, run `npm run dev -- --host` and open the address it prints for the network from a phone on the same Wi-Fi.

## Layout

- `src/game/`: the simulation, seeded and free of the DOM. `run.ts` holds one mutable run that `step` changes in place; the crowd lives in fixed typed arrays (`enemies.ts`) with a uniform grid for hits (`grid.ts`); `spawner.ts` and `waves.ts` bring the crowd minute by minute, `shouts.ts` is the megaphone people's shout and `bus.ts` the fans' bus splitting; `bosses.ts` and `choir.ts` are the mini-bosses and The Choir, `boss-moves.ts` the bosses' twists (their attacks, stuns, guard rings, dance spins, the DJ's speakers and their beat waves, the sergeant major's marching lines of recruits, the commander's strike circles, the lifeguard's rescue ring (pulling Hagy toward him) and his tower he climbs to heal, the matkot champion's bouncing ball, and weak moments of double damage), `revive.ts` the shop's revive; `weapons/` holds each weapon, with `hits.ts` (every weapon hit: the critical hits and the step's hits list), `passives.ts`, `offers.ts` (the 3 cards and the evolutions), `xp.ts`, `rage.ts` (Hagy Mode) and `pickups.ts`; `objects.ts` holds the street objects (where they stand, breaking them, what each leaves), `loot.ts` the food, magnets and chests on the ground (picking them up) and `chest.ts` what an opened chest gives; `places.ts` is each place (its crowd table, bosses, Choir twist, floor and objects) and builds a run's config for it (or for its extra time). `daily.ts` is the daily game's day (its key, seed, place and twist) and its run's config, `characters.ts` the playable characters' numbers (and the hats' ids, `HAT_IDS`), and `levels.ts` a place's levels 1–5 folded into its run's config. `events.ts` is the events during a run, from their own seeded stream (the elite shouters and their small chests, the VAR shrine), and `seller.ts` the wandering seller (same stream; his prices come off the run's pay, `progress/pay.ts`). `met.ts` lists what a run met, for the album (`RunResult.met`; the ids are saved, so they never change). Every number to tune is in `src/game/tuning.ts`. `src/progress/`: `save.ts` is the versioned save (`survivors:v1`), `economy.ts` what a run pays and how it goes into the save when it ends, `upgrades.ts` the shops' upgrades (both shops' items and prices, buying and selling back, when the second shop opens, folding them into a run's config under the cap), `unlocks.ts` which places (and their extra time and levels) are open, `records.ts` the best extra time per place, `achievements.ts` the achievements and what they open (starting weapons, characters, hats, coins) (the save also keeps the daily game's tried day and streak), `characters.ts` which characters and hats are open and picking them, `album.ts` the album's entries and what the save has seen, `savecode.ts` the save code (making one, reading one back, restoring it).
- `src/render/`: the canvas (`canvas.ts`), the follow camera and play column (`camera.ts`), the repeating floor, the stamped crowd sprites, Hagy's face (`hagy-face.ts`, angrier by level), The Choir's head, `boss-props.ts` (the props kit the bosses, the characters and the hats are drawn with), `particles.ts` (bursts from a fixed pool, the screen shake), `damage-numbers.ts` (the hits' numbers from a fixed pool, and their switch) and `quality.ts` (drops particles, then the crowd cap, when frames run slow; calmer under the system's reduced-motion setting), and `share-card.ts` (the score card picture: his face at his final anger level, win or loss, the place, the time, the evolved weapons and the address).
- `src/input/`, `src/ui/`: the keyboard, the touch stick, the HUD, the level-up cards, the chest's reel, the seller's stall, the screens, the shop, the places screen, the daily game's panel, the starting-weapon picker, the characters and hats list, the album, the settings, the install prompt (after the second finished run: the browser's own dialog, or on an iPhone the save code copied and the steps to add it to the home screen; the installed app's first launch offers "שחזור") and the rotate overlay. `src/loop.ts` is the frame loop, pause and countdown; `src/share.ts` shares a result (the score card through the phone's share sheet, or the text line and link copied); `src/main.ts` only wires it all together.
- `src/audio.ts`: the sound slots (see Sounds). `src/debug.ts`: the `?debug` and `?stress` switches. `src/freeze.ts`: how long a big moment freezes the run.
- `src/content.ts`: the one file to edit for faces, voices, names and card texts.
- `tests/`: one test file per module, plain Node with injected fakes.
- `scripts/make-sounds.mjs`: rebuilds the synthesized sounds.
- `public/manifest.webmanifest` and `public/icons/`: the installed app (portrait, standalone, its `start_url` and `scope` relative, so they follow `BASE_PATH`). `scripts/make-icons.mjs` redraws the icons (a yellow card on the street); replace the PNGs by hand to use other ones.
- `src/pwa/`: the service worker for offline play. `sw.ts` is built to `sw.js` at the base path (its scope) by the precache plugin in `vite.config.ts`, which writes in front of it the build's file list (`precache.ts` `precacheList`: everything the build writes, public/ included, but the worker, maps, notes and `CNAME`) and its cache, `survivors-<build hash>`. A new build's worker deletes only older `survivors-` caches, never another game's on the same origin. `register.ts` registers it, in a build only, and watches for a new build's worker, which waits until the start or result screen's "עדכון" chip is tapped (never during a run or with the cards up); then it takes over and the page reloads.

## Preview deploy

Every push to `main` runs `.github/workflows/deploy.yml`: `npm ci`, `npm test`, a build with `BASE_PATH: /hagy-survivors/`, then `dist/` force-pushed as a single commit to the `gh-pages` branch. The preview is at <https://dinklliks.github.io/hagy-survivors/>.

One-time setup on GitHub: create the repo `dinklliks/hagy-survivors`, push `main`, wait for the first run of the workflow, then set Settings > Pages > Source to "Deploy from a branch", `gh-pages`, `/ (root)`. When the game moves to its own domain, `BASE_PATH` becomes `/`.

## Saved data

Everything saved lives in `localStorage` under keys starting with `survivors:`, and the game never reads or writes any other key. Today that is `survivors:muted`, `survivors:numbers` (the damage numbers' switch) and the progress save `survivors:v1`. The preview shares its origin (`dinklliks.github.io`) with the other Hagy games there, which use their own prefixes (chagai3's is `chase:`), so clearing one game's keys never touches another's. A save on the preview address and one on the final address are separate.

## Faces and consent

`hagyPhoto` and each boss's `photo` in `src/content.ts` name a picture under `public/` (such as `img/hagy.jpg`). Without one, the game draws Hagy's face and a silhouette for each boss, and is complete that way. A photo of a real person is committed only once that person has agreed: everything in `public/` ships with the site, and stays in the public repo and its history even after it's deleted. The same goes for voice clips (see below).

Hagy's face is his photo: Hagy agreed to it being in the repo and on the site. `public/img/hagy.jpg` is only his head, hair to chin (138 × 198 px, about 5 KB), cut from a larger photo that is kept outside this repo, in the planning folder (`plans/assets/hagy-source.webp`), and never committed here. The cut: turned 5° clockwise so the sunglasses sit level, the box x 527–665, y 199–421 of the turned photo, its height squeezed to 198 px (the face a little wider), and everything outside the oval painted dark. It is shown in its own oval (`PHOTO_OVAL` in `src/render/hagy-face.ts`, narrower than the drawn face's) with the angry brows, squint, red and steam drawn on top; if it won't load, the drawn face is shown. The bosses still have no photos. The three other referees (see Characters) have drawn faces only: each has `photo: null` and no voice clips in `characters` in `src/content.ts`, until the person they're based on agrees.

## Sounds

Every sound is a named slot (`hit`, `hurt`, `xp`, `level-up`, `evolve`, `whistle`, `rage`, `hagi`, `boss-warning`, `win`, `lose`, `break`, `eat`, `chest`, `reel`, `jackpot`, `seller`, and the `chant` loop; see `SLOT_GENERIC` in `src/audio.ts`). A slot plays the group's voice clip from `voices` in `src/content.ts` (files in `public/sounds/voices/`), or a generic sound from `public/sounds/generic/` when it has no clip or the clip won't load or decode. Generic sounds and voice clips download on page load, and everything is decoded with Web Audio on the first tap or key. A one-shot sound plays at most a few copies at once (`SOUND_LIMITS` in `src/game/tuning.ts`). The bosses' moves have no sounds of their own: each reuses `boss-warning`, `whistle` or `hit` (`MOVE_SLOT` in `src/audio.ts`), and a weak moment opening blows the short whistle. The chant loops while the run is going or the level-up cards are up, louder as the crowd grows. Mute is saved in `localStorage` under `survivors:muted`.

Generic sounds (24 kHz mono WAV, about 930 KB together). The first five are copied from chagai3 ([`dinklliks/hagy-chase`](https://github.com/dinklliks/hagy-chase)); the rest are synthesized here:

| File | Used for | Source | Author | License |
|---|---|---|---|---|
| `whistle-short.wav` | `whistle` (a new wave; a boss's weak moment opening; the VAR shrine's 30 seconds starting; the sergeant major's march, the lifeguard's throw and climb) | Cut from [218318 referee whistle blow, gymnasium](https://commons.wikimedia.org/wiki/File:218318_splicesound_referee-whistle-blow-gymnasium.wav) (originally [Freesound #218318](https://freesound.org/people/SpliceSound/sounds/218318/)), via chagai2 and chagai3 | SpliceSound | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `whistle-long.wav` | `lose` | Same recording, the steady part of the blow stretched to ~1.2 s | SpliceSound | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `crowd-ooh.wav` | `hurt` | Synthesized for the original game (`dinklliks/chagai-yellow-card`) by its `scripts/make-sounds.mjs` | the original game | self-generated, no third-party rights |
| `cheer.wav` | `hagi` (the "חגי" calm), `win` | Synthesized by chagai3's `scripts/make-sounds.mjs`: a few dozen "aah" voices through vowel formants, roar noise and claps | chagai3 | self-generated, no third-party rights |
| `hagy-burst.wav` | `rage` (Hagy Mode) | Synthesized by chagai3's `scripts/make-sounds.mjs`: a rising whoosh and buzz into a ringing chord | chagai3 | self-generated, no third-party rights |
| `chant-loop.wav` | `chant` (the crowd, all run long) | Synthesized by `scripts/make-sounds.mjs`: a 2.56 s loop of synthetic voices chanting "חא-גא-י" and three claps over a murmuring crowd bed, its end folded onto its start so it loops without a seam. No recorded voices | this game | self-generated, no third-party rights |
| `hit.wav` | `hit` (shouters silenced; the DJ's beat, the matkot champion's paddle) | Synthesized by `scripts/make-sounds.mjs`: a short soft tap with a contact click | this game | self-generated, no third-party rights |
| `xp.wav` | `xp` ("שקט" tokens picked up) | Synthesized by `scripts/make-sounds.mjs`: two quick bell notes a fourth apart | this game | self-generated, no third-party rights |
| `level-up.wav` | `level-up` | Synthesized by `scripts/make-sounds.mjs`: a rising C major arpeggio of bell notes and a sparkle | this game | self-generated, no third-party rights |
| `evolve.wav` | `evolve` | Synthesized by `scripts/make-sounds.mjs`: a fast run up two octaves into a shimmering chord with twinkles | this game | self-generated, no third-party rights |
| `boss-warning.wav` | `boss-warning` (a boss coming; the head shouter's cone, the chairman's fan ring, the uncle's spin, the commander's circles) | Synthesized by `scripts/make-sounds.mjs`: two blasts of a tense, buzzy stadium horn | this game | self-generated, no third-party rights |
| `break.wav` | `break` (a street object broken) | Synthesized by `scripts/make-sounds.mjs`: a hollow knock and crack, then a few bits skittering away | this game | self-generated, no third-party rights |
| `eat.wav` | `eat` (Hagy eats food) | Synthesized by `scripts/make-sounds.mjs`: a crunchy bite and a smaller second crunch | this game | self-generated, no third-party rights |
| `chest.wav` | `chest` (a chest opened without its reel) | Synthesized by `scripts/make-sounds.mjs`: a short bright brass fanfare ending on a held chord, with a little sparkle | this game | self-generated, no third-party rights |
| `reel.wav` | `reel` (a chest's reel spinning) | Synthesized by `scripts/make-sounds.mjs`: ratchet ticks slowing to a stop over about 2.5 s, then a landing clack | this game | self-generated, no third-party rights |
| `jackpot.wav` | `jackpot` (the reel lands on 5) | Synthesized by `scripts/make-sounds.mjs`: three quick brass notes up to a held chord, with falling bell sparkles | this game | self-generated, no third-party rights |
| `seller.wav` | `seller` (the wandering seller arrives, or a card is bought from him) | Synthesized by `scripts/make-sounds.mjs`: a two-note shop bell over a short jingle of coins | this game | self-generated, no third-party rights |

To rebuild the synthesized eleven, run `node scripts/make-sounds.mjs` (seeded, so it writes the same files every time; it doesn't touch the five copied ones, and it filters out the deep bass a phone speaker can't play). To rebuild the copied five, use `scripts/make-sounds.mjs` in chagai3 or the original game, with the source WAV from the Commons page above for the whistles.

Voice clips: none yet. A clip of a real person goes into `public/sounds/voices/` (and so into the public repo and its history) only once that person has agreed; until then the game plays the generic sound for that slot.
