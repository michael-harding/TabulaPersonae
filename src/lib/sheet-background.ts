// A sheet background also picks the sheet's text colours, light theme or dark, because the player's own
// theme might not be readable on it. Only the presets are held to WCAG contrast, by unit tests. Keeping a
// picked colour readable is up to the player.

import { normalizeHex, oklchToHex, parseHex, readableOn, toOklch, type Tone } from "@/lib/sheet-color"

export interface SheetBackgroundPreset {
  name: string
  value: string
}

// White and Black are the light and dark themes' own backgrounds in globals.css. Parchment and Dark brown
// are as warm as they can be while the theme's muted text and input borders stay readable on their card
// shade.
export const SHEET_BACKGROUND_PRESETS: readonly SheetBackgroundPreset[] = [
  { name: "White", value: "#ffffff" },
  { name: "Parchment", value: "#f8f1e3" },
  { name: "Dark brown", value: "#180f08" },
  { name: "Black", value: "#030303" },
]

/** Tokens of globals.css */
export const BACKGROUND_SURFACES = ["background", "card", "popover", "well", "tint", "accent", "border"] as const
export type BackgroundSurface = (typeof BACKGROUND_SURFACES)[number]

/** OKLCH lightness relative to the background's. A unit test keeps these in step with globals.css. */
export const SURFACE_OFFSETS: Record<Tone, Record<BackgroundSurface, number>> = {
  light: { background: 0, card: -0.02, popover: 0, well: -0.05, tint: -0.02, accent: -0.1, border: -0.1 },
  dark: { background: 0, card: 0.1, popover: 0, well: 0.12, tint: 0.055, accent: 0.15, border: 0.3 },
}

export function backgroundTone(hex: string): Tone {
  return readableOn(hex) === "#000000" ? "light" : "dark"
}

export interface SheetBackground {
  tone: Tone
  style: Record<`--${BackgroundSurface}`, string>
}

/** Null when it is not a hex colour, which keeps the theme's own. */
export function sheetBackground(stored: string | undefined): SheetBackground | null {
  const hex = stored == null ? null : normalizeHex(stored)
  if (hex == null) return null
  const tone = backgroundTone(hex)
  const base = toOklch(parseHex(hex)!)
  const shade = (offset: number) =>
    offset === 0 ? hex : oklchToHex({ ...base, l: Math.min(1, Math.max(0, base.l + offset)) })
  const style = Object.fromEntries(
    BACKGROUND_SURFACES.map((surface) => [`--${surface}`, shade(SURFACE_OFFSETS[tone][surface])]),
  ) as SheetBackground["style"]
  return { tone, style }
}
