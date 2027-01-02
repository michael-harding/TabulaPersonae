import { Show } from "solid-js"
import RefreshCw from "lucide-solid/icons/refresh-cw"

import { useCampaign } from "@/lib/campaign-context"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/**
 * Says why a campaign saved by a newer version of the app is locked, or, where nobody can edit it anyway, that it
 * may not show correctly. The installed app fetches its update in the background, so the first refresh can still
 * load this version.
 */
export function NewerAppBanner(props: { readOnly?: boolean; class?: string }) {
  const { fromNewerApp } = useCampaign()
  const effect = () => (props.readOnly ? "parts of it may not show correctly" : "it can't be edited here")
  return (
    <Show when={fromNewerApp()}>
      <div
        data-sem="newer-app-banner"
        data-test="campaign-newer-app-banner"
        role="status"
        class={cn("flex flex-wrap items-center justify-center gap-x-3 bg-yellow-500 px-4 py-1 text-sm text-yellow-950", props.class)}
      >
        <span>This campaign was saved by a newer version of TabulaPersonae, so {effect()}. Refresh to update; it can take more than one refresh.</span>
        <Button data-test="campaign-refresh-button" variant="outline" size="sm" class="gap-1" onClick={() => window.location.reload()}>
          <RefreshCw class="h-3 w-3" aria-hidden="true" />
          Refresh
        </Button>
      </div>
    </Show>
  )
}
