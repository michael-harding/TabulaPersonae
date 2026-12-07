import { createSignal, createEffect, onCleanup, Show, For } from "solid-js"
import { useParams, useSearchParams, A } from "@solidjs/router"
import Scroll from "lucide-solid/icons/scroll"
import Lock from "lucide-solid/icons/lock"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { type Character } from "@/lib/character-types"
import { getPublicCharacterFromFirebase } from "@/network/firebase-storage"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { DEFAULT_TAB_CONFIG } from "@/lib/tab-config-types"
import { MODULE_REGISTRY, PUBLIC_SAFE_MODULE_IDS } from "@/lib/module-registry"
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Chip } from "@/components/ui/chip"
import { CharacterPortrait } from "@/components/character-portrait"
import { StatsBar } from "@/components/stats-bar"

const PUBLIC_TAB_CONFIG = {
  tabs: DEFAULT_TAB_CONFIG.tabs
    .map((tab) => ({
      ...tab,
      modules: tab.modules.filter((m) => PUBLIC_SAFE_MODULE_IDS.has(m)),
    }))
    .filter((tab) => tab.modules.length > 0),
}

export default function PublicCharacterSheet() {
  const params = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const validTabIds = PUBLIC_TAB_CONFIG.tabs.map((t) => t.id)
  const tabParam = Array.isArray(searchParams.tab) ? searchParams.tab[0] : searchParams.tab
  const initialTab =
    (tabParam && validTabIds.includes(tabParam) ? tabParam : null) ??
    PUBLIC_TAB_CONFIG.tabs[0]?.id ??
    ""
  const [character, setCharacter] = createSignal<Character | null>(null)
  const [isLoading, setIsLoading] = createSignal(true)
  const [activeTab, setActiveTab] = createSignal(initialTab)

  useSheetColor(() => character()?.sheetColor)
  useSheetBackground(() => character()?.sheetBackground)
  useDocumentTitle(() => character()?.name)

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId }, { replace: true })
  }

  createEffect(() => {
    const id = params.id
    if (!id) { setIsLoading(false); return }
    setIsLoading(true)
    let cancelled = false
    onCleanup(() => { cancelled = true })
    getPublicCharacterFromFirebase(id)
      .then((char) => {
        if (!cancelled) setCharacter(char)
      })
      .finally(() => { if (!cancelled) setIsLoading(false) })
  })

  return (
    <Show
      when={!isLoading()}
      fallback={
        <div data-sem="public-character-sheet-route" class="flex flex-1 items-center justify-center bg-background">
          <div class="text-center">
            <Scroll class="h-12 w-12 mx-auto mb-4 text-primary animate-pulse" aria-hidden="true" />
            <p class="text-muted-foreground">Loading character...</p>
          </div>
        </div>
      }
    >
      <Show
        when={character()}
        fallback={
          <div data-sem="public-character-sheet-route" class="flex flex-1 items-center justify-center bg-background">
            <div class="text-center space-y-2">
              <Scroll class="h-12 w-12 mx-auto text-muted-foreground" aria-hidden="true" />
              <h1 class="text-lg font-semibold">Character not found or not shared publicly.</h1>
              <A href="/" class="text-sm text-primary underline underline-offset-2" data-test="go-to-app-link">Go to TabulaPersonae</A>
            </div>
          </div>
        }
      >
        {(getChar) => (
          <ReadOnlyProvider value={() => true}>
            <div data-sem="public-character-sheet-route" class="bg-background">
              <StatsBar character={getChar()} />

              <header class="border-b bg-card">
                <div class="max-w-7xl mx-auto px-4 py-4">
                  <div class="flex flex-wrap items-center justify-between gap-x-4">
                    <div class="flex items-center gap-4">
                      <CharacterPortrait
                        data-test="header-portrait"
                        character={getChar()}
                        alt=""
                        class="h-12 w-12"
                        fallback={<Scroll class="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />}
                      />
                      <div>
                        <div class="flex flex-wrap items-center gap-x-2">
                          <h1 class="text-2xl font-bold text-foreground">{getChar().name || "Unnamed Character"}</h1>
                          <Chip variant="secondary" class="flex items-center gap-1 text-xs">
                            <Lock class="h-3 w-3" aria-hidden="true" />
                            Read-only
                          </Chip>
                        </div>
                        <p class="text-sm text-muted-foreground">
                          Level {getChar().level} {getChar().race} {getChar().class}
                        </p>
                      </div>
                    </div>
                    <A href="/" class="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground transition-colors" data-test="app-home-link">
                      TabulaPersonae ↗
                    </A>
                  </div>
                </div>
              </header>

              <div class="max-w-7xl mx-auto px-1 pb-4">
                <TabsRoot value={activeTab()} onChange={handleTabChange}>
                  <div class="flex items-center border-b border-border">
                    <TabsList class="border-b-0 flex-1">
                      <For each={PUBLIC_TAB_CONFIG.tabs}>
                        {(tab) => <TabsTrigger value={tab.id} data-test={`tab-trigger-${tab.id}`}>{tab.label}</TabsTrigger>}
                      </For>
                    </TabsList>
                  </div>
                  <For each={PUBLIC_TAB_CONFIG.tabs}>
                    {(tab) => (
                      <TabsContent value={tab.id}>
                        <div class="space-y-6">
                          <For each={tab.modules}>
                            {(moduleId) => MODULE_REGISTRY[moduleId]?.render({ character: getChar(), onUpdate: () => {} })}
                          </For>
                        </div>
                      </TabsContent>
                    )}
                  </For>
                </TabsRoot>
              </div>
            </div>
          </ReadOnlyProvider>
        )}
      </Show>
    </Show>
  )
}
