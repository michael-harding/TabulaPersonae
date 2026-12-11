import { createSignal, createEffect, onCleanup } from "solid-js"
import { useNavigate } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"

import { useTabConfig } from "@/lib/tab-config-context"
import { useAuth } from "@/lib/auth-context"
import { useStorageManager } from "@/lib/storage-manager"
import type { Character } from "@/lib/character-types"
import { MODULE_REGISTRY, ALL_MODULE_IDS } from "@/lib/module-registry"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"
import { TabLayoutEditor } from "@/components/tab-layout-editor"

const CHARACTER_MODULES = ALL_MODULE_IDS.map((id) => ({ id, label: MODULE_REGISTRY[id].label }))

export default function TabSettings() {
  const navigate = useNavigate()
  const { tabConfig, saveTabConfig } = useTabConfig()
  const storageManager = useStorageManager()
  const { user, skipAuth, loading: authLoading } = useAuth()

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
    <div data-sem="tab-settings-route">
      <SidebarMenu characters={characters()} class={MENU_BUTTON_FLOATING} />

      {/* Below md the column reaches the left edge, where the floating menu button would cover the Back
          button */}
      <div class="max-w-2xl mx-auto px-4 pt-16 pb-8 md:pt-8 space-y-6">
        <div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            class="-mx-2 -my-3 flex min-h-11 items-center gap-1 px-2 text-sm text-primary hover:underline"
            data-test="back-button"
          >
            <ChevronLeft class="h-4 w-4" aria-hidden="true" />
            Back
          </button>
        </div>

        <div>
          <h1 class="text-2xl font-bold">Tab Settings</h1>
          <p class="text-sm text-muted-foreground mt-1">
            Configure the tabs on your character sheet. Reorder tabs, or modules within a tab, by dragging their handle or choosing a move from its menu.
          </p>
        </div>

        <TabLayoutEditor
          tabs={tabConfig().tabs}
          modules={CHARACTER_MODULES}
          onSave={(tabs) => saveTabConfig({ tabs })}
        />
      </div>
    </div>
  )
}
