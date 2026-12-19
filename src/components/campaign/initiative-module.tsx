import { createEffect, createSignal, For, on, Show, untrack } from "solid-js"
import Plus from "lucide-solid/icons/plus"
import RotateCcw from "lucide-solid/icons/rotate-ccw"
import Swords from "lucide-solid/icons/swords"
import X from "lucide-solid/icons/x"

import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { nextOrder, sortedEntries, type Campaign, type InitiativeEntry } from "@/lib/campaign-types"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, HOVER_ACCENT, TOUCH_TARGET, TOUCH_TARGET_BOX } from "@/lib/utils"
import type { CampaignChange } from "@/network/campaign-storage"
import { RowMoveControls } from "@/components/row-move-controls"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Combobox } from "@/components/ui/combobox"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createSortableItem, moveItem, SortableGroup, SortableList } from "@/components/ui/sortable"
import { Tooltip } from "@/components/ui/tooltip"

const entryPath = (id: string, field?: keyof InitiativeEntry) =>
  field == null ? ["initiative", "entries", id] : ["initiative", "entries", id, field]

/** Writes the order of every row whose place changed. */
function orderChanges(rows: readonly InitiativeEntry[]): CampaignChange[] {
  return rows.flatMap((row, index) => (row.order === index ? [] : [{ path: entryPath(row.id, "order"), value: index }]))
}

/** Highest first. Rows without a number go last, and ties keep the order they had. */
export function byInitiative(rows: readonly InitiativeEntry[]): InitiativeEntry[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (b.row.initiative ?? -Infinity) - (a.row.initiative ?? -Infinity) || a.index - b.index)
    .map(({ row }) => row)
}

/** A row for each named character card, as a fight starts. */
export function resetEntries(campaign: Campaign): Record<string, InitiativeEntry> {
  const rows = sortedEntries(campaign.characters)
    .filter((card) => card.characterName.trim() !== "")
    .map((card, order): InitiativeEntry => ({ id: crypto.randomUUID(), order, name: card.characterName, initiative: null, campaignCharacterId: card.id }))
  return Object.fromEntries(rows.map((row) => [row.id, row]))
}

/** Saved on blur or Enter. Blank means not rolled yet. */
function InitiativeInput(props: { entry: InitiativeEntry; onChange: (value: number | null) => void }) {
  const shown = () => (props.entry.initiative == null ? "" : String(props.entry.initiative))
  const [text, setText] = createSignal(untrack(shown))
  let focused = false
  // Another player's number shows, unless this player is typing one
  createEffect(on(shown, (value) => { if (!focused) setText(value) }, { defer: true }))
  const commit = () => {
    const raw = text().trim()
    const value = raw === "" ? null : Number.parseInt(raw, 10)
    if (value != null && Number.isNaN(value)) {
      setText(shown())
      return
    }
    if (value !== props.entry.initiative) props.onChange(value)
    setText(value == null ? "" : String(value))
  }
  return (
    <Input
      data-test={`initiative-value-${props.entry.id}`}
      aria-label={`Initiative for ${props.entry.name}`}
      inputMode="numeric"
      // The row's hover colour is too close to the usual border to tell where the field is
      class="w-16 text-center group-hover/row:border-muted-foreground"
      value={text()}
      onFocus={() => { focused = true }}
      onInput={(e) => setText(e.currentTarget.value)}
      onBlur={() => { focused = false; commit() }}
      onKeyDown={(e) => { if (e.key === "Enter") commit() }}
    />
  )
}

function InitiativeRow(props: {
  entry: InitiativeEntry
  index: number
  count: number
  onMove: (to: number) => void
  onInitiative: (value: number | null) => void
  onRemove: () => void
}) {
  const isReadOnly = useReadOnly()
  const item = createSortableItem(untrack(() => props.entry.id))
  return (
    <li
      data-sem="initiative-row"
      ref={item.ref}
      style={item.style()}
      data-test={`initiative-row-${props.entry.id}`}
      class={cn("group/row flex items-center gap-2 rounded border px-1", item.isDragging() ? "opacity-25" : HOVER_ACCENT)}
    >
      <Show when={!isReadOnly()}>
        <RowMoveControls item={item} name={props.entry.name} index={props.index} count={props.count} onMove={props.onMove} hookPrefix="initiative-" hookSuffix={props.entry.id} />
      </Show>
      <span data-test={`initiative-name-${props.entry.id}`} class="min-w-0 flex-1 truncate py-2 pl-1">{props.entry.name}</span>
      <Show
        when={!isReadOnly()}
        fallback={<span data-test={`initiative-value-${props.entry.id}`} class="w-16 text-center font-semibold">{props.entry.initiative ?? "—"}</span>}
      >
        <InitiativeInput entry={props.entry} onChange={props.onInitiative} />
        {/* Rows only last a fight, so removing one isn't a destructive action and needs no confirming */}
        <Tooltip content="Remove">
          <button
            type="button"
            data-test={`initiative-remove-${props.entry.id}`}
            aria-label={`Remove ${props.entry.name}`}
            onClick={() => props.onRemove()}
            class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-destructive")}
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </Show>
    </li>
  )
}

export function InitiativeModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const isReadOnly = useReadOnly()
  const rows = () => sortedEntries(campaign().initiative.entries)
  const savedNames = () => campaign().initiative.savedNames
  const [newName, setNewName] = createSignal("")
  const [savedOpen, setSavedOpen] = createSignal(false)

  const move = (from: number, to: number) => {
    if (from === to) return
    const changes = orderChanges(moveItem(rows(), from, to))
    if (changes.length > 0) void update(changes)
  }

  const setInitiative = (id: string, initiative: number | null) => {
    const next = rows().map((row) => (row.id === id ? { ...row, initiative } : row))
    void update([{ path: entryPath(id, "initiative"), value: initiative }, ...orderChanges(byInitiative(next))])
  }

  const add = (event?: Event) => {
    event?.preventDefault()
    const name = newName().trim()
    if (name === "") return
    const entry: InitiativeEntry = { id: crypto.randomUUID(), order: nextOrder(campaign().initiative.entries), name, initiative: null, campaignCharacterId: null }
    const changes: CampaignChange[] = [{ path: entryPath(entry.id), value: entry }]
    if (!savedNames().includes(name)) changes.push({ path: ["initiative", "savedNames"], addToList: [name] })
    void update(changes)
    setNewName("")
  }

  const changeSavedNames = (next: string[]) => {
    const removed = savedNames().filter((name) => !next.includes(name))
    const added = next.filter((name) => !savedNames().includes(name))
    const changes: CampaignChange[] = []
    if (removed.length > 0) changes.push({ path: ["initiative", "savedNames"], removeFromList: removed })
    if (added.length > 0) changes.push({ path: ["initiative", "savedNames"], addToList: added })
    if (changes.length > 0) void update(changes)
  }

  return (
    <Card data-sem="initiative-module" data-test="initiative-module">
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            <Swords class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Initiative Tracker
          </span>
          <Show when={!isReadOnly()}>
            <ConfirmButton
              data-test="initiative-reset"
              variant="outline"
              size="sm"
              verb="Reset"
              subject="initiative"
              class="gap-1"
              onConfirm={() => void update([{ path: ["initiative", "entries"], value: resetEntries(campaign()) }])}
            >
              <RotateCcw class="h-3 w-3" aria-hidden="true" />
              Reset
            </ConfirmButton>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">
        <Show when={rows().length > 0} fallback={<p class="text-sm text-muted-foreground">No one in the turn order. Reset adds each player's character.</p>}>
          <SortableGroup
            data-test="initiative-sortable"
            onMove={(id, to) => move(rows().findIndex((row) => row.id === id), to.index)}
            describe={(id) => {
              const index = rows().findIndex((row) => row.id === id)
              return `${rows()[index]?.name ?? "Row"} moved to position ${index + 1} of ${rows().length}`
            }}
          >
            <SortableList id="initiative" ids={rows().map((row) => row.id)}>
              <ol data-test="initiative-rows" class="space-y-1">
                {/* Keyed by id: each snapshot brings new objects, and a new row would lose a number being typed */}
                <For each={rows().map((row) => row.id)}>
                  {(id, index) => (
                    <Show when={campaign().initiative.entries[id]}>
                      {(entry) => (
                        <InitiativeRow
                          entry={entry()}
                          index={index()}
                          count={rows().length}
                          onMove={(to) => move(index(), to)}
                          onInitiative={(value) => setInitiative(id, value)}
                          onRemove={() => void update([{ path: entryPath(id), remove: true }])}
                        />
                      )}
                    </Show>
                  )}
                </For>
              </ol>
            </SortableList>
          </SortableGroup>
        </Show>

        <Show when={!isReadOnly()}>
          {/* The combobox keeps Enter from submitting, as it also picks an option. Its own handler has already
              taken the name by the time the key reaches the form. */}
          <form
            class="flex items-end gap-2"
            onSubmit={add}
            onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) add() }}
            noValidate
          >
            <div class="min-w-0 flex-1 space-y-1">
              <Label for="initiative-new-name">Add to the turn order</Label>
              <Combobox
                id="initiative-new-name"
                data-test="initiative-new-name"
                options={savedNames()}
                value={newName()}
                onValueChange={setNewName}
                placeholder="Name"
              />
            </div>
            <Button data-test="initiative-add" type="submit" variant="outline" class="gap-1">
              <Plus class="h-4 w-4" aria-hidden="true" />
              Add
            </Button>
          </form>

          <Collapsible open={savedOpen()} onOpenChange={setSavedOpen}>
            <CollapsibleTrigger data-test="initiative-saved-names-toggle" class={cn(TOUCH_TARGET, "flex w-full items-center gap-2 rounded-md p-2 text-left text-sm", HOVER_ACCENT)}>
              Saved names ({savedNames().length})
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <CollapsibleContent class="px-2 pt-2">
              <ChipListEditor
                data-test="initiative-saved-names"
                label="Saved names"
                labelClass="sr-only"
                itemLabel="name"
                values={savedNames()}
                onChange={changeSavedNames}
                addOpensInput
                emptyText="Names added to the turn order are saved here, to pick again."
              />
            </CollapsibleContent>
          </Collapsible>
        </Show>
      </CardContent>
    </Card>
  )
}
