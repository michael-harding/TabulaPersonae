import { createEffect, createSignal, on, Show } from "solid-js"
import Mail from "lucide-solid/icons/mail"

import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth-context"
import { authErrorCode, verificationEmailErrorMessage } from "@/lib/auth-errors"
import { Button } from "@/components/ui/button"

/** Also the reason given wherever a control is held back until the address is verified. */
export const VERIFY_EMAIL_MESSAGE = "Verify your email to share characters and use campaigns."

/**
 * Shown above every page to a signed-in account whose email address isn't verified, with ways to send the email
 * again and to check once it has been used. `onHidden` is called when it goes away, which may take focus with it.
 */
export default function EmailVerificationNotice(props: { onHidden?: () => void }) {
  const { user, emailVerified, resendVerificationEmail, refreshEmailVerified } = useAuth()
  const shown = () => user() != null && !emailVerified()
  const [busy, setBusy] = createSignal(false)
  const [status, setStatus] = createSignal("")

  createEffect(on(shown, (now, before) => {
    if (before === true && !now) props.onHidden?.()
    if (now) setStatus("")
  }))

  const address = () => user()?.email ?? "your email address"

  // Not disabled while busy: a disabled button would drop the focus of whoever just pressed it
  const resend = async () => {
    if (busy()) return
    setBusy(true)
    setStatus("")
    try {
      await resendVerificationEmail()
      setStatus(`We've sent a new link to ${address()}. It can take a few minutes to arrive.`)
    } catch (error) {
      // resendVerificationEmail has logged it
      setStatus(verificationEmailErrorMessage(authErrorCode(error)))
    } finally {
      setBusy(false)
    }
  }

  const check = async () => {
    if (busy()) return
    setBusy(true)
    setStatus("")
    try {
      if (await refreshEmailVerified()) {
        // The notice, and the status line in it, go away, so the toaster's own live region says so
        toast({ title: "Email verified", description: "You can now share characters and use campaigns." })
      } else {
        setStatus(`Your email address isn't verified yet. Open the link in the email we sent to ${address()}.`)
      }
    } catch (error) {
      console.error("Failed to check whether the email address has been verified:", error)
      setStatus("Couldn't check. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Show when={shown()}>
      <div data-sem="email-verification-notice" data-test="email-verification-notice" class="border-b bg-card px-4 py-2">
        <div class="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-1">
          <p class="flex flex-1 items-center gap-2 text-sm">
            <Mail class="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{VERIFY_EMAIL_MESSAGE}</span>
          </p>
          <div class="flex flex-wrap gap-2">
            <Button data-test="email-verification-resend" variant="outline" size="sm" onClick={() => void resend()}>
              Resend email
            </Button>
            <Button data-test="email-verification-check" variant="ghost" size="sm" onClick={() => void check()}>
              I've verified it
            </Button>
          </div>
        </div>
        {/* In the page whenever the notice is, so that a message put in it is announced */}
        <p role="status" data-test="email-verification-status" class="mx-auto max-w-4xl text-sm text-muted-foreground">
          {status()}
        </p>
      </div>
    </Show>
  )
}
