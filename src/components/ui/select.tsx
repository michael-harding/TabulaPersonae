import {
  createContext,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  createUniqueId,
  useContext,
  For,
  Show,
  JSX,
  ComponentProps,
  splitProps,
  onCleanup,
  onMount,
} from "solid-js"
import type { Component } from "solid-js"
import { Dynamic } from "solid-js/web"
import ChevronDown from "lucide-solid/icons/chevron-down"
import Check from "lucide-solid/icons/check"

import { cn } from "@/lib/utils"

export type SelectIcon = Component<{ class?: string; "aria-hidden"?: "true" }>

export interface SelectOption {
  value: string
  label: string
  /** Never cut short with the label when labelClass limits its width. */
  suffix?: string
  /** Decorative, so hidden from assistive technology. */
  icon?: SelectIcon
  /** Pair it with an icon or srHint: color alone carries no meaning. */
  muted?: boolean
  srHint?: string
  /** Shown in the list only, never in the trigger. */
  detail?: string
}

interface SelectContextType {
  value: () => string | undefined
  onValueChange: (value: string) => void
  open: () => boolean
  setOpen: (open: boolean) => void
  placeholder: () => string | undefined
  disabled: () => boolean
  options: () => SelectOption[]
  optionFor: (value: string | undefined) => SelectOption | undefined
  activeValue: () => string | undefined
  setActiveValue: (value: string | undefined) => void
  optionId: (value: string) => string
  listEl: () => HTMLUListElement | undefined
  setListEl: (el: HTMLUListElement | undefined) => void
  listId: string
  triggerEl: () => HTMLButtonElement | undefined
  setTriggerEl: (el: HTMLButtonElement | undefined) => void
  // A ref, because `data-sem` is stripped from production builds and can't be queried
  rootEl: () => HTMLDivElement | undefined
  // Undefined in production builds, which strip data-test
  testId: () => string | undefined
  setTestId: (id: string | undefined) => void
}

function partHook(testId: string | undefined, part: string) {
  return testId ? `${testId}-${part}` : undefined
}

const SelectContext = createContext<SelectContextType>()

function useSelect() {
  const ctx = useContext(SelectContext)
  if (!ctx) throw new Error("Select components must be used within <Select>")
  return ctx
}

type SelectRootProps = {
  options: SelectOption[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  children?: JSX.Element
  disabled?: boolean
}

export function Select(props: SelectRootProps) {
  const [open, setOpenInternal] = createSignal(false)
  const [internalValue, setInternalValue] = createSignal(props.defaultValue)
  const [explicitActive, setExplicitActive] = createSignal<string | undefined>(undefined)
  const [listEl, setListEl] = createSignal<HTMLUListElement>()
  const [rootEl, setRootEl] = createSignal<HTMLDivElement>()
  const [triggerEl, setTriggerEl] = createSignal<HTMLButtonElement>()
  const [testId, setTestId] = createSignal<string>()
  const baseId = createUniqueId()
  const value = () => props.value ?? internalValue()

  const byValue = createMemo(() => new Map(props.options.map((o) => [o.value, o])))
  const optionFor = (v: string | undefined) => (v == null ? undefined : byValue().get(v))

  const activeValue = createMemo(() => {
    const options = props.options
    if (options.length === 0) return undefined
    const explicit = explicitActive()
    if (explicit != null && byValue().has(explicit)) return explicit
    const current = value()
    return current != null && byValue().has(current) ? current : options[0].value
  })

  // However it closes, the next open must not resume a stale highlight
  const setOpen = (next: boolean) => {
    setOpenInternal(next)
    if (!next) setExplicitActive(undefined)
  }

  const onValueChange = (v: string) => {
    setInternalValue(v)
    props.onValueChange?.(v)
    setOpen(false)
  }

  // Includes the select's own id, because several selects on a page can share option values
  const optionId = (v: string) => `${baseId}-option-${optionSlug(v)}`

  return (
    <SelectContext.Provider value={{
      value, onValueChange, open, setOpen,
      placeholder: () => props.placeholder, disabled: () => props.disabled ?? false,
      options: () => props.options, optionFor,
      activeValue, setActiveValue: setExplicitActive, optionId,
      listEl, setListEl, rootEl,
      listId: `${baseId}-list`, triggerEl, setTriggerEl,
      testId, setTestId,
    }}>
      <div ref={setRootEl} data-sem="select" class="relative">
        {props.children}
      </div>
    </SelectContext.Provider>
  )
}

/** Option values can contain spaces, which an id can't. */
function optionSlug(value: string) {
  return value.replace(/\s+/g, "-")
}

export function SelectTrigger(props: ComponentProps<"button"> & { "data-test"?: string }) {
  const [local, others] = splitProps(props, ["class", "children", "id", "data-test"])
  const ctx = useSelect()
  const fallbackId = createUniqueId()
  createRenderEffect(() => ctx.setTestId(local["data-test"]))

  const moveActive = (delta: number) => {
    const options = ctx.options()
    if (options.length === 0) return
    const current = options.findIndex((o) => o.value === ctx.activeValue())
    const next = current === -1
      ? (delta > 0 ? 0 : options.length - 1)
      : Math.min(Math.max(current + delta, 0), options.length - 1)
    const nextValue = options[next].value
    ctx.setActiveValue(nextValue)
    ctx.listEl()?.querySelector<HTMLElement>(`[data-value="${CSS.escape(nextValue)}"]`)?.scrollIntoView?.({ block: "nearest" })
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (ctx.disabled()) return
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!ctx.open()) {
        ctx.setOpen(true)
        return
      }
      moveActive(e.key === "ArrowDown" ? 1 : -1)
    } else if (e.key === "Enter" || e.key === " ") {
      // With nothing highlighted, the button's own click opens and closes the popup
      if (ctx.open() && ctx.activeValue() != null) {
        e.preventDefault()
        ctx.onValueChange(ctx.activeValue()!)
      }
    } else if (e.key === "Escape") {
      if (ctx.open()) {
        e.preventDefault()
        // Keeps this Escape from also closing a surrounding Modal. Solid delegates keydown to a document
        // listener, and the Modal's handler may be another listener on that same node, which only
        // stopImmediatePropagation blocks.
        e.stopImmediatePropagation()
        ctx.setOpen(false)
      }
    } else if (e.key === "Tab") {
      if (ctx.open()) ctx.setOpen(false)
    }
  }

  return (
    // A select-only combobox (ARIA 1.2), because the button role does not allow aria-activedescendant. A
    // combobox is not named by its content, so every use needs a <Label for> or an aria-label.
    <button
      ref={ctx.setTriggerEl}
      type="button"
      role="combobox"
      id={local.id ?? fallbackId}
      data-test={local["data-test"]}
      aria-expanded={ctx.open()}
      aria-haspopup="listbox"
      aria-controls={ctx.open() ? ctx.listId : undefined}
      aria-activedescendant={ctx.open() && ctx.activeValue() != null ? ctx.optionId(ctx.activeValue()!) : undefined}
      disabled={ctx.disabled()}
      onClick={() => !ctx.disabled() && ctx.setOpen(!ctx.open())}
      onKeyDown={handleKeyDown}
      class={cn(
        "flex h-11 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive [&>span]:line-clamp-1",
        local.class
      )}
      {...others}
    >
      {local.children}
      <ChevronDown class="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  )
}

function OptionContent(props: { option: SelectOption; labelClass?: string }) {
  const ctx = useSelect()
  return (
    <>
      <Show when={props.labelClass} fallback={props.option.label}>
        <span class={props.labelClass} data-test={partHook(ctx.testId(), "value-label")}>{props.option.label}</span>
      </Show>
      <Show when={props.option.suffix}>{(suffix) => <> {suffix()}</>}</Show>
      <Show when={props.option.srHint}>{(hint) => <span class="sr-only"> {hint()}</span>}</Show>
      <Show when={props.option.icon}>
        {(icon) => <Dynamic component={icon()} class="ml-1 inline-block h-3.5 w-3.5 align-[-0.125em]" aria-hidden="true" />}
      </Show>
    </>
  )
}

/**
 * labelClass styles the label only, so that a narrow trigger can cut it short while the suffix stays
 * readable.
 */
export function SelectValue(props: { placeholder?: string; labelClass?: string }) {
  const ctx = useSelect()
  const selected = () => ctx.optionFor(ctx.value())
  return (
    <span class={cn("flex-1 text-left", selected()?.muted && "text-muted-foreground")}>
      <Show
        when={selected()}
        // "" means nothing selected, so it must fall through to the placeholder. A value no option lists
        // (imported data) is shown as it is.
        fallback={ctx.value() || props.placeholder || ctx.placeholder() || ""}
      >
        {(option) => <OptionContent option={option()} labelClass={props.labelClass} />}
      </Show>
    </span>
  )
}

export function SelectContent(props: Omit<ComponentProps<"ul">, "children">) {
  const [local, others] = splitProps(props, ["class"])
  const ctx = useSelect()

  // Counting the trigger as outside would close the list on mousedown, then reopen it on click
  const handleOutsideClick = (e: MouseEvent) => {
    if (!ctx.rootEl()?.contains(e.target as Node)) {
      ctx.setOpen(false)
    }
  }

  onMount(() => document.addEventListener("mousedown", handleOutsideClick))
  onCleanup(() => document.removeEventListener("mousedown", handleOutsideClick))

  // Opens below the trigger and left-aligned with it unless that doesn't fit. Never scrolls the page, which
  // would move the trigger out from under the pointer.
  const [placement, setPlacement] = createSignal({ above: false, alignEnd: false })
  createEffect(() => {
    const list = ctx.open() ? ctx.listEl() : undefined
    const trigger = ctx.triggerEl()
    if (!list || !trigger) return setPlacement({ above: false, alignEnd: false })
    const bounds = visibleBounds(ctx.rootEl() ?? trigger)
    const box = list.getBoundingClientRect()
    const triggerBox = trigger.getBoundingClientRect()
    const roomBelow = bounds.bottom - triggerBox.bottom
    const roomAbove = triggerBox.top - bounds.top
    setPlacement({
      above: box.bottom > bounds.bottom && roomAbove > roomBelow,
      alignEnd: box.right > bounds.right,
    })
  })

  return (
    // Not positioned itself, so that the list is placed against the whole select
    <div>
      {/* Mounted only while open, so that a closed select costs one trigger however long its list */}
      <Show when={ctx.open()}>
        <ul
          ref={ctx.setListEl}
          id={ctx.listId}
          role="listbox"
          aria-label={ctx.triggerEl()?.getAttribute("aria-label") ?? undefined}
          aria-labelledby={ctx.triggerEl()?.hasAttribute("aria-label") ? undefined : ctx.triggerEl()?.id}
          class={cn(
            "absolute z-50 max-h-96 min-w-[8rem] w-full overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md mt-1",
            placement().above && "bottom-full mb-1 mt-0",
            placement().alignEnd && "right-0",
            local.class
          )}
          {...others}
        >
          <For each={ctx.options()}>{(option) => <SelectItem option={option} />}</For>
        </ul>
      </Show>
    </div>
  )
}

function visibleBounds(el: Element) {
  const bounds = { top: 0, bottom: document.documentElement.clientHeight, right: document.documentElement.clientWidth }
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node)
    if (!/auto|scroll|hidden|clip/.test(overflowX + overflowY)) continue
    const box = node.getBoundingClientRect()
    bounds.top = Math.max(bounds.top, box.top)
    bounds.bottom = Math.min(bounds.bottom, box.bottom)
    bounds.right = Math.min(bounds.right, box.right)
  }
  return bounds
}

function SelectItem(props: { option: SelectOption }) {
  const ctx = useSelect()
  const isSelected = () => ctx.value() === props.option.value
  const isActive = () => ctx.activeValue() === props.option.value
  return (
    <li
      id={ctx.optionId(props.option.value)}
      data-value={props.option.value}
      role="option"
      aria-selected={isSelected()}
      onClick={() => ctx.onValueChange(props.option.value)}
      // Not mouseenter: keyboard navigation scrolls the list under a still cursor, and the synthetic
      // mouseenter that browsers then fire would fight the keyboard
      onMouseMove={() => ctx.setActiveValue(props.option.value)}
      class={cn(
        "menu-item relative flex min-h-11 w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground hover:bg-accent hover:text-accent-foreground",
        props.option.muted && "text-muted-foreground",
        isActive() && "bg-accent text-accent-foreground",
      )}
    >
      {isSelected() && (
        <span class="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
          <Check class="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <span>
        <OptionContent option={props.option} />
        <Show when={props.option.detail}>
          {(detail) => <span class="block text-xs text-muted-foreground" data-test={partHook(ctx.testId(), `option-${optionSlug(props.option.value)}-detail`)}>{detail()}</span>}
        </Show>
      </span>
    </li>
  )
}
