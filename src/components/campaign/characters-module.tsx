import { createSignal, For, Show } from "solid-js"
import { Dynamic } from "solid-js/web"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import Swords from "lucide-solid/icons/swords"

import { useMyCharacters } from "@/hooks/use-my-characters"
import { useAuth } from "@/lib/auth-context"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MAX_CHARACTERS, createCampaignCharacter, nextOrder, sortedEntries, type Campaign, type CampaignCharacter } from "@/lib/campaign-types"
import { publicSheetPath } from "@/lib/module-registry"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import type { CampaignChange } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalImage } from "@/components/ui/external-image"
import { ExternalLink } from "@/components/ui/external-link"
import { Tooltip } from "@/components/ui/tooltip"

import { CharacterEditModal, characterFields, type CharacterFields } from "./character-edit-modal"

/** A linked character's links are to its shared sheet, and only while it is shared. */
function sheetLinks(card: CampaignCharacter): { sheet: string; backstory: string } {
  if (card.characterId == null) return { sheet: card.characterSheetUrl, backstory: card.backstoryUrl }
  if (!card.characterIsPublic) return { sheet: "", backstory: "" }
  return { sheet: publicSheetPath(card.characterId), backstory: publicSheetPath(card.characterId, "notes") }
}

function classLine(card: CampaignCharacter): string {
  const className = [card.species, card.className, card.subclass && `(${card.subclass})`].filter(Boolean).join(" ")
  return [className, card.level != null && `Level ${card.level}`, card.background].filter(Boolean).join(" · ")
}

/** A linked card is played by the member who added it; one typed in by hand names its own player. */
function playerName(card: CampaignCharacter, members: Campaign["members"]): string {
  return card.characterId == null ? card.playerName : members[card.userId]?.displayName ?? ""
}

function CharacterCard(props: { card: CampaignCharacter; playerName: string; onEdit: () => void; onDelete: () => void }) {
  const isReadOnly = useReadOnly()
  const links = () => sheetLinks(props.card)
  const subject = () => props.card.characterName || props.playerName || "character"
  // Removing a linked card leaves the character itself alone, which "Delete" would suggest otherwise
  const linked = () => props.card.characterId != null

  return (
    <article data-sem="campaign-character-card" data-test={`campaign-character-card-${props.card.id}`} class="flex gap-3 rounded-lg border p-3">
      <ExternalImage
        data-test={`campaign-character-portrait-${props.card.id}`}
        src={props.card.portraitUrl}
        alt=""
        class="h-16 w-16 rounded-md object-cover"
        loading="lazy"
        lightbox={{ name: `${subject()} portrait`, class: "shrink-0 self-start rounded-md" }}
      />
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <Show when={props.card.characterName || props.card.pronouns}>
              <div class="flex flex-wrap items-baseline gap-x-2">
                <Show when={props.card.characterName}>
                  <h2 data-test={`campaign-character-name-${props.card.id}`} class="font-semibold">{props.card.characterName}</h2>
                </Show>
                <Show when={props.card.pronouns}>
                  <span data-test={`campaign-character-pronouns-${props.card.id}`} class="text-sm text-muted-foreground">({props.card.pronouns})</span>
                </Show>
              </div>
            </Show>
            <Show when={props.playerName}>
              {/* A smaller heading than the character's, under it */}
              <Dynamic
                component={props.card.characterName ? "h3" : "h2"}
                data-test={`campaign-character-player-name-${props.card.id}`}
                class={props.card.characterName ? "text-sm text-muted-foreground" : "font-semibold"}
              >
                {props.playerName}
              </Dynamic>
            </Show>
          </div>
          <Show when={!isReadOnly()}>
            <div class="flex shrink-0 items-center">
              <Tooltip content="Edit character">
                <button
                  type="button"
                  data-test={`campaign-character-edit-${props.card.id}`}
                  aria-label={`Edit ${subject()}`}
                  onClick={() => props.onEdit()}
                  class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
                >
                  <Pencil class="h-4 w-4" aria-hidden="true" />
                </button>
              </Tooltip>
              <Tooltip content={linked() ? "Remove from campaign" : "Delete character"}>
                <ConfirmButton
                  data-test={`campaign-character-delete-${props.card.id}`}
                  verb={linked() ? "Remove" : "Delete"}
                  subject={subject()}
                  variant="ghostDestructive"
                  size="bareIcon"
                  onConfirm={() => props.onDelete()}
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </ConfirmButton>
              </Tooltip>
            </div>
          </Show>
        </div>
        <Show when={classLine(props.card)}>
          {(line) => <p data-test={`campaign-character-class-${props.card.id}`} class="text-sm">{line()}</p>}
        </Show>
        <Show when={links().sheet || links().backstory}>
          <div class="flex flex-wrap gap-x-4 text-sm">
            <Show when={links().sheet}>
              <ExternalLink data-test={`campaign-character-sheet-link-${props.card.id}`} href={links().sheet}>Character Sheet</ExternalLink>
            </Show>
            <Show when={links().backstory}>
              <ExternalLink data-test={`campaign-character-backstory-link-${props.card.id}`} href={links().backstory}>Backstory</ExternalLink>
            </Show>
          </div>
        </Show>
      </div>
    </article>
  )
}

export function CharactersModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const { user } = useAuth()
  const isReadOnly = useReadOnly()
  const characters = useMyCharacters()
  const cards = () => sortedEntries(campaign().characters)
  const full = () => cards().length >= CAMPAIGN_MAX_CHARACTERS
  const userId = () => user()?.uid ?? ""
  // null: the modal is closed. `id` is null for a new card.
  const [editing, setEditing] = createSignal<{ id: string | null; fields: CharacterFields } | null>(null)

  const openAdd = () => setEditing({ id: null, fields: characterFields(createCampaignCharacter(0, userId())) })
  const openEdit = (card: CampaignCharacter) => setEditing({ id: card.id, fields: characterFields(card) })

  const save = (fields: CharacterFields) => {
    const current = editing()
    if (current == null) return
    setEditing(null)
    if (current.id != null && campaign().characters[current.id] != null) {
      // Only what the form changed: the rest may have changed since it opened, as a linked character's level does
      const id = current.id
      const changes: CampaignChange[] = (Object.keys(fields) as (keyof CharacterFields)[])
        .filter((field) => fields[field] !== current.fields[field])
        .map((field) => ({ path: ["characters", id, field], value: fields[field] }))
      if (changes.length > 0) void update(changes)
      return
    }
    const card: CampaignCharacter = { ...createCampaignCharacter(nextOrder(campaign().characters), userId()), ...fields }
    void update([{ path: ["characters", card.id], value: card }])
  }

  return (
    <Card data-sem="characters-module" data-test="characters-module">
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            <Swords class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Characters
          </span>
          <Show when={!isReadOnly()}>
            <Button data-test="characters-add" variant="outline" size="sm" class="gap-1" disabled={full()} onClick={openAdd}>
              <Plus class="h-3 w-3" aria-hidden="true" />
              Add Character
            </Button>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-2">
        <Show when={full() && !isReadOnly()}>
          <p data-test="characters-full" class="text-sm text-muted-foreground">A campaign can have up to {CAMPAIGN_MAX_CHARACTERS} characters.</p>
        </Show>
        <Show when={cards().length > 0} fallback={<p class="text-sm text-muted-foreground">No characters added yet.</p>}>
          <For each={cards()}>
            {(card) => (
              <CharacterCard
                card={card}
                playerName={playerName(card, campaign().members)}
                onEdit={() => openEdit(card)}
                onDelete={() => void update([{ path: ["characters", card.id], remove: true }])}
              />
            )}
          </For>
        </Show>
      </CardContent>
      <CharacterEditModal
        open={editing() != null}
        card={editing() && { fields: editing()!.fields, isNew: editing()!.id == null }}
        characters={characters()}
        userId={userId()}
        onSave={save}
        onCancel={() => setEditing(null)}
      />
    </Card>
  )
}
