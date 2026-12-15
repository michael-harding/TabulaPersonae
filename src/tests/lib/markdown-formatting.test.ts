import { EditorSelection, EditorState, type StateCommand, type Transaction } from "@codemirror/state"
import { markdownLanguage } from "@codemirror/lang-markdown"
import { describe, expect, it } from "vitest"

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

// A document is written with its selection marked: ‸ for a caret, « and » around a selected range
function stateOf(marked: string): EditorState {
  const ranges: { anchor: number; head: number }[] = []
  let doc = ""
  let start = -1
  for (const character of marked) {
    if (character === "‸") ranges.push({ anchor: doc.length, head: doc.length })
    else if (character === "«") start = doc.length
    else if (character === "»") ranges.push({ anchor: start, head: doc.length })
    else doc += character
  }
  return EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.map((range) => EditorSelection.range(range.anchor, range.head))),
    extensions: [markdownLanguage.extension, EditorState.allowMultipleSelections.of(true)],
  })
}

function markedOf(state: EditorState): string {
  let result = state.doc.toString()
  const ranges = [...state.selection.ranges].sort((a, b) => b.from - a.from)
  for (const range of ranges) {
    result = range.empty
      ? `${result.slice(0, range.from)}‸${result.slice(range.from)}`
      : `${result.slice(0, range.from)}«${result.slice(range.from, range.to)}»${result.slice(range.to)}`
  }
  return result
}

function run(command: StateCommand, marked: string): string {
  let state = stateOf(marked)
  const handled = command({ state, dispatch: (transaction: Transaction) => (state = transaction.state) })
  expect(handled).toBe(true)
  return markedOf(state)
}

describe("markdown formatting", () => {
  describe("bold, italic and strikethrough", () => {
    it.each([
      [toggleBold, "a «word» here", "a **«word»** here"],
      [toggleItalic, "a «word» here", "a *«word»* here"],
      [toggleStrikethrough, "a «word» here", "a ~~«word»~~ here"],
    ])("wraps the selection", (command, before, after) => {
      expect(run(command, before)).toBe(after)
    })

    it.each([
      [toggleBold, "a **«word»** here", "a «word» here"],
      [toggleItalic, "a *«word»* here", "a «word» here"],
      [toggleStrikethrough, "a ~~«word»~~ here", "a «word» here"],
      [toggleBold, "a **wo‸rd** here", "a wo‸rd here"],
      [toggleBold, "a «**word**» here", "a «word» here"],
    ])("unwraps text that already has it", (command, before, after) => {
      expect(run(command, before)).toBe(after)
    })

    it("adds italic inside bold, rather than taking the bold off", () => {
      expect(run(toggleItalic, "**«word»**")).toBe("***«word»***")
      expect(run(toggleItalic, "***«word»***")).toBe("**«word»**")
    })

    it("wraps the word at the caret", () => {
      expect(run(toggleBold, "a wo‸rd here")).toBe("a **wo‸rd** here")
    })

    it("puts the caret between a new pair of markers when there's no word to wrap", () => {
      expect(run(toggleBold, "a ‸")).toBe("a **‸**")
      expect(run(toggleItalic, "‸")).toBe("*‸*")
    })

    it("leaves spaces at the ends of the selection outside the markers", () => {
      expect(run(toggleBold, "a« word »here")).toBe("a **«word»** here")
    })

    it("wraps each line of a selection over several, after any list or heading markup", () => {
      expect(run(toggleBold, "- «one\n- two»")).toBe("- «**one**\n- **two**»")
      expect(run(toggleBold, "## «Title\n\nText»")).toBe("## «**Title**\n\n**Text**»")
    })

    it("formats every selection", () => {
      expect(run(toggleBold, "«one» and «two»")).toBe("**«one»** and **«two»**")
    })
  })

  describe("heading", () => {
    it("cycles a line through heading 1, 2, 3 and back to text", () => {
      expect(run(cycleHeading, "Ti‸tle")).toBe("# Ti‸tle")
      expect(run(cycleHeading, "# Ti‸tle")).toBe("## Ti‸tle")
      expect(run(cycleHeading, "## Ti‸tle")).toBe("### Ti‸tle")
      expect(run(cycleHeading, "### Ti‸tle")).toBe("Ti‸tle")
      expect(run(cycleHeading, "#### Ti‸tle")).toBe("Ti‸tle")
    })

    it("puts the caret after the markup on an empty line", () => {
      expect(run(cycleHeading, "‸")).toBe("# ‸")
    })

    it("gives every selected line the first line's next level", () => {
      expect(run(cycleHeading, "«One\n## Two»")).toBe("# «One\n# Two»")
    })
  })

  describe("lists and quotes", () => {
    it("makes each selected line a bullet, skipping blank lines", () => {
      expect(run(toggleBulletList, "«one\n\ntwo»")).toBe("- «one\n\n- two»")
    })

    it("takes the bullets off when every line has one", () => {
      expect(run(toggleBulletList, "- «one\n- two»")).toBe("«one\ntwo»")
    })

    it("numbers the selected lines in order", () => {
      expect(run(toggleNumberedList, "«one\ntwo\nthree»")).toBe("1. «one\n2. two\n3. three»")
    })

    it("swaps one kind of list for the other, keeping indentation", () => {
      expect(run(toggleNumberedList, "«- one\n  - two»")).toBe("«1. one\n  2. two»")
      expect(run(toggleBulletList, "«1. one\n2. two»")).toBe("«- one\n- two»")
    })

    it("starts a bullet on an empty line with the caret after it", () => {
      expect(run(toggleBulletList, "‸")).toBe("- ‸")
    })

    it("quotes and unquotes lines", () => {
      expect(run(toggleQuote, "«one\ntwo»")).toBe("> «one\n> two»")
      expect(run(toggleQuote, "> «one\n>two»")).toBe("«one\ntwo»")
    })
  })

  describe("links and images", () => {
    it("links the selected text and selects the address to replace", () => {
      expect(run(insertLink, "see «the map» here")).toBe("see [the map](«url») here")
    })

    it("inserts a link with its text selected when nothing is selected", () => {
      expect(run(insertLink, "see ‸")).toBe("see [«link text»](url)")
    })

    it("selects the address of the link the caret is in", () => {
      expect(run(insertLink, "see [the ‸map](https://example.com)")).toBe("see [the map](«https://example.com»)")
    })

    it("selects the reference of the reference link the caret is in", () => {
      expect(run(insertLink, "see [m‸ap][1] here")).toBe("see [map][«1»] here")
      expect(run(insertImage, "see ![a sw‸ord][sword] here")).toBe("see ![a sword][«sword»] here")
      expect(run(insertLink, "see [m‸ap][] here")).toBe("see [map][‸] here")
    })

    it("adds an address to the link the caret is in that has none", () => {
      expect(run(insertLink, "see [m‸ap]() here")).toBe("see [map](«url») here")
      expect(run(insertLink, "see [m‸ap] here")).toBe("see [map](«url») here")
    })

    it("inserts an image with its description selected", () => {
      expect(run(insertImage, "‸")).toBe("![«image description»](url)")
      expect(run(insertImage, "«A sword»")).toBe("![A sword](«url»)")
    })
  })

  describe("table", () => {
    it("inserts a table on an empty line with its first heading selected", () => {
      expect(run(insertTable, "‸")).toBe("| «Column 1» | Column 2 |\n| --- | --- |\n|  |  |")
    })

    it("starts a table after the current line, apart from the text around it", () => {
      expect(run(insertTable, "Intro‸\nOutro")).toBe(
        "Intro\n\n| «Column 1» | Column 2 |\n| --- | --- |\n|  |  |\n\nOutro"
      )
    })
  })
})
