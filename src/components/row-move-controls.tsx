import type { SortableItem } from "@/components/ui/sortable"
import { SortableHandle, SortableMoveButton } from "@/components/ui/sortable"

/** On phones there's no room for the up/down buttons, so the handle's menu is how a row moves there. */
export function RowMoveControls(props: {
  item: SortableItem
  name: string
  index: number
  count: number
  onMove: (to: number) => void
  hookPrefix: string
  hookSuffix: string
}) {
  return (
    <>
      <SortableHandle
        item={props.item}
        name={props.name}
        data-test={`${props.hookPrefix}drag-handle-${props.hookSuffix}`}
        menuItems={[
          { label: "Move up", disabled: props.index === 0, onSelect: () => props.onMove(props.index - 1), "data-test": `${props.hookPrefix}move-up-${props.hookSuffix}` },
          { label: "Move down", disabled: props.index === props.count - 1, onSelect: () => props.onMove(props.index + 1), "data-test": `${props.hookPrefix}move-down-${props.hookSuffix}` },
          { label: "Move to start", disabled: props.index === 0, onSelect: () => props.onMove(0), "data-test": `${props.hookPrefix}move-start-${props.hookSuffix}` },
          { label: "Move to end", disabled: props.index === props.count - 1, onSelect: () => props.onMove(props.count - 1), "data-test": `${props.hookPrefix}move-end-${props.hookSuffix}` },
        ]}
      />
      <SortableMoveButton
        item={props.item}
        name={props.name}
        direction="earlier"
        orientation="vertical"
        onMove={props.index > 0 ? () => props.onMove(props.index - 1) : undefined}
        data-test={`${props.hookPrefix}move-earlier-${props.hookSuffix}`}
        class="hidden sm:inline-flex"
      />
      <SortableMoveButton
        item={props.item}
        name={props.name}
        direction="later"
        orientation="vertical"
        onMove={props.index < props.count - 1 ? () => props.onMove(props.index + 1) : undefined}
        data-test={`${props.hookPrefix}move-later-${props.hookSuffix}`}
        class="hidden sm:inline-flex"
      />
    </>
  )
}

export default RowMoveControls
