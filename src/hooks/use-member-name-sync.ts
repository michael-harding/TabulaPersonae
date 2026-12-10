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
  // Each name once per campaign, so that a refused write isn't retried with every snapshot
  const written = new Set<string>()

  createEffect(() => {
    const current = campaign()
    const uid = user()?.uid
    const name = displayName()
    if (current == null || uid == null || name == null || !online()) return
    const stored = current.members[uid]?.displayName
    const key = `${current.id}\n${name}`
    if (stored == null || stored === name || written.has(key)) return
    written.add(key)
    void renameMember(current.id, uid, name)
  })
}
