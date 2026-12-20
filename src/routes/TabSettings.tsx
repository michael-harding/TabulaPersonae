import { createSignal, createEffect, onCleanup, Show } from "solid-js"
import { useNavigate } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { useAuth } from "@/lib/auth-context"
import { useTabConfig } from "@/lib/tab-config-context"
import { useStorageManager } from "@/lib/storage-manager"
import type { Character } from "@/lib/character-types"
import { TEXT_LINK } from "@/lib/utils"
import CharacterTabsSection from "@/components/character-tabs-section"
import { LoadingScreen } from "@/components/loading-screen"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"

export default function TabSettings() {
  const navigate = useNavigate()
  const storageManager = useStorageManager()
  const { user, skipAuth, loading: authLoading } = useAuth()
  const { tabConfigLoaded } = useTabConfig()
  useDocumentTitle(() => "Tab Settings")

  // Loaded only once sign-in has settled: before that the storage is the device's, not the account's
  const [characters, setCharacters] = createSignal<Character[]>([])
  createEffect(() => {
    if (authLoading()) return
    if (!user() && !skipAuth()) {
      navigate("/auth")
      return
    }
    // A load the sign-in state has since replaced must not overwrite the one that replaced it
    let current = true
    onCleanup(() => { current = false })
    storageManager().getCharacters()
      .then((chars) => { if (current) setCharacters(chars) })
      .catch((err) => console.error("Failed to load characters:", err))
  })

  return (
    <Show
      when={!authLoading() && tabConfigLoaded()}
      fallback={<LoadingScreen data-sem="tab-settings-route" message="Loading your tabs..." />}
    >
      <div data-sem="tab-settings-route" class="px-1">
        <SidebarMenu characters={characters()} class={MENU_BUTTON_FLOATING} />

        {/* Below md the column reaches the left edge, where the floating menu button would cover the Back
            button */}
        <div class="max-w-4xl mx-auto pt-16 pb-8 md:pt-8 space-y-6">
          <div class="px-3 md:px-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              class={`-mx-2 -my-3 flex min-h-11 items-center gap-1 px-2 text-sm ${TEXT_LINK}`}
              data-test="back-button"
            >
              <ChevronLeft class="h-4 w-4" aria-hidden="true" />
              Back
            </button>
          </div>

          <h1 class="px-3 text-2xl font-bold md:px-0">Tab Settings</h1>

          <CharacterTabsSection />
        </div>
      </div>
    </Show>
  )
}
