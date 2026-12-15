import { createEffect, createSignal, onCleanup } from "solid-js"

import type { CampaignSession } from "@/lib/campaign-types"
import { subscribeToSessions } from "@/network/campaign-storage"

/** The campaign's session notes, newest first. Empty until the first snapshot. null: no campaign to listen to. */
export function useCampaignSessions(campaignId: () => string | null) {
  const [sessions, setSessions] = createSignal<CampaignSession[]>([])
  createEffect(() => {
    const id = campaignId()
    if (id == null) {
      setSessions([])
      return
    }
    onCleanup(subscribeToSessions(id, setSessions))
  })
  return sessions
}
