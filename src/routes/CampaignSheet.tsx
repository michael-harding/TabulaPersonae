import { createEffect, createMemo, For, on, Show } from "solid-js"
import { A, useBeforeLeave, useLocation, useParams, useSearchParams } from "@solidjs/router"
import MapIcon from "lucide-solid/icons/map"
import Settings from "lucide-solid/icons/settings"
import WifiOff from "lucide-solid/icons/wifi-off"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { useLinkedCharacterRefresh } from "@/hooks/use-linked-character-refresh"
import { useMyCharacters } from "@/hooks/use-my-characters"
import { useNoIndex } from "@/hooks/use-no-index"
import { useOnline } from "@/hooks/use-online"
import { usePreloadMarkdownEditor } from "@/hooks/use-preload-markdown-editor"
import { useRecordCampaignOpened } from "@/hooks/use-recent-campaigns"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { CampaignProvider, useCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MODULE_REGISTRY } from "@/lib/campaign-module-registry"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { createUnsavedChangesGuard, UnsavedChangesProvider } from "@/lib/unsaved-changes-context"
import { hashTargetId } from "@/lib/url-utils"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import { CampaignGate } from "@/components/campaign/campaign-gate"
import { NewerAppBanner } from "@/components/campaign/newer-app-banner"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip } from "@/components/ui/tooltip"

function CampaignSheet() {
  const { campaign, campaignId, canEdit } = useCampaign()
  const online = useOnline()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const characters = useMyCharacters()
  useLinkedCharacterRefresh(() => (campaign() == null ? [] : [campaign()!]), characters)
  useSheetColor(() => campaign()?.sheetColor)
  useSheetBackground(() => campaign()?.sheetBackground)
  usePreloadMarkdownEditor()

  const tabs = () => campaign()?.tabConfig.tabs ?? []
  const activeTab = createMemo(() => {
    const raw = searchParams.tab
    const requested = Array.isArray(raw) ? raw[0] : raw
    return tabs().find((tab) => tab.id === requested)?.id ?? tabs()[0]?.id ?? ""
  })

  // Leaving a tab unmounts its modules, so a form's unsaved changes are settled first
  const unsavedChanges = createUnsavedChangesGuard()
  useBeforeLeave((event) => {
    if (event.defaultPrevented) return
    if (unsavedChanges.askIfChanged(() => event.retry(true))) event.preventDefault()
  })

  // A link to a card (#npcs-<id>) can name another tab, whose content renders only once it is active
  createEffect(on([activeTab, () => location.hash], ([, hash]) => {
    if (!hash) return
    requestAnimationFrame(() => document.getElementById(hashTargetId(hash))?.scrollIntoView({ block: "start" }))
  }))

  return (
    <UnsavedChangesProvider value={unsavedChanges}>
      <ReadOnlyProvider value={() => !canEdit()}>
        <div data-sem="campaign-sheet-route" class="bg-background">
          <SidebarMenu characters={characters()} campaignId={campaignId()} class={MENU_BUTTON_FLOATING} />

          <header data-test="campaign-header" class="border-b bg-card">
            <div class="max-w-7xl mx-auto px-4 py-4 pl-16">
              <div class="flex items-center gap-3">
                <MapIcon class="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <h1 class="truncate text-2xl font-bold text-foreground">{campaign()?.name || "Unnamed Campaign"}</h1>
                  <p class="text-sm text-muted-foreground">
                    {campaign()?.memberIds.length === 1 ? "1 player" : `${campaign()?.memberIds.length ?? 0} players`}
                  </p>
                </div>
              </div>
            </div>
          </header>

          <Show when={!online()}>
            <p data-test="campaign-offline-banner" role="status" class="flex items-center justify-center gap-2 bg-yellow-500 px-4 py-2 text-sm text-yellow-950">
              <WifiOff class="h-4 w-4" aria-hidden="true" />
              Offline: the campaign can't be edited until you reconnect.
            </p>
          </Show>
          <NewerAppBanner />

          <div class="max-w-7xl mx-auto px-1 pb-4">
            <TabsRoot value={activeTab()} onChange={(tab) => unsavedChanges.confirm(() => setSearchParams({ tab }, { replace: true }))}>
              <div class="flex items-center border-b border-border">
                <TabsList class="border-b-0 flex-1">
                  <For each={tabs()}>
                    {(tab) => <TabsTrigger value={tab.id} data-test={`tab-trigger-${tab.id}`}>{tab.label}</TabsTrigger>}
                  </For>
                </TabsList>
                <Tooltip content="Campaign Settings">
                  <A
                    href={`/campaign/${campaignId()}/settings`}
                    aria-label="Campaign settings"
                    class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground transition-colors")}
                    data-test="campaign-settings-button"
                  >
                    <Settings class="h-4 w-4" aria-hidden="true" />
                  </A>
                </Tooltip>
              </div>
              <For each={tabs()}>
                {(tab) => (
                  <TabsContent value={tab.id}>
                    <div class="space-y-6">
                      <For each={tab.modules}>
                        {(moduleId) => CAMPAIGN_MODULE_REGISTRY[moduleId].render()}
                      </For>
                    </div>
                  </TabsContent>
                )}
              </For>
            </TabsRoot>
          </div>
          <UnsavedChangesDialog />
        </div>
      </ReadOnlyProvider>
    </UnsavedChangesProvider>
  )
}

function CampaignTitle() {
  const { campaign } = useCampaign()
  useDocumentTitle(() => campaign()?.name)
  return null
}

function CampaignOpenedRecorder() {
  useRecordCampaignOpened()
  return null
}

export default function CampaignSheetRoute() {
  const params = useParams()
  useNoIndex()
  return (
    <CampaignProvider campaignId={params.id ?? ""}>
      <CampaignTitle />
      <CampaignOpenedRecorder />
      <CampaignGate>
        <CampaignSheet />
      </CampaignGate>
    </CampaignProvider>
  )
}
