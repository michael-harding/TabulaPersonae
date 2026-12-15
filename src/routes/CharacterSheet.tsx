import { createSignal, createMemo, createEffect, onCleanup, Show, For } from "solid-js"
import { createStore, reconcile } from "solid-js/store"
import { useParams, useNavigate, useBeforeLeave } from "@solidjs/router"
import Scroll from "lucide-solid/icons/scroll"
import Sunrise from "lucide-solid/icons/sunrise"
import FlameKindling from "lucide-solid/icons/flame-kindling"
import Settings from "lucide-solid/icons/settings"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { usePreloadMarkdownEditor } from "@/hooks/use-preload-markdown-editor"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { type Character } from "@/lib/character-types"
import { withActiveEffectsReconciled } from "@/lib/character-utils"
import { useStorageManager } from "@/lib/storage-manager"
import { useAuth } from "@/lib/auth-context"
import { subscribeToCharacter } from "@/network/firebase-storage"
import { notifyIfFailed } from "@/lib/save-feedback"
import { useSyncState } from "@/lib/sync-context"
import { useTabConfig } from "@/lib/tab-config-context"
import { MODULE_REGISTRY } from "@/lib/module-registry"
import { createUnsavedChangesGuard, UnsavedChangesProvider } from "@/lib/unsaved-changes-context"
import { Tooltip } from "@/components/ui/tooltip"
import { CharacterPortrait } from "@/components/character-portrait"
import { RestModal } from "@/components/rest-modal"
import { SidebarMenu } from "@/components/sidebar-menu"
import { StatsBar } from "@/components/stats-bar"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"

export default function CharacterSheet() {
  const params = useParams()
  const navigate = useNavigate()
  const { user, skipAuth, loading: authLoading } = useAuth()
  const storageManager = useStorageManager()
  const { tabConfig } = useTabConfig()
  const [_activeTab, _setActiveTab] = createSignal('')
  const activeTab = createMemo(() => {
    const tabs = tabConfig().tabs
    const current = _activeTab()
    if (!current || !tabs.some((t) => t.id === current)) return tabs[0]?.id ?? ''
    return current
  })

  const syncCtx = useSyncState()

  const [charStore, setCharStore] = createStore<{ data: Character | null }>({ data: null })
  const [characters, setCharacters] = createSignal<Character[]>([])
  const [isLoading, setIsLoading] = createSignal(true)
  const [isRestOpen, setIsRestOpen] = createSignal(false)
  // Leaving a tab or the sheet unmounts its modules, and a rest changes the character under their forms, so
  // all of these wait until the player has settled the tab's unsaved changes
  const unsavedChanges = createUnsavedChangesGuard()
  // The sheet's own redirects go unasked: there is no longer a character to save the changes to
  const REDIRECT = { sheetRedirect: true }
  const redirect = (to: string) => navigate(to, { state: REDIRECT })
  // Every other way off the sheet within the app, including the browser's Back and Forward
  useBeforeLeave((event) => {
    if (event.defaultPrevented || event.options?.state === REDIRECT) return
    if (unsavedChanges.askIfChanged(() => event.retry(true))) event.preventDefault()
  })

  useDocumentTitle(() => charStore.data?.name)
  usePreloadMarkdownEditor()

  createEffect(() => {
    if (authLoading()) return
    if (!user() && !skipAuth()) {
      redirect("/auth")
      return
    }
    const id = params.id
    const sm = storageManager()
    // A link in the sidebar, or the browser's Back, changes the id without remounting the sheet. A load still
    // running for the last id must then change nothing, or its character would be shown and saved under this URL
    let isCurrent = true
    onCleanup(() => { isCurrent = false })
    setIsLoading(true)
    sm.getCharacters()
      .then(async (allChars) => {
        if (!isCurrent) return
        setCharacters(allChars)
        const found = allChars.find((c) => c.id === id)
        if (found) {
          setCharStore("data", reconcile(found))
        } else {
          // Fallback for characters created offline and not yet in the query cache
          const single = await sm.getCharacter(id!)
          if (!isCurrent) return
          if (single) {
            setCharStore("data", reconcile(single))
          } else {
            redirect("/404")
          }
        }
      })
      .catch((error) => console.error("Failed to load character:", error))
      .finally(() => { if (isCurrent) setIsLoading(false) })
  })

  createEffect(() => {
    const u = user()
    const id = params.id
    if (!u || !id) return
    const unsubscribe = subscribeToCharacter(id, u.uid, (snap) => {
      if (snap) syncCtx?.setSyncState({ hasPendingWrites: snap.hasPendingWrites, updatedAt: snap.updatedAt })
    })
    onCleanup(() => {
      unsubscribe()
      syncCtx?.setSyncState(null)
    })
  })

  // None of these wait for the save before showing its result: offline, a signed-in user's write
  // stays pending until the server answers (see notifyIfFailed).
  const updateCharacter = (updated: Character) => {
    // Any change can leave a spell or feature in effect with no action card to end it from, or two in effect
    // that need concentration
    let next = withActiveEffectsReconciled(updated, charStore.data ?? updated)
    if (next.hitPoints.current === 1) {
      next = { ...next, deathSaves: { successes: 0, failures: 0 } }
    }
    setCharStore("data", reconcile(next))
    notifyIfFailed(storageManager().saveCharacter(next), {
      title: "Character not saved",
      description: "Your latest change could not be saved. It may be lost if you reload or leave this page.",
    })
  }

  useSheetColor(() => charStore.data?.sheetColor)
  useSheetBackground(() => charStore.data?.sheetBackground)

  return (
    <Show
      when={!isLoading() && !authLoading()}
      fallback={
        <div data-sem="character-sheet-route" class="flex flex-1 items-center justify-center bg-background">
          <div class="text-center">
            <Scroll class="h-12 w-12 mx-auto mb-4 text-primary animate-pulse" aria-hidden="true" />
            <p class="text-muted-foreground">Loading character...</p>
          </div>
        </div>
      }
    >
      <Show when={charStore.data}>
        {(getChar) => (
          <UnsavedChangesProvider value={unsavedChanges}>
            <div data-sem="character-sheet-route" class="bg-background">
              <StatsBar
                character={getChar()}
                menu={
                  <SidebarMenu
                    characters={characters()}
                    currentCharacter={charStore.data ?? undefined}
                    onUpdateCharacter={updateCharacter}
                    hideThemeToggle
                  />
                }
              />

              <header data-test="character-header" class="border-b bg-card">
                <div class="max-w-7xl mx-auto px-4 py-4">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-4">
                      <CharacterPortrait
                        data-test="header-portrait"
                        character={getChar()}
                        alt=""
                        class="h-12 w-12"
                        fallback={<Scroll class="h-8 w-8 text-primary" aria-hidden="true" />}
                      />
                      <div class="flex items-center gap-3">
                        <div>
                          <h1 class="text-2xl font-bold text-foreground">{getChar().name || "Unnamed Character"}</h1>
                          <p class="text-sm text-muted-foreground">
                            Level {getChar().level} {getChar().race} {getChar().class}
                          </p>
                        </div>
                        <Tooltip content="Toggle Heroic Inspiration">
                          <button
                            type="button"
                            aria-label="Toggle Heroic Inspiration"
                            aria-pressed={!!getChar().heroicInspiration}
                            onClick={() => updateCharacter({ ...getChar(), heroicInspiration: !getChar().heroicInspiration })}
                            class={`ml-2 transition-colors ${getChar().heroicInspiration ? "text-yellow-400" : "text-muted-foreground hover:text-yellow-400"}`}
                            style={{ background: "none", border: "none", padding: "0", cursor: "pointer" }}
                            data-test="toggle-heroic-inspiration"
                          >
                            <Sunrise class={`h-11 w-11 ${getChar().heroicInspiration ? "fill-yellow-400" : "fill-none"}`} stroke-width={2} aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Take a Rest">
                          <button
                            type="button"
                            aria-label="Take a Rest"
                            onClick={() => unsavedChanges.confirm(() => setIsRestOpen(true))}
                            class="ml-2 text-muted-foreground hover:text-orange-400 transition-colors"
                            style={{ background: "none", border: "none", padding: "0", cursor: "pointer" }}
                            data-test="take-a-rest-button"
                          >
                            <FlameKindling class="h-11 w-11" stroke-width={2} aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  </div>
                </div>
              </header>

              <div class="max-w-7xl mx-auto px-1 pb-4">
                <TabsRoot value={activeTab()} onChange={(tab) => unsavedChanges.confirm(() => _setActiveTab(tab))}>
                  <div class="flex items-center border-b border-border">
                    <TabsList class="border-b-0 flex-1">
                      <For each={tabConfig().tabs}>
                        {(tab) => <TabsTrigger value={tab.id} data-test={`tab-trigger-${tab.id}`}>{tab.label}</TabsTrigger>}
                      </For>
                    </TabsList>
                    <Tooltip content="Configure Tabs">
                      <button
                        type="button"
                        aria-label="Configure tabs"
                        onClick={() => navigate('/settings/tabs')}
                        class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground transition-colors")}
                        data-test="configure-tabs-button"
                      >
                        <Settings class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </div>
                  <For each={tabConfig().tabs}>
                    {(tab) => (
                      <TabsContent value={tab.id}>
                        <div class="space-y-6">
                          <For each={tab.modules}>
                            {(moduleId) => MODULE_REGISTRY[moduleId]?.render({ character: getChar(), onUpdate: updateCharacter })}
                          </For>
                        </div>
                      </TabsContent>
                    )}
                  </For>
                </TabsRoot>
              </div>

              <RestModal
                character={getChar()}
                open={isRestOpen()}
                onOpenChange={setIsRestOpen}
                onRest={updateCharacter}
              />
              <UnsavedChangesDialog />
            </div>
          </UnsavedChangesProvider>
        )}
      </Show>
    </Show>
  )
}
