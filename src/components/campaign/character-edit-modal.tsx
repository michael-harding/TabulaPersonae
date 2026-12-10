import { createSignal, For, Show } from "solid-js"

import { httpsUrl, imageUrl, useFormValidation, type ValidationIssue } from "@/hooks/use-form-validation"
import { characterSnapshot, type CampaignCharacter } from "@/lib/campaign-types"
import type { Character } from "@/lib/character-types"
import { Button } from "@/components/ui/button"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select"

/** The fields the form edits: everything but where the card sits. */
export type CharacterFields = Omit<CampaignCharacter, "id" | "order">

export function characterFields(card: CampaignCharacter): CharacterFields {
  const fields: Partial<CampaignCharacter> = { ...card }
  delete fields.id
  delete fields.order
  return fields as CharacterFields
}

const NO_CHARACTER = ""
const MAX_LEVEL = 30

type TextField = "playerName" | "discordName" | "characterName" | "className" | "subclass" | "background" | "portraitUrl" | "characterSheetUrl" | "backstoryUrl"

// The fields of a card typed in by hand; a linked card takes them from its character
const MANUAL_FIELDS: { field: TextField; label: string; type?: "url" }[] = [
  { field: "characterName", label: "Character Name" },
  { field: "className", label: "Class" },
  { field: "subclass", label: "Subclass" },
  { field: "background", label: "Background" },
  { field: "portraitUrl", label: "Portrait URL", type: "url" },
  { field: "characterSheetUrl", label: "Character Sheet URL", type: "url" },
  { field: "backstoryUrl", label: "Backstory URL", type: "url" },
]

const fieldId = (field: string) => `campaign-character-${field}`

function levelIssue(raw: string): ValidationIssue | undefined {
  if (raw.trim() === "") return undefined
  const level = Number(raw)
  if (Number.isInteger(level) && level >= 1 && level <= MAX_LEVEL) return undefined
  return { fieldId: fieldId("level"), message: `Level must be a whole number from 1 to ${MAX_LEVEL}` }
}

interface CharacterFormProps {
  initial: CharacterFields
  /** The user's own characters, to link. Empty when the card is someone else's. */
  characters: readonly Character[]
  userId: string
  onSave: (fields: CharacterFields) => void
  onCancel: () => void
}

function CharacterForm(props: CharacterFormProps) {
  // The form starts from the card as it was when opened
  const [fields, setFields] = createSignal<CharacterFields>({ ...props.initial })
  const [level, setLevel] = createSignal(props.initial.level == null ? "" : String(props.initial.level))
  const linked = () => fields().characterId != null
  const validation = useFormValidation(() => linked() ? [] : [
    levelIssue(level()),
    imageUrl(fieldId("portraitUrl"), "Portrait URL", fields().portraitUrl),
    httpsUrl(fieldId("characterSheetUrl"), "Character Sheet URL", fields().characterSheetUrl),
    httpsUrl(fieldId("backstoryUrl"), "Backstory URL", fields().backstoryUrl),
  ])
  const set = (field: TextField, value: string) => setFields((prev) => ({ ...prev, [field]: value }))

  const characterOptions = () => [
    { value: NO_CHARACTER, label: "None: type the details in" },
    ...props.characters.map((c) => ({ value: c.id, label: c.name || "Unnamed Character", detail: `Level ${c.level} ${c.class}` })),
  ]

  const chooseCharacter = (id: string) => {
    const character = props.characters.find((c) => c.id === id)
    if (character == null) {
      // The copy stays, to start the typed-in details from
      setFields((prev) => ({ ...prev, characterId: null, characterIsPublic: false }))
      return
    }
    setFields((prev) => ({ ...prev, ...characterSnapshot(character), characterId: character.id, userId: props.userId }))
    setLevel(String(character.level))
  }

  const save = (event: Event) => {
    event.preventDefault()
    if (!validation.validate()) return
    const current = fields()
    const trimmed = Object.fromEntries(
      Object.entries(current).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]),
    ) as CharacterFields
    props.onSave(linked() ? trimmed : { ...trimmed, level: level().trim() === "" ? null : Number(level()) })
  }

  const summary = () => {
    const f = fields()
    const classLine = [f.className, f.subclass && `(${f.subclass})`].filter(Boolean).join(" ")
    return [f.level != null && `Level ${f.level}`, classLine, f.background].filter(Boolean).join(" · ")
  }

  return (
    <form class="space-y-4" onSubmit={save} noValidate>
      <FormErrorSummary validation={validation} />
      <Show when={props.characters.length > 0}>
        <div class="space-y-1">
          <Label for="campaign-character-link">Your Character</Label>
          <Select options={characterOptions()} value={fields().characterId ?? NO_CHARACTER} onValueChange={chooseCharacter}>
            <SelectTrigger id="campaign-character-link" data-test="campaign-character-select"><SelectValue /></SelectTrigger>
            <SelectContent />
          </Select>
        </div>
      </Show>
      <div class="space-y-1">
        <Label for={fieldId("playerName")}>Player Name</Label>
        <Input id={fieldId("playerName")} data-test="campaign-character-player-name-input" value={fields().playerName} onInput={(e) => set("playerName", e.currentTarget.value)} />
      </div>
      <div class="space-y-1">
        <Label for={fieldId("discordName")}>Discord Name</Label>
        <Input id={fieldId("discordName")} data-test="campaign-character-discord-input" value={fields().discordName} onInput={(e) => set("discordName", e.currentTarget.value)} />
      </div>
      <Show
        when={!linked()}
        fallback={
          <div data-test="campaign-character-linked-summary" class="rounded-md border p-3 text-sm">
            <p class="font-medium">{fields().characterName || "Unnamed Character"}</p>
            <p class="text-muted-foreground">{summary()}</p>
            <p class="mt-2 text-xs text-muted-foreground">
              Copied from the character, and kept up to date whenever its owner opens the campaign.
            </p>
          </div>
        }
      >
        <For each={MANUAL_FIELDS.slice(0, 4)}>
          {({ field, label }) => (
            <div class="space-y-1">
              <Label for={fieldId(field)}>{label}</Label>
              <Input id={fieldId(field)} data-test={`campaign-character-${field}-input`} value={fields()[field]} onInput={(e) => set(field, e.currentTarget.value)} />
            </div>
          )}
        </For>
        <div class="space-y-1">
          <Label for={fieldId("level")}>Level</Label>
          <Input
            id={fieldId("level")}
            data-test="campaign-character-level-input"
            inputMode="numeric"
            value={level()}
            onInput={(e) => setLevel(e.currentTarget.value)}
            {...validation.controlProps(fieldId("level"))}
          />
          <FieldError validation={validation} fieldId={fieldId("level")} />
        </div>
        <For each={MANUAL_FIELDS.slice(4)}>
          {({ field, label }) => (
            <div class="space-y-1">
              <Label for={fieldId(field)}>{label}</Label>
              <Input
                id={fieldId(field)}
                data-test={`campaign-character-${field}-input`}
                type="url"
                placeholder="https://"
                value={fields()[field]}
                onInput={(e) => set(field, e.currentTarget.value)}
                {...validation.controlProps(fieldId(field))}
              />
              <FieldError validation={validation} fieldId={fieldId(field)} />
            </div>
          )}
        </For>
      </Show>
      <ModalFooter>
        <Button data-test="campaign-character-form-cancel" type="button" variant="outline" onClick={props.onCancel}>Cancel</Button>
        <Button data-test="campaign-character-form-submit" type="submit">Save</Button>
      </ModalFooter>
    </form>
  )
}

interface CharacterEditModalProps {
  open: boolean
  /** The card's fields as the form starts, and whether it is a new card. */
  card: { fields: CharacterFields; isNew: boolean } | null
  characters: readonly Character[]
  userId: string
  onSave: (fields: CharacterFields) => void
  onCancel: () => void
}

/** Adds or edits a character card, typed in by hand or linked to one of the user's characters. */
export function CharacterEditModal(props: CharacterEditModalProps) {
  return (
    <Modal open={props.open} onOpenChange={(open) => { if (!open) props.onCancel() }}>
      <ModalContent data-test="campaign-character-edit-dialog" class="max-w-md">
        {/* Keyed so the form starts over each time the modal opens */}
        <Show when={props.open && props.card} keyed>
          {(card) => {
            // Only the card's own player can link it to their character, or change which
            const canLink = () => card.fields.userId == null || card.fields.userId === props.userId
            return (
              <>
                <ModalHeader>
                  <ModalTitle>{card.isNew ? "Add" : "Edit"} Character</ModalTitle>
                </ModalHeader>
                <CharacterForm
                  initial={card.fields}
                  characters={canLink() ? props.characters : []}
                  userId={props.userId}
                  onSave={props.onSave}
                  onCancel={props.onCancel}
                />
              </>
            )
          }}
        </Show>
      </ModalContent>
    </Modal>
  )
}
