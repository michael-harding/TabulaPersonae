import { createEffect, createMemo, createSignal, on, onCleanup, type Accessor } from "solid-js"

import { useHiddenCampaigns } from "@/hooks/use-hidden-campaigns"
import { useMyCampaigns } from "@/hooks/use-my-campaigns"
import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import { recordCampaignOpened, subscribeToCampaignOpenedTimes } from "@/network/firebase-storage"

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

/** Records that the user opened the campaign, each time its id changes. */
export function useRecordCampaignOpened(campaignId: Accessor<string>) {
  const { user } = useAuth()
  createEffect(on([campaignId, () => user()?.uid], ([id, uid]) => {
    // Not awaited: offline, it settles only once the server has answered. A failure only leaves the order stale,
    // so the network module's log is enough.
    if (id !== "" && uid != null) void recordCampaignOpened(id, uid)
  }))
}
