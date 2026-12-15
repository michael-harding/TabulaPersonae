import { For, createEffect, createSignal, on, onCleanup, onMount, type Component } from "solid-js"
import { Annotation, EditorState, Prec, Transaction, type StateCommand } from "@codemirror/state"
import { EditorView, keymap, placeholder as placeholderExtension } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { markdownKeymap, markdownLanguage, pasteURLAsLink } from "@codemirror/lang-markdown"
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
import { Tooltip } from "@/components/ui/tooltip"
import {
  cycleHeading,
  insertImage,
  insertLink,
  insertTable,
  toggleBold,
  toggleBulletList,
  toggleItalic,
  toggleNumberedList,
  toggleQuote,
  toggleStrikethrough,
} from "@/lib/markdown-formatting"
import { livePreview } from "@/lib/markdown-live-preview"
import { cn } from "@/lib/utils"

interface FormatAction {
  name: string
  hook: string
  icon: Component<{ class?: string; "aria-hidden"?: "true" }>
  run: StateCommand
  /** The letter that runs it with Ctrl, or Cmd on Apple devices. */
  key?: string
}

const ACTIONS: FormatAction[] = [
  { name: "Heading", hook: "heading", icon: Heading, run: cycleHeading },
  { name: "Bold", hook: "bold", icon: Bold, run: toggleBold, key: "B" },
  { name: "Italic", hook: "italic", icon: Italic, run: toggleItalic, key: "I" },
  { name: "Strikethrough", hook: "strikethrough", icon: Strikethrough, run: toggleStrikethrough },
  { name: "Bulleted list", hook: "bulleted-list", icon: List, run: toggleBulletList },
  { name: "Numbered list", hook: "numbered-list", icon: ListOrdered, run: toggleNumberedList },
  { name: "Quote", hook: "quote", icon: TextQuote, run: toggleQuote },
  { name: "Link", hook: "link", icon: Link, run: insertLink, key: "K" },
  { name: "Image", hook: "image", icon: Image, run: insertImage },
  { name: "Table", hook: "table", icon: Table, run: insertTable },
]

const isApple = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
const shortcutText = (key: string) => (isApple ? `⌘${key}` : `Ctrl+${key}`)
const ariaShortcut = (key: string) => (isApple ? `Meta+${key}` : `Control+${key}`)

// Above the default keymap, which takes Mod-i to select the enclosing syntax
const shortcuts = Prec.high(
  keymap.of(ACTIONS.flatMap((action) => (action.key == null ? [] : [{ key: `Mod-${action.key.toLowerCase()}`, run: action.run }])))
)

const theme = EditorView.theme({
  // The box around the editor draws the focus ring
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit" },
  ".cm-content": {
    padding: "0.5rem 0.75rem",
    minHeight: "calc(var(--markdown-editor-rows) * 1lh + 1rem)",
    caretColor: "currentColor",
  },
  ".cm-line": { padding: "0" },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
})

// Marks a change that came in through the value prop, so it isn't reported back as the player's
const fromProps = Annotation.define<true>()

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
  "data-test": string
}

/**
 * A multi-line Markdown field that shows its text formatted as it's written: markers are hidden on every
 * line but the one being edited. It grows to fit its text, like the page around it scrolling rather
 * than the field.
 */
export function MarkdownEditor(props: MarkdownEditorProps) {
  const labelId = () => `${props.id}-label`
  let box!: HTMLDivElement
  let view!: EditorView
  const buttons: HTMLButtonElement[] = []
  // The one toolbar button reached by Tab; the arrow keys move between them
  const [focusIndex, setFocusIndex] = createSignal(0)
  // CodeMirror calls back from outside Solid's tracking, so it is handed the latest handler rather than props
  let reportChange: (value: string) => void = () => {}
  createEffect(() => (reportChange = props.onValueChange))

  onMount(() => {
    const placeholder = (
      <span data-test={`${props["data-test"]}-placeholder`} class="text-muted-foreground">
        {props.placeholder}
      </span>
    ) as HTMLElement
    view = new EditorView({
      parent: box,
      state: EditorState.create({
        doc: props.value,
        extensions: [
          history(),
          shortcuts,
          keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap]),
          markdownLanguage.extension,
          livePreview,
          pasteURLAsLink,
          EditorView.lineWrapping,
          props.placeholder == null ? [] : placeholderExtension(placeholder),
          theme,
          EditorView.contentAttributes.of({
            id: props.id,
            "aria-labelledby": labelId(),
            // CodeMirror turns these off, being made for code; these fields are prose
            spellcheck: "true",
            autocorrect: "on",
            autocapitalize: "sentences",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((transaction) => transaction.annotation(fromProps))) {
              reportChange(update.state.doc.toString())
            }
          }),
        ],
      }),
    })
    onCleanup(() => view.destroy())
  })

  // Only the part that differs is replaced, so the caret stays where it was when another player's change
  // comes in
  createEffect(
    on(
      () => props.value,
      (value) => {
        const current = view.state.doc.toString()
        if (value === current) return
        let start = 0
        while (start < value.length && start < current.length && value[start] === current[start]) start++
        let end = 0
        while (end < value.length - start && end < current.length - start && value[value.length - 1 - end] === current[current.length - 1 - end]) end++
        view.dispatch({
          changes: { from: start, to: current.length - end, insert: value.slice(start, value.length - end) },
          annotations: [fromProps.of(true), Transaction.addToHistory.of(false)],
        })
      },
      { defer: true }
    )
  )

  const apply = (command: StateCommand) => {
    command(view)
    view.focus()
  }

  const moveFocus = (event: KeyboardEvent) => {
    const last = ACTIONS.length - 1
    const current = focusIndex()
    const next = { ArrowRight: current === last ? 0 : current + 1, ArrowLeft: current === 0 ? last : current - 1, Home: 0, End: last }[event.key]
    if (next == null) return
    event.preventDefault()
    setFocusIndex(next)
    buttons[next].focus()
  }

  return (
    <div data-sem="markdown-editor" data-test={props["data-test"]} class={cn("space-y-1", props.class)}>
      <Label id={labelId()} onClick={() => view.focus()}>
        {props.label}
      </Label>
      <div
        ref={box}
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
                  data-test={`${props["data-test"]}-${action.hook}`}
                  variant="ghost"
                  size="bareIcon"
                  aria-label={action.name}
                  aria-keyshortcuts={action.key == null ? undefined : ariaShortcut(action.key)}
                  tabIndex={index() === focusIndex() ? 0 : -1}
                  // Keeps the text's selection and focus, so the format applies to what the player selected
                  onMouseDown={(event) => event.preventDefault()}
                  onFocus={() => setFocusIndex(index())}
                  onClick={() => apply(action.run)}
                >
                  <action.icon class="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
          </For>
        </div>
      </div>
    </div>
  )
}
