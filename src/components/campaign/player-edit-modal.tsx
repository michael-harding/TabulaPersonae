import { For, Show } from "solid-js"
import { createStore } from "solid-js/store"
import Plus from "lucide-solid/icons/plus"
import X from "lucide-solid/icons/x"

import { requiredText, tooLong, useFormValidation, type ValidationIssue } from "@/hooks/use-form-validation"
import {
  CONTACT_LABEL_MAX_LENGTH,
  CONTACT_VALUE_MAX_LENGTH,
  PLAYER_MAX_CONTACTS,
  PLAYER_NAME_MAX_LENGTH,
  type PlayerContact,
} from "@/lib/campaign-types"
import { PRONOUNS_MAX_LENGTH } from "@/lib/user-profile-types"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Combobox } from "@/components/ui/combobox"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalFooter, ModalForm, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { Tooltip } from "@/components/ui/tooltip"

export const CONTACT_LABEL_SUGGESTIONS = ["Discord", "Email", "Phone"]

const NAME_FIELD_ID = "campaign-player-name"
const PRONOUNS_FIELD_ID = "campaign-player-pronouns"

export interface PlayerFields {
  name: string
  pronouns: string
  contacts: PlayerContact[]
}

/** `key` keeps each row's inputs in place while rows above it are removed; it is never saved. */
interface ContactRow extends PlayerContact {
  key: string
}

const labelFieldId = (row: ContactRow) => `campaign-player-contact-${row.key}-label`
const valueFieldId = (row: ContactRow) => `campaign-player-contact-${row.key}-value`
const blank = (row: PlayerContact) => row.label.trim() === "" && row.value.trim() === ""

function contactIssues(row: ContactRow, index: number): (ValidationIssue | undefined)[] {
  if (blank(row)) return []
  const name = `Contact ${index + 1}`
  return [
    requiredText(labelFieldId(row), `${name} label`, row.label),
    tooLong(labelFieldId(row), `${name} label`, row.label, CONTACT_LABEL_MAX_LENGTH),
    requiredText(valueFieldId(row), name, row.value),
    tooLong(valueFieldId(row), name, row.value, CONTACT_VALUE_MAX_LENGTH),
  ]
}

interface PlayerFormProps {
  initial: PlayerFields
  /**
   * A member's name and pronouns come from their profile, so only a player without an account has them to type
   * in.
   */
  withName: boolean
  onSave: (fields: PlayerFields) => void
  onCancel: () => void
}

function PlayerForm(props: PlayerFormProps) {
  const [form, setForm] = createStore({
    name: props.initial.name,
    pronouns: props.initial.pronouns,
    contacts: props.initial.contacts.map((contact): ContactRow => ({ ...contact, key: crypto.randomUUID() })),
  })
  const validation = useFormValidation(() => [
    props.withName && requiredText(NAME_FIELD_ID, "Name", form.name),
    props.withName && tooLong(NAME_FIELD_ID, "Name", form.name, PLAYER_NAME_MAX_LENGTH),
    props.withName && tooLong(PRONOUNS_FIELD_ID, "Pronouns", form.pronouns, PRONOUNS_MAX_LENGTH),
    ...form.contacts.flatMap(contactIssues),
  ])
  const full = () => form.contacts.length >= PLAYER_MAX_CONTACTS

  const addContact = () => setForm("contacts", form.contacts.length, { key: crypto.randomUUID(), label: "", value: "" })
  const removeContact = (key: string) => setForm("contacts", (rows) => rows.filter((row) => row.key !== key))

  const save = () => {
    if (!validation.validate()) return
    props.onSave({
      name: form.name.trim(),
      pronouns: form.pronouns.trim(),
      contacts: form.contacts.filter((row) => !blank(row)).map((row) => ({ label: row.label.trim(), value: row.value.trim() })),
    })
  }

  return (
    <ModalForm data-sem="player-form" class="space-y-4" onSubmit={save}>
      <FormErrorSummary validation={validation} />
      <Show when={props.withName}>
        <div class="space-y-1">
          <Label for={NAME_FIELD_ID} required>Name</Label>
          <Input
            id={NAME_FIELD_ID}
            data-test="campaign-player-name-input"
            required
            value={form.name}
            onInput={(e) => setForm("name", e.currentTarget.value)}
            {...validation.controlProps(NAME_FIELD_ID)}
          />
          <FieldError validation={validation} fieldId={NAME_FIELD_ID} />
        </div>
        <div class="space-y-1">
          <Label for={PRONOUNS_FIELD_ID}>Pronouns</Label>
          <Input
            id={PRONOUNS_FIELD_ID}
            data-test="campaign-player-pronouns-input"
            placeholder="e.g. she/her"
            value={form.pronouns}
            onInput={(e) => setForm("pronouns", e.currentTarget.value)}
            {...validation.controlProps(PRONOUNS_FIELD_ID)}
          />
          <FieldError validation={validation} fieldId={PRONOUNS_FIELD_ID} />
        </div>
      </Show>
      <Show when={!props.withName}>
        <p data-test="campaign-player-profile-hint" class="text-sm text-muted-foreground">
          Your name and pronouns come from your Profile Settings.
        </p>
      </Show>
      <fieldset class="space-y-2">
        <legend class="text-sm font-medium">Contacts</legend>
        <Show when={form.contacts.length === 0}>
          <p class="text-sm text-muted-foreground">No contacts yet.</p>
        </Show>
        <For each={form.contacts}>
          {(row, index) => (
            <div data-test={`campaign-player-contact-${index()}`} class="space-y-1">
              <div class="flex items-start gap-2">
                <Combobox
                  id={labelFieldId(row)}
                  data-test={`campaign-player-contact-label-${index()}`}
                  aria-label={`Contact ${index() + 1} label`}
                  class="w-32 shrink-0"
                  placeholder="Label"
                  options={CONTACT_LABEL_SUGGESTIONS}
                  value={row.label}
                  onValueChange={(value) => setForm("contacts", index(), "label", value)}
                  {...validation.controlProps(labelFieldId(row))}
                />
                <Input
                  id={valueFieldId(row)}
                  data-test={`campaign-player-contact-value-${index()}`}
                  aria-label={`Contact ${index() + 1}`}
                  class="min-w-0 flex-1"
                  placeholder="Name, address or number"
                  value={row.value}
                  onInput={(e) => setForm("contacts", index(), "value", e.currentTarget.value)}
                  {...validation.controlProps(valueFieldId(row))}
                />
                {/* A row not yet saved, which Cancel brings back: one click, as an initiative row */}
                <Tooltip content="Remove contact">
                  <button
                    type="button"
                    data-test={`campaign-player-contact-remove-${index()}`}
                    aria-label={`Remove contact ${index() + 1}`}
                    onClick={() => removeContact(row.key)}
                    class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-destructive")}
                  >
                    <X class="h-4 w-4" aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>
              <FieldError validation={validation} fieldId={labelFieldId(row)} />
              <FieldError validation={validation} fieldId={valueFieldId(row)} />
            </div>
          )}
        </For>
        <Button data-test="campaign-player-contact-add" type="button" variant="outline" size="sm" class="gap-1" disabled={full()} onClick={addContact}>
          <Plus class="h-3 w-3" aria-hidden="true" />
          Add Contact
        </Button>
        <Show when={full()}>
          <p data-test="campaign-player-contacts-full" class="text-sm text-muted-foreground">Up to {PLAYER_MAX_CONTACTS} contacts.</p>
        </Show>
      </fieldset>
      <ModalFooter>
        <Button data-test="campaign-player-form-cancel" type="button" variant="outline" onClick={props.onCancel}>Cancel</Button>
        <Button data-test="campaign-player-form-submit" type="submit">Save</Button>
      </ModalFooter>
    </ModalForm>
  )
}

interface PlayerEditModalProps {
  /** null: closed. */
  player: { fields: PlayerFields; kind: "new" | "player" | "member" } | null
  onSave: (fields: PlayerFields) => void
  onCancel: () => void
}

const TITLES = { new: "Add Player", player: "Edit Player", member: "Edit Your Contacts" }

/** Adds or edits a player without an account, or edits the user's own contacts as a member. */
export function PlayerEditModal(props: PlayerEditModalProps) {
  return (
    <Modal open={props.player != null} onOpenChange={(open) => { if (!open) props.onCancel() }}>
      <ModalContent data-test="campaign-player-edit-dialog" class="max-w-md">
        {/* Keyed so the form starts over each time the modal opens */}
        <Show when={props.player} keyed>
          {(player) => (
            <>
              <ModalHeader>
                <ModalTitle>{TITLES[player.kind]}</ModalTitle>
              </ModalHeader>
              <PlayerForm initial={player.fields} withName={player.kind !== "member"} onSave={props.onSave} onCancel={props.onCancel} />
            </>
          )}
        </Show>
      </ModalContent>
    </Modal>
  )
}
