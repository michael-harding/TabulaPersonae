import { createEffect, createSignal, For, on, onCleanup, Show } from "solid-js"
import { A, useNavigate } from "@solidjs/router"
import LogIn from "lucide-solid/icons/log-in"
import MapIcon from "lucide-solid/icons/map"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import UserPlus from "lucide-solid/icons/user-plus"

import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import {
  CAMPAIGN_NAME_MAX_LENGTH,
  campaignIdFromInvite,
  createDefaultCampaign,
  type Campaign,
} from "@/lib/campaign-types"
import { notifyIfFailed } from "@/lib/save-feedback"
import { cn, HOVER_ACCENT } from "@/lib/utils"
import { createCampaign, deleteCampaign, subscribeToMyCampaigns } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"

import { MemberNameField, useMemberName } from "./member-name-field"

const NAME_FIELD_ID = "new-campaign-name"
const INVITE_FIELD_ID = "join-campaign-invite"

/** The signed-in user's campaigns, by name. */
function useMyCampaigns() {
  const { user } = useAuth()
  const [campaigns, setCampaigns] = createSignal<Campaign[]>([])
  createEffect(() => {
    const uid = user()?.uid
    setCampaigns([])
    if (uid == null) return
    onCleanup(subscribeToMyCampaigns(uid, (list) =>
      setCampaigns(list.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))))
  })
  return campaigns
}

function NewCampaignModal(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const memberName = useMemberName()
  const [name, setName] = createSignal("")
  const validation = useFormValidation(() => [
    memberName.issue(),
    requiredText(NAME_FIELD_ID, "Campaign Name", name()),
  ])
  createEffect(on(() => props.open, (open) => {
    if (!open) return
    setName("")
    validation.reset()
  }))

  const create = (event: Event) => {
    event.preventDefault()
    const uid = user()?.uid
    const displayName = memberName.name()
    if (!validation.validate() || uid == null || displayName == null) return
    memberName.remember()
    const campaign = { ...createDefaultCampaign(uid, displayName), name: name().trim() }
    // Not awaited: offline, it settles only once the server has answered
    void notifyIfFailed(createCampaign(campaign), { title: "Campaign not saved", description: "The new campaign could not be saved." })
    props.onOpenChange(false)
    navigate(`/campaign/${campaign.id}`)
  }

  return (
    <Modal open={props.open} onOpenChange={props.onOpenChange}>
      <ModalContent data-test="new-campaign-dialog">
        <ModalHeader>
          <ModalTitle>New Campaign</ModalTitle>
          <ModalDescription>Only the players you invite can see it.</ModalDescription>
        </ModalHeader>
        <form class="space-y-4" onSubmit={create} noValidate>
          <FormErrorSummary validation={validation} />
          <MemberNameField memberName={memberName} validation={validation} />
          <div class="space-y-2">
            <Label for={NAME_FIELD_ID} required>Campaign Name</Label>
            <Input
              id={NAME_FIELD_ID}
              data-test="new-campaign-name-input"
              required
              maxLength={CAMPAIGN_NAME_MAX_LENGTH}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
              {...validation.controlProps(NAME_FIELD_ID)}
            />
            <FieldError validation={validation} fieldId={NAME_FIELD_ID} />
          </div>
          <ModalFooter>
            <Button data-test="new-campaign-cancel" type="button" variant="outline" onClick={() => props.onOpenChange(false)}>Cancel</Button>
            <Button data-test="new-campaign-create" type="submit" disabled={!memberName.ready()}>Create Campaign</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

function JoinCampaignModal(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const [invite, setInvite] = createSignal("")
  const validation = useFormValidation(() => [
    requiredText(INVITE_FIELD_ID, "Invite link or campaign ID", invite())
      ?? (campaignIdFromInvite(invite()) == null ? { fieldId: INVITE_FIELD_ID, message: "Enter the invite link or campaign ID you were given" } : undefined),
  ])
  createEffect(on(() => props.open, (open) => {
    if (!open) return
    setInvite("")
    validation.reset()
  }))

  const open = (event: Event) => {
    event.preventDefault()
    const id = campaignIdFromInvite(invite())
    if (!validation.validate() || id == null) return
    props.onOpenChange(false)
    navigate(`/campaign/${id}`)
  }

  return (
    <Modal open={props.open} onOpenChange={props.onOpenChange}>
      <ModalContent data-test="join-campaign-dialog">
        <ModalHeader>
          <ModalTitle>Join Campaign</ModalTitle>
          <ModalDescription>Ask a player in the campaign for its invite link or ID.</ModalDescription>
        </ModalHeader>
        <form class="space-y-4" onSubmit={open} noValidate>
          <FormErrorSummary validation={validation} />
          <div class="space-y-2">
            <Label for={INVITE_FIELD_ID} required>Invite link or campaign ID</Label>
            <Input
              id={INVITE_FIELD_ID}
              data-test="join-campaign-invite-input"
              required
              value={invite()}
              onInput={(e) => setInvite(e.currentTarget.value)}
              {...validation.controlProps(INVITE_FIELD_ID)}
            />
            <FieldError validation={validation} fieldId={INVITE_FIELD_ID} />
          </div>
          <ModalFooter>
            <Button data-test="join-campaign-cancel" type="button" variant="outline" onClick={() => props.onOpenChange(false)}>Cancel</Button>
            <Button data-test="join-campaign-continue" type="submit">Continue</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

function CampaignCard(props: { campaign: Campaign }) {
  const { user } = useAuth()
  const online = useOnline()
  const isOwner = () => props.campaign.ownerId === user()?.uid
  const playerCount = () => props.campaign.memberIds.length

  return (
    <Card data-test={`campaign-card-${props.campaign.id}`} class="group relative flex overflow-hidden text-left">
      <Show when={isOwner()}>
        <ConfirmButton
          data-test={`delete-campaign-button-${props.campaign.id}`}
          variant="ghost"
          size="sm"
          verb="Delete"
          subject={props.campaign.name || "campaign"}
          class="absolute top-2 right-2 z-10"
          disabled={!online()}
          onConfirm={() => void notifyIfFailed(deleteCampaign(props.campaign.id), {
            title: "Campaign not deleted",
            description: `${props.campaign.name || "The campaign"} could not be deleted.`,
          })}
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </ConfirmButton>
      </Show>
      <A href={`/campaign/${props.campaign.id}`} class={cn("group/link flex min-h-24 flex-1 transition-colors", HOVER_ACCENT)}>
        <div class="w-1/4 shrink-0 self-stretch overflow-hidden bg-muted">
          <ExternalImage
            data-test={`campaign-card-image-${props.campaign.id}`}
            src={props.campaign.highlightImageUrl}
            alt=""
            class="h-full w-full object-cover"
            loading="lazy"
            fallback={
              <div class="flex h-full w-full items-center justify-center">
                <MapIcon class="h-8 w-8 text-primary" aria-hidden="true" />
              </div>
            }
          />
        </div>
        <div class="min-w-0 flex-1 space-y-1 p-4 pr-12">
          <h3 class="truncate text-lg font-semibold text-primary">{props.campaign.name || "Unnamed Campaign"}</h3>
          <p class="text-sm text-muted-foreground group-hover/link:text-accent-foreground">
            {playerCount() === 1 ? "1 player" : `${playerCount()} players`} · {isOwner() ? "Owner" : "Player"}
          </p>
        </div>
      </A>
    </Card>
  )
}

/** The Home page's campaigns, with ways to create and join them. */
export function CampaignsSection() {
  const { user, leaveGuestMode } = useAuth()
  const campaigns = useMyCampaigns()
  const [newOpen, setNewOpen] = createSignal(false)
  const [joinOpen, setJoinOpen] = createSignal(false)

  return (
    <section data-sem="campaigns-section" aria-labelledby="campaigns-heading" class="space-y-4 text-left">
      <h2 id="campaigns-heading" class="text-2xl font-semibold text-foreground">Campaigns</h2>
      <Show
        when={user() != null}
        fallback={
          <div class="flex flex-wrap items-center gap-3">
            <p class="text-muted-foreground">Sign in to create or join campaigns with other players.</p>
            <Button data-test="campaigns-sign-in-button" variant="outline" class="gap-2" onClick={() => leaveGuestMode("/")}>
              <LogIn class="h-4 w-4" aria-hidden="true" />
              Sign in
            </Button>
          </div>
        }
      >
        <Show when={campaigns().length > 0} fallback={<p class="text-muted-foreground">You aren't in any campaigns yet.</p>}>
          <div class="space-y-3">
            <For each={campaigns()}>{(campaign) => <CampaignCard campaign={campaign} />}</For>
          </div>
        </Show>
        <div class="flex flex-wrap gap-2">
          <Button data-test="new-campaign-button" variant="outline" class="gap-2 bg-transparent" onClick={() => setNewOpen(true)}>
            <Plus class="h-4 w-4" aria-hidden="true" />
            New Campaign
          </Button>
          <Button data-test="join-campaign-open-button" variant="outline" class="gap-2 bg-transparent" onClick={() => setJoinOpen(true)}>
            <UserPlus class="h-4 w-4" aria-hidden="true" />
            Join Campaign
          </Button>
        </div>
        <NewCampaignModal open={newOpen()} onOpenChange={setNewOpen} />
        <JoinCampaignModal open={joinOpen()} onOpenChange={setJoinOpen} />
      </Show>
    </section>
  )
}
