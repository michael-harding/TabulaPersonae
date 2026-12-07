import type { Character, PortraitShape } from "@/lib/character-types"
import { isHttpsUrl } from "@/lib/url-utils"

/** Https only, so that a sheet served over https never loads an image insecurely. */
// undefined: a character saved before images existed has no link
export function isImageUrl(value: string | undefined): value is string {
  return isHttpsUrl(value)
}

export const portraitShape = (character: Character): PortraitShape => character.portraitShape ?? "round"
