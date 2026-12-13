import { describe, expect, it } from 'vitest'
import {
  FILLER_IDS,
  OFFER_TUNING,
  applyOffer,
  chooseOffer,
  offerKey,
  openChoice,
  pairHint,
  readyEvolutions,
  realOffers,
  rollOffers,
} from '../src/game/offers.ts'
import { PASSIVE_IDS, givePassive, passiveLevel, type OwnedPassive } from '../src/game/passives.ts'
import { FULL_LIMITS, RUN_CONFIG, createRun, step, type Run, type RunConfig } from '../src/game/run.ts'
import { CROWD_TUNING } from '../src/game/spawner.ts'
import { FILLER_COINS, MAX_PASSIVES, MAX_WEAPONS, OFFER_COUNT, PASSIVE_LEVELS, WEAPON_LEVELS } from '../src/game/tuning.ts'
import type { Offer } from '../src/game/types.ts'
import { MERGES, WEAPONS, WEAPON_IDS, giveWeapon } from '../src/game/weapons.ts'
import { dropXp, liveTokens, xpToNext } from '../src/game/xp.ts'

/** No spawns: nothing but what each test sets up. */
const QUIET: RunConfig = { ...RUN_CONFIG, crowd: { ...CROWD_TUNING, waves: [] } }
const UNARMED: RunConfig = { ...QUIET, startWeapons: [] }

const keys = (offers: readonly Offer[]) => offers.map(offerKey)

/**
 * Every weapon and passive he can hold, at its top level. Every weapon but the card is marked
 * evolved, so the card's is the only evolution these tests can meet (the card not evolved).
 */
function maxedOut(run: Run): void {
  // Every weapon but each merge's second half (as if merged away), so no merge is ready.
  const merged = new Set(Object.values(MERGES).map((m) => m.second))
  for (const id of WEAPON_IDS) if (!merged.has(id)) giveWeapon(run.weapons, id)
  for (const w of run.weapons) {
    w.level = WEAPON_LEVELS
    if (w.id !== 'card') w.evolved = true
  }
  for (const id of PASSIVE_IDS) givePassive(run.passives, id).level = PASSIVE_LEVELS
}

describe('the tuning', () => {
  it('caps at 4 weapons and 4 passives, 5 levels each, 3 cards', () => {
    expect(MAX_WEAPONS).toBe(4)
    expect(MAX_PASSIVES).toBe(4)
    expect(PASSIVE_LEVELS).toBe(5)
    expect(OFFER_COUNT).toBe(3)
    expect(RUN_CONFIG.offers).toBe(OFFER_TUNING)
  })
})

describe('passives', () => {
  it('are given once, at level 1', () => {
    const owned: OwnedPassive[] = []
    const a = givePassive(owned, 'legs')
    a.level = 3
    expect(givePassive(owned, 'legs')).toBe(a)
    expect(owned).toEqual([{ id: 'legs', level: 3 }])
    expect(passiveLevel(owned, 'legs')).toBe(3)
    expect(passiveLevel(owned, 'pocket')).toBe(0)
  })
})

describe('offerKey', () => {
  it('is equal for equal offers and different otherwise', () => {
    expect(offerKey({ kind: 'weapon', id: 'card', level: 2 })).toBe('weapon:card:2')
    expect(offerKey({ kind: 'weapon', id: 'card', level: 3 })).not.toBe('weapon:card:2')
    expect(offerKey({ kind: 'passive', id: 'legs', level: 1 })).toBe('passive:legs:1')
    expect(offerKey({ kind: 'evolve', id: 'card' })).toBe('evolve:card')
    expect(offerKey({ kind: 'filler', id: 'vacuum' })).toBe('filler:vacuum')
  })
})

describe('realOffers', () => {
  it('a fresh run: the card’s next level, every other weapon and every passive, new', () => {
    const run = createRun(1, QUIET)
    expect(keys(realOffers(run))).toEqual([
      'weapon:card:2',
      'weapon:whistle:1',
      'weapon:steam:1',
      'weapon:slipper:1',
      'weapon:var:1',
      'weapon:flag:1',
      'weapon:penalty:1',
      'weapon:stopwatch:1',
      'weapon:rulebook:1',
      'passive:pocket:1',
      'passive:lungs:1',
      'passive:legs:1',
      'passive:second-wind:1',
      'passive:sharp-eye:1',
      'passive:hot-blood:1',
      'passive:quiet-reach:1',
      'passive:luck:1',
      'passive:armour:1',
      'passive:amount:1',
      'passive:duration:1',
    ])
  })

  it('a weapon he doesn’t hold is offered new, at level 1', () => {
    const run = createRun(1, UNARMED)
    expect(keys(realOffers(run))).toContain('weapon:card:1')
  })

  it('no new weapon at the weapon cap', () => {
    const run = createRun(1, { ...UNARMED, offers: { ...OFFER_TUNING, maxWeapons: 0 } })
    expect(realOffers(run).some((o) => o.kind === 'weapon')).toBe(false)
  })

  it('no new passive at the passive cap, but the ones he holds still level up', () => {
    const run = createRun(1, { ...QUIET, offers: { ...OFFER_TUNING, maxPassives: 2 } })
    givePassive(run.passives, 'pocket')
    givePassive(run.passives, 'legs')
    const offers = keys(realOffers(run))
    expect(offers).toContain('passive:pocket:2')
    expect(offers).toContain('passive:legs:2')
    expect(offers.some((k) => k.startsWith('passive:lungs'))).toBe(false)
  })

  it('nothing past the top level, and an evolved weapon levels no further', () => {
    const run = createRun(1, QUIET)
    run.weapons[0].level = WEAPON_LEVELS
    givePassive(run.passives, 'lungs').level = PASSIVE_LEVELS
    let offers = keys(realOffers(run))
    expect(offers.some((k) => k.startsWith('weapon:card'))).toBe(false)
    expect(offers.some((k) => k.startsWith('passive:lungs'))).toBe(false)

    run.weapons[0].level = 3
    run.weapons[0].evolved = true
    offers = keys(realOffers(run))
    expect(offers.some((k) => k.startsWith('weapon:card'))).toBe(false)
  })

  it('everything held at its top level: no real choice left', () => {
    const run = createRun(1, QUIET)
    maxedOut(run)
    expect(realOffers(run)).toEqual([])
  })
})

describe('second wind (נשימה שנייה)', () => {
  it('a fresh run is offered it, new, at level 1', () => {
    expect(PASSIVE_IDS).toContain('second-wind')
    expect(keys(realOffers(createRun(1, QUIET)))).toContain('passive:second-wind:1')
  })

  it('holding 4 passives (second wind among them): no new passive offered, only their next levels', () => {
    const run = createRun(1, QUIET)
    const four = PASSIVE_IDS.slice(0, MAX_PASSIVES)
    expect(four).toContain('second-wind')
    for (const id of four) givePassive(run.passives, id)
    expect(run.passives).toHaveLength(MAX_PASSIVES)
    const passives = realOffers(run).filter((o) => o.kind === 'passive')
    expect(passives.some((o) => o.kind === 'passive' && o.level === 1)).toBe(false)
    expect(keys(passives)).toEqual(four.map((id) => `passive:${id}:2`))
  })

  it('is no weapon’s partner: no pair hint, and it makes no evolution ready', () => {
    const run = createRun(1, UNARMED)
    for (const id of WEAPON_IDS) giveWeapon(run.weapons, id).level = WEAPON_LEVELS
    givePassive(run.passives, 'second-wind').level = PASSIVE_LEVELS
    for (const id of WEAPON_IDS) expect(WEAPONS[id].partner).not.toBe('second-wind')
    expect(pairHint(run, { kind: 'passive', id: 'second-wind', level: 1 })).toBeNull()
    expect(readyEvolutions(run)).toEqual([])
  })
})

describe('9 weapons and 11 passives for 4 slots each', () => {
  it('there are more of each than the caps hold', () => {
    expect(WEAPON_IDS.length).toBe(9)
    expect(PASSIVE_IDS.length).toBe(11)
    expect(WEAPON_IDS.length).toBeGreaterThan(MAX_WEAPONS)
    expect(PASSIVE_IDS.length).toBeGreaterThan(MAX_PASSIVES)
  })

  it('at both caps, only what he holds is offered: the rest stay out of the run', () => {
    const run = createRun(1, UNARMED)
    for (const id of ['var', 'steam', 'card', 'slipper'] as const) giveWeapon(run.weapons, id)
    for (const id of ['quiet-reach', 'hot-blood', 'sharp-eye', 'legs'] as const) givePassive(run.passives, id)
    expect(keys(realOffers(run))).toEqual([
      'weapon:card:2',
      'weapon:steam:2',
      'weapon:slipper:2',
      'weapon:var:2',
      'passive:legs:2',
      'passive:sharp-eye:2',
      'passive:hot-blood:2',
      'passive:quiet-reach:2',
    ])
  })
})

describe('readyEvolutions', () => {
  it('a weapon at its top level with its partner passive held is ready', () => {
    const run = createRun(1, QUIET)
    expect(readyEvolutions(run)).toEqual([])
    run.weapons[0].level = WEAPON_LEVELS
    expect(readyEvolutions(run)).toEqual([]) // no pocket yet
    givePassive(run.passives, 'lungs')
    expect(readyEvolutions(run)).toEqual([]) // not its partner
    givePassive(run.passives, 'pocket')
    expect(readyEvolutions(run)).toEqual([{ kind: 'evolve', id: 'card' }])
    run.weapons[0].evolved = true
    expect(readyEvolutions(run)).toEqual([]) // only once
  })

  it('the whistle pairs with the lungs', () => {
    const run = createRun(1, UNARMED)
    giveWeapon(run.weapons, 'whistle').level = WEAPON_LEVELS
    givePassive(run.passives, 'pocket')
    expect(readyEvolutions(run)).toEqual([])
    givePassive(run.passives, 'lungs')
    expect(readyEvolutions(run)).toEqual([{ kind: 'evolve', id: 'whistle' }])
  })

  it('a weapon with no evolution is never ready, whatever he holds', () => {
    // Every weapon in the registry has one now, so a config takes steam's away.
    const bare: RunConfig = {
      ...UNARMED,
      weapons: { ...WEAPONS, steam: { ...WEAPONS.steam, partner: null, evolved: null } },
    }
    const run = createRun(1, bare)
    giveWeapon(run.weapons, 'steam').level = WEAPON_LEVELS
    for (const id of PASSIVE_IDS) givePassive(run.passives, id)
    expect(readyEvolutions(run)).toEqual([])
  })

  it('below the top level the partner doesn’t make it ready', () => {
    const run = createRun(1, QUIET)
    run.weapons[0].level = WEAPON_LEVELS - 1
    givePassive(run.passives, 'pocket')
    expect(readyEvolutions(run)).toEqual([])
  })
})

describe('rollOffers', () => {
  it('always 3 different cards, over many seeds and states', () => {
    for (let seed = 0; seed < 200; seed++) {
      const run = createRun(seed, seed % 2 === 0 ? QUIET : UNARMED)
      // Walk a run through many level-ups picking at random, checking every roll.
      for (let k = 0; k < 30; k++) {
        const offers = rollOffers(run)
        expect(offers).toHaveLength(OFFER_COUNT)
        expect(new Set(keys(offers)).size).toBe(OFFER_COUNT)
        applyOffer(run, offers[run.rng.int(0, 2)])
        expect(run.weapons.length).toBeLessThanOrEqual(MAX_WEAPONS)
        expect(run.passives.length).toBeLessThanOrEqual(MAX_PASSIVES)
        for (const w of run.weapons) expect(w.level).toBeLessThanOrEqual(WEAPON_LEVELS)
        for (const p of run.passives) expect(p.level).toBeLessThanOrEqual(PASSIVE_LEVELS)
      }
    }
  })

  it('every card is a real choice while there are 3 or more', () => {
    const run = createRun(4, QUIET)
    const real = new Set(keys(realOffers(run)))
    for (let k = 0; k < 50; k++) {
      for (const key of keys(rollOffers(run))) expect(real.has(key)).toBe(true)
    }
  })

  it('fillers fill only what the real choices leave', () => {
    const run = createRun(4, QUIET)
    maxedOut(run)
    // One real choice left, the card's last level; the pocket is held but the card isn't ready to evolve.
    run.weapons[0].level = WEAPON_LEVELS - 1
    for (let k = 0; k < 20; k++) {
      const offers = rollOffers(run)
      expect(keys(offers)).toContain(`weapon:card:${WEAPON_LEVELS}`)
      expect(offers.filter((o) => o.kind === 'filler')).toHaveLength(2)
    }
  })

  it('the fillers are health, rage, the vacuum and coins', () => {
    expect(FILLER_IDS).toEqual(['health', 'rage', 'vacuum', 'coins'])
  })

  it('everything full: 3 different fillers, drawn from all 4, in a seeded order', () => {
    const run = createRun(9, QUIET)
    maxedOut(run)
    run.weapons[0].evolved = true // no evolution left either
    const all = new Set(FILLER_IDS.map((id) => `filler:${id}`))
    const seen = new Set<string>()
    const shown = new Set<string>()
    for (let k = 0; k < 40; k++) {
      const offers = rollOffers(run)
      expect(offers.every((o) => o.kind === 'filler')).toBe(true)
      expect(new Set(keys(offers)).size).toBe(OFFER_COUNT)
      for (const key of keys(offers)) {
        expect(all.has(key)).toBe(true)
        shown.add(key)
      }
      seen.add(keys(offers).join(','))
    }
    expect(shown).toEqual(all) // coins come up too
    expect(seen.size).toBeGreaterThan(1) // the order is drawn, not fixed

    const a = createRun(9, QUIET)
    const b = createRun(9, QUIET)
    for (const r of [a, b]) {
      maxedOut(r)
      r.weapons[0].evolved = true
    }
    expect(keys(rollOffers(a))).toEqual(keys(rollOffers(b)))
  })

  it('a ready evolution always gets a slot', () => {
    for (let seed = 0; seed < 50; seed++) {
      const run = createRun(seed, QUIET)
      run.weapons[0].level = WEAPON_LEVELS
      givePassive(run.passives, 'pocket')
      const offers = keys(rollOffers(run))
      expect(offers).toContain('evolve:card')
      expect(offers).toHaveLength(3)
      expect(new Set(offers).size).toBe(3)
    }
  })

  it('the same seed rolls the same cards', () => {
    const a = createRun(21, QUIET)
    const b = createRun(21, QUIET)
    for (let k = 0; k < 10; k++) expect(keys(rollOffers(a))).toEqual(keys(rollOffers(b)))
  })
})

describe('applyOffer', () => {
  it('a new weapon joins at level 1; the next level raises it', () => {
    const run = createRun(1, UNARMED)
    applyOffer(run, { kind: 'weapon', id: 'card', level: 1 })
    expect(run.weapons).toMatchObject([{ id: 'card', level: 1, evolved: false }])
    applyOffer(run, { kind: 'weapon', id: 'card', level: 2 })
    expect(run.weapons).toHaveLength(1)
    expect(run.weapons[0].level).toBe(2)
  })

  it('a new passive joins at level 1; the next level raises it; never past the top', () => {
    const run = createRun(1, QUIET)
    applyOffer(run, { kind: 'passive', id: 'lungs', level: 1 })
    expect(run.passives).toEqual([{ id: 'lungs', level: 1 }])
    for (let k = 0; k < 10; k++) applyOffer(run, { kind: 'passive', id: 'lungs', level: 2 })
    expect(run.passives).toEqual([{ id: 'lungs', level: PASSIVE_LEVELS }])
  })

  it('an evolution turns the weapon into its evolved form, keeping its slot', () => {
    const run = createRun(1, QUIET)
    run.weapons[0].level = WEAPON_LEVELS
    applyOffer(run, { kind: 'evolve', id: 'card' })
    expect(run.weapons).toMatchObject([{ id: 'card', level: WEAPON_LEVELS, evolved: true }])
    expect(run.evolutions).toBe(1)
    // Already evolved: nothing more happens, nothing more counts.
    applyOffer(run, { kind: 'evolve', id: 'card' })
    expect(run.evolutions).toBe(1)
  })

  it('coins add to the run’s coins, and send nothing', () => {
    const run = createRun(1, QUIET)
    expect(run.coins).toBe(0)
    applyOffer(run, { kind: 'filler', id: 'coins' })
    applyOffer(run, { kind: 'filler', id: 'coins' })
    expect(run.coins).toBe(2 * OFFER_TUNING.fillerCoins)
    expect(OFFER_TUNING.fillerCoins).toBe(FILLER_COINS)
    expect(run.events).toEqual([])
  })

  it('health gives some back, never above max', () => {
    const run = createRun(1, QUIET)
    const max = run.config.hagy.maxHealth
    run.hagy.health = 10
    applyOffer(run, { kind: 'filler', id: 'health' })
    expect(run.hagy.health).toBe(10 + OFFER_TUNING.fillerHealth)
    run.hagy.health = max - 1
    applyOffer(run, { kind: 'filler', id: 'health' })
    expect(run.hagy.health).toBe(max)
  })

  it('rage tops the meter up, never above full', () => {
    const run = createRun(1, QUIET)
    applyOffer(run, { kind: 'filler', id: 'rage' })
    expect(run.rage).toBeCloseTo(OFFER_TUNING.fillerRage, 10)
    for (let k = 0; k < 10; k++) applyOffer(run, { kind: 'filler', id: 'rage' })
    expect(run.rage).toBe(1)
  })

  it('the vacuum brings every token on the street to him', () => {
    const run = createRun(1, UNARMED)
    dropXp(run.tokens, 20, 0, 2)
    dropXp(run.tokens, -8, 25, 3)
    applyOffer(run, { kind: 'filler', id: 'vacuum' })
    for (let k = 0; k < 400 && liveTokens(run.tokens) > 0; k++) step(run, 20, [], FULL_LIMITS)
    expect(liveTokens(run.tokens)).toBe(0)
    expect(run.xp).toBe(5)
  })
})

describe('the choice', () => {
  it('opens only when the XP covers the next level', () => {
    const run = createRun(1, QUIET)
    run.xp = xpToNext(1) - 1
    expect(openChoice(run)).toBe(false)
    expect(run.choice).toBeNull()
    run.xp = xpToNext(1)
    expect(openChoice(run)).toBe(true)
    expect(run.level).toBe(2)
    expect(run.choice?.level).toBe(2)
    expect(run.events).toEqual([{ type: 'levelUp', level: 2, offers: run.choice?.offers }])
  })

  it('never opens a second one over an open choice', () => {
    const run = createRun(1, QUIET)
    run.xp = xpToNext(1) + xpToNext(2)
    openChoice(run)
    expect(openChoice(run)).toBe(false)
    expect(run.level).toBe(2)
  })

  it('a pick applies its card and closes the choice', () => {
    const run = createRun(1, QUIET)
    run.xp = xpToNext(1)
    openChoice(run)
    const offer = run.choice!.offers[2]
    expect(chooseOffer(run, 2)).toBe(true)
    expect(run.choice).toBeNull()
    if (offer.kind === 'passive') expect(passiveLevel(run.passives, offer.id)).toBe(1)
    if (offer.kind === 'weapon') expect(run.weapons.find((w) => w.id === offer.id)?.level).toBe(offer.level)
  })

  it('no choice open, or no such card: nothing happens', () => {
    const run = createRun(1, QUIET)
    expect(chooseOffer(run, 0)).toBe(false)
    run.xp = xpToNext(1)
    openChoice(run)
    const before = run.choice
    expect(chooseOffer(run, 5)).toBe(false)
    expect(run.choice).toBe(before)
  })

  it('two level-ups in a row: the second opens at once after the first pick', () => {
    const run = createRun(1, QUIET)
    run.xp = xpToNext(1) + xpToNext(2) + 3
    openChoice(run)
    expect(run.choice?.level).toBe(2)
    run.events.length = 0
    chooseOffer(run, 0)
    expect(run.level).toBe(3)
    expect(run.choice?.level).toBe(3)
    expect(run.xp).toBe(3)
    expect(run.events).toEqual([{ type: 'levelUp', level: 3, offers: run.choice?.offers }])
    chooseOffer(run, 0)
    expect(run.choice).toBeNull()
    expect(run.level).toBe(3)
  })

  it('two level-ups in a row through `step`: each picked, no time passing between them', () => {
    const run = createRun(1, { ...UNARMED, startWeapons: WEAPON_IDS })
    dropXp(run.tokens, 0.3, 0, xpToNext(1) + xpToNext(2))
    const first = step(run, 20, [], FULL_LIMITS)
    expect(first.map((e) => e.type)).toEqual(['xp', 'levelUp'])
    const elapsed = run.elapsed
    const second = step(run, 20, [{ type: 'choose', index: 1 }], FULL_LIMITS)
    expect(second.map((e) => e.type)).toEqual(['levelUp'])
    expect(run.elapsed).toBe(elapsed)
    step(run, 20, [{ type: 'choose', index: 2 }], FULL_LIMITS)
    expect(run.choice).toBeNull()
    expect(run.elapsed).toBe(elapsed + 20)
  })
})
