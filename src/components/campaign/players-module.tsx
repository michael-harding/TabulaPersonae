import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import Crown from "lucide-solid/icons/crown"
import RefreshCw from "lucide-solid/icons/refresh-cw"
import UserMinus from "lucide-solid/icons/user-minus"
import Users from "lucide-solid/icons/users"

import { useAuth } from "@/lib/auth-context"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { removeMemberAsOwner } from "@/lib/campaign-membership"
import { CAMPAIGN_INVITE_DAYS, CAMPAIGN_MAX_MEMBERS, createInvite, inviteExpired, inviteExpiresAt, invitePath, type Campaign, type CampaignMember } from "@/lib/campaign-types"
import { useReadOnly } from "@/lib/read-only-context"
import { notifyIfFailed } from "@/lib/save-feedback"
import { renewInvite } from "@/network/campaign-storage"
import { ShareLink } from "@/components/share-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { ConfirmButton } from "@/components/ui/confirm-button"

/** The owner first, then the others in the order they joined. */
export function sortedMembers(campaign: Campaign): [string, CampaignMember][] {
  return Object.entries(campaign.members).sort(([idA, a], [idB, b]) =>
    Number(idB === campaign.ownerId) - Number(idA === campaign.ownerId)
      || (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity)
      || a.displayName.localeCompare(b.displayName))
}

function MemberRow(props: { campaign: Campaign; userId: string; member: CampaignMember }) {
  const { user } = useAuth()
  const { isOwner } = useCampaign()
  const isReadOnly = useReadOnly()
  const [removing, setRemoving] = createSignal(false)
  const isSelf = () => user()?.uid === props.userId
  const isTheOwner = () => props.campaign.ownerId === props.userId

  const remove = async () => {
    setRemoving(true)
    await notifyIfFailed(removeMemberAsOwner(props.campaign, props.userId), {
      title: "Player not removed",
      description: `${props.member.displayName} could not be removed from the campaign.`,
    })
    setRemoving(false)
  }

  return (
    <li data-sem="member-row" data-test={`campaign-member-${props.userId}`} class="flex min-h-11 items-center gap-2">
      <span class="min-w-0 flex-1 truncate">{props.member.displayName}</span>
      <Show when={isSelf()}>
        <Chip variant="secondary" class="text-xs">You</Chip>
      </Show>
      <Show when={isTheOwner()}>
        <Chip variant="secondary" class="flex items-center gap-1 text-xs">
          <Crown class="h-3 w-3" aria-hidden="true" />
          Owner
        </Chip>
      </Show>
      <Show when={isOwner() && !isSelf() && !isReadOnly()}>
        <ConfirmButton
          data-test={`campaign-member-remove-${props.userId}`}
          variant="ghost"
          size="sm"
          verb="Remove"
          subject={props.member.displayName}
          disabled={removing()}
          onConfirm={() => void remove()}
        >
          <UserMinus class="h-4 w-4" aria-hidden="true" />
        </ConfirmButton>
      </Show>
    </li>
  )
}

function formatExpiry(time: number): string {
  return new Date(time).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
}

function InviteLink(props: { campaign: Campaign }) {
  const { isOwner } = useCampaign()
  const isReadOnly = useReadOnly()
  const invite = () => props.campaign.invite
  const url = () => `${window.location.origin}${invitePath(props.campaign.id, invite().token)}`
  const canRefresh = () => isOwner() && !isReadOnly()
  // Updated when the invite expires, so that a page left open stops offering it even if no renewal arrives
  const [now, setNow] = createSignal(Date.now())
  createEffect(() => {
    const expiresAt = inviteExpiresAt(invite())
    if (expiresAt == null) return
    const delay = expiresAt - Date.now()
    if (delay <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), delay)
    onCleanup(() => clearTimeout(timer))
  })

  const refresh = () => {
    void notifyIfFailed(renewInvite(props.campaign.id, createInvite()), {
      title: "Invite link not refreshed",
      description: "The old invite link still works.",
    })
  }

  return (
    <section data-sem="invite-link" data-test="campaign-invite" aria-labelledby="campaign-invite-heading" class="space-y-3">
      <h2 id="campaign-invite-heading" class="font-semibold">Invite Link</h2>
      <Show
        when={!inviteExpired(invite(), Math.max(now(), Date.now()))}
        fallback={<p data-test="campaign-invite-renewing" class="text-sm text-muted-foreground">The invite link has expired. A new one is made once a player opens the campaign online.</p>}
      >
        <p class="text-sm text-muted-foreground">
          Anyone signed in with this link can join, up to {CAMPAIGN_MAX_MEMBERS} players. It lasts {CAMPAIGN_INVITE_DAYS} days, and a new one is made when it expires.
          <Show when={canRefresh()}> If it has been shared too widely, refresh it: the old link stops working, and players who have joined stay.</Show>
        </p>
        <ShareLink
          data-test="campaign-invite-url"
          url={url()}
          label="Invite link"
          copyLabel="Copy invite link"
          qrAlt="QR code for the invite link"
        />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Show when={inviteExpiresAt(invite())}>
            {(expiresAt) => <p data-test="campaign-invite-expiry" class="text-sm text-muted-foreground">Expires {formatExpiry(expiresAt())}</p>}
          </Show>
          <Show when={canRefresh()}>
            <ConfirmButton data-test="campaign-invite-refresh" variant="outline" size="sm" verb="Refresh" subject="invite link" class="ml-auto" onConfirm={refresh}>
              <RefreshCw class="h-4 w-4" aria-hidden="true" />
              Refresh link
            </ConfirmButton>
          </Show>
        </div>
      </Show>
    </section>
  )
}

/** The campaign's members, and the link that invites more. */
export function PlayersModule() {
  const campaign = useLoadedCampaign()

  return (
    <Card data-sem="players-module" data-test="players-module">
      <CardHeader>
        <CardTitle class="flex items-center gap-2">
          <Users class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          Players
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">
        <ul class="divide-y">
          <For each={sortedMembers(campaign())}>
            {([userId, member]) => <MemberRow campaign={campaign()} userId={userId} member={member} />}
          </For>
        </ul>
        <InviteLink campaign={campaign()} />
      </CardContent>
    </Card>
  )
}
