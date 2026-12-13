// Builds the app icons in public/icons/. Not part of the app or the build; run by hand when the
// icons need remaking:
//
//   node scripts/make-icons.mjs
//
// The picture is a yellow card lying on the street, in the game's own colours (the asphalt, the
// dashed line, the pavement and the red-and-white kerb of src/render/floor.ts, the card yellow of
// src/style.css). Drawn from shapes with a fixed fleck pattern, so each run writes the same files
// and there are no third-party rights. To use a hand-made icon instead, replace the PNGs (same
// names and sizes) and don't run this again.
//
// Output (every icon opaque, full-bleed, 8-bit RGB PNG through Node's zlib):
//   icon-192.png, icon-512.png    the manifest's "any" icons
//   maskable-512.png              the manifest's "maskable" icon: a smaller card, so it stays inside
//                                 the centre circle (40% of the size) that every mask keeps
//   apple-touch-icon.png          180 x 180, for the iPhone home screen (index.html)

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')

// ---------- PNG output ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** `rgb` holds size * size * 3 bytes, row by row. */
function writePng(name, size, rgb) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // colour type: RGB
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0 // filter: none
    rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3)
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, name), png)
  console.log(`${name}: ${size} x ${size}, ${png.length} bytes`)
}

// ---------- colours (from src/render/floor.ts and src/style.css) ----------

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

const ASPHALT = hex('#3d3e46')
const ASPHALT_FLECKS = ['#34353c', '#474851', '#4e4f58'].map(hex)
const LINE = hex('#d8d5cb')
const PAVEMENT_FILL = hex('#8f897e')
const PAVEMENT_JOINT = hex('#7b766c')
const KERB_RED = hex('#a8423d')
const KERB_WHITE = hex('#cfcac0')
const CARD_LIGHT = hex('#ffe066')
const CARD = hex('#ffd23f')
const CARD_DEEP = hex('#c99a12')

const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t)

// ---------- the picture (coordinates 0..1, y down) ----------

/** A fixed hash of a grid cell, 0..1, for the asphalt flecks. */
function cellHash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const KERB_AT = 0.16 // pavement width on each side
const KERB_W = 0.035
const KERB_STRIPE = 0.1 // length of one red or white kerb stone
const DASH_EVERY = 0.25
const DASH_ON = 0.14
const LINE_W = 0.024

function street(x, y) {
  const fromSide = Math.min(x, 1 - x)
  if (fromSide < KERB_AT) {
    // pavement slabs, 0.08 square, every other row shifted half a slab
    const row = Math.floor(y / 0.08)
    const sx = (x + (row % 2) * 0.04) / 0.08
    const sy = y / 0.08
    const joint = sx - Math.floor(sx) < 0.08 || sy - Math.floor(sy) < 0.08
    return joint ? PAVEMENT_JOINT : PAVEMENT_FILL
  }
  if (fromSide < KERB_AT + KERB_W) return Math.floor(y / KERB_STRIPE) % 2 === 0 ? KERB_RED : KERB_WHITE
  if (Math.abs(x - 0.5) < LINE_W / 2 && ((y + 0.04) % DASH_EVERY) < DASH_ON) return LINE
  const h = cellHash(Math.floor(x * 90), Math.floor(y * 90))
  return h < 0.18 ? ASPHALT_FLECKS[Math.floor(h * 1000) % 3] : ASPHALT
}

/** Signed distance to a rounded rectangle centred on the origin (half sizes hw, hh, corner r). */
function roundedRect(px, py, hw, hh, r) {
  const qx = Math.abs(px) - (hw - r)
  const qy = Math.abs(py) - (hh - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  return outside + Math.min(Math.max(qx, qy), 0) - r
}

const TILT = (-14 * Math.PI) / 180
const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)

/** The colour at (x, y) for a card `cardH` tall (2:3, like a referee's card). */
function picture(x, y, cardH) {
  const hh = cardH / 2
  const hw = (cardH * 2) / 3 / 2
  const r = cardH * 0.07
  const toCard = (px, py) => {
    const dx = px - 0.5
    const dy = py - 0.5
    return [dx * COS + dy * SIN, -dx * SIN + dy * COS]
  }

  const [cx, cy] = toCard(x, y)
  const d = roundedRect(cx, cy, hw, hh, r)
  if (d <= 0) {
    const edge = cardH * 0.035
    if (d > -edge) return CARD_DEEP
    // light from the top corner, and a faint gloss band across it
    const t = Math.min(1, Math.max(0, (cy / hh + 1) / 2))
    const base = mix(CARD_LIGHT, CARD, t)
    const band = cx * 0.6 + cy
    return band > -hh * 0.55 && band < -hh * 0.35 ? mix(base, [255, 255, 255], 0.28) : base
  }

  // the card's soft shadow on the street, cast down and to the side
  const ground = street(x, y)
  const [sx, sy] = toCard(x - cardH * 0.035, y - cardH * 0.05)
  const sd = roundedRect(sx, sy, hw, hh, r)
  const blur = cardH * 0.06
  const shade = sd <= 0 ? 0.55 : Math.max(0, 1 - sd / blur) * 0.55
  return mix(ground, [0, 0, 0], shade)
}

/** Renders at `size` px with 4 x 4 samples per pixel. */
function render(size, cardH) {
  const N = 4
  const rgb = Buffer.alloc(size * size * 3)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const c = picture((px + (i + 0.5) / N) / size, (py + (j + 0.5) / N) / size, cardH)
          r += c[0]
          g += c[1]
          b += c[2]
        }
      }
      const o = (py * size + px) * 3
      rgb[o] = Math.round(r / (N * N))
      rgb[o + 1] = Math.round(g / (N * N))
      rgb[o + 2] = Math.round(b / (N * N))
    }
  }
  return rgb
}

// Card heights: as big as reads well for "any"; for maskable, small enough that the card's
// corners stay inside the 0.4 safe circle (half diagonal of a 2:3 card of height h is 0.6 h).
const CARD_ANY = 0.66
const CARD_MASKABLE = 0.6

for (const [name, size, cardH] of [
  ['icon-192.png', 192, CARD_ANY],
  ['icon-512.png', 512, CARD_ANY],
  ['maskable-512.png', 512, CARD_MASKABLE],
  ['apple-touch-icon.png', 180, CARD_ANY],
]) {
  writePng(name, size, render(size, cardH))
}
