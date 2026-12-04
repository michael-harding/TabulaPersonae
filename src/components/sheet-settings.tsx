import { For, Show, createResource, createSignal, createUniqueId } from "solid-js"
import QRCode from "qrcode"
import Settings2 from "lucide-solid/icons/settings-2"
import Pipette from "lucide-solid/icons/pipette"
import Share2 from "lucide-solid/icons/share-2"

import type { Character } from "@/lib/character-types"
import { Label } from "@/components/ui/label"
import { SwitchButton } from "@/components/ui/switch-button"
import { useAuth } from "@/lib/auth-context"
import { SHEET_BACKGROUND_PRESETS } from "@/lib/sheet-background"
import { normalizeHex, oklchToHex, readableOn, SHEET_COLOR_PRESETS } from "@/lib/sheet-color"
import { cn, HOVER_ACCENT, TOUCH_TARGET, TOUCH_TARGET_BOX } from "@/lib/utils"

interface SettingsSectionProps {
  character: Character
  onUpdate: (character: Character) => void
}

const UNSET_CUSTOM_SWATCH = oklchToHex({ l: 0.75, c: 0, h: 0 })
// A swatch can be any colour, so the ring takes the theme's. Its gap matches the sidebar's background.
const SELECTED_SWATCH_RING = "0 0 0 2px var(--background), 0 0 0 4px var(--foreground)"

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

      <ColorSwatches
        label="Sheet Color"
        id="sheet-color"
        noun="theme color"
        presets={SHEET_COLOR_PRESETS.map((p) => ({ name: p.name, value: p.value, light: p.light, dark: p.dark }))}
        value={props.character.sheetColor}
        customPickerDefault="#6366f1"
        onChange={(sheetColor) => props.onUpdate({ ...props.character, sheetColor })}
      />

      <ColorSwatches
        label="Background Color"
        id="sheet-background"
        noun="background color"
        presets={SHEET_BACKGROUND_PRESETS.map((p) => ({ name: p.name, value: p.value, light: p.value, dark: p.value }))}
        value={props.character.sheetBackground}
        customPickerDefault="#ffffff"
        onChange={(sheetBackground) => props.onUpdate({ ...props.character, sheetBackground })}
      />
    </section>
  )
}

interface ColorSwatchesProps {
  label: string
  id: string
  /** Completes each swatch's accessible name: "theme color" gives "Red theme color". */
  noun: string
  presets: { name: string; value: string; light: string; dark: string }[]
  value: string | undefined
  customPickerDefault: string
  onChange: (value: string | undefined) => void
}

function ColorSwatches(props: ColorSwatchesProps) {
  const selected = () => (props.value == null ? null : normalizeHex(props.value))
  const isCustom = () => selected() != null && !props.presets.some((p) => p.value === selected())
  const pipetteColor = () => readableOn(isCustom() ? selected()! : UNSET_CUSTOM_SWATCH)

  return (
    <div class="flex flex-col gap-1">
      <Label class="text-sm font-medium">{props.label}</Label>
      <div data-test={`${props.id}-swatches`} class="flex flex-wrap items-center">
        <For each={props.presets}>
          {(preset) => (
            <button
              type="button"
              data-test={`${props.id}-preset-${preset.name.toLowerCase().replace(/\s+/g, "-")}`}
              aria-label={`${preset.name} ${props.noun}`}
              aria-pressed={selected() === preset.value}
              class="w-11 h-11 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => props.onChange(preset.value)}
            >
              <span
                class="w-6 h-6 rounded-full border border-input transition-all bg-[color:var(--swatch-light)] dark:bg-[color:var(--swatch-dark)]"
                style={{
                  "--swatch-light": preset.light,
                  "--swatch-dark": preset.dark,
                  "box-shadow": selected() === preset.value ? SELECTED_SWATCH_RING : "none",
                }}
              />
            </button>
          )}
        </For>

        <label
          class="w-11 h-11 flex items-center justify-center rounded-full cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-ring"
        >
          <span
            class="relative w-6 h-6 rounded-full border border-input transition-all flex items-center justify-center overflow-hidden"
            style={{
              "background-color": isCustom() ? selected()! : UNSET_CUSTOM_SWATCH,
              "box-shadow": isCustom() ? SELECTED_SWATCH_RING : "none",
            }}
          >
            <input
              type="color"
              data-test={`${props.id}-custom-input`}
              aria-label={isCustom() ? `Custom ${props.noun}, selected` : `Custom ${props.noun}`}
              value={isCustom() ? selected()! : props.customPickerDefault}
              onInput={(e) => props.onChange(e.currentTarget.value)}
              class="absolute inset-0 w-full h-full cursor-pointer border-none p-0 opacity-0"
            />
            <Pipette class="h-3 w-3 pointer-events-none" style={{ color: pipetteColor() }} aria-hidden="true" />
          </span>
        </label>

        <Show when={props.value}>
          <button
            type="button"
            data-test={`${props.id}-reset-button`}
            aria-label={`Reset ${props.label.toLowerCase()}`}
            class={cn(TOUCH_TARGET_BOX, "px-1 text-xs text-muted-foreground hover:text-foreground transition-colors underline-offset-2 hover:underline")}
            onClick={() => props.onChange(undefined)}
          >
            Reset
          </button>
        </Show>
      </div>
    </div>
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
  const [qrDataUrl] = createResource(shareUrl, (url) =>
    QRCode.toDataURL(url, { width: 160, margin: 1 })
  )
  const [copied, setCopied] = createSignal(false)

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
          <div class="space-y-3">
            <div class="flex items-center gap-2">
              <input
                type="text"
                data-test="share-url-input"
                readOnly
                value={getUrl()}
                aria-label="Share URL"
                class="min-w-0 flex-1 h-9 rounded-md border border-input bg-background px-3 text-xs text-muted-foreground select-all"
                onClick={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                data-test="share-url-copy-button"
                aria-label="Copy share link"
                class={cn(TOUCH_TARGET, HOVER_ACCENT, "h-9 px-3 rounded-md border text-xs transition-colors whitespace-nowrap")}
                onClick={() => {
                  navigator.clipboard.writeText(getUrl())
                    .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
                    .catch(() => {})
                }}
              >
                {copied() ? "Copied!" : "Copy link"}
              </button>
            </div>
            <Show when={qrDataUrl.error}>
              <p role="alert" class="text-xs text-destructive-text">Failed to generate QR code.</p>
            </Show>
            <Show when={qrDataUrl()}>
              <img
                src={qrDataUrl()!}
                alt="QR code for share link"
                width={160}
                height={160}
                class="rounded-md border"
              />
            </Show>
          </div>
        )}
      </Show>
    </section>
  )
}
