import type { JSX, ParentProps } from "solid-js"
import { Show } from "solid-js"
import Edit from "lucide-solid/icons/edit"
import Check from "lucide-solid/icons/check"
import X from "lucide-solid/icons/x"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tooltip } from "@/components/ui/tooltip"
import { useReadOnly } from "@/lib/read-only-context"

interface EditableModuleProps extends ParentProps {
  icon: JSX.Element
  title: string
  /** Full width above the title, edge to edge. Round its top corners to fit the card's. */
  banner?: JSX.Element
  isEditing: boolean
  onEdit: () => void
  onSave: () => void
  onSaveKeepEditing: () => void
  onCancel: () => void
  headerExtra?: JSX.Element
  /**
   * For controls that act at once, such as Level Up. They look the same in view and edit mode, so that they
   * don't seem part of the form.
   */
  headerActions?: JSX.Element
  contentClass?: string
  /** For links to the module. */
  id?: string
  "data-sem"?: string
  "data-test": string
}

export function EditableModule(props: EditableModuleProps) {
  const isReadOnly = useReadOnly()

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!props.isEditing || isReadOnly()) return
    if (!(e.ctrlKey || e.metaKey)) return
    if (e.key.toLowerCase() === "s") {
      e.preventDefault()
      props.onSaveKeepEditing()
    } else if (e.key === "Enter") {
      e.preventDefault()
      props.onSave()
    }
  }

  return (
    <Card id={props.id} data-sem={props["data-sem"]} data-test={props["data-test"]} class="scroll-mt-4" onKeyDown={handleKeyDown}>
      {props.banner}
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <div class="flex flex-1 items-center gap-2">
            {props.icon}
            {props.title}
            {!props.isEditing && props.headerExtra}
          </div>
          {/* A page can become read-only while a form is open (a campaign going offline). The form keeps its
              Cancel, so it isn't stranded, but can't be saved. */}
          <Show when={!isReadOnly() || props.isEditing}>
            <div class="ml-auto flex gap-1">
            <Show when={!isReadOnly()}>{props.headerActions}</Show>
            {props.isEditing ? (
              <div class="flex items-center gap-1">
                <Show when={isReadOnly()}>
                  <span data-test={`${props["data-test"]}-reconnect`} class="text-sm text-muted-foreground">Reconnect to save</span>
                </Show>
                <Tooltip content="Cancel">
                  <Button data-test={`${props["data-test"]}-cancel`} variant="outline" size="sm" aria-label="Cancel" onClick={props.onCancel} class="hover:!border-red-500 hover:!text-red-500 hover:!bg-red-500/30">
                    <X class="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
                <Tooltip content="Save changes">
                  <Button data-test={`${props["data-test"]}-save`} variant="outline" size="sm" aria-label="Save changes" disabled={isReadOnly()} onClick={props.onSave} class="border-green-700 text-green-700 dark:border-green-400 dark:text-green-400 hover:!bg-green-500/30 hover:!text-green-700 dark:hover:!text-green-400">
                    <Check class="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </div>
            ) : (
              <Tooltip content="Edit">
                <Button data-test={`${props["data-test"]}-edit`} variant="outline" size="sm" aria-label="Edit" onClick={props.onEdit}>
                  <Edit class="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
            </div>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent data-test={`${props["data-test"]}-content`} class={props.contentClass}>
        {props.children}
      </CardContent>
    </Card>
  )
}
