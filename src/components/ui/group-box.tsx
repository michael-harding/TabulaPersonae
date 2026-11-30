import { ComponentProps, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

/**
 * Groups a control with the fields it reveals, e.g. "Has attack roll" and the attack's ability and
 * bonus. Ruled above and below with rounded ends on a slight tint (--tint), with no side borders. Its
 * 2px of side padding keeps the fields off the tint's edge, and an equal negative margin takes it
 * back, so the fields line up with the rest of the form and the group takes no horizontal space.
 * Exposed as a group: give it an aria-label (or aria-labelledby) naming what it holds.
 */
export function GroupBox(props: ComponentProps<"div">) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <div
      data-sem="group-box"
      role="group"
      class={cn("-mx-0.5 space-y-2 rounded-lg border-y bg-tint px-0.5 py-2", local.class)}
      {...others}
    />
  )
}
