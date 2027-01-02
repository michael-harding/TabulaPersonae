import { createSignal, Show } from "solid-js"
import { A, useNavigate, useParams } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"
import LayoutPanelTop from "lucide-solid/icons/layout-panel-top"
import LogOut from "lucide-solid/icons/log-out"
import Palette from "lucide-solid/icons/palette"
import Pencil from "lucide-solid/icons/pencil"
import MapIcon from "lucide-solid/icons/map"
import Share2 from "lucide-solid/icons/share-2"
import Trash2 from "lucide-solid/icons/trash-2"

import { useAutosave } from "@/hooks/use-autosave"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { useMyCharacters } from "@/hooks/use-my-characters"
import { useNoIndex } from "@/hooks/use-no-index"
import { useOnline } from "@/hooks/use-online"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { useAuth } from "@/lib/auth-context"
import { CampaignProvider, useCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MODULES } from "@/lib/campaign-module-registry"
import { deleteOwnCampaign, leaveCampaign } from "@/lib/campaign-membership"
import { CAMPAIGN_NAME_MAX_LENGTH, publicCampaignPath } from "@/lib/campaign-types"
import { notifyIfFailed } from "@/lib/save-feedback"
import { INLINE_LINK_TARGET, TEXT_LINK } from "@/lib/utils"
import { setCampaignPublic } from "@/network/campaign-storage"
import { CampaignGate } from "@/components/campaign/campaign-gate"
import { NewerAppBanner } from "@/components/campaign/newer-app-banner"
import { PageHeader } from "@/components/page-header"
import SettingsSection, { SETTINGS_SECTION_ICON } from "@/components/settings-section"
import { SidebarMenu } from "@/components/sidebar-menu"
import { SheetColorFields } from "@/components/sheet-color-fields"
import { PublicSharingSwitch } from "@/components/public-sharing-switch"
import { ShareLink } from "@/components/share-link"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"
import { TabLayoutEditor } from "@/components/tab-layout-editor"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

// Dragging a colour picker changes its colour many times a second, each a write to the document every member is
// listening to
const COLOR_WRITE_DELAY_MS = 400

/** A campaign colour: shown here as soon as it is picked, and written once it settles. */
function useColorDraft(saved: () => string | undefined, write: (color: string) => Promise<boolean>) {
  const [draft, setDraft] = createSignal<string | null>(null) // null: nothing waiting to be written
  const autosave = useAutosave({
    delayMs: COLOR_WRITE_DELAY_MS,
    save: async () => {
      const color = draft()
      if (color == null) return true
      const written = await write(color)
      if (draft() === color) setDraft(null)
      return written
    },
  })
  return {
    // Empty: the theme's own, as stored
    value: () => draft() ?? saved(),
    set: (color: string | undefined) => {
      setDraft(color ?? "")
      autosave.schedule()
    },
  }
}

const NAME_FIELD_ID = "campaign-settings-name"

function CampaignNameForm(props: { name: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = createSignal<string | null>(null) // null: showing the saved name, which can change meanwhile
  const value = () => draft() ?? props.name
  const validation = useFormValidation(() => [requiredText(NAME_FIELD_ID, "Campaign Name", value())])

  const rename = (event: Event) => {
    event.preventDefault()
    if (!validation.validate()) return
    const name = value().trim()
    setDraft(null)
    if (name !== props.name) props.onRename(name)
  }

  return (
    <form data-sem="campaign-name-form" class="space-y-2" onSubmit={rename} noValidate>
      <FormErrorSummary validation={validation} />
      <Label for={NAME_FIELD_ID} required>Campaign Name</Label>
      <div class="flex gap-2">
        <Input
          id={NAME_FIELD_ID}
          data-test="campaign-settings-name-input"
          required
          maxLength={CAMPAIGN_NAME_MAX_LENGTH}
          value={value()}
          onInput={(e) => setDraft(e.currentTarget.value)}
          {...validation.controlProps(NAME_FIELD_ID)}
        />
        <Button data-test="campaign-settings-rename-button" type="submit" disabled={value().trim() === props.name}>Rename</Button>
      </div>
      <FieldError validation={validation} fieldId={NAME_FIELD_ID} />
    </form>
  )
}

/** Why a setting can't be changed, for a player who could change it otherwise. */
function LockedNotice(props: { action: string; fromNewerApp: boolean }) {
  return (
    <p class="text-sm text-muted-foreground">
      {props.fromNewerApp ? `Refresh to update the app and ${props.action}.` : `Reconnect to ${props.action}.`}
    </p>
  )
}

function CampaignSettings() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { campaign, campaignId, isOwner, canEdit, fromNewerApp, update } = useCampaign()
  const online = useOnline()
  const characters = useMyCharacters()
  const [leaving, setLeaving] = createSignal(false)
  const sheetColor = useColorDraft(() => campaign()?.sheetColor, (color) => update([{ path: ["sheetColor"], value: color }]))
  const sheetBackground = useColorDraft(() => campaign()?.sheetBackground, (color) => update([{ path: ["sheetBackground"], value: color }]))
  useSheetColor(sheetColor.value)
  useSheetBackground(sheetBackground.value)

  const leave = async () => {
    const c = campaign()
    const uid = user()?.uid
    if (c == null || uid == null) return
    setLeaving(true)
    const left = await notifyIfFailed(leaveCampaign(c, uid), {
      title: "Campaign not left",
      description: "You could not leave the campaign. Check your connection and try again.",
    })
    setLeaving(false)
    if (left) navigate("/")
  }

  const share = (isPublic: boolean) => {
    const c = campaign()
    if (c == null) return
    void notifyIfFailed(setCampaignPublic(c, isPublic), {
      title: "Sharing not changed",
      description: "The campaign's sharing could not be changed. Check your connection and try again.",
    })
  }

  const remove = async () => {
    const uid = user()?.uid
    if (uid == null) return
    setLeaving(true)
    const deleted = await notifyIfFailed(deleteOwnCampaign(campaignId(), uid), {
      title: "Campaign not deleted",
      description: "The campaign could not be deleted. Check your connection and try again.",
    })
    setLeaving(false)
    if (deleted) navigate("/")
  }

  return (
    <Show when={campaign()}>
      {(c) => (
        <div data-sem="campaign-settings-route" class="px-1">
          <SidebarMenu characters={characters()} campaignId={campaignId()} class={MENU_BUTTON_FLOATING} />

          <div class="max-w-4xl mx-auto pb-8 space-y-6">
            <PageHeader
              class="px-3 md:px-0 min-[1600px]:pt-8"
              emblem={<MapIcon data-test="campaign-settings-emblem" class="text-primary" strokeWidth={1} aria-hidden="true" />}
            >
              <div class="space-y-6">
                <A href={`/campaign/${campaignId()}`} class={`-mx-2 -my-3 gap-1 px-2 text-sm ${INLINE_LINK_TARGET} ${TEXT_LINK}`} data-test="back-to-campaign-link">
                  <ChevronLeft class="h-4 w-4" aria-hidden="true" />
                  Back to {c().name || "the campaign"}
                </A>
                <div>
                  <h1 class="text-2xl font-bold">Campaign Settings</h1>
                  <p class="text-sm text-muted-foreground mt-1">{c().name}</p>
                </div>
              </div>
            </PageHeader>

            <Show when={!online()}>
              <p data-test="campaign-settings-offline" role="status" class="rounded-md bg-yellow-500 px-3 py-2 text-sm text-yellow-950">
                Offline: settings can't be changed until you reconnect.
              </p>
            </Show>
            <NewerAppBanner class="rounded-md px-3 py-2" />

            <SettingsSection data-test="campaign-name-section" title="Name" icon={<Pencil class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
              <p class="text-sm text-muted-foreground">The campaign's name, the same for every player.</p>
              <Show when={canEdit()} fallback={<LockedNotice action="rename the campaign" fromNewerApp={fromNewerApp()} />}>
                <CampaignNameForm name={c().name} onRename={(name) => void update([{ path: ["name"], value: name }])} />
              </Show>
            </SettingsSection>

            <SettingsSection data-test="campaign-tabs-section" title="Tabs" icon={<LayoutPanelTop class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
              <p class="text-sm text-muted-foreground">
                The campaign's tabs, the same for every player. Reorder tabs, or modules within a tab, by dragging their handle or choosing a move from its menu.
              </p>
              <Show when={canEdit()} fallback={<LockedNotice action="change the tabs" fromNewerApp={fromNewerApp()} />}>
                <TabLayoutEditor
                  tabs={c().tabConfig.tabs}
                  modules={CAMPAIGN_MODULES}
                  onSave={(tabs) => void update([{ path: ["tabConfig"], value: { tabs } }])}
                />
              </Show>
            </SettingsSection>

            <SettingsSection data-test="campaign-colors-section" title="Colors" icon={<Palette class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
              <p class="text-sm text-muted-foreground">The campaign's colors, the same for every player.</p>
              <Show when={canEdit()} fallback={<LockedNotice action="change the colors" fromNewerApp={fromNewerApp()} />}>
                <SheetColorFields
                  colorLabel="Campaign Color"
                  color={sheetColor.value()}
                  background={sheetBackground.value()}
                  surface="card"
                  onColorChange={sheetColor.set}
                  onBackgroundChange={sheetBackground.set}
                />
              </Show>
            </SettingsSection>

            <SettingsSection data-test="campaign-sharing-section" title="Public Sharing" icon={<Share2 class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
              <p class="text-sm text-muted-foreground">
                Anyone with the link can read the campaign without an account, session notes included. The Players module, with the players' names and the invite link, is left out.
              </p>
              <Show when={isOwner()} fallback={<p class="text-sm text-muted-foreground">Only the campaign's owner can change this.</p>}>
                <Show when={canEdit()} fallback={<LockedNotice action="change sharing" fromNewerApp={fromNewerApp()} />}>
                  <PublicSharingSwitch id="campaign-share-switch" isPublic={c().isPublic} onChange={share} unverifiedTestId="campaign-sharing-unverified" />
                </Show>
              </Show>
              <Show when={c().isPublic}>
                <ShareLink
                  data-test="campaign-share-url"
                  url={`${window.location.origin}${publicCampaignPath(campaignId())}`}
                  label="Public campaign URL"
                  copyLabel="Copy public campaign link"
                  qrAlt="QR code for the public campaign link"
                />
              </Show>
            </SettingsSection>

            <SettingsSection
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
            </SettingsSection>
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
