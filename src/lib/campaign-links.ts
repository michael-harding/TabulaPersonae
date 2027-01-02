import { isFromNewerApp } from "@/lib/campaign-migrations"
import type { Campaign } from "@/lib/campaign-types"
import { getMyCampaigns, updateCampaign, type CampaignChange } from "@/network/campaign-storage"

/** Turns the user's cards linked to the character into typed-in cards, keeping what they showed. */
export function unlinkChanges(campaign: Campaign, userId: string, characterId: string): CampaignChange[] {
  return Object.values(campaign.characters)
    .filter((player) => player.userId === userId && player.characterId === characterId)
    .flatMap((player): CampaignChange[] => [
      { path: ["characters", player.id, "characterId"], value: null },
      { path: ["characters", player.id, "characterIsPublic"], value: false },
    ])
}

/**
 * For a deleted character, whose cards could no longer be kept up to date or link to its sheet. Best effort:
 * resolves whether every campaign that had one was updated. One from a newer app is left as it is.
 */
export async function unlinkCharacterFromCampaigns(userId: string, characterId: string): Promise<boolean> {
  const campaigns = await getMyCampaigns(userId)
  const results = await Promise.all(campaigns.map((campaign) => {
    const changes = unlinkChanges(campaign, userId, characterId)
    if (changes.length === 0) return Promise.resolve(true)
    if (isFromNewerApp(campaign)) return Promise.resolve(false)
    return updateCampaign(campaign.id, changes, { isPublic: campaign.isPublic })
  }))
  return results.every(Boolean)
}
