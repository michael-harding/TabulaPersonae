import { For, Show, Suspense, children, createSignal, lazy, type Component, type JSX } from "solid-js"
import Bold from "lucide-solid/icons/bold"
import Heading from "lucide-solid/icons/heading"
import Image from "lucide-solid/icons/image"
import Italic from "lucide-solid/icons/italic"
import Link from "lucide-solid/icons/link"
import List from "lucide-solid/icons/list"
import ListOrdered from "lucide-solid/icons/list-ordered"
import Strikethrough from "lucide-solid/icons/strikethrough"
import Table from "lucide-solid/icons/table"
import TextQuote from "lucide-solid/icons/text-quote"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import type { FormatName, MarkdownEditorHandle } from "@/components/ui/markdown-editor-surface"
import { Tooltip } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

// CodeMirror and the Markdown parser more than double the size of the bundle that holds the sheet's
// modules, and are needed only once a field is edited
const MarkdownEditorSurface = lazy(() => import("@/components/ui/markdown-editor-surface"))

/** Loads the editable part ahead of time; once it has loaded, every MarkdownEditor shows it straight away. */
export const preloadMarkdownEditor = () => MarkdownEditorSurface.preload()

interface FormatAction {
  name: string
  format: FormatName
  icon: Component<{ class?: string; "aria-hidden"?: "true" }>
  /** The letter that runs it with Ctrl, or Cmd on Apple devices. */
  key?: string
}

const ACTIONS: FormatAction[] = [
  { name: "Heading", format: "heading", icon: Heading },
  { name: "Bold", format: "bold", icon: Bold, key: "B" },
  { name: "Italic", format: "italic", icon: Italic, key: "I" },
  { name: "Strikethrough", format: "strikethrough", icon: Strikethrough },
  { name: "Bulleted list", format: "bulleted-list", icon: List },
  { name: "Numbered list", format: "numbered-list", icon: ListOrdered },
  { name: "Quote", format: "quote", icon: TextQuote },
  { name: "Link", format: "link", icon: Link, key: "K" },
  { name: "Image", format: "image", icon: Image },
  { name: "Table", format: "table", icon: Table },
]

const SHORTCUTS = ACTIONS.flatMap(({ key, format }) => (key == null ? [] : [{ key, format }]))

const isApple = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
const shortcutText = (key: string) => (isApple ? `⌘${key}` : `Ctrl+${key}`)
const ariaShortcut = (key: string) => (isApple ? `Meta+${key}` : `Control+${key}`)

interface MarkdownEditorProps {
  /** Given to the editable text, which the toolbar controls. */
  id: string
  label: string
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  /** How many lines of text it is tall enough for while empty. */
  rows?: number
  class?: string
  /** A control for the whole field, such as switching to reading it, shown at the end of the label's line. */
  labelAction?: JSX.Element
  "data-test": string
}

/**
 * A multi-line Markdown field that shows its text formatted as it's written: markers are hidden on every
 * line but the one being edited. It grows to fit its text, like the page around it scrolling rather
 * than the field.
 */
export function MarkdownEditor(props: MarkdownEditorProps) {
  const labelId = () => `${props.id}-label`
  const [editor, setEditor] = createSignal<MarkdownEditorHandle>()

  const buttons: HTMLButtonElement[] = []
  // The one toolbar button reached by Tab; the arrow keys move between them
  const [focusIndex, setFocusIndex] = createSignal(0)

  const moveFocus = (event: KeyboardEvent) => {
    const last = ACTIONS.length - 1
    const current = focusIndex()
    const next = { ArrowRight: current === last ? 0 : current + 1, ArrowLeft: current === 0 ? last : current - 1, Home: 0, End: last }[event.key]
    if (next == null) return
    event.preventDefault()
    setFocusIndex(next)
    buttons[next].focus()
  }

  const labelAction = children(() => props.labelAction)
  const label = () => (
    <Label id={labelId()} onClick={() => editor()?.focus()}>
      {props.label}
    </Label>
  )

  return (
    <div data-sem="markdown-editor" data-test={props["data-test"]} class={cn("space-y-1", props.class)}>
      <Show when={labelAction()} fallback={label()}>
        <div class="flex items-center justify-between gap-2">
          {label()}
          {labelAction()}
        </div>
      </Show>
      <div
        data-test={`${props["data-test"]}-control`}
        class="rounded-md border border-input bg-background text-base ring-offset-background has-[.cm-content:focus-visible]:ring-2 has-[.cm-content:focus-visible]:ring-ring has-[.cm-content:focus-visible]:ring-offset-2 md:text-sm"
        style={{ "--markdown-editor-rows": String(props.rows ?? 3) }}
      >
        <div
          role="toolbar"
          aria-label={`${props.label} formatting`}
          aria-controls={props.id}
          class="flex flex-wrap border-b border-input"
          onKeyDown={moveFocus}
        >
          <For each={ACTIONS}>
            {(action, index) => (
              <Tooltip content={action.key == null ? action.name : `${action.name} (${shortcutText(action.key)})`}>
                <Button
                  ref={(element) => (buttons[index()] = element)}
                  data-test={`${props["data-test"]}-${action.format}`}
                  variant="ghost"
                  size="bareIcon"
                  aria-label={action.name}
                  aria-keyshortcuts={action.key == null ? undefined : ariaShortcut(action.key)}
                  tabIndex={index() === focusIndex() ? 0 : -1}
                  // Keeps the text's selection and focus, so the format applies to what the player selected
                  onMouseDown={(event) => event.preventDefault()}
                  onFocus={() => setFocusIndex(index())}
                  onClick={() => editor()?.format(action.format)}
                >
                  <action.icon class="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
          </For>
        </div>
        <Suspense
          fallback={
            <div class="min-h-[calc(var(--markdown-editor-rows)*1lh+1rem)] whitespace-pre-wrap break-words px-3 py-2">{props.value}</div>
          }
        >
          <MarkdownEditorSurface
            id={props.id}
            labelId={labelId()}
            value={props.value}
            onValueChange={props.onValueChange}
            placeholder={props.placeholder}
            data-test={props["data-test"]}
            shortcuts={SHORTCUTS}
            onReady={setEditor}
          />
        </Suspense>
      </div>
    </div>
  )
}
