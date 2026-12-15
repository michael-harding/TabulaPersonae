import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import Crown from "lucide-solid/icons/crown"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import RefreshCw from "lucide-solid/icons/refresh-cw"
import Trash2 from "lucide-solid/icons/trash-2"
import UserMinus from "lucide-solid/icons/user-minus"
import Users from "lucide-solid/icons/users"

import { useAuth } from "@/lib/auth-context"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { removeMemberAsOwner } from "@/lib/campaign-membership"
import {
  CAMPAIGN_INVITE_DAYS,
  CAMPAIGN_MAX_MEMBERS,
  CAMPAIGN_MAX_PLAYERS,
  createCampaignPlayer,
  createInvite,
  inviteExpired,
  inviteExpiresAt,
  invitePath,
  nextOrder,
  sortedEntries,
  type Campaign,
  type CampaignMember,
  type CampaignPlayer,
  type PlayerContact,
} from "@/lib/campaign-types"
import { useReadOnly } from "@/lib/read-only-context"
import { notifyIfFailed } from "@/lib/save-feedback"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import { renewInvite, type CampaignChange } from "@/network/campaign-storage"
import { ShareLink } from "@/components/share-link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Tooltip } from "@/components/ui/tooltip"

import { PlayerEditModal, type PlayerFields } from "./player-edit-modal"

/** The owner first, then the others in the order they joined. */
export function sortedMembers(campaign: Campaign): [string, CampaignMember][] {
  return Object.entries(campaign.members).sort(([idA, a], [idB, b]) =>
    Number(idB === campaign.ownerId) - Number(idA === campaign.ownerId)
      || (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity)
      || a.displayName.localeCompare(b.displayName))
}

function ContactList(props: { contacts: PlayerContact[]; "data-test": string }) {
  return (
    <Show when={props.contacts.length > 0}>
      <dl data-test={props["data-test"]} class="grid grid-cols-[auto_1fr] gap-x-2 text-sm">
        <For each={props.contacts}>
          {(contact) => (
            <>
              <dt class="text-muted-foreground">{contact.label}</dt>
              <dd class="min-w-0 break-words">{contact.value}</dd>
            </>
          )}
        </For>
      </dl>
    </Show>
  )
}

function Pronouns(props: { pronouns: string; "data-test": string }) {
  return (
    <Show when={props.pronouns}>
      <span data-test={props["data-test"]} class="shrink-0 text-sm text-muted-foreground">({props.pronouns})</span>
    </Show>
  )
}

function EditButton(props: { "data-test": string; label: string; tooltip: string; onClick: () => void }) {
  return (
    <Tooltip content={props.tooltip}>
      <button
        type="button"
        data-test={props["data-test"]}
        aria-label={props.label}
        onClick={() => props.onClick()}
        class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
      >
        <Pencil class="h-4 w-4" aria-hidden="true" />
      </button>
    </Tooltip>
  )
}

function MemberRow(props: { campaign: Campaign; userId: string; member: CampaignMember; onEditContacts: () => void }) {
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
    <li data-sem="member-row" data-test={`campaign-member-${props.userId}`} class="space-y-1 py-1">
      <div class="flex min-h-11 items-center gap-2">
        <span class="flex min-w-0 flex-1 items-baseline gap-1">
          <span class="truncate">{props.member.displayName}</span>
          <Pronouns data-test={`campaign-member-pronouns-${props.userId}`} pronouns={props.member.pronouns} />
        </span>
        <Show when={isSelf()}>
          <Chip variant="secondary" class="text-xs">You</Chip>
        </Show>
        <Show when={isTheOwner()}>
          <Chip variant="secondary" class="flex items-center gap-1 text-xs">
            <Crown class="h-3 w-3" aria-hidden="true" />
            Owner
          </Chip>
        </Show>
        <Show when={isSelf() && !isReadOnly()}>
          <EditButton
            data-test={`campaign-member-edit-${props.userId}`}
            label="Edit your contacts"
            tooltip="Edit your contacts"
            onClick={props.onEditContacts}
          />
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
      </div>
      <ContactList data-test={`campaign-member-contacts-${props.userId}`} contacts={props.member.contacts} />
    </li>
  )
}

function PlayerRow(props: { player: CampaignPlayer; onEdit: () => void; onDelete: () => void }) {
  const isReadOnly = useReadOnly()
  const subject = () => props.player.name || "player"

  return (
    <li data-sem="player-row" data-test={`campaign-player-${props.player.id}`} class="space-y-1 py-1">
      <div class="flex min-h-11 items-center gap-2">
        <span class="flex min-w-0 flex-1 items-baseline gap-1">
          <span class="truncate">{props.player.name}</span>
          <Pronouns data-test={`campaign-player-pronouns-${props.player.id}`} pronouns={props.player.pronouns} />
        </span>
        <Chip variant="secondary" class="text-xs">No account</Chip>
        <Show when={!isReadOnly()}>
          <EditButton data-test={`campaign-player-edit-${props.player.id}`} label={`Edit ${subject()}`} tooltip="Edit player" onClick={props.onEdit} />
          <Tooltip content="Delete player">
            <ConfirmButton
              data-test={`campaign-player-delete-${props.player.id}`}
              verb="Delete"
              subject={subject()}
              variant="ghostDestructive"
              size="bareIcon"
              onConfirm={() => props.onDelete()}
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </ConfirmButton>
          </Tooltip>
        </Show>
      </div>
      <ContactList data-test={`campaign-player-contacts-${props.player.id}`} contacts={props.player.contacts} />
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

const sameContacts = (a: PlayerContact[], b: PlayerContact[]) => JSON.stringify(a) === JSON.stringify(b)

/** The campaign's members and players without an account, and the link that invites more. */
export function PlayersModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const { user } = useAuth()
  const isReadOnly = useReadOnly()
  const players = () => sortedEntries(campaign().players)
  const full = () => players().length >= CAMPAIGN_MAX_PLAYERS
  // null: the modal is closed. A player's id is null while adding one.
  const [editing, setEditing] = createSignal<
    | { kind: "member"; fields: PlayerFields }
    | { kind: "player"; id: string | null; fields: PlayerFields }
    | null
  >(null)

  const openAdd = () => setEditing({ kind: "player", id: null, fields: { name: "", pronouns: "", contacts: [] } })
  const openEditPlayer = (player: CampaignPlayer) =>
    setEditing({ kind: "player", id: player.id, fields: { name: player.name, pronouns: player.pronouns, contacts: player.contacts } })
  const openEditContacts = (member: CampaignMember) =>
    setEditing({ kind: "member", fields: { name: member.displayName, pronouns: member.pronouns, contacts: member.contacts } })

  const save = (fields: PlayerFields) => {
    const current = editing()
    const uid = user()?.uid
    setEditing(null)
    if (current == null) return
    if (current.kind === "member") {
      if (uid != null && !sameContacts(fields.contacts, current.fields.contacts)) {
        void update([{ path: ["members", uid, "contacts"], value: fields.contacts }])
      }
      return
    }
    if (current.id != null && campaign().players[current.id] != null) {
      // Only what the form changed, so that another member's change to the rest since it opened is kept
      const id = current.id
      const changes: CampaignChange[] = [
        ...(fields.name === current.fields.name ? [] : [{ path: ["players", id, "name"], value: fields.name }]),
        ...(fields.pronouns === current.fields.pronouns ? [] : [{ path: ["players", id, "pronouns"], value: fields.pronouns }]),
        ...(sameContacts(fields.contacts, current.fields.contacts) ? [] : [{ path: ["players", id, "contacts"], value: fields.contacts }]),
      ]
      if (changes.length > 0) void update(changes)
      return
    }
    const player = createCampaignPlayer(nextOrder(campaign().players), fields)
    void update([{ path: ["players", player.id], value: player }])
  }

  return (
    <Card data-sem="players-module" data-test="players-module">
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            <Users class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Players
          </span>
          <Show when={!isReadOnly()}>
            <Button data-test="players-add" variant="outline" size="sm" class="gap-1" disabled={full()} onClick={openAdd}>
              <Plus class="h-3 w-3" aria-hidden="true" />
              Add Player
            </Button>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">
        <Show when={full() && !isReadOnly()}>
          <p data-test="players-full" class="text-sm text-muted-foreground">
            A campaign can have up to {CAMPAIGN_MAX_PLAYERS} players without an account.
          </p>
        </Show>
        <ul class="divide-y">
          <For each={sortedMembers(campaign())}>
            {([userId, member]) => (
              <MemberRow campaign={campaign()} userId={userId} member={member} onEditContacts={() => openEditContacts(member)} />
            )}
          </For>
          <For each={players()}>
            {(player) => (
              <PlayerRow
                player={player}
                onEdit={() => openEditPlayer(player)}
                onDelete={() => void update([{ path: ["players", player.id], remove: true }])}
              />
            )}
          </For>
        </ul>
        <InviteLink campaign={campaign()} />
      </CardContent>
      <PlayerEditModal player={editing()} onSave={save} onCancel={() => setEditing(null)} />
    </Card>
  )
}
