// The save code: the whole save as one short line of text to paste into WhatsApp and back, for a
// new phone, cleared storage, or moving from the preview address to the final one (each keeps its
// own progress). Form: `HSV<version>.<payload>.<check>`, where `HSV` marks this game, the version
// is the save version the payload is shaped for, the payload is the save's JSON in base64url with
// its empty fields left out (the load fills them back in), and the check is a checksum over all
// that, so a code cut short or mistyped is caught. The prefix and the checksum's form must never
// change: an older game reads them to tell "broken or not ours" from "update the game first".
//
// Restoring changes nothing unless the code is whole, ours and not from a newer game, and the save
// could be written. Editing a code by hand is accepted (a friend group); the checksum is only
// against accidents. Pure apart from `restoreSave`, which writes through `KeyValueStorage`.

import { MIGRATIONS, SAVE_VERSION, readSave, writeSave, type Migration, type Save } from './save.ts'
import type { KeyValueStorage } from '../storage.ts'

/** Marks a code as this game's. */
export const CODE_PREFIX = 'HSV'
/** Digits in the checksum (base 36). */
const CHECK_LENGTH = 6
const CHECK_MOD = 36 ** CHECK_LENGTH

/** Why a code can't be restored: `broken` (cut, mistyped, or not this game's) or `newer` (update first). */
export type CodeRefusal = 'broken' | 'newer'

export type DecodedCode = { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly reason: CodeRefusal }

export type RestoreResult =
  | { readonly ok: true; readonly save: Save }
  /** `unsaved`: the code was fine but storage refused it (none, full, or a newer game's save in place). */
  | { readonly ok: false; readonly reason: CodeRefusal | 'unsaved' }

/** FNV-1a over the text's UTF-16 units, as `CHECK_LENGTH` base-36 digits. */
export function checksum(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return ((hash >>> 0) % CHECK_MOD).toString(36).padStart(CHECK_LENGTH, '0')
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `value` without its empty entries (0, '', false, null, [], {}), nested objects too; `undefined` if nothing is left. */
function compact(value: unknown): unknown {
  if (value === 0 || value === '' || value === false || value === null) return undefined
  if (Array.isArray(value)) return value.length === 0 ? undefined : value
  if (!isObject(value)) return value
  const kept = Object.entries(value)
    .map(([key, item]) => [key, compact(item)] as const)
    .filter((entry) => entry[1] !== undefined)
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

function toBase64Url(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Throws on text that isn't base64url of UTF-8. */
function fromBase64Url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
}

/** The code for `save`, shaped for `version` (this game's save version). */
export function encodeSave(save: Save, version: number = SAVE_VERSION): string {
  const { version: _version, ...fields } = save
  const head = `${CODE_PREFIX}${version}.${toBase64Url(JSON.stringify(compact(fields) ?? {}))}`
  return `${head}.${checksum(head)}`
}

const CODE_FORM = new RegExp(`^${CODE_PREFIX}([1-9][0-9]{0,5})\\.([A-Za-z0-9_-]+)\\.([0-9a-z]{${CHECK_LENGTH}})$`)

/**
 * The save in `code`, moved forward through `migrations`. Spaces and line breaks anywhere are
 * ignored (a chat app may wrap a long line). Never throws.
 */
export function decodeSave(code: string, migrations: readonly Migration[] = MIGRATIONS): DecodedCode {
  const match = CODE_FORM.exec(code.replace(/\s+/g, ''))
  if (match === null) return { ok: false, reason: 'broken' }
  const [, versionText, payload, check] = match
  if (checksum(`${CODE_PREFIX}${versionText}.${payload}`) !== check) return { ok: false, reason: 'broken' }
  const version = Number(versionText)
  if (version > migrations.length + 1) return { ok: false, reason: 'newer' }
  let fields: unknown
  try {
    fields = JSON.parse(fromBase64Url(payload)) as unknown
  } catch {
    return { ok: false, reason: 'broken' }
  }
  if (!isObject(fields)) return { ok: false, reason: 'broken' }
  return { ok: true, save: readSave({ ...fields, version }, migrations) }
}

/** Replaces the stored save with the one in `code`; on any refusal nothing is written. */
export function restoreSave(
  storage: KeyValueStorage | undefined,
  code: string,
  migrations: readonly Migration[] = MIGRATIONS,
): RestoreResult {
  const decoded = decodeSave(code, migrations)
  if (!decoded.ok) return decoded
  if (!writeSave(storage, decoded.save)) return { ok: false, reason: 'unsaved' }
  return decoded
}
