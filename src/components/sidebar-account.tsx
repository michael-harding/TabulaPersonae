import { createSignal, onMount, Show } from "solid-js"
import Check from "lucide-solid/icons/check"
import Pencil from "lucide-solid/icons/pencil"
import User from "lucide-solid/icons/user"
import X from "lucide-solid/icons/x"

import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { displayNameIssue, useFormValidation } from "@/hooks/use-form-validation"
import { useAuth } from "@/lib/auth-context"
import { useUserProfile } from "@/lib/user-profile-context"
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/user-profile-types"

const INPUT_ID = "sidebar-display-name"
const SAVE_ERROR_ID = "sidebar-display-name-save-error"

function AccountSummary(props: { onEdit: () => void; focusEditOnMount: boolean }) {
  const { user } = useAuth()
  const { displayName } = useUserProfile()
  let editButton: HTMLButtonElement | undefined
  // null: the account signed in with a provider that gave no email
  const email = () => user()?.email ?? null
  const primary = () => (user() ? (displayName() ?? email() ?? "Signed In") : "Not Logged In")

  onMount(() => {
    if (props.focusEditOnMount) editButton?.focus()
  })

  return (
    <>
      <User class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p data-test="sidebar-menu-account" title={primary()} class="truncate text-sm text-muted-foreground">
          {primary()}
        </p>
        <Show when={displayName() != null && email()}>
          {(shownEmail) => (
            <p data-test="sidebar-menu-email" title={shownEmail()} class="truncate text-xs text-muted-foreground">
              {shownEmail()}
            </p>
          )}
        </Show>
      </div>
      <Show when={user()}>
        <Button
          ref={editButton}
          type="button"
          variant="ghost"
          size="icon"
          class="shrink-0"
          aria-label={displayName() == null ? "Set display name" : "Edit display name"}
          data-test="sidebar-display-name-edit"
          onClick={() => props.onEdit()}
        >
          <Pencil aria-hidden="true" />
        </Button>
      </Show>
    </>
  )
}

function DisplayNameForm(props: { onDone: () => void }) {
  const { displayName, saveDisplayName } = useUserProfile()
  const [value, setValue] = createSignal(displayName() ?? "")
  const [saving, setSaving] = createSignal(false)
  // null: no failed save to report
  const [saveError, setSaveError] = createSignal<string | null>(null)
  const validation = useFormValidation(() => [displayNameIssue(INPUT_ID, value())])
  let input: HTMLInputElement | undefined

  onMount(() => {
    input?.focus()
    input?.select()
  })

  const submit = async (event: Event) => {
    event.preventDefault()
    setSaveError(null)
    if (!validation.validate()) {
      input?.focus()
      return
    }
    // Firestore would queue the write until the connection returns, leaving the form waiting on it
    if (!navigator.onLine) {
      setSaveError("You're offline. Reconnect to save your display name.")
      return
    }
    setSaving(true)
    const saved = await saveDisplayName(value())
    setSaving(false)
    if (saved) props.onDone()
    else setSaveError("Your display name could not be saved. Please try again.")
  }

  // A listener on the input itself: the drawer closes on an Escape that reaches the document, which Solid's
  // delegated onKeyDown is also attached to, too late to stop it
  const attachInput = (element: HTMLInputElement) => {
    input = element
    element.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return
      event.stopPropagation()
      props.onDone()
    })
  }

  return (
    // noValidate: the browser's own required-field popup would pre-empt the error UI (see FieldError)
    <form data-sem="display-name-form" onSubmit={submit} noValidate class="min-w-0 flex-1 space-y-1">
      <div class="flex items-center gap-1">
        {/* aria-label and a placeholder instead of a visible label (ACCESSIBILITY.md §11): the field takes the
            place of the name it edits, keeping the header's layout as it was */}
        <Input
          ref={attachInput}
          id={INPUT_ID}
          type="text"
          autocomplete="nickname"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          aria-label="Display name"
          placeholder="Display name"
          value={value()}
          onInput={(e) => setValue(e.currentTarget.value)}
          {...validation.controlProps(INPUT_ID, saveError() == null ? undefined : SAVE_ERROR_ID)}
          class="min-w-0 flex-1"
          data-test="sidebar-display-name-input"
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          class="shrink-0"
          disabled={saving()}
          aria-label="Save display name"
          data-test="sidebar-display-name-save"
        >
          <Check aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="shrink-0"
          aria-label="Cancel editing display name"
          data-test="sidebar-display-name-cancel"
          onClick={() => props.onDone()}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <FieldError validation={validation} fieldId={INPUT_ID} announce />
      <Show when={saveError()}>
        {(message) => (
          <p id={SAVE_ERROR_ID} role="alert" data-test="sidebar-display-name-save-error" class="text-sm text-destructive-text">
            {message()}
          </p>
        )}
      </Show>
    </form>
  )
}

/** The signed-in account at the top of the sidebar menu, with its display name editable in place. */
export function SidebarAccount() {
  const [editing, setEditing] = createSignal(false)
  // Focus goes back to the edit button only after editing, not when the menu first opens
  let returnFocus = false

  const stopEditing = () => {
    returnFocus = true
    setEditing(false)
  }

  return (
    <div data-sem="sidebar-account" class="flex min-w-0 flex-1 items-center gap-2">
      <Show when={editing()} fallback={<AccountSummary onEdit={() => setEditing(true)} focusEditOnMount={returnFocus} />}>
        <DisplayNameForm onDone={stopEditing} />
      </Show>
    </div>
  )
}
