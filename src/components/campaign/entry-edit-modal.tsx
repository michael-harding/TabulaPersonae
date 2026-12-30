import { createSignal, Show } from "solid-js"

import { httpsUrl, requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { TAG_MAX_COUNT, TAG_MAX_LENGTH, type CampaignEntry } from "@/lib/campaign-types"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalFooter, ModalForm, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { MarkdownEditor } from "@/components/ui/markdown-editor"

export type EntryFields = Pick<CampaignEntry, "title" | "description" | "url" | "ally" | "antagonist" | "tags">

const EMPTY: EntryFields = { title: "", description: "", url: "", ally: false, antagonist: false, tags: [] }

interface EntryFormProps {
  initial: EntryFields
  /** The campaign's tags, offered as one is typed. */
  tagSuggestions: string[]
  urlLabel: string
  showsImage: boolean
  marksAllegiance: boolean
  onSave: (fields: EntryFields) => void
  onCancel: () => void
}

function EntryForm(props: EntryFormProps) {
  const [fields, setFields] = createSignal<EntryFields>({ ...props.initial })
  const validation = useFormValidation(() => [
    requiredText("entry-title", "Title", fields().title),
    httpsUrl("entry-url", props.urlLabel, fields().url),
  ])
  const set = <K extends keyof EntryFields>(field: K, value: EntryFields[K]) => setFields((prev) => ({ ...prev, [field]: value }))

  const save = () => {
    if (!validation.validate()) return
    const { title, url } = fields()
    props.onSave({ ...fields(), title: title.trim(), url: url.trim() })
  }

  return (
    <ModalForm data-sem="entry-form" class="space-y-4" onSubmit={save}>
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
      <Show when={props.marksAllegiance}>
        <div class="flex flex-wrap gap-x-6">
          <Checkbox
            data-test="entry-ally-input"
            checked={fields().ally}
            onChange={(checked: boolean) => set("ally", checked)}
            label="Ally"
            labelClass="text-sm font-medium leading-none cursor-pointer"
            containerClass="gap-3"
          />
          <Checkbox
            data-test="entry-antagonist-input"
            checked={fields().antagonist}
            onChange={(checked: boolean) => set("antagonist", checked)}
            label="Antagonist"
            labelClass="text-sm font-medium leading-none cursor-pointer"
            containerClass="gap-3"
          />
        </div>
      </Show>
      <ChipListEditor
        data-test="entry-tags"
        label="Tags"
        itemLabel="tag"
        values={fields().tags}
        onChange={(tags) => set("tags", tags)}
        suggestions={props.tagSuggestions}
        max={TAG_MAX_COUNT}
        maxLength={TAG_MAX_LENGTH}
        placeholder="Merchant, Caravan Route..."
      />
      <MarkdownEditor
        id="entry-description"
        label="Description"
        data-test="entry-description-input"
        rows={5}
        value={fields().description}
        onValueChange={(value) => set("description", value)}
      />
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
    </ModalForm>
  )
}

interface EntryEditModalProps {
  open: boolean
  /** "NPC", "Location", "Group" or "Link". */
  singular: string
  urlLabel: string
  /** Whether the URL is shown as an image above the form, when it links to one. */
  showsImage: boolean
  /** Whether the form offers the Ally and Antagonist checkboxes. */
  marksAllegiance: boolean
  /** Null adds a new one. */
  entry: CampaignEntry | null
  tagSuggestions: string[]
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
                tagSuggestions={props.tagSuggestions}
                urlLabel={props.urlLabel}
                showsImage={props.showsImage}
                marksAllegiance={props.marksAllegiance}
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
