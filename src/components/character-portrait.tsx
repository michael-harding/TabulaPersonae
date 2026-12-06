import type { JSX } from "solid-js"

import { portraitShape } from "@/lib/character-images"
import type { Character } from "@/lib/character-types"
import { cn } from "@/lib/utils"
import { ExternalImage } from "@/components/ui/external-image"

interface CharacterPortraitProps {
  character: Character
  /** "" when the character's name is beside it. */
  alt: string
  /** The size. The image fills its shape and is cropped to it. */
  class: string
  fallback?: JSX.Element
  loading?: "eager" | "lazy"
  "data-test"?: string
}

export function CharacterPortrait(props: CharacterPortraitProps) {
  return (
    <ExternalImage
      data-sem="character-portrait"
      data-test={props["data-test"]}
      src={props.character.portraitUrl}
      alt={props.alt}
      fallback={props.fallback}
      loading={props.loading}
      class={cn("shrink-0 object-cover", portraitShape(props.character) === "round" ? "rounded-full" : "rounded-none", props.class)}
    />
  )
}
