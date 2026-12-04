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
  // under the new key
  createEffect(on(get, (value) => {
    localStorage.setItem(untrack(key), JSON.stringify([...value]))
  }))

  return signal
}
