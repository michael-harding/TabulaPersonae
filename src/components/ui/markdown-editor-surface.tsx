import { createEffect, on, onCleanup, onMount, untrack } from "solid-js"
import { Annotation, EditorState, Prec, Transaction, type StateCommand } from "@codemirror/state"
import { EditorView, keymap, placeholder as placeholderExtension } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { markdownKeymap, markdownLanguage, pasteURLAsLink } from "@codemirror/lang-markdown"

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
import { pasteFormattedText } from "@/lib/markdown-paste"

const FORMATS = {
  heading: cycleHeading,
  bold: toggleBold,
  italic: toggleItalic,
  strikethrough: toggleStrikethrough,
  "bulleted-list": toggleBulletList,
  "numbered-list": toggleNumberedList,
  quote: toggleQuote,
  link: insertLink,
  image: insertImage,
  table: insertTable,
} satisfies Record<string, StateCommand>

export type FormatName = keyof typeof FORMATS

export interface MarkdownEditorHandle {
  format: (name: FormatName) => void
  focus: () => void
}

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

interface MarkdownEditorSurfaceProps {
  id: string
  labelId: string
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  "data-test": string
  /** Each letter that runs a format with Ctrl, or Cmd on Apple devices. */
  shortcuts: { key: string; format: FormatName }[]
  onReady: (handle: MarkdownEditorHandle) => void
}

/**
 * The editable part of MarkdownEditor, kept apart so CodeMirror loads only once a field is edited.
 * Returns CodeMirror's own element, so the text sits as close to MarkdownEditor's box as the
 * focus-visible audit expects.
 */
export default function MarkdownEditorSurface(props: MarkdownEditorSurfaceProps) {
  // CodeMirror calls back from outside Solid's tracking, so it is handed the latest handler rather than props
  let reportChange: (value: string) => void = () => {}
  createEffect(() => (reportChange = props.onValueChange))

  // Set up once from the first props; a later value arrives through the effect below
  const view = untrack(() => {
    const placeholder = (
      <span data-test={`${props["data-test"]}-placeholder`} class="text-muted-foreground">
        {props.placeholder}
      </span>
    ) as HTMLElement

    return new EditorView({
      state: EditorState.create({
        doc: props.value,
        extensions: [
          history(),
          // Above the default keymap, which takes Mod-i to select the enclosing syntax
          Prec.high(keymap.of(props.shortcuts.map(({ key, format }) => ({ key: `Mod-${key.toLowerCase()}`, run: FORMATS[format] })))),
          keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap]),
          markdownLanguage.extension,
          livePreview,
          pasteURLAsLink,
          pasteFormattedText,
          EditorView.lineWrapping,
          props.placeholder == null ? [] : placeholderExtension(placeholder),
          theme,
          EditorView.contentAttributes.of({
            id: props.id,
            "aria-labelledby": props.labelId,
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
  })
  onCleanup(() => view.destroy())

  onMount(() =>
    props.onReady({
      format: (name) => {
        FORMATS[name](view)
        view.focus()
      },
      focus: () => view.focus(),
    })
  )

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

  return view.dom
}
