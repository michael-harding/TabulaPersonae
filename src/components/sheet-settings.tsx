import { Show } from "solid-js"
import BookOpen from "lucide-solid/icons/book-open"
import Download from "lucide-solid/icons/download"
import Palette from "lucide-solid/icons/palette"
import Share2 from "lucide-solid/icons/share-2"

import type { Character } from "@/lib/character-types"
import { useAuth } from "@/lib/auth-context"
import { exportCharacter } from "@/lib/character-export"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SwitchButton } from "@/components/ui/switch-button"
import SettingsSection, { SETTINGS_SECTION_ICON } from "@/components/settings-section"
import { VERIFY_EMAIL_MESSAGE } from "@/components/email-verification-notice"
import { ShareLink } from "@/components/share-link"
import { SheetColorFields } from "@/components/sheet-color-fields"

interface SheetSettingsProps {
  character: Character
  onUpdate: (character: Character) => void
}

/** The Sheet Settings page's sections: the character's edition, colors, public sharing and export. */
export function SheetSettingsSections(props: SheetSettingsProps) {
  const { user } = useAuth()
  const edition = () => props.character.edition ?? "2024"

  return (
    <>
      <SettingsSection data-test="sheet-edition-section" title="Edition" icon={<BookOpen class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
        <p class="text-sm text-muted-foreground">The edition of the rules the sheet follows.</p>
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
      </SettingsSection>

      <SettingsSection data-test="sheet-colors-section" title="Colors" icon={<Palette class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
        <SheetColorFields
          colorLabel="Sheet Color"
          color={props.character.sheetColor}
          background={props.character.sheetBackground}
          surface="card"
          onColorChange={(sheetColor) => props.onUpdate({ ...props.character, sheetColor })}
          onBackgroundChange={(sheetBackground) => props.onUpdate({ ...props.character, sheetBackground })}
        />
      </SettingsSection>

      <SettingsSection data-test="sheet-sharing-section" title="Public Sharing" icon={<Share2 class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
        {/* A shared sheet is read from the account's database, so a guest has nothing to share */}
        <Show
          when={user() != null}
          fallback={<p data-test="sheet-sharing-signed-out" class="text-sm text-muted-foreground">Sign in to share your sheet publicly.</p>}
        >
          <SharingFields character={props.character} onUpdate={props.onUpdate} />
        </Show>
      </SettingsSection>

      <SettingsSection data-test="sheet-export-section" title="Export" icon={<Download class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
        <p class="text-sm text-muted-foreground">Download the character as a file, to keep or to import again with Import Character on the character list.</p>
        <Button data-test="export-character-button" variant="outline" class="max-w-full" onClick={() => exportCharacter(props.character)}>
          <Download aria-hidden="true" />
          <span class="truncate">Export {props.character.name || "Character"}</span>
        </Button>
      </SettingsSection>
    </>
  )
}

// Split out so the share-link QR resource is only set up for a signed-in user
function SharingFields(props: SheetSettingsProps) {
  const { emailVerified } = useAuth()
  const shareUrl = () => (props.character.isPublic ? `${window.location.origin}/share/${props.character.id}` : null)

  return (
    <>
      <p class="text-sm text-muted-foreground">Anyone with the link can read the sheet without an account.</p>
      {/* The rules refuse to start sharing until the address is verified; a sheet already shared can still stop */}
      <Show
        when={emailVerified() || props.character.isPublic}
        fallback={<p data-test="sheet-sharing-unverified" class="text-sm text-muted-foreground">{VERIFY_EMAIL_MESSAGE}</p>}
      >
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
      </Show>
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
    </>
  )
}
