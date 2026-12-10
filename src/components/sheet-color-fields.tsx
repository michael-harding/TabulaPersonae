import { For, Show } from "solid-js"
import Pipette from "lucide-solid/icons/pipette"

import { Label } from "@/components/ui/label"
import { SHEET_BACKGROUND_PRESETS } from "@/lib/sheet-background"
import { normalizeHex, oklchToHex, readableOn, SHEET_COLOR_PRESETS } from "@/lib/sheet-color"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"

const UNSET_CUSTOM_SWATCH = oklchToHex({ l: 0.75, c: 0, h: 0 })
// A swatch can be any colour, so the ring takes the theme's. Its gap matches the surface behind it.
const selectedSwatchRing = (surface: Surface) => `0 0 0 2px var(--${surface}), 0 0 0 4px var(--foreground)`

type Surface = "background" | "card"

interface SheetColorFieldsProps {
  colorLabel: string
  color: string | undefined
  background: string | undefined
  /** Undefined: reset to the theme's own. */
  onColorChange: (color: string | undefined) => void
  onBackgroundChange: (background: string | undefined) => void
  /** What the fields are drawn on. Default: background. */
  surface?: Surface
}

/** The sheet colour and background pickers, as a character's sheet and a campaign both have them. */
export function SheetColorFields(props: SheetColorFieldsProps) {
  return (
    <>
      <ColorSwatches
        label={props.colorLabel}
        id="sheet-color"
        noun="theme color"
        presets={SHEET_COLOR_PRESETS.map((p) => ({ name: p.name, value: p.value, light: p.light, dark: p.dark }))}
        value={props.color}
        customPickerDefault="#6366f1"
        surface={props.surface ?? "background"}
        onChange={(color) => props.onColorChange(color)}
      />

      <ColorSwatches
        label="Background Color"
        id="sheet-background"
        noun="background color"
        presets={SHEET_BACKGROUND_PRESETS.map((p) => ({ name: p.name, value: p.value, light: p.value, dark: p.value }))}
        value={props.background}
        customPickerDefault="#ffffff"
        surface={props.surface ?? "background"}
        onChange={(background) => props.onBackgroundChange(background)}
      />
    </>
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
  surface: Surface
  onChange: (value: string | undefined) => void
}

function ColorSwatches(props: ColorSwatchesProps) {
  const selected = () => (props.value == null ? null : normalizeHex(props.value))
  const isCustom = () => selected() != null && !props.presets.some((p) => p.value === selected())
  const pipetteColor = () => readableOn(isCustom() ? selected()! : UNSET_CUSTOM_SWATCH)
  const ring = (isSelected: boolean) => (isSelected ? selectedSwatchRing(props.surface) : "none")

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
                  "box-shadow": ring(selected() === preset.value),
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
              "box-shadow": ring(isCustom()),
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
