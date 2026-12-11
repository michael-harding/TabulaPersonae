import { createEffect, createSignal, onCleanup } from "solid-js"

import { useAuth } from "@/lib/auth-context"
import type { Character } from "@/lib/character-types"
import { useStorageManager } from "@/lib/storage-manager"

/** The signed-in user's characters, the most recently saved first. Empty while signed out. */
export function useMyCharacters() {
  const { user, loading } = useAuth()
  const storageManager = useStorageManager()
  const [characters, setCharacters] = createSignal<Character[]>([])
  createEffect(() => {
    if (loading() || user() == null) return
    // A load the sign-in state has since replaced must not overwrite the one that replaced it
    let current = true
    onCleanup(() => { current = false })
    storageManager().getCharacters()
      .then((chars) => { if (current) setCharacters(chars) })
      .catch((err) => console.error("Failed to load characters:", err))
  })
  return characters
}
