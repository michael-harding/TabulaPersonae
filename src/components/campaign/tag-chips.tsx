import { For, Show } from "solid-js"

import { Chip } from "@/components/ui/chip"
import { ChipButton } from "@/components/ui/chip-button"

interface TagChipsProps {
  tags: string[]
  /** Starts each chip's hook: `<hook>-tag-<tag>`. */
  hook: string
  /** Shows what else has the tag. null: the chips are only labels */
  onShow: ((tag: string) => void) | null
}

export const showTagLabel = (tag: string) => `${tag}: show everything tagged`

/** An entry's tags. */
export function TagChips(props: TagChipsProps) {
  return (
    <Show when={props.tags.length > 0}>
      <ul data-sem="tag-chips" data-test={`${props.hook}-tags`} aria-label="Tags" class={props.onShow == null ? "flex flex-wrap gap-1" : "flex flex-wrap gap-x-2"}>
        <For each={props.tags}>
          {(tag) => (
            <li class="flex">
              <Show when={props.onShow} fallback={<Chip variant="outline">{tag}</Chip>}>
                {(show) => (
                  <ChipButton
                    data-test={`${props.hook}-tag-${tag.toLowerCase()}`}
                    action={null}
                    variant="outline"
                    aria-label={showTagLabel(tag)}
                    onClick={() => show()(tag)}
                  >
                    {tag}
                  </ChipButton>
                )}
              </Show>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}
