import { Show } from "solid-js"
import RefreshCw from "lucide-solid/icons/refresh-cw"

import { useCampaign } from "@/lib/campaign-context"
import { Button } from "@/components/ui/button"

/**
 * Says why a campaign saved by a newer version of the app is locked. The installed app fetches its update in the
 * background, so the first refresh can still load this version.
 */
export function NewerAppBanner() {
  const { fromNewerApp } = useCampaign()
  return (
    <Show when={fromNewerApp()}>
      <div
        data-sem="newer-app-banner"
        data-test="campaign-newer-app-banner"
        role="status"
        class="flex flex-wrap items-center justify-center gap-x-3 bg-yellow-500 px-4 py-1 text-sm text-yellow-950"
      >
        <span>This campaign was saved by a newer version of TabulaPersonae, so it can't be edited here. Refresh to update; it can take more than one refresh.</span>
        <Button data-test="campaign-refresh-button" variant="outline" size="sm" class="gap-1" onClick={() => window.location.reload()}>
          <RefreshCw class="h-3 w-3" aria-hidden="true" />
          Refresh
        </Button>
      </div>
    </Show>
  )
}
