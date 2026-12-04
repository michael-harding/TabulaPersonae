import { ComponentProps, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

/**
 * Its negative margin offsets its side padding, so that the fields line up with the rest of the form. Give
 * it an aria-label or aria-labelledby.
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
