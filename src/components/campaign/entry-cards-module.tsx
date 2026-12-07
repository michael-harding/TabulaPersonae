import { createSignal, For, Show, type Component } from "solid-js"
import Link from "lucide-solid/icons/link"
import MapPin from "lucide-solid/icons/map-pin"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import UsersRound from "lucide-solid/icons/users-round"

import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { nextOrder, sortedEntries, type CampaignEntry, type CampaignEntryKind } from "@/lib/campaign-types"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalLink } from "@/components/ui/external-link"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { Tooltip } from "@/components/ui/tooltip"

import { EntryEditModal, type EntryFields } from "./entry-edit-modal"

interface EntryKindConfig {
  title: string
  singular: string
  icon: Component<{ class?: string; "aria-hidden"?: "true" }>
  urlLabel: string
  linkText: string
  empty: string
}

export const ENTRY_KINDS: Record<CampaignEntryKind, EntryKindConfig> = {
  links: { title: "Links", singular: "Link", icon: Link, urlLabel: "URL", linkText: "Open link", empty: "No links added yet." },
  npcs: { title: "NPCs", singular: "NPC", icon: UsersRound, urlLabel: "URL", linkText: "Open link", empty: "No NPCs added yet." },
  locations: { title: "Locations", singular: "Location", icon: MapPin, urlLabel: "Map URL", linkText: "Open map", empty: "No locations added yet." },
}

/** The id of an entry's card, for links to it from elsewhere on the page (session notes' tags). */
export const entryAnchor = (kind: CampaignEntryKind, id: string) => `${kind}-${id}`

/** The campaign's links, NPCs or locations, as cards. */
export function EntryCardsModule(props: { kind: CampaignEntryKind }) {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const config = () => ENTRY_KINDS[props.kind]
  const entries = () => sortedEntries(campaign()[props.kind])
  const [modalOpen, setModalOpen] = createSignal(false)
  // null: adding a new one
  const [editing, setEditing] = createSignal<CampaignEntry | null>(null)

  const openAdd = () => { setEditing(null); setModalOpen(true) }
  const openEdit = (entry: CampaignEntry) => { setEditing(entry); setModalOpen(true) }

  const save = (fields: EntryFields) => {
    const existing = editing()
    const entry: CampaignEntry = existing != null
      ? { ...existing, ...fields }
      : { id: crypto.randomUUID(), order: nextOrder(campaign()[props.kind]), ...fields }
    void update([{ path: [props.kind, entry.id], value: entry }])
    setModalOpen(false)
  }

  const remove = (entry: CampaignEntry) => void update([{ path: [props.kind, entry.id], remove: true }])

  return (
    <Card data-sem="entry-cards-module" data-test={`${props.kind}-module`}>
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            {config().icon({ class: "h-5 w-5 shrink-0 text-primary", "aria-hidden": "true" })}
            {config().title}
          </span>
          <Show when={!isReadOnly()}>
            <Button data-test={`${props.kind}-add`} variant="outline" size="sm" class="gap-1" onClick={openAdd}>
              <Plus class="h-3 w-3" aria-hidden="true" />
              Add {config().singular}
            </Button>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-2">
        <Show when={entries().length > 0} fallback={<p class="text-sm text-muted-foreground">{config().empty}</p>}>
          <For each={entries()}>
            {(entry) => (
              <article id={entryAnchor(props.kind, entry.id)} data-test={`${props.kind}-card-${entry.id}`} class="scroll-mt-4 space-y-1 rounded-lg border p-3">
                <div class="flex items-start justify-between gap-2">
                  <h2 class="font-medium">{entry.title}</h2>
                  <Show when={!isReadOnly()}>
                    <div class="flex shrink-0 items-center">
                      <Tooltip content={`Edit ${config().singular}`}>
                        <button
                          type="button"
                          data-test={`${props.kind}-edit-${entry.id}`}
                          aria-label={`Edit ${entry.title}`}
                          onClick={() => openEdit(entry)}
                          class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
                        >
                          <Pencil class="h-4 w-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip content={`Delete ${config().singular}`}>
                        <ConfirmButton
                          data-test={`${props.kind}-delete-${entry.id}`}
                          verb="Delete"
                          subject={entry.title}
                          variant="ghostDestructive"
                          size="bareIcon"
                          onConfirm={() => remove(entry)}
                        >
                          <Trash2 class="h-4 w-4" aria-hidden="true" />
                        </ConfirmButton>
                      </Tooltip>
                    </div>
                  </Show>
                </div>
                <Show when={entry.description}>
                  <MarkdownContent text={entry.description} class="text-muted-foreground" />
                </Show>
                <Show when={entry.url}>
                  <ExternalLink data-test={`${props.kind}-link-${entry.id}`} href={entry.url} class="text-sm">
                    {config().linkText}
                  </ExternalLink>
                </Show>
              </article>
            )}
          </For>
        </Show>
      </CardContent>
      <EntryEditModal
        open={modalOpen()}
        singular={config().singular}
        urlLabel={config().urlLabel}
        entry={editing()}
        onSave={save}
        onCancel={() => setModalOpen(false)}
      />
    </Card>
  )
}
