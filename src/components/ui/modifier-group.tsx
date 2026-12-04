import type { ParentProps } from "solid-js"

import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"

export function ModifierGroup(props: ParentProps<{ label: string; open: boolean; onOpenChange: (open: boolean) => void; "data-test"?: string }>) {
  return (
    <Collapsible data-sem="modifier-group" open={props.open} onOpenChange={props.onOpenChange}>
      {/* text-left, because a <button> centres its text, which shows once a long label wraps */}
      <CollapsibleTrigger data-test={props["data-test"]} class="flex min-h-11 w-full items-center justify-between gap-2 border-t text-left text-sm font-medium text-muted-foreground hover:text-foreground">
        <span>{props.label}</span>
        <CollapsibleChevron />
      </CollapsibleTrigger>
      <CollapsibleContent class="space-y-3 pt-2 pb-1">{props.children}</CollapsibleContent>
    </Collapsible>
  )
}
