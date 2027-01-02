import { createEffect, createMemo, createResource, For, on, Show, Suspense } from "solid-js"
import { A, useLocation, useParams, useSearchParams } from "@solidjs/router"
import Lock from "lucide-solid/icons/lock"
import MapIcon from "lucide-solid/icons/map"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { useNoIndex } from "@/hooks/use-no-index"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { PublicCampaignProvider } from "@/lib/campaign-context"
import { migrateCampaign } from "@/lib/campaign-migrations"
import { CAMPAIGN_MODULE_REGISTRY } from "@/lib/campaign-module-registry"
import { publicCampaignTabs, type Campaign } from "@/lib/campaign-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { hashTargetId } from "@/lib/url-utils"
import { TEXT_LINK } from "@/lib/utils"
import { getPublicCampaign } from "@/network/campaign-storage"
import { NewerAppBanner } from "@/components/campaign/newer-app-banner"
import { LoadingScreen } from "@/components/loading-screen"
import { Chip } from "@/components/ui/chip"
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "@/components/ui/tabs"

function Notice(props: { title: string }) {
  return (
    <div data-sem="public-campaign-sheet-route" class="flex flex-1 items-center justify-center bg-background">
      <div class="text-center space-y-2">
        <MapIcon class="h-12 w-12 mx-auto text-muted-foreground" aria-hidden="true" />
        <h1 class="text-lg font-semibold">{props.title}</h1>
        <A href="/" class={`text-sm ${TEXT_LINK}`} data-test="go-to-app-link">Go to TabulaPersonae</A>
      </div>
    </div>
  )
}

function PublicCampaign(props: { campaign: Campaign }) {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabs = () => publicCampaignTabs(props.campaign.tabConfig)
  const activeTab = createMemo(() => {
    const raw = searchParams.tab
    const requested = Array.isArray(raw) ? raw[0] : raw
    return tabs().find((tab) => tab.id === requested)?.id ?? tabs()[0]?.id ?? ""
  })

  // A link to a card (#npcs-<id>) can name another tab, whose content renders only once it is active
  createEffect(on([activeTab, () => location.hash], ([, hash]) => {
    if (!hash) return
    requestAnimationFrame(() => document.getElementById(hashTargetId(hash))?.scrollIntoView({ block: "start" }))
  }))

  return (
    <PublicCampaignProvider campaign={props.campaign}>
      <ReadOnlyProvider value={() => true}>
        <div data-sem="public-campaign-sheet-route" class="bg-background">
          <header data-test="campaign-header" class="border-b bg-card">
            <div class="max-w-7xl mx-auto px-4 py-4">
              <div class="flex flex-wrap items-center justify-between gap-x-4">
                <div class="flex min-w-0 items-center gap-3">
                  <MapIcon class="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                  <div class="flex min-w-0 flex-wrap items-center gap-x-2">
                    <h1 class="truncate text-2xl font-bold text-foreground">{props.campaign.name || "Unnamed Campaign"}</h1>
                    <Chip variant="secondary" class="flex items-center gap-1 text-xs">
                      <Lock class="h-3 w-3" aria-hidden="true" />
                      Read-only
                    </Chip>
                  </div>
                </div>
                <A href="/" class={`inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`} data-test="app-home-link">
                  TabulaPersonae ↗
                </A>
              </div>
            </div>
          </header>
          <NewerAppBanner readOnly />

          <div class="max-w-7xl mx-auto px-1 pb-4">
            <TabsRoot value={activeTab()} onChange={(tab) => setSearchParams({ tab }, { replace: true })}>
              <div class="flex items-center border-b border-border">
                <TabsList class="border-b-0 flex-1">
                  <For each={tabs()}>
                    {(tab) => <TabsTrigger value={tab.id} data-test={`tab-trigger-${tab.id}`}>{tab.label}</TabsTrigger>}
                  </For>
                </TabsList>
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
        </div>
      </ReadOnlyProvider>
    </PublicCampaignProvider>
  )
}

/** A shared campaign, read-only for anyone with the link, without its players or invite link. */
export default function PublicCampaignSheet() {
  const params = useParams()
  // Read-only, so migrated only to show: a member's visit saves the migration
  const [campaign] = createResource(() => params.id, async (id) => {
    const loaded = await getPublicCampaign(id)
    return loaded == null ? null : migrateCampaign(loaded)
  })

  useSheetColor(() => campaign()?.sheetColor)
  useSheetBackground(() => campaign()?.sheetBackground)
  useDocumentTitle(() => campaign()?.name)
  useNoIndex()

  return (
    <Suspense fallback={<LoadingScreen data-sem="public-campaign-sheet-route" message="Loading campaign..." />}>
      <Show when={campaign()} fallback={<Notice title="Campaign not found or not shared publicly." />}>
        {(loaded) => <PublicCampaign campaign={loaded()} />}
      </Show>
    </Suspense>
  )
}
