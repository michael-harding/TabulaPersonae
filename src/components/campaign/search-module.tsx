import { createMemo, createSignal, Show } from "solid-js"
import Search from "lucide-solid/icons/search"

import { useCampaignSessions } from "@/hooks/use-campaign-sessions"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { searchCampaign } from "@/lib/campaign-search"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SearchInput } from "@/components/ui/search-input"

import { CampaignSearchResults } from "./campaign-search-results"

const NO_MATCHES = "Nothing in the campaign matches your search."

/** Searches everything in the campaign: its setting, links, NPCs, locations, groups, session notes and party items. */
export function SearchModule() {
  const { campaignId } = useCampaign()
  const campaign = useLoadedCampaign()
  const sessions = useCampaignSessions(campaignId)
  const [query, setQuery] = createSignal("")
  const results = createMemo(() => searchCampaign(campaign(), sessions(), query()))
  const searching = () => query().trim() !== ""
  const status = () => {
    if (!searching()) return ""
    const count = results().length
    return count === 0 ? NO_MATCHES : count === 1 ? "1 result" : `${count} results`
  }

  return (
    <Card data-sem="search-module" data-test="search-module">
      <CardHeader>
        <CardTitle class="flex items-center gap-2">
          <Search class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          Search
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-3">
        <SearchInput data-test="campaign-search" subject="campaign" value={query()} onChange={setQuery} />
        {/* Only the count is announced: the results themselves would be read out at every keystroke */}
        <p role="status" class="sr-only">{status()}</p>
        <Show when={searching()}>
          <Show
            when={results().length > 0}
            fallback={<p data-test="campaign-search-empty" class="text-sm text-muted-foreground">{NO_MATCHES}</p>}
          >
            <CampaignSearchResults results={results()} hook="campaign-search" />
          </Show>
        </Show>
      </CardContent>
    </Card>
  )
}
