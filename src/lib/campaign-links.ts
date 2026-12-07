import type { Campaign } from "@/lib/campaign-types"
import { getMyCampaigns, updateCampaign, type CampaignChange } from "@/network/campaign-storage"

/** Turns the user's cards linked to the character into typed-in cards, keeping what they showed. */
export function unlinkChanges(campaign: Campaign, userId: string, characterId: string): CampaignChange[] {
  return Object.values(campaign.players)
    .filter((player) => player.userId === userId && player.characterId === characterId)
    .flatMap((player): CampaignChange[] => [
      { path: ["players", player.id, "characterId"], value: null },
      { path: ["players", player.id, "characterIsPublic"], value: false },
    ])
}

/**
 * For a deleted character, whose cards could no longer be kept up to date or link to its sheet. Best effort:
 * resolves whether every campaign that had one was updated.
 */
export async function unlinkCharacterFromCampaigns(userId: string, characterId: string): Promise<boolean> {
  const campaigns = await getMyCampaigns(userId)
  const results = await Promise.all(campaigns.map((campaign) => {
    const changes = unlinkChanges(campaign, userId, characterId)
    return changes.length > 0 ? updateCampaign(campaign.id, changes) : Promise.resolve(true)
  }))
  return results.every(Boolean)
}
