import { createEffect, onCleanup, type Accessor } from "solid-js"
import { createStore, reconcile } from "solid-js/store"

import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import { subscribeToMyCampaigns } from "@/network/campaign-storage"

/**
 * The campaigns the user is a member of, by name. Merged by id, a campaign that didn't change stays the same
 * object, so a list of them keeps its elements and their state as the others change.
 */
export function useMyCampaigns(): Accessor<Campaign[]> {
  const { user } = useAuth()
  const [state, setState] = createStore<{ campaigns: Campaign[] }>({ campaigns: [] })
  createEffect(() => {
    const uid = user()?.uid
    setState("campaigns", [])
    if (uid == null) return
    onCleanup(subscribeToMyCampaigns(uid, (list) => setState("campaigns", reconcile(
      list.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      { key: "id" },
    ))))
  })
  return () => state.campaigns
}
