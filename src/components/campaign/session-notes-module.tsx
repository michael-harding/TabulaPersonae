import { createEffect, createMemo, createSignal, For, on, onCleanup, Show, untrack } from "solid-js"
import { useLocation } from "@solidjs/router"
import BookOpenText from "lucide-solid/icons/book-open-text"
import Check from "lucide-solid/icons/check"
import NotebookPen from "lucide-solid/icons/notebook-pen"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import X from "lucide-solid/icons/x"

import { useAutosave, type AutosaveStatus } from "@/hooks/use-autosave"
import { useCampaignSessions } from "@/hooks/use-campaign-sessions"
import { anchorHref, entryAnchor, sessionAnchor } from "@/lib/campaign-anchors"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { campaignTags } from "@/lib/campaign-search"
import { nextOrder, SESSION_TITLE_MAX_LENGTH, TAG_MAX_COUNT, TAG_MAX_LENGTH, type CampaignSession } from "@/lib/campaign-types"
import { createPersistedSetSignal } from "@/lib/persisted-signal"
import { useReadOnly } from "@/lib/read-only-context"
import { SESSION_TAG_FIELD, SESSION_TAG_KINDS, type SessionTagKind } from "@/lib/session-tags"
import { hashTargetId } from "@/lib/url-utils"
import { cn, HOVER_ACCENT, TOUCH_TARGET_BOX } from "@/lib/utils"
import { changeSessionList, createSession, deleteSession, saveSession, type SessionListField } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { MarkdownEditor } from "@/components/ui/markdown-editor"
import { Tooltip } from "@/components/ui/tooltip"

import { EntryCard, useEntryEditor } from "./entry-cards-module"
import { showTagLabel } from "./tag-chips"
import { useTagSearch } from "./tag-search-modal"

type SessionText = Pick<CampaignSession, "title" | "date" | "body">

const TAG_LABEL: Record<SessionTagKind, { plural: string; singular: string }> = {
  npcs: { plural: "NPCs", singular: "NPC" },
  locations: { plural: "Locations", singular: "location" },
  groups: { plural: "Groups", singular: "group" },
}

const STATUS_TEXT: Record<AutosaveStatus, string> = {
  idle: "",
  pending: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  // Offline, a save waits for the connection instead of failing, so a failure is the server refusing it
  error: "Couldn't save these notes. Copy anything you need before leaving this page.",
}

/** The rules refuse a longer date, and with it the title and notes saved alongside. */
const SESSION_DATE_MAX = "9999-12-31"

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

/** Switches a session's notes between reading them and editing them. */
function NotesModeToggle(props: { sessionId: string; editing: boolean; ref: (element: HTMLButtonElement) => void; onClick: () => void }) {
  const text = () => (props.editing ? "Read notes" : "Edit notes")
  return (
    <Tooltip content={text()}>
      <Button
        ref={props.ref}
        data-test={`session-mode-toggle-${props.sessionId}`}
        variant="ghost"
        size="bareIcon"
        aria-label={text()}
        onClick={() => props.onClick()}
      >
        <Show when={props.editing} fallback={<NotebookPen class="h-4 w-4" aria-hidden="true" />}>
          <BookOpenText class="h-4 w-4" aria-hidden="true" />
        </Show>
      </Button>
    </Tooltip>
  )
}

/** Saves the values ChipListEditor added to a list or took from it, rather than the list as this device has it. */
function saveListChange(campaignId: string, sessionId: string, field: SessionListField, previous: readonly string[], next: readonly string[]) {
  const added = next.filter((value) => !previous.includes(value))
  const removed = previous.filter((value) => !next.includes(value))
  if (added.length > 0) void changeSessionList(campaignId, sessionId, field, { addToList: added })
  if (removed.length > 0) void changeSessionList(campaignId, sessionId, field, { removeFromList: removed })
}

const textOf = (session: CampaignSession): SessionText => ({ title: session.title, date: session.date, body: session.body })
const sameText = (a: SessionText, b: SessionText) => a.title === b.title && a.date === b.date && a.body === b.body

function SessionLabels(props: { session: CampaignSession; sessions: readonly CampaignSession[]; onShowTag: (tag: string) => void }) {
  const { campaignId } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  return (
    <Show when={!isReadOnly() || props.session.tags.length > 0}>
      <ChipListEditor
        data-test={`session-${props.session.id}-tag-editor`}
        label="Tags"
        itemLabel="tag"
        values={props.session.tags}
        onChange={(tags) => saveListChange(campaignId(), props.session.id, "tags", props.session.tags, tags)}
        show={{ onClick: props.onShowTag, label: showTagLabel }}
        editing={!isReadOnly()}
        suggestions={campaignTags(campaign(), props.sessions)}
        addOpensInput
        max={TAG_MAX_COUNT}
        maxLength={TAG_MAX_LENGTH}
      />
    </Show>
  )
}

/** A session's NPCs, locations or groups, as their cards. */
function SessionTags(props: { session: CampaignSession; kind: SessionTagKind; onShowTag: (tag: string) => void }) {
  const { campaignId, update, pagePath } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const editor = useEntryEditor(() => props.kind)
  const hook = () => `session-${props.kind}-${props.session.id}`
  const label = () => TAG_LABEL[props.kind]
  const ids = () => props.session[SESSION_TAG_FIELD[props.kind]].filter((id) => campaign()[props.kind][id] != null)
  const options = () => Object.values(campaign()[props.kind]).sort((a, b) => a.title.localeCompare(b.title)).map((e) => e.id)
  const save = (next: string[]) => saveListChange(campaignId(), props.session.id, SESSION_TAG_FIELD[props.kind], ids(), next)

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

  // null: read-only, where a card has no actions
  const card = (id: string, remove: (() => void) | null) => (
    <Show when={campaign()[props.kind][id]}>
      {(entry) => (
        <EntryCard
          kind={props.kind}
          entry={entry()}
          hook={hook()}
          horizontal
          titleHref={anchorHref(pagePath(), campaign(), props.kind, entryAnchor(props.kind, id))}
          onShowTag={props.onShowTag}
          actions={remove == null ? null : (
            <>
              <Tooltip content={`Edit ${label().singular}`}>
                <button
                  type="button"
                  data-test={`${hook()}-edit-${id}`}
                  aria-label={`Edit ${entry().title}`}
                  onClick={() => editor.openEdit(entry())}
                  class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
                >
                  <Pencil class="h-4 w-4" aria-hidden="true" />
                </button>
              </Tooltip>
              {/* Only untags it: the entry itself stays, so one click is enough */}
              <Tooltip content="Remove from session">
                <button
                  type="button"
                  data-test={`${hook()}-remove-${id}`}
                  aria-label={`Remove ${entry().title} from this session`}
                  onClick={remove}
                  class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
                >
                  <X class="h-4 w-4" aria-hidden="true" />
                </button>
              </Tooltip>
            </>
          )}
        />
      )}
    </Show>
  )

  return (
    <>
      <Show
        when={!isReadOnly()}
        fallback={
          <Show when={ids().length > 0}>
            <div data-test={hook()} class="space-y-1">
              <p class="text-xs font-medium">{label().plural}</p>
              <div class="flex flex-col gap-2">
                <For each={ids()}>{(id) => card(id, null)}</For>
              </div>
            </div>
          </Show>
        }
      >
        <ChipListEditor
          data-test={hook()}
          label={label().plural}
          itemLabel={label().singular}
          values={ids()}
          options={options()}
          allowCustom
          customLabel="New…"
          onAdd={addNew}
          optionLabel={(id) => campaign()[props.kind][id]?.title ?? ""}
          onChange={save}
          stacked
          renderChip={(id, remove) => card(id, remove)}
        />
      </Show>
      {editor.modal}
    </>
  )
}

function SessionItem(props: {
  session: CampaignSession
  /** Every session, for the tags they use. */
  sessions: readonly CampaignSession[]
  open: boolean
  /** Just added here, so its title and date start as inputs, showing the player they can be changed. */
  added: boolean
  onOpenChange: (open: boolean) => void
  onShowTag: (tag: string) => void
  /** Whether the list should keep this session where it is instead of moving it to where its date sorts. */
  onHoldPlace: (hold: boolean) => void
}) {
  const { campaignId } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const [draft, setDraft] = createSignal<SessionText>(textOf(untrack(() => props.session)))
  const [conflict, setConflict] = createSignal(false)
  // What this device last wrote, so that its own writes coming back aren't taken for another player's
  let lastSaved = untrack(draft)
  // In the title, date or notes field. Not the rest of the session: a player reading the notes or tagging an NPC
  // isn't changing the text, so another player's change to it shows at once
  let focused = false
  let headingFields: HTMLDivElement | undefined
  let notesFields: HTMLDivElement | undefined
  let titleInput: HTMLInputElement | undefined
  let headingEdit: HTMLButtonElement | undefined
  let headingDone: HTMLButtonElement | undefined
  const [headingEditing, setHeadingEditing] = createSignal(untrack(() => props.added))
  const editingHeading = () => props.open && !isReadOnly() && headingEditing()
  const startHeading = () => {
    setHeadingEditing(true)
    titleInput?.focus()
  }
  const finishHeading = () => {
    // A click doesn't focus the button in every browser, so focus may still be in a field that is about to go
    leaveTextFields()
    setHeadingEditing(false)
    // Each mode has its own button, so the one clicked is gone and focus would fall back to the page
    headingEdit?.focus()
  }
  // Notes already written open to read; empty ones, as every new session's are, open to write in
  const [editing, setEditing] = createSignal(untrack(() => props.session.body) === "")
  let modeToggle: HTMLButtonElement | undefined
  const toggleMode = () => {
    setEditing((prev) => !prev)
    // Each mode has its own button, so the one clicked is gone and focus would fall back to the page
    modeToggle?.focus()
  }
  const modeToggleButton = () => (
    <NotesModeToggle sessionId={props.session.id} editing={editing()} ref={(element) => (modeToggle = element)} onClick={toggleMode} />
  )

  const autosave = useAutosave({
    save: async () => {
      const text = draft()
      const previous = lastSaved
      lastSaved = text
      const saved = await saveSession(campaignId(), props.session.id, text)
      if (!saved) lastSaved = previous
      return saved
    },
  })
  // After a failed save the draft is the only copy of what was typed, so nothing replaces it
  const busy = () => focused || (autosave.status() !== "idle" && autosave.status() !== "saved")

  // A date saves as it is typed, so the list would move the session, and the player's place, as soon as a month
  // changed, before the day is set
  createEffect(() => props.onHoldPlace(editingHeading()))
  onCleanup(() => props.onHoldPlace(false))

  const inTextFields = (target: EventTarget | null) =>
    target instanceof Node && target !== modeToggle && target !== headingDone && (headingFields?.contains(target) === true || notesFields?.contains(target) === true)

  // Another player's change shows unless this player is in the middle of their own, which then wins when saved
  const showRemote = (session: CampaignSession) => {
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
  }
  createEffect(on(() => props.session, showRemote, { defer: true }))

  const leaveTextFields = () => {
    if (!focused) return
    focused = false
    // A change that arrived while the player was typing waited for this, unless theirs is still unsaved
    showRemote(props.session)
    void autosave.flush()
  }
  // Collapsing removes the field being typed in, which not every browser reports as focus leaving it
  const changeOpen = (open: boolean) => {
    if (!open) {
      leaveTextFields()
      setHeadingEditing(false)
    }
    props.onOpenChange(open)
  }

  const edit = (field: keyof SessionText, value: string) => {
    if (field === "date" && value.length > SESSION_DATE_MAX.length) return
    setDraft((prev) => ({ ...prev, [field]: value }))
    autosave.schedule()
  }

  const renderedNotes = () => (
    <Show when={draft().body} fallback={<p class="text-sm text-muted-foreground">No notes yet.</p>}>
      <MarkdownContent text={draft().body} centered />
    </Show>
  )

  const fieldId = (field: string) => `session-${field}-${props.session.id}`
  // Read-only, a session that tags nothing has no second column, so its notes take the whole width
  const twoColumns = () => !isReadOnly() || props.session.tags.length > 0 ||
    SESSION_TAG_KINDS.some((kind) => props.session[SESSION_TAG_FIELD[kind]].some((id) => campaign()[kind][id] != null))

  return (
    <Collapsible open={props.open} onOpenChange={changeOpen}>
      <article
        data-sem="session-item"
        id={sessionAnchor(props.session.id)}
        data-test={`session-${props.session.id}`}
        class="scroll-mt-4 rounded-lg border"
        // Notes save themselves, so Ctrl+S saves now instead of opening the browser's Save Page dialog
        onKeyDown={(e) => {
          if (isReadOnly() || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "s") return
          e.preventDefault()
          void autosave.flush()
        }}
        onFocusIn={(e) => {
          if (inTextFields(e.target)) focused = true
        }}
        onFocusOut={(e) => {
          if (!inTextFields(e.relatedTarget)) leaveTextFields()
        }}
      >
        {/* The title isn't part of the trigger, so its edit button can sit beside it. A cap on its width keeps
            the trigger something to tap on a narrow screen; while editing, the inputs get the room instead */}
        <div class="flex items-start">
          <div class={cn("min-w-0 p-3", editingHeading() ? "flex-1" : "max-w-[60%] sm:max-w-[75%]")}>
            <Show
              when={editingHeading()}
              fallback={
                <>
                  <span data-test={`session-title-${props.session.id}`} class="block break-words font-semibold">{draft().title || "Untitled session"}</span>
                  <span class="block text-sm text-muted-foreground">{formatDate(draft().date)}</span>
                </>
              }
            >
              {/* Done sits on the inputs' line: beside the date on a phone, where the title has a line of its own */}
              <div ref={headingFields} class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                <div class="col-span-2 space-y-1 sm:col-span-1">
                  <Label for={fieldId("title")}>Title</Label>
                  <Input ref={titleInput} id={fieldId("title")} data-test={`session-title-input-${props.session.id}`} maxLength={SESSION_TITLE_MAX_LENGTH} value={draft().title} onInput={(e) => edit("title", e.currentTarget.value)} />
                </div>
                <div class="space-y-1">
                  <Label for={fieldId("date")}>Date</Label>
                  <Input id={fieldId("date")} data-test={`session-date-input-${props.session.id}`} type="date" max={SESSION_DATE_MAX} value={draft().date} onInput={(e) => {
                    // A date that doesn't exist yet, like 31 November on the way to 30 November, reads as no date.
                    // Setting the input to that empty value would wipe what has been typed, and the date with it
                    if (!e.currentTarget.validity.badInput) edit("date", e.currentTarget.value)
                  }} />
                </div>
                <Tooltip content="Done editing title and date">
                  <Button
                    ref={headingDone}
                    data-test={`session-heading-done-${props.session.id}`}
                    variant="outline"
                    size="bareIcon"
                    aria-label="Done editing title and date"
                    onClick={finishHeading}
                  >
                    <Check class="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </div>
            </Show>
          </div>
          <Show when={props.open && !isReadOnly() && !editingHeading()}>
            <Tooltip content="Edit title and date">
              <Button
                ref={headingEdit}
                data-test={`session-heading-toggle-${props.session.id}`}
                variant="ghost"
                size="bareIcon"
                aria-label="Edit title and date"
                onClick={startHeading}
              >
                <Pencil class="h-4 w-4" aria-hidden="true" />
              </Button>
            </Tooltip>
          </Show>
          <CollapsibleTrigger
            data-test={`session-toggle-${props.session.id}`}
            aria-label={draft().title || "Untitled session"}
            class={cn("flex min-h-11 min-w-11 items-center justify-end self-stretch rounded-r-lg p-3 data-[expanded]:rounded-br-none", editingHeading() ? "shrink-0" : "flex-1", HOVER_ACCENT)}
          >
            <CollapsibleChevron />
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div class="space-y-4 border-t p-3">
            <div class={cn("grid gap-4", twoColumns() && "lg:grid-cols-2 lg:gap-6")}>
              <div class="min-w-0 space-y-4">
                <Show when={isReadOnly()}>{renderedNotes()}</Show>
                <Show when={!isReadOnly() && !editing()}>
                  <div data-test={`session-notes-view-${props.session.id}`} class="space-y-1">
                    <div class="flex items-center justify-between gap-2">
                      <p class="text-sm font-medium leading-none">Notes</p>
                      {modeToggleButton()}
                    </div>
                    {renderedNotes()}
                  </div>
                </Show>
                <Show when={!isReadOnly() && editing()}>
                  <div ref={notesFields}>
                    <MarkdownEditor
                      id={fieldId("body")}
                      label="Notes"
                      data-test={`session-body-input-${props.session.id}`}
                      rows={8}
                      value={draft().body}
                      onValueChange={(value) => edit("body", value)}
                      placeholder="What happened, who the party met, what's next..."
                      labelAction={modeToggleButton()}
                    />
                  </div>
                </Show>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span data-test={`session-save-status-${props.session.id}`} aria-live="polite">{STATUS_TEXT[autosave.status()]}</span>
                  <Show when={conflict()}>
                    <span data-test={`session-conflict-${props.session.id}`}>Updated by another player: the last save wins.</span>
                  </Show>
                </div>
              </div>
              <Show when={twoColumns()}>
                <div class="min-w-0 space-y-4">
                  <SessionLabels session={props.session} sessions={props.sessions} onShowTag={props.onShowTag} />
                  <For each={SESSION_TAG_KINDS}>{(kind) => <SessionTags session={props.session} kind={kind} onShowTag={props.onShowTag} />}</For>
                </div>
              </Show>
            </div>
            <Show when={!isReadOnly()}>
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
  const isReadOnly = useReadOnly()
  const sessions = useCampaignSessions(campaignId)
  const location = useLocation()
  const tagSearch = useTagSearch()
  const [openIds, setOpenIds] = createPersistedSetSignal<string>(() => `dnd-collapsible-sessions-${campaignId()}`, [])

  const byId = createMemo(() => new Map(sessions().map((session) => [session.id, session])))

  const [held, setHeld] = createSignal<ReadonlySet<string>>(new Set())
  const holdPlace = (id: string, hold: boolean) => setHeld((prev) => {
    if (prev.has(id) === hold) return prev
    const next = new Set(prev)
    if (hold) next.add(id)
    else next.delete(id)
    return next
  })
  // Moving an element takes focus out of it, so whatever had focus before the sessions move gets it back after
  let focusBeforeMove: Element | null = null
  // While any session holds its place, so do the others. One added meanwhile goes before the session that
  // follows it by date, as it would in a sorted list
  const order = createMemo<readonly string[]>((prev) => {
    const sorted = sessions().map((session) => session.id)
    let next = sorted
    if (held().size > 0) {
      const present = new Set(sorted)
      next = prev.filter((id) => present.has(id))
      for (let index = sorted.length - 1; index >= 0; index--) {
        if (next.includes(sorted[index])) continue
        const following = next.indexOf(sorted[index + 1])
        next.splice(following === -1 ? next.length : following, 0, sorted[index])
      }
    }
    if (next.length === prev.length && next.every((id, index) => id === prev[index])) return prev
    focusBeforeMove = document.activeElement
    return next
  }, [])
  createEffect(on(order, () => {
    const element = focusBeforeMove
    focusBeforeMove = null
    if (element instanceof HTMLElement && element.isConnected && document.activeElement !== element) element.focus()
  }, { defer: true }))

  const setOpen = (id: string, open: boolean) => setOpenIds((prev) => {
    const next = new Set(prev)
    if (open) next.add(id)
    else next.delete(id)
    return next
  })

  // A link from an NPC's, location's or group's card (#session-notes-<id>) opens the session it names. The notes
  // arrive after the page has scrolled to the link, so this scrolls again once they have
  const linkedId = createMemo(() => {
    const target = hashTargetId(location.hash)
    return sessions().find((session) => sessionAnchor(session.id) === target)?.id ?? null
  })
  createEffect(on(linkedId, (id) => {
    if (id == null) return
    setOpen(id, true)
    requestAnimationFrame(() => document.getElementById(sessionAnchor(id))?.scrollIntoView({ block: "start" }))
  }))

  // Not reactive: a session reads it once, when it first shows
  const added = new Set<string>()
  const addSession = () => {
    const id = crypto.randomUUID()
    added.add(id)
    void createSession(campaignId(), { id, title: `Session ${sessions().length + 1}`, date: today(), body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] })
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
        <Show when={sessions().length > 0} fallback={<p class="text-sm text-muted-foreground">No sessions yet.</p>}>
          {/* Keyed by id: each snapshot brings new objects, and a new item would lose what is being typed in it */}
          <For each={order()}>
            {(id) => (
              <Show when={byId().get(id)}>
                {(session) => (
                  <SessionItem
                    session={session()}
                    sessions={sessions()}
                    open={openIds().has(id)}
                    added={added.has(id)}
                    onOpenChange={(open) => setOpen(id, open)}
                    onShowTag={tagSearch.show}
                    onHoldPlace={(hold) => holdPlace(id, hold)}
                  />
                )}
              </Show>
            )}
          </For>
        </Show>
      </CardContent>
      {tagSearch.modal}
    </Card>
  )
}
