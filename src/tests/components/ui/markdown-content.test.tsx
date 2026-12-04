import { axe } from "vitest-axe"

import { MarkdownContent } from "@/components/ui/markdown-content"

import { render, screen } from "../../test-utils"

describe("MarkdownContent", () => {
  it("renders plain text", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="Hello world" />)
    expect(screen.getByText("Hello world")).toBeInTheDocument()
  })

  it("renders **bold** markdown as a <strong> element", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="This is **bold** text" />)
    expect(screen.getByText("bold").tagName).toBe("STRONG")
  })

  it("renders _italic_ markdown as an <em> element", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="This is _italic_ text" />)
    expect(screen.getByText("italic").tagName).toBe("EM")
  })

  it("renders a markdown heading as a heading element", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="# Section Title" />)
    expect(screen.getByRole("heading", { level: 1, name: "Section Title" })).toBeInTheDocument()
  })

  it("renders a markdown list as list items", () => {
    render(() => <MarkdownContent data-test="markdown-content" text={"- One\n- Two"} />)
    expect(screen.getByRole("list")).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
  })

  it("renders a markdown table with column headers, keeping its alignment", () => {
    render(() => <MarkdownContent data-test="markdown-content" text={"| d6 | Effect |\n|:-:|---|\n| 1 | **Fire** |"} />)
    expect(screen.getByRole("table")).toBeInTheDocument()
    const headers = screen.getAllByRole("columnheader")
    expect(headers.map((header) => header.textContent)).toEqual(["d6", "Effect"])
    for (const header of headers) expect(header).toHaveAttribute("scope", "col")
    expect(headers[0]).toHaveAttribute("align", "center")
    expect(screen.getByRole("cell", { name: "1" })).toHaveAttribute("align", "center")
    expect(screen.getByText("Fire").tagName).toBe("STRONG")
  })

  describe("a table's keyboard access", () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    const renderTable = (contentWidth: number) => {
      let resize = () => {}
      vi.stubGlobal("ResizeObserver", class {
        constructor(callback: ResizeObserverCallback) {
          const targets: Element[] = []
          this.observe = (target) => { targets.push(target) }
          resize = () => callback(targets.map((target) => ({ target }) as ResizeObserverEntry), this as unknown as ResizeObserver)
        }
        observe: (target: Element) => void
        disconnect() {}
      })
      const scrollWidth = vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(contentWidth)
      vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(300)
      render(() => <MarkdownContent data-test="markdown-content" text={"| d6 | Effect |\n|---|---|\n| 1 | Fire |"} />)
      resize()
      return (width: number) => {
        scrollWidth.mockReturnValue(width)
        resize()
      }
    }

    it("makes a table too wide for its container a named tab stop, until it fits", () => {
      const setContentWidth = renderTable(400)
      expect(screen.getByRole("group", { name: "Scrollable table" })).toHaveAttribute("tabindex", "0")
      setContentWidth(300)
      expect(screen.queryByRole("group")).not.toBeInTheDocument()
      expect(screen.getByTestId("markdown-content").querySelector("[tabindex]")).toBeNull()
    })

    it("leaves a table that fits out of the tab order", () => {
      renderTable(300)
      expect(screen.getByTestId("markdown-content").querySelector("[tabindex]")).toBeNull()
    })
  })

  it("applies the given class alongside the default markdown-content class", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="Hello" class="custom-class" />)
    const root = screen.getByTestId("markdown-content")
    expect(root).toHaveClass("markdown-content", "custom-class")
  })

  it("replaces its default text size with one given in its class", () => {
    render(() => <MarkdownContent data-test="markdown-content" text="Hello" class="text-xs" />)
    const root = screen.getByTestId("markdown-content")
    expect(root).toHaveClass("text-xs")
    expect(root).not.toHaveClass("text-sm")
  })

  describe("sanitization of untrusted input", () => {
    it("strips an onerror handler from an injected <img> tag", () => {
      render(() => <MarkdownContent data-test="markdown-content" text='Click here <img src="x" onerror="alert(1)">' />)
      const root = screen.getByTestId("markdown-content")
      expect(root.innerHTML).not.toContain("onerror")
      expect(root.innerHTML).not.toContain("alert(1)")
    })

    it("strips a raw <script> tag entirely and never executes its contents", () => {
      ;(window as unknown as { wasXSSed?: boolean }).wasXSSed = undefined
      render(() => <MarkdownContent data-test="markdown-content" text={"Hello<script>window.wasXSSed = true</script>"} />)
      const root = screen.getByTestId("markdown-content")
      expect(root.innerHTML).not.toContain("<script")
      expect(root.innerHTML).not.toContain("wasXSSed")
      expect((window as unknown as { wasXSSed?: boolean }).wasXSSed).toBeUndefined()
    })

    it("strips a javascript: href from an injected link", () => {
      render(() => <MarkdownContent data-test="markdown-content" text='[click me](javascript:alert(1))' />)
      const root = screen.getByTestId("markdown-content")
      expect(root.innerHTML).not.toContain("javascript:")
    })

    it("still renders legitimate markdown alongside sanitized malicious input", () => {
      render(() => <MarkdownContent data-test="markdown-content" text={"**Safe bold** <img src=x onerror=\"alert(1)\">"} />)
      expect(screen.getByText("Safe bold").tagName).toBe("STRONG")
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <MarkdownContent data-test="markdown-content" text={"# Title\n\nSome **bold** paragraph text.\n\n| d6 | Effect |\n|---|---|\n| 1 | Fire |"} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("sets no data-test of its own, so repeated instances never share a selector", () => {
    const { container } = render(() => <MarkdownContent text="Hello" />)
    expect(container.querySelector("[data-test]")).toBeNull()
  })
})
