import { createEffect, createSignal, For, Match, Show, Switch, type JSX } from "solid-js"
import X from "lucide-solid/icons/x"

import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { ChipButton } from "@/components/ui/chip-button"
import { Combobox } from "@/components/ui/combobox"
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

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

type ChipListEditorProps<T extends string> = {
  "data-test": string
  label: string
  heading?: boolean
  labelClass?: string
  /** Singular, e.g. "language". Names the controls: "Add language". */
  itemLabel: string
  /** Must be unique, since a value is removed by what it is. Give values that read the same an optionLabel. */
  values: T[]
  onChange: (next: T[]) => void
  /** Without it, any typed text can be added. */
  options?: T[]
  /** Only with `options`. */
  allowCustom?: boolean
  /**
   * Only without `options`: offered as the text is typed, those not in the list yet, though any text can still be
   * added. Typed text that matches one, ignoring case, is added as the suggestion is written.
   */
  suggestions?: T[]
  /** The most values the list can hold: at that many, nothing more can be added. */
  max?: number
  /** Of typed text. */
  maxLength?: number
  /** The menu entry that opens the input, when `allowCustom`. "Custom…" when not given. */
  customLabel?: string
  /**
   * Only without `options`, for a list that is always editable and would otherwise always show an empty
   * input.
   */
  addOpensInput?: boolean
  inputAccessory?: JSX.Element
  /**
   * Replaces onChange for typed text, for a value made from more than the text. Returning false keeps the
   * text in the input.
   */
  onAdd?: (text: string) => boolean
  /** Called whether or not anything was added. */
  onInputClose?: () => void
  optionLabel?: (value: T) => string
  placeholder?: string
  variant?: keyof typeof REMOVE_VARIANT
  /** Read-only, since they come from elsewhere (a feature, an item). */
  grantedValues?: string[]
  grantedTooltip?: (value: string) => string
  emptyText?: string
  editing?: boolean
  /**
   * Makes each chip show something about its value, such as what else has a tag. The chips are outlined, and
   * an Edit chip switches them to removing their values until Done, so give a filled `variant` for that mode
   * to stand apart. Not with renderChip.
   */
  show?: { onClick: (value: T) => void; label: (value: T) => string }
  renderChip?: (value: T, remove: () => void) => JSX.Element
  /** Each value on a row of its own, for a renderChip bigger than a chip (a card). */
  stacked?: boolean
}

/**
 * An input opened on request closes only when something is added or it is cancelled, not on blur: focus can
 * leave it by a slip of the keyboard, or for a rulebook in another window.
 */
export function ChipListEditor<T extends string>(props: ChipListEditorProps<T>) {
  const [newValue, setNewValue] = createSignal("")
  const [customOpen, setCustomOpen] = createSignal(false)
  // Set while the input closes, so that the label's "+ Add" chip takes focus when it reappears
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
  const inputOnRequest = () => !!props.options || !!props.addOpensInput
  const cancelLabel = () => `Cancel adding ${props.itemLabel}`
  const full = () => props.max != null && props.values.length >= props.max
  const canAdd = () => editing() && !full()
  const [removing, setRemoving] = createSignal(false)
  const removable = () => editing() && (!props.show || removing())
  const canEdit = () => editing() && !!props.show && props.values.length > 0
  const editLabel = () => `${removing() ? "Done editing" : "Edit"} ${props.label.toLowerCase()}`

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
  createEffect(() => {
    if (!canEdit()) setRemoving(false)
  })

  const trimmed = () => newValue().trim()
  const addText = (text: string, refocus: boolean): boolean => {
    const typed = text.trim()
    if (!typed) return false
    if (props.onAdd) {
      if (!props.onAdd(typed)) return false
    } else {
      if (held(typed) != null) return false
      add(((props.options ?? props.suggestions)?.find((option) => sameText(option, typed)) ?? typed) as T)
    }
    setNewValue("")
    closeCustom(refocus)
    return true
  }
  const addTyped = (refocus = true) => void addText(newValue(), refocus)
  const unheldSuggestions = () => (props.suggestions ?? []).filter((suggestion) => held(suggestion) == null)

  // Typed text that hasn't been added would be lost on leaving the tab, so the sheet asks about it as it
  // does about a form's own changes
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
      <div class="flex items-center gap-2">
        <Show when={props.heading} fallback={<Label class={cn("text-xs", props.labelClass)}>{props.label}</Label>}>
          <h2 class={cn("font-semibold", props.labelClass)}>{props.label}</h2>
        </Show>
        <Show when={canAdd() && !customOpen() && props.options}>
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
                    {props.customLabel ?? "Custom…"}
                  </DropdownMenuItem>
                </Show>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </Show>
        <Show when={canAdd() && !customOpen() && !props.options && props.addOpensInput}>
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
        <Show when={canEdit()}>
          <Tooltip content={editLabel()}>
            <ChipButton
              data-test={`${props["data-test"]}-edit`}
              action={removing() ? "done" : "edit"}
              variant="outline"
              aria-label={editLabel()}
              onClick={() => setRemoving(!removing())}
            >
              {removing() ? "Done" : "Edit"}
            </ChipButton>
          </Tooltip>
        </Show>
      </div>
      <Show when={!isEmpty() || props.emptyText}>
        <div class={cn(props.stacked ? "flex flex-col gap-2" : "flex flex-wrap items-center", !props.stacked && (editing() || props.show ? "gap-x-2" : "gap-2"))}>
          <Show when={isEmpty()}>
            <span class="text-sm text-muted-foreground">{props.emptyText}</span>
          </Show>
          <For each={props.values}>
            {(value) => (
              <Switch>
                <Match when={!removable() && props.show}>
                  {(show) => (
                    <ChipButton
                      data-test={`${props["data-test"]}-show-${value}`}
                      action={null}
                      variant="outline"
                      aria-label={show().label(value)}
                      onClick={() => show().onClick(value)}
                    >
                      {text(value)}
                    </ChipButton>
                  )}
                </Match>
                <Match when={!editing()}>
                  <Chip variant={variant()}>{text(value)}</Chip>
                </Match>
                <Match when={props.renderChip}>{props.renderChip!(value, () => remove(value))}</Match>
                <Match when={true}>
                  <ChipButton
                    data-test={`${props["data-test"]}-remove-${value}`}
                    action="remove"
                    variant={REMOVE_VARIANT[variant()]}
                    aria-label={`Remove ${props.itemLabel} ${text(value)}`}
                    onClick={() => remove(value)}
                  >
                    {text(value)}
                  </ChipButton>
                </Match>
              </Switch>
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
      <Show when={canAdd() && (!inputOnRequest() || customOpen())}>
        <div class="flex flex-wrap items-center gap-2">
          <Show
            when={props.suggestions}
            fallback={
              <Input
                ref={(el: HTMLInputElement) => { if (customOpen()) queueMicrotask(() => el.focus()) }}
                data-test={`${props["data-test"]}-input`}
                aria-label={`New ${props.itemLabel}`}
                placeholder={props.placeholder}
                maxLength={props.maxLength}
                value={newValue()}
                onInput={(e) => setNewValue(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addTyped()
                  } else if (e.key === "Escape" && customOpen()) {
                    e.preventDefault()
                    // Keeps this Escape from also closing a surrounding Modal: see SelectTrigger
                    e.stopImmediatePropagation()
                    closeCustom(true)
                  }
                }}
                class="flex-1 min-w-32"
              />
            }
          >
            <Combobox
              ref={(el) => { if (customOpen()) queueMicrotask(() => el.focus()) }}
              data-test={`${props["data-test"]}-input`}
              aria-label={`New ${props.itemLabel}`}
              placeholder={props.placeholder}
              maxLength={props.maxLength}
              options={unheldSuggestions()}
              value={newValue()}
              onInput={setNewValue}
              onPick={(value) => addText(value, true)}
              onEscape={() => {
                if (!customOpen()) return false
                closeCustom(true)
                return true
              }}
              class="flex-1 min-w-32"
            />
          </Show>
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
