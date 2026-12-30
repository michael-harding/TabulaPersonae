import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { needsMigration } from "@/lib/campaign-migrations"
import type { Campaign } from "@/lib/campaign-types"
import { saveMigratedCampaign } from "@/network/campaign-storage"

/**
 * Saves a campaign stamped with an older version as this app has it, once each time a member opens it online, so
 * that what the migration added (a module) is kept, and what a member then takes away stays away. Offline it waits:
 * the transaction checks the server's copy.
 */
// Pick: the campaign as stored, before this device migrated it to show. null: not loaded
export function useCampaignMigration(stored: Accessor<Pick<Campaign, "id" | "schemaVersion"> | null>) {
  const online = useOnline()
  // The campaign and version saved since the connection was last lost. null: none
  let saved: string | null = null

  createEffect(() => {
    const campaign = stored()
    if (!online()) {
      saved = null
      return
    }
    if (campaign == null || !needsMigration(campaign)) return
    const key = `${campaign.id}@${campaign.schemaVersion}`
    if (saved === key) return
    saved = key
    void saveMigratedCampaign(campaign.id)
  })
}
