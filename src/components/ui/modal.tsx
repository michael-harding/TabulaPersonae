import { Dialog as DialogPrimitive } from "@kobalte/core/dialog"
import { ComponentProps, JSX, splitProps } from "solid-js"
import X from "lucide-solid/icons/x"

import { ModalUnsavedChangesGuard, useUnsavedChanges } from "@/lib/unsaved-changes-context"
import { cn } from "@/lib/utils"

export const Modal = DialogPrimitive
export const ModalTrigger = DialogPrimitive.Trigger
export const ModalClose = DialogPrimitive.CloseButton

function ModalOverlay(props: ComponentProps<typeof DialogPrimitive.Overlay>) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <DialogPrimitive.Overlay
      data-test="modal-overlay"
      class={cn(
        "fixed inset-0 z-50 bg-black/80 data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 duration-200",
        local.class
      )}
      {...others}
    />
  )
}

export function ModalContent(props: ComponentProps<typeof DialogPrimitive.Content> & { children?: JSX.Element }) {
  const [local, others] = splitProps(props, ["class", "children", "onOpenAutoFocus", "onCloseAutoFocus"])
  // Kobalte returns focus only to a ModalTrigger, which a modal opened by its `open` prop doesn't have
  let openedFrom: Element | null = null
  return (
    <DialogPrimitive.Portal>
      <ModalOverlay />
      <DialogPrimitive.Content
        data-sem="modal-content"
        class={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg grid-cols-1 translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 data-[expanded]:slide-in-from-left-1/2 data-[expanded]:slide-in-from-top-1/2 data-[closed]:slide-out-to-left-1/2 data-[closed]:slide-out-to-top-1/2 duration-200 sm:rounded-lg max-h-[100dvh] overflow-y-auto scroll-pb-24 has-[.modal-footer]:pb-0",
          local.class
        )}
        onOpenAutoFocus={(e: Event) => {
          openedFrom = document.activeElement
          local.onOpenAutoFocus?.(e)
        }}
        onCloseAutoFocus={(e: Event) => {
          // Prevented when focus has already moved on to something else on the page
          if (!e.defaultPrevented && openedFrom instanceof HTMLElement) openedFrom.focus({ preventScroll: true })
          openedFrom = null
          // Last, since it can open another modal, which then has this focus to return to
          local.onCloseAutoFocus?.(e)
        }}
        {...others}
      >
        {/* scroll-pb-24 keeps a focused field clear of the sticky ModalFooter (WCAG 2.4.11). With a footer,
            its pb-6 stands in for the bottom padding: see ModalFooter. The hook is a class because production
            builds strip data-sem and data-test. */}
        {/* The modal saves its own form: the sheet's guard over unsaved changes can't save it */}
        <ModalUnsavedChangesGuard>{local.children}</ModalUnsavedChangesGuard>
        <DialogPrimitive.CloseButton data-test="modal-close" class="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
          <X class="h-4 w-4" />
          <span class="sr-only">Close</span>
        </DialogPrimitive.CloseButton>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/**
 * A modal's form, saved by its submit button alone. Enter in a text field submits a plain form, which would save
 * and close the modal while its other fields are still being filled in. A modal saved without one calls
 * useUnsavedChanges().savePendingInputs() first, as this does.
 */
export function ModalForm(props: Omit<ComponentProps<"form">, "onSubmit" | "onKeyDown"> & { onSubmit: () => void }) {
  const [local, others] = splitProps(props, ["onSubmit"])
  const guard = useUnsavedChanges()
  return (
    <form
      noValidate
      {...others}
      onSubmit={(e) => {
        e.preventDefault()
        guard.savePendingInputs()
        local.onSubmit()
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault()
      }}
    />
  )
}

export function ModalHeader(props: ComponentProps<"div">) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <div class={cn("flex flex-col space-y-1.5 text-center sm:text-left", local.class)} {...others} />
  )
}

/**
 * Place it last inside ModalContent, with no padded wrapper in between.
 * ModalContent drops its bottom padding when it holds a footer: a sticky offset is measured from inside that
 * padding, so the stuck bar would float 24px above the modal's edge.
 * It takes no z-index, so that an open select or combobox list shows above it.
 */
export function ModalFooter(props: ComponentProps<"div">) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <div
      data-sem="modal-footer"
      data-test="modal-footer"
      class={cn(
        "modal-footer sticky bottom-0 -mx-6 flex flex-wrap items-center justify-end gap-2 border-t bg-background px-6 pb-6 pt-4",
        local.class
      )}
      {...others}
    />
  )
}

export function ModalTitle(props: ComponentProps<typeof DialogPrimitive.Title>) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <DialogPrimitive.Title
      class={cn("text-lg font-semibold leading-none tracking-tight", local.class)}
      {...others}
    />
  )
}

export function ModalDescription(props: ComponentProps<typeof DialogPrimitive.Description>) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <DialogPrimitive.Description
      class={cn("text-sm text-muted-foreground", local.class)}
      {...others}
    />
  )
}
