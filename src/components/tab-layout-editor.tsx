import { createSignal, createEffect, on, untrack, For, Show } from "solid-js"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import X from "lucide-solid/icons/x"

import type { TabConfig } from "@/lib/tab-config-types"
import { cn, HOVER_ACCENT, TOUCH_TARGET_BOX } from "@/lib/utils"
import { Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleChevron } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ChipButton } from "@/components/ui/chip-button"
import { Input } from "@/components/ui/input"
import { FieldError } from "@/components/ui/form-validation"
import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { RowMoveControls } from "@/components/row-move-controls"
import { SortableGroup, SortableList, createSortableItem, moveItem } from "@/components/ui/sortable"

/** A module that can be put on a tab, in the order they are offered. */
export interface TabLayoutModule<M extends string = string> {
  id: M
  label: string
}

interface SortableModuleRowProps {
  /** A module can be in more than one tab, so its hooks need this to stay unique. */
  tabId: string
  moduleId: string
  label: string
  index: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
}

function SortableModuleRow(props: SortableModuleRowProps) {
  const item = createSortableItem(untrack(() => props.moduleId))
  const label = () => props.label
  return (
    <div
      ref={item.ref}
      style={item.style()}
      class={cn(
        "flex items-center gap-2 rounded transition-colors",
        item.isDragging() ? "opacity-25" : HOVER_ACCENT,
      )}
      data-sem="draggable-module"
    >
      <RowMoveControls item={item} name={label()} index={props.index} count={props.count} onMove={props.onMove} hookPrefix="module-" hookSuffix={`${props.tabId}-${props.moduleId}`} />
      <span class="flex-1 text-sm">{label()}</span>
      <ConfirmButton
        data-test={`remove-module-${props.tabId}-${props.moduleId}`}
        verb="Remove"
        subject={label()}
        variant="ghostDestructive"
        size="bareIcon"
        onConfirm={props.onRemove}
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </ConfirmButton>
    </div>
  )
}

interface SortableTabRowProps<M extends string> {
  tab: TabConfig<M>
  modules: TabLayoutModule<M>[]
  index: number
  count: number
  onMove: (to: number) => void
  expanded: boolean
  onToggle: (open: boolean) => void
  onRename: (label: string) => void
  onDelete: () => void
  onAddModule: (moduleId: M) => void
  onRemoveModule: (moduleId: M) => void
  onReorderModules: (fromIndex: number, toIndex: number) => void
  disableDelete: boolean
}

function SortableTabRow<M extends string>(props: SortableTabRowProps<M>) {
  const item = createSortableItem(untrack(() => props.tab.id))
  const [renaming, setRenaming] = createSignal(false)
  const [renameValue, setRenameValue] = createSignal("")
  const renameId = () => `tab-rename-${props.tab.id}`
  const renameValidation = useFormValidation(() => [requiredText(renameId(), "Tab name", renameValue())])
  let renameInput: HTMLInputElement | undefined
  createEffect(() => {
    if (!renaming()) setRenameValue(props.tab.label)
  })
  createEffect(on(renaming, () => renameValidation.reset(), { defer: true }))

  const moduleIds = () => props.tab.modules

  const labelOf = (moduleId: string) => props.modules.find((m) => m.id === moduleId)?.label ?? moduleId
  const indexOf = (moduleId: string) => moduleIds().findIndex((m) => m === moduleId)

  const onModuleMove = (moduleId: string, to: { index: number }) => {
    const from = indexOf(moduleId)
    if (from >= 0 && from !== to.index) props.onReorderModules(from, to.index)
  }
  const describeModule = (moduleId: string) =>
    `${labelOf(moduleId)} moved to position ${indexOf(moduleId) + 1} of ${moduleIds().length}`

  const availableModules = () => props.modules.filter((m) => !props.tab.modules.includes(m.id))

  const submitRename = () => {
    if (!renameValidation.validate()) {
      renameInput?.focus()
      return
    }
    props.onRename(renameValue().trim())
    setRenaming(false)
  }

  return (
    <div
      ref={item.ref}
      data-test={`tab-row-${props.tab.id}`}
      style={item.style()}
      class={cn("border rounded-md bg-card transition-opacity", item.isDragging() && "opacity-25")}
    >
      <Collapsible open={props.expanded} onOpenChange={props.onToggle}>
        <div class="flex items-center gap-2 px-3 py-1">
          <RowMoveControls item={item} name={props.tab.label} index={props.index} count={props.count} onMove={props.onMove} hookPrefix="tab-" hookSuffix={props.tab.id} />

          <Show
            when={renaming()}
            fallback={
              <span class="flex-1 font-medium truncate">{props.tab.label}</span>
            }
          >
            {/* noValidate: the browser's own required-field popup would pre-empt the error UI (see
                FieldError) */}
            <form
              onSubmit={(e) => { e.preventDefault(); submitRename() }}
              noValidate
              class="flex-1"
            >
              <div class="flex gap-2">
                <Input
                  ref={renameInput}
                  id={renameId()}
                  value={renameValue()}
                  onInput={(e) => setRenameValue(e.currentTarget.value)}
                  autofocus
                  required
                  aria-label={`New name for ${props.tab.label}`}
                  {...renameValidation.controlProps(renameId())}
                  class="h-11 text-sm"
                  data-test={`tab-rename-input-${props.tab.id}`}
                />
                <Button type="submit" size="sm" class="h-11" data-test={`tab-rename-save-${props.tab.id}`}>Save</Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-11"
                  onClick={() => { setRenaming(false); setRenameValue(props.tab.label) }}
                  data-test={`tab-rename-cancel-${props.tab.id}`}
                >
                  Cancel
                </Button>
              </div>
              <FieldError validation={renameValidation} fieldId={renameId()} announce />
            </form>
          </Show>

          <Show when={!renaming()}>
            <div class="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => { setRenameValue(props.tab.label); setRenaming(true) }}
                class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground transition-colors")}
                aria-label={`Rename ${props.tab.label}`}
                data-test={`tab-rename-${props.tab.id}`}
              >
                <Pencil class="h-4 w-4" aria-hidden="true" />
              </button>
              <ConfirmButton
                data-test={`tab-delete-${props.tab.id}`}
                verb="Delete"
                subject="tab"
                variant="ghostDestructive"
                size="bareIcon"
                onConfirm={props.onDelete}
                disabled={props.disableDelete}
                class="disabled:pointer-events-auto disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-muted-foreground"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </ConfirmButton>
              <CollapsibleTrigger
                class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground transition-colors")}
                data-test={`tab-toggle-${props.tab.id}`}
                aria-label={`${props.expanded ? "Collapse" : "Expand"} ${props.tab.label}`}
              >
                <CollapsibleChevron />
              </CollapsibleTrigger>
            </div>
          </Show>
        </div>

        <CollapsibleContent>
          <div class="px-4 pb-4 space-y-4 border-t pt-3">
            <div>
              <p class="text-xs font-medium text-muted-foreground uppercase tracking-wide">Modules</p>
              <Show
                when={props.tab.modules.length > 0}
                fallback={
                  <p class="mt-1 text-sm text-muted-foreground py-2">No modules added yet.</p>
                }
              >
                <SortableGroup onMove={onModuleMove} describe={describeModule} data-test={`tab-modules-${props.tab.id}`}>
                  <SortableList id="modules" ids={moduleIds()}>
                    <For each={props.tab.modules}>
                      {(moduleId, index) => (
                        <SortableModuleRow
                          tabId={props.tab.id}
                          moduleId={moduleId}
                          label={labelOf(moduleId)}
                          index={index()}
                          count={props.tab.modules.length}
                          onMove={(to) => props.onReorderModules(index(), to)}
                          onRemove={() => props.onRemoveModule(moduleId)}
                        />
                      )}
                    </For>
                  </SortableList>
                </SortableGroup>
              </Show>
            </div>

            <Show when={availableModules().length > 0}>
              <div class="space-y-2">
                <p class="text-xs font-medium text-muted-foreground uppercase tracking-wide">Add Module</p>
                <div class="flex flex-wrap gap-x-2">
                  <For each={availableModules()}>
                    {(module) => (
                      <ChipButton
                        data-test={`add-module-${props.tab.id}-${module.id}`}
                        action="add"
                        variant="outline"
                        onClick={() => props.onAddModule(module.id)}
                      >
                        {module.label}
                      </ChipButton>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export interface TabLayoutEditorProps<M extends string> {
  tabs: TabConfig<M>[]
  /** Every module that can be put on a tab. */
  modules: TabLayoutModule<M>[]
  onSave: (tabs: TabConfig<M>[]) => void
}

/** Edits a set of tabs: the user's own for character sheets, or a campaign's. */
export function TabLayoutEditor<M extends string>(props: TabLayoutEditorProps<M>) {
  const [expandedTabs, setExpandedTabs] = createSignal<Set<string>>(new Set())
  createEffect(() => {
    const tabs = props.tabs
    const validIds = new Set(tabs.map((t) => t.id))
    setExpandedTabs((prev) => {
      const filtered = new Set([...prev].filter((id) => validIds.has(id)))
      if (filtered.size === 0 && tabs.length > 0) filtered.add(tabs[0].id)
      return filtered
    })
  })
  const [addingTab, setAddingTab] = createSignal(false)
  const [newTabLabel, setNewTabLabel] = createSignal("")

  const tabs = () => props.tabs
  const tabIds = () => tabs().map((t) => t.id)

  const updateTabs = (updated: TabConfig<M>[]) => props.onSave(updated)

  const addTabValidation = useFormValidation(() => [requiredText("new-tab-name", "Tab name", newTabLabel())])
  let newTabInput: HTMLInputElement | undefined
  createEffect(on(addingTab, () => addTabValidation.reset(), { defer: true }))

  const addTab = () => {
    if (!addTabValidation.validate()) {
      newTabInput?.focus()
      return
    }
    const label = newTabLabel().trim()
    const newTab: TabConfig<M> = { id: crypto.randomUUID(), label, modules: [] }
    updateTabs([...tabs(), newTab])
    setExpandedTabs((prev) => new Set([...prev, newTab.id]))
    setNewTabLabel("")
    setAddingTab(false)
  }

  const deleteTab = (tabId: string) => {
    if (tabs().length <= 1) return
    updateTabs(tabs().filter((t) => t.id !== tabId))
    setExpandedTabs((prev) => { const next = new Set(prev); next.delete(tabId); return next })
  }

  const renameTab = (tabId: string, label: string) => {
    updateTabs(tabs().map((t) => (t.id === tabId ? { ...t, label } : t)))
  }

  const addModule = (tabId: string, moduleId: M) => {
    updateTabs(tabs().map((t) => (t.id === tabId ? { ...t, modules: [...t.modules, moduleId] } : t)))
  }

  const removeModule = (tabId: string, moduleId: M) => {
    updateTabs(tabs().map((t) => (t.id === tabId ? { ...t, modules: t.modules.filter((m) => m !== moduleId) } : t)))
  }

  const reorderModules = (tabId: string, fromIndex: number, toIndex: number) => {
    updateTabs(tabs().map((t) => (t.id === tabId ? { ...t, modules: moveItem(t.modules, fromIndex, toIndex) } : t)))
  }

  const moveTab = (fromIndex: number, toIndex: number) => updateTabs(moveItem(tabs(), fromIndex, toIndex))
  const onTabMove = (tabId: string, to: { index: number }) => {
    const from = tabIds().indexOf(tabId)
    if (from >= 0 && from !== to.index) moveTab(from, to.index)
  }
  const describeTab = (tabId: string) => {
    const index = tabIds().indexOf(tabId)
    return `${tabs()[index]?.label ?? tabId} moved to position ${index + 1} of ${tabs().length}`
  }

  const toggleExpanded = (tabId: string, open: boolean) => {
    setExpandedTabs((prev) => {
      const next = new Set(prev)
      if (open) next.add(tabId)
      else next.delete(tabId)
      return next
    })
  }

  return (
    <div data-sem="tab-layout-editor" class="space-y-6">
    <SortableGroup onMove={onTabMove} describe={describeTab} data-test="tabs">
      <SortableList id="tabs" ids={tabIds()} class="space-y-2">
        <For each={tabs()}>
          {(tab, index) => (
            <SortableTabRow
              tab={tab}
              modules={props.modules}
              index={index()}
              count={tabs().length}
              onMove={(to) => moveTab(index(), to)}
              expanded={expandedTabs().has(tab.id)}
              onToggle={(open) => toggleExpanded(tab.id, open)}
              onRename={(label) => renameTab(tab.id, label)}
              onDelete={() => deleteTab(tab.id)}
              onAddModule={(moduleId) => addModule(tab.id, moduleId)}
              onRemoveModule={(moduleId) => removeModule(tab.id, moduleId)}
              onReorderModules={(from, to) => reorderModules(tab.id, from, to)}
              disableDelete={tabs().length <= 1}
            />
          )}
        </For>
      </SortableList>
    </SortableGroup>

    <Show
      when={addingTab()}
      fallback={
        <Button variant="outline" onClick={() => setAddingTab(true)} data-test="add-tab-button">
          <Plus class="h-4 w-4 mr-2" aria-hidden="true" />
          Add Tab
        </Button>
      }
    >
      {/* noValidate: the browser's own required-field popup would pre-empt the error UI (see FieldError) */}
      <form
        onSubmit={(e) => { e.preventDefault(); addTab() }}
        noValidate
      >
        <div class="flex gap-2">
          {/* aria-label: the row's design has no visible label (the placeholder says what it is),
              like the rename field (ACCESSIBILITY.md §11) */}
          <Input
            ref={newTabInput}
            id="new-tab-name"
            placeholder="Tab name"
            aria-label="New tab name"
            value={newTabLabel()}
            onInput={(e) => setNewTabLabel(e.currentTarget.value)}
            autofocus
            required
            {...addTabValidation.controlProps("new-tab-name")}
            data-test="new-tab-name-input"
          />
          <Button type="submit" data-test="add-tab-submit">Add</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => { setAddingTab(false); setNewTabLabel("") }}
            data-test="add-tab-cancel"
          >
            Cancel
          </Button>
        </div>
        <FieldError validation={addTabValidation} fieldId="new-tab-name" announce />
      </form>
    </Show>
    </div>
  )
}

export default TabLayoutEditor
