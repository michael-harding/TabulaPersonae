import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import { staleSnapshotFields, type Campaign } from "@/lib/campaign-types"
import type { Character } from "@/lib/character-types"
import { updateCampaign, type CampaignChange } from "@/network/campaign-storage"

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
 * copy up to date, which this does whenever they have a campaign open, writing only the fields that changed.
 */
export function useLinkedCharacterRefresh(campaigns: Accessor<readonly Campaign[]>, characters: Accessor<readonly Character[]>) {
  const { user } = useAuth()
  const online = useOnline()
  // Each field's value as sent, until saved: a refused write, which the next snapshot undoes, would otherwise be sent
  // again with every snapshot, for good
  const sending = new Map<string, string>()

  createEffect(() => {
    const uid = user()?.uid
    if (uid == null || !online()) return
    for (const campaign of campaigns()) {
      const sent = linkedCharacterChanges(campaign, uid, characters()).map((change) => ({
        change,
        key: `${campaign.id}\n${change.path.join("\n")}`,
        value: JSON.stringify(change.value),
      })).filter(({ key, value }) => sending.get(key) !== value)
      if (sent.length === 0) continue
      for (const { key, value } of sent) sending.set(key, value)
      void updateCampaign(campaign.id, sent.map(({ change }) => change)).then((saved) => {
        if (!saved) return
        for (const { key, value } of sent) if (sending.get(key) === value) sending.delete(key)
      })
    }
  })
}
