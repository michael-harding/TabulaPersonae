import type { Campaign } from "@/lib/campaign-types"
import { notifyIfFailed } from "@/lib/save-feedback"
import { removeMember, updateCampaign, type CampaignChange } from "@/network/campaign-storage"

function cardRemovals(campaign: Campaign, userId: string): CampaignChange[] {
  return Object.values(campaign.characters)
    .filter((card) => card.userId === userId)
    .map((card) => ({ path: ["characters", card.id], remove: true as const }))
}

/**
 * A member leaving, with their character cards. The cards go first, as once they have left they can no longer change
 * the campaign: a failure leaving keeps them in it without their cards.
 */
export async function leaveCampaign(campaign: Campaign, userId: string): Promise<boolean> {
  const removals = cardRemovals(campaign, userId)
  if (removals.length > 0 && !(await updateCampaign(campaign.id, removals, { isPublic: campaign.isPublic }))) return false
  return removeMember(campaign.id, userId)
}

/**
 * The owner removing another member, with their character cards. The member goes first, so that a failure there
 * leaves their cards in place: the owner can still delete the cards afterwards. False only when the member is still in.
 */
export async function removeMemberAsOwner(campaign: Campaign, userId: string): Promise<boolean> {
  if (!(await removeMember(campaign.id, userId))) return false
  const removals = cardRemovals(campaign, userId)
  if (removals.length > 0) {
    void notifyIfFailed(updateCampaign(campaign.id, removals, { isPublic: campaign.isPublic }), {
      title: "Character cards not removed",
      description: "The player was removed, but their character cards are still in the campaign.",
    })
  }
  return true
}
