import { createEffect, createSignal, createUniqueId, Show, type JSX } from "solid-js"
import { A, useNavigate, useParams } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"
import LayoutPanelTop from "lucide-solid/icons/layout-panel-top"
import LogOut from "lucide-solid/icons/log-out"
import Trash2 from "lucide-solid/icons/trash-2"
import UserRound from "lucide-solid/icons/user-round"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { displayNameIssue, requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { useMyCharacters } from "@/hooks/use-my-characters"
import { useNoIndex } from "@/hooks/use-no-index"
import { useOnline } from "@/hooks/use-online"
import { useAuth } from "@/lib/auth-context"
import { CampaignProvider, useCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MODULES } from "@/lib/campaign-module-registry"
import { removeMemberWithCharacters } from "@/lib/campaign-membership"
import { notifyIfFailed } from "@/lib/save-feedback"
import { DISPLAY_NAME_MAX_LENGTH, normalizeDisplayName } from "@/lib/user-profile-types"
import { INLINE_LINK_TARGET } from "@/lib/utils"
import { deleteCampaign, renameMember } from "@/network/campaign-storage"
import { CampaignGate } from "@/components/campaign/campaign-gate"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"
import { TabLayoutEditor } from "@/components/tab-layout-editor"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { FieldError } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const SECTION = "space-y-3 rounded-lg border bg-card p-4"
const HEADING = "flex items-center gap-2 text-lg font-semibold"
const RENAME_FIELD_ID = "campaign-member-name"

function Section(props: { icon: JSX.Element; title: string; "data-test": string; children: JSX.Element }) {
  const headingId = createUniqueId()
  return (
    <section data-sem="campaign-settings-section" data-test={props["data-test"]} aria-labelledby={headingId} class={SECTION}>
      <h2 id={headingId} class={HEADING}>
        {props.icon}
        {props.title}
      </h2>
      {props.children}
    </section>
  )
}

function RenameSelf(props: { campaignId: string; userId: string; current: string }) {
  const online = useOnline()
  const [value, setValue] = createSignal("")
  const [saving, setSaving] = createSignal(false)
  // Also when renamed on another device
  createEffect(() => setValue(props.current))
  const validation = useFormValidation(() => [
    requiredText(RENAME_FIELD_ID, "Your name", value()) ?? displayNameIssue(RENAME_FIELD_ID, value()),
  ])
  const unchanged = () => normalizeDisplayName(value()) === props.current

  const save = async (event: Event) => {
    event.preventDefault()
    const name = normalizeDisplayName(value())
    if (!validation.validate() || name == null) return
    setSaving(true)
    await notifyIfFailed(renameMember(props.campaignId, props.userId, name), {
      title: "Name not changed",
      description: "Your name in this campaign could not be changed.",
    })
    setSaving(false)
  }

  return (
    <form class="space-y-2" onSubmit={save} noValidate>
      <Label for={RENAME_FIELD_ID} required>Your name in this campaign</Label>
      <div class="flex items-start gap-2">
        <Input
          id={RENAME_FIELD_ID}
          data-test="campaign-member-name-input"
          required
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          value={value()}
          onInput={(e) => setValue(e.currentTarget.value)}
          disabled={!online()}
          {...validation.controlProps(RENAME_FIELD_ID)}
        />
        <Button data-test="campaign-member-name-save" type="submit" variant="outline" disabled={!online() || saving() || unchanged()}>
          Save
        </Button>
      </div>
      <FieldError validation={validation} fieldId={RENAME_FIELD_ID} />
    </form>
  )
}

function CampaignSettings() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { campaign, campaignId, isOwner, canEdit, update } = useCampaign()
  const online = useOnline()
  const characters = useMyCharacters()
  const [leaving, setLeaving] = createSignal(false)

  const leave = async () => {
    const c = campaign()
    const uid = user()?.uid
    if (c == null || uid == null) return
    setLeaving(true)
    const left = await notifyIfFailed(removeMemberWithCharacters(c, uid), {
      title: "Campaign not left",
      description: "You could not leave the campaign. Check your connection and try again.",
    })
    setLeaving(false)
    if (left) navigate("/")
  }

  const remove = async () => {
    setLeaving(true)
    const deleted = await notifyIfFailed(deleteCampaign(campaignId()), {
      title: "Campaign not deleted",
      description: "The campaign could not be deleted. Check your connection and try again.",
    })
    setLeaving(false)
    if (deleted) navigate("/")
  }

  return (
    <Show when={campaign()}>
      {(c) => (
        <div data-sem="campaign-settings-route">
          <SidebarMenu characters={characters()} campaignId={campaignId()} class={MENU_BUTTON_FLOATING} />

          <div class="max-w-2xl mx-auto px-4 pt-16 pb-8 md:pt-8 space-y-6">
            <A href={`/campaign/${campaignId()}`} class={`-mx-2 -my-3 inline-flex min-h-11 items-center gap-1 px-2 text-sm ${INLINE_LINK_TARGET}`} data-test="back-to-campaign-link">
              <ChevronLeft class="h-4 w-4" aria-hidden="true" />
              Back to {c().name || "the campaign"}
            </A>

            <div>
              <h1 class="text-2xl font-bold">Campaign Settings</h1>
              <p class="text-sm text-muted-foreground mt-1">{c().name}</p>
            </div>

            <Show when={!online()}>
              <p data-test="campaign-settings-offline" role="status" class="rounded-md bg-yellow-500 px-3 py-2 text-sm text-yellow-950">
                Offline: settings can't be changed until you reconnect.
              </p>
            </Show>

            <Show when={user()?.uid}>
              {(uid) => (
                <Section data-test="campaign-member-name-section" title="Your Name" icon={<UserRound class="h-5 w-5 text-primary" aria-hidden="true" />}>
                  <RenameSelf campaignId={campaignId()} userId={uid()} current={c().members[uid()]?.displayName ?? ""} />
                </Section>
              )}
            </Show>

            <Section data-test="campaign-tabs-section" title="Tabs" icon={<LayoutPanelTop class="h-5 w-5 text-primary" aria-hidden="true" />}>
              <p class="text-sm text-muted-foreground">
                The campaign's tabs, the same for every player. Reorder tabs, or modules within a tab, by dragging their handle or choosing a move from its menu.
              </p>
              <Show when={canEdit()} fallback={<p class="text-sm text-muted-foreground">Reconnect to change the tabs.</p>}>
                <TabLayoutEditor
                  tabs={c().tabConfig.tabs}
                  modules={CAMPAIGN_MODULES}
                  onSave={(tabs) => void update([{ path: ["tabConfig"], value: { tabs } }])}
                />
              </Show>
            </Section>

            <Section
              data-test="campaign-danger-section"
              title={isOwner() ? "Delete Campaign" : "Leave Campaign"}
              icon={isOwner() ? <Trash2 class="h-5 w-5 text-destructive" aria-hidden="true" /> : <LogOut class="h-5 w-5 text-destructive" aria-hidden="true" />}
            >
              <Show
                when={isOwner()}
                fallback={
                  <>
                    <p class="text-sm text-muted-foreground">Your character cards are removed. You can join again with an invite link.</p>
                    <ConfirmButton data-test="leave-campaign-button" variant="outline" verb="Leave" subject="campaign" disabled={!online() || leaving()} onConfirm={() => void leave()}>
                      <LogOut class="h-4 w-4" aria-hidden="true" />
                      Leave Campaign
                    </ConfirmButton>
                  </>
                }
              >
                <p class="text-sm text-muted-foreground">Deletes the campaign and its session notes for every player. This can't be undone.</p>
                <ConfirmButton data-test="delete-campaign-button" variant="outline" verb="Delete" subject="campaign" disabled={!online() || leaving()} onConfirm={() => void remove()}>
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                  Delete Campaign
                </ConfirmButton>
              </Show>
            </Section>
          </div>
        </div>
      )}
    </Show>
  )
}

function CampaignTitle() {
  const { campaign } = useCampaign()
  useDocumentTitle(() => (campaign() ? `${campaign()!.name} Settings` : null))
  return null
}

export default function CampaignSettingsRoute() {
  const params = useParams()
  useNoIndex()
  return (
    <CampaignProvider campaignId={params.id ?? ""}>
      <CampaignTitle />
      <CampaignGate>
        <CampaignSettings />
      </CampaignGate>
    </CampaignProvider>
  )
}
