import { createEffect, createMemo, createSignal, For, Match, on, onCleanup, Show, Switch } from "solid-js"
import { A, useNavigate } from "@solidjs/router"
import Eye from "lucide-solid/icons/eye"
import EyeOff from "lucide-solid/icons/eye-off"
import LogIn from "lucide-solid/icons/log-in"
import MapIcon from "lucide-solid/icons/map"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import UserPlus from "lucide-solid/icons/user-plus"

import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { useHiddenCampaigns } from "@/hooks/use-hidden-campaigns"
import { useMyCampaigns } from "@/hooks/use-my-campaigns"
import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import {
  CAMPAIGN_NAME_MAX_LENGTH,
  createDefaultCampaign,
  invitePath,
  parseInviteLink,
  type Campaign,
} from "@/lib/campaign-types"
import { deleteOwnCampaign } from "@/lib/campaign-membership"
import { notifyIfFailed } from "@/lib/save-feedback"
import { sheetColorAttributes } from "@/lib/sheet-color"
import { cn, HOVER_ACCENT } from "@/lib/utils"
import { createCampaign } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { VERIFY_EMAIL_MESSAGE } from "@/components/email-verification-notice"

import { MemberNameField, useMemberName } from "./member-name-field"

const NAME_FIELD_ID = "new-campaign-name"
const INVITE_FIELD_ID = "join-campaign-invite"

/** The signed-in user's campaigns, by name. */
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
    requiredText(INVITE_FIELD_ID, "Invite link", invite())
      ?? (parseInviteLink(invite()) == null ? { fieldId: INVITE_FIELD_ID, message: "Enter the whole invite link you were given" } : undefined),
  ])
  createEffect(on(() => props.open, (open) => {
    if (!open) return
    setInvite("")
    validation.reset()
  }))

  const open = (event: Event) => {
    event.preventDefault()
    const link = parseInviteLink(invite())
    if (!validation.validate() || link == null) return
    props.onOpenChange(false)
    navigate(invitePath(link.campaignId, link.token))
  }

  return (
    <Modal open={props.open} onOpenChange={props.onOpenChange}>
      <ModalContent data-test="join-campaign-dialog">
        <ModalHeader>
          <ModalTitle>Join Campaign</ModalTitle>
          <ModalDescription>Ask a player in the campaign for its invite link.</ModalDescription>
        </ModalHeader>
        <form class="space-y-4" onSubmit={open} noValidate>
          <FormErrorSummary validation={validation} />
          <div class="space-y-2">
            <Label for={INVITE_FIELD_ID} required>Invite link</Label>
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

interface CampaignCardProps {
  campaign: Campaign
  hidden: boolean
  onHiddenChange: (hidden: boolean) => void
  visibilityToggleRef: (element: HTMLButtonElement) => void
}

function CampaignCard(props: CampaignCardProps) {
  const { user } = useAuth()
  const online = useOnline()
  const isOwner = () => props.campaign.ownerId === user()?.uid
  const playerCount = () => props.campaign.memberIds.length
  const subject = () => props.campaign.name || "campaign"

  return (
    <Card data-sem="campaign-card" data-test={`campaign-card-${props.campaign.id}`} class="group relative flex text-left" {...sheetColorAttributes(props.campaign.sheetColor)}>
      {/* 44×44 buttons, whose hit areas don't reach past them onto the card's link (ACCESSIBILITY.md §13) */}
      <div class="absolute top-2 right-2 z-10 flex gap-2">
        <Button
          ref={props.visibilityToggleRef}
          data-test={`campaign-visibility-button-${props.campaign.id}`}
          variant="ghost"
          size="icon"
          class="border border-transparent hover:border-input"
          aria-label={`${props.hidden ? "Show" : "Hide"} ${subject()}`}
          onClick={() => props.onHiddenChange(!props.hidden)}
        >
          <Show when={props.hidden} fallback={<EyeOff class="h-4 w-4" aria-hidden="true" />}>
            <Eye class="h-4 w-4" aria-hidden="true" />
          </Show>
        </Button>
        <Show when={isOwner()}>
          <ConfirmButton
            data-test={`delete-campaign-button-${props.campaign.id}`}
            variant="ghost"
            size="icon"
            class="border border-transparent hover:border-input"
            verb="Delete"
            subject={subject()}
            disabled={!online()}
            onConfirm={() => void notifyIfFailed(deleteOwnCampaign(props.campaign.id, user()!.uid), {
              title: "Campaign not deleted",
              description: `${props.campaign.name || "The campaign"} could not be deleted.`,
            })}
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
          </ConfirmButton>
        </Show>
      </div>
      <A href={`/campaign/${props.campaign.id}`} class={cn("group/link flex min-h-24 flex-1 rounded-[calc(var(--radius)-1px)] transition-colors", HOVER_ACCENT)}>
        <div class="w-1/4 shrink-0 self-stretch overflow-hidden rounded-l-[calc(var(--radius)-1px)] bg-muted">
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
        <div class={cn("min-w-0 flex-1 space-y-1 p-4", isOwner() ? "pr-28" : "pr-14")}>
          <h3 class="truncate text-lg font-semibold text-primary group-hover/link:text-accent-foreground">{props.campaign.name || "Unnamed Campaign"}</h3>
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
  const { user, emailVerified, leaveGuestMode } = useAuth()
  const campaigns = useMyCampaigns()
  const { hiddenIds, setHidden } = useHiddenCampaigns()
  const shownCampaigns = createMemo(() => campaigns().filter((campaign) => !hiddenIds().has(campaign.id)))
  const hiddenCampaigns = createMemo(() => campaigns().filter((campaign) => hiddenIds().has(campaign.id)))
  const [hiddenOpen, setHiddenOpen] = createSignal(false)
  const [newOpen, setNewOpen] = createSignal(false)
  const [joinOpen, setJoinOpen] = createSignal(false)

  // A moved card is a new element in the other list, so focus would otherwise be lost with the old one. It
  // follows the card, or goes to the collapsed section the card went into.
  const visibilityToggles = new Map<string, HTMLButtonElement>()
  const registerVisibilityToggle = (campaignId: string) => (element: HTMLButtonElement) => {
    visibilityToggles.set(campaignId, element)
    onCleanup(() => { if (visibilityToggles.get(campaignId) === element) visibilityToggles.delete(campaignId) })
  }
  let hiddenTrigger: HTMLButtonElement | undefined // undefined: no campaign is hidden, so there is no section
  // null: no move is waiting for the list to change
  let pendingMove: { campaignId: string; hidden: boolean } | null = null
  const move = (campaign: Campaign, hidden: boolean) => {
    pendingMove = { campaignId: campaign.id, hidden }
    setHidden(campaign, hidden)
  }
  createEffect(on(hiddenIds, (ids) => {
    if (pendingMove == null || ids.has(pendingMove.campaignId) !== pendingMove.hidden) return
    const campaignId = pendingMove.campaignId
    pendingMove = null
    ;(visibilityToggles.get(campaignId) ?? hiddenTrigger)?.focus()
  }, { defer: true }))

  const card = (campaign: Campaign, hidden: boolean) => (
    <CampaignCard
      campaign={campaign}
      hidden={hidden}
      onHiddenChange={(next) => move(campaign, next)}
      visibilityToggleRef={registerVisibilityToggle(campaign.id)}
    />
  )

  return (
    <section data-sem="campaigns-section" aria-labelledby="campaigns-heading" class="space-y-4 text-left">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="campaigns-heading" class="text-2xl font-semibold text-foreground">Campaigns</h2>
        {/* The rules refuse both until the address is verified; the campaigns already joined stay open */}
        <Show when={user() != null && emailVerified()}>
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
        </Show>
      </div>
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
        <Show when={!emailVerified()}>
          <p data-test="campaigns-unverified" class="text-muted-foreground">{VERIFY_EMAIL_MESSAGE}</p>
        </Show>
        <Switch>
          <Match when={campaigns().length === 0}>
            <p class="text-muted-foreground">You aren't in any campaigns yet.</p>
          </Match>
          <Match when={shownCampaigns().length === 0}>
            <p class="text-muted-foreground">All your campaigns are hidden.</p>
          </Match>
          <Match when={shownCampaigns().length > 0}>
            <div data-test="campaigns-shown" class="space-y-3">
              <For each={shownCampaigns()}>{(campaign) => card(campaign, false)}</For>
            </div>
          </Match>
        </Switch>
        <Show when={hiddenCampaigns().length > 0}>
          <Collapsible open={hiddenOpen()} onOpenChange={setHiddenOpen}>
            <CollapsibleTrigger
              ref={hiddenTrigger}
              data-test="hidden-campaigns-toggle"
              class={cn("flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors", HOVER_ACCENT)}
            >
              <CollapsibleChevron />
              Hidden campaigns ({hiddenCampaigns().length})
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div class="space-y-3 pt-3">
                <For each={hiddenCampaigns()}>{(campaign) => card(campaign, true)}</For>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </Show>
        <NewCampaignModal open={newOpen()} onOpenChange={setNewOpen} />
        <JoinCampaignModal open={joinOpen()} onOpenChange={setJoinOpen} />
      </Show>
    </section>
  )
}
