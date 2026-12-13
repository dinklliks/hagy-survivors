import { describe, expect, it } from 'vitest'
import { INSTALL_AFTER_RUNS } from '../src/game/tuning.ts'
import { SAVE_PREFIX } from '../src/progress/save.ts'
import type { KeyValueStorage } from '../src/storage.ts'
import {
  INSTALL_KEY,
  installChipView,
  installOffer,
  isIos,
  isStandalone,
  promptInstall,
  readAnswered,
  writeAnswered,
  type InstallPromptEvent,
  type InstallState,
} from '../src/ui/install.ts'

/** A browser that can install, two runs in: the chip's earliest moment. */
const READY: InstallState = { runs: 2, standalone: false, ios: false, canPrompt: true, answered: false }

function fakeStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const THROWING: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('full')
  },
  removeItem: () => {
    throw new Error('blocked')
  },
}

describe('installOffer (when to prompt)', () => {
  it('waits for the second finished run', () => {
    expect(INSTALL_AFTER_RUNS).toBe(2)
    expect(installOffer({ ...READY, runs: 0 })).toBeNull()
    expect(installOffer({ ...READY, runs: 1 })).toBeNull()
    expect(installOffer({ ...READY, runs: 2 })).toBe('prompt')
    expect(installOffer({ ...READY, runs: 40 })).toBe('prompt')
  })

  it("uses the browser's dialog where there is one, else the iPhone steps, else nothing", () => {
    expect(installOffer({ ...READY, canPrompt: true, ios: false })).toBe('prompt')
    expect(installOffer({ ...READY, canPrompt: false, ios: true })).toBe('ios')
    expect(installOffer({ ...READY, canPrompt: false, ios: false })).toBeNull()
  })

  it('never comes back once answered on this device', () => {
    expect(installOffer({ ...READY, answered: true })).toBeNull()
    expect(installOffer({ ...READY, answered: true, canPrompt: false, ios: true })).toBeNull()
  })

  it('offers restore in the installed app until a run has finished there, and never an install', () => {
    const app: InstallState = { ...READY, standalone: true, runs: 0 }
    expect(installOffer(app)).toBe('restore')
    expect(installOffer({ ...app, ios: true, canPrompt: false })).toBe('restore')
    expect(installOffer({ ...app, answered: true })).toBe('restore')
    expect(installOffer({ ...app, runs: 1 })).toBeNull()
    expect(installOffer({ ...app, runs: 5 })).toBeNull()
  })

  it('takes the run count to wait for', () => {
    expect(installOffer({ ...READY, runs: 2 }, 3)).toBeNull()
    expect(installOffer({ ...READY, runs: 3 }, 3)).toBe('prompt')
  })
})

describe('isStandalone', () => {
  const media = (standalone: boolean) => (query: string) => ({ matches: standalone && query === '(display-mode: standalone)' })
  const browser = { userAgent: 'x' }

  it("reads the manifest's display mode", () => {
    expect(isStandalone(media(true), browser)).toBe(true)
    expect(isStandalone(media(false), browser)).toBe(false)
  })

  it("reads iOS Safari's own flag", () => {
    expect(isStandalone(media(false), { userAgent: 'x', standalone: true })).toBe(true)
    expect(isStandalone(media(false), { userAgent: 'x', standalone: false })).toBe(false)
  })

  it('plain Node is a browser tab', () => {
    expect(isStandalone(undefined, undefined)).toBe(false)
  })
})

describe('isIos', () => {
  it('knows an iPhone, an iPod and an iPad, also when the iPad asks for the desktop site', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1' })).toBe(true)
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)' })).toBe(true)
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)' })).toBe(true)
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 5 })).toBe(true)
  })

  it('a Mac, an Android phone and plain Node are not', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 0 })).toBe(false)
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' })).toBe(false)
    expect(isIos({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36', maxTouchPoints: 5 })).toBe(false)
    expect(isIos(undefined)).toBe(false)
  })
})

describe('the answer kept on this device', () => {
  it("is a survivors: key of its own, apart from the save", () => {
    expect(INSTALL_KEY.startsWith(SAVE_PREFIX)).toBe(true)
    expect(INSTALL_KEY).not.toBe(`${SAVE_PREFIX}v1`)
  })

  it('reads no until written', () => {
    const storage = fakeStorage()
    expect(readAnswered(storage)).toBe(false)
    writeAnswered(storage)
    expect(readAnswered(storage)).toBe(true)
    expect([...storage.data.keys()]).toEqual([INSTALL_KEY])
  })

  it('missing or throwing storage reads no and never throws', () => {
    expect(readAnswered(undefined)).toBe(false)
    expect(readAnswered(THROWING)).toBe(false)
    expect(() => writeAnswered(undefined)).not.toThrow()
    expect(() => writeAnswered(THROWING)).not.toThrow()
  })
})

describe('promptInstall', () => {
  const event = (outcome: 'accepted' | 'dismissed', refuse = false): InstallPromptEvent & { prompted: number } => {
    const e = {
      prompted: 0,
      prompt: async () => {
        e.prompted++
        if (refuse) throw new Error('already shown')
      },
      userChoice: Promise.resolve({ outcome }),
    }
    return e
  }

  it("shows the browser's dialog and says how it was answered", async () => {
    const yes = event('accepted')
    expect(await promptInstall(yes)).toBe('accepted')
    expect(yes.prompted).toBe(1)
    expect(await promptInstall(event('dismissed'))).toBe('dismissed')
  })

  it('a dialog the browser refuses to show is unavailable, not an error', async () => {
    expect(await promptInstall(event('accepted', true))).toBe('unavailable')
  })
})

describe('installChipView', () => {
  it('"התקנה" for both ways to install, "שחזור" in the installed app', () => {
    expect(installChipView('prompt').label).toBe('התקנה')
    expect(installChipView('ios')).toEqual(installChipView('prompt'))
    expect(installChipView('restore').label).toBe('שחזור')
    expect(installChipView('restore').aria).toContain('קוד שמירה')
  })
})
