import { createEffect, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import { useUserProfile } from "@/lib/user-profile-context"
import { renameMember } from "@/network/campaign-storage"

/**
 * Brings the user's name in the campaign up to their account's display name, which the other members can't read.
 * A cleared display name leaves the campaign's copy: a member always has a name there.
 */
export function useMemberNameSync(campaign: Accessor<Campaign | null>) {
  const { user } = useAuth()
  const { displayName } = useUserProfile()
  const online = useOnline()
  // The name sent to each campaign, by id, until saved: a refused write, which the next snapshot undoes, would
  // otherwise be sent again with every snapshot, for good
  const sending = new Map<string, string>()

  createEffect(() => {
    const current = campaign()
    const uid = user()?.uid
    const name = displayName()
    if (current == null || uid == null || name == null || !online()) return
    const stored = current.members[uid]?.displayName
    if (stored == null || stored === name || sending.get(current.id) === name) return
    const id = current.id
    sending.set(id, name)
    void renameMember(id, uid, name).then((saved) => {
      if (saved && sending.get(id) === name) sending.delete(id)
    })
  })
}
