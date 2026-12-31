import { createSignal, createEffect, createMemo, createUniqueId, on, untrack, For, onMount, onCleanup, JSX } from "solid-js"
import ChevronDown from "lucide-solid/icons/chevron-down"
import Check from "lucide-solid/icons/check"

import { cn } from "@/lib/utils"

type ComboboxProps = {
  value?: string
  onValueChange?: (value: string) => void
  options: string[]
  placeholder?: string
  disabled?: boolean
  class?: string
  id?: string
  "aria-label"?: string
  "aria-invalid"?: "true"
  "aria-describedby"?: string
  "data-test"?: string
  maxLength?: number
  ref?: (element: HTMLInputElement) => void
  /**
   * For adding values one at a time, as a chip list does. Choosing an option, or pressing Enter on typed text, gives
   * it here instead of to onValueChange, and leaving the field gives nothing. Returning true empties the field.
   */
  onPick?: (value: string) => boolean
  /** The text as it is typed. */
  onInput?: (value: string) => void
  /** With onPick, for Escape while no list is shown. Returning true keeps it from a surrounding Modal. */
  onEscape?: () => boolean
}

export function Combobox(props: ComboboxProps) {
  const [inputValue, setInputValue] = createSignal(untrack(() => props.value ?? ""))
  const [open, setOpen] = createSignal(false)
  // False until the user types, so that focusing the input shows every option
  const [filtering, setFiltering] = createSignal(false)
  const [activeIndex, setActiveIndex] = createSignal(-1)
  let containerRef!: HTMLDivElement
  let inputRef!: HTMLInputElement
  let listRef!: HTMLUListElement

  createEffect(on(() => props.value, (value) => { setInputValue(value ?? "") }, { defer: true }))

  const filtered = createMemo(() => {
    if (!filtering()) return props.options
    const q = inputValue().toLowerCase()
    return props.options.filter((o) => o.toLowerCase().includes(q))
  })

  const listId = createUniqueId()
  const listShown = () => open() && filtered().length > 0
  const closeList = () => {
    setOpen(false)
    setFiltering(false)
    setActiveIndex(-1)
  }
  const pick = (value: string) => {
    if (value === "" || props.onPick?.(value) !== true) return
    setInputValue("")
    props.onInput?.("")
  }

  const handleSelect = (option: string) => {
    closeList()
    if (props.onPick != null) {
      pick(option)
      return
    }
    setInputValue(option)
    props.onValueChange?.(option)
  }

  const handleInput: JSX.EventHandler<HTMLInputElement, InputEvent> = (e) => {
    setInputValue(e.currentTarget.value)
    props.onInput?.(e.currentTarget.value)
    setFiltering(true)
    setOpen(true)
    setActiveIndex(-1)
  }

  const handleBlur = (e: FocusEvent) => {
    // Clicking an option moves focus within the container, which isn't leaving the field
    if (containerRef.contains(e.relatedTarget as Node)) return
    closeList()
    if (props.onPick != null) return
    const val = inputValue().trim()
    if (val !== (props.value ?? "")) {
      props.onValueChange?.(val)
    }
  }

  const scrollActiveIntoView = (index: number) => {
    if (!listRef) return
    const items = listRef.querySelectorAll("[role='option']")
    items[index]?.scrollIntoView({ block: "nearest" })
  }

  const handleKeyDown: JSX.EventHandler<HTMLInputElement, KeyboardEvent> = (e) => {
    const options = filtered()
    if (!open() && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true)
      setActiveIndex(0)
      e.preventDefault()
      return
    }
    if (e.key === "ArrowDown") {
      e.preventDefault()
      const next = Math.min(activeIndex() + 1, options.length - 1)
      setActiveIndex(next)
      scrollActiveIntoView(next)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      const prev = Math.max(activeIndex() - 1, 0)
      setActiveIndex(prev)
      scrollActiveIntoView(prev)
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (activeIndex() >= 0 && activeIndex() < options.length) {
        handleSelect(options[activeIndex()])
      } else if (props.onPick != null) {
        closeList()
        pick(inputValue().trim())
      } else {
        const val = inputValue().trim()
        if (val !== (props.value ?? "")) props.onValueChange?.(val)
        setOpen(false)
        setFiltering(false)
        setActiveIndex(-1)
      }
    } else if (e.key === "Escape") {
      // While picking, Escape closes only the innermost thing open: the list, then whatever holds the field
      const handled = props.onPick != null && (listShown() || props.onEscape?.() === true)
      closeList()
      if (handled) {
        e.preventDefault()
        // Keeps this Escape from also closing a surrounding Modal: see SelectTrigger
        e.stopImmediatePropagation()
      }
    } else if (e.key === "Tab") {
      setOpen(false)
      setFiltering(false)
      setActiveIndex(-1)
    }
  }

  // A second click closes the list. The first click on an unfocused input opens it through onFocus, so only
  // a click that starts on the focused input may toggle it.
  let toggleOnClick: boolean | null = null
  const handleInputMouseDown = () => {
    toggleOnClick = document.activeElement === inputRef ? !open() : null
  }
  const handleInputClick = () => {
    if (toggleOnClick == null) return
    setOpen(toggleOnClick)
    if (!toggleOnClick) { setFiltering(false); setActiveIndex(-1) }
    toggleOnClick = null
  }
  const handleChevronClick = () => {
    // Read before focusing, because focusing an unfocused input opens the list
    const wasOpen = open()
    inputRef.focus()
    setOpen(!wasOpen)
    if (wasOpen) { setFiltering(false); setActiveIndex(-1) }
  }

  const handleOutsideClick = (e: MouseEvent) => {
    if (!containerRef?.contains(e.target as Node)) {
      setOpen(false)
      setFiltering(false)
      setActiveIndex(-1)
    }
  }

  onMount(() => document.addEventListener("mousedown", handleOutsideClick))
  onCleanup(() => document.removeEventListener("mousedown", handleOutsideClick))

  return (
    <div data-sem="combobox" ref={containerRef} class={cn("relative", props.class)}>
      {/* The input and chevron overhang this wrapper's 1px border (-my-px), so that each is a full 44px tall */}
      <div
        class="flex h-11 w-full items-center rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 has-[input[aria-invalid=true]]:border-destructive"
      >
        <input
          ref={(element) => {
            inputRef = element
            props.ref?.(element)
          }}
          type="text"
          autocapitalize="sentences"
          role="combobox"
          id={props.id}
          aria-expanded={listShown()}
          aria-controls={listShown() ? listId : undefined}
          aria-label={props["aria-label"]}
          aria-invalid={props["aria-invalid"]}
          aria-describedby={props["aria-describedby"]}
          data-test={props["data-test"]}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex() >= 0 ? `combobox-option-${activeIndex()}` : undefined}
          value={inputValue()}
          onInput={handleInput}
          onFocus={() => { setFiltering(false); setOpen(true) }}
          onMouseDown={handleInputMouseDown}
          onClick={handleInputClick}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          disabled={props.disabled}
          class="-my-px h-[calc(100%+2px)] min-w-0 flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={props.disabled}
          // Keeps focus in the input
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleChevronClick}
          class="-my-px flex h-[calc(100%+2px)] w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground disabled:pointer-events-none"
          aria-label="Toggle options"
          data-test={props["data-test"] == null ? undefined : `${props["data-test"]}-toggle`}
        >
          <ChevronDown class="h-4 w-4" />
        </button>
      </div>

      {listShown() && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          // "Options" is only for a combobox with neither an aria-label nor an id for a <Label> to point at
          aria-label={props["aria-label"] ?? (props.id == null ? "Options" : undefined)}
          aria-labelledby={props["aria-label"] == null && props.id != null ? props.id : undefined}
          class="absolute z-50 max-h-60 w-full overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md mt-1"
        >
          <For each={filtered()}>
            {(option, index) => {
              const isSelected = () => props.onPick == null && option === (props.value ?? inputValue())
              const isActive = () => index() === activeIndex()
              return (
                <li
                  id={`combobox-option-${index()}`}
                  role="option"
                  aria-selected={isSelected()}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index())}
                  onClick={() => handleSelect(option)}
                  class={cn(
                    "relative flex min-h-11 w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none",
                    isActive() ? "bg-accent text-accent-foreground" : "hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  {isSelected() && (
                    <span class="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      <Check class="h-4 w-4" />
                    </span>
                  )}
                  {option}
                </li>
              )
            }}
          </For>
        </ul>
      )}
    </div>
  )
}
