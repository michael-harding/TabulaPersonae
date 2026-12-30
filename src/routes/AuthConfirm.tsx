import { createEffect, createSignal, Match, on, onMount, Show, Switch, type JSX } from "solid-js"
import { A, useSearchParams } from "@solidjs/router"
import MailCheck from "lucide-solid/icons/mail-check"

import { useAuth } from "@/lib/auth-context"
import { authErrorCode, signInErrorMessage } from "@/lib/auth-errors"
import {
  applyEmailAction,
  checkEmailAction,
  emailActionFailure,
  readEmailActionLink,
  resetPasswordWithLink,
  type CheckedEmailAction,
  type EmailActionFailure,
  type EmailActionLink,
  type EmailActionMode,
} from "@/lib/email-actions"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { buttonVariants, Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const TITLES: Record<EmailActionMode, string> = {
  verifyEmail: "Verify Your Email",
  resetPassword: "Reset Your Password",
  recoverEmail: "Undo Email Change",
  verifyAndChangeEmail: "Change Your Email",
}

const EXPIRED: Record<EmailActionMode, string> = {
  verifyEmail: "This link has expired. Sign in and use Resend email to get a new one.",
  resetPassword: "This link has expired. Ask for a new one with Forgot password? on the sign-in page.",
  recoverEmail: "This link has expired.",
  verifyAndChangeEmail: "This link has expired. Ask for the change again.",
}

const INVALID = "This link isn't valid. It may have been used already, or not copied in full."

const APPLY_LABELS: Record<Exclude<EmailActionMode, "resetPassword">, string> = {
  verifyEmail: "Verify My Email",
  recoverEmail: "Restore My Email",
  verifyAndChangeEmail: "Change My Email",
}

const doneMessage = (mode: EmailActionMode, email: string): string => ({
  verifyEmail: "Your email address is verified. You can now share characters and use campaigns.",
  resetPassword: "Your password has been changed. Sign in with your new password.",
  recoverEmail: `Your account's email address is ${email} again.`,
  verifyAndChangeEmail: `Your account's email address is now ${email}. Sign in with it from now on.`,
})[mode]

// What the email's link has come to do, before the user has confirmed it
type Phase = "checking" | "ready" | "working" | "done" | EmailActionFailure

/** /auth/confirm: the page every link in Firebase's emails opens, which does what that link is for. */
export default function AuthConfirm() {
  const [searchParams] = useSearchParams()
  // Read once: the parameters stay in the address, so that a reload checks the same link again
  const link = readEmailActionLink(searchParams)
  const title = link == null ? "Email Link" : TITLES[link.mode]
  useDocumentTitle(() => title)

  return (
    <div data-sem="auth-confirm-route" class="flex flex-1 items-center justify-center bg-background p-4">
      <Card class="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 class="flex items-center gap-2">
              <MailCheck class="h-5 w-5 text-primary" aria-hidden="true" />
              {title}
            </h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Show when={link} fallback={<LinkProblem message={INVALID} />}>
            {(getLink) => <EmailAction link={getLink()} />}
          </Show>
        </CardContent>
      </Card>
    </div>
  )
}

function LinkProblem(props: { message: string; children?: JSX.Element }) {
  return (
    <div class="space-y-4">
      <p data-test="auth-confirm-problem" class="text-sm">{props.message}</p>
      {props.children ?? <HomeLink path="/" />}
    </div>
  )
}

function HomeLink(props: { path: string; label?: string }) {
  return (
    <A data-test="auth-confirm-continue" href={props.path} class={buttonVariants({ class: "w-full" })}>
      {props.label ?? "Continue to TabulaPersonae"}
    </A>
  )
}

function EmailAction(props: { link: EmailActionLink }) {
  const { user, refreshEmailVerified, resetPassword } = useAuth()
  const [phase, setPhase] = createSignal<Phase>("checking")
  // null until the link has been checked
  const [checked, setChecked] = createSignal<CheckedEmailAction | null>(null)
  // null: no failure to report
  const [error, setError] = createSignal<string | null>(null)
  // undefined until rendered
  let result: HTMLDivElement | undefined
  let applyButton: HTMLButtonElement | undefined
  let newPasswordInput: HTMLInputElement | undefined
  // Try Again goes away while the link is checked, taking focus with it
  let retrying = false

  const check = async () => {
    setPhase("checking")
    try {
      setChecked(await checkEmailAction(props.link))
      setPhase("ready")
    } catch (failure) {
      console.error(`Failed to check a ${props.link.mode} link:`, failure)
      setPhase(emailActionFailure(failure))
    }
  }
  onMount(() => void check())

  // ACCESSIBILITY.md §7: what an action leads to replaces the control that started it, so focus goes to it
  createEffect(on(phase, (next, previous) => {
    if (previous === "working" && next !== "ready") result?.focus()
    if (previous === "checking" && retrying) {
      retrying = false
      if (next !== "ready") result?.focus()
      else (props.link.mode === "resetPassword" ? newPasswordInput : applyButton)?.focus()
    }
  }))

  const retry = () => {
    retrying = true
    void check()
  }

  // The signed-in account in this browser may be the one just verified or changed; the app and the rules
  // only see that once it has been read again
  const refreshSignedInAccount = async () => {
    if (user() == null) return
    try {
      await refreshEmailVerified()
    } catch (failure) {
      console.error("Failed to read the signed-in account again after an email link was used:", failure)
    }
  }

  const apply = async () => {
    setError(null)
    setPhase("working")
    try {
      await applyEmailAction(props.link)
    } catch (failure) {
      console.error(`Failed to use a ${props.link.mode} link:`, failure)
      setPhase(emailActionFailure(failure))
      return
    }
    // An email change ends the account's sessions, so reading the account again would only sign this browser out,
    // and the reload that follows would check the code just used up
    if (props.link.mode === "verifyEmail") await refreshSignedInAccount()
    setPhase("done")
  }

  const saveNewPassword = async (password: string) => {
    setError(null)
    setPhase("working")
    try {
      await resetPasswordWithLink(props.link, password)
      setPhase("done")
    } catch (failure) {
      console.error("Failed to reset a password with its link:", failure)
      const code = authErrorCode(failure)
      if (code === "auth/weak-password") {
        setError(signInErrorMessage(code))
        setPhase("ready")
      } else {
        setPhase(emailActionFailure(failure))
      }
    }
  }

  const email = () => checked()?.email ?? "your email address"
  const previousEmail = () => checked()?.previousEmail ?? "another address"

  return (
    <div data-sem="email-action" class="space-y-4">
      {/* In the page from the start, so that the message put in it is announced */}
      <p role="status" data-test="auth-confirm-status" class="sr-only">
        {phase() === "checking" ? "Checking the link…" : phase() === "working" ? "Working…" : ""}
      </p>
      <Switch>
        <Match when={phase() === "checking"}>
          <p class="text-sm text-muted-foreground" aria-hidden="true">Checking the link…</p>
        </Match>
        <Match when={phase() === "ready" || phase() === "working"}>
          <Switch>
            <Match when={props.link.mode === "resetPassword"}>
              <NewPasswordForm ref={(el) => (newPasswordInput = el)} email={email()} working={phase() === "working"} error={error()} onSave={(password) => void saveNewPassword(password)} />
            </Match>
            <Match when={props.link.mode !== "resetPassword"}>
              <p data-test="auth-confirm-prompt" class="text-sm">
                <Switch>
                  <Match when={props.link.mode === "verifyEmail"}>Confirm that <strong>{email()}</strong> is your email address.</Match>
                  <Match when={props.link.mode === "recoverEmail"}>
                    Your account's email address was changed to <strong>{previousEmail()}</strong>. Change it back to <strong>{email()}</strong>?
                  </Match>
                  <Match when={props.link.mode === "verifyAndChangeEmail"}>
                    Change your account's email address from <strong>{previousEmail()}</strong> to <strong>{email()}</strong>?
                  </Match>
                </Switch>
              </p>
              {/* A click, rather than using the code as the page opens: email scanners that open every link
                  would otherwise use it up before the user ever sees it */}
              <Button ref={applyButton} data-test="auth-confirm-apply" class="w-full" disabled={phase() === "working"} onClick={() => void apply()}>
                {phase() === "working" ? "Please wait…" : APPLY_LABELS[props.link.mode as keyof typeof APPLY_LABELS]}
              </Button>
            </Match>
          </Switch>
        </Match>
        <Match when={phase() === "done"}>
          <div ref={result} tabIndex={-1} class="space-y-4 focus:outline-none">
            <p data-test="auth-confirm-done" class="text-sm">
              {doneMessage(props.link.mode, email())}
            </p>
            <Show when={props.link.mode === "recoverEmail"}>
              <RecoveredEmailReset email={checked()?.email ?? null} resetPassword={resetPassword} />
            </Show>
            <HomeLink path={props.link.mode === "resetPassword" ? "/auth" : props.link.continuePath} label={props.link.mode === "resetPassword" ? "Sign In" : undefined} />
          </div>
        </Match>
        <Match when={phase() === "expired" || phase() === "invalid" || phase() === "failed"}>
          <div ref={result} tabIndex={-1} class="focus:outline-none">
            <Switch>
              <Match when={phase() === "expired"}>
                <LinkProblem message={EXPIRED[props.link.mode]} />
              </Match>
              <Match when={phase() === "invalid"}>
                <LinkProblem
                  message={props.link.mode === "verifyEmail" ? `${INVALID} If you've already verified your address, there's nothing more to do.` : INVALID}
                />
              </Match>
              <Match when={phase() === "failed"}>
                <LinkProblem message="Couldn't check this link. Check your connection and try again.">
                  <Button data-test="auth-confirm-retry" class="w-full" onClick={retry}>Try Again</Button>
                </LinkProblem>
              </Match>
            </Switch>
          </div>
        </Match>
      </Switch>
    </div>
  )
}

const NEW_PASSWORD_ID = "auth-confirm-new-password"
const CONFIRM_PASSWORD_ID = "auth-confirm-confirm-password"

function NewPasswordForm(props: {
  ref: (input: HTMLInputElement) => void
  email: string
  working: boolean
  error: string | null
  onSave: (password: string) => void
}) {
  const [password, setPassword] = createSignal("")
  const [confirmation, setConfirmation] = createSignal("")
  // A password of only spaces is not blank, as on the sign-up form
  const validation = useFormValidation(() => [
    requiredText(NEW_PASSWORD_ID, "New Password", password(), { whitespaceIsText: true })
      ?? (password().length < 6 ? { fieldId: NEW_PASSWORD_ID, message: "Password should be at least 6 characters" } : undefined),
    requiredText(CONFIRM_PASSWORD_ID, "Confirm Password", confirmation(), { whitespaceIsText: true })
      ?? (password() !== confirmation() ? { fieldId: CONFIRM_PASSWORD_ID, message: "Passwords do not match" } : undefined),
  ])

  const submit = (event: Event) => {
    event.preventDefault()
    if (validation.validate()) props.onSave(password())
  }

  return (
    // noValidate: the browser's own required-field popup would pre-empt the standard error UI
    <form data-test="auth-confirm-password-form" class="space-y-4" onSubmit={submit} noValidate>
      <p class="text-sm">Choose a new password for <strong>{props.email}</strong>.</p>
      <RequiredLegend all />
      <FormErrorSummary validation={validation} />
      <div class="space-y-2">
        <Label for={NEW_PASSWORD_ID}>New Password</Label>
        <Input
          ref={props.ref}
          id={NEW_PASSWORD_ID}
          data-test="auth-confirm-new-password-input"
          type="password"
          autocomplete="new-password"
          required
          disabled={props.working}
          value={password()}
          onInput={(e) => setPassword(e.currentTarget.value)}
          {...validation.controlProps(NEW_PASSWORD_ID)}
        />
        <FieldError validation={validation} fieldId={NEW_PASSWORD_ID} />
      </div>
      <div class="space-y-2">
        <Label for={CONFIRM_PASSWORD_ID}>Confirm Password</Label>
        <Input
          id={CONFIRM_PASSWORD_ID}
          data-test="auth-confirm-confirm-password-input"
          type="password"
          autocomplete="new-password"
          required
          disabled={props.working}
          value={confirmation()}
          onInput={(e) => setConfirmation(e.currentTarget.value)}
          {...validation.controlProps(CONFIRM_PASSWORD_ID)}
        />
        <FieldError validation={validation} fieldId={CONFIRM_PASSWORD_ID} />
      </div>
      <Show when={props.error}>
        {(message) => <p role="alert" data-test="auth-confirm-error" class="text-sm text-destructive-text">{message()}</p>}
      </Show>
      <Button data-test="auth-confirm-save-password" type="submit" class="w-full" disabled={props.working}>
        {props.working ? "Please wait…" : "Save Password"}
      </Button>
    </form>
  )
}

/** Firebase's advice after an email change is undone: the account may have been taken over, so offer a new password. */
function RecoveredEmailReset(props: { email: string | null; resetPassword: (email: string) => Promise<void> }) {
  const [state, setState] = createSignal<"idle" | "sending" | "sent" | "failed">("idle")

  const send = async () => {
    if (props.email == null) return
    setState("sending")
    try {
      await props.resetPassword(props.email)
      setState("sent")
    } catch {
      // resetPassword has logged it
      setState("failed")
    }
  }

  return (
    <Show when={props.email != null}>
      <div class="space-y-2">
        <p class="text-sm text-muted-foreground">If you didn't change it, someone else may have your password. Choose a new one.</p>
        <Button data-test="auth-confirm-send-reset" variant="outline" class="w-full" disabled={state() === "sending" || state() === "sent"} onClick={() => void send()}>
          Send Password Reset Email
        </Button>
        <p role="status" data-test="auth-confirm-reset-status" class="text-sm">
          {state() === "sent" ? `We've sent a link to reset your password to ${props.email}.` : state() === "failed" ? "Couldn't send the email. Please try again." : ""}
        </p>
      </div>
    </Show>
  )
}
