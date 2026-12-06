import { Show, For } from "solid-js"
import FileText from "lucide-solid/icons/file-text"

import type { Character, PortraitShape } from "@/lib/character-types"
import { portraitShape } from "@/lib/character-images"
import { pickFields } from "@/lib/changes"
import { cn, TOUCH_TARGET } from "@/lib/utils"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { imageUrl } from "@/hooks/use-form-validation"
import { CharacterPortrait } from "@/components/character-portrait"
import { EditableModule } from "@/components/editable-module"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { SwitchButton } from "@/components/ui/switch-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { MarkdownContent } from "@/components/ui/markdown-content"

interface CharacterNotesModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

const NOTES_FIELDS = [
  "age", "height", "weight", "eyes", "skin", "hair", "appearance", "personalityTraits", "ideals", "bonds", "flaws",
  "backstory", "alliesAndOrganizations", "treasure", "notes", "highlightImageUrl", "portraitUrl", "portraitShape",
] as const satisfies readonly (keyof Character)[]
type NotesTextField = Exclude<(typeof NOTES_FIELDS)[number], "portraitShape">

// The stored shape, missing or not: a default here would count as a change, and Save would write it over a
// shape chosen elsewhere meanwhile
const toDraft = (c: Character) => pickFields(c, NOTES_FIELDS)

const PORTRAIT_SHAPE_LABELS: Record<PortraitShape, string> = { round: "Round", square: "Square" }

export function CharacterNotesModule(props: CharacterNotesModuleProps) {
  const edit = useModuleEdit({
    character: () => props.character,
    toDraft,
    check: (draft) => [
      imageUrl("highlight-image-url", "Highlight Image URL", draft.highlightImageUrl),
      imageUrl("portrait-url", "Portrait URL", draft.portraitUrl),
    ],
    onUpdate: (c) => props.onUpdate(c),
  })
  const validation = edit.validation

  const updateField = (field: NotesTextField, value: string) => {
    edit.setDraft((prev) => ({ ...prev, [field]: value }))
  }

  const current = edit.merged
  const edition = () => props.character.edition ?? "2024"

  // Links show once saved, not as they are typed: each partial link would be fetched from wherever it points.
  // The shape costs no fetch, so it shows at once.
  const portrait = () => (
    <CharacterPortrait
      data-test="background-portrait"
      character={{ ...props.character, portraitShape: current().portraitShape }}
      alt={`Portrait of ${current().name || "the character"}`}
      class="h-32 w-32"
    />
  )
  const PORTRAIT_BESIDE = "flex flex-col items-center gap-4 sm:flex-row sm:items-start"

  const PHYSICAL_FIELDS = [
    { field: "age" as const, label: "Age" },
    { field: "height" as const, label: "Height" },
    { field: "weight" as const, label: "Weight" },
    { field: "eyes" as const, label: "Eyes" },
    { field: "skin" as const, label: "Skin" },
    { field: "hair" as const, label: "Hair" },
  ]

  interface MarkdownField {
    field: "appearance" | "personalityTraits" | "ideals" | "bonds" | "flaws" | "backstory" | "alliesAndOrganizations" | "treasure" | "notes"
    label: string
    fallback: string
    minHeightClass: "min-h-[60px]" | "min-h-[100px]"
  }

  const PERSONALITY_FIELDS: MarkdownField[] = [
    { field: "personalityTraits", label: "Personality Traits", fallback: "No personality traits defined yet.", minHeightClass: "min-h-[60px]" },
    { field: "ideals", label: "Ideals", fallback: "No ideals defined yet.", minHeightClass: "min-h-[60px]" },
    { field: "bonds", label: "Bonds", fallback: "No bonds defined yet.", minHeightClass: "min-h-[60px]" },
    { field: "flaws", label: "Flaws", fallback: "No flaws defined yet.", minHeightClass: "min-h-[60px]" },
  ]
  const APPEARANCE_FIELD: MarkdownField = { field: "appearance", label: "Appearance", fallback: "No appearance description yet.", minHeightClass: "min-h-[60px]" }
  const BACKSTORY_FIELD: MarkdownField = { field: "backstory", label: "Backstory", fallback: "No backstory written yet.", minHeightClass: "min-h-[100px]" }
  const EDITION_2014_FIELDS: MarkdownField[] = [
    { field: "alliesAndOrganizations", label: "Allies & Organizations", fallback: "No allies or organizations listed yet.", minHeightClass: "min-h-[60px]" },
    { field: "treasure", label: "Treasure", fallback: "No treasure listed yet.", minHeightClass: "min-h-[60px]" },
  ]
  const NOTES_FIELD: MarkdownField = { field: "notes", label: "Notes", fallback: "No additional notes yet.", minHeightClass: "min-h-[100px]" }

  const renderMarkdownField = (f: MarkdownField) => (
    <div>
      <h2 class="font-semibold mb-2 text-sm text-muted-foreground">{f.label}</h2>
      <div class={`rounded-lg p-3 ${f.minHeightClass}`}>
        <Show when={current()[f.field]} fallback={<p class="text-sm text-muted-foreground">{f.fallback}</p>}>
          <MarkdownContent text={current()[f.field] as string} />
        </Show>
      </div>
    </div>
  )

  return (
    <EditableModule
      data-sem="character-notes-module"
      data-test="character-notes-module"
      icon={<FileText class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
      title="Character Background & Notes"
      banner={
        <ExternalImage
          data-test="highlight-image"
          src={props.character.highlightImageUrl}
          alt=""
          class="block w-full rounded-t-[calc(var(--radius)-1px)]"
        />
      }
      isEditing={edit.isEditing()}
      onEdit={edit.start}
      onSave={edit.save}
      onSaveKeepEditing={edit.commit}
      onCancel={edit.cancel}
      contentClass="space-y-6"
    >
        {edit.isEditing() ? (
          <>
            <FormErrorSummary validation={validation} />

            <div>
              <Label for="highlight-image-url">Highlight Image URL</Label>
              <Input
                id="highlight-image-url"
                data-test="highlight-image-url-input"
                type="url"
                value={edit.merged().highlightImageUrl || ""}
                onInput={(e) => updateField("highlightImageUrl", e.currentTarget.value)}
                {...validation.controlProps("highlight-image-url")}
                placeholder="https://example.com/image.jpg"
                class="mt-1"
              />
              <FieldError validation={validation} fieldId="highlight-image-url" />
            </div>

            <div>
              <Label class="text-sm font-semibold">Physical Details</Label>
              <div class="grid grid-cols-3 gap-3 mt-2">
                <For each={PHYSICAL_FIELDS}>{({ field, label }) => (
                  <div>
                    <Label for={`phys-${field}`} class="text-xs">{label}</Label>
                    <Input
                      id={`phys-${field}`}
                      data-test={`physical-${field}-input`}
                      value={(edit.merged()[field] as string) || ""}
                      onInput={(e) => updateField(field, e.currentTarget.value)}
                      placeholder={label}
                      class="mt-1 text-sm"
                    />
                  </div>
                )}</For>
              </div>
            </div>

            <div class={PORTRAIT_BESIDE}>
              {portrait()}
              <div class="w-full min-w-0 flex-1 space-y-4">
                <div>
                  <Label for="appearance">Appearance</Label>
                  <Textarea
                    id="appearance"
                    value={edit.merged().appearance || ""}
                    onInput={(e) => updateField("appearance", e.currentTarget.value)}
                    placeholder="Describe your character's appearance..."
                    rows={3}
                    class="mt-1"
                  />
                </div>

                <div>
                  <Label for="portrait-url">Portrait URL</Label>
                  <Input
                    id="portrait-url"
                    data-test="portrait-url-input"
                    type="url"
                    value={edit.merged().portraitUrl || ""}
                    onInput={(e) => updateField("portraitUrl", e.currentTarget.value)}
                    {...validation.controlProps("portrait-url")}
                    placeholder="https://example.com/portrait.jpg"
                    class="mt-1"
                  />
                  <FieldError validation={validation} fieldId="portrait-url" />
                </div>

                <div class="flex items-center gap-3">
                  <Label for="portrait-shape" class={cn(TOUCH_TARGET, "whitespace-nowrap")}>Portrait Shape</Label>
                  <SwitchButton
                    id="portrait-shape"
                    optionA={PORTRAIT_SHAPE_LABELS.round}
                    optionB={PORTRAIT_SHAPE_LABELS.square}
                    value={PORTRAIT_SHAPE_LABELS[portraitShape(edit.merged())]}
                    onChange={(label) => edit.setDraft((prev) => ({
                      ...prev,
                      portraitShape: label === PORTRAIT_SHAPE_LABELS.square ? "square" : "round",
                    }))}
                  />
                </div>
              </div>
            </div>

            <Separator />

            <div>
              <Label for="personality-traits">Personality Traits</Label>
              <Textarea
                id="personality-traits"
                value={edit.merged().personalityTraits}
                onInput={(e) => updateField("personalityTraits", e.currentTarget.value)}
                placeholder="Describe your character's personality traits, quirks, and mannerisms..."
                rows={3}
                class="mt-1"
              />
            </div>

            <div>
              <Label for="ideals">Ideals</Label>
              <Textarea
                id="ideals"
                value={edit.merged().ideals}
                onInput={(e) => updateField("ideals", e.currentTarget.value)}
                placeholder="What principles and values drive your character..."
                rows={3}
                class="mt-1"
              />
            </div>

            <div>
              <Label for="bonds">Bonds</Label>
              <Textarea
                id="bonds"
                value={edit.merged().bonds}
                onInput={(e) => updateField("bonds", e.currentTarget.value)}
                placeholder="Important people, places, or things your character cares about..."
                rows={3}
                class="mt-1"
              />
            </div>

            <div>
              <Label for="flaws">Flaws</Label>
              <Textarea
                id="flaws"
                value={edit.merged().flaws}
                onInput={(e) => updateField("flaws", e.currentTarget.value)}
                placeholder="Your character's weaknesses, vices, or fears..."
                rows={3}
                class="mt-1"
              />
            </div>

            <Separator />

            <div>
              <Label for="backstory">Backstory</Label>
              <Textarea
                id="backstory"
                value={edit.merged().backstory}
                onInput={(e) => updateField("backstory", e.currentTarget.value)}
                placeholder="Tell your character's story..."
                rows={6}
                class="mt-1"
              />
            </div>

            <Separator />

            <Show when={edition() === "2014"}>
              <div>
                <Label for="allies-organizations">Allies & Organizations</Label>
                <Textarea
                  id="allies-organizations"
                  value={edit.merged().alliesAndOrganizations || ""}
                  onInput={(e) => updateField("alliesAndOrganizations", e.currentTarget.value)}
                  placeholder="Allies, contacts, and organizations your character belongs to..."
                  rows={4}
                  class="mt-1"
                />
              </div>

              <div>
                <Label for="treasure">Treasure</Label>
                <Textarea
                  id="treasure"
                  value={edit.merged().treasure || ""}
                  onInput={(e) => updateField("treasure", e.currentTarget.value)}
                  placeholder="Valuables, gems, art objects, and other treasures..."
                  rows={3}
                  class="mt-1"
                />
              </div>

              <Separator />
            </Show>

            <div>
              <Label for="notes">Additional Notes</Label>
              <Textarea
                id="notes"
                value={edit.merged().notes}
                onInput={(e) => updateField("notes", e.currentTarget.value)}
                placeholder="Campaign notes, character goals, relationships..."
                rows={4}
                class="mt-1"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 class="font-semibold mb-2 text-sm text-muted-foreground">Physical Details</h2>
              <div class="grid grid-cols-3 gap-2">
                <For each={PHYSICAL_FIELDS}>{({ field, label }) => (
                  <div>
                    <span class="text-xs text-muted-foreground">{label}: </span>
                    <span class="text-sm">{(current()[field] as string) || "—"}</span>
                  </div>
                )}</For>
              </div>
            </div>

            <div class={PORTRAIT_BESIDE}>
              {portrait()}
              <div class="w-full min-w-0 flex-1">{renderMarkdownField(APPEARANCE_FIELD)}</div>
            </div>

            <Separator />

            <For each={PERSONALITY_FIELDS}>{(f) => renderMarkdownField(f)}</For>

            <Separator />

            {renderMarkdownField(BACKSTORY_FIELD)}

            <Separator />

            <Show when={edition() === "2014"}>
              <For each={EDITION_2014_FIELDS}>{(f) => renderMarkdownField(f)}</For>

              <Separator />
            </Show>

            {renderMarkdownField(NOTES_FIELD)}
          </>
        )}
    </EditableModule>
  )
}
