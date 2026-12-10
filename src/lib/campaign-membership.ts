import type { Campaign } from "@/lib/campaign-types"
import { removeMember, updateCampaign } from "@/network/campaign-storage"

/** A member leaving, or the owner removing them. Takes their character cards out first: afterwards only the owner could. */
export async function removeMemberWithCharacters(campaign: Campaign, userId: string): Promise<boolean> {
  const cards = Object.values(campaign.characters).filter((card) => card.userId === userId)
  if (cards.length > 0) {
    const removed = await updateCampaign(campaign.id, cards.map((card) => ({ path: ["characters", card.id], remove: true as const })))
    if (!removed) return false
  }
  return removeMember(campaign.id, userId)
}
