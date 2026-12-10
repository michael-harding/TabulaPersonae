import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js"

import { useOnline } from "@/hooks/use-online"
import { createInvite, inviteExpired, inviteExpiresAt, type Campaign } from "@/lib/campaign-types"
import { renewExpiredInvite } from "@/network/campaign-storage"

/** How long to wait before trying again when a renewal wasn't made, as when this device's clock runs ahead. */
export const INVITE_RENEWAL_RETRY_MS = 60_000

/**
 * Replaces the campaign's invite once it has expired, including while the page stays open, so that a member
 * always has a link to share. Offline it waits: a queued write would only be refused later if another member
 * had replaced it meanwhile.
 */
export function useInviteRenewal(campaign: Accessor<Campaign | null>) {
  const online = useOnline()
  // Changes when the invite expires, and when a renewal that wasn't made is due to be tried again
  const [due, setDue] = createSignal(0)
  // So that each snapshot doesn't start another renewal of the same invite. null: none started
  let renewing: string | null = null
  let retry: ReturnType<typeof setTimeout> | null = null // null: none waiting
  let disposed = false
  const clearRetry = () => {
    if (retry != null) clearTimeout(retry)
    retry = null
  }
  onCleanup(() => {
    disposed = true
    clearRetry()
  })

  createEffect(() => {
    const invite = campaign()?.invite
    const expiresAt = invite == null ? null : inviteExpiresAt(invite)
    if (expiresAt == null) return
    const delay = expiresAt - Date.now()
    if (delay <= 0) return
    const timer = setTimeout(() => setDue((n) => n + 1), delay)
    onCleanup(() => clearTimeout(timer))
  })

  createEffect(() => {
    due()
    const current = campaign()
    if (current == null || !online()) return
    const { token } = current.invite
    if (renewing === token || !inviteExpired(current.invite, Date.now())) return
    renewing = token
    clearRetry()
    void renewExpiredInvite(current.id, token, createInvite()).then((replaced) => {
      // Once replaced, the next snapshot brings the new invite
      if (replaced || disposed || renewing !== token) return
      renewing = null
      retry = setTimeout(() => setDue((n) => n + 1), INVITE_RENEWAL_RETRY_MS)
    })
  })
}
