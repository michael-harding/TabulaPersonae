import { createSignal, For, Show, type Component, type JSX } from "solid-js"
import { A } from "@solidjs/router"
import Flag from "lucide-solid/icons/flag"
import Link from "lucide-solid/icons/link"
import MapPin from "lucide-solid/icons/map-pin"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import UsersRound from "lucide-solid/icons/users-round"

import { useCampaignSessions } from "@/hooks/use-campaign-sessions"
import { anchorHref, entryAnchor, sessionAnchor } from "@/lib/campaign-anchors"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { campaignTags } from "@/lib/campaign-search"
import { nextOrder, sortedEntries, type CampaignEntry, type CampaignEntryKind } from "@/lib/campaign-types"
import { useReadOnly } from "@/lib/read-only-context"
import { isSessionTagKind, sessionsTagging } from "@/lib/session-tags"
import { cn, INLINE_LINK_TARGET, TEXT_LINK, TOUCH_TARGET_BOX } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalImage } from "@/components/ui/external-image"
import { ExternalLink } from "@/components/ui/external-link"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { Tooltip } from "@/components/ui/tooltip"

import { EntryEditModal, type EntryFields } from "./entry-edit-modal"
import { TagChips } from "./tag-chips"
import { useTagSearch } from "./tag-search-modal"

interface EntryKindConfig {
  title: string
  singular: string
  icon: Component<{ class?: string; "aria-hidden"?: "true" }>
  urlLabel: string
  linkText: string
  /** Whether the URL is shown as the card's image, when it links to one. */
  showsImage: boolean
  /** What the image is, after the entry's title, in the name of the button that enlarges it. */
  imageNoun: string
  /** Whether the form offers the Ally and Antagonist marks. */
  marksAllegiance: boolean
  empty: string
}

export const ENTRY_KINDS: Record<CampaignEntryKind, EntryKindConfig> = {
  links: { title: "Links", singular: "Link", icon: Link, urlLabel: "URL", linkText: "Open link", showsImage: false, imageNoun: "image", marksAllegiance: false, empty: "No links added yet." },
  npcs: { title: "NPCs", singular: "NPC", icon: UsersRound, urlLabel: "URL", linkText: "Open link", showsImage: true, imageNoun: "image", marksAllegiance: true, empty: "No NPCs added yet." },
  locations: { title: "Locations", singular: "Location", icon: MapPin, urlLabel: "Map URL", linkText: "Open map", showsImage: true, imageNoun: "map", marksAllegiance: false, empty: "No locations added yet." },
  groups: { title: "Groups", singular: "Group", icon: Flag, urlLabel: "URL", linkText: "Open link", showsImage: true, imageNoun: "image", marksAllegiance: false, empty: "No groups added yet." },
}

/** Adding and editing a kind's entries, with the form to do it in, which the caller places. */
export function useEntryEditor(kind: () => CampaignEntryKind) {
  const { campaignId, update } = useCampaign()
  const campaign = useLoadedCampaign()
  const [open, setOpen] = createSignal(false)
  // Only while the form is open, for the tags it offers
  const sessions = useCampaignSessions(() => (open() ? campaignId() : null))
  // null: adding a new one
  const [editing, setEditing] = createSignal<CampaignEntry | null>(null)

  const save = (fields: EntryFields) => {
    const existing = editing()
    const entry: CampaignEntry = existing != null
      ? { ...existing, ...fields }
      : { id: crypto.randomUUID(), order: nextOrder(campaign()[kind()]), ...fields }
    void update([{ path: [kind(), entry.id], value: entry }])
    setOpen(false)
  }

  const modal = (
    <EntryEditModal
      open={open()}
      singular={ENTRY_KINDS[kind()].singular}
      urlLabel={ENTRY_KINDS[kind()].urlLabel}
      showsImage={ENTRY_KINDS[kind()].showsImage}
      marksAllegiance={ENTRY_KINDS[kind()].marksAllegiance}
      entry={editing()}
      tagSuggestions={campaignTags(campaign(), sessions())}
      onSave={save}
      onCancel={() => setOpen(false)}
    />
  )

  return {
    openAdd: () => { setEditing(null); setOpen(true) },
    openEdit: (entry: CampaignEntry) => { setEditing(entry); setOpen(true) },
    modal,
  }
}

/** A session an entry is tagged in. */
export interface EntrySessionLink {
  title: string
  /** null: no tab shows the session notes */
  href: string | null
}

interface EntryCardProps {
  kind: CampaignEntryKind
  entry: CampaignEntry
  /**
   * Starts the card's hooks: `<hook>-card-<id>`, `<hook>-image-<id>`, `<hook>-link-<id>`, `<hook>-ally-<id>`,
   * `<hook>-antagonist-<id>`, `<hook>-sessions-<id>`, and `<hook>-<id>` for its tags (see TagChips).
   */
  hook: string
  /** For links to the card. Only the kind's own module gives one, so that it is unique on the page. */
  id?: string
  /** Where the title leads, if anywhere. */
  titleHref?: string | null
  /** Buttons for the card, beside its title. */
  actions?: JSX.Element
  /** The image fills a strip on the left, as on the Home page's campaign cards, rather than spanning the top. */
  horizontal?: boolean
  /** The sessions it is tagged in, listed at the foot of the card. */
  sessions?: EntrySessionLink[]
  /** Shows what else has one of its tags. */
  onShowTag: (tag: string) => void
}

/** A link, NPC, location or group: its image, title, allegiance, description and link. */
export function EntryCard(props: EntryCardProps) {
  const imageName = () => `${props.entry.title} ${ENTRY_KINDS[props.kind].imageNoun}`
  return (
    <article
      data-sem="entry-card"
      id={props.id}
      data-test={`${props.hook}-card-${props.entry.id}`}
      class={cn("scroll-mt-4 rounded-lg border", props.horizontal && "flex min-h-24")}
    >
      <Show when={ENTRY_KINDS[props.kind].showsImage}>
        <Show
          when={props.horizontal}
          fallback={
            <ExternalImage
              data-test={`${props.hook}-image-${props.entry.id}`}
              src={props.entry.url}
              alt=""
              class="block max-h-[300px] w-full rounded-t-[calc(var(--radius)-1px)] object-cover object-top"
              loading="lazy"
              lightbox={{ name: imageName(), class: "w-full rounded-t-[calc(var(--radius)-1px)]" }}
            />
          }
        >
          {/* The placeholder keeps the titles of cards with and without images in line. The image is rounded itself,
              not clipped by overflow, which would cut off the focus outline of the button around it. Only the
              placeholder is muted, so that the outline is drawn on the card */}
          <div class="w-1/4 shrink-0 self-stretch">
            <ExternalImage
              data-test={`${props.hook}-image-${props.entry.id}`}
              src={props.entry.url}
              alt=""
              class="h-full w-full rounded-l-[calc(var(--radius)-1px)] object-cover"
              loading="lazy"
              lightbox={{ name: imageName(), class: "h-full w-full rounded-l-[calc(var(--radius)-1px)]" }}
              fallback={
                <div class="flex h-full w-full items-center justify-center rounded-l-[calc(var(--radius)-1px)] bg-muted">
                  {ENTRY_KINDS[props.kind].icon({ class: "h-8 w-8 text-primary", "aria-hidden": "true" })}
                </div>
              }
            />
          </div>
        </Show>
      </Show>
      <div class={cn("min-w-0 space-y-1 p-3", props.horizontal && "flex-1")}>
        <div class="flex items-start justify-between gap-2">
          <h2 class="font-medium">
            <Show when={props.titleHref} fallback={props.entry.title}>
              {(href) => <A href={href()} class={cn(INLINE_LINK_TARGET, TEXT_LINK)}>{props.entry.title}</A>}
            </Show>
          </h2>
          <Show when={props.actions}>
            <div class="flex shrink-0 items-center">{props.actions}</div>
          </Show>
        </div>
        <Show when={props.entry.ally || props.entry.antagonist}>
          <div class="flex flex-wrap gap-1">
            <Show when={props.entry.ally}>
              <Chip data-test={`${props.hook}-ally-${props.entry.id}`} variant="success">Ally</Chip>
            </Show>
            <Show when={props.entry.antagonist}>
              <Chip data-test={`${props.hook}-antagonist-${props.entry.id}`} variant="destructive">Antagonist</Chip>
            </Show>
          </div>
        </Show>
        <TagChips tags={props.entry.tags} hook={`${props.hook}-${props.entry.id}`} onShow={props.onShowTag} />
        <Show when={props.entry.description}>
          <MarkdownContent text={props.entry.description} class="text-muted-foreground" />
        </Show>
        <Show when={props.entry.url}>
          <ExternalLink data-test={`${props.hook}-link-${props.entry.id}`} href={props.entry.url} class="text-sm">
            {ENTRY_KINDS[props.kind].linkText}
          </ExternalLink>
        </Show>
        <Show when={props.sessions != null && props.sessions.length > 0}>
          {/* Padding, not margin, which the card's space-y would override. The links' hit targets reach up behind
              the title, so their text sits just under it */}
          <div data-test={`${props.hook}-sessions-${props.entry.id}`} class="pt-2">
            <p class="text-xs font-medium">Sessions</p>
            <ul class="-mt-2 flex flex-wrap gap-x-3 text-sm">
              <For each={props.sessions}>
                {(session) => (
                  <li class={INLINE_LINK_TARGET}>
                    <Show when={session.href} fallback={session.title}>
                      {(href) => <A href={href()} class={cn(INLINE_LINK_TARGET, TEXT_LINK)}>{session.title}</A>}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </Show>
      </div>
    </article>
  )
}

/** The campaign's links, NPCs, locations or groups, as cards. */
export function EntryCardsModule(props: { kind: CampaignEntryKind }) {
  const { campaignId, update, pagePath } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const config = () => ENTRY_KINDS[props.kind]
  const entries = () => sortedEntries(campaign()[props.kind])
  const editor = useEntryEditor(() => props.kind)
  const tagSearch = useTagSearch()
  const sessions = useCampaignSessions(() => (isSessionTagKind(props.kind) ? campaignId() : null))
  const sessionLinks = (id: string): EntrySessionLink[] => {
    const kind = props.kind
    if (!isSessionTagKind(kind)) return []
    return sessionsTagging(sessions(), kind, id).map((session) => ({
      title: session.title || "Untitled session",
      href: anchorHref(pagePath(), campaign(), "session-notes", sessionAnchor(session.id)),
    }))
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
            <Button data-test={`${props.kind}-add`} variant="outline" size="sm" class="gap-1" onClick={() => editor.openAdd()}>
              <Plus class="h-3 w-3" aria-hidden="true" />
              Add {config().singular}
            </Button>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Show when={entries().length > 0} fallback={<p class="text-sm text-muted-foreground">{config().empty}</p>}>
          <div data-test={`${props.kind}-list`} class={cn("grid gap-2", config().showsImage && "gap-3 sm:grid-cols-2 lg:grid-cols-3")}>
          <For each={entries()}>
            {(entry) => (
              <EntryCard
                kind={props.kind}
                entry={entry}
                hook={props.kind}
                id={entryAnchor(props.kind, entry.id)}
                sessions={sessionLinks(entry.id)}
                onShowTag={tagSearch.show}
                actions={
                  <Show when={!isReadOnly()}>
                    <Tooltip content={`Edit ${config().singular}`}>
                      <button
                        type="button"
                        data-test={`${props.kind}-edit-${entry.id}`}
                        aria-label={`Edit ${entry.title}`}
                        onClick={() => editor.openEdit(entry)}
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
                  </Show>
                }
              />
            )}
          </For>
          </div>
        </Show>
      </CardContent>
      {editor.modal}
      {tagSearch.modal}
    </Card>
  )
}
