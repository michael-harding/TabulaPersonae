import { ComponentProps, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

/**
 * Groups a control with the fields it reveals, e.g. "Has attack roll" and the attack's ability and
 * bonus. Ruled above and below with rounded ends on a slight tint (--tint), with no side borders or
 * side padding, so it takes no horizontal space from a crowded form. Exposed as a group: give it an
 * aria-label (or aria-labelledby) naming what it holds.
 */
export function GroupBox(props: ComponentProps<"div">) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <div
      data-sem="group-box"
      role="group"
      class={cn("space-y-2 rounded-lg border-y bg-tint py-2", local.class)}
      {...others}
    />
  )
}
