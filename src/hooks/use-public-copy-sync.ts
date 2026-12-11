import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import type { Campaign } from "@/lib/campaign-types"
import { syncPublicCopy } from "@/network/campaign-storage"

/**
 * Rewrites a shared campaign's public copy once each time a member opens it online, so that edits which reached
 * only the campaign can't keep the copy out of step for good. Whether it is shared is the server's to say: this
 * device's view of it may be the stale one.
 */
export function usePublicCopySync(campaign: Accessor<Campaign | null>) {
  const online = useOnline()
  // The campaign synced since the connection was last lost. null: none
  let synced: string | null = null

  createEffect(() => {
    const id = campaign()?.id
    if (!online()) {
      synced = null
      return
    }
    if (id == null || synced === id) return
    synced = id
    void syncPublicCopy(id)
  })
}
