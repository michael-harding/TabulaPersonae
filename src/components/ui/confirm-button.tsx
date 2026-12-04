import { createSignal, onCleanup, Show, splitProps, type JSX } from "solid-js"

import { Button, type ButtonProps } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// A second click sooner than this is the tail of an accidental double click. The click event's own count
// (`detail`) can't tell: it follows the system's double-click interval, which some users set to several
// seconds.
export const CONFIRM_GUARD_MS = 500
// An armed button reverts on its own, so that a forgotten "Confirm" can't be hit much later by accident
export const CONFIRM_TIMEOUT_MS = 4000

type ConfirmButtonProps = Omit<ButtonProps, "onClick" | "aria-label" | "children"> & {
  "data-test": string
  verb: string
  subject?: string
  onConfirm: () => void
  /** Runs on every click, not only the confirming one. */
  onClick?: (e: MouseEvent) => void
  children: JSX.Element
}

/** For every destructive action (delete, remove). */
export function ConfirmButton(props: ConfirmButtonProps) {
  const [local, others] = splitProps(props, ["verb", "subject", "onConfirm", "onClick", "children", "class", "variant", "disabled"])
  const [armed, setArmed] = createSignal(false)
  let ref: HTMLButtonElement | undefined
  let armedAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const onOutsidePointer = (e: PointerEvent) => {
    if (ref && !ref.contains(e.target as Node)) disarm()
  }

  const disarm = () => {
    setArmed(false)
    clearTimeout(timer)
    document.removeEventListener("pointerdown", onOutsidePointer, true)
  }

  const arm = () => {
    setArmed(true)
    armedAt = performance.now()
    timer = setTimeout(disarm, CONFIRM_TIMEOUT_MS)
    document.addEventListener("pointerdown", onOutsidePointer, true)
  }

  onCleanup(disarm)

  const handleClick = (e: MouseEvent) => {
    local.onClick?.(e)
    if (!armed()) {
      arm()
      return
    }
    if (performance.now() - armedAt < CONFIRM_GUARD_MS) return
    disarm()
    local.onConfirm()
  }

  const name = (verb: string) => (local.subject ? `${verb} ${local.subject}` : verb)
  const confirmText = () => `Confirm ${local.verb}`

  return (
    <Button
      ref={ref}
      type="button"
      {...others}
      variant={armed() ? "destructive" : local.variant}
      disabled={local.disabled}
      aria-label={armed() ? name(confirmText()) : name(local.verb)}
      data-armed={armed() ? "" : undefined}
      class={cn(local.class, armed() && "w-auto px-2 text-xs whitespace-nowrap bg-destructive text-destructive-foreground hover:bg-destructive hover:text-destructive-foreground")}
      onClick={handleClick}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Escape" && armed()) {
          e.preventDefault()
          // Keeps this Escape from also closing a surrounding Modal: see SelectTrigger
          e.stopImmediatePropagation()
          disarm()
        } else if (e.repeat && (e.key === "Enter" || e.key === " ")) {
          // A held key must not both arm and confirm
          e.preventDefault()
        }
      }}
      onFocusOut={() => disarm()}
    >
      <Show when={armed()} fallback={local.children}>
        {confirmText()}
      </Show>
    </Button>
  )
}
