import { createSignal, Show } from "solid-js"

import { httpsUrl, requiredText, useFormValidation } from "@/hooks/use-form-validation"
import type { CampaignEntry } from "@/lib/campaign-types"
import { Button } from "@/components/ui/button"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { Textarea } from "@/components/ui/textarea"

export type EntryFields = Pick<CampaignEntry, "title" | "description" | "url">

const EMPTY: EntryFields = { title: "", description: "", url: "" }

interface EntryFormProps {
  initial: EntryFields
  urlLabel: string
  showsImage: boolean
  onSave: (fields: EntryFields) => void
  onCancel: () => void
}

function EntryForm(props: EntryFormProps) {
  const [fields, setFields] = createSignal<EntryFields>({ ...props.initial })
  const validation = useFormValidation(() => [
    requiredText("entry-title", "Title", fields().title),
    httpsUrl("entry-url", props.urlLabel, fields().url),
  ])
  const set = (field: keyof EntryFields, value: string) => setFields((prev) => ({ ...prev, [field]: value }))

  const save = (event: Event) => {
    event.preventDefault()
    if (!validation.validate()) return
    const { title, description, url } = fields()
    props.onSave({ title: title.trim(), description, url: url.trim() })
  }

  return (
    <form data-sem="entry-form" class="space-y-4" onSubmit={save} noValidate>
      <Show when={props.showsImage}>
        <ExternalImage data-test="entry-image" src={fields().url.trim()} alt="" class="block w-full rounded-md" />
      </Show>
      <RequiredLegend />
      <FormErrorSummary validation={validation} />
      <div class="space-y-1">
        <Label for="entry-title" required>Title</Label>
        <Input
          id="entry-title"
          data-test="entry-title-input"
          required
          value={fields().title}
          onInput={(e) => set("title", e.currentTarget.value)}
          {...validation.controlProps("entry-title")}
        />
        <FieldError validation={validation} fieldId="entry-title" />
      </div>
      <div class="space-y-1">
        <Label for="entry-description">Description</Label>
        <Textarea
          id="entry-description"
          data-test="entry-description-input"
          rows={5}
          value={fields().description}
          onInput={(e) => set("description", e.currentTarget.value)}
        />
      </div>
      <div class="space-y-1">
        <Label for="entry-url">{props.urlLabel}</Label>
        <Input
          id="entry-url"
          data-test="entry-url-input"
          type="url"
          placeholder="https://"
          value={fields().url}
          onInput={(e) => set("url", e.currentTarget.value)}
          {...validation.controlProps("entry-url")}
        />
        <FieldError validation={validation} fieldId="entry-url" />
      </div>
      <ModalFooter>
        <Button data-test="entry-form-cancel" type="button" variant="outline" onClick={props.onCancel}>Cancel</Button>
        <Button data-test="entry-form-submit" type="submit">Save</Button>
      </ModalFooter>
    </form>
  )
}

interface EntryEditModalProps {
  open: boolean
  /** "NPC", "Location", "Group" or "Link". */
  singular: string
  urlLabel: string
  /** Whether the URL is shown as an image above the form, when it links to one. */
  showsImage: boolean
  /** Null adds a new one. */
  entry: CampaignEntry | null
  onSave: (fields: EntryFields) => void
  onCancel: () => void
}

/** Adds or edits a link, NPC, location or group card. */
export function EntryEditModal(props: EntryEditModalProps) {
  return (
    <Modal open={props.open} onOpenChange={(open) => { if (!open) props.onCancel() }}>
      <ModalContent data-test="entry-edit-dialog" class="max-w-md">
        {/* Keyed so the form starts over each time the modal opens */}
        <Show when={props.open && { entry: props.entry }} keyed>
          {({ entry }) => (
            <>
              <ModalHeader>
                <ModalTitle>{entry ? "Edit" : "Add"} {props.singular}</ModalTitle>
              </ModalHeader>
              <EntryForm
                initial={entry ?? EMPTY}
                urlLabel={props.urlLabel}
                showsImage={props.showsImage}
                onSave={props.onSave}
                onCancel={props.onCancel}
              />
            </>
          )}
        </Show>
      </ModalContent>
    </Modal>
  )
}
