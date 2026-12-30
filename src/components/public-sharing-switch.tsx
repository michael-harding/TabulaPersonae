import { createEffect, on, Show } from "solid-js"

import { useAuth } from "@/lib/auth-context"
import { Label } from "@/components/ui/label"
import { SwitchButton } from "@/components/ui/switch-button"
import { VERIFY_EMAIL_MESSAGE } from "@/components/email-verification-notice"

interface PublicSharingSwitchProps {
  /** The switch's id, which also names its test hook. */
  id: string
  isPublic: boolean
  onChange: (isPublic: boolean) => void
  /** The test hook of the reason shown instead of the switch. */
  unverifiedTestId: string
}

/**
 * The Share publicly switch of a character or campaign. The rules refuse to start sharing until the address is
 * verified, so an unverified account sees why instead, unless it shares already and can still stop.
 */
export function PublicSharingSwitch(props: PublicSharingSwitchProps) {
  const { emailVerified } = useAuth()
  const shown = () => emailVerified() || props.isPublic
  // undefined until rendered
  let reason: HTMLParagraphElement | undefined
  let turnedOff = false

  // ACCESSIBILITY.md §7: stopping sharing on an unverified account replaces the switch with the reason, so focus goes
  // to it rather than to the page
  createEffect(on(shown, (now, before) => {
    const focusLost = document.activeElement == null || document.activeElement === document.body
    if (before === true && !now && turnedOff && focusLost) reason?.focus()
    turnedOff = false
  }))

  const change = (value: string) => {
    turnedOff = value === "Off"
    props.onChange(value === "On")
  }

  return (
    <Show
      when={shown()}
      fallback={<p ref={reason} tabIndex={-1} data-test={props.unverifiedTestId} class="text-sm text-muted-foreground focus:outline-none">{VERIFY_EMAIL_MESSAGE}</p>}
    >
      <div class="flex items-center gap-3">
        <Label class="text-sm whitespace-nowrap">Share publicly</Label>
        <SwitchButton optionA="Off" optionB="On" value={props.isPublic ? "On" : "Off"} onChange={change} id={props.id} />
      </div>
    </Show>
  )
}
