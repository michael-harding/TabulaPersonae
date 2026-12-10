import { Show, createUniqueId } from "solid-js"
import Settings2 from "lucide-solid/icons/settings-2"
import Share2 from "lucide-solid/icons/share-2"

import type { Character } from "@/lib/character-types"
import { Label } from "@/components/ui/label"
import { SwitchButton } from "@/components/ui/switch-button"
import { ShareLink } from "@/components/share-link"
import { SheetColorFields } from "@/components/sheet-color-fields"
import { useAuth } from "@/lib/auth-context"

interface SettingsSectionProps {
  character: Character
  onUpdate: (character: Character) => void
}

const SECTION = "flex flex-col gap-3 border-t px-4 py-4"
export const SIDEBAR_HEADING = "flex items-center gap-2 text-sm font-semibold"

export function SheetSettingsSection(props: SettingsSectionProps) {
  const headingId = createUniqueId()
  const edition = () => props.character.edition ?? "2024"

  return (
    <section data-sem="sheet-settings-section" aria-labelledby={headingId} class={SECTION}>
      <h3 id={headingId} class={SIDEBAR_HEADING}>
        <Settings2 class="h-4 w-4 text-primary" aria-hidden="true" />
        Sheet Settings
      </h3>

      <div class="flex items-center gap-3">
        <Label class="text-sm font-medium whitespace-nowrap">Edition</Label>
        <SwitchButton
          optionA="2014"
          optionB="2024"
          value={edition()}
          onChange={(v) => props.onUpdate({ ...props.character, edition: v as "2014" | "2024" })}
          id="sheet-settings-edition-switch"
        />
      </div>

      <SheetColorFields
        colorLabel="Sheet Color"
        color={props.character.sheetColor}
        background={props.character.sheetBackground}
        onColorChange={(sheetColor) => props.onUpdate({ ...props.character, sheetColor })}
        onBackgroundChange={(sheetBackground) => props.onUpdate({ ...props.character, sheetBackground })}
      />
    </section>
  )
}

/** A shared sheet is read from the account's database, so a guest has nothing to share. */
export function SharingSection(props: SettingsSectionProps) {
  const { user } = useAuth()
  return (
    <Show when={user() != null}>
      <SharingContent {...props} />
    </Show>
  )
}

// Split out so the share-link QR resource is only set up for a signed-in user
function SharingContent(props: SettingsSectionProps) {
  const headingId = createUniqueId()
  const shareUrl = () => (props.character.isPublic ? `${window.location.origin}/share/${props.character.id}` : null)

  return (
    <section data-sem="sharing-section" aria-labelledby={headingId} class={SECTION}>
      <h3 id={headingId} class={SIDEBAR_HEADING}>
        <Share2 class="h-4 w-4 text-primary" aria-hidden="true" />
        Sheet Sharing
      </h3>
      <div class="flex items-center gap-3">
        <Label class="text-sm whitespace-nowrap">Share publicly</Label>
        <SwitchButton
          optionA="Off"
          optionB="On"
          value={props.character.isPublic ? "On" : "Off"}
          onChange={(v) => props.onUpdate({ ...props.character, isPublic: v === "On" })}
          id="sheet-settings-share-switch"
        />
      </div>
      <Show when={shareUrl()}>
        {(getUrl) => (
          <ShareLink
            data-test="share-url"
            url={getUrl()}
            label="Share URL"
            copyLabel="Copy share link"
            qrAlt="QR code for share link"
          />
        )}
      </Show>
    </section>
  )
}
