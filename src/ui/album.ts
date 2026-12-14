// The album ("אלבום"): every shouter, weapon, evolution, food, boss and character, one page per
// section (progress/album.ts `ALBUM`), opened from the start screen. A row of tabs names the pages
// with how many of each have been seen ("נשקים 3/9"), and the title how many in all; a page is a
// grid of pictures with their names. Anything a finished run met (the save's `seen`) is drawn as in
// the game; anything not seen yet is the same picture as a dark silhouette, named "???".
//
// The pictures reuse the game's own drawings: a shouter's walk frame from its sprite sheet, a
// food's from the loot's sheets, a weapon's (evolved or merged) card icon from the level-up cards,
// a boss as his bobblehead in his kit (The Choir: its head with the crowd round it), a character as
// his bobblehead with his face (or the photo). Each is painted big on a scratch canvas, trimmed to
// what was drawn and fitted into its tile, once per page shown (never per frame).
//
// The layer covers the play column over the start screen (and under the rotate overlay) and takes
// every tap; "חזרה" or Esc goes back. `albumView`, `entryName` and `countLine` are pure for tests;
// `createAlbum` touches the DOM and is checked in the dev server.

import { CONTENT, type AlbumWords, type Content } from '../content.ts'
import { isTouchDevice } from '../device.ts'
import type { CharacterId } from '../game/characters.ts'
import { MERGED_IDS } from '../game/weapons.ts'
import type { BossKindId, MergedWeaponId } from '../game/types.ts'
import { ALBUM, albumFor, entrySeen, type AlbumEntry, type AlbumSectionId } from '../progress/album.ts'
import type { Save } from '../progress/save.ts'
import { friendHead, type DrawHead } from '../render/bobblehead.ts'
import { BOSS_LOOKS, CHARACTER_LOOKS, FIGURE_BOX, createLookDrawer, type BossLook } from '../render/boss-props.ts'
import { paintChoirHead } from '../render/choir-head.ts'
import { drawHagyFace } from '../render/hagy-face.ts'
import { LOOT_BODY_FRAME, createLootSprites, createSprites, frameColumn, type SpriteSheet } from '../render/sprites.ts'
import { cardIconSvg } from './level-up.ts'

/** One thing on a page. */
export interface AlbumItem {
  /** `<section>:<id>`, unique in the album. */
  readonly key: string
  readonly entry: AlbumEntry
  /** Its name in the game's words, or the unseen's ("???"). */
  readonly name: string
  readonly seen: boolean
}

export interface AlbumPage {
  readonly id: AlbumSectionId
  /** The page's name ("נשקים"). */
  readonly name: string
  readonly items: readonly AlbumItem[]
  /** How many of its items have been seen. */
  readonly seen: number
}

export interface AlbumView {
  readonly title: string
  /** Every page, in the album's order. */
  readonly pages: readonly AlbumPage[]
  /** Seen in all, and how many there are. */
  readonly seen: number
  readonly total: number
}

const isMerged = (id: string): id is MergedWeaponId => (MERGED_IDS as readonly string[]).includes(id)

/** An entry's name as the game shows it (the crowd's kinds as in the wave banner). */
export function entryName(entry: AlbumEntry, content: Content = CONTENT): string {
  switch (entry.section) {
    case 'shouters':
      return content.crowdNames[entry.id]
    case 'weapons':
      return content.cards.weapons[entry.id].name
    case 'evolutions':
      return isMerged(entry.id) ? content.cards.merged[entry.id].name : content.cards.evolved[entry.id].name
    case 'foods':
      return content.foods[entry.id]
    case 'bosses':
      return content.bosses.find((b) => b.id === entry.id)?.name ?? entry.id
    case 'characters':
      return content.characters[entry.id].name
  }
}

/** Kept left-to-right inside the Hebrew line, so "3/9" doesn't turn round. */
const LTR = (text: string): string => `⁦${text}⁩`

/** "3/9": seen of all. */
export function countLine(seen: number, total: number): string {
  return LTR(`${seen}/${total}`)
}

/** The album for a save: every page (the stadium's bosses and foods once it is open), each item seen or not, and the counts. */
export function albumView(save: Pick<Save, 'seen'> & Partial<Pick<Save, 'placeLevels'>>, content: Content = CONTENT): AlbumView {
  const words: AlbumWords = content.album
  let seen = 0
  let total = 0
  const pages = albumFor(save).map((section): AlbumPage => {
    const items = section.entries.map((entry): AlbumItem => {
      const isSeen = entrySeen(entry, save.seen)
      return { key: `${entry.section}:${entry.id}`, entry, name: isSeen ? entryName(entry, content) : words.unseen, seen: isSeen }
    })
    const pageSeen = items.filter((i) => i.seen).length
    seen += pageSeen
    total += items.length
    return { id: section.id, name: words.sections[section.id], items, seen: pageSeen }
  })
  return { title: words.title, pages, seen, total }
}

// ---------- The pictures ----------

/** A loaded photo for a character's or a boss's face, or `null` for the drawn face (the silhouette). */
export interface AlbumPhotos {
  face(id: CharacterId): HTMLImageElement | null
  boss(id: BossKindId): HTMLImageElement | null
}

/** A tile's picture, in CSS px (style.css `.al-art`). */
const ART = 56
/** The scratch canvas a picture is painted on before it is trimmed, in px. */
const SCRATCH = 320
/** Sheet pixels per metre the shouters' and foods' sheets are painted at for the album. */
const SHEET_PPM = 160
/** A pixel counts as drawn above this alpha (the soft glows' edges don't). */
const DRAWN_ALPHA = 24
/** Room left round a fitted picture, as a share of the tile. */
const MARGIN = 0.06

interface Painter {
  paint(canvas: HTMLCanvasElement, entry: AlbumEntry): void
}

/** The drawings, made the first time the album opens; one scratch canvas reused for every picture. */
function createPainter(photos: AlbumPhotos): Painter {
  const scratch = document.createElement('canvas')
  scratch.width = SCRATCH
  scratch.height = SCRATCH
  const sctx = scratch.getContext('2d', { willReadFrequently: true })
  const sprites = createSprites()
  const loot = createLootSprites()
  const looks = createLookDrawer()

  /** A sheet's frame in `column`, as big as fits the scratch canvas. */
  function stampFrame(ctx: CanvasRenderingContext2D, sheet: SpriteSheet, column: number): void {
    const m = sheet.metrics
    const k = Math.min(SCRATCH / m.width, SCRATCH / m.height)
    ctx.drawImage(sheet.canvas, column * m.width, 0, m.width, m.height, 0, 0, m.width * k, m.height * k)
  }

  /** A bobblehead in `look` filling the scratch canvas (the props' box, FIGURE_BOX). */
  function figure(ctx: CanvasRenderingContext2D, look: BossLook, head: DrawHead): void {
    const b = FIGURE_BOX
    const scale = SCRATCH / Math.max(2 * b.halfWidth, b.top + b.bottom)
    looks.draw(ctx, { x: SCRATCH / 2, y: SCRATCH - b.bottom * scale }, scale, 1, look, head)
  }

  function draw(ctx: CanvasRenderingContext2D, entry: AlbumEntry): void {
    switch (entry.section) {
      case 'shouters':
        stampFrame(ctx, sprites.at(SHEET_PPM)[entry.id], frameColumn(0, true))
        return
      case 'foods':
        stampFrame(ctx, loot.at(SHEET_PPM).foods[entry.id], LOOT_BODY_FRAME)
        return
      case 'bosses': {
        const photo = photos.boss(entry.id)
        if (entry.id === 'choir') paintChoirHead(ctx, SCRATCH / 2, SCRATCH * 0.56, SCRATCH * 0.26, photo)
        else figure(ctx, BOSS_LOOKS[entry.id], friendHead(photo))
        return
      }
      case 'characters': {
        const id = entry.id
        const photo = photos.face(id)
        figure(ctx, CHARACTER_LOOKS[id], (c, at, radius) =>
          drawHagyFace(c, at, radius, { photo, effects: [], time: 0, calm: true, face: id }),
        )
        return
      }
      case 'weapons':
      case 'evolutions':
        return // Card icons are SVG (`artHtml`).
    }
  }

  return {
    paint(canvas, entry) {
      if (sctx === null) return
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      sctx.clearRect(0, 0, SCRATCH, SCRATCH)
      draw(sctx, entry)
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      // Trim to what was drawn, then fit it into the tile, centred.
      const data = sctx.getImageData(0, 0, SCRATCH, SCRATCH).data
      let minX = SCRATCH
      let minY = SCRATCH
      let maxX = -1
      let maxY = -1
      for (let y = 0; y < SCRATCH; y++) {
        for (let x = 0; x < SCRATCH; x++) {
          if (data[(y * SCRATCH + x) * 4 + 3] <= DRAWN_ALPHA) continue
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
      const dpr = Math.min(3, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1)
      const px = Math.round(ART * dpr)
      if (canvas.width !== px) canvas.width = px
      if (canvas.height !== px) canvas.height = px
      const ctx = canvas.getContext('2d')
      if (ctx === null) return
      ctx.clearRect(0, 0, px, px)
      if (maxX < minX) return
      const w = maxX - minX + 1
      const h = maxY - minY + 1
      const room = px * (1 - 2 * MARGIN)
      const k = Math.min(room / w, room / h)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(scratch, minX, minY, w, h, (px - w * k) / 2, (px - h * k) / 2, w * k, h * k)
    },
  }
}

// ---------- The layer ----------

export interface AlbumHandlers {
  /** "חזרה": back to the start screen. */
  onClose(): void
}

export interface Album {
  /** Add it over the screens and under the rotate overlay. */
  readonly el: HTMLDivElement
  /** Shows `view` (on its first page when it opens), or hides the layer for `null` (focus goes back to where it was before). */
  show(view: AlbumView | null): void
  isOpen(): boolean
}

const BACK_ICON = `<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** The group's words from content.ts go in as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/** For a screen reader: the line without its direction marks. */
const plain = (text: string): string => text.replace(/[⁦⁩]/g, '')

function artHtml(item: AlbumItem): string {
  const entry = item.entry
  if (entry.section === 'weapons' || entry.section === 'evolutions') {
    return `<svg class="al-art" viewBox="0 0 48 48" aria-hidden="true">${cardIconSvg(entry.id)}</svg>`
  }
  return `<canvas class="al-art" data-key="${item.key}" aria-hidden="true"></canvas>`
}

function itemHtml(item: AlbumItem, unseenLabel: string): string {
  return `
    <li class="al-item${item.seen ? '' : ' unseen'}" aria-label="${escapeHtml(item.seen ? item.name : unseenLabel)}">
      <span class="al-tile">${artHtml(item)}</span>
      <span class="al-name" aria-hidden="true">${escapeHtml(item.name)}</span>
    </li>`
}

function tabHtml(page: AlbumPage, selected: boolean): string {
  const count = countLine(page.seen, page.items.length)
  return `<button type="button" class="al-tab${selected ? ' selected' : ''}" role="tab" data-page="${page.id}" aria-selected="${selected}" aria-controls="al-grid" aria-label="${escapeHtml(`${page.name}, ${plain(count)}`)}"><span class="al-tab-name">${escapeHtml(page.name)}</span><span class="al-tab-count">${count}</span></button>`
}

export function createAlbum(
  handlers: AlbumHandlers,
  photos: AlbumPhotos = { face: () => null, boss: () => null },
  touch: () => boolean = () => isTouchDevice(),
  unseenLabel: string = CONTENT.album.unseenLabel,
): Album {
  const el = document.createElement('div')
  el.className = 'start-weapons album'
  el.hidden = true
  el.innerHTML = `
    <section class="sw-panel al-panel" role="dialog" aria-modal="true" aria-labelledby="al-title">
      <h2 id="al-title" class="sw-title"></h2>
      <p class="al-total"></p>
      <div class="al-tabs" role="tablist"></div>
      <ul class="al-grid" id="al-grid" role="tabpanel"></ul>
      <button type="button" class="screen-button sw-close">${BACK_ICON}<span>חזרה</span></button>
    </section>`
  const title = el.querySelector<HTMLHeadingElement>('#al-title')!
  const total = el.querySelector<HTMLParagraphElement>('.al-total')!
  const tabs = el.querySelector<HTMLDivElement>('.al-tabs')!
  const grid = el.querySelector<HTMLUListElement>('.al-grid')!
  const close = el.querySelector<HTMLButtonElement>('.sw-close')!
  let painter: Painter | null = null
  let view: AlbumView | null = null
  let page: AlbumSectionId = ALBUM[0].id
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  close.addEventListener('click', () => handlers.onClose())

  /** Draws the tabs and the page `page` of `view`. */
  function render(focusTab: boolean): void {
    if (view === null) return
    const shown = view.pages.find((p) => p.id === page) ?? view.pages[0]
    tabs.innerHTML = view.pages.map((p) => tabHtml(p, p.id === shown.id)).join('')
    grid.innerHTML = shown.items.map((item) => itemHtml(item, unseenLabel)).join('')
    grid.setAttribute('aria-label', shown.name)
    grid.scrollTop = 0
    painter ??= createPainter(photos)
    for (const art of grid.querySelectorAll<HTMLCanvasElement>('canvas.al-art')) {
      const item = shown.items.find((i) => i.key === art.dataset.key)
      if (item !== undefined) painter.paint(art, item.entry)
    }
    if (focusTab) tabs.querySelector<HTMLButtonElement>(`.al-tab[data-page="${shown.id}"]`)?.focus({ preventScroll: true })
  }

  tabs.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>('.al-tab')
    const id = ALBUM.find((s) => s.id === button?.dataset.page)?.id
    if (id === undefined || id === page) return
    page = id
    render(!touch())
  })
  // Arrow keys move between the tabs (right-to-left: the left arrow is the next page).
  tabs.addEventListener('keydown', (e) => {
    if (view === null || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    const i = view.pages.findIndex((p) => p.id === page)
    const step = e.key === 'ArrowLeft' ? 1 : -1
    page = view.pages[(i + step + view.pages.length) % view.pages.length].id
    e.preventDefault()
    render(true)
  })

  /** Where focus was when the layer opened, to give it back on close. */
  let returnFocus: HTMLElement | null = null

  return {
    el,
    show(next) {
      if (next === null) {
        if (el.hidden) return
        el.hidden = true
        view = null
        returnFocus?.focus({ preventScroll: true })
        returnFocus = null
        return
      }
      const opening = el.hidden
      if (opening) {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
        page = next.pages[0]?.id ?? ALBUM[0].id
      }
      view = next
      title.textContent = next.title
      total.textContent = countLine(next.seen, next.total)
      total.setAttribute('aria-label', plain(countLine(next.seen, next.total)))
      el.hidden = false
      render(false)
      // Keys only: a focus ring on a phone looks like a bug.
      if (opening && !touch()) tabs.querySelector<HTMLButtonElement>('.al-tab.selected')?.focus({ preventScroll: true })
    },
    isOpen: () => !el.hidden,
  }
}
