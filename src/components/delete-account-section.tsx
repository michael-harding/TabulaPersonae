import { createSignal, For, Match, onMount, Show, Switch } from "solid-js"
import Trash2 from "lucide-solid/icons/trash-2"
import TriangleAlert from "lucide-solid/icons/triangle-alert"

import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { useMyCampaigns } from "@/hooks/use-my-campaigns"
import { useOnline } from "@/hooks/use-online"
import { campaignsDeletedWithAccount, deleteAccount, reauthenticationMethod } from "@/lib/account-deletion"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalForm, ModalHeader, ModalTitle } from "@/components/ui/modal"
import SettingsSection from "@/components/settings-section"

const CONFIRMATION_WORD = "DELETE"
const PASSWORD_ID = "delete-account-password"
const CONFIRMATION_ID = "delete-account-confirmation"
const CONFIRMATION_HINT_ID = "delete-account-confirmation-hint"
const OFFLINE_HINT_ID = "delete-account-offline-hint"
const GOOGLE_HINT_ID = "delete-account-google-hint"

type Phase = "confirming" | "deleting" | "failed"

/**
 * User Settings' last section: deleting the account, after a modal asks for DELETE, and for the password, or for an
 * account without one, a Google sign-in.
 */
export default function DeleteAccountSection(props: { userId: string }) {
  const online = useOnline()
  const [open, setOpen] = createSignal(false)
  const [phase, setPhase] = createSignal<Phase>("confirming")

  const openModal = () => {
    setPhase("confirming")
    setOpen(true)
  }

  const handleOpenChange = (next: boolean) => {
    if (next) return
    // Firestore may already be shut down (see deleteAccount), so nothing can be read or saved until the page reloads
    if (phase() === "failed") window.location.reload()
    else if (phase() === "confirming") setOpen(false)
  }

  return (
    <div data-sem="delete-account-section">
      <SettingsSection data-test="delete-account-section" title="Delete Account" icon={<Trash2 class="h-5 w-5 text-destructive" aria-hidden="true" />}>
        <p class="text-sm text-muted-foreground">
          Deletes your account, your characters and the campaigns you own, and signs you out. This can't be undone.
        </p>
        <Show when={!online()}>
          <p data-test="delete-account-offline" class="text-sm text-muted-foreground">Reconnect to delete your account.</p>
        </Show>
        <Button data-test="delete-account-open" variant="outline" disabled={!online()} onClick={openModal}>
          <Trash2 class="h-4 w-4" aria-hidden="true" />
          Delete Account
        </Button>
      </SettingsSection>

      <Modal open={open()} onOpenChange={handleOpenChange}>
        <ModalContent data-test="delete-account-dialog">
          <DeleteAccountForm
            userId={props.userId}
            online={online()}
            phase={phase()}
            onPhaseChange={setPhase}
            onCancel={() => handleOpenChange(false)}
          />
        </ModalContent>
      </Modal>
    </div>
  )
}

interface DeleteAccountFormProps {
  userId: string
  online: boolean
  phase: Phase
  onPhaseChange: (phase: Phase) => void
  onCancel: () => void
}

// Mounted only while the modal is open, so that each opening starts empty and the password isn't kept
function DeleteAccountForm(props: DeleteAccountFormProps) {
  const { signInProviders, refreshEmailVerified } = useAuth()
  const method = () => reauthenticationMethod(signInProviders())
  // The sign-in methods were read at sign-in, and one may have been removed on another device since
  onMount(() => {
    if (!navigator.onLine) return
    // unknown: a rejected promise can carry any value
    refreshEmailVerified().catch((error: unknown) => {
      console.error("Failed to read the account's sign-in methods again before deleting it:", error)
    })
  })
  const campaigns = useMyCampaigns()
  const ownedCampaigns = () => campaignsDeletedWithAccount(campaigns(), props.userId)
  const [password, setPassword] = createSignal("")
  const [confirmation, setConfirmation] = createSignal("")
  // null: no failed attempt to report
  const [error, setError] = createSignal<string | null>(null)
  const validation = useFormValidation(() => [
    method() === "password" && requiredText(PASSWORD_ID, "Password", password(), { whitespaceIsText: true }),
  ])
  const confirmed = () => confirmation().trim() === CONFIRMATION_WORD
  const deleting = () => props.phase === "deleting"
  // undefined until rendered: the password field only for an account with one, the reload button only once
  // deleting has failed
  let passwordInput: HTMLInputElement | undefined
  let submitButton: HTMLButtonElement | undefined
  let reloadButton: HTMLButtonElement | undefined

  // The submit button lost focus when it was disabled for the attempt. null: nothing to report, as when the Google
  // popup was closed.
  const retry = (message: string | null) => {
    props.onPhaseChange("confirming")
    setError(message)
    if (passwordInput != null) {
      passwordInput.focus()
      passwordInput.select()
    } else {
      submitButton?.focus()
    }
  }

  const submit = async () => {
    setError(null)
    if (!confirmed() || !validation.validate()) return
    if (!navigator.onLine) {
      setError("You're offline. Reconnect to delete your account.")
      return
    }
    props.onPhaseChange("deleting")
    // Nothing may be awaited before this: for Google it opens a popup, which the browser lets only a click open
    const result = await deleteAccount(props.userId, method() === "google" ? { method: "google" } : { method: "password", password: password() })
    switch (result) {
      case "deleted":
        window.location.reload()
        return
      case "wrong-password":
        retry("Incorrect password.")
        return
      case "too-many-attempts":
        retry("Too many failed attempts. Please try again later.")
        return
      case "reauth-failed":
        retry(method() === "google"
          ? "Your Google account could not be checked, and nothing was deleted. Check your connection and try again."
          : "Your password could not be checked, and nothing was deleted. Check your connection and try again.")
        return
      case "cancelled":
        retry(null)
        return
      case "wrong-account":
        retry("That isn't the Google account you sign in with, and nothing was deleted. Choose the one you use for TabulaPersonae.")
        return
      case "popup-blocked":
        retry("Your browser blocked the Google sign-in window, and nothing was deleted. Allow pop-ups for this site, then try again.")
        return
      case "failed":
        props.onPhaseChange("failed")
        setError("Your account could not be fully deleted, and some of your data may already be gone. Reload the page, then try again to finish.")
        reloadButton?.focus()
        return
    }
  }

  return (
    <ModalForm data-sem="delete-account-form" class="space-y-4" onSubmit={() => void submit()}>
      <ModalHeader>
        <ModalTitle>Delete Account</ModalTitle>
        <ModalDescription>Your account and everything stored in it are deleted, and you are signed out.</ModalDescription>
      </ModalHeader>

      <div data-test="delete-account-warning" class="flex gap-2 rounded-md border border-destructive p-3 text-sm">
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0 text-destructive-text" aria-hidden="true" />
        <div class="space-y-2">
          <p class="font-semibold">This can't be undone.</p>
          <p>
            Your characters, profile and settings are deleted. You leave the campaigns you've joined, and your
            character cards are removed from them.
          </p>
          <Show when={ownedCampaigns().length > 0}>
            <p>The campaigns you own are deleted for every player, with their session notes:</p>
            <ul data-test="delete-account-owned-campaigns" class="list-disc space-y-1 pl-5">
              <For each={ownedCampaigns()}>
                {(campaign) => <li data-test={`delete-account-owned-campaign-${campaign.id}`}>{campaign.name || "Untitled campaign"}</li>}
              </For>
            </ul>
          </Show>
        </div>
      </div>

      <RequiredLegend all />
      <FormErrorSummary validation={validation} />

      <Show
        when={method() === "password"}
        fallback={
          <p id={GOOGLE_HINT_ID} data-test="delete-account-google-hint" class="text-sm text-muted-foreground">
            To confirm it's you, Delete Account opens a Google sign-in window. Choose the Google account you sign in with.
          </p>
        }
      >
        <div class="space-y-1">
          <Label for={PASSWORD_ID}>Password</Label>
          <Input
            ref={passwordInput}
            id={PASSWORD_ID}
            data-test="delete-account-password-input"
            type="password"
            autocomplete="current-password"
            required
            disabled={props.phase !== "confirming"}
            value={password()}
            onInput={(e) => setPassword(e.currentTarget.value)}
            {...validation.controlProps(PASSWORD_ID)}
          />
          <FieldError validation={validation} fieldId={PASSWORD_ID} />
        </div>
      </Show>

      <div class="space-y-1">
        <Label for={CONFIRMATION_ID}>Type {CONFIRMATION_WORD} to confirm</Label>
        <Input
          id={CONFIRMATION_ID}
          data-test="delete-account-confirmation-input"
          type="text"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck={false}
          required
          disabled={props.phase !== "confirming"}
          value={confirmation()}
          onInput={(e) => setConfirmation(e.currentTarget.value)}
          aria-describedby={CONFIRMATION_HINT_ID}
        />
        <p id={CONFIRMATION_HINT_ID} class="text-xs text-muted-foreground">
          The Delete Account button turns on once you've typed {CONFIRMATION_WORD}.
        </p>
      </div>

      <Show when={!props.online}>
        <p id={OFFLINE_HINT_ID} data-test="delete-account-modal-offline" class="text-sm text-muted-foreground">
          You're offline. Reconnect to delete your account.
        </p>
      </Show>
      <Show when={error()}>
        {(message) => <p role="alert" data-test="delete-account-error" class="text-sm text-destructive-text">{message()}</p>}
      </Show>
      {/* In the page from the start, so that the message put in it is announced */}
      <p role="status" data-test="delete-account-status" class="sr-only">{deleting() ? "Deleting your account…" : ""}</p>

      <ModalFooter>
        <Switch>
          <Match when={props.phase === "failed"}>
            <Button ref={reloadButton} data-test="delete-account-reload" onClick={() => window.location.reload()}>Reload</Button>
          </Match>
          <Match when={props.phase !== "failed"}>
            <Button data-test="delete-account-cancel" variant="outline" disabled={deleting()} onClick={() => props.onCancel()}>
              Cancel
            </Button>
            {/* Disabled until DELETE is typed, unlike other forms' submit buttons: an exception recorded in
                ACCESSIBILITY.md §11. The hint it points to says why. */}
            <Button
              ref={submitButton}
              data-test="delete-account-submit"
              type="submit"
              variant="destructive"
              disabled={!confirmed() || !props.online || deleting()}
              aria-describedby={[CONFIRMATION_HINT_ID, method() === "google" && GOOGLE_HINT_ID, !props.online && OFFLINE_HINT_ID].filter(Boolean).join(" ")}
            >
              {deleting() ? "Deleting…" : "Delete Account"}
            </Button>
          </Match>
        </Switch>
      </ModalFooter>
    </ModalForm>
  )
}
