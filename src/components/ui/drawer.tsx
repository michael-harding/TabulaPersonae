import { Dialog as DialogPrimitive } from "@kobalte/core/dialog"
import { ComponentProps, JSX, splitProps } from "solid-js"
import PanelLeftClose from "lucide-solid/icons/panel-left-close"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Focus is intentionally trapped in the panel while it is open (ACCESSIBILITY.md §4). Escape, a click on the
 * overlay or the close button closes it and returns focus to whatever opened it.
 * Named "drawer" because a sheet here is a character sheet.
 */
/**
 * Shared by the buttons that open and close the drawer, which sit exactly one over the other so that a
 * second click closes it (see MENU_BUTTON_FLOATING). Merge classes with cn, so that a position replaces
 * TOUCH_TARGET's `relative`.
 */
export const DRAWER_TOGGLE = cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-8 w-8 bg-background [&_svg]:size-6")

export const Drawer = DialogPrimitive
export const DrawerTrigger = DialogPrimitive.Trigger
export const DrawerClose = DialogPrimitive.CloseButton

function DrawerOverlay(props: ComponentProps<typeof DialogPrimitive.Overlay>) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <DialogPrimitive.Overlay
      data-test="drawer-overlay"
      class={cn(
        "fixed inset-0 z-50 bg-black/80 data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 duration-200",
        local.class
      )}
      {...others}
    />
  )
}

/** Put the DrawerHeader first: everything after it scrolls. */
export function DrawerContent(props: ComponentProps<typeof DialogPrimitive.Content> & { children?: JSX.Element }) {
  const [local, others] = splitProps(props, ["class", "children"])
  return (
    <DialogPrimitive.Portal>
      <DrawerOverlay />
      <DialogPrimitive.Content
        data-sem="drawer-content"
        class={cn(
          "fixed inset-y-0 left-0 z-50 flex w-80 max-w-[85vw] flex-col overflow-y-auto border-r bg-background shadow-lg data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:slide-out-to-left data-[expanded]:slide-in-from-left duration-200",
          local.class
        )}
        {...others}
      >
        {/* First, so that it is first in the tab order as it is on screen */}
        <DialogPrimitive.CloseButton
          data-test="drawer-close"
          aria-label="Close"
          class={cn(DRAWER_TOGGLE, "absolute left-4 top-3")}
        >
          <PanelLeftClose aria-hidden="true" />
        </DialogPrimitive.CloseButton>
        {local.children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DrawerHeader(props: ComponentProps<"div">) {
  const [local, others] = splitProps(props, ["class"])
  // shrink-0: min-h-14 replaces a flex item's content-sized minimum, so content that overflows the drawer
  // would squeeze the header down to 56px and push a taller header's contents out of it
  return <div class={cn("flex min-h-14 shrink-0 items-center gap-2 py-3 pl-16 pr-4", local.class)} {...others} />
}

export function DrawerTitle(props: ComponentProps<typeof DialogPrimitive.Title>) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <DialogPrimitive.Title
      class={cn("text-lg font-semibold leading-none tracking-tight", local.class)}
      {...others}
    />
  )
}
