import type { Character } from './character-types'
import { migrateCharacters } from './character-migrations'
import { DEFAULT_TAB_CONFIG, parseTabConfig, type UserTabConfig } from './tab-config-types'

// Everything the app keeps in localStorage is under this prefix, apart from `theme`.
const APP_KEY_PREFIX = 'dnd-'

// Settings of the device, not of whoever is signed in. Every other app key is removed on sign-out, so a key
// added later is cleared without being listed anywhere.
const DEVICE_KEYS = new Set(['dnd-terms-accepted'])

// Only this module may read or write the key
const LOCAL_CHARACTERS_KEY = 'dnd-characters'

// After signing in it stays here only until the account has received it (see tab-config-context.tsx)
export const LOCAL_TAB_CONFIG_KEY = 'dnd-tab-config'

/** Null when none is stored. One that can't be read is the default. */
export function readLocalTabConfig(): UserTabConfig | null {
  const stored = localStorage.getItem(LOCAL_TAB_CONFIG_KEY)
  if (!stored) return null
  try {
    return parseTabConfig(JSON.parse(stored)) ?? DEFAULT_TAB_CONFIG
  } catch {
    return DEFAULT_TAB_CONFIG
  }
}

/**
 * Synchronous on purpose: callers that read, change and write the list without awaiting in between cannot be
 * interleaved.
 */
export function readLocalCharacters(): Character[] {
  const stored = localStorage.getItem(LOCAL_CHARACTERS_KEY)
  if (!stored) return []
  try {
    return migrateCharacters(JSON.parse(stored))
  } catch (error) {
    console.error('Failed to read characters stored on this device:', error)
    return []
  }
}

/** Throws if the browser refuses the write. */
export function writeLocalCharacters(characters: Character[]): void {
  localStorage.setItem(LOCAL_CHARACTERS_KEY, JSON.stringify(characters))
}

/**
 * Reads the list afresh, and writes nothing when none of the ids is stored, so that it cannot put back
 * characters removed in the meantime (see clearLocalUserData).
 */
export function removeLocalCharacters(ids: string[]): void {
  const characters = readLocalCharacters()
  const remaining = characters.filter((character) => !ids.includes(character.id))
  if (remaining.length < characters.length) writeLocalCharacters(remaining)
}

export function clearLocalUserData(): void {
  // Collected first: removing an item shifts the indexes of those after it.
  const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
  for (const key of keys) {
    // null: `localStorage.key()` returns null for an index past the end
    if (key != null && key.startsWith(APP_KEY_PREFIX) && !DEVICE_KEYS.has(key)) {
      localStorage.removeItem(key)
    }
  }
}

/** This data exists nowhere else. */
export function hasLocalDataAwaitingUpload(): boolean {
  return readLocalCharacters().length > 0 || localStorage.getItem(LOCAL_TAB_CONFIG_KEY) != null
}
