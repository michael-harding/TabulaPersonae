import { createMemo, For, Show, type Component } from "solid-js"
import { A } from "@solidjs/router"
import BookOpen from "lucide-solid/icons/book-open"
import NotebookPen from "lucide-solid/icons/notebook-pen"
import Package from "lucide-solid/icons/package"

import { anchorHref } from "@/lib/campaign-anchors"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { SEARCH_RESULT_KINDS, type CampaignSearchResult, type SearchResultKind } from "@/lib/campaign-search"
import { cn, INLINE_LINK_TARGET, TEXT_LINK } from "@/lib/utils"

import { ENTRY_KINDS } from "./entry-cards-module"
import { TagChips } from "./tag-chips"

type Icon = Component<{ class?: string; "aria-hidden"?: "true" }>

// A function, not a constant: entry-cards-module imports this module through the tag modal, so ENTRY_KINDS isn't
// defined yet while this one loads
function kindHeading(kind: SearchResultKind): { title: string; icon: Icon } {
  switch (kind) {
    case "setting": return { title: "Campaign Setting", icon: BookOpen }
    case "session": return { title: "Session Notes", icon: NotebookPen }
    case "item": return { title: "Party Inventory", icon: Package }
    default: return { title: ENTRY_KINDS[kind].title, icon: ENTRY_KINDS[kind].icon }
  }
}

interface CampaignSearchResultsProps {
  results: CampaignSearchResult[]
  /** Starts the hooks: `<hook>-<kind>` for each section, `<hook>-<kind>-<id>` for each result. */
  hook: string
  /** Called on following a result's link, before the page moves to it. */
  onNavigate?: () => void
}

/**
 * Search results, a section for each kind, each linking to where it is shown on the page. One whose module no tab
 * shows is listed without a link.
 */
export function CampaignSearchResults(props: CampaignSearchResultsProps) {
  const { pagePath } = useCampaign()
  const campaign = useLoadedCampaign()
  const keyOf = (result: CampaignSearchResult) => `${result.kind}:${result.id}`
  const byKey = createMemo(() => new Map(props.results.map((result) => [keyOf(result), result])))
  const kinds = () => SEARCH_RESULT_KINDS.filter((kind) => props.results.some((result) => result.kind === kind))
  const keysOf = (kind: SearchResultKind) => props.results.filter((result) => result.kind === kind).map(keyOf)

  return (
    <div data-sem="campaign-search-results" class="space-y-4">
      {/* Keyed by kind and id: each search, and each snapshot of the session notes, brings new results, and a new
          element would lose the focus a modal gave the first link as it opened */}
      <For each={kinds()}>
        {(kind) => (
          <section data-test={`${props.hook}-${kind}`} class="space-y-1">
            <h2 class="flex items-center gap-2 text-sm font-semibold">
              {kindHeading(kind).icon({ class: "h-4 w-4 shrink-0 text-primary", "aria-hidden": "true" })}
              {kindHeading(kind).title}
            </h2>
            <ul class="divide-y rounded-lg border">
              <For each={keysOf(kind)}>
                {(key) => (
                  <Show when={byKey().get(key)}>
                    {(result) => (
                      <li data-test={`${props.hook}-${result().kind}-${result().id}`} class="space-y-1 px-3 py-2">
                        <p class="font-medium">
                          <Show when={anchorHref(pagePath(), campaign(), result().module, result().anchor)} fallback={result().title}>
                            {(href) => (
                              <A href={href()} class={cn(INLINE_LINK_TARGET, TEXT_LINK)} onClick={() => props.onNavigate?.()}>
                                {result().title}
                              </A>
                            )}
                          </Show>
                        </p>
                        <Show when={result().excerpt}>
                          {(excerpt) => <p class="text-sm text-muted-foreground">{excerpt()}</p>}
                        </Show>
                        <TagChips tags={result().tags} hook={`${props.hook}-${result().kind}-${result().id}`} onShow={null} />
                      </li>
                    )}
                  </Show>
                )}
              </For>
            </ul>
          </section>
        )}
      </For>
    </div>
  )
}
