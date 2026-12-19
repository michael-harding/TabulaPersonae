import { Checkbox as CheckboxPrimitive } from "@kobalte/core/checkbox"
import { ComponentProps, JSX, Show, splitProps } from "solid-js"
import { Dynamic } from "solid-js/web"
import Check from "lucide-solid/icons/check"

import { cn, TOUCH_TARGET, TOUCH_TARGET_BOX } from "@/lib/utils"

type CheckboxProps = ComponentProps<typeof CheckboxPrimitive> & {
  "data-test": string
  class?: string
  label?: JSX.Element
  labelClass?: string
  labelTestId?: string
  /**
   * For a label that doubles as a card's title. The heading wraps a real <label>, so assistive tech doesn't
   * see a second control.
   */
  labelHeading?: "h2" | "h3" | "h4"
  /**
   * Pulls the 44px touch box 14px back, so that the visible square lines up with the text below it. Only
   * where nothing interactive sits in those 14px.
   */
  flush?: boolean
  containerClass?: string
}

/**
 * Pass clickable text as `label`; never wrap Checkbox in your own <label>. A real click on the square would
 * then fire both Kobalte's own toggle and the browser's label forwarding, which cancel out, while a
 * synthetic fireEvent.click in a test still passes.
 */
export function Checkbox(props: CheckboxProps) {
  const [local, rest] = splitProps(props, ["class", "label", "labelClass", "labelTestId", "labelHeading", "flush", "containerClass"])
  const [inputAttrs, others] = splitProps(rest, ["id", "aria-label"])
  const label = () => (
    <CheckboxPrimitive.Label
      data-test={local.labelTestId}
      // TOUCH_TARGET widens a label shorter than 44px, such as "Ally", to a full touch target
      class={cn(TOUCH_TARGET, "inline-flex min-h-11 items-center", local.labelClass ?? "text-xs text-muted-foreground cursor-pointer select-none")}
    >
      {local.label}
    </CheckboxPrimitive.Label>
  )
  return (
    <CheckboxPrimitive
      data-sem="checkbox"
      class={cn("group/checkbox inline-flex items-center", local.flush && "-ml-3.5", local.containerClass)}
      {...others}
    >
      {/* Focus lands on this hidden input, so the visible square shows the ring through the root */}
      <CheckboxPrimitive.Input {...inputAttrs} />
      <span class={TOUCH_TARGET_BOX}>
      <CheckboxPrimitive.Control
        data-test={`${props["data-test"]}-control`}
        class={cn(
          TOUCH_TARGET,
          "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background group-has-[:focus-visible]/checkbox:ring-2 group-has-[:focus-visible]/checkbox:ring-ring group-has-[:focus-visible]/checkbox:ring-offset-2 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[checked]:bg-primary data-[checked]:text-primary-foreground",
          local.class
        )}
      >
        <CheckboxPrimitive.Indicator class="flex items-center justify-center text-current">
          <Check class="h-4 w-4" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Control>
      </span>
      <Show when={local.label}>
        {/* Overlaps the checkbox's 44px box by 8px, which is harmless because both toggle the same checkbox */}
        <Show when={local.labelHeading} fallback={<span class="-ml-2 inline-flex">{label()}</span>}>
          <Dynamic component={local.labelHeading} class="-ml-2 inline-flex">{label()}</Dynamic>
        </Show>
      </Show>
    </CheckboxPrimitive>
  )
}
