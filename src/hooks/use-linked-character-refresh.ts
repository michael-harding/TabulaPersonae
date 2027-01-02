import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import { isFromNewerApp } from "@/lib/campaign-migrations"
import { staleSnapshotFields, type Campaign } from "@/lib/campaign-types"
import type { Character } from "@/lib/character-types"
import { updateCampaign, type CampaignChange } from "@/network/campaign-storage"
import { setCharacterCampaignLink } from "@/network/firebase-storage"

type ValueChange = Extract<CampaignChange, { value: unknown }>

/** The changes that bring the user's own linked cards up to date with their characters. */
export function linkedCharacterChanges(campaign: Campaign, userId: string, characters: readonly Character[]): ValueChange[] {
  return Object.values(campaign.characters).flatMap((player) => {
    if (player.userId !== userId || player.characterId == null) return []
    const character = characters.find((c) => c.id === player.characterId)
    if (character == null) return []
    return Object.entries(staleSnapshotFields(player, character))
      .map(([field, value]): ValueChange => ({ path: ["characters", player.id, field], value }))
  })
}

/**
 * Other members can't read a private character, so a linked card shows a copy of it. Only its owner can bring that
 * copy up to date, which this does whenever they have a campaign open, writing only the fields that changed. It
 * also records on each character which of these campaigns link it, for its shared sheet's Campaigns module. It
 * leaves out campaigns from a newer app, whose cards this one can't read or write correctly.
 */
export function useLinkedCharacterRefresh(campaigns: Accessor<readonly Campaign[]>, characters: Accessor<readonly Character[]>) {
  const { user } = useAuth()
  const online = useOnline()
  // Each field's value as sent, until saved: a refused write, which the next snapshot undoes, would otherwise be sent
  // again with every snapshot, for good
  const sending = new Map<string, string>()
  // Whether each character's link to each campaign was last sent as linked, by character and campaign. Kept once
  // saved, as the characters passed in are read once and so still hold what they recorded before.
  const sentLinks = new Map<string, boolean>()

  createEffect(() => {
    const uid = user()?.uid
    if (uid == null || !online()) return
    const editable = campaigns().filter((campaign) => !isFromNewerApp(campaign))
    for (const campaign of editable) {
      const sent = linkedCharacterChanges(campaign, uid, characters()).map((change) => ({
        change,
        key: `${campaign.id}\n${change.path.join("\n")}`,
        value: JSON.stringify(change.value),
      })).filter(({ key, value }) => sending.get(key) !== value)
      if (sent.length === 0) continue
      for (const { key, value } of sent) sending.set(key, value)
      void updateCampaign(campaign.id, sent.map(({ change }) => change), { isPublic: campaign.isPublic }).then((saved) => {
        if (!saved) return
        for (const { key, value } of sent) if (sending.get(key) === value) sending.delete(key)
      })
    }
    for (const campaign of editable) {
      for (const character of characters()) {
        const key = `${character.id}\n${campaign.id}`
        const linked = Object.values(campaign.characters).some((player) => player.characterId === character.id)
        const recorded = sentLinks.get(key) ?? character.campaignIds?.includes(campaign.id) ?? false
        if (linked === recorded) continue
        sentLinks.set(key, linked)
        void setCharacterCampaignLink(character.id, campaign.id, linked).then((saved) => {
          if (!saved && sentLinks.get(key) === linked) sentLinks.delete(key)
        })
      }
    }
  })
}
