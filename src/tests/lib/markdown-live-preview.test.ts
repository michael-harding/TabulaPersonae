import { EditorState } from "@codemirror/state"
import { markdownLanguage } from "@codemirror/lang-markdown"
import { describe, expect, it } from "vitest"

import { livePreviewDecorations } from "@/lib/markdown-live-preview"

interface Seen {
  text: string
  hidden: boolean
  class: string | null
}

/** What each decoration covers, in document order; a line decoration covers its whole line. */
function decorate(doc: string, options: { cursorAt?: number; focused?: boolean } = {}): Seen[] {
  const state = EditorState.create({ doc, extensions: markdownLanguage.extension, selection: { anchor: options.cursorAt ?? 0 } })
  const seen: Seen[] = []
  livePreviewDecorations(state, [{ from: 0, to: doc.length }], options.focused ?? false).between(0, doc.length, (from, to, value) => {
    // Only the decorations that hide text have no class, and only line decorations are empty
    const className = (value.spec as { class?: string }).class ?? null
    const text = from === to ? state.doc.lineAt(from).text : state.sliceDoc(from, to)
    seen.push({ text, hidden: className == null, class: className })
  })
  return seen
}

const hidden = (seen: Seen[]) => seen.filter((item) => item.hidden).map((item) => item.text)

describe("markdown live preview", () => {
  it("hides heading, bold, italic, strikethrough and code markers", () => {
    const seen = decorate("## Title\n\n**bold** *it* ~~gone~~ `code`")
    expect(hidden(seen)).toEqual(["## ", "**", "**", "*", "*", "~~", "~~", "`", "`"])
  })

  it("shows the markers on the line the caret is on while the editor has focus", () => {
    const doc = "## Title\n**bold**"
    expect(hidden(decorate(doc, { cursorAt: 3, focused: true }))).toEqual(["**", "**"])
    expect(hidden(decorate(doc, { cursorAt: 12, focused: true }))).toEqual(["## "])
    expect(hidden(decorate(doc, { cursorAt: 3, focused: false }))).toEqual(["## ", "**", "**"])
  })

  it("styles headings by level as the rendered text does", () => {
    const seen = decorate("# One\n## Two\n### Three")
    expect(seen.filter((item) => !item.hidden).map((item) => [item.text, item.class])).toEqual([
      ["# One", "text-xl font-bold"],
      ["## Two", "text-lg font-semibold"],
      ["### Three", "text-base font-semibold"],
    ])
  })

  it.each([
    ["**bold**", "font-semibold"],
    ["*it*", "italic"],
    ["~~gone~~", "line-through"],
    ["`code`", "font-mono"],
  ])("styles %s whether or not its markers show", (doc, style) => {
    expect(decorate(doc, { cursorAt: 1, focused: true })).toContainEqual({ text: doc, hidden: false, class: style })
    expect(decorate(doc)).toContainEqual({ text: doc, hidden: false, class: style })
  })

  it("leaves a setext heading's underline and a fenced block's fences alone", () => {
    expect(hidden(decorate("Title\n=====\n\n```\ncode\n```"))).toEqual([])
  })

  it("shows a link's text as a link and leaves its address visible, but muted", () => {
    const seen = decorate("[map](https://example.com)")
    expect(seen).toContainEqual({ text: "map", hidden: false, class: "text-primary underline underline-offset-4" })
    expect(seen).toContainEqual({ text: "https://example.com", hidden: false, class: "text-muted-foreground" })
    expect(hidden(seen)).toEqual([])
  })

  it("sets quoted lines apart as the rendered text does", () => {
    expect(decorate("> said\n> twice").filter((item) => item.class?.includes("border-l")).map((item) => item.text)).toEqual([
      "> said",
      "> twice",
    ])
  })
})
