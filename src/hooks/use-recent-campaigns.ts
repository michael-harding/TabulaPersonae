import { createEffect, createMemo, createSignal, on, onCleanup, type Accessor } from "solid-js"

import { useHiddenCampaigns } from "@/hooks/use-hidden-campaigns"
import { useMyCampaigns } from "@/hooks/use-my-campaigns"
import { useAuth } from "@/lib/auth-context"
import { useCampaign } from "@/lib/campaign-context"
import type { Campaign } from "@/lib/campaign-types"
import { forgetCampaignOpened, recordCampaignOpened, subscribeToCampaignOpenedTimes } from "@/network/firebase-storage"

/**
 * The campaigns the user opened most recently, on any device, the latest first. Hidden campaigns, and those never
 * opened, are left out.
 */
export function useRecentCampaigns(limit: number): Accessor<Campaign[]> {
  const { user } = useAuth()
  const campaigns = useMyCampaigns()
  const { hiddenIds } = useHiddenCampaigns()
  const [openedAt, setOpenedAt] = createSignal<Record<string, number>>({})
  createEffect(() => {
    const uid = user()?.uid
    setOpenedAt({})
    if (uid == null) return
    onCleanup(subscribeToCampaignOpenedTimes(uid, setOpenedAt))
  })

  return createMemo(() => {
    const opened = openedAt()
    return campaigns()
      .filter((campaign) => opened[campaign.id] != null && !hiddenIds().has(campaign.id))
      .sort((a, b) => opened[b.id] - opened[a.id])
      .slice(0, limit)
  })
}

/**
 * Records that the user opened the campaign once it has loaded for them as a member. One they can't open, having
 * been removed from it or it having been deleted, is forgotten instead. For use outside CampaignGate, which shows
 * nothing inside it for such a campaign.
 */
export function useRecordCampaignOpened() {
  const { user } = useAuth()
  const { campaignId, status } = useCampaign()
  createEffect(on([campaignId, () => user()?.uid, status], ([id, uid, current]) => {
    if (id === "" || uid == null) return
    // Not awaited: offline, it settles only once the server has answered. A failure only leaves the order stale,
    // so the network module's log is enough.
    if (current === "loaded") void recordCampaignOpened(id, uid)
    else if (current === "denied") void forgetCampaignOpened(id, uid)
  }))
}
