// What kind of device the page runs on. Pure given its `matchMedia`, so tests pass a fake.
// Used by the rotate screen (touch devices only), the screens' key hints and sharing (share.ts).

/** `matchMedia`'s shape, so tests can pass a fake. */
export type MediaQuery = (query: string) => { matches: boolean }

/**
 * A phone or tablet, as opposed to a mouse or trackpad: anything whose main pointer isn't a fine
 * one that can hover. No `matchMedia` (plain Node) counts as a laptop.
 */
export function isTouchDevice(
  media: MediaQuery | undefined = typeof matchMedia === 'function' ? (query) => matchMedia(query) : undefined,
): boolean {
  return media !== undefined && !media('(hover: hover) and (pointer: fine)').matches
}
