import { createSignal, onCleanup, Show, type JSX } from "solid-js"

import { isImageUrl } from "@/lib/character-images"
import { ImageLightbox } from "@/components/ui/image-lightbox"

export interface ExternalImageProps {
  // undefined: a character saved before images existed has no link
  src: string | undefined
  /** "" when the image only repeats text beside it. */
  alt: string
  /** Shown instead when the link is not an https URL or the image fails to load. */
  fallback?: JSX.Element
  class?: string
  loading?: "eager" | "lazy"
  /**
   * Makes the image a button that shows it full size (ImageLightbox). `name` says what it shows; `class` is the
   * button's, which takes the image's place in the layout.
   */
  lightbox?: { name: string; class?: string }
  "data-sem"?: string
  "data-test"?: string
}

export function ExternalImage(props: ExternalImageProps) {
  // Remembering which link failed, rather than a flag, lets a corrected link show without a reset
  const [failedSrc, setFailedSrc] = createSignal("")
  // A link that failed offline may load now
  const retry = () => setFailedSrc("")
  window.addEventListener("online", retry)
  onCleanup(() => window.removeEventListener("online", retry))
  const shown = () => isImageUrl(props.src) && props.src !== failedSrc()
  const image = () => (
    <img
      data-sem={props["data-sem"] ?? "external-image"}
      data-test={props["data-test"]}
      src={props.src}
      alt={props.alt}
      class={props.class}
      loading={props.loading}
      decoding="async"
      // The sheet's address carries the character id, which the image host has no need for
      referrerpolicy="no-referrer"
      onError={() => setFailedSrc(props.src ?? "")}
    />
  )

  return (
    <Show when={shown()} fallback={props.fallback}>
      <Show when={props.lightbox} fallback={image()}>
        {(lightbox) => (
          <ImageLightbox
            data-test={props["data-test"]}
            src={props.src ?? ""}
            alt={props.alt}
            name={lightbox().name}
            class={lightbox().class}
          >
            {image()}
          </ImageLightbox>
        )}
      </Show>
    </Show>
  )
}
