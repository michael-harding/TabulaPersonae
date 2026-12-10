import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { createInvite, inviteExpired, inviteExpiresAt, type Campaign } from "@/lib/campaign-types"
import { renewInvite } from "@/network/campaign-storage"

/**
 * Replaces the campaign's invite once it has expired, including while the page stays open, so that a member
 * always has a link to share. Offline it waits: a queued write would only be refused later if another member
 * had replaced it meanwhile.
 */
export function useInviteRenewal(campaign: Accessor<Campaign | null>) {
  const online = useOnline()
  const [expiredAt, setExpiredAt] = createSignal(0)
  // Each token once: a refused renewal means another member's arrives in the next snapshot
  const renewed = new Set<string>()

  createEffect(() => {
    const invite = campaign()?.invite
    const expiresAt = invite == null ? null : inviteExpiresAt(invite)
    if (expiresAt == null) return
    const delay = expiresAt - Date.now()
    if (delay <= 0) return
    const timer = setTimeout(() => setExpiredAt(expiresAt), delay)
    onCleanup(() => clearTimeout(timer))
  })

  createEffect(() => {
    expiredAt()
    const current = campaign()
    if (current == null || !online()) return
    const { token } = current.invite
    if (renewed.has(token) || !inviteExpired(current.invite, Date.now())) return
    renewed.add(token)
    void renewInvite(current.id, createInvite())
  })
}
