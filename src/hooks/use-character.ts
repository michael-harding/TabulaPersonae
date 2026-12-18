import { createEffect, createSignal, onCleanup } from "solid-js"
import { createStore, reconcile } from "solid-js/store"

import { useAuth } from "@/lib/auth-context"
import type { Character } from "@/lib/character-types"
import { notifyIfFailed } from "@/lib/save-feedback"
import { useStorageManager } from "@/lib/storage-manager"

/**
 * The user's character with the given id, as the character sheet and its settings page load and save it, and all
 * the user's characters for the sidebar menu. `redirect` is called to send someone neither signed in nor a guest
 * to sign in, and to the not-found page when there is no such character.
 */
export function useCharacter(id: () => string | undefined, redirect: (to: string) => void) {
  const { user, skipAuth, loading: authLoading } = useAuth()
  const storageManager = useStorageManager()
  const [store, setStore] = createStore<{ data: Character | null }>({ data: null })
  const [characters, setCharacters] = createSignal<Character[]>([])
  const [isLoading, setIsLoading] = createSignal(true)
  const [loadFailed, setLoadFailed] = createSignal(false)

  createEffect(() => {
    if (authLoading()) return
    if (!user() && !skipAuth()) {
      redirect("/auth")
      return
    }
    const current = id()
    const sm = storageManager()
    // A link in the sidebar, or the browser's Back, changes the id without remounting the page. A load still
    // running for the last id must then change nothing, or its character would be shown and saved under this URL
    let isCurrent = true
    onCleanup(() => { isCurrent = false })
    setIsLoading(true)
    setLoadFailed(false)
    sm.getCharacters()
      .then(async (allChars) => {
        if (!isCurrent) return
        setCharacters(allChars)
        const found = allChars.find((c) => c.id === current)
        if (found) {
          setStore("data", reconcile(found))
        } else {
          // Fallback for characters created offline and not yet in the query cache
          const single = await sm.getCharacter(current!)
          if (!isCurrent) return
          if (single) {
            setStore("data", reconcile(single))
          } else {
            redirect("/404")
          }
        }
      })
      .catch((error) => {
        console.error("Failed to load character:", error)
        if (isCurrent) setLoadFailed(true)
      })
      .finally(() => { if (isCurrent) setIsLoading(false) })
  })

  // Doesn't wait for the save before showing the change: offline, a signed-in user's write stays pending until
  // the server answers (see notifyIfFailed)
  const save = (next: Character) => {
    setStore("data", reconcile(next))
    notifyIfFailed(storageManager().saveCharacter(next), {
      title: "Character not saved",
      description: "Your latest change could not be saved. It may be lost if you reload or leave this page.",
    })
  }

  return {
    character: () => store.data,
    characters,
    /** True until sign-in has settled and the character has loaded. */
    isLoading: () => isLoading() || authLoading(),
    /** True once loading has finished without a character because it failed, rather than because there is none. */
    loadFailed,
    save,
  }
}
