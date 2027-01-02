import { createSignal } from "solid-js"
import { EditorView } from "@codemirror/view"
import { axe } from "vitest-axe"

import { MarkdownEditor, preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { cleanup, cleanupPortals, fireEvent, markdownOf, render, screen, setMarkdown } from "../../test-utils"

// Holds back the editable part, which loads only once, until the test of its loading state is done
const surface = vi.hoisted(() => {
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  return { held, release }
})
vi.mock("@/components/ui/markdown-editor-surface", async (importOriginal) => {
  await surface.held
  return importOriginal()
})

function renderEditor(props: { value?: string; placeholder?: string; onValueChange?: (value: string) => void } = {}) {
  const onValueChange = props.onValueChange ?? vi.fn()
  const { container } = render(() => (
    <MarkdownEditor
      id="backstory"
      label="Backstory"
      data-test="backstory"
      value={props.value ?? ""}
      onValueChange={onValueChange}
      placeholder={props.placeholder}
    />
  ))
  return { container, onValueChange, textbox: screen.getByRole("textbox", { name: "Backstory" }) }
}

function setSelection(element: HTMLElement, anchor: number, head = anchor) {
  EditorView.findFromDOM(element)!.dispatch({ selection: { anchor, head } })
}

/** Puts the caret in the text, at the given offset, as a click there would. */
function focusAt(textbox: HTMLElement, position: number) {
  textbox.focus()
  setSelection(textbox, position)
}

describe("MarkdownEditor while CodeMirror loads", () => {
  afterEach(() => {
    cleanup()
    cleanupPortals()
  })

  it("shows its label, toolbar and text, then the editable text with the latest value", async () => {
    const [value, setValue] = createSignal("Raised by **wolves**")
    render(() => <MarkdownEditor id="backstory" label="Backstory" data-test="backstory" value={value()} onValueChange={vi.fn()} />)

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.getByText("Backstory")).toBeInTheDocument()
    expect(screen.getByRole("toolbar", { name: "Backstory formatting" })).toBeInTheDocument()
    expect(screen.getByTestId("backstory-control")).toHaveTextContent("Raised by **wolves**")
    fireEvent.click(screen.getByRole("button", { name: "Bold" }))
    setValue("Raised by **bears**")
    expect(screen.getByTestId("backstory-control")).toHaveTextContent("Raised by **bears**")

    surface.release()
    const textbox = await screen.findByRole("textbox", { name: "Backstory" })

    expect(markdownOf(textbox)).toBe("Raised by **bears**")
    expect(screen.getByTestId("backstory-control")).not.toHaveTextContent("Raised by **bears**")
  })
})

describe("MarkdownEditor", () => {
  beforeAll(async () => {
    surface.release()
    await preloadMarkdownEditor()
  })

  afterEach(() => {
    cleanup()
    cleanupPortals()
  })

  it("shows its text in a textbox named by its label", () => {
    const { textbox } = renderEditor({ value: "A brief backstory." })
    expect(textbox).toHaveAttribute("id", "backstory")
    expect(textbox).toHaveAttribute("aria-multiline", "true")
    expect(markdownOf(textbox)).toBe("A brief backstory.")
  })

  it("reports what the player types", () => {
    const { onValueChange } = renderEditor()
    setMarkdown(screen.getByTestId("backstory"), "Raised by wolves")
    expect(onValueChange).toHaveBeenLastCalledWith("Raised by wolves")
  })

  it("takes a new value from outside without reporting it back as typed", () => {
    const [value, setValue] = createSignal("Old")
    const onValueChange = vi.fn()
    render(() => <MarkdownEditor id="notes" label="Notes" data-test="notes" value={value()} onValueChange={onValueChange} />)

    setValue("New text")

    expect(markdownOf(screen.getByTestId("notes"))).toBe("New text")
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("hides Markdown markers off the line being edited, and shows them on it", () => {
    const { textbox } = renderEditor({ value: "## Origins\n**Raised** by wolves" })
    expect(textbox).toHaveTextContent(/^OriginsRaised by wolves$/)

    focusAt(textbox, 3)
    expect(textbox).toHaveTextContent(/^## OriginsRaised by wolves$/)
  })

  it("checks spelling, as the text is prose", () => {
    const { textbox } = renderEditor()
    expect(textbox).toHaveAttribute("spellcheck", "true")
  })

  it("shows a placeholder while empty", () => {
    renderEditor({ placeholder: "Tell your story..." })
    expect(screen.getByTestId("backstory-placeholder")).toHaveTextContent("Tell your story...")
  })

  it("focuses the text when its label is clicked", () => {
    const { textbox } = renderEditor()
    fireEvent.click(screen.getByText("Backstory"))
    expect(textbox).toHaveFocus()
  })

  describe("toolbar", () => {
    it.each([
      ["heading", "# Wolves"],
      ["bold", "**Wolves**"],
      ["italic", "*Wolves*"],
      ["strikethrough", "~~Wolves~~"],
      ["bulleted-list", "- Wolves"],
      ["numbered-list", "1. Wolves"],
      ["quote", "> Wolves"],
      ["link", "[Wolves](url)"],
      ["image", "![Wolves](url)"],
      ["table", "Wolves\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |"],
    ])("%s formats the selection and returns focus to the text", (hook, expected) => {
      const { onValueChange, textbox } = renderEditor({ value: "Wolves" })
      setSelection(textbox, 0, 6)

      fireEvent.click(screen.getByTestId(`backstory-${hook}`))

      expect(onValueChange).toHaveBeenLastCalledWith(expected)
      expect(textbox).toHaveFocus()
    })

    it("keeps the text's focus and selection when a button is pressed with the mouse", () => {
      const { textbox } = renderEditor({ value: "Wolves" })
      const pressed = fireEvent.mouseDown(screen.getByTestId("backstory-bold"))
      expect(pressed).toBe(false)
      expect(textbox).not.toHaveAttribute("aria-hidden")
    })

    it("names each button, and the shortcut where there is one", () => {
      renderEditor()
      const toolbar = screen.getByRole("toolbar", { name: "Backstory formatting" })
      expect(toolbar).toHaveAttribute("aria-controls", "backstory")
      expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-keyshortcuts", "Control+B")
      expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute("aria-keyshortcuts", "Control+I")
      expect(screen.getByRole("button", { name: "Link" })).toHaveAttribute("aria-keyshortcuts", "Control+K")
      expect(screen.getByRole("button", { name: "Heading" })).not.toHaveAttribute("aria-keyshortcuts")
    })

    it("is one Tab stop, moved through with the arrow keys, Home and End", () => {
      renderEditor()
      const heading = screen.getByTestId("backstory-heading")
      const bold = screen.getByTestId("backstory-bold")
      const table = screen.getByTestId("backstory-table")
      expect(screen.getAllByRole("button").filter((button) => button.tabIndex === 0)).toEqual([heading])

      heading.focus()
      fireEvent.keyDown(heading, { key: "ArrowRight" })
      expect(bold).toHaveFocus()
      expect(bold.tabIndex).toBe(0)
      expect(heading.tabIndex).toBe(-1)

      fireEvent.keyDown(bold, { key: "End" })
      expect(table).toHaveFocus()
      fireEvent.keyDown(table, { key: "ArrowRight" })
      expect(heading).toHaveFocus()
      fireEvent.keyDown(heading, { key: "ArrowLeft" })
      expect(table).toHaveFocus()
      fireEvent.keyDown(table, { key: "Home" })
      expect(heading).toHaveFocus()
    })
  })

  it.each([
    ["b", "**Wolves**"],
    ["i", "*Wolves*"],
    ["k", "[Wolves](url)"],
  ])("Ctrl+%s formats the selection", (key, expected) => {
    const { onValueChange, textbox } = renderEditor({ value: "Wolves" })
    setSelection(textbox, 0, 6)

    fireEvent.keyDown(textbox, { key, ctrlKey: true })

    expect(onValueChange).toHaveBeenLastCalledWith(expected)
  })

  describe("pasting", () => {
    const paste = (textbox: HTMLElement, data: Record<string, string>) =>
      fireEvent.paste(textbox, { clipboardData: { types: Object.keys(data), getData: (type: string) => data[type] ?? "" } })

    it("pastes formatted text as Markdown", () => {
      const { onValueChange, textbox } = renderEditor({ value: "Raised by " })
      setSelection(textbox, 10)

      paste(textbox, { "text/html": "<b>wolves</b> in the <i>north</i>", "text/plain": "wolves in the north" })

      expect(onValueChange).toHaveBeenLastCalledWith("Raised by **wolves** in the *north*")
    })

    it("pastes the plain text when the formatting adds nothing to it", () => {
      const { onValueChange, textbox } = renderEditor()

      paste(textbox, { "text/html": "<div><span style=\"color:#569cd6\">**wolves**</span></div>", "text/plain": "**wolves**" })

      expect(onValueChange).toHaveBeenLastCalledWith("**wolves**")
    })

    it("still makes a link of an address pasted over selected text", () => {
      const { onValueChange, textbox } = renderEditor({ value: "Wolves" })
      setSelection(textbox, 0, 6)

      paste(textbox, {
        "text/html": '<a href="https://example.com/wolves">https://example.com/wolves</a>',
        "text/plain": "https://example.com/wolves",
      })

      expect(onValueChange).toHaveBeenLastCalledWith("[Wolves](https://example.com/wolves)")
    })
  })

  it("continues a list on Enter", () => {
    const { onValueChange, textbox } = renderEditor({ value: "- Wolves" })
    setSelection(textbox, 8)

    fireEvent.keyDown(textbox, { key: "Enter" })

    expect(onValueChange).toHaveBeenLastCalledWith("- Wolves\n- ")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderEditor({ value: "## Origins\n**Raised** by wolves", placeholder: "Tell your story..." })
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
