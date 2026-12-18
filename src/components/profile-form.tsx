import { createSignal, For, Show } from "solid-js"
import { createStore } from "solid-js/store"

import { tooLong, useFormValidation } from "@/hooks/use-form-validation"
import { useToast } from "@/hooks/use-toast"
import { useUserProfile } from "@/lib/user-profile-context"
import {
  normalizeProfileText,
  PROFILE_FIELD_MAX_LENGTH,
  USER_PROFILE_FIELDS,
  type UserProfile,
  type UserProfileField,
} from "@/lib/user-profile-types"
import { Button } from "@/components/ui/button"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const FIELDS: Record<UserProfileField, { label: string; hint: string; placeholder: string; autocomplete: string }> = {
  displayName: {
    label: "Display Name",
    hint: "The name the other players in your campaigns see.",
    placeholder: "",
    autocomplete: "nickname",
  },
  pronouns: {
    label: "Pronouns",
    hint: "Shown after your name to the other players in your campaigns.",
    placeholder: "e.g. she/her",
    autocomplete: "off",
  },
  discordName: {
    label: "Discord Name",
    hint: "Only you can see this for now.",
    placeholder: "",
    autocomplete: "off",
  },
}

const fieldId = (field: UserProfileField) => `profile-${field}`
const SAVE_ERROR_ID = "profile-save-error"

/** The account's display name, pronouns and Discord name, saved together. */
export default function ProfileForm(props: { profile: UserProfile }) {
  const { saveProfile } = useUserProfile()
  const { toast } = useToast()
  // null: showing the saved value, which another device can change meanwhile
  const [drafts, setDrafts] = createStore<Record<UserProfileField, string | null>>({ displayName: null, pronouns: null, discordName: null })
  const [saving, setSaving] = createSignal(false)
  // null: no failed save to report
  const [saveError, setSaveError] = createSignal<string | null>(null)
  const value = (field: UserProfileField) => drafts[field] ?? props.profile[field] ?? ""
  const changed = () => USER_PROFILE_FIELDS.filter((field) => normalizeProfileText(value(field)) !== props.profile[field])
  const validation = useFormValidation(() =>
    USER_PROFILE_FIELDS.map((field) => tooLong(fieldId(field), FIELDS[field].label, value(field), PROFILE_FIELD_MAX_LENGTH[field])))

  const submit = async (event: Event) => {
    event.preventDefault()
    setSaveError(null)
    if (!validation.validate()) return
    if (changed().length === 0) {
      toast({ title: "No changes to save" })
      return
    }
    // Firestore would queue the write until the connection returns, leaving the form waiting on it
    if (!navigator.onLine) {
      setSaveError("You're offline. Reconnect to save your profile.")
      return
    }
    const changes = Object.fromEntries(changed().map((field) => [field, value(field)]))
    setSaving(true)
    const saved = await saveProfile(changes)
    setSaving(false)
    if (!saved) {
      setSaveError("Your profile could not be saved. Please try again.")
      return
    }
    setDrafts({ displayName: null, pronouns: null, discordName: null })
    toast({ title: "Profile saved" })
  }

  return (
    // noValidate: the browser's own popups would pre-empt the error UI (see FieldError)
    <form data-sem="profile-form" class="space-y-4" onSubmit={submit} noValidate>
      <FormErrorSummary validation={validation} />
      <For each={USER_PROFILE_FIELDS}>
        {(field) => (
          <div class="space-y-1">
            <Label for={fieldId(field)}>{FIELDS[field].label}</Label>
            <Input
              id={fieldId(field)}
              data-test={`profile-${field}-input`}
              type="text"
              autocomplete={FIELDS[field].autocomplete}
              maxLength={PROFILE_FIELD_MAX_LENGTH[field]}
              placeholder={FIELDS[field].placeholder}
              value={value(field)}
              onInput={(e) => setDrafts(field, e.currentTarget.value)}
              {...validation.controlProps(fieldId(field), saveError() == null ? `${fieldId(field)}-hint` : `${fieldId(field)}-hint ${SAVE_ERROR_ID}`)}
            />
            <p id={`${fieldId(field)}-hint`} class="text-xs text-muted-foreground">{FIELDS[field].hint}</p>
            <FieldError validation={validation} fieldId={fieldId(field)} />
          </div>
        )}
      </For>
      <Show when={saveError()}>
        {(message) => (
          <p id={SAVE_ERROR_ID} role="alert" data-test="profile-save-error" class="text-sm text-destructive-text">
            {message()}
          </p>
        )}
      </Show>
      <Button data-test="profile-save" type="submit" disabled={saving()}>
        {saving() ? "Saving…" : "Save Profile"}
      </Button>
    </form>
  )
}
