// Nothing else may use @thisbeyond/solid-dnd directly. Every move can also be made with the move buttons or
// the handle's menu, since dragging must never be the only way (ACCESSIBILITY.md §4).

import { createContext, createEffect, createSignal, Index, onCleanup, splitProps, untrack, useContext, type JSX, type ParentProps } from "solid-js"
import { Dynamic } from "solid-js/web"
import {
  DragDropProvider,
  DragDropSensors,
  SortableProvider,
  createDroppable,
  createSortable,
  closestCenter,
  maybeTransformStyle,
} from "@thisbeyond/solid-dnd"
import type { CollisionDetector, DragEvent } from "@thisbeyond/solid-dnd"
import GripVertical from "lucide-solid/icons/grip-vertical"
import ChevronLeft from "lucide-solid/icons/chevron-left"
import ChevronRight from "lucide-solid/icons/chevron-right"
import ChevronUp from "lucide-solid/icons/chevron-up"
import ChevronDown from "lucide-solid/icons/chevron-down"

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"

export type SortableControl = "handle" | "earlier" | "later"

export interface SortablePosition {
  list: string
  index: number
}

interface SortableGroupContext {
  moved: (id: string, control: SortableControl) => void
  focus: (id: string, control: SortableControl) => void
  controlKey: (id: string, control: SortableControl) => string
  /** Takes the list's props, so that its ids are read as they are when needed. */
  register: (id: string, list: { ids: string[] }) => void
}

const GroupContext = createContext<SortableGroupContext>()

const useGroup = () => {
  const context = useContext(GroupContext)
  if (!context) throw new Error("A sortable list or item must be inside a SortableGroup")
  return context
}

// Groups on one page can hold the same ids (a spell listed in two sections), so each group's controls get a
// number of its own
let nextGroupId = 0

// Marks a list's own droppable, which takes a drop when the list is empty
const CONTAINER = "\u0000list:"
const containerId = (list: string) => `${CONTAINER}${list}`

export interface SortableGroupProps extends ParentProps {
  /**
   * `to.index` is a place in the list with the item taken out. Dragging calls this as soon as an item
   * crosses into another list, and again when it's let go.
   */
  onMove: (id: string, to: SortablePosition) => void
  /** e.g. "Longsword moved to position 2 of 5". */
  describe: (id: string) => string
  /** For a group with more than one list. The point is in viewport coordinates. */
  listAt?: (point: { x: number; y: number }) => string
  /** Null once the item is let go. */
  onDragging?: (id: string | null) => void
  "data-test": string
}

export function SortableGroup(props: SortableGroupProps) {
  const groupId = nextGroupId++
  const [message, setMessage] = createSignal("")
  const lists = new Map<string, { ids: string[] }>()

  const controlKey = (id: string, control: SortableControl) => `${groupId}:${control}:${id}`
  const findControl = (id: string, control: SortableControl) =>
    [...document.querySelectorAll<HTMLButtonElement>("[data-sortable-control]")].find(
      (el) => el.dataset.sortableControl === controlKey(id, control),
    )
  const announce = (id: string) => {
    const text = untrack(() => props.describe(id))
    // Cleared first, so that the same message twice in a row is read again
    setMessage("")
    queueMicrotask(() => setMessage(text))
  }
  const focus = (id: string, control: SortableControl) => {
    // Moving an element out of its place loses its focus, so this waits for the list to update
    queueMicrotask(() => {
      const order: SortableControl[] = control === "earlier" ? ["earlier", "later", "handle"]
        : control === "later" ? ["later", "earlier", "handle"] : ["handle"]
      for (const candidate of order) {
        const el = findControl(id, candidate)
        if (el && !el.disabled) {
          el.focus()
          return
        }
      }
    })
  }
  const context: SortableGroupContext = {
    moved: (id, control) => {
      announce(id)
      focus(id, control)
    },
    focus,
    controlKey,
    register: (id, list) => {
      lists.set(id, list)
      onCleanup(() => lists.delete(id))
    },
  }

  const positionOf = (id: string): SortablePosition | null => untrack(() => {
    if (id.startsWith(CONTAINER)) {
      const list = id.slice(CONTAINER.length)
      return { list, index: lists.get(list)?.ids.length ?? 0 }
    }
    for (const [list, { ids }] of lists) {
      const index = ids.indexOf(id)
      if (index >= 0) return { list, index }
    }
    return null
  })

  // Which list an item is over goes by the pointer, not the item's position. Moving the item into another
  // list moves its element, which near the boundary could put it straight back, over and over, freezing the
  // page.
  let pointer: { x: number; y: number } | null = null
  const trackPointer = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY }
  }
  const stopTracking = () => {
    document.removeEventListener("pointermove", trackPointer, true)
    pointer = null
  }
  onCleanup(stopTracking)

  const collisionDetector: CollisionDetector = (draggable, droppables, context) => {
    const list = lists.size > 1 && props.listAt ? props.listAt(pointer ?? draggable.transformed.center) : undefined
    const inList = list == null ? droppables : droppables.filter((d) => {
      const position = positionOf(String(d.id))
      return position?.list === list
    })
    const items = inList.filter((d) => !String(d.id).startsWith(CONTAINER))
    return closestCenter(draggable, items.length > 0 ? items : inList, context)
  }

  let start: SortablePosition | null = null
  const onDragStart = ({ draggable }: DragEvent) => {
    // Captured, so that it's up to date before solid-dnd's own handler checks for a new list
    document.addEventListener("pointermove", trackPointer, true)
    start = positionOf(String(draggable.id))
    props.onDragging?.(String(draggable.id))
  }
  // Moved at once, so that the other list makes room instead of both shifting as one
  const onDragOver = ({ draggable, droppable }: DragEvent) => {
    if (!droppable) return
    const id = String(draggable.id)
    const from = positionOf(id)
    const to = positionOf(String(droppable.id))
    if (from == null || to == null || from.list === to.list) return
    props.onMove(id, to)
  }
  const onDragEnd = ({ draggable, droppable }: DragEvent) => {
    const id = String(draggable.id)
    const began = start
    start = null
    stopTracking()
    props.onDragging?.(null)
    if (droppable) {
      const from = positionOf(id)
      const to = positionOf(String(droppable.id))
      if (from != null && to != null && (from.list !== to.list || from.index !== to.index)) {
        // An empty list's own droppable is only ever the list's end, where the item already is
        if (!String(droppable.id).startsWith(CONTAINER) || from.list !== to.list) props.onMove(id, to)
      }
    }
    const now = positionOf(id)
    if (now != null && (began == null || now.list !== began.list || now.index !== began.index)) announce(id)
  }

  return (
    <GroupContext.Provider value={context}>
      <DragDropProvider onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} collisionDetector={collisionDetector}>
        <DragDropSensors />
        {props.children}
      </DragDropProvider>
      <div class="sr-only" aria-live="polite" aria-atomic="true" data-test={`${props["data-test"]}-announcement`}>{message()}</div>
    </GroupContext.Provider>
  )
}

export interface SortableListProps extends ParentProps {
  id: string
  ids: string[]
  class?: string
  "data-test"?: string
}

export function SortableList(props: SortableListProps) {
  const group = useGroup()
  group.register(untrack(() => props.id), props)
  const droppable = createDroppable(containerId(untrack(() => props.id)))
  return (
    <div ref={(el) => droppable.ref(el)} class={props.class} data-test={props["data-test"]}>
      <SortableProvider ids={props.ids}>{props.children}</SortableProvider>
    </div>
  )
}

/** Put `ref` and `style` on its element, and a SortableHandle in it. */
export interface SortableItem {
  id: string
  ref: (el: HTMLElement) => void
  style: () => JSX.CSSProperties | undefined
  isDragging: () => boolean
  /** For a handle that is the only place a drag starts. */
  dragActivators: () => JSX.HTMLAttributes<HTMLButtonElement>
  /**
   * For an item dragged by any part of it. A touch still starts a drag only on the handle, so that a swipe
   * across the item scrolls the page.
   */
  onItemPointerDown: (e: PointerEvent) => void
}

const ITEM_CONTROLS = 'button, a, input, select, textarea, [role="button"], [role="menuitem"]'

export function createSortableItem(id: string): SortableItem {
  const sortable = createSortable(id)
  const activators = () => sortable.dragActivators as Record<string, ((e: Event) => void) | undefined>
  return {
    id,
    ref: (el) => sortable.ref(el),
    style: () => maybeTransformStyle(sortable.transform),
    isDragging: () => sortable.isActiveDraggable,
    dragActivators: () => activators() as JSX.HTMLAttributes<HTMLButtonElement>,
    onItemPointerDown: (e) => {
      const target = e.target as Element
      // Solid passes presses inside portalled content (the handle's menu) up through the item too
      if (!(e.currentTarget as Node).contains(target)) return
      const onHandle = target.closest("[data-sortable-handle]") != null
      if (!onHandle && (target.closest(ITEM_CONTROLS) != null || e.pointerType === "touch")) return
      activators().onpointerdown?.(e)
    },
  }
}

export interface SortableMenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  "data-test"?: string
}

export interface SortableHandleProps {
  item: SortableItem
  name: string
  dragsWithItem?: boolean
  menuItems: SortableMenuItem[]
  "data-test"?: string
  class?: string
}

export function SortableHandle(props: SortableHandleProps) {
  const list = useGroup()
  const [open, setOpen] = createSignal(false)
  // A drag ends with a click on the handle, which mustn't open the menu
  let dragged = false
  createEffect(() => {
    if (props.item.isDragging()) {
      dragged = true
      setOpen(false)
    }
  })
  // After a move, focus goes to the handle wherever it now is: the element the menu was opened from may have
  // been replaced
  let moved = false

  // Kobalte opens a menu on a mouse press, which would open it at the start of every drag, so a click opens
  // it instead
  const Grip = (gripProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => {
    const [local, others] = splitProps(gripProps, ["onPointerDown", "onClick", "onKeyDown"])
    return (
      <button
        type="button"
        {...others}
        {...(props.dragsWithItem ? {} : props.item.dragActivators())}
        data-sortable-handle=""
        onKeyDown={(e) => {
          // Ctrl/Cmd+Enter is the edit form's Save, which the menu's own Enter handling would swallow
          if (e.ctrlKey || e.metaKey) return
          if (typeof local.onKeyDown === "function") local.onKeyDown(e)
        }}
        onClick={(e) => {
          if (dragged) {
            dragged = false
            return
          }
          // A click made by Enter or Space, for which the menu's own key handling has already opened it
          if (e.detail === 0) return
          setOpen((wasOpen) => !wasOpen)
        }}
      />
    )
  }

  return (
    <DropdownMenu open={open()} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        as={Grip}
        class={cn(TOUCH_TARGET_BOX, "cursor-grab touch-none rounded text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", props.class)}
        aria-label={`Reorder ${props.name}`}
        data-test={props["data-test"]}
        data-sortable-control={list.controlKey(props.item.id, "handle")}
      >
        <GripVertical class="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-test={props["data-test"] ? `${props["data-test"]}-menu` : undefined}
        onCloseAutoFocus={(e: Event) => {
          if (!moved) return
          moved = false
          e.preventDefault()
          list.focus(props.item.id, "handle")
        }}
      >
        {/* Index, so that the items aren't remounted when a move rebuilds the list */}
        <Index each={props.menuItems}>
          {(menuItem) => (
            <DropdownMenuItem
              data-test={menuItem()["data-test"]}
              disabled={menuItem().disabled}
              onSelect={() => {
                // Closed before the move, which can move the handle's own element
                setOpen(false)
                moved = true
                untrack(menuItem().onSelect)
                list.moved(props.item.id, "handle")
              }}
            >
              {menuItem().label}
            </DropdownMenuItem>
          )}
        </Index>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export interface SortableMoveButtonProps {
  item: SortableItem
  name: string
  direction: "earlier" | "later"
  orientation: "horizontal" | "vertical"
  /** Omitted when it can't move this way. */
  onMove?: () => void
  "data-test"?: string
  class?: string
}

export function SortableMoveButton(props: SortableMoveButtonProps) {
  const list = useGroup()
  const icon = () => {
    const earlier = props.direction === "earlier"
    return props.orientation === "horizontal" ? (earlier ? ChevronLeft : ChevronRight) : (earlier ? ChevronUp : ChevronDown)
  }
  return (
    <button
      type="button"
      class={cn(
        TOUCH_TARGET_BOX,
        "rounded text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
        props.class,
      )}
      aria-label={`Move ${props.name} ${props.direction}`}
      data-test={props["data-test"]}
      data-sortable-control={list.controlKey(props.item.id, props.direction)}
      disabled={!props.onMove}
      onClick={() => {
        props.onMove?.()
        list.moved(props.item.id, props.direction)
      }}
    >
      <Dynamic component={icon()} class="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
