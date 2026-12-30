import { Dialog as DialogPrimitive } from "@kobalte/core/dialog"
import { createSignal, type JSX } from "solid-js"
import X from "lucide-solid/icons/x"

import { cn } from "@/lib/utils"

export interface ImageLightboxProps {
  src: string
  alt: string
  /** What the image shows, such as "Phandalin map": the button is "Enlarge <name>" and the full-size view is titled it. */
  name: string
  /** The thumbnail, which the button wraps. */
  children: JSX.Element
  /** The button's classes: it takes the thumbnail's place in the layout. */
  class?: string
  "data-test"?: string
}

/** An image that a click or tap shows full size, over the page, until a click anywhere or Escape closes it. */
export function ImageLightbox(props: ImageLightboxProps) {
  const [open, setOpen] = createSignal(false)
  const hook = (suffix: string) => (props["data-test"] == null ? undefined : `${props["data-test"]}-${suffix}`)

  return (
    <DialogPrimitive open={open()} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        data-sem="image-lightbox-trigger"
        data-test={hook("enlarge")}
        aria-label={`Enlarge ${props.name}`}
        class={cn("block cursor-zoom-in", props.class)}
      >
        {props.children}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        {/* It fills the screen, so that a click anywhere lands on it. It is its own backdrop, with no overlay, so that
            the backdrop is behind its close button's focus outline. As in every modal, focus stays inside it until a
            click, Escape or its close button closes it. */}
        <DialogPrimitive.Content
          data-sem="image-lightbox"
          data-test={hook("lightbox")}
          class="fixed inset-0 z-50 flex cursor-zoom-out bg-black/90 items-center justify-center p-4 sm:p-12 data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 duration-200"
          onClick={() => setOpen(false)}
        >
          <DialogPrimitive.Title class="sr-only">{props.name}</DialogPrimitive.Title>
          <img
            data-test={hook("lightbox-image")}
            src={props.src}
            alt={props.alt}
            class="h-full w-full object-contain"
            decoding="async"
            // As in ExternalImage: the page's address carries ids the image host has no need for
            referrerpolicy="no-referrer"
          />
          <DialogPrimitive.CloseButton
            data-test={hook("lightbox-close")}
            class="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-sm text-white focus-visible:outline-white"
          >
            <X class="h-5 w-5" aria-hidden="true" />
            <span class="sr-only">Close</span>
          </DialogPrimitive.CloseButton>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive>
  )
}
