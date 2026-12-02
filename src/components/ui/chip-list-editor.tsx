import { createEffect, createSignal, For, Show, type JSX } from "solid-js"
import X from "lucide-solid/icons/x"

import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { ChipButton } from "@/components/ui/chip-button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip } from "@/components/ui/tooltip"
import { useUnsavedChanges } from "@/lib/unsaved-changes-context"
import { cn } from "@/lib/utils"

const REMOVE_VARIANT = {
  secondary: "removableSecondary",
  outline: "removableOutline",
  destructive: "destructive",
} as const

// Values are compared ignoring case and surrounding space, so "fire" and "Fire" are one entry.
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

type ChipListEditorProps<T extends string> = {
  /**
   * Page-unique, and the prefix of the hooks inside: the add chip is `${id}-add`, the text input
   * `${id}-input`, its cancel button `${id}-cancel`, each chip `${id}-remove-${value}`, each menu
   * option `${id}-option-${value}`, and the menu's custom entry `${id}-custom`.
   */
  "data-test": string
  label: string
  /** Render the label as a section heading rather than a form-field label. */
  heading?: boolean
  labelClass?: string
  /** Singular noun for one value, e.g. "language" — names the controls ("Add language", "Remove language Elvish"). */
  itemLabel: string
  /** No two the same: a value is removed by what it is. Give values that read the same an optionLabel. */
  values: T[]
  /** Called with the whole list after a value is added or removed. */
  onChange: (next: T[]) => void
  /**
   * The closed set of values to pick from. When given, the "+ Add" chip opens a menu of them
   * (picking a value already in the list removes it); when omitted, any typed text can be added.
   */
  options?: T[]
  /**
   * With `options`: also accept values outside the set. The menu ends with a "Custom…" entry
   * that swaps the menu's "+ Add" chip for the free-text input and its "+ Add" chip.
   */
  allowCustom?: boolean
  /**
   * Without `options`: keep the free-text input hidden until the "+ Add" chip beside the label is
   * clicked, as the "Custom…" entry does, for a list that is always editable and would otherwise
   * always show an empty input.
   */
  addOpensInput?: boolean
  /** A control between the free-text input and its "+ Add" chip, e.g. a select for more of the value to add. */
  inputAccessory?: JSX.Element
  /**
   * Adds typed text in place of onChange, for a value made from more than the text (e.g. with the
   * inputAccessory). Returns whether it was added: false, as for a duplicate, keeps the text in the input.
   */
  onAdd?: (text: string) => boolean
  /** Called when a free-text input shown on request closes, with or without adding: the place to reset the inputAccessory. */
  onInputClose?: () => void
  /** Display text for a value, when it differs from the value itself. */
  optionLabel?: (value: T) => string
  /** Placeholder for the free-text input. */
  placeholder?: string
  /** Chip colour. Defaults to "secondary". */
  variant?: keyof typeof REMOVE_VARIANT
  /** Values that come from elsewhere (a feature, an item) — shown as read-only chips after the editable ones. */
  grantedValues?: string[]
  grantedTooltip?: (value: string) => string
  /** Shown in place of the chips when there are none. */
  emptyText?: string
  /** False shows the values as display chips with no add/remove controls. Defaults to true. */
  editing?: boolean
  /** Replaces the default remove chip for a value while editing, e.g. with a CheckableChip. */
  renderChip?: (value: T, remove: () => void) => JSX.Element
}

/**
 * The one editor for a list of values shown as chips — proficiencies, languages, resistances,
 * immunities, conditions, advantage/disadvantage. Values are removed by clicking their chip and
 * added through a single "+ Add" chip: next to the label, opening a menu, for a closed list; or
 * beside a text input for free text. A closed list that allows custom values shows one or the
 * other, never both, and so does free text with `addOpensInput`. An input opened that way stays
 * until something is added or it is cancelled, not just left: focus can leave it by a slip of the
 * keyboard, or for a rulebook in another window. With `editing` false it is the matching read-only
 * display.
 */
export function ChipListEditor<T extends string>(props: ChipListEditorProps<T>) {
  const [newValue, setNewValue] = createSignal("")
  const [customOpen, setCustomOpen] = createSignal(false)
  // Set while the input closes, so the label's "+ Add" chip takes focus when it reappears.
  let refocusMenu = false
  const refocusAddChip = (el: HTMLButtonElement) => {
    if (!refocusMenu) return
    refocusMenu = false
    // The ref runs before the chip is in the document; focus it once it is.
    queueMicrotask(() => el.focus())
  }
  const editing = () => props.editing ?? true
  const variant = () => props.variant ?? "secondary"
  const text = (value: T) => props.optionLabel?.(value) ?? value
  const addLabel = () => `Add ${props.itemLabel}`
  const isEmpty = () => props.values.length === 0 && (props.grantedValues ?? []).length === 0
  // Whether the input stays hidden until asked for: by the menu's "Custom…" entry, or by the
  // label's "+ Add" chip with addOpensInput
  const inputOnRequest = () => !!props.options || !!props.addOpensInput
  const cancelLabel = () => `Cancel adding ${props.itemLabel}`

  const held = (value: string) => props.values.find((existing) => sameText(existing, value))
  const add = (value: T) => props.onChange([...props.values, value])
  const remove = (value: T) => props.onChange(props.values.filter((existing) => existing !== value))
  const toggle = (option: T) => {
    const existing = held(option)
    // `!= null`, not truthiness: an empty-string value is still a held value.
    if (existing != null) remove(existing)
    else add(option)
  }

  const closeCustom = (refocus: boolean) => {
    if (!customOpen()) return
    refocusMenu = refocus
    setCustomOpen(false)
    setNewValue("")
    props.onInputClose?.()
  }
  createEffect(() => {
    if (editing()) return
    closeCustom(false)
    setNewValue("")
  })

  const trimmed = () => newValue().trim()
  const addTyped = (refocus = true) => {
    const typed = trimmed()
    if (!typed) return
    if (props.onAdd) {
      if (!props.onAdd(typed)) return
    } else {
      if (held(typed) != null) return
      // Typing an option's name in any case adds the option itself, not a second spelling of it.
      add((props.options?.find((option) => sameText(option, typed)) ?? typed) as T)
    }
    setNewValue("")
    closeCustom(refocus)
  }

  // Typed text is added only by Enter or the "+ Add" chip, so the sheet asks about it before it
  // would be lost (leaving the tab, a rest), as it does about the form's own unsaved changes.
  // Saving adds it, unless the list already holds it; either way the input is left empty.
  useUnsavedChanges().registerPendingInput({
    hasChanges: () => editing() && trimmed() !== "",
    save: () => {
      addTyped(false)
      setNewValue("")
      closeCustom(false)
    },
    discard: () => {
      setNewValue("")
      closeCustom(false)
    },
  })

  return (
    <div class={props.heading ? "space-y-3" : "space-y-1"} data-sem="chip-list-editor" data-test={props["data-test"]}>
      <div class="flex items-center justify-between gap-2">
        <Show when={props.heading} fallback={<Label class={cn("text-xs", props.labelClass)}>{props.label}</Label>}>
          <h2 class={cn("font-semibold", props.labelClass)}>{props.label}</h2>
        </Show>
        <Show when={editing() && !customOpen() && props.options}>
          {(options) => (
            <DropdownMenu>
              <Tooltip content={addLabel()}>
                <DropdownMenuTrigger
                  as={ChipButton}
                  ref={refocusAddChip}
                  data-test={`${props["data-test"]}-add`}
                  action="add"
                  variant="outline"
                  aria-label={addLabel()}
                >
                  Add
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent>
                <For each={options()}>
                  {(option) => (
                    <DropdownMenuItem
                      data-test={`${props["data-test"]}-option-${option}`}
                      onSelect={() => toggle(option)}
                      class={held(option) != null ? "text-primary font-medium" : ""}
                    >
                      {text(option)}
                      <Show when={held(option) != null}>
                        <span class="ml-auto text-primary">✓</span>
                      </Show>
                    </DropdownMenuItem>
                  )}
                </For>
                <Show when={props.allowCustom}>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem data-test={`${props["data-test"]}-custom`} onSelect={() => setCustomOpen(true)}>
                    Custom…
                  </DropdownMenuItem>
                </Show>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </Show>
        <Show when={editing() && !customOpen() && !props.options && props.addOpensInput}>
          <Tooltip content={addLabel()}>
            <ChipButton
              ref={refocusAddChip}
              data-test={`${props["data-test"]}-add`}
              action="add"
              variant="outline"
              aria-label={addLabel()}
              onClick={() => setCustomOpen(true)}
            >
              Add
            </ChipButton>
          </Tooltip>
        </Show>
      </div>
      <Show when={!isEmpty() || props.emptyText}>
        <div class={cn("flex flex-wrap items-center", editing() ? "gap-x-2" : "gap-2")}>
          <Show when={isEmpty()}>
            <span class="text-sm text-muted-foreground">{props.emptyText}</span>
          </Show>
          <For each={props.values}>
            {(value) => (
              <Show when={editing()} fallback={<Chip variant={variant()}>{text(value)}</Chip>}>
                <Show
                  when={!props.renderChip}
                  fallback={props.renderChip!(value, () => remove(value))}
                >
                  <ChipButton
                    data-test={`${props["data-test"]}-remove-${value}`}
                    action="remove"
                    variant={REMOVE_VARIANT[variant()]}
                    aria-label={`Remove ${props.itemLabel} ${text(value)}`}
                    onClick={() => remove(value)}
                  >
                    {text(value)}
                  </ChipButton>
                </Show>
              </Show>
            )}
          </For>
          <For each={props.grantedValues}>
            {(value) => (
              <Tooltip content={props.grantedTooltip?.(value) ?? "Granted automatically"} triggerFocusable>
                <Chip variant="secondary">{value}</Chip>
              </Tooltip>
            )}
          </For>
        </div>
      </Show>
      <Show when={editing() && (!inputOnRequest() || customOpen())}>
        {/* Wraps rather than squeezing the input when an accessory leaves it too little room */}
        <div class="flex flex-wrap items-center gap-2">
          <Input
            ref={(el: HTMLInputElement) => { if (customOpen()) queueMicrotask(() => el.focus()) }}
            data-test={`${props["data-test"]}-input`}
            aria-label={`New ${props.itemLabel}`}
            placeholder={props.placeholder}
            value={newValue()}
            onInput={(e) => setNewValue(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                addTyped()
              } else if (e.key === "Escape" && customOpen()) {
                e.preventDefault()
                // Only the custom input should close, not a surrounding Modal — see SelectTrigger.
                e.stopImmediatePropagation()
                closeCustom(true)
              }
            }}
            class="flex-1 min-w-32"
          />
          {props.inputAccessory}
          <div class="flex items-center">
            <Show when={inputOnRequest()}>
              <Tooltip content={cancelLabel()}>
                <Button
                  data-test={`${props["data-test"]}-cancel`}
                  variant="ghost"
                  size="bareIcon"
                  aria-label={cancelLabel()}
                  onClick={() => closeCustom(true)}
                >
                  <X class="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            </Show>
            <Tooltip content={addLabel()}>
              <ChipButton
                data-test={`${props["data-test"]}-add`}
                action="add"
                variant="outline"
                aria-label={addLabel()}
                disabled={!trimmed()}
                onClick={() => addTyped()}
              >
                Add
              </ChipButton>
            </Tooltip>
          </div>
        </div>
      </Show>
    </div>
  )
}
