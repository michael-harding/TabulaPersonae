import { createEffect, createSignal, Show, untrack } from "solid-js"

import { displayNameIssue, requiredText, type FormValidation } from "@/hooks/use-form-validation"
import { useUserProfile } from "@/lib/user-profile-context"
import { DISPLAY_NAME_MAX_LENGTH, normalizeProfileText } from "@/lib/user-profile-types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FieldError } from "@/components/ui/form-validation"

export const MEMBER_NAME_FIELD_ID = "member-display-name"

/**
 * The name other members see. Taken from the account's display name, and asked for only when it has none.
 * Once asked, the field stays, even if a name then arrives, so that it doesn't vanish while being typed in.
 */
export function useMemberName() {
  const { displayName, profileLoaded, saveProfile } = useUserProfile()
  const [asked, setAsked] = createSignal(false)
  const [value, setValue] = createSignal("")

  createEffect(() => {
    if (profileLoaded() && displayName() == null) setAsked(true)
  })
  createEffect(() => {
    const name = displayName()
    if (name != null && untrack(value) === "") setValue(name)
  })

  return {
    asked,
    value,
    setValue,
    /** Until the profile has loaded, there is no telling whether to ask. */
    ready: () => profileLoaded() || asked(),
    // null: not known yet, or not typed in yet
    name: (): string | null => (asked() ? normalizeProfileText(value()) : displayName()),
    issue: () => asked() && (requiredText(MEMBER_NAME_FIELD_ID, "Display Name", value()) ?? displayNameIssue(MEMBER_NAME_FIELD_ID, value())),
    /** Keeps a name the user was asked for, so that they aren't asked again. Doesn't wait for the save. */
    remember: () => {
      const name = normalizeProfileText(value())
      if (asked() && name != null && name !== displayName()) void saveProfile({ displayName: name })
    },
  }
}

export type MemberName = ReturnType<typeof useMemberName>

export function MemberNameField(props: { memberName: MemberName; validation: FormValidation }) {
  return (
    <Show when={props.memberName.asked()}>
      <div data-sem="member-name-field" class="space-y-2">
        <Label for={MEMBER_NAME_FIELD_ID} required>Display Name</Label>
        <Input
          id={MEMBER_NAME_FIELD_ID}
          data-test="member-display-name-input"
          type="text"
          required
          autocomplete="nickname"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          value={props.memberName.value()}
          onInput={(e) => props.memberName.setValue(e.currentTarget.value)}
          {...props.validation.controlProps(MEMBER_NAME_FIELD_ID, `${MEMBER_NAME_FIELD_ID}-hint`)}
        />
        <p id={`${MEMBER_NAME_FIELD_ID}-hint`} class="text-xs text-muted-foreground">
          What the other players see. It is also saved as your account's display name.
        </p>
        <FieldError validation={props.validation} fieldId={MEMBER_NAME_FIELD_ID} />
      </div>
    </Show>
  )
}
