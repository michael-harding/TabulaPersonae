import { Show, splitProps, type ComponentProps, type JSX } from "solid-js"
import { Dynamic } from "solid-js/web"
import Check from "lucide-solid/icons/check"
import Circle from "lucide-solid/icons/circle"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import X from "lucide-solid/icons/x"

import { chipVariants, type ChipVariant } from "@/components/ui/chip"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"

const LEADING_ICON = { add: Plus, edit: Pencil, done: Check } as const

// The pill is drawn inside the control, so the control's focus ring is forwarded onto it
const PILL_FOCUS_RING = "group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2"

type ChipButtonProps = Omit<ComponentProps<"button">, "children"> & {
  "data-test": string
  /** null: none of these, for a chip that shows something, such as what else has a tag */
  action: "add" | "remove" | "edit" | "done" | null
  variant?: ChipVariant
  children?: JSX.Element
}

/**
 * Acts on a single click, with no ConfirmButton, because chip actions are cheap to undo. The pill is drawn
 * inside a box at least 44px tall, so lay chips out with horizontal gap only.
 */
export function ChipButton(props: ChipButtonProps) {
  const [local, others] = splitProps(props, ["action", "variant", "children", "class"])
  const leadingIcon = () => (local.action === "add" || local.action === "edit" || local.action === "done" ? LEADING_ICON[local.action] : null)
  return (
    <button
      type="button"
      data-sem="chip-button"
      class={cn(TOUCH_TARGET_BOX, "group focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50", local.class)}
      {...others}
    >
      <span
        class={cn(
          chipVariants({ variant: local.variant ?? (local.action === "remove" ? "removableSecondary" : "secondary"), interactive: true }),
          PILL_FOCUS_RING,
          "gap-1.5",
          local.action === "remove" && "pr-1.5",
          leadingIcon() && "pl-1.5",
        )}
      >
        <Show when={leadingIcon()}>{(icon) => <Dynamic component={icon()} class="h-3 w-3" aria-hidden="true" />}</Show>
        {local.children}
        {local.action === "remove" && <X class="h-3 w-3" aria-hidden="true" />}
      </span>
    </button>
  )
}

type ToggleChipProps = Omit<ComponentProps<"button">, "children" | "aria-pressed" | "disabled"> & {
  "data-test": string
  pressed: boolean
  variant?: ChipVariant
  /** A locked chip ignores clicks but stays focusable, so wrap it in a Tooltip that says why. */
  locked?: boolean
  pillClass?: string
  children?: JSX.Element
}

/**
 * The leading check keeps the state from being carried by colour alone, and the empty circle in its place
 * when off keeps the width from changing.
 */
export function ToggleChip(props: ToggleChipProps) {
  const [local, others] = splitProps(props, ["pressed", "variant", "locked", "pillClass", "children", "class", "onClick"])
  const handleClick: JSX.EventHandler<HTMLButtonElement, MouseEvent> = (event) => {
    if (local.locked) return
    const onClick = local.onClick
    if (typeof onClick === "function") onClick(event)
  }
  return (
    <button
      type="button"
      data-sem="toggle-chip"
      aria-pressed={local.pressed}
      aria-disabled={local.locked ? "true" : undefined}
      class={cn(TOUCH_TARGET_BOX, "group focus-visible:outline-none", local.locked ? "cursor-not-allowed" : "cursor-pointer", local.class)}
      onClick={handleClick}
      {...others}
    >
      <span
        class={cn(
          chipVariants({ variant: local.pressed ? local.variant ?? "secondary" : "outline", interactive: !local.locked }),
          PILL_FOCUS_RING,
          "gap-0.5",
          !local.pressed && "border-muted-foreground",
          local.locked && "opacity-50",
          local.pillClass,
        )}
      >
        {local.pressed ? <Check class="h-3 w-3" aria-hidden="true" /> : <Circle class="h-3 w-3" aria-hidden="true" />}
        {local.children}
      </span>
    </button>
  )
}

type CheckableChipProps = {
  "data-test": string
  children: JSX.Element
  removeAriaLabel: string
  onRemove: () => void
  checkLabel: string
  checkAriaLabel: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export function CheckableChip(props: CheckableChipProps) {
  return (
    <span class="inline-flex items-center" data-sem="checkable-chip">
      <button
        type="button"
        data-test={`${props["data-test"]}-remove`}
        aria-label={props.removeAriaLabel}
        class={cn(TOUCH_TARGET_BOX, "group justify-end focus-visible:outline-none")}
        onClick={() => props.onRemove()}
      >
        <span class={cn(chipVariants({ variant: "removableSecondary", interactive: true }), PILL_FOCUS_RING, "gap-1.5 rounded-r-none pr-1.5")}>
          {props.children}
          <X class="h-3 w-3" aria-hidden="true" />
        </span>
      </button>
      <label class={cn(TOUCH_TARGET_BOX, "group justify-start cursor-pointer")}>
        <span class={cn(chipVariants({ variant: "outline", interactive: true }), "gap-1.5 rounded-l-none border-secondary pl-1.5 font-normal has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2")}>
          <input
            type="checkbox"
            data-test={`${props["data-test"]}-check`}
            aria-label={props.checkAriaLabel}
            checked={props.checked}
            onChange={(e) => props.onCheckedChange(e.currentTarget.checked)}
            class="h-3 w-3 cursor-pointer accent-primary focus-visible:outline-none"
          />
          {props.checkLabel}
        </span>
      </label>
    </span>
  )
}
