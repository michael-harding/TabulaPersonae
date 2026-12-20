import { type EditorState, type Range } from "@codemirror/state"
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view"
import { syntaxTree } from "@codemirror/language"

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>

// The sizes .markdown-content in globals.css gives h1 to h3, so text looks the same written and shown
const HEADING_CLASSES = ["text-xl font-bold", "text-lg font-semibold", "text-base font-semibold", "font-semibold", "font-semibold", "font-semibold"]
const QUOTE_CLASS = "border-l-[3px] border-border pl-3 italic text-muted-foreground"
const INLINE_CLASSES: Partial<Record<string, string>> = {
  StrongEmphasis: "font-semibold",
  Emphasis: "italic",
  Strikethrough: "line-through",
  InlineCode: "font-mono",
}
const LINK_CLASS = "text-primary underline underline-offset-4"
const MARKUP_CLASS = "text-muted-foreground"

const hide = Decoration.replace({})
const markup = Decoration.mark({ class: MARKUP_CLASS })

/** The markers that are hidden off the caret's line, and how far each reaches. */
function hiddenExtent(state: EditorState, node: SyntaxNode): { from: number; to: number } | null {
  const parent = node.parent?.name ?? ""
  switch (node.name) {
    case "HeaderMark": {
      // A setext heading's underline is a HeaderMark too, and on a line of its own
      if (!parent.startsWith("ATXHeading")) return null
      const opens = node.from === node.parent!.from
      return { from: node.from, to: opens && state.sliceDoc(node.to, node.to + 1) === " " ? node.to + 1 : node.to }
    }
    case "EmphasisMark":
    case "StrikethroughMark":
      return { from: node.from, to: node.to }
    case "CodeMark":
      return parent === "InlineCode" ? { from: node.from, to: node.to } : null
    default:
      return null
  }
}

/**
 * Styles the Markdown as it will be shown, and hides heading, emphasis and code markers on every line but
 * the ones with the caret or selection on them, where they can be edited.
 */
export function livePreviewDecorations(
  state: EditorState,
  ranges: readonly { from: number; to: number }[],
  focused: boolean
): DecorationSet {
  const activeLines = new Set<number>()
  if (focused) {
    for (const range of state.selection.ranges) {
      const last = state.doc.lineAt(range.to).number
      for (let number = state.doc.lineAt(range.from).number; number <= last; number++) activeLines.add(number)
    }
  }

  const decorations: Range<Decoration>[] = []
  const styledLines = new Set<number>()
  const styleLine = (position: number, className: string) => {
    const line = state.doc.lineAt(position)
    if (styledLines.has(line.from)) return
    styledLines.add(line.from)
    decorations.push(Decoration.line({ class: className }).range(line.from))
  }

  for (const { from, to } of ranges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (ref) => {
        const node = ref.node
        const heading = /^ATXHeading([1-6])$/.exec(node.name)
        if (heading != null) {
          styleLine(node.from, HEADING_CLASSES[Number(heading[1]) - 1])
        } else if (node.name === "Blockquote") {
          for (let position = node.from; position <= node.to; position = state.doc.lineAt(position).to + 1) {
            styleLine(position, QUOTE_CLASS)
          }
        } else if (INLINE_CLASSES[node.name] != null) {
          decorations.push(Decoration.mark({ class: INLINE_CLASSES[node.name] }).range(node.from, node.to))
        } else if (node.name === "Link") {
          const [open, close] = node.getChildren("LinkMark")
          if (open != null && close != null && open.to < close.from) {
            decorations.push(Decoration.mark({ class: LINK_CLASS }).range(open.to, close.from))
          }
        } else if (node.name === "URL" || node.name === "LinkMark" || node.name === "QuoteMark") {
          decorations.push(markup.range(node.from, node.to))
        }

        const extent = hiddenExtent(state, node)
        if (extent != null && extent.from < extent.to) {
          const isActive = activeLines.has(state.doc.lineAt(extent.from).number)
          decorations.push((isActive ? markup : hide).range(extent.from, extent.to))
        }
      },
    })
  }
  return Decoration.set(decorations, true)
}

const build = (view: EditorView) => livePreviewDecorations(view.state, view.visibleRanges, view.hasFocus)

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = build(view)
    }

    update(update: ViewUpdate) {
      const parsedFurther = syntaxTree(update.startState) !== syntaxTree(update.state)
      if (update.docChanged || update.viewportChanged || update.selectionSet || update.focusChanged || parsedFurther) {
        this.decorations = build(update.view)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)
