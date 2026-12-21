import { createSignal, createEffect, on, untrack } from 'solid-js'
import type { Signal } from 'solid-js'

// `key` is an accessor because the sheet swaps characters in place, and the set must then be reloaded from
// the new character's key
export function createPersistedSetSignal<T extends string | number>(
  key: () => string,
  defaultValue: T[]
): Signal<Set<T>> {
  const read = (k: string) => {
    const stored = localStorage.getItem(k)
    return new Set<T>(stored ? (JSON.parse(stored) as T[]) : defaultValue)
  }

  const signal = createSignal<Set<T>>(read(untrack(key)))
  const [get, set] = signal

  createEffect(on(key, (k) => { set(read(k)) }, { defer: true }))

  // Must not track the key: this could then run before the reload above, and store the previous key's set
  // under the new key. Deferred so that mounting writes nothing: signing out clears the device's data and a
  // module mounted again before the page reloads would otherwise put its keys back.
  createEffect(on(get, (value) => {
    localStorage.setItem(untrack(key), JSON.stringify([...value]))
  }, { defer: true }))

  return signal
}
