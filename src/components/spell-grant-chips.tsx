import { For, Show } from "solid-js"

import { Chip } from "@/components/ui/chip"
import { Tooltip } from "@/components/ui/tooltip"
import { inactiveGrantReason, type SpellGrantSource } from "@/lib/character-utils"

export function SpellGrantChips(props: { "data-test": string; sources: readonly SpellGrantSource[] }) {
  return (
    <Show when={props.sources.length > 0}>
      <For each={props.sources}>
        {(source) => (
          <Show
            when={!source.active}
            fallback={<Chip data-test={`${props["data-test"]}-${source.key}`} variant="outline" class="text-xs">Granted: {source.name}</Chip>}
          >
            <Tooltip content={inactiveGrantReason(source)} triggerFocusable triggerLabel={`Granted: ${source.name}, ${inactiveGrantReason(source)}`}>
              <Chip data-test={`${props["data-test"]}-inactive-${source.key}`} variant="outline" class="text-xs text-muted-foreground italic">Granted: {source.name}</Chip>
            </Tooltip>
          </Show>
        )}
      </For>
    </Show>
  )
}

export function alwaysPreparedTooltip(sources: readonly SpellGrantSource[], cantrip: boolean): string {
  const names = sources.filter((source) => source.active && source.alwaysPrepared).map((source) => source.name)
  return `Always ${cantrip ? "known" : "prepared"} (${names.join(", ")})`
}
