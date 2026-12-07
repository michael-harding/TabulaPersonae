import { createEffect, createMemo, createSignal, For, on, onCleanup, Show, untrack } from "solid-js"
import { A } from "@solidjs/router"
import NotebookPen from "lucide-solid/icons/notebook-pen"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"

import { useAutosave, type AutosaveStatus } from "@/hooks/use-autosave"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { nextOrder, type Campaign, type CampaignSession } from "@/lib/campaign-types"
import { createPersistedSetSignal } from "@/lib/persisted-signal"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, HOVER_ACCENT, INLINE_LINK_TARGET } from "@/lib/utils"
import { deleteSession, saveSession, subscribeToSessions } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { SearchInput } from "@/components/ui/search-input"
import { Textarea } from "@/components/ui/textarea"

import { entryAnchor } from "./entry-cards-module"

type TagKind = "npcs" | "locations"
type SessionText = Pick<CampaignSession, "title" | "date" | "body">

const TAG_FIELD: Record<TagKind, "npcIds" | "locationIds"> = { npcs: "npcIds", locations: "locationIds" }
const TAG_LABEL: Record<TagKind, { plural: string; singular: string }> = {
  npcs: { plural: "NPCs", singular: "NPC" },
  locations: { plural: "Locations", singular: "location" },
}

const STATUS_TEXT: Record<AutosaveStatus, string> = {
  idle: "",
  pending: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Not saved. Check your connection.",
}

const pad = (n: number) => String(n).padStart(2, "0")
/** In the user's own time zone, not UTC: a session in the evening is that day's. */
export function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
}

const textOf = (session: CampaignSession): SessionText => ({ title: session.title, date: session.date, body: session.body })
const sameText = (a: SessionText, b: SessionText) => a.title === b.title && a.date === b.date && a.body === b.body

/** The session notes, newest first. Empty until the first snapshot. */
function useSessions(campaignId: () => string) {
  const [sessions, setSessions] = createSignal<CampaignSession[]>([])
  createEffect(() => onCleanup(subscribeToSessions(campaignId(), setSessions)))
  return sessions
}

/** The address of an entry's card on this page: its tab, then the card itself. Null when no tab shows the kind. */
function entryHref(campaign: Campaign, kind: TagKind, id: string): string | null {
  const tab = campaign.tabConfig.tabs.find((t) => t.modules.includes(kind))
  return tab == null ? null : `/campaign/${campaign.id}?tab=${encodeURIComponent(tab.id)}#${entryAnchor(kind, id)}`
}

function TagLinks(props: { session: CampaignSession; kind: TagKind }) {
  const campaign = useLoadedCampaign()
  const tags = () => props.session[TAG_FIELD[props.kind]]
    .map((id) => ({ id, entry: campaign()[props.kind][id] }))
    .filter((tag) => tag.entry != null)
  return (
    <Show when={tags().length > 0}>
      <p data-test={`session-${props.kind}-links-${props.session.id}`} class="text-sm">
        <span class="text-muted-foreground">{TAG_LABEL[props.kind].plural}: </span>
        <For each={tags()}>
          {(tag, index) => {
            const href = () => entryHref(campaign(), props.kind, tag.id)
            return (
              <>
                {index() > 0 && ", "}
                <Show when={href()} fallback={tag.entry.title}>
                  {(link) => <A href={link()} class={cn(INLINE_LINK_TARGET, "text-primary underline underline-offset-4 hover:no-underline")}>{tag.entry.title}</A>}
                </Show>
              </>
            )
          }}
        </For>
      </p>
    </Show>
  )
}

function TagEditor(props: { session: CampaignSession; kind: TagKind }) {
  const { campaignId, update } = useCampaign()
  const campaign = useLoadedCampaign()
  const ids = () => props.session[TAG_FIELD[props.kind]].filter((id) => campaign()[props.kind][id] != null)
  const options = () => Object.values(campaign()[props.kind]).sort((a, b) => a.title.localeCompare(b.title)).map((e) => e.id)
  const save = (next: string[]) => void saveSession(campaignId(), props.session.id, { [TAG_FIELD[props.kind]]: next })

  // A name that isn't an entry yet becomes one, so that it has a card to link to
  const addNew = (title: string) => {
    const existing = Object.values(campaign()[props.kind]).find((e) => e.title.trim().toLowerCase() === title.toLowerCase())
    const id = existing?.id ?? crypto.randomUUID()
    if (existing == null) {
      void update([{ path: [props.kind, id], value: { id, order: nextOrder(campaign()[props.kind]), title, description: "", url: "" } }])
    }
    if (!ids().includes(id)) save([...ids(), id])
    return true
  }

  return (
    <ChipListEditor
      data-test={`session-${props.kind}-${props.session.id}`}
      label={TAG_LABEL[props.kind].plural}
      itemLabel={TAG_LABEL[props.kind].singular}
      values={ids()}
      options={options()}
      allowCustom
      onAdd={addNew}
      optionLabel={(id) => campaign()[props.kind][id]?.title ?? ""}
      onChange={save}
    />
  )
}

function SessionItem(props: { session: CampaignSession; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { campaignId } = useCampaign()
  const isReadOnly = useReadOnly()
  const [draft, setDraft] = createSignal<SessionText>(textOf(untrack(() => props.session)))
  const [conflict, setConflict] = createSignal(false)
  // What this device last wrote, so that its own writes coming back aren't taken for another player's
  let lastSaved = untrack(draft)
  let focused = false

  const autosave = useAutosave({
    save: () => {
      const text = draft()
      lastSaved = text
      return saveSession(campaignId(), props.session.id, text)
    },
  })
  const busy = () => focused || autosave.status() === "pending" || autosave.status() === "saving"

  // Another player's change shows unless this player is in the middle of their own, which then wins when saved
  createEffect(on(() => props.session, (session) => {
    const remote = textOf(session)
    if (sameText(remote, untrack(draft))) {
      setConflict(false)
      return
    }
    if (!busy()) {
      setDraft(remote)
      lastSaved = remote
      setConflict(false)
    } else if (!sameText(remote, lastSaved)) {
      setConflict(true)
    }
  }, { defer: true }))

  const edit = (field: keyof SessionText, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
    autosave.schedule()
  }

  const fieldId = (field: string) => `session-${field}-${props.session.id}`

  return (
    <Collapsible open={props.open} onOpenChange={props.onOpenChange}>
      <article data-test={`session-${props.session.id}`} class="rounded-lg border">
        <CollapsibleTrigger data-test={`session-toggle-${props.session.id}`} class={cn("flex w-full items-center gap-3 rounded-lg p-3 text-left", HOVER_ACCENT)}>
          <span class="min-w-0 flex-1">
            <span data-test={`session-title-${props.session.id}`} class="block truncate font-semibold">{draft().title || "Untitled session"}</span>
            <span class="block text-sm text-muted-foreground">{formatDate(draft().date)}</span>
          </span>
          <CollapsibleChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div
            class="space-y-4 border-t p-3"
            onFocusIn={() => { focused = true }}
            onFocusOut={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
              focused = false
              void autosave.flush()
            }}
          >
            <Show
              when={!isReadOnly()}
              fallback={
                <Show when={draft().body} fallback={<p class="text-sm text-muted-foreground">No notes yet.</p>}>
                  <MarkdownContent text={draft().body} />
                </Show>
              }
            >
              <div class="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div class="space-y-1">
                  <Label for={fieldId("title")}>Title</Label>
                  <Input id={fieldId("title")} data-test={`session-title-input-${props.session.id}`} value={draft().title} onInput={(e) => edit("title", e.currentTarget.value)} />
                </div>
                <div class="space-y-1">
                  <Label for={fieldId("date")}>Date</Label>
                  <Input id={fieldId("date")} data-test={`session-date-input-${props.session.id}`} type="date" value={draft().date} onInput={(e) => edit("date", e.currentTarget.value)} />
                </div>
              </div>
              <div class="space-y-1">
                <Label for={fieldId("body")}>Notes</Label>
                <Textarea
                  id={fieldId("body")}
                  data-test={`session-body-input-${props.session.id}`}
                  rows={8}
                  value={draft().body}
                  onInput={(e) => edit("body", e.currentTarget.value)}
                  placeholder="What happened, who the party met, what's next..."
                />
              </div>
            </Show>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span data-test={`session-save-status-${props.session.id}`} aria-live="polite">{STATUS_TEXT[autosave.status()]}</span>
              <Show when={conflict()}>
                <span data-test={`session-conflict-${props.session.id}`}>Updated by another player: the last save wins.</span>
              </Show>
            </div>
            <TagLinks session={props.session} kind="npcs" />
            <TagLinks session={props.session} kind="locations" />
            <Show when={!isReadOnly()}>
              <TagEditor session={props.session} kind="npcs" />
              <TagEditor session={props.session} kind="locations" />
              <div class="flex justify-end">
                <ConfirmButton
                  data-test={`session-delete-${props.session.id}`}
                  variant="outline"
                  size="sm"
                  verb="Delete"
                  subject={draft().title || "session"}
                  class="gap-1"
                  onConfirm={() => void deleteSession(campaignId(), props.session.id)}
                >
                  <Trash2 class="h-3 w-3" aria-hidden="true" />
                  Delete Session
                </ConfirmButton>
              </div>
            </Show>
          </div>
        </CollapsibleContent>
      </article>
    </Collapsible>
  )
}

export function SessionNotesModule() {
  const { campaignId } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const sessions = useSessions(campaignId)
  const [search, setSearch] = createSignal("")
  const [openIds, setOpenIds] = createPersistedSetSignal<string>(() => `dnd-collapsible-sessions-${campaignId()}`, [])

  const tagTitles = (session: CampaignSession) => [
    ...session.npcIds.map((id) => campaign().npcs[id]?.title ?? ""),
    ...session.locationIds.map((id) => campaign().locations[id]?.title ?? ""),
  ]
  const shown = createMemo(() => {
    const query = search().trim().toLowerCase()
    if (query === "") return sessions()
    return sessions().filter((session) =>
      [session.title, session.body, ...tagTitles(session)].some((text) => text.toLowerCase().includes(query)))
  })

  const byId = createMemo(() => new Map(sessions().map((session) => [session.id, session])))

  const setOpen = (id: string, open: boolean) => setOpenIds((prev) => {
    const next = new Set(prev)
    if (open) next.add(id)
    else next.delete(id)
    return next
  })

  const addSession = () => {
    const id = crypto.randomUUID()
    void saveSession(campaignId(), id, { title: `Session ${sessions().length + 1}`, date: today(), body: "", npcIds: [], locationIds: [] })
    setOpen(id, true)
  }

  return (
    <Card data-sem="session-notes-module" data-test="session-notes-module">
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            <NotebookPen class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Session Notes
          </span>
          <Show when={!isReadOnly()}>
            <Button data-test="session-add" variant="outline" size="sm" class="gap-1" onClick={addSession}>
              <Plus class="h-3 w-3" aria-hidden="true" />
              Add Session
            </Button>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-3">
        <SearchInput data-test="session-search" subject="session notes" value={search()} onChange={setSearch} />
        <Show
          when={shown().length > 0}
          fallback={<p class="text-sm text-muted-foreground">{sessions().length === 0 ? "No sessions yet." : "No sessions match your search."}</p>}
        >
          {/* Keyed by id: each snapshot brings new objects, and a new item would lose what is being typed in it */}
          <For each={shown().map((session) => session.id)}>
            {(id) => (
              <Show when={byId().get(id)}>
                {(session) => <SessionItem session={session()} open={openIds().has(id)} onOpenChange={(open) => setOpen(id, open)} />}
              </Show>
            )}
          </For>
        </Show>
      </CardContent>
    </Card>
  )
}
