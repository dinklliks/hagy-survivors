import { describe, expect, it } from 'vitest'
import manifestText from '../public/manifest.webmanifest?raw'
import { GENERIC_SOUNDS, genericUrl, voiceUrl } from '../src/audio.ts'
import { CONTENT } from '../src/content.ts'
import {
  APP_PAGE,
  CACHE_PREFIX,
  WORKER_FILE,
  cacheName,
  isPrecached,
  precacheList,
  staleCaches,
} from '../src/pwa/precache.ts'
import { registerWorker, scopeOf, workerUrl, type WorkerContainer } from '../src/pwa/register.ts'

// Every file in public/ (copied to dist/ as is), as dist paths. Lazy glob: only the names are read.
const PUBLIC_FILES = Object.keys(import.meta.glob('../public/**/*')).map((path) => path.slice('../public/'.length))

/** What a build writes, roughly: the page, hashed code and styles, the worker, and public/. */
const BUILD_FILES = [
  'index.html',
  'assets/index-BqWhx50J.js',
  'assets/index-C5NEA8o5.css',
  'sw.js',
  ...PUBLIC_FILES,
]

describe('precacheList', () => {
  it('keeps the page, code, styles, manifest, icons, faces, voices and sounds', () => {
    const list = precacheList([
      'index.html',
      'assets/index-abc.js',
      'assets/index-abc.css',
      'manifest.webmanifest',
      'icons/icon-192.png',
      'img/hagy.jpg',
      'sounds/generic/hit.wav',
      'sounds/voices/hagy-dani.m4a',
    ])
    expect(list).toEqual([
      'assets/index-abc.css',
      'assets/index-abc.js',
      'icons/icon-192.png',
      'img/hagy.jpg',
      'index.html',
      'manifest.webmanifest',
      'sounds/generic/hit.wav',
      'sounds/voices/hagy-dani.m4a',
    ])
  })

  it('leaves out the worker, source maps, notes, CNAME and dotfiles', () => {
    expect(
      precacheList([
        WORKER_FILE,
        'assets/index-abc.js.map',
        'README.md',
        'sounds/generic/README',
        'sounds/LICENSE.txt',
        'CNAME',
        '.DS_Store',
        'img/.DS_Store',
        '.well-known/thing.json',
        'index.html',
      ]),
    ).toEqual(['index.html'])
    for (const file of [WORKER_FILE, 'a/readme.txt', 'Readme.MD', 'x.map']) expect(isPrecached(file)).toBe(false)
  })

  it('cleans the paths, drops repeats and sorts, so a build always gives the same list', () => {
    const files = ['./index.html', '/assets/a.js', 'assets\\b.css', 'index.html', 'assets/a.js']
    expect(precacheList(files)).toEqual(['assets/a.js', 'assets/b.css', 'index.html'])
    expect(precacheList([...files].reverse())).toEqual(precacheList(files))
    expect(precacheList([])).toEqual([])
  })

  it('keeps paths relative, so the list is the same under any BASE_PATH', () => {
    for (const file of precacheList(BUILD_FILES)) {
      expect(file.startsWith('/')).toBe(false)
      expect(file.startsWith('.')).toBe(false)
    }
  })

  it('holds the game page, the worker excluded', () => {
    const list = precacheList(BUILD_FILES)
    expect(list).toContain(APP_PAGE)
    expect(list).not.toContain(WORKER_FILE)
    expect(list).toContain('assets/index-BqWhx50J.js')
  })

  it('holds every file the game loads from public/: sounds, faces, voices, manifest and icons', () => {
    const list = precacheList(BUILD_FILES)
    const loaded = [
      ...GENERIC_SOUNDS.map((name) => genericUrl(name, '/').slice(1)),
      ...Object.values(CONTENT.voices).map((file) => voiceUrl(file!, '/').slice(1)),
      ...[CONTENT.hagyPhoto, ...CONTENT.bosses.map((boss) => boss.photo)].filter((p): p is string => p !== null),
      'manifest.webmanifest',
      ...JSON.parse(manifestText).icons.map((icon: { src: string }) => icon.src),
      'icons/apple-touch-icon.png',
    ]
    expect(loaded).toContain('img/hagy.jpg')
    expect(loaded).toContain('sounds/generic/chest.wav')
    for (const file of loaded) {
      expect(PUBLIC_FILES).toContain(file)
      expect(list).toContain(file)
    }
  })
})

describe('caches', () => {
  it('names the build cache survivors-<build hash>', () => {
    expect(cacheName('7d6539dee00c')).toBe('survivors-7d6539dee00c')
    expect(cacheName('x').startsWith(CACHE_PREFIX)).toBe(true)
  })

  it('deletes only older survivors- caches on activation', () => {
    const current = cacheName('new')
    const keys = [
      'survivors-old1',
      current,
      'survivors-old2',
      'chase-abc', // another game on the same origin
      'workbox-precache-v2',
      'my-survivors-x', // the prefix must start the name
      'survivors', // no hash: not ours
    ]
    expect(staleCaches(keys, current)).toEqual(['survivors-old1', 'survivors-old2'])
  })

  it('deletes nothing when this build is the only one', () => {
    expect(staleCaches([cacheName('a'), 'chase-abc'], cacheName('a'))).toEqual([])
    expect(staleCaches([], cacheName('a'))).toEqual([])
  })
})

describe('registerWorker', () => {
  const fakeContainer = (fail = false) => {
    const calls: [string, { scope: string }][] = []
    const container: WorkerContainer = {
      register: (url, options) => {
        calls.push([url, options])
        return fail ? Promise.reject(new Error('blocked')) : Promise.resolve('registration')
      },
    }
    return { container, calls }
  }

  it('registers sw.js at the base path with the base path as scope', async () => {
    const { container, calls } = fakeContainer()
    expect(await registerWorker(container, '/hagy-survivors/')).toBe('registration')
    expect(calls).toEqual([['/hagy-survivors/sw.js', { scope: '/hagy-survivors/' }]])
  })

  it('works at the domain root and with a base missing its slash', () => {
    expect(workerUrl('/')).toBe('/sw.js')
    expect(scopeOf('/')).toBe('/')
    expect(workerUrl('/hagy-survivors')).toBe('/hagy-survivors/sw.js')
    expect(scopeOf('/hagy-survivors')).toBe('/hagy-survivors/')
  })

  it('points at the file the build writes', () => {
    expect(workerUrl('/x/')).toBe(`/x/${WORKER_FILE}`)
  })

  it('does nothing without a container and never throws', async () => {
    expect(await registerWorker(undefined, '/')).toBeNull()
    const { container, calls } = fakeContainer(true)
    expect(await registerWorker(container, '/')).toBeNull()
    expect(calls).toHaveLength(1)
  })
})
