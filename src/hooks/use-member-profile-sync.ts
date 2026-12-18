import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import { useUserProfile } from "@/lib/user-profile-context"
import { renameMember, setMemberPronouns } from "@/network/campaign-storage"

/**
 * Keeps one copied field of the user's member entry in step with their profile. A value sent is remembered, by
 * campaign, until saved: a refused write, which the next snapshot undoes, would otherwise be sent again with every
 * snapshot, for good.
 */
function useMemberFieldSync<T>(options: {
  campaign: Accessor<Campaign | null>
  /** Undefined while there is nothing to send: the profile is not known, or the field is to be left as it is. */
  wanted: () => T | undefined
  stored: (campaign: Campaign, uid: string) => T
  send: (campaignId: string, uid: string, value: T) => Promise<boolean>
}) {
  const { user } = useAuth()
  const online = useOnline()
  const sending = new Map<string, T>()

  createEffect(() => {
    const current = options.campaign()
    const uid = user()?.uid
    const value = options.wanted()
    // undefined: see `wanted`
    if (current == null || uid == null || typeof value === "undefined" || !online()) return
    if (current.members[uid] == null) return
    if (options.stored(current, uid) === value || sending.get(current.id) === value) return
    const id = current.id
    sending.set(id, value)
    void options.send(id, uid, value).then((saved) => {
      if (saved && sending.get(id) === value) sending.delete(id)
    })
  })
}

/**
 * Brings the user's name and pronouns in the campaign up to their profile, which the other members can't read. A
 * cleared display name leaves the campaign's copy, as a member always has a name there; cleared pronouns are
 * removed from it. Only the profile the server has sent is copied: one not read yet, or read from an out-of-date
 * cache, would undo a change made on another device.
 */
export function useMemberProfileSync(campaign: Accessor<Campaign | null>) {
  const { confirmedProfile } = useUserProfile()

  useMemberFieldSync({
    campaign,
    wanted: () => confirmedProfile()?.displayName ?? undefined,
    stored: (c, uid) => c.members[uid].displayName,
    send: renameMember,
  })
  useMemberFieldSync<string | null>({
    campaign,
    wanted: () => {
      const confirmed = confirmedProfile()
      return confirmed == null ? undefined : confirmed.pronouns
    },
    stored: (c, uid) => c.members[uid].pronouns || null,
    send: setMemberPronouns,
  })
}
