import { describe, expect, it } from 'vitest'
import manifestText from '../public/manifest.webmanifest?raw'
import indexHtml from '../index.html?raw'
import icon192 from '../public/icons/icon-192.png?inline'
import icon512 from '../public/icons/icon-512.png?inline'
import maskable512 from '../public/icons/maskable-512.png?inline'
import appleIcon from '../public/icons/apple-touch-icon.png?inline'

const manifest = JSON.parse(manifestText)

/** Width and height from a PNG data URL's IHDR chunk. */
function pngSize(dataUrl: string): [number, number] {
  const bytes = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const u32 = (at: number) =>
    ((bytes.charCodeAt(at) << 24) | (bytes.charCodeAt(at + 1) << 16) | (bytes.charCodeAt(at + 2) << 8) | bytes.charCodeAt(at + 3)) >>> 0
  expect(bytes.slice(1, 4)).toBe('PNG')
  return [u32(16), u32(20)]
}

describe('manifest', () => {
  it('is a portrait standalone app', () => {
    expect(manifest.display).toBe('standalone')
    expect(manifest.orientation).toBe('portrait')
    expect(manifest.lang).toBe('he')
    expect(manifest.dir).toBe('rtl')
  })

  it('takes start_url and scope from the base path: relative to where the manifest is served', () => {
    // public/ is copied unchanged, so "./" (read against <base>manifest.webmanifest) is the base
    // path under any BASE_PATH, the preview's /hagy-survivors/ or the domain's /.
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
    expect(manifest.id).toBe('./')
    for (const icon of manifest.icons) expect(icon.src.startsWith('/')).toBe(false)
  })

  it('lists icons whose files have the stated sizes, a maskable one among them', () => {
    const files: Record<string, string> = {
      'icons/icon-192.png': icon192,
      'icons/icon-512.png': icon512,
      'icons/maskable-512.png': maskable512,
    }
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual(Object.keys(files))
    for (const icon of manifest.icons) {
      const [w, h] = pngSize(files[icon.src])
      expect(icon.sizes).toBe(`${w}x${h}`)
    }
    expect(manifest.icons.filter((icon: { purpose: string }) => icon.purpose === 'maskable')).toHaveLength(1)
  })

  it('is linked from index.html with the apple-touch-icon and the same theme colour', () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
    expect(indexHtml).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />')
    expect(indexHtml).toContain(`<meta name="theme-color" content="${manifest.theme_color}" />`)
    expect(pngSize(appleIcon)).toEqual([180, 180])
  })
})
