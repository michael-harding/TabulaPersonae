import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js"

import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import { notifyIfFailed } from "@/lib/save-feedback"
import { setCampaignHidden, subscribeToHiddenCampaignIds } from "@/network/firebase-storage"

export interface HiddenCampaigns {
  hiddenIds: Accessor<ReadonlySet<string>>
  /**
   * hiddenIds follows once Firestore reports the change, which for this device's own change is at once, offline
   * too. A refused change is rolled back the same way.
   */
  setHidden: (campaign: Campaign, hidden: boolean) => void
}

/** The campaigns the signed-in user has hidden from their own list. Other members are unaffected. */
export function useHiddenCampaigns(): HiddenCampaigns {
  const { user } = useAuth()
  const [hiddenIds, setHiddenIds] = createSignal<ReadonlySet<string>>(new Set())
  createEffect(() => {
    const uid = user()?.uid
    setHiddenIds(new Set<string>())
    if (uid == null) return
    onCleanup(subscribeToHiddenCampaignIds(uid, (ids) => setHiddenIds(new Set(ids))))
  })

  const setHidden = (campaign: Campaign, hidden: boolean) => {
    const uid = user()?.uid
    if (uid == null) return
    const name = campaign.name || "The campaign"
    void notifyIfFailed(setCampaignHidden(campaign.id, hidden, uid), hidden
      ? { title: "Campaign not hidden", description: `${name} could not be hidden.` }
      : { title: "Campaign not shown", description: `${name} could not be shown again.` })
  }

  return { hiddenIds, setHidden }
}
