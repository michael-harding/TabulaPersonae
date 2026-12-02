import { For, splitProps, type ComponentProps } from "solid-js"

import type { AdvantageKind } from "@/lib/character-types"
import { cn } from "@/lib/utils"

const LETTER: Record<AdvantageKind, string> = { advantage: "A", disadvantage: "D" }

const FILLED: Record<AdvantageKind, string> = {
  advantage: "bg-green-600 text-white",
  disadvantage: "bg-destructive text-destructive-foreground",
}

type AdvantageBadgeProps = ComponentProps<"span"> & {
  kind: AdvantageKind
  /** False draws only the outline, for an advantage or disadvantage that isn't in effect. Defaults to true. */
  filled?: boolean
}

/**
 * The round "A" or "D" for advantage or disadvantage: the skill pips, beside a value whose roll has
 * one, and the stats bar's pills for what gives one. The letter is its only text, so give it a label where that isn't enough.
 */
export function AdvantageBadge(props: AdvantageBadgeProps) {
  const [local, others] = splitProps(props, ["kind", "filled", "class"])
  return (
    <span
      data-sem="advantage-badge"
      class={cn(
        "inline-flex items-center justify-center w-4 h-4 shrink-0 rounded-full text-xs font-bold leading-none",
        (local.filled ?? true) ? FILLED[local.kind] : "border border-foreground text-foreground",
        local.class,
      )}
      {...others}
    >
      {LETTER[local.kind]}
    </span>
  )
}

/**
 * The badges beside a value or name, hidden from screen readers: whatever they're beside says the
 * same in its accessible name (see withAdvantageLabel). Nothing when there are none.
 */
export function AdvantageBadges(props: { kinds: AdvantageKind[] | undefined; "data-test": string }) {
  return (
    <For each={props.kinds}>
      {(kind) => <AdvantageBadge data-test={`${props["data-test"]}-${kind}-badge`} kind={kind} aria-hidden="true" />}
    </For>
  )
}
