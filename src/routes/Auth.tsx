import { createSignal, createEffect, on, Show } from "solid-js"
import { useNavigate, useSearchParams, A } from "@solidjs/router"
import { Dialog as DialogPrimitive } from "@kobalte/core/dialog"

import { useAuth } from "@/lib/auth-context"
import { AppLogo } from "@/components/app-logo"
import GoogleSignInButton from "@/components/google-sign-in-button"
import { LoadingScreen } from "@/components/loading-screen"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { displayNameIssue, requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { authErrorCode, isQuietAuthFailure, signInErrorMessage } from "@/lib/auth-errors"
import { APP_NAME_HEADING, INLINE_LINK_TARGET, TEXT_LINK } from "@/lib/utils"
import { redirectAfterSignIn } from "@/lib/url-utils"
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/user-profile-types"

const TERMS_KEY = "dnd-terms-accepted"

function hasAcceptedTerms() {
  return localStorage.getItem(TERMS_KEY) === "true"
}

function acceptTerms() {
  localStorage.setItem(TERMS_KEY, "true")
}

function ConsentModal(props: { open: boolean; onAgree: () => void; onDecline: () => void }) {
  return (
    <DialogPrimitive open={props.open} modal>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay class="fixed inset-0 z-50 bg-black/80 data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 duration-200" />
        <DialogPrimitive.Content
          // ACCESSIBILITY.md §4: intentional focus trap — the user must explicitly accept or
          // decline the legal terms before continuing, so dismissing via outside-click/Escape
          // is suppressed. The visible "Decline" button below is the required explicit escape
          // mechanism.
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          class="fixed left-[50%] top-[50%] z-50 w-full max-w-md max-h-[100dvh] overflow-y-auto translate-x-[-50%] translate-y-[-50%] grid gap-4 border bg-background p-6 shadow-lg sm:rounded-lg data-[expanded]:animate-in data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:fade-in-0 data-[expanded]:slide-in-from-left-1/2 data-[expanded]:slide-in-from-top-1/2 data-[closed]:slide-out-to-left-1/2 data-[closed]:slide-out-to-top-1/2 duration-200">
          <DialogPrimitive.Title class="text-lg font-semibold">
            Terms of Use &amp; Privacy Policy
          </DialogPrimitive.Title>
          <DialogPrimitive.Description class="text-sm text-muted-foreground space-y-2">
            <p>
              Before using TabulaPersonae, please review and agree to our{" "}
              <A href="/terms" target="_blank" class={`${INLINE_LINK_TARGET} ${TEXT_LINK}`}>Terms of Use</A>
              {" "}and{" "}
              <A href="/privacy" target="_blank" class={`${INLINE_LINK_TARGET} ${TEXT_LINK}`}>Privacy Policy</A>.
            </p>
            <p>
              By clicking <strong>I Agree</strong>, you confirm that you have read and accept these
              documents.
            </p>
          </DialogPrimitive.Description>
          <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button variant="outline" size="lg" onClick={props.onDecline}>Decline</Button>
            <Button size="lg" onClick={props.onAgree}>I Agree</Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive>
  )
}

function AuthForm(props: { onNeedConsent: (next: () => void) => void }) {
  const [displayName, setDisplayName] = createSignal("")
  const [email, setEmail] = createSignal("")
  const [password, setPassword] = createSignal("")
  const [confirmPassword, setConfirmPassword] = createSignal("")
  const [isSignUp, setIsSignUp] = createSignal(false)
  const [error, setError] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [resetEmailSent, setResetEmailSent] = createSignal(false)
  const [googleError, setGoogleError] = createSignal("")

  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth()

  const doSubmit = async () => {
    setLoading(true)
    try {
      if (isSignUp()) {
        await signUp(email(), password(), displayName())
      } else {
        await signIn(email(), password())
      }
    } catch (err: unknown) {
      setError(signInErrorMessage(authErrorCode(err)))
    } finally {
      setLoading(false)
    }
  }

  // Nothing may be awaited before signInWithGoogle, or the browser blocks its popup as not opened by a click
  const doGoogleSignIn = async () => {
    setError("")
    setGoogleError("")
    setResetEmailSent(false)
    setLoading(true)
    try {
      await signInWithGoogle()
    } catch (err: unknown) {
      const code = authErrorCode(err)
      if (!isQuietAuthFailure(code)) setGoogleError(signInErrorMessage(code))
    } finally {
      setLoading(false)
    }
  }

  // Signing in with Google creates an account the first time, so the terms come first, as for signing up. A device
  // that has already agreed is not asked again.
  const handleGoogleSignIn = () => {
    if (hasAcceptedTerms()) void doGoogleSignIn()
    else props.onNeedConsent(() => void doGoogleSignIn())
  }

  // Forgot password needs only the email. Whichever was tried last decides which checks apply as the user
  // goes on editing.
  const [resetting, setResetting] = createSignal(false)
  const emailIssue = () =>
    requiredText("auth-email", "Email", email())
      ?? (EMAIL_PATTERN.test(email().trim()) ? undefined : { fieldId: "auth-email", message: "Enter a valid email address" })
  // A password of only spaces is not blank
  const validation = useFormValidation(() => resetting() ? [emailIssue()] : [
    isSignUp() && displayNameIssue("auth-display-name", displayName()),
    emailIssue(),
    requiredText("auth-password", "Password", password(), { whitespaceIsText: true })
      ?? (isSignUp() && password().length < 6 ? { fieldId: "auth-password", message: "Password should be at least 6 characters" } : undefined),
    isSignUp() && (requiredText("confirm-password", "Confirm Password", confirmPassword(), { whitespaceIsText: true })
      ?? (password() !== confirmPassword() ? { fieldId: "confirm-password", message: "Passwords do not match" } : undefined)),
  ])
  createEffect(on(isSignUp, () => validation.reset(), { defer: true }))

  const handleSubmit = (e: Event) => {
    e.preventDefault()
    setError("")
    setGoogleError("")
    setResetting(false)
    if (!validation.validate()) return
    if (isSignUp()) {
      props.onNeedConsent(doSubmit)
    } else {
      doSubmit()
    }
  }

  const handlePasswordReset = async () => {
    setError("")
    setGoogleError("")
    setResetEmailSent(false)
    setResetting(true)
    if (!validation.validate()) return
    setLoading(true)
    try {
      await resetPassword(email())
      setResetEmailSent(true)
    } catch (err: unknown) {
      setError(signInErrorMessage(authErrorCode(err)))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="space-y-4">
      <div class="flex space-x-1 bg-muted p-1 rounded-lg">
        <button
          data-test="auth-signin-tab"
          type="button"
          onClick={() => setIsSignUp(false)}
          class={`flex-1 h-11 px-4 rounded-md text-sm font-medium transition-colors focus-visible:outline-white ${!isSignUp() ? "bg-background text-foreground shadow-sm" : "text-white/70 hover:text-white"}`}
        >
          Sign In
        </button>
        <button
          data-test="auth-signup-tab"
          type="button"
          onClick={() => setIsSignUp(true)}
          class={`flex-1 h-11 px-4 rounded-md text-sm font-medium transition-colors focus-visible:outline-white ${isSignUp() ? "bg-background text-foreground shadow-sm" : "text-white/70 hover:text-white"}`}
        >
          Sign Up
        </button>
      </div>
      <GoogleSignInButton data-test="auth-google-button" onClick={handleGoogleSignIn} disabled={loading()}>
        Continue with Google
      </GoogleSignInButton>
      <Show when={googleError()}>
        <div role="alert" data-test="auth-google-error" class="p-3 text-sm text-destructive-text border rounded-md">{googleError()}</div>
      </Show>
      <div class="flex items-center gap-2 text-sm text-muted-foreground">
        <span class="flex-1 border-t" />
        <span>or with your email</span>
        <span class="flex-1 border-t" />
      </div>
      {/* noValidate: the browser's own required-field popup would pre-empt the standard error UI. */}
      <form onSubmit={handleSubmit} noValidate class="space-y-4">
        {/* Signing up asks for an optional field too, so its required ones are marked */}
        <RequiredLegend all={!isSignUp()} />
        <FormErrorSummary validation={validation} />
        <Show when={isSignUp()}>
          <div class="space-y-2">
            <Label for="auth-display-name">Display Name</Label>
            <Input
              id="auth-display-name"
              data-test="auth-display-name-input"
              type="text"
              autocomplete="nickname"
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              placeholder="What other players will see"
              value={displayName()}
              onInput={(e) => setDisplayName(e.currentTarget.value)}
              {...validation.controlProps("auth-display-name", "auth-display-name-hint")}
            />
            <p id="auth-display-name-hint" class="text-xs text-muted-foreground">
              Optional. Shown to other players in campaigns. Your email address is never shown to them.
            </p>
            <FieldError validation={validation} fieldId="auth-display-name" />
          </div>
        </Show>
        <div class="space-y-2">
          <Label for="auth-email" required={isSignUp()}>Email</Label>
          <Input
            id="auth-email"
            data-test="auth-email-input"
            type="email"
            placeholder="Enter your email"
            value={email()}
            onInput={(e) => setEmail(e.currentTarget.value)}
            required
            {...validation.controlProps("auth-email")}
          />
          <FieldError validation={validation} fieldId="auth-email" />
        </div>
        <div class="space-y-2">
          <Label for="auth-password" required={isSignUp()}>Password</Label>
          <Input
            id="auth-password"
            data-test="auth-password-input"
            type="password"
            placeholder={isSignUp() ? "Create a password" : "Enter your password"}
            value={password()}
            onInput={(e) => setPassword(e.currentTarget.value)}
            required
            {...validation.controlProps("auth-password")}
          />
          <FieldError validation={validation} fieldId="auth-password" />
        </div>
        <Show when={isSignUp()}>
          <div class="space-y-2">
            <Label for="confirm-password" required>Confirm Password</Label>
            <Input
              id="confirm-password"
              data-test="auth-confirm-password-input"
              type="password"
              placeholder="Confirm your password"
              value={confirmPassword()}
              onInput={(e) => setConfirmPassword(e.currentTarget.value)}
              required
              {...validation.controlProps("confirm-password")}
            />
            <FieldError validation={validation} fieldId="confirm-password" />
          </div>
          <p class="text-xs text-muted-foreground">
            By creating an account, you agree to our{" "}
            <A href="/terms" target="_blank" class={`${INLINE_LINK_TARGET} ${TEXT_LINK}`}>Terms of Use</A>
            {" "}and{" "}
            <A href="/privacy" target="_blank" class={`${INLINE_LINK_TARGET} ${TEXT_LINK}`}>Privacy Policy</A>.
          </p>
        </Show>
        <Show when={error()}>
          <div role="alert" class="p-3 text-sm text-destructive-text border rounded-md">{error()}</div>
        </Show>
        <button
          data-test="auth-submit-button"
          type="submit"
          disabled={loading()}
          class="w-full h-11 px-4 bg-primary text-primary-foreground rounded-md text-sm font-medium disabled:opacity-50"
        >
          {loading() ? "Please wait..." : (isSignUp() ? "Create Account" : "Sign In")}
        </button>
        <Show when={!isSignUp()}>
          <button data-test="auth-reset-password-button" type="button" onClick={handlePasswordReset} disabled={loading()} class="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">
            Forgot password?
          </button>
        </Show>
        <Show when={resetEmailSent()}>
          <div role="status" aria-live="polite" class="p-3 text-sm text-green-800 bg-green-50 border border-green-200 rounded-md">
            If an account uses this email, we've sent it a link to reset the password. If you signed up with Google,
            use Continue with Google instead.
          </div>
        </Show>
      </form>
    </div>
  )
}

// Only catches a typo before the round trip to the server, which has the final say (ARCHITECTURE.md)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Auth() {
  const { user, skipAuth, loading } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [consentOpen, setConsentOpen] = createSignal(false)
  const [pendingAction, setPendingAction] = createSignal<(() => void) | null>(null)

  createEffect(() => {
    if (!loading() && (user() || skipAuth())) {
      navigate(redirectAfterSignIn(searchParams.redirect))
    }
  })

  const requestConsent = (next: () => void) => {
    setPendingAction(() => next)
    setConsentOpen(true)
  }

  const handleAgree = () => {
    acceptTerms()
    setConsentOpen(false)
    pendingAction()?.()
    setPendingAction(null)
  }

  const handleDecline = () => {
    setConsentOpen(false)
    setPendingAction(null)
  }

  const handleSkipAuth = () => {
    const proceed = () => {
      localStorage.setItem("dnd-skip-auth", "true")
      window.location.reload()
    }
    if (hasAcceptedTerms()) {
      proceed()
    } else {
      requestConsent(proceed)
    }
  }

  return (
    <Show when={!loading()} fallback={<LoadingScreen data-sem="auth-route" message="Loading..." />}>
      <ConsentModal open={consentOpen()} onAgree={handleAgree} onDecline={handleDecline} />
      <div data-sem="auth-route" class="flex flex-1 flex-col items-center bg-background px-4 pb-4">
        <PageHeader
          class="mb-8 w-full max-w-4xl md:justify-center md:px-12 min-[1600px]:pt-16"
          emblem={<AppLogo data-test="auth-logo" size={256} />}
        >
          <h1 class={`text-center md:text-left min-[1600px]:text-center ${APP_NAME_HEADING}`}>TabulaPersonae</h1>
        </PageHeader>
        <div class="max-w-md mx-auto text-center w-full">
          <div class="space-y-4">
            <Button data-test="auth-skip-button" onClick={handleSkipAuth} variant="outline" class="w-full">
              Continue without account
            </Button>
            <p class="text-sm text-right text-muted-foreground">
              *Your characters will be saved locally to this device only. Use Import/Export to backup characters and
              synchronize between devices manually.
            </p>
            <div class="flex items-center gap-2">
              <span class="flex-1 border-t" />
              <span class="text-lg text-muted-foreground">Or Sign In</span>
              <span class="flex-1 border-t" />
            </div>
            <div class="bg-card rounded-lg p-6 border text-left">
              <AuthForm onNeedConsent={requestConsent} />
            </div>
          </div>
        </div>
      </div>
    </Show>
  )
}
