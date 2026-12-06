import type { Character, PortraitShape } from "@/lib/character-types"

/** Https only, so that a sheet served over https never loads an image insecurely. */
// undefined: a character saved before images existed has no link
export function isImageUrl(value: string | undefined): value is string {
  if (!value?.trim()) return false
  try {
    const url = new URL(value.trim())
    return url.protocol === "https:" && url.hostname !== ""
  } catch {
    return false
  }
}

export const portraitShape = (character: Character): PortraitShape => character.portraitShape ?? "round"
