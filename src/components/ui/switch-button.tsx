import { TOUCH_TARGET } from "@/lib/utils"

interface SwitchButtonProps {
  optionA: string
  optionB: string
  value: string
  onChange: (value: string) => void
  id?: string
}

// The two hit areas can overlap when the options are short, which is harmless: both labels toggle the same
// checkbox
const LABEL = `${TOUCH_TARGET} inline-flex items-center justify-center h-6 px-3 text-xs font-semibold tracking-wide transition-all rounded-full cursor-pointer`

export function SwitchButton(props: SwitchButtonProps) {
  const inputId = () => props.id ?? "switch-button"
  const isB = () => props.value === props.optionB

  return (
    <div data-sem="switch-button" class="inline-flex items-center rounded-full bg-muted p-0.5 ring-offset-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2">
      <input
        class="sr-only"
        type="checkbox"
        id={inputId()}
        data-test={props.id ? `switch-button-${props.id}` : "switch-button"}
        checked={isB()}
        onChange={(e) => props.onChange(e.currentTarget.checked ? props.optionB : props.optionA)}
      />
      <label
        class={`${LABEL} ${!isB() ? "bg-primary text-primary-foreground" : "text-white/70"}`}
        for={inputId()}
      >
        {props.optionA}
      </label>
      <label
        class={`${LABEL} ${isB() ? "bg-primary text-primary-foreground" : "text-white/70"}`}
        for={inputId()}
      >
        {props.optionB}
      </label>
    </div>
  )
}
