import { Collapsible as CollapsiblePrimitive, useCollapsibleContext } from "@kobalte/core/collapsible"
import ChevronDown from "lucide-solid/icons/chevron-down"

import { cn } from "@/lib/utils"

export const Collapsible = CollapsiblePrimitive
export const CollapsibleTrigger = CollapsiblePrimitive.Trigger
export const CollapsibleContent = CollapsiblePrimitive.Content

/**
 * Its rotation is the static indicator ACCESSIBILITY.md §10 requires: under reduced motion globals.css makes
 * it instant rather than removing it.
 */
export function CollapsibleChevron(props: { class?: string; "data-test"?: string }) {
  const context = useCollapsibleContext()
  return (
    <ChevronDown
      data-sem="collapsible-chevron"
      data-test={props["data-test"]}
      class={cn("h-4 w-4 shrink-0 transition-transform duration-200", context.isOpen() && "rotate-180", props.class)}
      aria-hidden="true"
    />
  )
}
